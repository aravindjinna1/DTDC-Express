import * as THREE from 'three';
import {
  LANE_EASTBOUND_Z,
  LANE_WESTBOUND_Z,
  OCEAN_WATER_Y,
  ROAD_DECK_Y,
  WORLD_SPAN,
} from './fleetKinematics.js';
import {
  createAircraftLiveryTexture,
  createAnimatedOceanMaterial,
  createAsphaltTexture,
  createContactShadowTexture,
  createContainerTexture,
  createGantrySignTexture,
  createSkyscraperFacadeTexture,
  createTrailerLiveryTexture,
  createVanLiveryTexture,
} from './fleetMaterials.js';

function createShadowDisc(shadowTex, width, depth, yOffset = 0.02) {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const geo = new THREE.PlaneGeometry(width, depth);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = yOffset;
  return mesh;
}

function createWheelAssembly(radius, width, tireMat, rimMat, hubMat) {
  const wheel = new THREE.Group();

  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 20),
    tireMat
  );
  tire.rotation.x = Math.PI * 0.5;
  tire.castShadow = true;
  wheel.add(tire);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 14),
    rimMat
  );
  rim.rotation.x = Math.PI * 0.5;
  wheel.add(rim);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.04, 10),
    hubMat
  );
  hub.rotation.x = Math.PI * 0.5;
  wheel.add(hub);

  return wheel;
}

/**
 * Multi-color 3D courier parcel stack with visible strapping & security tape.
 */
function createParcelStack(scale = 1) {
  const stack = new THREE.Group();
  const parcelSpecs = [
    { w: 0.65, h: 0.48, d: 0.52, x: -0.35, y: 0.24, z: -0.22, color: 0xd9a066, tape: 0xc02669 },
    { w: 0.58, h: 0.42, d: 0.48, x: 0.34, y: 0.21, z: -0.20, color: 0xf8fafc, tape: 0xc02669 },
    { w: 0.60, h: 0.44, d: 0.50, x: -0.30, y: 0.22, z: 0.34, color: 0x38bdf8, tape: 0x1e3a8a },
    { w: 0.54, h: 0.38, d: 0.44, x: 0.32, y: 0.19, z: 0.32, color: 0xfbbf24, tape: 0x0f172a },
    { w: 0.50, h: 0.36, d: 0.42, x: -0.02, y: 0.66, z: 0.05, color: 0xf8fafc, tape: 0xc02669 },
  ];

  parcelSpecs.forEach((p) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(p.w, p.h, p.d),
      new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.68, metalness: 0.04 })
    );
    box.position.set(p.x, p.y, p.z);
    box.castShadow = true;
    stack.add(box);

    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(p.w + 0.015, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: p.tape, roughness: 0.35 })
    );
    strap.position.set(p.x, p.y + p.h * 0.5 - 0.02, p.z);
    stack.add(strap);
  });

  stack.scale.setScalar(scale);
  return stack;
}

/**
 * Sculpted Sprinter Express Delivery Van (nose points toward +X).
 */
export function createExpressVan({
  variant = 'express',
  anisotropy = 4,
  shadowTex,
} = {}) {
  const root = new THREE.Group();
  root.userData.modeId = 'van';

  const isEv = variant === 'ev';
  const bodyColor = isEv ? '#F0FDFA' : '#FFFFFF';
  const stripePrimary = isEv ? '#0D9488' : '#C02669';
  const stripeSecondary = isEv ? '#38BDF8' : '#1D4ED8';
  const subtitle = isEv ? 'e-EXPRESS ZERO' : 'SAME-DAY URBAN';

  const liveryTex = createVanLiveryTexture({
    bodyColor,
    stripePrimary,
    stripeSecondary,
    subtitle,
    anisotropy,
  });

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const liveryMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: liveryTex,
    roughness: 0.24,
    metalness: 0.1,
    clearcoat: 0.8,
  });
  const darkGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });
  const showcaseGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.36,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.12,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.88 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfef08a,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // 1. Sculpted Sprinter Profile Extrusion
  const profile = new THREE.Shape();
  profile.moveTo(-2.35, 0.36);
  profile.lineTo(2.38, 0.36);
  profile.lineTo(2.45, 0.88);
  profile.lineTo(2.12, 1.18);
  profile.lineTo(1.38, 1.98);
  profile.lineTo(-2.22, 1.98);
  profile.lineTo(-2.35, 1.82);
  profile.closePath();

  const shellGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  shellGeo.translate(0, 0, -0.86);
  const shell = new THREE.Mesh(shellGeo, paintMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  root.add(shell);

  // 2. Side Livery Panels (left & right lower/mid panels)
  const panelGeo = new THREE.PlaneGeometry(3.35, 1.25);
  const rightPanel = new THREE.Mesh(panelGeo, liveryMat);
  rightPanel.position.set(-0.42, 1.15, 0.945);
  root.add(rightPanel);

  const leftPanel = new THREE.Mesh(panelGeo, liveryMat);
  leftPanel.rotation.y = Math.PI;
  leftPanel.position.set(-0.42, 1.15, -0.945);
  root.add(leftPanel);

  // 3. Recessed Showcase Cargo Bay Window revealing strapped 3D parcels inside
  const cargoWindowR = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 0.04), showcaseGlassMat);
  cargoWindowR.position.set(-0.85, 1.45, 0.95);
  root.add(cargoWindowR);

  const cargoStack = createParcelStack(0.82);
  cargoStack.position.set(-0.85, 0.95, 0.25);
  root.add(cargoStack);

  // 4. Raked Windshield & Side Cab Windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 1.56), darkGlassMat);
  windshield.position.set(1.72, 1.55, 0);
  windshield.rotation.z = 0.66;
  root.add(windshield);

  [-0.94, 0.94].forEach((zSide) => {
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.04), darkGlassMat);
    cabWin.position.set(1.05, 1.48, zSide);
    root.add(cabWin);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.16), trimMat);
    mirror.position.set(1.48, 1.28, zSide * 1.12);
    root.add(mirror);
  });

  // 5. Front Grille, Bumpers, Roof Rack & Aerodynamic Lightbar
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 1.88), trimMat);
  frontBumper.position.set(2.44, 0.44, 0);
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1.88), trimMat);
  rearBumper.position.set(-2.4, 0.42, 0);
  root.add(rearBumper);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 1.1), trimMat);
  grille.position.set(2.51, 0.78, 0);
  root.add(grille);

  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 1.42), trimMat);
  roofRack.position.set(-0.55, 2.09, 0);
  root.add(roofRack);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: isEv ? 0x2dd4bf : 0xf472b6,
    emissive: isEv ? 0x14b8a6 : 0xc02669,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  const roofBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.72), beaconMat);
  roofBeacon.position.set(0.96, 2.13, 0);
  root.add(roofBeacon);

  // 6. Glowing Headlights & Taillights
  [-0.68, 0.68].forEach((zOff) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.28), headlightMat);
    hl.position.set(2.48, 0.80, zOff);
    root.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.18), taillightMat);
    tl.position.set(-2.43, 0.85, zOff);
    root.add(tl);
  });

  // 7. 4 Spinning Multi-Part Wheels (radius 0.42 -> resting cleanly at y = 0.42)
  const wheelRadius = 0.42;
  const wheelPositions = [
    [1.52, wheelRadius, 0.92],
    [1.52, wheelRadius, -0.92],
    [-1.48, wheelRadius, 0.92],
    [-1.48, wheelRadius, -0.92],
  ];
  const wheels = wheelPositions.map(([wx, wy, wz]) => {
    const w = createWheelAssembly(wheelRadius, 0.24, tireMat, rimMat, trimMat);
    w.position.set(wx, wy, wz);
    root.add(w);
    return w;
  });

  if (shadowTex) {
    root.add(createShadowDisc(shadowTex, 5.4, 2.5, 0.02));
  }

  root.userData.wheels = wheels;
  root.userData.wheelRadius = wheelRadius;
  root.userData.beaconMat = beaconMat;
  return root;
}

/**
 * Heavy 18-Wheeler Line-Haul Semi-Truck carrying visible cargo pallets inside a glowing side cutaway.
 */
export function createLineHaulTruck({ anisotropy = 4, shadowTex } = {}) {
  const root = new THREE.Group();
  root.userData.modeId = 'truck';

  const trailerTex = createTrailerLiveryTexture(anisotropy);

  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    roughness: 0.2,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const magentaAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc02669,
    roughness: 0.32,
    metalness: 0.2,
  });
  const trailerMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: trailerTex,
    roughness: 0.34,
    metalness: 0.22,
    clearcoat: 0.55,
  });
  const trailerRoofMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.42,
    metalness: 0.2,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.14,
    metalness: 0.95,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.72,
    metalness: 0.28,
  });
  const darkGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.3,
    clearcoat: 1.0,
  });
  const showcaseGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.08,
    transparent: true,
    opacity: 0.3,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.04 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde047,
    emissiveIntensity: 2.0,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
  });

  // 1. Sculpted Aerodynamic Sleeper Tractor Cab (front at +X)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(2.1, 0.52);
  cabShape.lineTo(5.65, 0.52);
  cabShape.lineTo(5.78, 1.15);
  cabShape.lineTo(4.78, 1.46);
  cabShape.lineTo(4.32, 2.52);
  cabShape.lineTo(3.35, 3.05);
  cabShape.lineTo(2.12, 3.05);
  cabShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 2.1,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  cabGeo.translate(0, 0, -1.05);
  const cabMesh = new THREE.Mesh(cabGeo, cabPaintMat);
  cabMesh.castShadow = true;
  root.add(cabMesh);

  // Wind deflector & chrome exhaust stacks + grille
  const fairing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 2.0), magentaAccentMat);
  fairing.position.set(2.65, 3.3, 0);
  fairing.rotation.z = -0.32;
  root.add(fairing);

  [-1.08, 1.08].forEach((zOff) => {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 12), chromeMat);
    stack.position.set(2.02, 2.25, zOff);
    root.add(stack);

    const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.65, 14), chromeMat);
    fuelTank.rotation.z = Math.PI * 0.5;
    fuelTank.position.set(3.25, 0.72, zOff * 0.92);
    root.add(fuelTank);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.36), headlightMat);
    hl.position.set(5.78, 0.92, zOff * 0.74);
    root.add(hl);
  });

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.84, 1.25), chromeMat);
  grille.position.set(5.78, 1.06, 0);
  root.add(grille);

  const cabWindshield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 1.88), darkGlassMat);
  cabWindshield.position.set(4.56, 2.12, 0);
  cabWindshield.rotation.z = 0.42;
  root.add(cabWindshield);

  // 2. Heavy Steel Semi Chassis + Fifth Wheel
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.26, 1.75), chassisMat);
  chassis.position.set(0.1, 0.65, 0);
  root.add(chassis);

  // 3. Long Metallic White/Cobalt Freight Semi-Trailer with illuminated cargo cutaway window
  const trailerBox = new THREE.Mesh(new THREE.BoxGeometry(8.1, 2.75, 2.38), trailerRoofMat);
  trailerBox.position.set(-1.75, 2.38, 0);
  trailerBox.castShadow = true;
  trailerBox.receiveShadow = true;
  root.add(trailerBox);

  // High-resolution livery billboard panels on both trailer flanks
  const liveryPanelGeo = new THREE.PlaneGeometry(8.02, 2.66);
  const rightLivery = new THREE.Mesh(liveryPanelGeo, trailerMat);
  rightLivery.position.set(-1.75, 2.38, 1.202);
  root.add(rightLivery);

  const leftLivery = new THREE.Mesh(liveryPanelGeo, trailerMat);
  leftLivery.rotation.y = Math.PI;
  leftLivery.position.set(-1.75, 2.38, -1.202);
  root.add(leftLivery);

  // Showcase freight cutaway window on front-right half showing stacked parcels inside
  const freightFrame = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.1, 0.08), chassisMat);
  freightFrame.position.set(-0.2, 2.05, 1.21);
  root.add(freightFrame);

  const freightWindow = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.94, 0.09), showcaseGlassMat);
  freightWindow.position.set(-0.2, 2.05, 1.215);
  root.add(freightWindow);

  const pallet1 = createParcelStack(0.95);
  pallet1.position.set(-0.65, 1.58, 0.72);
  root.add(pallet1);

  const pallet2 = createParcelStack(0.95);
  pallet2.position.set(0.35, 1.58, 0.72);
  root.add(pallet2);

  // Trailer aerodynamic side skirts & clearance marker lights
  [-1.18, 1.18].forEach((zOff) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 0.08), cabPaintMat);
    skirt.position.set(-1.4, 0.74, zOff);
    root.add(skirt);

    const clearance = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.08), amberMat);
    clearance.position.set(-5.7, 3.68, zOff);
    root.add(clearance);
  });

  // 4. 8 Multi-Part Heavy Wheels (steer axle + drive tandem + trailer tandem)
  const wheelRadius = 0.52;
  const wheelXs = [4.65, 2.55, 1.38, -3.95, -5.12];
  const wheels = [];
  wheelXs.forEach((wx) => {
    [-1.12, 1.12].forEach((wz) => {
      const w = createWheelAssembly(wheelRadius, 0.34, tireMat, chromeMat, chassisMat);
      w.position.set(wx, wheelRadius, wz);
      root.add(w);
      wheels.push(w);
    });
  });

  if (shadowTex) {
    root.add(createShadowDisc(shadowTex, 12.8, 3.4, 0.02));
  }

  root.userData.wheels = wheels;
  root.userData.wheelRadius = wheelRadius;
  return root;
}

/**
 * International Deep-Sea Container Ship with bulbous V-bow, multi-color stacked ISO containers,
 * aft bridge superstructure, radar mast, smokestack puffs, and twin V-wake foam!
 */
export function createOceanContainerShip({ anisotropy = 4 } = {}) {
  const root = new THREE.Group();
  root.userData.modeId = 'ship';
  root.rotation.order = 'YZX';

  // Sculpted 3D ship hull with pointed bow (+X) & square stern (-X)
  const hullPlan = new THREE.Shape();
  hullPlan.moveTo(-8.8, -1.9);
  hullPlan.lineTo(4.2, -1.9);
  hullPlan.quadraticCurveTo(7.8, -1.65, 9.6, 0.0);
  hullPlan.quadraticCurveTo(7.8, 1.65, 4.2, 1.9);
  hullPlan.lineTo(-8.8, 1.9);
  hullPlan.closePath();

  const lowerHullGeo = new THREE.ExtrudeGeometry(hullPlan, {
    depth: 1.05,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  lowerHullGeo.rotateX(Math.PI * 0.5);
  const lowerHullMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c, // marine anti-fouling crimson waterline
    roughness: 0.62,
    metalness: 0.16,
  });
  const lowerHull = new THREE.Mesh(lowerHullGeo, lowerHullMat);
  lowerHull.position.y = 0.2;
  root.add(lowerHull);

  const upperHullGeo = new THREE.ExtrudeGeometry(hullPlan, {
    depth: 1.4,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  upperHullGeo.rotateX(Math.PI * 0.5);
  const upperHullMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a, // deep navy slate freeboard
    roughness: 0.42,
    metalness: 0.35,
  });
  const upperHull = new THREE.Mesh(upperHullGeo, upperHullMat);
  upperHull.position.y = 1.6;
  upperHull.castShadow = true;
  upperHull.receiveShadow = true;
  root.add(upperHull);

  // Main Deck Floor
  const deckGeo = new THREE.ExtrudeGeometry(hullPlan, { depth: 0.12, bevelEnabled: false });
  deckGeo.rotateX(Math.PI * 0.5);
  const deck = new THREE.Mesh(
    deckGeo,
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 })
  );
  deck.scale.set(0.95, 1, 0.92);
  deck.position.y = 1.68;
  root.add(deck);

  // Aft Navigation Bridge Superstructure
  const whiteSuperMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.45,
  });
  const bridgeTier1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 3.1), whiteSuperMat);
  bridgeTier1.position.set(-6.6, 2.4, 0);
  bridgeTier1.castShadow = true;
  root.add(bridgeTier1);

  const bridgeTier2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, 2.7), whiteSuperMat);
  bridgeTier2.position.set(-6.5, 3.65, 0);
  root.add(bridgeTier2);

  // Flying Bridge Wings + Dark Tinted Windows
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 3.9), whiteSuperMat);
  bridgeDeck.position.set(-6.35, 4.45, 0);
  root.add(bridgeDeck);

  const bridgeGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.34, 3.75),
    new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.08, metalness: 0.35, clearcoat: 1 })
  );
  bridgeGlass.position.set(-5.64, 4.48, 0);
  root.add(bridgeGlass);

  // Funnel Smokestack (DTDC Magenta + Cobalt)
  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.58, 1.55, 16),
    new THREE.MeshStandardMaterial({ color: 0xc02669, roughness: 0.38 })
  );
  funnel.position.set(-7.65, 3.85, 0);
  funnel.rotation.z = 0.14;
  root.add(funnel);

  const funnelCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.46, 0.25, 16),
    upperHullMat
  );
  funnelCap.position.set(-7.75, 4.6, 0);
  funnelCap.rotation.z = 0.14;
  root.add(funnelCap);

  // Navigation Mast + Spinning Radar Bar
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.12, 1.8, 10),
    whiteSuperMat
  );
  mast.position.set(-6.35, 5.5, 0);
  root.add(mast);

  const radar = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.1, 1.35),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.6 })
  );
  radar.position.set(-6.35, 6.25, 0);
  root.add(radar);

  // Vibrant Multi-Color 40ft Shipping Containers (3 tiers stacked cleanly)
  const containerDefs = [
    { color: '#1D4ED8', code: 'DTDC SEA' },
    { color: '#0D9488', code: 'GLOBAL LCL' },
    { color: '#D97706', code: 'CARGO 40' },
    { color: '#C02669', code: 'PRIORITY' },
    { color: '#0284C7', code: 'EXPRESS' },
  ];
  const containerMats = containerDefs.map(
    (def) =>
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createContainerTexture({
          baseColor: def.color,
          stripeColor: '#FFFFFF',
          codeText: def.code,
          anisotropy,
        }),
        roughness: 0.44,
        metalness: 0.25,
      })
  );
  const containerGeo = new THREE.BoxGeometry(2.45, 0.92, 0.96);
  const bayXs = [-3.3, -0.55, 2.2, 4.95];
  const rowZs = [-1.04, 0, 1.04];

  bayXs.forEach((bx, bi) => {
    rowZs.forEach((rz, ri) => {
      const tiers = bi === 3 && ri !== 1 ? 2 : 3;
      for (let t = 0; t < tiers; t += 1) {
        const mat = containerMats[(bi * 3 + ri + t * 2) % containerMats.length];
        const c = new THREE.Mesh(containerGeo, mat);
        c.position.set(bx, 2.16 + t * 0.94, rz);
        c.castShadow = true;
        c.receiveShadow = true;
        root.add(c);
      }
    });
  });

  // Animated Bow Wake V-Foam Planes floating right on ocean surface
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wakeGeo = new THREE.PlaneGeometry(8.5, 0.85);
  const wakeLeft = new THREE.Mesh(wakeGeo, wakeMat);
  wakeLeft.rotation.x = -Math.PI * 0.5;
  wakeLeft.rotation.z = -0.34;
  wakeLeft.position.set(5.4, 0.08, -2.55);
  root.add(wakeLeft);

  const wakeRight = new THREE.Mesh(wakeGeo, wakeMat);
  wakeRight.rotation.x = -Math.PI * 0.5;
  wakeRight.rotation.z = 0.34;
  wakeRight.position.set(5.4, 0.08, 2.55);
  root.add(wakeRight);

  root.userData.radar = radar;
  root.userData.wakeLeft = wakeLeft;
  root.userData.wakeRight = wakeRight;
  return root;
}

/**
 * Widebody Commercial Cargo Freighter Aircraft (nose toward +X).
 */
export function createCargoAircraft({ anisotropy = 4 } = {}) {
  const root = new THREE.Group();
  root.userData.modeId = 'plane';
  root.rotation.order = 'YZX';

  const liveryTex = createAircraftLiveryTexture(anisotropy);
  const fuselageMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: liveryTex,
    roughness: 0.2,
    metalness: 0.25,
    clearcoat: 0.9,
  });
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.26,
    metalness: 0.45,
    clearcoat: 0.75,
  });
  const cobaltMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a8a,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.9,
  });
  const magentaMat = new THREE.MeshStandardMaterial({
    color: 0xc02669,
    roughness: 0.28,
    metalness: 0.25,
  });
  const cockpitMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.05,
    metalness: 0.35,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.14,
    metalness: 0.94,
  });

  // 1. Lathe Sculpted Aerodynamic Widebody Fuselage (oriented along X)
  const lathePts = [
    new THREE.Vector2(0.0, -5.2),
    new THREE.Vector2(0.24, -4.4),
    new THREE.Vector2(0.56, -3.2),
    new THREE.Vector2(0.76, -1.6),
    new THREE.Vector2(0.78, 1.8),
    new THREE.Vector2(0.74, 3.0),
    new THREE.Vector2(0.58, 3.85),
    new THREE.Vector2(0.32, 4.45),
    new THREE.Vector2(0.0, 4.78),
  ];
  const fuselageGeo = new THREE.LatheGeometry(lathePts, 24);
  fuselageGeo.rotateZ(-Math.PI * 0.5);
  const fuselage = new THREE.Mesh(fuselageGeo, fuselageMat);
  fuselage.castShadow = true;
  root.add(fuselage);

  // Dark Tinted Cockpit Wrap Glass
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.76), cockpitMat);
  cockpit.position.set(3.82, 0.3, 0);
  cockpit.rotation.z = -0.32;
  root.add(cockpit);

  // 2. Swept Dihedral Main Wings + Upturned Magenta Winglets
  [-1, 1].forEach((side) => {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.8, 0);
    wingShape.lineTo(0.1, side * 4.8);
    wingShape.lineTo(-1.1, side * 4.8);
    wingShape.lineTo(-1.8, 0);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI * 0.5);
    const wing = new THREE.Mesh(wingGeo, wingMat);
    wing.position.set(0.35, -0.1, 0);
    wing.rotation.x = side * -0.06; // subtle upward dihedral
    wing.castShadow = true;
    root.add(wing);

    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.09), magentaMat);
    winglet.position.set(-0.22, 0.52, side * 4.78);
    winglet.rotation.z = 0.25;
    winglet.rotation.x = side * 0.18;
    root.add(winglet);

    // Under-wing Turbofan Engine Pods
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.31, 1.35, 18), cobaltMat);
    nacelle.rotation.z = Math.PI * 0.5;
    nacelle.position.set(0.55, -0.42, side * 2.05);
    root.add(nacelle);

    const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.045, 10, 18), chromeMat);
    intakeLip.rotation.y = Math.PI * 0.5;
    intakeLip.position.set(1.22, -0.42, side * 2.05);
    root.add(intakeLip);

    // Navigation Strobe Light + Translucent Contrail Ribbon
    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 8),
      new THREE.MeshBasicMaterial({ color: side > 0 ? 0x22c55e : 0xef4444 })
    );
    navLight.position.set(-0.2, 0.84, side * 4.84);
    root.add(navLight);

    const contrail = new THREE.Mesh(
      new THREE.PlaneGeometry(7.5, 0.26),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    contrail.rotation.x = Math.PI * 0.5;
    contrail.position.set(-4.2, 0.76, side * 4.78);
    root.add(contrail);
  });

  // 3. Swept Vertical Tailfin & Horizontal Stabilizers
  const finShape = new THREE.Shape();
  finShape.moveTo(-2.7, 0.45);
  finShape.lineTo(-4.4, 2.55);
  finShape.lineTo(-5.25, 2.55);
  finShape.lineTo(-4.7, 0.35);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  finGeo.translate(0, 0, -0.07);
  const tailfin = new THREE.Mesh(finGeo, cobaltMat);
  tailfin.castShadow = true;
  root.add(tailfin);

  const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.16), magentaMat);
  finStripe.position.set(-4.4, 1.65, 0);
  root.add(finStripe);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 3.6), wingMat);
  hStab.position.set(-4.25, 0.4, 0);
  root.add(hStab);

  return root;
}

/**
 * Full Multi-Modal Coastal Logistics World:
 * - Skyway curved glowing corridor & moving pulse beacons
 * - Harbor bay animated water + breakwater seawall + Ship-to-Shore Port Gantry Cranes + Modern Skyline
 * - Multi-lane Coastal Expressway Bridge + Gantry Highway Arches + Streetlights + Trees
 */
export function createCoastalLogisticsWorld({ anisotropy = 4 } = {}) {
  const world = new THREE.Group();

  // 1. Extended Animated Ocean Channel
  const { material: oceanMat, uniforms: oceanUniforms } = createAnimatedOceanMaterial();
  const oceanGeo = new THREE.PlaneGeometry(240, 160, 72, 48);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI * 0.5;
  oceanMesh.position.set(0, OCEAN_WATER_Y, -30);
  oceanMesh.receiveShadow = true;
  world.add(oceanMesh);

  // 2. Foreground Coastal Shoreline Slope & Grass Shoulder beneath Bridge
  const landMat = new THREE.MeshStandardMaterial({ color: 0x3b7a57, roughness: 0.88 });
  const foregroundBank = new THREE.Mesh(new THREE.BoxGeometry(240, 4.2, 46), landMat);
  foregroundBank.position.set(0, -3.9, 34);
  foregroundBank.receiveShadow = true;
  world.add(foregroundBank);

  // 3. Elevated Multi-Lane Coastal Expressway Bridge
  const bridgeGroup = new THREE.Group();
  const deckLength = WORLD_SPAN + 44;

  const asphaltTex = createAsphaltTexture(anisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: asphaltTex,
    roughness: 0.76,
    metalness: 0.05,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });
  const steelRailMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.72 });

  // Solid Concrete Bridge Girder Deck
  const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(deckLength, 0.85, 11.8), concreteMat);
  bridgeBase.position.set(0, ROAD_DECK_Y - 0.45, 11.3);
  bridgeBase.receiveShadow = true;
  bridgeGroup.add(bridgeBase);

  // Asphalt Top Surface (offset +0.025 on Y to prevent Z-fighting)
  const asphaltTop = new THREE.Mesh(new THREE.PlaneGeometry(deckLength, 10.6), roadMat);
  asphaltTop.rotation.x = -Math.PI * 0.5;
  asphaltTop.position.set(0, ROAD_DECK_Y + 0.01, 11.3);
  asphaltTop.receiveShadow = true;
  bridgeGroup.add(asphaltTop);

  // Guardrails & Center Median Divider
  const median = new THREE.Mesh(new THREE.BoxGeometry(deckLength, 0.44, 0.36), concreteMat);
  median.position.set(0, ROAD_DECK_Y + 0.22, 11.3);
  bridgeGroup.add(median);

  [5.75, 16.85].forEach((zRail) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(deckLength, 0.34, 0.22), steelRailMat);
    rail.position.set(0, ROAD_DECK_Y + 0.36, zRail);
    bridgeGroup.add(rail);
  });

  // Bridge Support Piers descending cleanly into water
  const pierGeo = new THREE.BoxGeometry(1.4, 5.8, 8.6);
  for (let px = -64; px <= 64; px += 16) {
    const pier = new THREE.Mesh(pierGeo, concreteMat);
    pier.position.set(px, -3.4, 11.3);
    bridgeGroup.add(pier);
  }

  // Warm Highway Streetlights along Median
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.75 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.6,
  });
  for (let lx = -56; lx <= 56; lx += 18) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 8), poleMat);
    pole.position.set(lx, 2.2, 11.3);
    bridgeGroup.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 2.2), poleMat);
    arm.position.set(lx, 4.35, 11.3);
    bridgeGroup.add(arm);

    [-0.95, 0.95].forEach((zLamp) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.42), lampMat);
      lamp.position.set(lx, 4.28, 11.3 + zLamp);
      bridgeGroup.add(lamp);
    });
  }

  // Two Overhead LED Highway Gantry Arches
  const gantrySpecs = [
    { x: -16, title: 'NH-48 EXPRESS', sub: 'BLR-HUB -> BOM -> DEL', accent: '#F472B6' },
    { x: 20, title: 'GLOBAL PORT GATEWAY', sub: 'MAA-SEA <-> DXB <-> SIN', accent: '#38BDF8' },
  ];
  gantrySpecs.forEach((g) => {
    const gantry = new THREE.Group();
    [-5.65, 5.65].forEach((zLeg) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 5.6, 10), steelRailMat);
      leg.position.set(g.x, 2.8, 11.3 + zLeg);
      gantry.add(leg);
    });
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 11.8), steelRailMat);
    crossbar.position.set(g.x, 5.5, 11.3);
    gantry.add(crossbar);

    const signTex = createGantrySignTexture(g.title, g.sub, g.accent, anisotropy);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.45, 7.6),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex, roughness: 0.35 })
    );
    signBoard.position.set(g.x, 5.1, 11.3);
    gantry.add(signBoard);
    bridgeGroup.add(gantry);
  });

  world.add(bridgeGroup);

  // 4. Far Waterfront Container Terminal Pier, Port Gantry Cranes & Modern Skyline
  const portGroup = new THREE.Group();
  const quay = new THREE.Mesh(new THREE.BoxGeometry(200, 4.5, 42), concreteMat);
  quay.position.set(0, -3.55, -42);
  quay.receiveShadow = true;
  portGroup.add(quay);

  // Port Apron Coastal Seawall Edge
  const quayEdge = new THREE.Mesh(new THREE.BoxGeometry(200, 0.55, 1.2), steelRailMat);
  quayEdge.position.set(0, -1.2, -21.4);
  portGroup.add(quayEdge);

  // Towering Crimson/Magenta Ship-to-Shore Gantry Cranes (Tall vertical landmarks!)
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xc02669, roughness: 0.36, metalness: 0.35 });
  const craneAccentMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
  [-18, 14].forEach((cx) => {
    const crane = new THREE.Group();
    [-1.4, 1.4].forEach((lx) => {
      [-1.4, 1.4].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 13.5, 0.42), craneMat);
        leg.position.set(cx + lx, 5.4, -24.5 + lz);
        leg.castShadow = true;
        crane.add(leg);
      });
    });
    const boom = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 14.5), craneMat);
    boom.position.set(cx, 10.2, -21.8);
    crane.add(boom);

    const upperTie = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 12.2), craneAccentMat);
    upperTie.position.set(cx, 12.2, -22.5);
    upperTie.rotation.x = 0.25;
    crane.add(upperTie);

    const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 1.4), craneAccentMat);
    trolley.position.set(cx, 9.6, -18.2);
    crane.add(trolley);

    portGroup.add(crane);
  });

  // Port Yard Container Stacks (Instanced / Grouped colorful boxes)
  const portColors = [0x1d4ed8, 0x0d9488, 0xd97706, 0xc02669, 0x0284c7];
  const yardContainerGeo = new THREE.BoxGeometry(2.6, 0.95, 1.0);
  portColors.forEach((col, ci) => {
    const yardMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.2 });
    for (let k = 0; k < 5; k += 1) {
      const box = new THREE.Mesh(yardContainerGeo, yardMat);
      box.position.set(-42 + ci * 18 + (k % 2) * 3.1, -0.82 + Math.floor(k / 2) * 0.96, -27.5 - (k % 3) * 1.4);
      portGroup.add(box);
    }
  });

  // Sunlit Coastal Glass Skyline Towers
  const skyTexA = createSkyscraperFacadeTexture('#0F172A', anisotropy);
  const skyTexB = createSkyscraperFacadeTexture('#111827', anisotropy);
  const towerMats = [
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: skyTexA, roughness: 0.24, metalness: 0.42 }),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: skyTexB, roughness: 0.24, metalness: 0.42 }),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36, metalness: 0.35 }),
  ];
  const crownCapMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const towers = [
    { x: -48, z: -38, w: 6.2, h: 17, d: 5.4, m: 0 },
    { x: -38, z: -41, w: 5.5, h: 24, d: 5.2, m: 1 },
    { x: -29, z: -39, w: 4.8, h: 14, d: 4.6, m: 2 },
    { x: -6, z: -42, w: 6.8, h: 26, d: 5.6, m: 0 },
    { x: 5, z: -39, w: 5.4, h: 19, d: 4.8, m: 2 },
    { x: 24, z: -41, w: 6.4, h: 23, d: 5.4, m: 1 },
    { x: 35, z: -38, w: 5.2, h: 16, d: 4.8, m: 0 },
    { x: 46, z: -40, w: 6.0, h: 21, d: 5.2, m: 2 },
  ];
  towers.forEach((t) => {
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), towerMats[t.m]);
    bldg.position.set(t.x, t.h * 0.5 - 1.3, t.z);
    portGroup.add(bldg);

    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.3, 0.45, t.d + 0.3), crownCapMat);
    roofTrim.position.set(t.x, t.h - 1.2, t.z);
    portGroup.add(roofTrim);
  });

  // Distant Emerald Coastal Headland Hills Framing the City Horizon
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.92 });
  [
    { x: -58, z: -64, r: 22, sx: 1.5, sy: 0.7 },
    { x: -16, z: -68, r: 26, sx: 1.8, sy: 0.8 },
    { x: 32, z: -66, r: 24, sx: 1.6, sy: 0.72 },
    { x: 72, z: -64, r: 20, sx: 1.4, sy: 0.65 },
  ].forEach((h) => {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(h.r, 18, 12), hillMat);
    hill.scale.set(h.sx, h.sy, 0.8);
    hill.position.set(h.x, -4.5, h.z);
    portGroup.add(hill);
  });

  // 2 Spinning Offshore/Coastal Wind Turbines for lively environmental motion
  const turbines = [];
  [-54, 48].forEach((tx) => {
    const turbine = new THREE.Group();
    const mastMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.36, 13, 12),
      craneAccentMat
    );
    mastMesh.position.set(tx, 5.2, -26);
    turbine.add(mastMesh);

    const hub = new THREE.Group();
    hub.position.set(tx, 11.7, -25.4);
    for (let b = 0; b < 3; b += 1) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 0.08), craneAccentMat);
      blade.position.y = 1.8;
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (b * Math.PI * 2) / 3;
      bladePivot.add(blade);
      hub.add(bladePivot);
    }
    turbine.add(hub);
    portGroup.add(turbine);
    turbines.push(hub);
  });

  // Instanced Emerald Coastal Trees along Quay Boulevard (> 20 instances -> InstancedMesh!)
  const treeCount = 28;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.4, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const crownGeo = new THREE.ConeGeometry(1.1, 2.8, 9);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  for (let i = 0; i < treeCount; i += 1) {
    const tx = -54 + i * 4.0 + ((i % 3) - 1) * 0.6;
    const tz = -31.5 - (i % 2) * 2.1;
    const s = 0.85 + ((i * 7) % 10) * 0.03;

    dummy.position.set(tx, -0.6, tz);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 1.2 * s - 0.5, tz);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);

    cTmp.setHSL(0.38 + (i % 4) * 0.015, 0.52, 0.34 + (i % 3) * 0.04);
    crownInst.setColorAt(i, cTmp);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  portGroup.add(trunkInst, crownInst);

  world.add(portGroup);

  // 5. Glowing 3D Curved Aerial Corridor Ribbon
  const airPoints = [];
  for (let i = 0; i <= 40; i += 1) {
    const p = i / 40;
    const x = -(WORLD_SPAN - 12) * 0.5 + p * (WORLD_SPAN - 12);
    const wave = p * Math.PI * 2;
    const z = -17.5 + Math.sin(wave) * 5.8;
    const y = 11.8 + Math.sin(p * Math.PI) * 2.6 + Math.cos(wave * 1.5) * 0.45;
    airPoints.push(new THREE.Vector3(x, y, z));
  }
  const airCurve = new THREE.CatmullRomCurve3(airPoints);
  const airTube = new THREE.Mesh(
    new THREE.TubeGeometry(airCurve, 72, 0.12, 8, false),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.55,
    })
  );
  world.add(airTube);

  return {
    world,
    oceanUniforms,
    turbines,
    bridgeGroup,
    portGroup,
    airTube,
  };
}
