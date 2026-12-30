import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRouteWaypoints,
  calculateCarbonEstimate,
  calculateInsurancePremium,
  compareCarbonAcrossServices,
  evaluateSlaStatus,
  lookupHsCodes,
  recommendOptimalBox,
} from './logisticsIntelligence.js';

test('buildRouteWaypoints creates domestic hub waypoint for long corridors and international gateway for cross-border', () => {
  const dom = buildRouteWaypoints(
    { city: 'Bengaluru', country: 'India' },
    { city: 'New Delhi', country: 'India' },
    'Express'
  );
  assert.equal(dom.isInternational, false);
  assert.equal(dom.waypoints.length, 3);
  assert.ok(dom.totalDistanceKm > 1400);

  const intl = buildRouteWaypoints(
    { city: 'Chennai', country: 'India' },
    { city: 'Dubai', country: 'United Arab Emirates' },
    'International Sea'
  );
  assert.equal(intl.isInternational, true);
  assert.equal(intl.mode, 'sea');
  assert.ok(intl.totalDistanceKm > 2000);
});

test('recommendOptimalBox picks smallest fitting preset and computes volumetric vs actual weight', () => {
  const result = recommendOptimalBox([
    { name: 'Book', qty: 2, lengthCm: 20, widthCm: 14, heightCm: 3, weightKg: 0.5 },
  ]);
  assert.ok(result.recommendedBox.id);
  assert.equal(result.actualWeightKg, 1);
  assert.equal(result.itemCount, 2);
  assert.ok(result.billableWeightKg >= 1);
});

test('compareCarbonAcrossServices ranks International Sea lower CO2 than International Air', () => {
  const list = compareCarbonAcrossServices({ distanceKm: 3200, weightKg: 5, isInternational: true });
  const sea = list.find((e) => e.serviceType === 'International Sea');
  const air = list.find((e) => e.serviceType === 'International Air');
  assert.ok(sea && air);
  assert.ok(sea.kgCo2 < air.kgCo2);
  assert.equal(sea.isEco, true);
  assert.ok(calculateCarbonEstimate({ distanceKm: 500, weightKg: 1, serviceType: 'Standard' }).kgCo2 > 0);
});

test('lookupHsCodes filters catalog and calculateInsurancePremium applies minimum', () => {
  assert.ok(lookupHsCodes('laptop').some((h) => h.code === '8471.30'));
  assert.equal(calculateInsurancePremium(0), 0);
  assert.equal(calculateInsurancePremium(500), 25);
  assert.equal(calculateInsurancePremium(10000), 120);
});

test('evaluateSlaStatus flags Delayed, At Risk, On Time, and Completed accurately', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  assert.equal(
    evaluateSlaStatus({ currentStatus: 'In Transit', slaDueAt: '2026-12-20T06:00:00Z' }, now).status,
    'Delayed'
  );
  assert.equal(
    evaluateSlaStatus({ currentStatus: 'In Transit', slaDueAt: '2026-12-20T22:00:00Z' }, now).status,
    'At Risk'
  );
  assert.equal(
    evaluateSlaStatus({ currentStatus: 'In Transit', slaDueAt: '2026-12-23T12:00:00Z' }, now).status,
    'On Time'
  );
  assert.equal(evaluateSlaStatus({ currentStatus: 'Delivered' }, now).status, 'Completed');
});

test('coordinate sanitization, geodesic arc, and polyline sampling work for real routes', async () => {
  const {
    buildGeodesicArc,
    isValidCoordinates,
    samplePolylineLatLng,
    sanitizeCoordinates,
  } = await import('./logisticsIntelligence.js');

  assert.equal(isValidCoordinates(17.385, 78.4867), true);
  assert.equal(isValidCoordinates(120, 78), false);
  assert.equal(sanitizeCoordinates({ lat: 200, lon: 78 }), undefined);
  assert.deepEqual(sanitizeCoordinates({ lat: 17.3850449, lon: 78.4866711 }), {
    lat: 17.385045,
    lon: 78.486671,
  });

  const hyd = { lat: 17.385, lon: 78.4867 };
  const blr = { lat: 12.9716, lon: 77.5946 };
  const arc = buildGeodesicArc(hyd, blr, 12);
  assert.equal(arc.length, 13);
  assert.ok(Math.abs(arc[0][0] - hyd.lat) < 0.01);
  assert.ok(Math.abs(arc[arc.length - 1][0] - blr.lat) < 0.01);

  const mid = samplePolylineLatLng(arc, 0.5);
  assert.ok(mid.lat > blr.lat && mid.lat < hyd.lat);
  const end = samplePolylineLatLng(arc, 1);
  assert.ok(Math.abs(end.lat - blr.lat) < 0.01);
});

