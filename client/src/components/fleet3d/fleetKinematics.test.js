import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_PRESETS,
  WORLD_SPAN,
  computeDampedAlpha,
  getCameraTargetSpec,
  sampleAircraftPose,
  sampleRoadVehiclePose,
  sampleShipPose,
  wrapLoopCoord,
} from './fleetKinematics.js';

test('wrapLoopCoord wraps seamlessly inside [-WORLD_SPAN/2, +WORLD_SPAN/2)', () => {
  const half = WORLD_SPAN * 0.5;
  assert.equal(wrapLoopCoord(0), 0);
  assert.equal(wrapLoopCoord(half + 10), -half + 10);
  assert.equal(wrapLoopCoord(-half - 12), half - 12);
});

test('sampleAircraftPose flies continuously above ocean & highway with banking', () => {
  const start = sampleAircraftPose(0);
  const mid = sampleAircraftPose(6.5);
  const end = sampleAircraftPose(25.9);

  assert.ok(start.y >= 11, 'Aircraft stays high in sky corridor');
  assert.ok(mid.y > start.y, 'Aircraft climbs smoothly mid-arc');
  assert.ok(Math.abs(mid.roll) > 0.1, 'Aircraft banks realistically into horizontal curve');
  assert.ok(end.x > start.x, 'Aircraft progresses eastbound across the skyway');
});

test('sampleShipPose moves horizontally across ocean channel with gentle heave', () => {
  const t0 = sampleShipPose(0, 3.0, -20);
  const t5 = sampleShipPose(5, 3.0, -20);

  assert.equal(t0.x, -20);
  assert.equal(t5.x, -5);
  assert.ok(Math.abs(t5.y - (-2.2)) < 0.25, 'Ship floats right at waterline');
  assert.ok(Math.abs(t5.roll) < 0.05, 'Ship roll stays realistic and subtle');
});

test('sampleRoadVehiclePose aligns wheel spin with forward travel distance', () => {
  const east = sampleRoadVehiclePose({
    simTime: 2,
    speed: 10,
    direction: 1,
    startX: 0,
    wheelRadius: 0.5,
  });
  assert.equal(east.x, 20);
  assert.equal(east.yaw, 0);
  assert.equal(east.wheelSpin, 40);

  const west = sampleRoadVehiclePose({
    simTime: 2,
    speed: 10,
    direction: -1,
    startX: 0,
    wheelRadius: 0.5,
  });
  assert.equal(west.x, -20);
  assert.equal(west.yaw, Math.PI);
  assert.equal(west.wheelSpin, 40);
});

test('computeDampedAlpha stays strictly within [0, 1)', () => {
  assert.equal(computeDampedAlpha(6, 0), 0);
  const a16ms = computeDampedAlpha(5, 0.016);
  const a32ms = computeDampedAlpha(5, 0.032);
  assert.ok(a16ms > 0 && a16ms < 1);
  assert.ok(a32ms > a16ms && a32ms < 1);
});

test('getCameraTargetSpec returns dynamic vehicle follow framing or corridor preset', () => {
  const overview = getCameraTargetSpec({ corridorFilter: 'all', followModeId: null });
  assert.deepEqual(overview, CAMERA_PRESETS.overview);

  const followShip = getCameraTargetSpec({
    corridorFilter: 'all',
    followModeId: 'ship',
    vehiclePositions: { ship: { x: 10, y: -2.2, z: -10 } },
  });
  assert.deepEqual(followShip.position, [10 - 19.5, -2.2 + 8.6, -10 + 18.5]);
  assert.ok(Math.abs(followShip.target[0] - 11.5) < 1e-6);
  assert.ok(Math.abs(followShip.target[1] - 0.2) < 1e-6);
  assert.ok(Math.abs(followShip.target[2] - (-10)) < 1e-6);
});
