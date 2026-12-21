import * as THREE from 'three';

function makeCanvasTexture(width, height, drawFn, options = {}) {
  const {
    repeatX = 1,
    repeatY = 1,
    srgb = true,
    anisotropy = 4,
    wrap = true,
  } = options;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (wrap) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  } else {
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createAsphaltTexture(anisotropy = 4) {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      // Rich dark slate asphalt
      ctx.fillStyle = '#2A303C';
      ctx.fillRect(0, 0, w, h);

      // Subtle mineral grain across tarmac
      for (let i = 0; i < 3600; i += 1) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 19341.123) % 1;
        const px = Math.abs(x) * w;
        const py = Math.abs(y) * h;
        const shade = i % 3 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(10,14,22,0.09)';
        ctx.fillStyle = shade;
        ctx.fillRect(px, py, 2, 2);
      }

      // Subtle darker lane wear bands
      ctx.fillStyle = 'rgba(15, 20, 30, 0.22)';
      ctx.fillRect(0, h * 0.16, w, h * 0.22);
      ctx.fillRect(0, h * 0.62, w, h * 0.22);

      // Warm amber edge shoulder stripes
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(0, h * 0.055, w, h * 0.022);
      ctx.fillRect(0, h * 0.923, w, h * 0.022);

      // Crisp dashed white center divider
      ctx.fillStyle = '#F8FAFC';
      for (let x = 24; x < w; x += 128) {
        ctx.fillRect(x, h * 0.488, 72, h * 0.024);
      }
    },
    { repeatX: 10, repeatY: 1, srgb: true, anisotropy }
  );
}

export function createTrailerLiveryTexture(anisotropy = 4) {
  return makeCanvasTexture(
    1024,
    384,
    (ctx, w, h) => {
      // Clean pearl-white industrial aluminum trailer shell
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#FFFFFF');
      bgGrad.addColorStop(0.82, '#F1F5F9');
      bgGrad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Vertical panel rib seams
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 2;
      for (let x = 64; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Bold Cobalt-Blue & Magenta aerodynamic diagonal speed ribbon
      ctx.fillStyle = '#1E3A8A';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.64);
      ctx.lineTo(w * 0.46, h * 0.64);
      ctx.lineTo(w * 0.54, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#C02669';
      ctx.beginPath();
      ctx.moveTo(w * 0.43, h * 0.64);
      ctx.lineTo(w * 0.51, h * 0.64);
      ctx.lineTo(w * 0.59, 0);
      ctx.lineTo(w * 0.52, 0);
      ctx.closePath();
      ctx.fill();

      // Brand wordmark
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 92px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('DTDC', 54, h * 0.30);

      ctx.fillStyle = '#1E293B';
      ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('EXPRESS CARGO', 610, h * 0.29);

      ctx.fillStyle = '#C02669';
      ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
      ctx.fillText('NATIONAL LINE-HAUL · SEALED PARCEL FREIGHT', 56, h * 0.78);

      // Red-white reflective safety strip along bottom skirt
      for (let x = 20; x < w - 20; x += 56) {
        ctx.fillStyle = (x / 56) % 2 === 0 ? '#E11D48' : '#F8FAFC';
        ctx.fillRect(x, h - 22, 42, 10);
      }
    },
    { wrap: false, srgb: true, anisotropy }
  );
}

export function createVanLiveryTexture({
  bodyColor = '#FFFFFF',
  stripePrimary = '#C02669',
  stripeSecondary = '#0284C7',
  subtitle = 'EXPRESS DISPATCH',
  anisotropy = 4,
}) {
  return makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = bodyColor;
      ctx.fillRect(0, 0, w, h);

      // Clean diagonal graphic swoosh
      ctx.fillStyle = stripeSecondary;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.68);
      ctx.lineTo(w, h * 0.52);
      ctx.lineTo(w, h * 0.62);
      ctx.lineTo(0, h * 0.78);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = stripePrimary;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.lineTo(w, h * 0.62);
      ctx.lineTo(w, h * 0.71);
      ctx.lineTo(0, h * 0.87);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('DTDC', 36, 98);

      ctx.fillStyle = stripePrimary;
      ctx.font = '700 20px "DM Sans", system-ui, sans-serif';
      ctx.fillText(subtitle, 38, 130);
    },
    { wrap: false, srgb: true, anisotropy }
  );
}

export function createContainerTexture({
  baseColor = '#1D4ED8',
  stripeColor = '#F8FAFC',
  codeText = 'DTDC 40HC',
  anisotropy = 4,
}) {
  return makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);

      // Corrugated steel vertical ribs shading
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(x, 0, 8, h);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(x + 8, 0, 6, h);
      }

      // Top & bottom structural rail frames
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(0, 0, w, 14);
      ctx.fillRect(0, h - 14, w, 14);

      // Crisp container stencil band
      ctx.fillStyle = stripeColor;
      ctx.fillRect(28, h * 0.34, 210, 52);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 28px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(codeText, 40, h * 0.34 + 27);
    },
    { wrap: false, srgb: true, anisotropy }
  );
}

export function createAircraftLiveryTexture(anisotropy = 4) {
  return makeCanvasTexture(
    1024,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.55, '#F8FAFC');
      grad.addColorStop(0.57, '#1E3A8A');
      grad.addColorStop(0.64, '#C02669');
      grad.addColorStop(0.67, '#E2E8F0');
      grad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Freight deck windows near forward cabin
      ctx.fillStyle = '#0F172A';
      for (let x = 180; x < 420; x += 26) {
        ctx.beginPath();
        ctx.roundRect(x, 96, 12, 18, 5);
        ctx.fill();
      }

      ctx.fillStyle = '#1E3A8A';
      ctx.font = '800 40px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('DTDC AIR CARGO', 470, 114);
    },
    { wrap: false, srgb: true, anisotropy }
  );
}

export function createSkyscraperFacadeTexture(tintHex = '#0F172A', anisotropy = 4) {
  return makeCanvasTexture(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = tintHex;
      ctx.fillRect(0, 0, w, h);

      const cols = 8;
      const rows = 20;
      const padX = 7;
      const padY = 7;
      const cellW = w / cols;
      const cellH = h / rows;

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const hash = Math.abs(Math.sin((r * 31 + c * 17) * 43.17));
          if (hash > 0.78) {
            ctx.fillStyle = '#FBBF24'; // warm amber interior window
          } else if (hash > 0.42) {
            ctx.fillStyle = '#38BDF8'; // sky blue glass
          } else {
            ctx.fillStyle = '#1E3A8A'; // deep sapphire curtain glass
          }
          ctx.fillRect(
            c * cellW + padX * 0.5,
            r * cellH + padY * 0.5,
            cellW - padX,
            cellH - padY
          );
        }
      }
    },
    { repeatX: 1, repeatY: 2, srgb: true, anisotropy }
  );
}

export function createGantrySignTexture(title, subtitle, accentColor = '#F472B6', anisotropy = 4) {
  return makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = accentColor;
      ctx.fillRect(0, 0, 14, h);
      ctx.fillRect(w - 14, 0, 14, h);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(title, w * 0.5, 52);

      ctx.fillStyle = accentColor;
      ctx.font = '600 21px "DM Sans", system-ui, sans-serif';
      ctx.fillText(subtitle, w * 0.5, 92);
    },
    { wrap: false, srgb: true, anisotropy }
  );
}

export function createContactShadowTexture() {
  return makeCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.5);
      grad.addColorStop(0, 'rgba(10, 15, 28, 0.78)');
      grad.addColorStop(0.55, 'rgba(10, 15, 28, 0.36)');
      grad.addColorStop(1, 'rgba(10, 15, 28, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { wrap: false, srgb: true, anisotropy: 1 }
  );
}

export function createSkyDomeTexture() {
  return makeCanvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0.0, '#0C4A6E'); // Deep zenith sapphire
      skyGrad.addColorStop(0.26, '#0284C7'); // Crisp mid azure sky
      skyGrad.addColorStop(0.47, '#38BDF8'); // Bright coastal cyan
      skyGrad.addColorStop(0.55, '#E0F2FE'); // Soft atmospheric horizon mist
      skyGrad.addColorStop(0.62, '#FDE68A'); // Warm golden sunlight horizon band
      skyGrad.addColorStop(1.0, '#075985'); // Lower hemisphere sea tone
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Soft sunlit cirrus clouds across upper horizon
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let i = 0; i < 18; i += 1) {
        const cx = ((i * 173) % w);
        const cy = h * (0.28 + (i % 5) * 0.042);
        const rx = 70 + (i % 4) * 38;
        const ry = 10 + (i % 3) * 6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { wrap: false, srgb: true, anisotropy: 2 }
  );
}

export function createAnimatedOceanMaterial() {
  const uniforms = {
    uTime: { value: 0 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#075985'),
    roughness: 0.22,
    metalness: 0.12,
    envMapIntensity: 1.15,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader =
      `
      uniform float uTime;
      varying float vWaveCrest;
      varying vec3 vWorldPos;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float waveA = sin(position.x * 0.24 + uTime * 1.45) * cos(position.y * 0.21 + uTime * 1.05) * 0.22;
        float waveB = sin(position.x * 0.55 - uTime * 1.9 + position.y * 0.4) * 0.08;
        transformed.z += waveA + waveB;
        vWaveCrest = smoothstep(0.11, 0.28, waveA + waveB);
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `
      );

    shader.fragmentShader =
      `
      varying float vWaveCrest;
      varying vec3 vWorldPos;
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec3 deepSapphire = vec3(0.02, 0.16, 0.36);
        vec3 coastalTurquoise = vec3(0.04, 0.44, 0.62);
        vec3 foamWhite = vec3(0.84, 0.95, 1.0);
        float coastalMix = smoothstep(-48.0, 4.0, vWorldPos.z);
        vec3 seaTone = mix(deepSapphire, coastalTurquoise, coastalMix * 0.82);
        diffuseColor.rgb = mix(seaTone, foamWhite, vWaveCrest * 0.38);
      `
      );
  };

  return { material, uniforms };
}
