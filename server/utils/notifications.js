import { Notification } from '../models/index.js';

export async function createShipmentNotification({
  userId,
  shipment,
  status,
  title,
  message,
}) {
  if (!userId) return null;
  try {
    return await Notification.create({
      userId,
      shipmentId: shipment?._id,
      trackingId: shipment?.trackingId || '',
      title: title || `${shipment?.trackingId || 'Shipment'} · ${status}`,
      message,
      eventStatus: status || 'Booked',
      isRead: false,
    });
  } catch (err) {
    console.error('[Notification Error]', err?.message || err);
    return null;
  }
}
