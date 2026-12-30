import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  ApiKey,
  Claim,
  RateRule,
  RecurringPickup,
  Shipment,
  ShipmentAssignment,
  TrackingEvent,
  User,
  WalletTransaction,
  WebhookSubscription,
} from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import {
  calculateShippingQuote,
  checkPostalServiceability,
  determineShippingZone,
  generateTrackingId,
  PICKUP_SLOTS,
} from '../shared/shippingRules.js';
import {
  buildRouteWaypoints,
  calculateCarbonEstimate,
  compareCarbonAcrossServices,
  computeSlaDueAt,
  generateHandoverOtp,
  lookupHsCodes,
  PROHIBITED_ITEMS_CHECKLIST,
  recommendOptimalBox,
} from '../shared/logisticsIntelligence.js';
import { createShipmentNotification } from '../services/notificationService.js';
import { broadcastEvent } from '../services/realtimeService.js';
import { MCP_TOOLS } from '../services/mcpService.js';

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

// --- Box Optimizer, Carbon Comparison, Customs HS Helper ---
export function postBoxOptimizer(req, res) {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  res.json({ recommendation: recommendOptimalBox(items) });
}

export function postCarbonCompare(req, res) {
  const origin = req.body?.origin || {};
  const destination = req.body?.destination || {};
  const weightKg = Number(req.body?.weightKg) || 1;
  const route = buildRouteWaypoints(origin, destination, origin.serviceType || 'Express');
  const comparisons = compareCarbonAcrossServices({
    distanceKm: route.totalDistanceKm,
    weightKg,
    isInternational: route.isInternational,
  });
  res.json({ route, comparisons });
}

export function getHsLookup(req, res) {
  const q = safeText(req.query.q, 60);
  res.json({
    hsCodes: lookupHsCodes(q),
    checklist: PROHIBITED_ITEMS_CHECKLIST,
  });
}

// --- Wallet & Spend Analytics ---
export async function getWallet(req, res, next) {
  try {
    const [userDoc, transactions] = await Promise.all([
      User.findById(req.user._id).select('walletBalance').lean(),
      WalletTransaction.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(40).lean(),
    ]);
    res.json({
      balance: Number(userDoc?.walletBalance) || 0,
      transactions,
    });
  } catch (err) {
    next(err);
  }
}

export async function topUpWallet(req, res, next) {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount < 100 || amount > 100000) {
      return res.status(400).json({ error: 'Top-up amount must be between ₹100 and ₹1,00,000.' });
    }
    const rounded = Math.round(amount);
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { walletBalance: rounded } },
      { new: true }
    ).select('walletBalance');

    const tx = await WalletTransaction.create({
      userId: req.user._id,
      type: 'credit',
      amount: rounded,
      balanceAfter: updatedUser.walletBalance,
      description: safeText(req.body?.note, 120) || 'Prepaid wallet recharge',
      referenceId: `TOPUP-${Date.now().toString(36).toUpperCase()}`,
    });

    res.status(201).json({ balance: updatedUser.walletBalance, transaction: tx });
  } catch (err) {
    next(err);
  }
}

export async function getSpendAnalytics(req, res, next) {
  try {
    const filter = req.user.role === 'admin' ? {} : { customerId: req.user._id };
    const shipments = await Shipment.find({
      ...filter,
      currentStatus: { $ne: 'Cancelled' },
    })
      .select('serviceType zone estimatedCharge carbonKg createdAt pickupAddress.city deliveryAddress.city trackingId currentStatus insurancePremium')
      .sort({ createdAt: 1 })
      .lean();

    const byServiceMap = new Map();
    const byRouteMap = new Map();
    const byMonthMap = new Map();
    let totalSpend = 0;
    let totalCarbonKg = 0;
    let totalInsurance = 0;

    for (const s of shipments) {
      const charge = Number(s.estimatedCharge) || 0;
      const carbon = Number(s.carbonKg) || 0;
      totalSpend += charge;
      totalCarbonKg += carbon;
      totalInsurance += Number(s.insurancePremium) || 0;

      byServiceMap.set(s.serviceType, (byServiceMap.get(s.serviceType) || 0) + charge);
      const routeKey = `${s.pickupAddress?.city || 'Origin'} → ${s.deliveryAddress?.city || 'Dest'}`;
      byRouteMap.set(routeKey, (byRouteMap.get(routeKey) || 0) + charge);

      const d = new Date(s.createdAt);
      const monthKey = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      const existing = byMonthMap.get(monthKey) || { month: monthKey, spend: 0, parcels: 0, carbonKg: 0 };
      existing.spend += charge;
      existing.parcels += 1;
      existing.carbonKg = Number((existing.carbonKg + carbon).toFixed(2));
      byMonthMap.set(monthKey, existing);
    }

    res.json({
      summary: {
        totalSpend: Math.round(totalSpend),
        shipmentCount: shipments.length,
        avgCostPerParcel: shipments.length ? Math.round(totalSpend / shipments.length) : 0,
        totalCarbonKg: Number(totalCarbonKg.toFixed(2)),
        totalInsurance: Math.round(totalInsurance),
      },
      byService: Array.from(byServiceMap.entries()).map(([name, amount]) => ({ name, amount: Math.round(amount) })),
      byRoute: Array.from(byRouteMap.entries())
        .map(([route, amount]) => ({ route, amount: Math.round(amount) }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 6),
      byMonth: Array.from(byMonthMap.values()),
    });
  } catch (err) {
    next(err);
  }
}

// --- Recurring Pickups ---
export async function listRecurringPickups(req, res, next) {
  try {
    const filter = req.user.role === 'admin' ? {} : { userId: req.user._id };
    const pickups = await RecurringPickup.find(filter).sort({ updatedAt: -1 }).lean();
    res.json({ pickups });
  } catch (err) {
    next(err);
  }
}

export async function createRecurringPickup(req, res, next) {
  try {
    const label = safeText(req.body?.label, 80);
    if (!label) return res.status(400).json({ error: 'Schedule label is required.' });
    const pickup = await RecurringPickup.create({
      userId: req.user._id,
      label,
      pickupAddress: req.body.pickupAddress,
      deliveryAddress: req.body.deliveryAddress,
      parcelType: safeText(req.body?.parcelType, 60) || 'General Merchandise',
      serviceType: safeText(req.body?.serviceType, 40) || 'Express',
      weightKg: Math.max(0.1, Number(req.body?.weightKg) || 1.5),
      dimensions: req.body?.dimensions || { lengthCm: 28, widthCm: 20, heightCm: 12 },
      frequency: ['daily', 'weekly', 'biweekly', 'monthly'].includes(req.body?.frequency)
        ? req.body.frequency
        : 'weekly',
      pickupSlot: PICKUP_SLOTS.includes(req.body?.pickupSlot) ? req.body.pickupSlot : PICKUP_SLOTS[0],
      nextRunDate: safeText(req.body?.nextRunDate, 24) || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      isActive: true,
    });
    res.status(201).json({ pickup });
  } catch (err) {
    next(err);
  }
}

export async function toggleRecurringPickup(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid schedule ID.' });
    }
    const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, userId: req.user._id };
    const existing = await RecurringPickup.findOne(filter);
    if (!existing) return res.status(404).json({ error: 'Recurring pickup schedule not found.' });
    existing.isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !existing.isActive;
    await existing.save();
    res.json({ pickup: existing });
  } catch (err) {
    next(err);
  }
}

export async function deleteRecurringPickup(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid schedule ID.' });
    }
    const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, userId: req.user._id };
    const deleted = await RecurringPickup.findOneAndDelete(filter).lean();
    if (!deleted) return res.status(404).json({ error: 'Schedule not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function runRecurringPickupNow(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid schedule ID.' });
    }
    const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, userId: req.user._id };
    const schedule = await RecurringPickup.findOne(filter);
    if (!schedule) return res.status(404).json({ error: 'Schedule not found.' });

    const zone = determineShippingZone(schedule.pickupAddress, schedule.deliveryAddress);
    const activeRule = await RateRule.findOne({ zone, serviceType: schedule.serviceType, isActive: true })
      .sort({ effectiveFrom: -1, updatedAt: -1 })
      .lean();
    const breakdown = calculateShippingQuote({
      weightKg: schedule.weightKg,
      dimensions: schedule.dimensions,
      serviceType: schedule.serviceType,
      zone,
      parcelType: schedule.parcelType,
      rateRule: activeRule,
    });
    const route = buildRouteWaypoints(schedule.pickupAddress, schedule.deliveryAddress, schedule.serviceType);
    const carbonKg = calculateCarbonEstimate({
      distanceKm: route.totalDistanceKm,
      weightKg: schedule.weightKg,
      serviceType: schedule.serviceType,
    }).kgCo2;

    const trackingId = generateTrackingId();
    const today = new Date().toISOString().slice(0, 10);
    const originService = checkPostalServiceability(schedule.pickupAddress.postalCode, schedule.pickupAddress.country);

    const shipment = await Shipment.create({
      trackingId,
      customerId: schedule.userId,
      pickupAddress: schedule.pickupAddress,
      deliveryAddress: schedule.deliveryAddress,
      parcelType: schedule.parcelType,
      weightKg: schedule.weightKg,
      dimensions: schedule.dimensions,
      handlingInstructions: `Repeat pickup from schedule: ${schedule.label}`,
      serviceType: schedule.serviceType,
      zone,
      estimatedCharge: breakdown.totalCharge,
      chargeBreakdown: breakdown,
      paymentStatus: 'Paid',
      currentStatus: 'Booked',
      pickupSchedule: { date: today, slot: schedule.pickupSlot },
      pickupOtp: generateHandoverOtp(),
      handoverOtp: '',
      carbonKg,
      slaDueAt: computeSlaDueAt(new Date(), schedule.serviceType),
    });

    await TrackingEvent.create({
      shipmentId: shipment._id,
      status: 'Booked',
      location: `${schedule.pickupAddress.city} Origin Desk`,
      hubCode: originService.hubCode || 'ORG-HUB',
      remarks: `Booked via recurring schedule "${schedule.label}".`,
      updatedBy: req.user._id,
      eventAt: new Date(),
    });

    const staffMember = await User.findOne({ role: 'staff', isActive: true }).sort({ createdAt: 1 }).lean();
    if (staffMember) {
      await ShipmentAssignment.create({
        shipmentId: shipment._id,
        staffId: staffMember._id,
        assignedAt: new Date(),
        assignmentStatus: 'Assigned',
      });
    }

    schedule.lastRunAt = new Date();
    schedule.runCount = (schedule.runCount || 0) + 1;
    await schedule.save();

    await createShipmentNotification({
      userId: schedule.userId,
      shipment,
      status: 'Booked',
      title: `Recurring Pickup Booked · ${shipment.trackingId}`,
      message: `Generated from "${schedule.label}" for ${today} (${schedule.pickupSlot}).`,
    });
    broadcastEvent('shipment_updated', { trackingId: shipment.trackingId, status: 'Booked' });

    res.status(201).json({ shipment, schedule });
  } catch (err) {
    next(err);
  }
}

// --- Claims & Exception Center ---
export async function listClaims(req, res, next) {
  try {
    const filter = req.user.role === 'admin' || req.user.role === 'staff' ? {} : { userId: req.user._id };
    const claims = await Claim.find(filter)
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();
    res.json({ claims });
  } catch (err) {
    next(err);
  }
}

export async function createClaim(req, res, next) {
  try {
    const trackingId = safeText(req.body?.trackingId, 32).toUpperCase();
    const rawType = safeText(req.body?.type, 32).toLowerCase().replace(/\s+/g, '_');
    const typeAlias = {
      missing_item: 'missing',
      lost: 'missing',
      address_issue: 'delay',
      customs_hold: 'customs_hold',
    };
    const type = typeAlias[rawType] || rawType;
    const description = safeText(req.body?.description, 600);
    const claimAmount = Math.max(0, Number(req.body?.claimAmount ?? req.body?.claimedAmount) || 0);

    if (!trackingId || !['damage', 'missing', 'delay', 'customs_hold'].includes(type) || description.length < 5) {
      return res.status(400).json({ error: 'Tracking ID, claim type, and detailed description are required.' });
    }

    const shipment = await Shipment.findOne({ trackingId }).lean();
    if (!shipment) return res.status(404).json({ error: `Shipment ${trackingId} not found.` });

    const isOwner = String(shipment.customerId) === String(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only file claims for your own shipments.' });
    }

    let photoDataUrl = '';
    const rawPhoto = req.body?.photoDataUrl || req.body?.evidencePhotoUrl;
    if (rawPhoto && typeof rawPhoto === 'string') {
      const trimmed = rawPhoto.trim();
      if (trimmed.length > 700000 || !SAFE_IMAGE_DATA_URL_RE.test(trimmed)) {
        return res.status(400).json({ error: 'Evidence photo must be PNG, JPEG, or WebP under 500 KB.' });
      }
      photoDataUrl = trimmed;
    }

    const claim = await Claim.create({
      shipmentId: shipment._id,
      trackingId: shipment.trackingId,
      userId: req.user._id,
      type,
      description,
      claimAmount,
      photoDataUrl,
      status: 'Open',
    });

    broadcastEvent('claim_updated', { trackingId: shipment.trackingId, status: 'Open' });
    res.status(201).json({ claim });
  } catch (err) {
    next(err);
  }
}

export async function updateClaimStatus(req, res, next) {
  try {
    if (!['admin', 'staff'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Only operations staff or administrators can update claims.' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid claim ID.' });
    }
    const status = safeText(req.body?.status, 32);
    if (!['Open', 'Under Review', 'Resolved', 'Rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid claim status.' });
    }
    const resolutionNote = safeText(req.body?.resolutionNote, 400);
    const updated = await Claim.findByIdAndUpdate(
      req.params.id,
      { $set: { status, resolutionNote, resolvedBy: req.user._id } },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ error: 'Claim not found.' });

    broadcastEvent('claim_updated', { trackingId: updated.trackingId, status });
    res.json({ claim: updated });
  } catch (err) {
    next(err);
  }
}

// --- Integrations: API Keys & Webhooks ---
export async function listIntegrations(req, res, next) {
  try {
    const filter = { userId: req.user._id };
    const [apiKeys, webhooks] = await Promise.all([
      ApiKey.find(filter).select('-keyHash').sort({ createdAt: -1 }).lean(),
      WebhookSubscription.find(filter).select('-secret').sort({ createdAt: -1 }).lean(),
    ]);
    res.json({
      apiKeys,
      webhooks,
      mcpEndpoint: '/api/mcp',
      mcpTools: MCP_TOOLS,
    });
  } catch (err) {
    next(err);
  }
}

export async function createApiKey(req, res, next) {
  try {
    const name = safeText(req.body?.name, 80);
    if (!name) return res.status(400).json({ error: 'API key label is required.' });
    const rawKey = `dtdc_live_${crypto.randomBytes(18).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const keyPrefix = rawKey.slice(0, 16);
    const doc = await ApiKey.create({
      userId: req.user._id,
      name,
      keyPrefix,
      keyHash,
      scopes: Array.isArray(req.body?.scopes) && req.body.scopes.length
        ? req.body.scopes.map((s) => safeText(s, 32))
        : ['tracking:read', 'quotes:read', 'mcp:read'],
      isActive: true,
    });
    res.status(201).json({
      apiKey: { _id: doc._id, name: doc.name, keyPrefix: doc.keyPrefix, scopes: doc.scopes, isActive: doc.isActive, createdAt: doc.createdAt },
      secretOnce: rawKey,
    });
  } catch (err) {
    next(err);
  }
}

export async function revokeApiKey(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid API key ID.' });
    await ApiKey.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function createWebhook(req, res, next) {
  try {
    const name = safeText(req.body?.name, 80);
    const url = safeText(req.body?.url, 300);
    if (!name || !/^https?:\/\/.+/.test(url)) {
      return res.status(400).json({ error: 'Provide a webhook name and valid http/https endpoint URL.' });
    }
    const events = Array.isArray(req.body?.events) && req.body.events.length
      ? req.body.events.map((e) => safeText(e, 48))
      : ['shipment.booked', 'shipment.status_updated', 'shipment.delivered'];
    const secret = `whsec_${crypto.randomBytes(16).toString('hex')}`;
    const doc = await WebhookSubscription.create({
      userId: req.user._id,
      name,
      url,
      events,
      secret,
      isActive: true,
    });
    res.status(201).json({
      webhook: { _id: doc._id, name: doc.name, url: doc.url, events: doc.events, isActive: doc.isActive, createdAt: doc.createdAt },
      signingSecretOnce: secret,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteWebhook(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid webhook ID.' });
    await WebhookSubscription.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
