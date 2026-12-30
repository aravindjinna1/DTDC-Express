import mongoose from 'mongoose';
import { PARCEL_TYPES, SERVICE_TYPES, SHIPMENT_STATUSES, ZONES } from '../shared/shippingRules.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    role: { type: String, enum: ['customer', 'staff', 'admin'], default: 'customer', required: true },
    walletBalance: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const coordinatesSchema = new mongoose.Schema(
  {
    lat: { type: Number, min: -90, max: 90 },
    lon: { type: Number, min: -180, max: 180 },
  },
  { _id: false }
);

const addressSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    contactName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    line1: { type: String, required: true, trim: true, maxlength: 160 },
    line2: { type: String, default: '', trim: true, maxlength: 160 },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    state: { type: String, required: true, trim: true, maxlength: 80 },
    postalCode: { type: String, required: true, trim: true, maxlength: 16 },
    country: { type: String, default: 'India', trim: true, maxlength: 60 },
    label: { type: String, default: 'Home', trim: true, maxlength: 40 },
    coordinates: { type: coordinatesSchema, default: undefined },
  },
  { timestamps: true }
);

const embeddedAddressSchema = new mongoose.Schema(
  {
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, default: '', trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, default: 'India', trim: true },
    coordinates: { type: coordinatesSchema, default: undefined },
  },
  { _id: false }
);

const shipmentSchema = new mongoose.Schema(
  {
    trackingId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    pickupAddress: { type: embeddedAddressSchema, required: true },
    deliveryAddress: { type: embeddedAddressSchema, required: true },
    parcelType: { type: String, enum: PARCEL_TYPES, required: true },
    weightKg: { type: Number, required: true, min: 0.1, max: 500 },
    dimensions: {
      lengthCm: { type: Number, required: true, min: 1, max: 300 },
      widthCm: { type: Number, required: true, min: 1, max: 300 },
      heightCm: { type: Number, required: true, min: 1, max: 300 },
    },
    handlingInstructions: { type: String, default: '', trim: true, maxlength: 300 },
    serviceType: { type: String, enum: SERVICE_TYPES, required: true },
    zone: { type: String, enum: ZONES, required: true },
    estimatedCharge: { type: Number, required: true, min: 0 },
    chargeBreakdown: {
      actualWeightKg: Number,
      volumetricWeightKg: Number,
      chargeableWeightKg: Number,
      billedWeightKg: Number,
      baseCharge: Number,
      weightCharge: Number,
      handlingCharge: Number,
      subtotal: Number,
      gstAmount: Number,
      totalCharge: Number,
      estimatedWindow: String,
    },
    paymentStatus: { type: String, enum: ['Pending', 'Paid'], default: 'Paid' },
    currentStatus: { type: String, enum: SHIPMENT_STATUSES, default: 'Booked', index: true },
    pickupSchedule: {
      date: { type: String, default: '', trim: true, maxlength: 24 },
      slot: { type: String, default: '', trim: true, maxlength: 60 },
    },
    cancellationReason: { type: String, default: '', trim: true, maxlength: 300 },
    proofOfDelivery: {
      recipientName: { type: String, default: '', trim: true, maxlength: 100 },
      confirmationCode: { type: String, default: '', trim: true, maxlength: 24 },
      notes: { type: String, default: '', trim: true, maxlength: 300 },
      photoDataUrl: { type: String, default: '', maxlength: 750000 },
      capturedAt: { type: Date },
      capturedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    pickupOtp: { type: String, default: '', trim: true, maxlength: 8 },
    pickupVerifiedAt: { type: Date },
    pickupVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    handoverOtp: { type: String, default: '', trim: true, maxlength: 8 },
    deliveryVerifiedAt: { type: Date },
    deliveryVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    declaredValue: { type: Number, default: 0, min: 0 },
    insurancePremium: { type: Number, default: 0, min: 0 },
    carbonKg: { type: Number, default: 0, min: 0 },
    boxPreset: { type: String, default: '', trim: true, maxlength: 80 },
    customsData: {
      hsCode: { type: String, default: '', trim: true, maxlength: 24 },
      invoiceNumber: { type: String, default: '', trim: true, maxlength: 40 },
      contentsDescription: { type: String, default: '', trim: true, maxlength: 240 },
      countryOfOrigin: { type: String, default: 'India', trim: true, maxlength: 60 },
      exportReason: { type: String, default: 'Commercial Sample', trim: true, maxlength: 60 },
      checklistConfirmed: { type: Boolean, default: false },
    },
    inTransitPreference: {
      deliveryMode: { type: String, enum: ['doorstep', 'hub_pickup'], default: 'doorstep' },
      pickupHubName: { type: String, default: '', trim: true, maxlength: 120 },
      gateInstructions: { type: String, default: '', trim: true, maxlength: 240 },
      preferredDate: { type: String, default: '', trim: true, maxlength: 24 },
    },
    slaDueAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);
shipmentSchema.index({ createdAt: -1 });

const trackingEventSchema = new mongoose.Schema({
  shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
  status: { type: String, enum: SHIPMENT_STATUSES, required: true },
  location: { type: String, required: true, trim: true, maxlength: 120 },
  hubCode: { type: String, default: '', trim: true, maxlength: 24 },
  remarks: { type: String, default: '', trim: true, maxlength: 300 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  eventAt: { type: Date, default: Date.now, required: true },
});
trackingEventSchema.index({ shipmentId: 1, eventAt: 1 });

const rateRuleSchema = new mongoose.Schema(
  {
    zone: { type: String, enum: ZONES, required: true },
    serviceType: { type: String, enum: SERVICE_TYPES, required: true },
    baseCharge: { type: Number, required: true, min: 0 },
    perKgCharge: { type: Number, required: true, min: 0 },
    minCharge: { type: Number, required: true, min: 0 },
    effectiveFrom: { type: Date, default: Date.now, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
rateRuleSchema.index({ zone: 1, serviceType: 1, isActive: 1 });

const shipmentAssignmentSchema = new mongoose.Schema({
  shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedAt: { type: Date, default: Date.now, required: true },
  assignmentStatus: {
    type: String,
    enum: ['Assigned', 'In Progress', 'Completed'],
    default: 'Assigned',
  },
});
shipmentAssignmentSchema.index({ staffId: 1, assignmentStatus: 1 });
shipmentAssignmentSchema.index({ shipmentId: 1 });

const adminAuditLogSchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    action: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true, maxlength: 400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
adminAuditLogSchema.index({ entityType: 1, entityId: 1 });

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment' },
    trackingId: { type: String, default: '', trim: true, maxlength: 32 },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 360 },
    eventStatus: { type: String, default: 'Booked', trim: true, maxlength: 40 },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
notificationSchema.index({ userId: 1, createdAt: -1 });

const walletTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['credit', 'debit', 'refund'], required: true },
    amount: { type: Number, required: true, min: 0 },
    balanceAfter: { type: Number, required: true, min: 0 },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    referenceId: { type: String, default: '', trim: true, maxlength: 64 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
walletTransactionSchema.index({ userId: 1, createdAt: -1 });

const claimSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true, index: true },
    trackingId: { type: String, required: true, uppercase: true, trim: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['damage', 'missing', 'delay', 'customs_hold'], required: true },
    description: { type: String, required: true, trim: true, maxlength: 600 },
    claimAmount: { type: Number, default: 0, min: 0 },
    photoDataUrl: { type: String, default: '', maxlength: 750000 },
    status: {
      type: String,
      enum: ['Open', 'Under Review', 'Resolved', 'Rejected'],
      default: 'Open',
      index: true,
    },
    resolutionNote: { type: String, default: '', trim: true, maxlength: 400 },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

const recurringPickupSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    pickupAddress: { type: embeddedAddressSchema, required: true },
    deliveryAddress: { type: embeddedAddressSchema, required: true },
    parcelType: { type: String, enum: PARCEL_TYPES, default: 'General Merchandise' },
    serviceType: { type: String, enum: SERVICE_TYPES, default: 'Express' },
    weightKg: { type: Number, default: 1.5, min: 0.1, max: 500 },
    dimensions: {
      lengthCm: { type: Number, default: 28 },
      widthCm: { type: Number, default: 20 },
      heightCm: { type: Number, default: 12 },
    },
    frequency: { type: String, enum: ['daily', 'weekly', 'biweekly', 'monthly'], default: 'weekly' },
    pickupSlot: { type: String, default: 'Morning (09:00 - 12:00)', trim: true },
    nextRunDate: { type: String, required: true, trim: true },
    lastRunAt: { type: Date },
    runCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const webhookSubscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    url: { type: String, required: true, trim: true, maxlength: 300 },
    events: [{ type: String, trim: true }],
    secret: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    lastTriggeredAt: { type: Date },
    lastStatusCode: { type: Number },
  },
  { timestamps: true }
);

const apiKeySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    keyPrefix: { type: String, required: true, trim: true, maxlength: 24 },
    keyHash: { type: String, required: true, unique: true },
    scopes: [{ type: String, trim: true }],
    isActive: { type: Boolean, default: true },
    lastUsedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const systemCounterSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    seq: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const Address = mongoose.models.Address || mongoose.model('Address', addressSchema);
export const Shipment = mongoose.models.Shipment || mongoose.model('Shipment', shipmentSchema);
export const TrackingEvent =
  mongoose.models.TrackingEvent || mongoose.model('TrackingEvent', trackingEventSchema);
export const RateRule = mongoose.models.RateRule || mongoose.model('RateRule', rateRuleSchema);
export const ShipmentAssignment =
  mongoose.models.ShipmentAssignment ||
  mongoose.model('ShipmentAssignment', shipmentAssignmentSchema);
export const AdminAuditLog =
  mongoose.models.AdminAuditLog || mongoose.model('AdminAuditLog', adminAuditLogSchema);
export const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export const WalletTransaction =
  mongoose.models.WalletTransaction || mongoose.model('WalletTransaction', walletTransactionSchema);
export const Claim = mongoose.models.Claim || mongoose.model('Claim', claimSchema);
export const RecurringPickup =
  mongoose.models.RecurringPickup || mongoose.model('RecurringPickup', recurringPickupSchema);
export const WebhookSubscription =
  mongoose.models.WebhookSubscription ||
  mongoose.model('WebhookSubscription', webhookSubscriptionSchema);
export const ApiKey = mongoose.models.ApiKey || mongoose.model('ApiKey', apiKeySchema);
export const SystemCounter =
  mongoose.models.SystemCounter || mongoose.model('SystemCounter', systemCounterSchema);
