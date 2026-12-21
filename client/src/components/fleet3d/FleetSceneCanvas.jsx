import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  LANE_EASTBOUND_Z,
  LANE_WESTBOUND_Z,
  computeDampedAlpha,
  getCameraTargetSpec,
  sampleAircraftPose,
  sampleRoadVehiclePose,
  sampleShipPose,
} from './fleetKinematics.js';
import { createContactShadowTexture, createSkyDomeTexture } from './fleetMaterials.js';
import {
  createCargoAircraft,
  createCoastalLogisticsWorld,
  createExpressVan,
  createLineHaulTruck,
  createOceanContainerShip,
} from './fleetModels.js';

const _camPosTarget = new THREE.Vector3();
const _lookAtTarget = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareWebGL() {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function FleetSceneCanvas({
  corridorFilter = 'all',
  cameraTargetMode = 'overview',
  isPlaying = true,
  speedMultiplier = 1,
  onSelectVehicle,
  onManualOrbitStart,
}) {
  const mountRef = useRef(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    corridorFilter,
    cameraTargetMode,
    isPlaying,
    speedMultiplier,
    onSelectVehicle,
    onManualOrbitStart,
    userManualOrbit: false,
    lastCameraTargetMode: cameraTargetMode,
    lastCorridorFilter: corridorFilter,
  });

  // Sync latest React UI state into mutable ref without recreating WebGL context
  useEffect(() => {
    const prevMode = stateRef.current.cameraTargetMode;
    const prevCorridor = stateRef.current.corridorFilter;
    stateRef.current.corridorFilter = corridorFilter;
    stateRef.current.cameraTargetMode = cameraTargetMode;
    stateRef.current.isPlaying = isPlaying;
    stateRef.current.speedMultiplier = speedMultiplier;
    stateRef.current.onSelectVehicle = onSelectVehicle;
    stateRef.current.onManualOrbitStart = onManualOrbitStart;

    if (prevMode !== cameraTargetMode || prevCorridor !== corridorFilter) {
      stateRef.current.userManualOrbit = false;
    }
  }, [corridorFilter, cameraTargetMode, isPlaying, speedMultiplier, onSelectVehicle, onManualOrbitStart]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(300, container.clientWidth || 720);
    const height = Math.max(240, container.clientHeight || 440);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'fleet-3d-canvas');

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const horizonColor = new THREE.Color('#7DD3FC');
    scene.background = horizonColor;
    scene.fog = new THREE.FogExp2('#BAE6FD', 0.0022);

    // Studio RoomEnvironment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Rich Procedural Golden-Hour Azure Sky Dome (crisp contrast behind white aircraft & cranes)
    const skyTex = createSkyDomeTexture();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 20),
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        fog: false,
      })
    );
    scene.add(skyDome);

    // Warm Golden Sunlight + Cool Sky/Sea Hemisphere Fill
    const hemiLight = new THREE.HemisphereLight('#93C5FD', '#1E3A5F', 0.85);
    scene.add(hemiLight);

    const keySun = new THREE.DirectionalLight('#FFEAD5', 2.25);
    keySun.position.set(42, 48, 36);
    keySun.castShadow = !isSoftwareGl;
    keySun.shadow.mapSize.width = 1024;
    keySun.shadow.mapSize.height = 1024;
    keySun.shadow.camera.near = 10;
    keySun.shadow.camera.far = 150;
    const d = 44;
    keySun.shadow.camera.left = -d;
    keySun.shadow.camera.right = d;
    keySun.shadow.camera.top = d;
    keySun.shadow.camera.bottom = -d;
    keySun.shadow.bias = -0.0005;
    keySun.shadow.normalBias = 0.025;
    scene.add(keySun);

    const rimLight = new THREE.DirectionalLight('#7DD3FC', 0.65);
    rimLight.position.set(-38, 18, -32);
    scene.add(rimLight);

    // Camera & OrbitControls
    const initialPreset = CAMERA_PRESETS.overview;
    const camera = new THREE.PerspectiveCamera(initialPreset.fov, width / height, 0.4, 500);
    camera.position.set(...initialPreset.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.minDistance = 8;
    controls.maxDistance = 82;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.18;
    controls.update();

    const handleControlStart = () => {
      stateRef.current.userManualOrbit = true;
      if (stateRef.current.onManualOrbitStart) {
        stateRef.current.onManualOrbitStart();
      }
    };
    controls.addEventListener('start', handleControlStart);

    // Procedural Environment & Multi-Part Hero Vehicles
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
    const contactShadowTex = createContactShadowTexture();

    const env = createCoastalLogisticsWorld({ anisotropy: maxAnisotropy });
    scene.add(env.world);

    const aircraft = createCargoAircraft({ anisotropy: maxAnisotropy });
    scene.add(aircraft);

    const ship = createOceanContainerShip({ anisotropy: maxAnisotropy });
    scene.add(ship);

    const lineHaulTruck = createLineHaulTruck({
      anisotropy: maxAnisotropy,
      shadowTex: contactShadowTex,
    });
    scene.add(lineHaulTruck);

    const expressVan = createExpressVan({
      variant: 'express',
      anisotropy: maxAnisotropy,
      shadowTex: contactShadowTex,
    });
    scene.add(expressVan);

    const evVan = createExpressVan({
      variant: 'ev',
      anisotropy: maxAnisotropy,
      shadowTex: contactShadowTex,
    });
    scene.add(evVan);

    const urbanVan2 = createExpressVan({
      variant: 'express',
      anisotropy: maxAnisotropy,
      shadowTex: contactShadowTex,
    });
    scene.add(urbanVan2);

    // Fun funnel smoke puffs rising off the Ocean Container Vessel
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.95,
      transparent: true,
      opacity: 0.48,
    });
    const smokeGeo = new THREE.SphereGeometry(0.42, 10, 10);
    const smokePuffs = Array.from({ length: 5 }, (_, idx) => {
      const m = new THREE.Mesh(smokeGeo, smokeMat.clone());
      m.userData.phase = idx / 5;
      scene.add(m);
      return m;
    });

    // Dedicated raycast interactables list (never recurse whole scene)
    const clickableVehicles = [aircraft, ship, lineHaulTruck, expressVan, evVan, urbanVan2];
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 5) return; // Ignore orbit drags
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(clickableVehicles, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData.modeId && obj.parent) {
          obj = obj.parent;
        }
        if (obj?.userData?.modeId && stateRef.current.onSelectVehicle) {
          stateRef.current.userManualOrbit = false;
          stateRef.current.onSelectVehicle(obj.userData.modeId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Pre-compile shaders on GPU; skip on SwiftShader to avoid startup stall
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ResizeObserver for exact responsive canvas framing inside split grid
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextW = Math.max(240, Math.floor(entry.contentRect.width));
        const nextH = Math.max(200, Math.floor(entry.contentRect.height));
        camera.aspect = nextW / nextH;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, nextH);
      }
    });
    resizeObserver.observe(container);

    // WebGL context loss safety
    let disposed = false;
    let frameId = 0;

    const handleContextLost = (event) => {
      event.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Simulation clock starting cleanly mid-vista so all 4 modes frame cleanly right away
    let simTime = 11.4;
    let lastNow = performance.now();

    function applyVehicleKinematics(elapsedSim, dt) {
      // 1. Widebody Cargo Aircraft
      const airPose = sampleAircraftPose(elapsedSim);
      aircraft.position.set(airPose.x, airPose.y, airPose.z);
      aircraft.rotation.set(airPose.roll, airPose.yaw, airPose.pitch);

      // 2. Ocean Container Ship + animated bow wake & radar sweep + funnel puffs
      const shipPose = sampleShipPose(elapsedSim, 3.0, -32);
      ship.position.set(shipPose.x, shipPose.y, shipPose.z);
      ship.rotation.set(shipPose.roll, shipPose.yaw, shipPose.pitch);
      if (ship.userData.radar) {
        ship.userData.radar.rotation.y += dt * 3.2;
      }
      if (ship.userData.wakeLeft && ship.userData.wakeRight) {
        const wakePulse = 0.92 + Math.sin(elapsedSim * 4.5) * 0.1;
        ship.userData.wakeLeft.scale.set(wakePulse, 1, 1);
        ship.userData.wakeRight.scale.set(wakePulse, 1, 1);
      }
      smokePuffs.forEach((puff) => {
        const p = (puff.userData.phase + elapsedSim * 0.35) % 1;
        puff.position.set(
          shipPose.x - 7.7 - p * 4.2,
          shipPose.y + 4.9 + p * 3.1,
          shipPose.z + Math.sin(p * 6 + elapsedSim) * 0.25
        );
        const s = 0.65 + p * 1.9;
        puff.scale.setScalar(s);
        puff.material.opacity = (1 - p) * 0.45;
      });

      // 3. Road Convoy (guaranteed zero-overlap spacing on Eastbound & Westbound lanes)
      const truckPose = sampleRoadVehiclePose({
        simTime: elapsedSim,
        speed: 7.8,
        direction: 1,
        startX: -84,
        laneZ: LANE_EASTBOUND_Z,
        wheelRadius: lineHaulTruck.userData.wheelRadius,
      });
      lineHaulTruck.position.set(truckPose.x, truckPose.y, truckPose.z);
      lineHaulTruck.rotation.y = truckPose.yaw;
      lineHaulTruck.userData.wheels?.forEach((w) => {
        w.rotation.z = -truckPose.wheelSpin;
      });

      const expressVanPose = sampleRoadVehiclePose({
        simTime: elapsedSim,
        speed: 7.8,
        direction: 1,
        startX: -60,
        laneZ: LANE_EASTBOUND_Z,
        wheelRadius: expressVan.userData.wheelRadius,
      });
      expressVan.position.set(expressVanPose.x, expressVanPose.y, expressVanPose.z);
      expressVan.rotation.y = expressVanPose.yaw;
      expressVan.userData.wheels?.forEach((w) => {
        w.rotation.z = -expressVanPose.wheelSpin;
      });

      const evVanPose = sampleRoadVehiclePose({
        simTime: elapsedSim,
        speed: 9.5,
        direction: -1,
        startX: 92,
        laneZ: LANE_WESTBOUND_Z,
        wheelRadius: evVan.userData.wheelRadius,
      });
      evVan.position.set(evVanPose.x, evVanPose.y, evVanPose.z);
      evVan.rotation.y = evVanPose.yaw;
      evVan.userData.wheels?.forEach((w) => {
        w.rotation.z = -evVanPose.wheelSpin;
      });

      const urbanVan2Pose = sampleRoadVehiclePose({
        simTime: elapsedSim,
        speed: 9.5,
        direction: -1,
        startX: 132,
        laneZ: LANE_WESTBOUND_Z,
        wheelRadius: urbanVan2.userData.wheelRadius,
      });
      urbanVan2.position.set(urbanVan2Pose.x, urbanVan2Pose.y, urbanVan2Pose.z);
      urbanVan2.rotation.y = urbanVan2Pose.yaw;
      urbanVan2.userData.wheels?.forEach((w) => {
        w.rotation.z = -urbanVan2Pose.wheelSpin;
      });

      // Environmental coastal wind turbines & ocean waves
      env.oceanUniforms.uTime.value = elapsedSim;
      env.turbines.forEach((hub, idx) => {
        hub.rotation.z = -elapsedSim * (1.2 + idx * 0.25);
      });

      return {
        plane: airPose,
        ship: shipPose,
        truck: truckPose,
        van: expressVanPose,
      };
    }

    function updateCameraFollow(vehiclePositions, dt) {
      if (stateRef.current.userManualOrbit) {
        controls.update();
        return;
      }

      const mode = stateRef.current.cameraTargetMode;
      const followModeId = ['plane', 'ship', 'truck', 'van'].includes(mode) ? mode : null;

      const targetSpec = getCameraTargetSpec({
        corridorFilter: stateRef.current.corridorFilter,
        followModeId,
        vehiclePositions,
      });

      _camPosTarget.set(...targetSpec.position);
      _lookAtTarget.set(...targetSpec.target);

      const alpha = computeDampedAlpha(followModeId ? 4.2 : 3.2, dt);
      camera.position.lerp(_camPosTarget, alpha);
      controls.target.lerp(_lookAtTarget, alpha);

      if (Math.abs(camera.fov - targetSpec.fov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetSpec.fov, alpha);
        camera.updateProjectionMatrix();
      }
      controls.update();
    }

    // Software WebGL loop pacing via fenceSync (never bare setTimeout after render)
    function afterDraw(cb) {
      const gl = renderer.getContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function renderStep() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const activeDt =
        stateRef.current.isPlaying && !prefersReducedMotion
          ? rawDt * stateRef.current.speedMultiplier
          : 0;
      simTime += activeDt;

      const positions = applyVehicleKinematics(simTime, activeDt);
      updateCameraFollow(positions, rawDt);

      renderer.render(scene, camera);

      if (prefersReducedMotion) {
        return; // single crisp frame on reduced-motion
      }
      if (isSoftwareGl) {
        afterDraw(renderStep);
      } else {
        frameId = requestAnimationFrame(renderStep);
      }
    }

    // Initial render kick-off
    if (prefersReducedMotion) {
      const positions = applyVehicleKinematics(simTime, 0);
      updateCameraFollow(positions, 0.016);
      renderer.render(scene, camera);
      controls.addEventListener('change', () => renderer.render(scene, camera));
    } else if (isSoftwareGl) {
      frameId = requestAnimationFrame(renderStep);
    } else {
      frameId = requestAnimationFrame(renderStep);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      const disposedGeometries = new Set();
      const disposedMaterials = new Set();
      const disposedTextures = new Set();

      scene.traverse((node) => {
        if (node.geometry && !disposedGeometries.has(node.geometry)) {
          disposedGeometries.add(node.geometry);
          node.geometry.dispose();
        }
        if (node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((mat) => {
            if (!mat || disposedMaterials.has(mat)) return;
            disposedMaterials.add(mat);
            ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'envMap'].forEach((prop) => {
              if (mat[prop] && !disposedTextures.has(mat[prop])) {
                disposedTextures.add(mat[prop]);
                mat[prop].dispose();
              }
            });
            mat.dispose();
          });
        }
      });

      envTarget.dispose();
      contactShadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (contextLost) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0F172A] text-white p-6 text-center rounded-2xl">
        <div>
          <p className="font-display font-bold text-base">3D Fleet Viewport Paused</p>
          <p className="text-xs text-slate-300 mt-1">
            Graphics context was interrupted. Reload the page to restore the 3D showcase.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative rounded-2xl overflow-hidden select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D courier fleet scene showing cargo aircraft, ocean container ship, heavy truck, and delivery vans"
    />
  );
}
