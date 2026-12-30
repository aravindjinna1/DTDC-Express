import bcrypt from 'bcryptjs';
import {
  Address,
  AdminAuditLog,
  Claim,
  Notification,
  RateRule,
  RecurringPickup,
  Shipment,
  TrackingEvent,
  User,
  WalletTransaction,
} from '../models/index.js';
import {
  calculateShippingQuote,
  DEFAULT_RATE_RULES,
  determineShippingZone,
  PICKUP_SLOTS,
} from '../shared/shippingRules.js';
import {
  buildRouteWaypoints,
  calculateCarbonEstimate,
  computeSlaDueAt,
} from '../shared/logisticsIntelligence.js';
import { assignNextStaffRoundRobin } from '../services/assignmentService.js';

const ADDITIONAL_STAFF_ROSTER = [
  { name: 'Sneha Patel', email: 'sneha.ops@dtdc.demo', phone: '+91 99002 10001' },
  { name: 'Harish Reddy', email: 'harish.ops@dtdc.demo', phone: '+91 99002 10002' },
  { name: 'Divya Iyer', email: 'divya.ops@dtdc.demo', phone: '+91 99002 10003' },
  { name: 'Arjun Verma', email: 'arjun.ops@dtdc.demo', phone: '+91 99002 10004' },
  { name: 'Kavya Pillai', email: 'kavya.ops@dtdc.demo', phone: '+91 99002 10005' },
  { name: 'Siddharth Gupta', email: 'siddharth.ops@dtdc.demo', phone: '+91 99002 10006' },
  { name: 'Neha Joshi', email: 'neha.ops@dtdc.demo', phone: '+91 99002 10007' },
  { name: 'Manoj Kumar', email: 'manoj.ops@dtdc.demo', phone: '+91 99002 10008' },
  { name: 'Pooja Deshpande', email: 'pooja.ops@dtdc.demo', phone: '+91 99002 10009' },
  { name: 'Varun Shetty', email: 'varun.ops@dtdc.demo', phone: '+91 99002 10010' },
];

async function ensureSeededStaffRoster(staffHash) {
  const hash = staffHash || (await bcrypt.hash('Staff@123', 10));
  const baseTime = new Date('2026-01-01T09:00:00.000Z').getTime();
  for (let i = 0; i < ADDITIONAL_STAFF_ROSTER.length; i++) {
    const member = ADDITIONAL_STAFF_ROSTER[i];
    const exists = await User.exists({ email: member.email });
    if (!exists) {
      await User.create({
        name: member.name,
        email: member.email,
        passwordHash: hash,
        phone: member.phone,
        role: 'staff',
        isActive: true,
        createdAt: new Date(baseTime + (i + 3) * 60000),
      });
    }
  }
}

async function ensureExtendedFeaturesData(aravindUser) {
  if (!aravindUser) return;

  // Backfill carbonKg, two-stage OTPs, slaDueAt, and customs metadata on existing shipments
  const shipments = await Shipment.find({});
  const postPickupStatuses = new Set([
    'Picked Up',
    'In Transit',
    'Out for Delivery',
    'Delivery Attempted',
    'Delivered',
  ]);
  for (let i = 0; i < shipments.length; i++) {
    const s = shipments[i];
    let dirty = false;
    if (!s.pickupOtp) {
      s.pickupOtp = String(1000 + ((i * 1319 + 2741) % 9000));
      dirty = true;
    }
    if (postPickupStatuses.has(s.currentStatus) && !s.pickupVerifiedAt) {
      s.pickupVerifiedAt = s.createdAt || new Date();
      dirty = true;
    }
    if (
      (s.currentStatus === 'Out for Delivery' || s.currentStatus === 'Delivery Attempted') &&
      !s.handoverOtp
    ) {
      s.handoverOtp = String(1000 + ((i * 1731 + 4829) % 9000));
      dirty = true;
    }
    if (s.currentStatus === 'Delivered' && !s.deliveryVerifiedAt) {
      s.deliveryVerifiedAt = s.proofOfDelivery?.capturedAt || s.updatedAt || new Date();
      dirty = true;
    }
    if (!s.carbonKg || s.carbonKg <= 0) {
      const route = buildRouteWaypoints(s.pickupAddress, s.deliveryAddress, s.serviceType);
      s.carbonKg = calculateCarbonEstimate({
        distanceKm: route.totalDistanceKm,
        weightKg: s.weightKg,
        serviceType: s.serviceType,
      }).kgCo2;
      dirty = true;
    }
    if (!s.slaDueAt) {
      s.slaDueAt = computeSlaDueAt(s.createdAt, s.serviceType);
      dirty = true;
    }
    if (s.zone === 'International' && !s.customsData?.invoiceNumber) {
      s.customsData = {
        hsCode: s.parcelType === 'Electronics' ? '8517.13' : '6109.10',
        invoiceNumber: `INV-${s.trackingId.slice(-6)}`,
        contentsDescription: `${s.parcelType} commercial parcel shipment`,
        countryOfOrigin: 'India',
        exportReason: 'Commercial Sample',
        checklistConfirmed: true,
      };
      dirty = true;
    }
    if (dirty) {
      await s.save();
    }
  }

  // Ensure demo customer wallet has initial balance & ledger entries
  const txCount = await WalletTransaction.countDocuments({ userId: aravindUser._id });
  if (txCount === 0) {
    await User.findByIdAndUpdate(aravindUser._id, { $set: { walletBalance: 4250 } });
    await WalletTransaction.create([
      {
        userId: aravindUser._id,
        type: 'credit',
        amount: 5000,
        balanceAfter: 5000,
        description: 'Prepaid shipping wallet top-up',
        referenceId: 'WLT-INIT-01',
      },
      {
        userId: aravindUser._id,
        type: 'debit',
        amount: 750,
        balanceAfter: 4250,
        description: 'Express corridor dispatch settlement',
        referenceId: shipments[0]?.trackingId || 'DTDC90482174K',
      },
    ]);
  }

  // Ensure at least one recurring pickup schedule exists
  const recCount = await RecurringPickup.countDocuments({ userId: aravindUser._id });
  if (recCount === 0) {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await RecurringPickup.create({
      userId: aravindUser._id,
      label: 'Weekly Studio Stock Dispatch',
      pickupAddress: {
        contactName: 'Aravind Jinna',
        phone: '+91 98450 21490',
        line1: '42, 100 Feet Road, Indiranagar',
        line2: 'Near Metro Station',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Ananya Deshmukh',
        phone: '+91 98201 77412',
        line1: '18, Hill Road, Bandra West',
        line2: 'Suite 4B',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400050',
        country: 'India',
      },
      parcelType: 'Apparel',
      serviceType: 'Express',
      weightKg: 3.5,
      dimensions: { lengthCm: 34, widthCm: 24, heightCm: 18 },
      frequency: 'weekly',
      pickupSlot: 'Morning (09:00 - 12:00)',
      nextRunDate: tomorrow,
      isActive: true,
    });
  }

  // Ensure one sample delay inquiry claim exists for admin queue visibility
  const claimCount = await Claim.countDocuments({});
  if (claimCount === 0 && shipments.length > 0) {
    const target = shipments.find((s) => s.currentStatus === 'In Transit') || shipments[0];
    await Claim.create({
      shipmentId: target._id,
      trackingId: target.trackingId,
      userId: aravindUser._id,
      type: 'delay',
      description: 'Requesting priority line-haul check for weekend event delivery.',
      claimAmount: 0,
      status: 'Under Review',
    });
  }
}

async function ensureInternationalRatesAndSamples(aravindUser, priyaUser) {
  for (const rule of DEFAULT_RATE_RULES) {
    const exists = await RateRule.exists({ zone: rule.zone, serviceType: rule.serviceType });
    if (!exists) {
      await RateRule.create({
        ...rule,
        effectiveFrom: new Date(Date.now() - 10 * 86400000),
        isActive: true,
      });
    }
  }

  if (!aravindUser) return;
  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600000);
  const todayStr = new Date().toISOString().slice(0, 10);

  const intlSamples = [
    {
      trackingId: 'DTDC88410293S',
      customerId: aravindUser._id,
      pickupAddress: {
        contactName: 'Aravind Jinna',
        phone: '+91 98450 21490',
        line1: '42 12th Main Road, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Wei Lin Tan',
        phone: '+65 6789 4410',
        line1: '10 Marina Boulevard, Marina Bay',
        city: 'Singapore',
        state: 'Central Region',
        postalCode: '018956',
        country: 'Singapore',
      },
      parcelType: 'Electronics',
      weightKg: 3.2,
      dimensions: { lengthCm: 36, widthCm: 26, heightCm: 16 },
      handlingInstructions: 'International Air Freight — commercial invoice enclosed.',
      serviceType: 'International Air',
      currentStatus: 'In Transit',
      createdAt: hoursAgo(34),
      events: [
        {
          status: 'Booked',
          location: 'Indiranagar Export Desk, Bengaluru',
          hubCode: 'BLR-INT',
          remarks: 'International Air Cargo booking confirmed and customs invoice verified.',
          updatedBy: aravindUser._id,
          eventAt: hoursAgo(34),
        },
        {
          status: 'Picked Up',
          location: 'Bengaluru Export Van Fleet',
          hubCode: 'BLR-PKP',
          remarks: 'Collected from studio and sealed for export screening.',
          updatedBy: priyaUser?._id,
          eventAt: hoursAgo(30),
        },
        {
          status: 'In Transit',
          location: 'Kempegowda International Air Cargo -> Singapore Changi Gateway',
          hubCode: 'SIN-PORT',
          remarks: 'Cleared export customs and boarded widebody freighter to Singapore.',
          updatedBy: priyaUser?._id,
          eventAt: hoursAgo(11),
        },
      ],
    },
    {
      trackingId: 'DTDC88420914O',
      customerId: aravindUser._id,
      pickupAddress: {
        contactName: 'Aravind Jinna',
        phone: '+91 98450 21490',
        line1: '42 12th Main Road, Indiranagar',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600001',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Tariq Al Mansoor',
        phone: '+971 50 482 1900',
        line1: 'Jebel Ali Logistics Park, Gate 4',
        city: 'Dubai',
        state: 'Dubai',
        postalCode: '00000',
        country: 'United Arab Emirates',
      },
      parcelType: 'General Merchandise',
      weightKg: 14.5,
      dimensions: { lengthCm: 54, widthCm: 42, heightCm: 34 },
      handlingInstructions: 'Moisture-barrier ocean container pallet.',
      serviceType: 'International Sea',
      currentStatus: 'In Transit',
      createdAt: hoursAgo(120),
      events: [
        {
          status: 'Booked',
          location: 'Chennai Port Export Desk',
          hubCode: 'MAA-HUB',
          remarks: 'Ocean freight container slot reserved on Arabian Sea corridor.',
          updatedBy: aravindUser._id,
          eventAt: hoursAgo(120),
        },
        {
          status: 'Picked Up',
          location: 'Chennai Port Terminal CFS',
          hubCode: 'MAA-SEA',
          remarks: 'Pallet consolidated into DTDC sealed ocean container.',
          updatedBy: priyaUser?._id,
          eventAt: hoursAgo(102),
        },
        {
          status: 'In Transit',
          location: 'En Route · Chennai Port -> Jebel Ali Sea Terminal, Dubai',
          hubCode: 'DXB-AIR',
          remarks: 'Container vessel sailing on schedule across Arabian Sea lane.',
          updatedBy: priyaUser?._id,
          eventAt: hoursAgo(26),
        },
      ],
    },
  ];

  for (const def of intlSamples) {
    const exists = await Shipment.exists({ trackingId: def.trackingId });
    if (exists) continue;
    const zone = determineShippingZone(def.pickupAddress, def.deliveryAddress);
    const matchingRule = await RateRule.findOne({ zone, serviceType: def.serviceType, isActive: true }).lean();
    const breakdown = calculateShippingQuote({
      weightKg: def.weightKg,
      dimensions: def.dimensions,
      serviceType: def.serviceType,
      zone,
      parcelType: def.parcelType,
      rateRule: matchingRule,
    });
    const shipment = await Shipment.create({
      trackingId: def.trackingId,
      customerId: def.customerId,
      pickupAddress: def.pickupAddress,
      deliveryAddress: def.deliveryAddress,
      parcelType: def.parcelType,
      weightKg: def.weightKg,
      dimensions: def.dimensions,
      handlingInstructions: def.handlingInstructions,
      serviceType: def.serviceType,
      zone,
      estimatedCharge: breakdown.totalCharge,
      chargeBreakdown: breakdown,
      paymentStatus: 'Paid',
      currentStatus: def.currentStatus,
      pickupSchedule: { date: todayStr, slot: PICKUP_SLOTS[0] },
      createdAt: def.createdAt,
    });
    await TrackingEvent.create(
      def.events.map((ev) => ({
        shipmentId: shipment._id,
        status: ev.status,
        location: ev.location,
        hubCode: ev.hubCode,
        remarks: ev.remarks,
        updatedBy: ev.updatedBy || aravindUser._id,
        eventAt: ev.eventAt,
      }))
    );
    await assignNextStaffRoundRobin(shipment._id, 'In Progress', def.createdAt);
  }
}

export async function seedInitialData() {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    await ensureSeededStaffRoster();
    const aravindUser = await User.findOne({ email: 'aravind@customer.demo' }).lean();
    const priyaUser = await User.findOne({ email: 'priya.ops@dtdc.demo' }).lean();
    await ensureInternationalRatesAndSamples(aravindUser, priyaUser);

    const existingNotifs = await Notification.countDocuments();
    if (existingNotifs === 0) {
      if (aravindUser) {
        const s1 = await Shipment.findOne({ trackingId: 'DTDC90482174K' });
        const s2 = await Shipment.findOne({ trackingId: 'DTDC77319042M' });
        const s3 = await Shipment.findOne({ trackingId: 'DTDC55128490R' });
        const todayStr = new Date().toISOString().slice(0, 10);

        await Shipment.updateMany(
          { $or: [{ 'pickupSchedule.date': { $exists: false } }, { 'pickupSchedule.date': '' }] },
          { $set: { pickupSchedule: { date: todayStr, slot: PICKUP_SLOTS[1] } } }
        );
        if (s3 && !s3.proofOfDelivery?.confirmationCode) {
          s3.proofOfDelivery = {
            recipientName: 'Aravind Jinna',
            confirmationCode: '4829',
            notes: 'Handed over at Indiranagar Studio reception.',
            capturedAt: new Date(Date.now() - 22 * 3600000),
            capturedBy: priyaUser?._id,
          };
          await s3.save();
        }

        const notifSeed = [];
        if (s1) {
          notifSeed.push({
            userId: aravindUser._id,
            shipmentId: s1._id,
            trackingId: s1.trackingId,
            title: `${s1.trackingId} · Out for Delivery`,
            message: 'Dispatched with courier associate from Bandra West Last-Mile Hub, Mumbai.',
            eventStatus: 'Out for Delivery',
            isRead: false,
            createdAt: new Date(Date.now() - 2 * 3600000),
          });
        }
        if (s2) {
          notifSeed.push({
            userId: aravindUser._id,
            shipmentId: s2._id,
            trackingId: s2.trackingId,
            title: `${s2.trackingId} · In Transit`,
            message: 'Departed Bengaluru Air Freight Terminal for New Delhi IGI Cargo.',
            eventStatus: 'In Transit',
            isRead: false,
            createdAt: new Date(Date.now() - 6 * 3600000),
          });
        }
        if (s3) {
          notifSeed.push({
            userId: aravindUser._id,
            shipmentId: s3._id,
            trackingId: s3.trackingId,
            title: `Parcel Delivered · ${s3.trackingId}`,
            message: 'Signed by Aravind Jinna at Indiranagar, Bengaluru (Confirmation Code: 4829).',
            eventStatus: 'Delivered',
            isRead: true,
            createdAt: new Date(Date.now() - 22 * 3600000),
          });
        }
        if (notifSeed.length > 0) {
          await Notification.create(notifSeed);
        }
      }
    }
    await ensureExtendedFeaturesData(aravindUser);
    return;
  }

  const [customerHash, staffHash, adminHash] = await Promise.all([
    bcrypt.hash('Customer@123', 10),
    bcrypt.hash('Staff@123', 10),
    bcrypt.hash('Admin@123', 10),
  ]);

  const seedBaseTime = new Date('2026-01-01T09:00:00.000Z').getTime();
  const [aravind, meera, priyaStaff, karthikStaff, rajeshAdmin] = await User.create([
    {
      name: 'Aravind Jinna',
      email: 'aravind@customer.demo',
      passwordHash: customerHash,
      phone: '+91 98450 21490',
      role: 'customer',
      isActive: true,
      createdAt: new Date(seedBaseTime - 120000),
    },
    {
      name: 'Meera Krishnan',
      email: 'meera@customer.demo',
      passwordHash: customerHash,
      phone: '+91 98201 44312',
      role: 'customer',
      isActive: true,
      createdAt: new Date(seedBaseTime - 60000),
    },
    {
      name: 'Priya Nair',
      email: 'priya.ops@dtdc.demo',
      passwordHash: staffHash,
      phone: '+91 99001 77420',
      role: 'staff',
      isActive: true,
      createdAt: new Date(seedBaseTime + 60000),
    },
    {
      name: 'Karthik Rao',
      email: 'karthik.ops@dtdc.demo',
      passwordHash: staffHash,
      phone: '+91 99001 88105',
      role: 'staff',
      isActive: true,
      createdAt: new Date(seedBaseTime + 120000),
    },
    {
      name: 'Rajesh Menon',
      email: 'rajesh.admin@dtdc.demo',
      passwordHash: adminHash,
      phone: '+91 98110 55001',
      role: 'admin',
      isActive: true,
      createdAt: new Date(seedBaseTime),
    },
  ]);

  await ensureSeededStaffRoster(staffHash);

  await Address.create([
    {
      userId: aravind._id,
      contactName: 'Aravind Jinna',
      phone: '+91 98450 21490',
      line1: '42 12th Main Road, HAL 2nd Stage',
      line2: 'Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      country: 'India',
      label: 'Studio Office',
    },
    {
      userId: aravind._id,
      contactName: 'Ananya Deshmukh',
      phone: '+91 98204 51120',
      line1: '18 Turner Road, Bandra West',
      line2: 'Near Pali Hill',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400050',
      country: 'India',
      label: 'Mumbai Client',
    },
    {
      userId: aravind._id,
      contactName: 'Vikram Sethi',
      phone: '+91 98112 73901',
      line1: '74 Jor Bagh Road',
      line2: 'Block B',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110003',
      country: 'India',
      label: 'Delhi Depot',
    },
  ]);

  const rateDocs = await RateRule.create(
    DEFAULT_RATE_RULES.map((rule) => ({
      ...rule,
      effectiveFrom: new Date(Date.now() - 15 * 86400000),
      isActive: true,
    }))
  );

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600000);

  const sampleDefs = [
    {
      trackingId: 'DTDC90482174K',
      customerId: aravind._id,
      pickupAddress: {
        contactName: 'Aravind Jinna',
        phone: '+91 98450 21490',
        line1: '42 12th Main Road, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Ananya Deshmukh',
        phone: '+91 98204 51120',
        line1: '18 Turner Road, Bandra West',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400050',
        country: 'India',
      },
      parcelType: 'Electronics',
      weightKg: 2.4,
      dimensions: { lengthCm: 32, widthCm: 24, heightCm: 14 },
      handlingInstructions: 'Keep upright. Require signature on delivery.',
      serviceType: 'Express',
      currentStatus: 'Out for Delivery',
      createdAt: hoursAgo(28),
      events: [
        {
          status: 'Booked',
          location: 'Indiranagar Digital Desk, Bengaluru',
          hubCode: 'BLR-IND',
          remarks: 'Booking confirmed and airwaybill generated.',
          updatedBy: aravind._id,
          eventAt: hoursAgo(28),
        },
        {
          status: 'Picked Up',
          location: 'Bengaluru East Pickup Van',
          hubCode: 'BLR-PKP',
          remarks: 'Parcel collected from sender and sealed.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(25),
        },
        {
          status: 'In Transit',
          location: 'Bengaluru Kempegowda Air Hub',
          hubCode: 'BLR-HUB',
          remarks: 'Manifested on overnight air cargo flight to Mumbai.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(18),
        },
        {
          status: 'In Transit',
          location: 'Mumbai Andheri Central Sorting Hub',
          hubCode: 'BOM-HUB',
          remarks: 'Arrived at destination hub and cleared sortation.',
          updatedBy: karthikStaff._id,
          eventAt: hoursAgo(7),
        },
        {
          status: 'Out for Delivery',
          location: 'Bandra West Last-Mile Hub, Mumbai',
          hubCode: 'BOM-BND',
          remarks: 'Dispatched with courier associate for doorstep delivery.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(2),
        },
      ],
    },
    {
      trackingId: 'DTDC77319042M',
      customerId: aravind._id,
      pickupAddress: {
        contactName: 'Aravind Jinna',
        phone: '+91 98450 21490',
        line1: '42 12th Main Road, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Vikram Sethi',
        phone: '+91 98112 73901',
        line1: '74 Jor Bagh Road',
        city: 'New Delhi',
        state: 'Delhi',
        postalCode: '110003',
        country: 'India',
      },
      parcelType: 'Documents',
      weightKg: 0.6,
      dimensions: { lengthCm: 34, widthCm: 25, heightCm: 3 },
      handlingInstructions: 'Waterproof envelope — legal agreements.',
      serviceType: 'Priority Air',
      currentStatus: 'In Transit',
      createdAt: hoursAgo(14),
      events: [
        {
          status: 'Booked',
          location: 'Indiranagar, Bengaluru',
          hubCode: 'BLR-IND',
          remarks: 'Priority Air booking created.',
          updatedBy: aravind._id,
          eventAt: hoursAgo(14),
        },
        {
          status: 'Picked Up',
          location: 'Bengaluru Metro Pickup',
          hubCode: 'BLR-PKP',
          remarks: 'Collected within 45 minutes of booking.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(12),
        },
        {
          status: 'In Transit',
          location: 'Bengaluru Air Freight Terminal',
          hubCode: 'BLR-AIR',
          remarks: 'Departed Bengaluru for New Delhi IGI Cargo.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(6),
        },
      ],
    },
    {
      trackingId: 'DTDC55128490R',
      customerId: aravind._id,
      pickupAddress: {
        contactName: 'Rohan Kulkarni',
        phone: '+91 98490 32110',
        line1: '102 Jubilee Hills Road 36',
        city: 'Hyderabad',
        state: 'Telangana',
        postalCode: '500033',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Aravind Jinna',
        phone: '+91 98450 21490',
        line1: '42 12th Main Road, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
      parcelType: 'Apparel',
      weightKg: 1.8,
      dimensions: { lengthCm: 36, widthCm: 28, heightCm: 10 },
      handlingInstructions: 'Leave with reception if unavailable.',
      serviceType: 'Standard',
      currentStatus: 'Delivered',
      createdAt: hoursAgo(76),
      events: [
        {
          status: 'Booked',
          location: 'Jubilee Hills, Hyderabad',
          hubCode: 'HYD-04',
          remarks: 'Shipment booked online.',
          updatedBy: aravind._id,
          eventAt: hoursAgo(76),
        },
        {
          status: 'Picked Up',
          location: 'Hyderabad West Hub',
          hubCode: 'HYD-HUB',
          remarks: 'Picked up by surface courier.',
          updatedBy: karthikStaff._id,
          eventAt: hoursAgo(70),
        },
        {
          status: 'In Transit',
          location: 'Bengaluru Peenya Gateway',
          hubCode: 'BLR-GW',
          remarks: 'Line-haul arrival at Bengaluru sorting facility.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(38),
        },
        {
          status: 'Out for Delivery',
          location: 'Indiranagar Dispatch Center',
          hubCode: 'BLR-IND',
          remarks: 'Out for final delivery.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(26),
        },
        {
          status: 'Delivered',
          location: 'Indiranagar, Bengaluru',
          hubCode: 'BLR-IND',
          remarks: 'Delivered to recipient (signed by Aravind J.).',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(22),
        },
      ],
    },
    {
      trackingId: 'DTDC33891025P',
      customerId: meera._id,
      pickupAddress: {
        contactName: 'Meera Krishnan',
        phone: '+91 98201 44312',
        line1: '9 Boat Club Road',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600028',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Suresh Menon',
        phone: '+91 98470 90112',
        line1: '24 MG Road, Ernakulam',
        city: 'Kochi',
        state: 'Kerala',
        postalCode: '682016',
        country: 'India',
      },
      parcelType: 'Fragile',
      weightKg: 3.5,
      dimensions: { lengthCm: 40, widthCm: 30, heightCm: 25 },
      handlingInstructions: 'Ceramic studio samples — cushioned outer wrap.',
      serviceType: 'Express',
      currentStatus: 'Pickup Scheduled',
      createdAt: hoursAgo(3),
      events: [
        {
          status: 'Booked',
          location: 'Chennai South Hub',
          hubCode: 'MAA-02',
          remarks: 'Booking confirmed with fragile handling cover.',
          updatedBy: meera._id,
          eventAt: hoursAgo(3),
        },
        {
          status: 'Pickup Scheduled',
          location: 'Chennai Adyar Dispatch',
          hubCode: 'MAA-ADY',
          remarks: 'Pickup rider assigned for afternoon window.',
          updatedBy: karthikStaff._id,
          eventAt: hoursAgo(1),
        },
      ],
    },
    {
      trackingId: 'DTDC61420987T',
      customerId: meera._id,
      pickupAddress: {
        contactName: 'Meera Krishnan',
        phone: '+91 98201 44312',
        line1: '14 Koregaon Park Lane 5',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        country: 'India',
      },
      deliveryAddress: {
        contactName: 'Debashis Roy',
        phone: '+91 98300 41209',
        line1: '55 Park Street',
        city: 'Kolkata',
        state: 'West Bengal',
        postalCode: '700016',
        country: 'India',
      },
      parcelType: 'General Merchandise',
      weightKg: 4.2,
      dimensions: { lengthCm: 35, widthCm: 28, heightCm: 22 },
      handlingInstructions: 'Call recipient 15 minutes before arrival.',
      serviceType: 'Standard',
      currentStatus: 'Delivery Attempted',
      createdAt: hoursAgo(92),
      events: [
        {
          status: 'Booked',
          location: 'Koregaon Park, Pune',
          hubCode: 'PNQ-01',
          remarks: 'Shipment booked.',
          updatedBy: meera._id,
          eventAt: hoursAgo(92),
        },
        {
          status: 'Picked Up',
          location: 'Pune Central Hub',
          hubCode: 'PNQ-HUB',
          remarks: 'Parcel picked up.',
          updatedBy: karthikStaff._id,
          eventAt: hoursAgo(86),
        },
        {
          status: 'In Transit',
          location: 'Kolkata Dankuni Hub',
          hubCode: 'CCU-HUB',
          remarks: 'Arrived at Kolkata gateway.',
          updatedBy: karthikStaff._id,
          eventAt: hoursAgo(20),
        },
        {
          status: 'Out for Delivery',
          location: 'Park Street Delivery Unit',
          hubCode: 'CCU-PS',
          remarks: 'Dispatched for delivery.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(10),
        },
        {
          status: 'Delivery Attempted',
          location: 'Park Street, Kolkata',
          hubCode: 'CCU-PS',
          remarks: 'Premises locked at first attempt; re-attempt scheduled for next morning.',
          updatedBy: priyaStaff._id,
          eventAt: hoursAgo(5),
        },
      ],
    },
  ];

  const todayStr = new Date().toISOString().slice(0, 10);
  const seededShipments = [];

  for (const def of sampleDefs) {
    const zone = determineShippingZone(def.pickupAddress, def.deliveryAddress);
    const matchingRule = rateDocs.find(
      (r) => r.zone === zone && r.serviceType === def.serviceType && r.isActive
    );
    const breakdown = calculateShippingQuote({
      weightKg: def.weightKg,
      dimensions: def.dimensions,
      serviceType: def.serviceType,
      zone,
      parcelType: def.parcelType,
      rateRule: matchingRule,
    });

    const shipment = await Shipment.create({
      trackingId: def.trackingId,
      customerId: def.customerId,
      pickupAddress: def.pickupAddress,
      deliveryAddress: def.deliveryAddress,
      parcelType: def.parcelType,
      weightKg: def.weightKg,
      dimensions: def.dimensions,
      handlingInstructions: def.handlingInstructions,
      serviceType: def.serviceType,
      zone,
      estimatedCharge: breakdown.totalCharge,
      chargeBreakdown: breakdown,
      paymentStatus: 'Paid',
      currentStatus: def.currentStatus,
      pickupSchedule: {
        date: todayStr,
        slot: def.serviceType === 'Priority Air' ? PICKUP_SLOTS[0] : PICKUP_SLOTS[1],
      },
      proofOfDelivery:
        def.currentStatus === 'Delivered'
          ? {
              recipientName: 'Aravind Jinna',
              confirmationCode: '4829',
              notes: 'Handed over at Indiranagar Studio reception.',
              capturedAt: hoursAgo(22),
              capturedBy: priyaStaff._id,
            }
          : undefined,
      createdAt: def.createdAt,
    });
    seededShipments.push(shipment);

    await TrackingEvent.create(
      def.events.map((ev) => ({
        shipmentId: shipment._id,
        status: ev.status,
        location: ev.location,
        hubCode: ev.hubCode,
        remarks: ev.remarks,
        updatedBy: ev.updatedBy,
        eventAt: ev.eventAt,
      }))
    );

    await assignNextStaffRoundRobin(
      shipment._id,
      def.currentStatus === 'Delivered' ? 'Completed' : 'In Progress',
      def.createdAt
    );
  }

  await Notification.create([
    {
      userId: aravind._id,
      shipmentId: seededShipments[0]._id,
      trackingId: seededShipments[0].trackingId,
      title: `${seededShipments[0].trackingId} · Out for Delivery`,
      message: 'Dispatched with courier associate from Bandra West Last-Mile Hub, Mumbai.',
      eventStatus: 'Out for Delivery',
      isRead: false,
      createdAt: hoursAgo(2),
    },
    {
      userId: aravind._id,
      shipmentId: seededShipments[1]._id,
      trackingId: seededShipments[1].trackingId,
      title: `${seededShipments[1].trackingId} · In Transit`,
      message: 'Departed Bengaluru Air Freight Terminal for New Delhi IGI Cargo.',
      eventStatus: 'In Transit',
      isRead: false,
      createdAt: hoursAgo(6),
    },
    {
      userId: aravind._id,
      shipmentId: seededShipments[2]._id,
      trackingId: seededShipments[2].trackingId,
      title: `Parcel Delivered · ${seededShipments[2].trackingId}`,
      message: 'Signed by Aravind Jinna at Indiranagar, Bengaluru (Confirmation Code: 4829).',
      eventStatus: 'Delivered',
      isRead: true,
      createdAt: hoursAgo(22),
    },
  ]);

  await AdminAuditLog.create({
    adminId: rajeshAdmin._id,
    entityType: 'RateRule',
    entityId: rateDocs[0]._id,
    action: 'Activate Standard, Express & International Rate Matrix',
    reason: 'Initial seasonal rate table published for all 5 zones including International Air & Sea.',
  });

  await ensureInternationalRatesAndSamples(aravind, priyaStaff);
  await ensureExtendedFeaturesData(aravind);
}
