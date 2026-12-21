export const WORLD_SPAN = 136;
export const ROAD_DECK_Y = 0;
export const OCEAN_WATER_Y = -2.2;
export const LANE_EASTBOUND_Z = 13.6;
export const LANE_WESTBOUND_Z = 9.0;

export const CAMERA_PRESETS = {
  overview: {
    id: 'overview',
    label: 'All Corridors',
    position: [-23, 16.2, 39.0],
    target: [2.0, 4.0, -2.5],
    fov: 40,
  },
  domestic: {
    id: 'domestic',
    label: 'Domestic Road',
    position: [-14, 9.2, 29.5],
    target: [0, 1.6, 11.2],
    fov: 40,
  },
  international: {
    id: 'international',
    label: 'Sea & Air Global',
    position: [-21, 15.0, 21.0],
    target: [2, 5.2, -12.5],
    fov: 42,
  },
  plane: {
    id: 'plane',
    label: 'Cargo Aircraft',
    offset: [-14.0, 4.4, 12.2],
    lookAhead: [2.2, 0.0, -0.5],
    fov: 42,
  },
  ship: {
    id: 'ship',
    label: 'Container Vessel',
    offset: [-19.5, 8.6, 18.5],
    lookAhead: [1.5, 2.4, 0],
    fov: 40,
  },
  truck: {
    id: 'truck',
    label: 'Line-Haul Truck',
    offset: [-11.5, 4.4, 10.2],
    lookAhead: [2.2, 1.8, 0],
    fov: 38,
  },
  van: {
    id: 'van',
    label: 'Express Van',
    offset: [9.2, 3.4, 8.4],
    lookAhead: [-1.4, 1.2, 0],
    fov: 38,
  },
};

export function wrapLoopCoord(coord, span = WORLD_SPAN) {
  const half = span * 0.5;
  return ((((coord + half) % span) + span) % span) - half;
}

export function computeDampedAlpha(lambda, deltaSeconds) {
  const dt = Math.max(0, Math.min(0.1, deltaSeconds));
  return 1 - Math.exp(-lambda * dt);
}

/**
 * Computes continuous widebody cargo aircraft 3D trajectory over the coastal corridor.
 * Sweeps across upper-third sky with smooth banking roll and climb/descent pitch.
 */
export function sampleAircraftPose(simTime) {
  const period = 24;
  const u = ((simTime % period) + period) % period;
  const progress = u / period; // 0..1

  const spanX = WORLD_SPAN - 12;
  const x = -spanX * 0.5 + progress * spanX;

  const wavePhase = progress * Math.PI * 2;
  const z = -17.5 + Math.sin(wavePhase) * 5.8;
  const y = 11.8 + Math.sin(progress * Math.PI) * 2.6 + Math.cos(wavePhase * 1.5) * 0.45;

  // Analytical derivatives for realistic heading & banking
  const dx = spanX / period;
  const dz = (5.8 * Math.PI * 2 * Math.cos(wavePhase)) / period;
  const dy =
    (2.6 * Math.PI * Math.cos(progress * Math.PI) -
      0.45 * Math.PI * 3 * Math.sin(wavePhase * 1.5)) /
    period;

  const yaw = Math.atan2(-dz, dx);
  const horizSpeed = Math.hypot(dx, dz);
  const pitch = Math.atan2(dy, horizSpeed);
  const roll = -Math.sin(wavePhase) * 0.24;

  return { x, y, z, yaw, pitch, roll };
}

/**
 * Computes deep-sea ocean container ship position & wave-driven heave/pitch/roll.
 */
export function sampleShipPose(simTime, speed = 3.2, startX = -18) {
  const rawX = startX + simTime * speed;
  const x = wrapLoopCoord(rawX, WORLD_SPAN);
  const z = -10.5 + Math.sin(simTime * 0.22) * 1.1;
  const y = OCEAN_WATER_Y + Math.sin(simTime * 1.35) * 0.14;
  const pitch = Math.sin(simTime * 1.1 + 0.6) * 0.018;
  const roll = Math.cos(simTime * 0.95) * 0.028;
  const yaw = Math.cos(simTime * 0.22) * 0.04;

  return { x, y, z, yaw, pitch, roll };
}

/**
 * Computes road vehicle position, heading, and exact wheel spin rotation angle.
 */
export function sampleRoadVehiclePose({
  simTime,
  speed,
  direction = 1,
  startX = 0,
  laneZ = LANE_EASTBOUND_Z,
  wheelRadius = 0.5,
}) {
  const travelDistance = simTime * speed * direction;
  const x = wrapLoopCoord(startX + travelDistance, WORLD_SPAN);
  const yaw = direction >= 0 ? 0 : Math.PI;
  const wheelSpin = (travelDistance * direction) / Math.max(0.15, wheelRadius);

  return {
    x,
    y: ROAD_DECK_Y,
    z: laneZ,
    yaw,
    wheelSpin,
  };
}

export function getCameraTargetSpec({
  corridorFilter,
  followModeId,
  vehiclePositions,
}) {
  if (followModeId && CAMERA_PRESETS[followModeId] && vehiclePositions?.[followModeId]) {
    const preset = CAMERA_PRESETS[followModeId];
    const anchor = vehiclePositions[followModeId];
    return {
      position: [
        anchor.x + preset.offset[0],
        anchor.y + preset.offset[1],
        anchor.z + preset.offset[2],
      ],
      target: [
        anchor.x + preset.lookAhead[0],
        anchor.y + preset.lookAhead[1],
        anchor.z + preset.lookAhead[2],
      ],
      fov: preset.fov,
    };
  }

  if (corridorFilter === 'domestic') {
    return CAMERA_PRESETS.domestic;
  }
  if (corridorFilter === 'international') {
    return CAMERA_PRESETS.international;
  }
  return CAMERA_PRESETS.overview;
}
