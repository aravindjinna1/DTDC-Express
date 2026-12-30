import mongoose from 'mongoose';
import { Address } from '../models/index.js';
import { safeText } from '../middleware/auth.js';
import { isValidPostalCode } from '../shared/shippingRules.js';
import { sanitizeCoordinates } from '../shared/logisticsIntelligence.js';

function validateAddressInput(body = {}) {
  const contactName = safeText(body.contactName, 100);
  const phone = safeText(body.phone, 24);
  const line1 = safeText(body.line1, 160);
  const line2 = safeText(body.line2, 160);
  const city = safeText(body.city, 80);
  const state = safeText(body.state, 80);
  const postalCode = safeText(body.postalCode, 16);
  const country = safeText(body.country, 60) || 'India';
  const label = safeText(body.label, 40) || 'Saved Address';
  const coordinates = sanitizeCoordinates(body.coordinates);

  if (!contactName || !phone || !line1 || !city || !state || !postalCode) {
    return { error: 'Contact name, phone, street line, city, state, and postal code are required.' };
  }
  if (!isValidPostalCode(postalCode)) {
    return { error: 'Please enter a valid 4 to 10 character postal code.' };
  }
  return {
    data: {
      contactName,
      phone,
      line1,
      line2,
      city,
      state,
      postalCode,
      country,
      label,
      ...(coordinates ? { coordinates } : {}),
    },
  };
}

export async function listAddresses(req, res, next) {
  try {
    const addresses = await Address.find({ userId: req.user._id }).sort({ updatedAt: -1 }).lean();
    res.json({ addresses });
  } catch (err) {
    next(err);
  }
}

export async function createAddress(req, res, next) {
  try {
    const parsed = validateAddressInput(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }
    const address = await Address.create({
      userId: req.user._id,
      ...parsed.data,
    });
    res.status(201).json({ address });
  } catch (err) {
    next(err);
  }
}

export async function updateAddress(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid address identifier.' });
    }
    const parsed = validateAddressInput(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }
    const updated = await Address.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: parsed.data },
      { new: true }
    ).lean();
    if (!updated) {
      return res.status(404).json({ error: 'Address not found.' });
    }
    res.json({ address: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteAddress(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid address identifier.' });
    }
    const deleted = await Address.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Address not found.' });
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
