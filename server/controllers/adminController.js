import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  AdminAuditLog,
  Claim,
  RateRule,
  Shipment,
  ShipmentAssignment,
  TrackingEvent,
  User,
} from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import { getRequiredOtpStage, SERVICE_TYPES, SHIPMENT_STATUSES, ZONES } from '../shared/shippingRules.js';
import { evaluateSlaStatus, generateHandoverOtp } from '../shared/logisticsIntelligence.js';
import { createShipmentNotification } from '../services/notificationService.js';
import { broadcastEvent } from '../services/realtimeService.js';

function otpMatches(expected, provided) {
  const a = String(expected || '').trim();
  const b = String(provided || '').trim();
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export async function listShipments(req, res, next) {
  try {
    const status = safeText(req.query.status, 40);
    const search = safeText(req.query.search, 80);
    const fromDate = safeText(req.query.fromDate, 32);
    const toDate = safeText(req.query.toDate, 32);

    const filter = {};
    if (status && status !== 'All' && SHIPMENT_STATUSES.includes(status)) {
      filter.currentStatus = status;
    }
    if (fromDate || toDate) {
      filter.createdAt = {};
      if (fromDate) filter.createdAt.$gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { trackingId: { $regex: escaped, $options: 'i' } },
        { 'pickupAddress.city': { $regex: escaped, $options: 'i' } },
        { 'deliveryAddress.city': { $regex: escaped, $options: 'i' } },
        { 'deliveryAddress.contactName': { $regex: escaped, $options: 'i' } },
      ];
    }

    const [shipments, allMatchingForStats] = await Promise.all([
      Shipment.find(filter)
        .select('-pickupOtp -handoverOtp')
        .populate('customerId', 'name email phone')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Shipment.find(filter.createdAt ? { createdAt: filter.createdAt } : {})
        .select('currentStatus estimatedCharge')
        .lean(),
    ]);

    const shipmentIds = shipments.map((s) => s._id);
    const assignments = shipmentIds.length
      ? await ShipmentAssignment.find({ shipmentId: { $in: shipmentIds } })
          .populate('staffId', 'name email isActive')
          .lean()
      : [];
    const assignmentByShipment = new Map();
    for (const a of assignments) {
      assignmentByShipment.set(String(a.shipmentId), a);
    }

    const enrichedShipments = shipments.map((s) => {
      const assignment = assignmentByShipment.get(String(s._id));
      const staff = assignment?.staffId && typeof assignment.staffId === 'object' ? assignment.staffId : null;
      return {
        ...s,
        assignedStaff: staff
          ? { _id: staff._id, name: staff.name, email: staff.email, isActive: staff.isActive }
          : null,
        assignmentStatus: assignment?.assignmentStatus || null,
      };
    });

    const statusCounts = {};
    for (const s of SHIPMENT_STATUSES) statusCounts[s] = 0;
    let totalRevenue = 0;
    for (const item of allMatchingForStats) {
      statusCounts[item.currentStatus] = (statusCounts[item.currentStatus] || 0) + 1;
      totalRevenue += Number(item.estimatedCharge) || 0;
    }

    res.json({
      shipments: enrichedShipments,
      stats: {
        totalShipments: allMatchingForStats.length,
        totalRevenue,
        statusCounts,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function overrideShipment(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid shipment identifier.' });
    }
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment not found.' });
    }

    const reason = safeText(req.body?.reason, 400);
    if (!reason || reason.length < 4) {
      return res.status(400).json({ error: 'An administrative reason (at least 4 characters) is required for audited edits.' });
    }

    const actions = [];
    const nextStatus = safeText(req.body?.currentStatus, 40);
    let statusChangedTo = '';
    if (nextStatus && SHIPMENT_STATUSES.includes(nextStatus) && nextStatus !== shipment.currentStatus) {
      const prev = shipment.currentStatus;
      const providedOtp = safeText(
        req.body?.verificationOtp ||
          req.body?.otp ||
          req.body?.pickupOtp ||
          req.body?.deliveryOtp ||
          req.body?.handoverOtp,
        16
      );

      let otpRemarkSuffix = '';
      const isBeforePickup = prev === 'Booked' || prev === 'Pickup Scheduled';
      const movesPastPickup = ['Picked Up', 'In Transit', 'Out for Delivery', 'Delivery Attempted'].includes(nextStatus);

      if (nextStatus === 'Delivered' && isBeforePickup && !shipment.pickupVerifiedAt) {
        return res.status(400).json({
          error:
            "This order has not passed Pickup OTP verification yet. Move it to Picked Up first using the customer's 4-digit Pickup OTP.",
        });
      }

      const requiredStage =
        getRequiredOtpStage(prev, nextStatus) ||
        (isBeforePickup && movesPastPickup && !shipment.pickupVerifiedAt ? 'pickup' : null);

      if (requiredStage === 'pickup') {
        if (!shipment.pickupOtp) {
          shipment.pickupOtp = generateHandoverOtp();
          await shipment.save();
          return res.status(400).json({
            error:
              "Pickup OTP is now active on the customer's tracking dashboard. Ask the customer for their exact 4-digit Pickup OTP and enter it to continue.",
          });
        }
        if (!providedOtp) {
          return res.status(400).json({
            error:
              "Pickup OTP is required. Enter the exact 4-digit Pickup OTP shown on the customer's tracking dashboard.",
          });
        }
        if (!otpMatches(shipment.pickupOtp, providedOtp)) {
          return res.status(400).json({
            error:
              "Invalid Pickup OTP. It does not match the customer's live 4-digit Pickup OTP.",
          });
        }
        shipment.pickupVerifiedAt = new Date();
        shipment.pickupVerifiedBy = req.user._id;
        otpRemarkSuffix = ' [Pickup OTP verified]';
        actions.push('Pickup OTP verified');
      } else if (requiredStage === 'delivery') {
        if (!shipment.handoverOtp) {
          shipment.handoverOtp = generateHandoverOtp();
          await shipment.save();
          return res.status(400).json({
            error:
              "Delivery Handover OTP is now active on the customer's tracking dashboard. Ask the customer for their exact 4-digit Delivery OTP and enter it to complete delivery.",
          });
        }
        if (!providedOtp) {
          return res.status(400).json({
            error:
              "Delivery Handover OTP is required. Enter the exact 4-digit Delivery OTP shown on the customer's tracking dashboard.",
          });
        }
        if (!otpMatches(shipment.handoverOtp, providedOtp)) {
          return res.status(400).json({
            error:
              "Invalid Delivery OTP. It does not match the customer's live 4-digit Delivery OTP.",
          });
        }
        shipment.deliveryVerifiedAt = new Date();
        shipment.deliveryVerifiedBy = req.user._id;
        otpRemarkSuffix = ' [Delivery OTP verified]';
        actions.push('Delivery OTP verified');
      }

      shipment.currentStatus = nextStatus;
      statusChangedTo = nextStatus;
      if (nextStatus === 'Out for Delivery' && !shipment.handoverOtp) {
        shipment.handoverOtp = generateHandoverOtp();
      }
      actions.push(`Status corrected ${prev} -> ${nextStatus}`);

      await TrackingEvent.create({
        shipmentId: shipment._id,
        status: nextStatus,
        location: safeText(req.body?.location, 120) || 'Operations Control Desk',
        hubCode: 'ADM-OPS',
        remarks: `Admin override: ${reason}${otpRemarkSuffix}`,
        updatedBy: req.user._id,
        eventAt: new Date(),
      });
    }

    if (typeof req.body?.handlingInstructions === 'string') {
      shipment.handlingInstructions = safeText(req.body.handlingInstructions, 300);
      actions.push('Updated handling instructions');
    }

    const assignStaffId = safeText(req.body?.assignStaffId, 40);
    if (assignStaffId && mongoose.isValidObjectId(assignStaffId)) {
      const staff = await User.findOne({ _id: assignStaffId, role: 'staff', isActive: true }).lean();
      if (!staff) {
        return res.status(400).json({ error: 'Selected staff member is not active.' });
      }
      await ShipmentAssignment.findOneAndUpdate(
        { shipmentId: shipment._id },
        { $set: { staffId: staff._id, assignedAt: new Date(), assignmentStatus: 'Assigned' } },
        { upsert: true }
      );
      actions.push(`Assigned to ${staff.name}`);
    }

    await shipment.save();

    if (statusChangedTo) {
      if (statusChangedTo === 'Out for Delivery') {
        await createShipmentNotification({
          userId: shipment.customerId,
          shipment,
          status: statusChangedTo,
          title: `${shipment.trackingId} · Out for Delivery`,
          message: 'Your parcel is out for delivery. A live 4-digit Delivery Handover OTP is now visible on your tracking dashboard.',
        });
      }
      broadcastEvent('shipment_updated', {
        trackingId: shipment.trackingId,
        status: statusChangedTo,
        location: safeText(req.body?.location, 120) || 'Operations Control Desk',
      });
    }

    await AdminAuditLog.create({
      adminId: req.user._id,
      entityType: 'Shipment',
      entityId: shipment._id,
      action: actions.join('; ') || 'Edited shipment record',
      reason,
    });

    const latestAssignment = await ShipmentAssignment.findOne({ shipmentId: shipment._id })
      .populate('staffId', 'name email isActive')
      .lean();
    const assignedStaff =
      latestAssignment?.staffId && typeof latestAssignment.staffId === 'object'
        ? {
            _id: latestAssignment.staffId._id,
            name: latestAssignment.staffId.name,
            email: latestAssignment.staffId.email,
            isActive: latestAssignment.staffId.isActive,
          }
        : null;

    const safeShipment = shipment.toObject();
    delete safeShipment.pickupOtp;
    delete safeShipment.handoverOtp;
    safeShipment.assignedStaff = assignedStaff;
    safeShipment.assignmentStatus = latestAssignment?.assignmentStatus || null;
    res.json({ shipment: safeShipment });
  } catch (err) {
    next(err);
  }
}

export async function listRates(_req, res, next) {
  try {
    const rates = await RateRule.find().sort({ zone: 1, serviceType: 1, updatedAt: -1 }).lean();
    res.json({ rates });
  } catch (err) {
    next(err);
  }
}

export async function createRate(req, res, next) {
  try {
    const zone = safeText(req.body?.zone, 40);
    const serviceType = safeText(req.body?.serviceType, 40);
    const baseCharge = Number(req.body?.baseCharge);
    const perKgCharge = Number(req.body?.perKgCharge);
    const minCharge = Number(req.body?.minCharge);
    const isActive = req.body?.isActive !== false;

    if (!ZONES.includes(zone) || !SERVICE_TYPES.includes(serviceType)) {
      return res.status(400).json({ error: 'Valid shipping zone and service type are required.' });
    }
    if (
      !Number.isFinite(baseCharge) ||
      baseCharge < 0 ||
      !Number.isFinite(perKgCharge) ||
      perKgCharge < 0 ||
      !Number.isFinite(minCharge) ||
      minCharge < 0
    ) {
      return res.status(400).json({ error: 'Rate amounts must be non-negative numbers.' });
    }

    if (isActive) {
      await RateRule.updateMany({ zone, serviceType, isActive: true }, { $set: { isActive: false } });
    }

    const rate = await RateRule.create({
      zone,
      serviceType,
      baseCharge,
      perKgCharge,
      minCharge,
      effectiveFrom: req.body?.effectiveFrom ? new Date(req.body.effectiveFrom) : new Date(),
      isActive,
    });

    await AdminAuditLog.create({
      adminId: req.user._id,
      entityType: 'RateRule',
      entityId: rate._id,
      action: `Created ${zone} / ${serviceType} rate rule`,
      reason: `Base ₹${baseCharge}, Per kg ₹${perKgCharge}, Min ₹${minCharge}`,
    });

    res.status(201).json({ rate });
  } catch (err) {
    next(err);
  }
}

export async function updateRate(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid rate rule identifier.' });
    }
    const rate = await RateRule.findById(req.params.id);
    if (!rate) {
      return res.status(404).json({ error: 'Rate rule not found.' });
    }

    if (req.body?.baseCharge !== undefined) {
      const val = Number(req.body.baseCharge);
      if (!Number.isFinite(val) || val < 0) return res.status(400).json({ error: 'Base charge cannot be negative.' });
      rate.baseCharge = val;
    }
    if (req.body?.perKgCharge !== undefined) {
      const val = Number(req.body.perKgCharge);
      if (!Number.isFinite(val) || val < 0) return res.status(400).json({ error: 'Per-kg charge cannot be negative.' });
      rate.perKgCharge = val;
    }
    if (req.body?.minCharge !== undefined) {
      const val = Number(req.body.minCharge);
      if (!Number.isFinite(val) || val < 0) return res.status(400).json({ error: 'Minimum charge cannot be negative.' });
      rate.minCharge = val;
    }
    if (typeof req.body?.isActive === 'boolean') {
      if (req.body.isActive) {
        await RateRule.updateMany(
          { zone: rate.zone, serviceType: rate.serviceType, _id: { $ne: rate._id } },
          { $set: { isActive: false } }
        );
      }
      rate.isActive = req.body.isActive;
    }

    await rate.save();

    await AdminAuditLog.create({
      adminId: req.user._id,
      entityType: 'RateRule',
      entityId: rate._id,
      action: `Updated ${rate.zone} / ${rate.serviceType} rate`,
      reason: `Base ₹${rate.baseCharge}, Per kg ₹${rate.perKgCharge}, Active: ${rate.isActive}`,
    });

    res.json({ rate });
  } catch (err) {
    next(err);
  }
}

export async function listUsers(_req, res, next) {
  try {
    const [users, counts] = await Promise.all([
      User.find().select('-passwordHash').sort({ createdAt: 1, email: 1 }).lean(),
      ShipmentAssignment.aggregate([
        {
          $group: {
            _id: '$staffId',
            total: { $sum: 1 },
            active: {
              $sum: {
                $cond: [{ $ne: ['$assignmentStatus', 'Completed'] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c]));
    const enrichedUsers = users.map((u) => {
      const c = countMap.get(String(u._id));
      return {
        ...u,
        assignedCount: c ? c.total : 0,
        activeAssignedCount: c ? c.active : 0,
      };
    });
    res.json({ users: enrichedUsers });
  } catch (err) {
    next(err);
  }
}

export async function createUser(req, res, next) {
  try {
    const name = safeText(req.body?.name, 100);
    const email = safeText(req.body?.email, 140).toLowerCase();
    const phone = safeText(req.body?.phone, 24);
    const role = safeText(req.body?.role, 20);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !email || !phone || password.length < 6) {
      return res.status(400).json({ error: 'Name, email, phone, and password (min 6 chars) are required.' });
    }
    if (!['customer', 'staff', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Role must be customer, staff, or admin.' });
    }
    const exists = await User.exists({ email });
    if (exists) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      name,
      email,
      phone,
      role,
      passwordHash,
      isActive: true,
    });

    await AdminAuditLog.create({
      adminId: req.user._id,
      entityType: 'User',
      entityId: created._id,
      action: `Provisioned ${role} account`,
      reason: `Created user ${email}`,
    });

    const safeUser = created.toObject();
    delete safeUser.passwordHash;
    res.status(201).json({ user: safeUser });
  } catch (err) {
    next(err);
  }
}

export async function updateUserStatus(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid user identifier.' });
    }
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
    }
    const isActive = Boolean(req.body?.isActive);
    const updated = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive } },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }

    await AdminAuditLog.create({
      adminId: req.user._id,
      entityType: 'User',
      entityId: updated._id,
      action: isActive ? 'Activated user account' : 'Deactivated user account',
      reason: safeText(req.body?.reason, 300) || `Updated account status for ${updated.email}`,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogs(_req, res, next) {
  try {
    const logs = await AdminAuditLog.find()
      .populate('adminId', 'name email')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ logs });
  } catch (err) {
    next(err);
  }
}

export async function getSlaAnalytics(_req, res, next) {
  try {
    const [shipments, openClaims] = await Promise.all([
      Shipment.find({ currentStatus: { $ne: 'Cancelled' } })
        .select('trackingId serviceType zone currentStatus createdAt updatedAt slaDueAt pickupAddress.city deliveryAddress.city estimatedCharge')
        .sort({ createdAt: -1 })
        .lean(),
      Claim.countDocuments({ status: { $in: ['Open', 'Under Review'] } }),
    ]);

    const now = new Date();
    const counts = { onTime: 0, atRisk: 0, delayed: 0, completed: 0 };
    const corridorMap = new Map();
    const alerts = [];

    for (const s of shipments) {
      const sla = evaluateSlaStatus(s, now);
      if (sla.status === 'Completed') counts.completed += 1;
      else if (sla.status === 'Delayed') counts.delayed += 1;
      else if (sla.status === 'At Risk') counts.atRisk += 1;
      else counts.onTime += 1;

      if (sla.status === 'Delayed' || sla.status === 'At Risk') {
        alerts.push({
          _id: s._id,
          trackingId: s.trackingId,
          route: `${s.pickupAddress?.city || ''} → ${s.deliveryAddress?.city || ''}`,
          serviceType: s.serviceType,
          currentStatus: s.currentStatus,
          slaStatus: sla.status,
          hoursRemaining: sla.hoursRemaining,
        });
      }

      const corridor = `${s.pickupAddress?.city || 'Origin'} → ${s.deliveryAddress?.city || 'Dest'}`;
      const ageHours = Math.max(
        4,
        Math.round((new Date(s.currentStatus === 'Delivered' ? s.updatedAt : now).getTime() - new Date(s.createdAt).getTime()) / 3600000)
      );
      const entry = corridorMap.get(corridor) || { corridor, totalHours: 0, count: 0, delayed: 0 };
      entry.totalHours += ageHours;
      entry.count += 1;
      if (sla.status === 'Delayed') entry.delayed += 1;
      corridorMap.set(corridor, entry);
    }

    const corridors = Array.from(corridorMap.values())
      .map((c) => ({
        corridor: c.corridor,
        avgTransitHours: Math.round(c.totalHours / c.count),
        shipmentCount: c.count,
        delayedCount: c.delayed,
      }))
      .sort((a, b) => b.avgTransitHours - a.avgTransitHours)
      .slice(0, 8);

    res.json({
      counts,
      openClaims,
      totalActive: counts.onTime + counts.atRisk + counts.delayed,
      alerts: alerts.sort((a, b) => a.hoursRemaining - b.hoursRemaining).slice(0, 15),
      corridors,
    });
  } catch (err) {
    next(err);
  }
}
