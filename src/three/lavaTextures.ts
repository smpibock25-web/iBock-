import * as THREE from 'three';

export interface VolcanicTextureSet {
  colorMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic pseudo-random helper so volcanic cracks look crisp and repeatable */
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates procedural Voronoi-like cracked volcanic basalt PBR textures
 * with glowing molten lava fissures, completely dependency-free.
 */
export function createVolcanicTextures(maxAnisotropy: number): VolcanicTextureSet {
  const size = 512;
  const rand = seededRandom(4207);

  // Build jittered grid seed points for volcanic rock plates
  const grid = 6;
  const cell = size / grid;
  const pts: Array<{ x: number; y: number }> = [];
  for (let gy = -1; gy <= grid; gy++) {
    for (let gx = -1; gx <= grid; gx++) {
      pts.push({
        x: (gx + 0.18 + rand() * 0.64) * cell,
        y: (gy + 0.18 + rand() * 0.64) * cell,
      });
    }
  }

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const cData = cCtx.createImageData(size, size);
  const eData = eCtx.createImageData(size, size);
  const rData = rCtx.createImageData(size, size);
  const bData = bCtx.createImageData(size, size);

  // Fast coarse Voronoi crack calculation
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Subtle domain warp for organic magma veins
      const wx = x + Math.sin(y * 0.045) * 6.5 + Math.cos(x * 0.032 + y * 0.025) * 4.5;
      const wy = y + Math.cos(x * 0.042) * 6.5 + Math.sin(y * 0.036 - x * 0.021) * 4.5;

      let d1 = 1e9;
      let d2 = 1e9;
      let plateHash = 0;

      for (let i = 0; i < pts.length; i++) {
        const dx = wx - pts[i].x;
        const dy = wy - pts[i].y;
        const dist = dx * dx + dy * dy;
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
          plateHash = i;
        } else if (dist < d2) {
          d2 = dist;
        }
      }

      const edge = Math.sqrt(d2) - Math.sqrt(d1);
      // High-frequency basalt grain noise
      const grain =
        Math.sin(x * 0.37 + plateHash * 1.3) * Math.cos(y * 0.41 - plateHash) * 0.5 +
        Math.sin((x + y) * 0.19) * 0.3;

      const idx = (y * size + x) * 4;
      const lavaThreshold = 5.4;

      if (edge < lavaThreshold) {
        // Molten glowing crack seam
        const t = 1 - edge / lavaThreshold; // 1 = center of magma vein, 0 = rock edge
        const heat = Math.pow(t, 1.35);

        const rCol = Math.min(255, Math.round(180 + heat * 75));
        const gCol = Math.min(255, Math.round(40 + heat * 185));
        const bCol = Math.min(255, Math.round(8 + Math.pow(heat, 2.5) * 115));

        cData.data[idx] = rCol;
        cData.data[idx + 1] = gCol;
        cData.data[idx + 2] = bCol;
        cData.data[idx + 3] = 255;

        eData.data[idx] = rCol;
        eData.data[idx + 1] = gCol;
        eData.data[idx + 2] = bCol;
        eData.data[idx + 3] = 255;

        // Magma is glossier than surrounding ash stone
        const rough = Math.round(65 + (1 - heat) * 85);
        rData.data[idx] = rough;
        rData.data[idx + 1] = rough;
        rData.data[idx + 2] = rough;
        rData.data[idx + 3] = 255;

        // Recessed fissure in bump map
        const bump = Math.round(35 + (1 - heat) * 65);
        bData.data[idx] = bump;
        bData.data[idx + 1] = bump;
        bData.data[idx + 2] = bump;
        bData.data[idx + 3] = 255;
      } else {
        // Dark volcanic basalt stone plate
        const rimGlow = Math.max(0, 1 - (edge - lavaThreshold) / 7.5);
        const shade = ((plateHash * 17) % 14) - 6;
        const base = Math.max(18, Math.min(58, 30 + shade + Math.round(grain * 12)));

        cData.data[idx] = Math.min(255, base + Math.round(rimGlow * 28));
        cData.data[idx + 1] = Math.min(255, base - 2 + Math.round(rimGlow * 10));
        cData.data[idx + 2] = Math.max(14, base - 4);
        cData.data[idx + 3] = 255;

        // Subtle ember spill along rock edge
        eData.data[idx] = Math.round(rimGlow * 110);
        eData.data[idx + 1] = Math.round(rimGlow * 28);
        eData.data[idx + 2] = Math.round(rimGlow * 4);
        eData.data[idx + 3] = 255;

        // Matte volcanic rock roughness (~0.8 - 0.94)
        const rough = Math.max(170, Math.min(245, 212 + Math.round(grain * 24)));
        rData.data[idx] = rough;
        rData.data[idx + 1] = rough;
        rData.data[idx + 2] = rough;
        rData.data[idx + 3] = 255;

        const bump = Math.max(120, Math.min(255, 195 + Math.round(grain * 42)));
        bData.data[idx] = bump;
        bData.data[idx + 1] = bump;
        bData.data[idx + 2] = bump;
        bData.data[idx + 3] = 255;
      }
    }
  }

  cCtx.putImageData(cData, 0, 0);
  eCtx.putImageData(eData, 0, 0);
  rCtx.putImageData(rData, 0, 0);
  bCtx.putImageData(bData, 0, 0);

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.5, 1.5);
    tex.anisotropy = Math.max(1, maxAnisotropy);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const colorMap = setup(colorCanvas, true);
  const emissiveMap = setup(emissiveCanvas, true);
  const roughnessMap = setup(roughCanvas, false);
  const bumpMap = setup(bumpCanvas, false);

  return {
    colorMap,
    emissiveMap,
    roughnessMap,
    bumpMap,
    dispose: () => {
      colorMap.dispose();
      emissiveMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/** Creates a soft radial contact shadow texture for grounding Mouse Lava */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
