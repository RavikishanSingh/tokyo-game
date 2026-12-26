import * as THREE from 'three';
import { hash2D } from './math';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options?: { repeat?: [number, number]; srgb?: boolean },
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (options?.repeat) {
    tex.repeat.set(options.repeat[0], options.repeat[1]);
  }
  if (options?.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates a tileable tangent-space normal map from a heightfield sampler.
 */
function makeNormalFromHeight(
  key: string,
  size: number,
  strength: number,
  heightAt: (x: number, y: number) => number,
  repeat: [number, number] = [1, 1],
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heightAt((x - 1 + size) % size, y);
      const hR = heightAt((x + 1) % size, y);
      const hD = heightAt(x, (y - 1 + size) % size);
      const hU = heightAt(x, (y + 1) % size);

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const i = (y * size + x) * 4;
      data[i] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getAsphaltPBR(): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const normalMap = makeNormalFromHeight(
    'pbr_asphalt_n',
    128,
    1.9,
    (x, y) => hash2D(x * 0.85, y * 0.85) * 0.65 + hash2D(x * 0.25, y * 0.25) * 0.35,
    [4, 4],
  );
  const roughnessMap = makeTexture(
    'pbr_asphalt_r',
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#cfcfcf'; // ~0.81 base roughness
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        const v = 165 + Math.floor(Math.random() * 80);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Subtle smoother tire-polished bands
      ctx.fillStyle = 'rgba(135,135,135,0.45)';
      ctx.fillRect(w * 0.14, 0, 14, h);
      ctx.fillRect(w * 0.34, 0, 14, h);
      ctx.fillRect(w * 0.62, 0, 14, h);
      ctx.fillRect(w * 0.80, 0, 14, h);
    },
    { repeat: [2, 2], srgb: false },
  );
  return { normalMap, roughnessMap };
}

export function getSidewalkTexture(): THREE.CanvasTexture {
  return makeTexture(
    'hires_sidewalk',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#c5c3bc';
      ctx.fillRect(0, 0, w, h);
      const step = 64;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const n = hash2D(x * 0.11, y * 0.13);
          const v = 186 + Math.floor(n * 22);
          ctx.fillStyle = `rgb(${v},${v - 2},${v - 7})`;
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          // Subtle inner stone bevel highlight
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(x + 2, y + 2, step - 4, 2);
          ctx.fillRect(x + 2, y + 2, 2, step - 4);
        }
      }
      ctx.strokeStyle = 'rgba(82, 82, 76, 0.5)';
      ctx.lineWidth = 2.5;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Subtle aggregate grain & natural micro weathering
      for (let i = 0; i < 6000; i++) {
        const s = 140 + Math.floor(Math.random() * 68);
        ctx.fillStyle = `rgba(${s},${s - 1},${s - 5},0.18)`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    { repeat: [8, 8] },
  );
}

export function getSidewalkNormalMap(): THREE.CanvasTexture {
  return makeNormalFromHeight(
    'pbr_sidewalk_n',
    128,
    2.8,
    (x, y) => {
      const gx = x % 32;
      const gy = y % 32;
      const isGrout = gx < 2 || gy < 2 ? 0.0 : 1.0;
      return isGrout * 0.8 + hash2D(x, y) * 0.2;
    },
    [16, 16],
  );
}

export function getScrambleCrossingTexture(): THREE.CanvasTexture {
  return makeTexture(
    'hires_scramble_crossing',
    1024,
    1024,
    (ctx, w, h) => {
      ctx.fillStyle = '#36393e';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24000; i++) {
        const s = 38 + Math.floor(Math.random() * 34);
        ctx.fillStyle = `rgb(${s},${s + 1},${s + 3})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }

      // Faint darkened circular drainage manhole covers near corners
      ctx.fillStyle = '#2a2d32';
      [[190, 260], [820, 740]].forEach(([mx, my]) => {
        ctx.beginPath();
        ctx.arc(mx, my, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#50545a';
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      const drawZebra = (x1: number, y1: number, x2: number, y2: number, width: number, stripes: number, alpha = 0.88) => {
        ctx.save();
        ctx.fillStyle = `rgba(236, 236, 230, ${alpha})`;
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const len = Math.hypot(x2 - x1, y2 - y1);
        ctx.translate(x1, y1);
        ctx.rotate(angle);
        const stride = len / stripes;
        for (let i = 0; i < stripes; i++) {
          ctx.fillRect(i * stride + stride * 0.16, -width / 2, stride * 0.54, width);
          // Realistic micro-tire wear scratches across white thermoplastic paint
          ctx.fillStyle = 'rgba(54, 57, 62, 0.22)';
          ctx.fillRect(i * stride + stride * 0.2, -width / 2 + Math.random() * width * 0.4, 3, width * 0.6);
          ctx.fillStyle = `rgba(236, 236, 230, ${alpha})`;
        }
        ctx.restore();
      };

      drawZebra(128, 68, 896, 68, 100, 15, 0.9);
      drawZebra(128, 956, 896, 956, 100, 15, 0.9);
      drawZebra(68, 128, 68, 896, 100, 15, 0.9);
      drawZebra(956, 128, 956, 896, 100, 15, 0.9);
      drawZebra(148, 148, 876, 876, 90, 15, 0.84);
      drawZebra(148, 876, 876, 148, 90, 15, 0.84);

      // Subtle tire wear sheen channels
      ctx.fillStyle = 'rgba(20, 22, 26, 0.26)';
      ctx.fillRect(290, 0, 48, h);
      ctx.fillRect(686, 0, 48, h);
      ctx.fillRect(0, 290, w, 48);
      ctx.fillRect(0, 686, w, 48);
    },
    { repeat: [1, 1] },
  );
}

export function getRoadSegmentTexture(isHorizontal: boolean): THREE.CanvasTexture {
  const key = isHorizontal ? 'hires_road_h' : 'hires_road_v';
  return makeTexture(
    key,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#383b40';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14000; i++) {
        const s = 40 + Math.floor(Math.random() * 34);
        ctx.fillStyle = `rgb(${s},${s + 1},${s + 3})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }

      ctx.save();
      if (isHorizontal) {
        ctx.translate(w / 2, h / 2);
        ctx.rotate(Math.PI / 2);
        ctx.translate(-w / 2, -h / 2);
      }

      // Worn darker asphalt tire paths
      ctx.fillStyle = 'rgba(22, 24, 28, 0.26)';
      ctx.fillRect(w * 0.14, 0, 32, h);
      ctx.fillRect(w * 0.34, 0, 32, h);
      ctx.fillRect(w * 0.62, 0, 32, h);
      ctx.fillRect(w * 0.80, 0, 32, h);

      // Authentic Japanese orange-yellow center double line
      ctx.fillStyle = '#df9a26';
      ctx.fillRect(w / 2 - 9, 0, 6, h);
      ctx.fillRect(w / 2 + 3, 0, 6, h);

      // Crisp white dashed lane dividers
      ctx.fillStyle = 'rgba(238, 238, 234, 0.9)';
      for (let y = 24; y < h; y += 128) {
        ctx.fillRect(w * 0.27, y, 8, 68);
        ctx.fillRect(w * 0.73 - 8, y, 8, 68);
      }

      // Solid white shoulder lines
      ctx.fillStyle = 'rgba(236, 236, 232, 0.88)';
      ctx.fillRect(20, 0, 8, h);
      ctx.fillRect(w - 28, 0, 8, h);

      // Subtle painted Japanese road arrow markings (left-hand traffic!)
      ctx.fillStyle = 'rgba(235, 235, 230, 0.58)';
      const drawArrow = (cx: number, cy: number, up: boolean) => {
        ctx.save();
        ctx.translate(cx, cy);
        if (!up) ctx.rotate(Math.PI);
        ctx.fillRect(-5, -18, 10, 42);
        ctx.beginPath();
        ctx.moveTo(0, -40);
        ctx.lineTo(-16, -16);
        ctx.lineTo(16, -16);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawArrow(w * 0.27, h * 0.25, true); // left side going north (-Z)
      drawArrow(w * 0.73, h * 0.75, false); // right side going south (+Z)

      ctx.restore();
    },
    { repeat: isHorizontal ? [3, 1] : [1, 3] },
  );
}

export interface BuildingFacadeOptions {
  variant: number;
  baseColor: string;
  accentColor: string;
  isGlassTower?: boolean;
  cols?: number;
  rows?: number;
}

export function getBuildingFacadeTextures(opts: BuildingFacadeOptions): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const key = `pbr_facade_${opts.variant}_${opts.baseColor}_${opts.isGlassTower ? 'g' : 'c'}`;
  const existingMap = textureCache.get(`${key}_map`);
  const existingRough = textureCache.get(`${key}_rough`);
  const existingEm = textureCache.get(`${key}_em`);
  if (existingMap && existingRough && existingEm) {
    return { map: existingMap, roughnessMap: existingRough, emissiveMap: existingEm };
  }

  const cols = opts.cols ?? (opts.isGlassTower ? 8 : 6);
  const rows = opts.rows ?? (opts.isGlassTower ? 14 : 10);

  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 512;
  mapCanvas.height = 1024;
  const mctx = mapCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 1024;
  const rctx = roughCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 512;
  const ectx = emCanvas.getContext('2d')!;

  // Matte concrete / ceramic architectural tile wall (~0.84 roughness)
  mctx.fillStyle = opts.baseColor;
  mctx.fillRect(0, 0, 512, 1024);
  rctx.fillStyle = opts.isGlassTower ? '#7d7d7d' : '#dcdcdc';
  rctx.fillRect(0, 0, 512, 1024);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  // Subtle architectural panel seams & rain streaks below ledges
  for (let i = 0; i < 6500; i++) {
    const a = Math.random() * 0.045;
    mctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    mctx.fillRect(Math.random() * 512, Math.random() * 1024, 4, 3);
  }

  const cellW = 512 / cols;
  const cellH = (1024 - 128) / rows;

  for (let r = 0; r < rows; r++) {
    const y = r * cellH;
    // Ambient occlusion ledge shadow + bright top lip
    mctx.fillStyle = 'rgba(0,0,0,0.22)';
    mctx.fillRect(0, y + cellH - 8, 512, 8);
    mctx.fillStyle = 'rgba(255,255,255,0.16)';
    mctx.fillRect(0, y, 512, 3);

    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const rnd = hash2D(c + opts.variant * 13.7, r + opts.variant * 7.3);

      const padX = opts.isGlassTower ? 4 : 9;
      const padY = opts.isGlassTower ? 6 : 11;
      const winW = cellW - padX * 2;
      const winH = cellH - padY * 2;

      // Subtle window interior depth & blinds + sky reflection
      const grad = mctx.createLinearGradient(x, y + padY, x + winW, y + padY + winH);
      if (opts.isGlassTower) {
        grad.addColorStop(0, rnd > 0.48 ? '#6e94b0' : '#4a6980');
        grad.addColorStop(0.5, '#89b0cb');
        grad.addColorStop(1, '#2b4052');
      } else {
        grad.addColorStop(0, rnd > 0.6 ? '#6b8597' : '#32424f');
        grad.addColorStop(0.55, '#465866');
        grad.addColorStop(1, '#232c33');
      }

      mctx.fillStyle = grad;
      mctx.fillRect(x + padX, y + padY, winW, winH);

      // TRUE glossy window glass roughness (~0.08 = dark #141414 in roughnessMap!) so real sky reflects off every window!
      rctx.fillStyle = '#181818';
      rctx.fillRect(x + padX, y + padY, winW, winH);

      // Realistic partial office Venetian blinds / curtains
      if (rnd > 0.68) {
        mctx.fillStyle = 'rgba(232, 229, 220, 0.36)';
        mctx.fillRect(x + padX, y + padY, winW, winH * (0.28 + (rnd - 0.68) * 1.1));
      }
      // Subtle center vertical mullion bar
      mctx.fillStyle = 'rgba(28, 34, 40, 0.6)';
      mctx.fillRect(x + cellW / 2 - 1.5, y + padY, 3, winH);
      // Window frame bevel
      mctx.strokeStyle = 'rgba(22, 28, 34, 0.68)';
      mctx.lineWidth = 2.5;
      mctx.strokeRect(x + padX, y + padY, winW, winH);

      // Night interior light mask
      if (rnd > 0.5) {
        ectx.fillStyle = rnd > 0.78 ? '#ffd9a3' : '#e6eef7';
        ectx.fillRect((x + padX) / 2 + 1, (y + padY) / 2 + 1, winW / 2 - 2, winH / 2 - 2);
      }
    }
  }

  // Ground-floor retail glass storefront band
  mctx.fillStyle = '#383c42';
  mctx.fillRect(0, 896, 512, 128);
  mctx.fillStyle = '#dcdad2';
  mctx.fillRect(0, 896, 512, 10);
  rctx.fillStyle = '#bcbcbc';
  rctx.fillRect(0, 896, 512, 128);

  for (let s = 0; s < 3; s++) {
    const sx = 20 + s * 164;
    const storeGrad = mctx.createLinearGradient(sx, 922, sx, 1012);
    storeGrad.addColorStop(0, '#7c96a8');
    storeGrad.addColorStop(0.55, '#3b4854');
    storeGrad.addColorStop(1, '#232a30');
    mctx.fillStyle = storeGrad;
    mctx.fillRect(sx, 922, 140, 90);
    rctx.fillStyle = '#181818';
    rctx.fillRect(sx, 922, 140, 90);
    ectx.fillStyle = '#ffe9c4';
    ectx.fillRect(sx / 2 + 1, 463, 66, 42);
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  textureCache.set(`${key}_map`, map);
  textureCache.set(`${key}_rough`, roughnessMap);
  textureCache.set(`${key}_em`, emissiveMap);
  return { map, roughnessMap, emissiveMap };
}

export function getRealSignTexture(
  text: string,
  subtext: string,
  bgColor: string,
  textColor: string,
  vertical = false,
): THREE.CanvasTexture {
  const key = `hires_sign_${text}_${subtext}_${bgColor}_${textColor}_${vertical ? 'v' : 'h'}`;
  const w = vertical ? 128 : 512;
  const h = vertical ? 512 : 160;

  return makeTexture(
    key,
    w,
    h,
    (ctx) => {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);

      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (vertical) {
        const chars = Array.from(text);
        const step = (h - 60) / Math.max(1, chars.length);
        ctx.font = '900 56px "Noto Sans JP", sans-serif';
        chars.forEach((ch, idx) => {
          ctx.fillText(ch, w / 2, 34 + step * (idx + 0.5));
        });
      } else {
        ctx.font = '900 60px "Noto Sans JP", "Space Grotesk", sans-serif';
        ctx.fillText(text, w / 2, subtext ? h * 0.42 : h * 0.52);
        if (subtext) {
          ctx.font = '700 24px "Space Grotesk", sans-serif';
          ctx.globalAlpha = 0.9;
          ctx.fillText(subtext, w / 2, h * 0.77);
          ctx.globalAlpha = 1;
        }
      }
    },
    { repeat: [1, 1] },
  );
}

export function getKonbiniAwningTexture(): THREE.CanvasTexture {
  return makeTexture('real_konbini_awning', 512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#009944';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#f37021';
    ctx.fillRect(0, 24, w, 12);
    ctx.fillStyle = '#0068b7';
    ctx.fillRect(0, h - 16, w, 16);
    ctx.fillStyle = '#111827';
    ctx.font = '900 32px "Space Grotesk", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FAMILY MART 24H · コンビニ', w / 2, 58);
  });
}

export function getSoftShadowTexture(): THREE.CanvasTexture {
  return makeTexture(
    'soft_ao_shadow',
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.08, w / 2, h / 2, w * 0.48);
      grad.addColorStop(0, 'rgba(10, 14, 20, 0.56)');
      grad.addColorStop(0.55, 'rgba(10, 14, 20, 0.28)');
      grad.addColorStop(1, 'rgba(10, 14, 20, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { repeat: [1, 1], srgb: true },
  );
}

export function getSandBoardwalkTexture(): THREE.CanvasTexture {
  return makeTexture(
    'hires_boardwalk',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#9c8669';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        const shade = 136 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${shade + 14}, ${shade - 4}, ${shade - 26})`;
        ctx.fillRect(0, y, w, 29);
        // Wood grain streaks
        ctx.fillStyle = 'rgba(70, 50, 30, 0.14)';
        for (let g = 0; g < 18; g++) {
          ctx.fillRect(Math.random() * w, y + Math.random() * 26, 40 + Math.random() * 120, 1.5);
        }
        ctx.fillStyle = '#5a4936';
        ctx.fillRect(0, y + 29, w, 3);
      }
    },
    { repeat: [16, 3] },
  );
}
