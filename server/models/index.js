import mongoose from 'mongoose';
import { PARCEL_TYPES, SERVICE_TYPES, SHIPMENT_STATUSES, ZONES } from '../../src/shared/shippingRules.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    role: { type: String, enum: ['customer', 'staff', 'admin'], default: 'customer', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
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
