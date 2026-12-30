import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_CSV_SAMPLE,
  calculateShippingQuote,
  canCustomerModifyShipment,
  checkPostalServiceability,
  computeVolumetricWeightKg,
  determineShippingZone,
  generateTrackingId,
  getActiveOtpStage,
  getRequiredOtpStage,
  isValidStatusTransition,
  maskPublicShipment,
  parseBulkShipmentCsv,
} from './shippingRules.js';

test('determineShippingZone classifies Local, Regional, Metro-to-Metro, and National accurately', () => {
  assert.equal(
    determineShippingZone(
      { city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
      { city: 'Bengaluru', state: 'Karnataka', postalCode: '560034' }
    ),
    'Local'
  );
  assert.equal(
    determineShippingZone(
      { city: 'Bengaluru', state: 'Karnataka', postalCode: '560001' },
      { city: 'Mysuru', state: 'Karnataka', postalCode: '570001' }
    ),
    'Regional'
  );
  assert.equal(
    determineShippingZone(
      { city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' },
      { city: 'New Delhi', state: 'Delhi', postalCode: '110001' }
    ),
    'Metro-to-Metro'
  );
  assert.equal(
    determineShippingZone(
      { city: 'Jaipur', state: 'Rajasthan', postalCode: '302001' },
      { city: 'Kochi', state: 'Kerala', postalCode: '682001' }
    ),
    'National'
  );
});

test('computeVolumetricWeightKg and calculateShippingQuote apply volumetric weight and GST correctly', () => {
  const vol = computeVolumetricWeightKg({ lengthCm: 50, widthCm: 40, heightCm: 30 });
  assert.equal(vol, 12);

  const quote = calculateShippingQuote({
    weightKg: 2,
    dimensions: { lengthCm: 50, widthCm: 40, heightCm: 30 },
    serviceType: 'Express',
    zone: 'Metro-to-Metro',
    parcelType: 'Fragile',
  });

  assert.equal(quote.actualWeightKg, 2);
  assert.equal(quote.volumetricWeightKg, 12);
  assert.equal(quote.chargeableWeightKg, 12);
  assert.equal(quote.handlingCharge, 60);
  assert.ok(quote.totalCharge > quote.subtotal);
  assert.equal(quote.totalCharge, quote.subtotal + quote.gstAmount);
});

test('isValidStatusTransition and canCustomerModifyShipment enforce courier rules', () => {
  assert.equal(isValidStatusTransition('Booked', 'Picked Up'), true);
  assert.equal(isValidStatusTransition('Booked', 'Cancelled'), true);
  assert.equal(isValidStatusTransition('Pickup Scheduled', 'Cancelled'), true);
  assert.equal(isValidStatusTransition('In Transit', 'Cancelled'), false);
  assert.equal(isValidStatusTransition('Booked', 'Delivered'), false);
  assert.equal(isValidStatusTransition('Out for Delivery', 'Delivered'), true);
  assert.equal(isValidStatusTransition('Out for Delivery', 'Delivery Attempted'), true);
  assert.equal(isValidStatusTransition('Delivery Attempted', 'Out for Delivery'), true);
  assert.equal(isValidStatusTransition('Delivered', 'In Transit'), false);
  assert.equal(isValidStatusTransition('Cancelled', 'Picked Up'), false);

  assert.equal(canCustomerModifyShipment('Booked'), true);
  assert.equal(canCustomerModifyShipment('Pickup Scheduled'), true);
  assert.equal(canCustomerModifyShipment('Picked Up'), false);
  assert.equal(canCustomerModifyShipment('Cancelled'), false);
});

test('generateTrackingId produces unique DTDC-prefixed tracking references', () => {
  const id1 = generateTrackingId();
  const id2 = generateTrackingId();
  assert.match(id1, /^DTDC\d{8}[A-Z]$/);
  assert.notEqual(id1, id2);
});

test('maskPublicShipment strips private street addresses and phone numbers', () => {
  const masked = maskPublicShipment(
    {
      trackingId: 'DTDC12345678K',
      currentStatus: 'In Transit',
      serviceType: 'Express',
      zone: 'Metro-to-Metro',
      parcelType: 'Electronics',
      weightKg: 1.5,
      pickupAddress: {
        contactName: 'Secret Sender',
        phone: '9876543210',
        line1: '12 Private Lane',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
      },
      deliveryAddress: {
        contactName: 'Secret Recipient',
        phone: '9123456789',
        line1: '45 Hidden Street',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
      },
      createdAt: new Date().toISOString(),
    },
    [{ status: 'Booked', location: 'Bengaluru Hub', hubCode: 'BLR-01', remarks: 'Confirmed', eventAt: new Date() }]
  );

  assert.equal(masked.origin.city, 'Bengaluru');
  assert.equal(masked.origin.postalCodeMasked, '560***');
  assert.equal(masked.origin.line1, undefined);
  assert.equal(masked.origin.phone, undefined);
  assert.equal(masked.destination.contactName, undefined);
  assert.equal(masked.events.length, 1);
});

test('checkPostalServiceability resolves metro hubs, extended regions, and unserviceable codes', () => {
  const metro = checkPostalServiceability('560038');
  assert.equal(metro.serviceable, true);
  assert.equal(metro.sameDayPickup, true);
  assert.equal(metro.hubCode, 'BLR-HUB');
  assert.ok(metro.supportedServices.includes('Priority Air'));

  const extended = checkPostalServiceability('795001');
  assert.equal(extended.serviceable, true);
  assert.equal(extended.sameDayPickup, false);
  assert.deepEqual(extended.supportedServices, ['Standard', 'Express']);

  const blocked = checkPostalServiceability('999999');
  assert.equal(blocked.serviceable, false);
  assert.equal(blocked.supportedServices.length, 0);
});

test('parseBulkShipmentCsv validates sample CSV and reports row-level errors', () => {
  const parsedSample = parseBulkShipmentCsv(BULK_CSV_SAMPLE);
  assert.equal(parsedSample.errors.length, 0);
  assert.equal(parsedSample.validRows.length, 2);
  assert.equal(parsedSample.validRows[0].pickupAddress.city, 'Bengaluru');
  assert.equal(parsedSample.validRows[1].serviceType, 'Priority Air');

  const badCsv = `${BULK_CSV_SAMPLE.split('\n')[0]}
Aravind Jinna,+91 98450 21490,42 Main Rd,Bengaluru,Karnataka,999000,Ananya,+91 98204 51120,18 Rd,Mumbai,Maharashtra,400050,InvalidCat,-2,10,10,10,Express,2026-12-20,Morning (09:00 - 12:00),`;
  const parsedBad = parseBulkShipmentCsv(badCsv);
  assert.equal(parsedBad.validRows.length, 0);
  assert.equal(parsedBad.errors.length, 1);
  assert.match(parsedBad.errors[0].message, /unserviceable/i);
  assert.match(parsedBad.errors[0].message, /Invalid parcelType/i);
});

test('determineShippingZone, calculateShippingQuote, and checkPostalServiceability support International Air & Sea corridors', () => {
  const zoneSg = determineShippingZone(
    { city: 'Bengaluru', state: 'Karnataka', postalCode: '560038', country: 'India' },
    { city: 'Singapore', state: 'Central Region', postalCode: '018956', country: 'Singapore' }
  );
  assert.equal(zoneSg, 'International');

  const airQuote = calculateShippingQuote({
    weightKg: 3,
    dimensions: { lengthCm: 30, widthCm: 20, heightCm: 15 },
    serviceType: 'International Air',
    zone: 'International',
    parcelType: 'Electronics',
  });
  const seaQuote = calculateShippingQuote({
    weightKg: 3,
    dimensions: { lengthCm: 30, widthCm: 20, heightCm: 15 },
    serviceType: 'International Sea',
    zone: 'International',
    parcelType: 'Electronics',
  });

  assert.equal(airQuote.zone, 'International');
  assert.equal(airQuote.serviceType, 'International Air');
  assert.match(airQuote.estimatedWindow, /Air Cargo/i);
  assert.equal(seaQuote.serviceType, 'International Sea');
  assert.match(seaQuote.estimatedWindow, /Ocean Freight/i);
  assert.ok(airQuote.totalCharge > seaQuote.totalCharge);

  const ukCheck = checkPostalServiceability('SW1A 1AA', 'United Kingdom');
  assert.equal(ukCheck.serviceable, true);
  assert.equal(ukCheck.isInternational, true);
  assert.equal(ukCheck.hubCode, 'LHR-HUB');
  assert.deepEqual(ukCheck.supportedServices, ['International Air', 'International Sea']);

  const uaeCheck = checkPostalServiceability('00000', 'United Arab Emirates');
  assert.equal(uaeCheck.serviceable, true);
  assert.equal(uaeCheck.hubCode, 'DXB-AIR');
});

test('two-stage OTP helpers require pickup OTP and delivery OTP at the right transitions and maskPublicShipment strips OTPs', () => {
  assert.equal(getActiveOtpStage('Booked'), 'pickup');
  assert.equal(getActiveOtpStage('Pickup Scheduled'), 'pickup');
  assert.equal(getActiveOtpStage('Picked Up'), null);
  assert.equal(getActiveOtpStage('In Transit'), null);
  assert.equal(getActiveOtpStage('Out for Delivery'), 'delivery');
  assert.equal(getActiveOtpStage('Delivery Attempted'), 'delivery');
  assert.equal(getActiveOtpStage('Delivered'), null);

  assert.equal(getRequiredOtpStage('Booked', 'Pickup Scheduled'), null);
  assert.equal(getRequiredOtpStage('Booked', 'Picked Up'), 'pickup');
  assert.equal(getRequiredOtpStage('Pickup Scheduled', 'Picked Up'), 'pickup');
  assert.equal(getRequiredOtpStage('Picked Up', 'In Transit'), null);
  assert.equal(getRequiredOtpStage('In Transit', 'Out for Delivery'), null);
  assert.equal(getRequiredOtpStage('Out for Delivery', 'Delivery Attempted'), null);
  assert.equal(getRequiredOtpStage('Out for Delivery', 'Delivered'), 'delivery');
  assert.equal(getRequiredOtpStage('Delivery Attempted', 'Delivered'), 'delivery');

  const masked = maskPublicShipment(
    {
      trackingId: 'DTDC99999999A',
      currentStatus: 'Out for Delivery',
      serviceType: 'Express',
      zone: 'Local',
      parcelType: 'Documents',
      weightKg: 0.5,
      pickupOtp: '1234',
      handoverOtp: '5678',
      pickupAddress: { city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' },
      deliveryAddress: { city: 'Mumbai', state: 'Maharashtra', postalCode: '400050' },
      createdAt: new Date().toISOString(),
    },
    []
  );
  assert.equal('pickupOtp' in masked, false);
  assert.equal('handoverOtp' in masked, false);
});
