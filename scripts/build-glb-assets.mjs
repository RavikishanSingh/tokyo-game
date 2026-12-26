/**
 * High-Detail Real-World GLB Asset Studio Pipeline for TOKYO — Open World 3D
 * Redesigns every vehicle, landmark, botanical tree, street prop, and real OSM Shibuya
 * environment piece using sculpted Bezier ExtrudeGeometry, LatheGeometry, CatmullRomCurve3
 * TubeGeometry, alpha-cutout leaf/blossom spray PNGs, and embedded PBR maps (albedo,
 * metallicRoughness, normalMap) — 100% spec-compliant glTF 2.0 binary (.glb).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf;
      if (this.onloadend) this.onloadend();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buf).toString('base64')}`;
      if (this.onloadend) this.onloadend();
    });
  }
};

const OUT_DIR = path.resolve('public/assets/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

const hash2D = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

// ============================================================================
// PURE NODE.JS RGBA PNG ENCODER (zero dependencies)
// ============================================================================
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function makeNormalPNG(size, strength, heightFn) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heightFn((x - 1 + size) % size, y);
      const hR = heightFn((x + 1) % size, y);
      const hD = heightFn(x, (y - 1 + size) % size);
      const hU = heightFn(x, (y + 1) % size);
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      rgba[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      rgba[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      rgba[i + 3] = 255;
    }
  }
  return encodePNG(size, size, rgba);
}

// Tiny pixel rasterizer helpers for sharp procedural graphics inside PNGs
function fillRect(buf, W, H, x0, y0, rw, rh, r, g, b, a = 255) {
  const sx = Math.max(0, Math.floor(x0));
  const sy = Math.max(0, Math.floor(y0));
  const ex = Math.min(W, Math.ceil(x0 + rw));
  const ey = Math.min(H, Math.ceil(y0 + rh));
  for (let y = sy; y < ey; y++) {
    for (let x = sx; x < ex; x++) {
      const i = (y * W + x) * 4;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = a;
    }
  }
}
function fillEllipse(buf, W, H, cx, cy, rx, ry, rot, r, g, b, a = 255) {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const rad = Math.max(rx, ry) + 2;
  const sx = Math.max(0, Math.floor(cx - rad));
  const sy = Math.max(0, Math.floor(cy - rad));
  const ex = Math.min(W, Math.ceil(cx + rad));
  const ey = Math.min(H, Math.ceil(cy + rad));
  for (let y = sy; y < ey; y++) {
    for (let x = sx; x < ex; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = (dx * cos + dy * sin) / rx;
      const ly = (-dx * sin + dy * cos) / ry;
      if (lx * lx + ly * ly <= 1.0) {
        const i = (y * W + x) * 4;
        buf[i] = r;
        buf[i + 1] = g;
        buf[i + 2] = b;
        buf[i + 3] = a;
      }
    }
  }
}

// ============================================================================
// REALISTIC PBR PNG TEXTURES
// ============================================================================
function generateBarkPNGs() {
  const s = 128;
  const col = Buffer.alloc(s * s * 4);
  const norm = makeNormalPNG(s, 3.2, (x, y) => {
    const ridge = Math.sin(x * 0.42 + hash2D(0, Math.floor(y / 6)) * 2.1) * 0.5;
    return ridge + hash2D(x * 0.4, y * 0.15) * 0.5;
  });
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const furrow = Math.sin(x * 0.42 + Math.sin(y * 0.14) * 1.6);
      const n = (hash2D(x * 0.6, y * 0.25) - 0.5) * 20;
      const shade = furrow * 14 + n;
      col[i] = Math.max(30, Math.min(130, Math.round(82 + shade)));
      col[i + 1] = Math.max(24, Math.min(110, Math.round(66 + shade * 0.85)));
      col[i + 2] = Math.max(20, Math.min(95, Math.round(54 + shade * 0.75)));
      col[i + 3] = 255;
    }
  }
  return { baseColorPNG: encodePNG(s, s, col), normalPNG: norm, normalScale: 0.9 };
}

/**
 * Generates an alpha-cutout botanical leaf/blossom twig cluster PNG — used on
 * crossed foliage cards so trees look genuinely natural, airy, and sunlit!
 */
function generateFoliageSprayPNG(isSakura) {
  const s = 256;
  const buf = Buffer.alloc(s * s * 4); // transparent by default (alpha = 0)
  // Small radiating woody stems
  for (let k = 0; k < 5; k++) {
    const ang = -Math.PI / 2 + (k - 2) * 0.42;
    for (let t = 0; t < 100; t++) {
      const sx = s / 2 + Math.cos(ang) * t;
      const sy = s * 0.72 + Math.sin(ang) * t;
      fillRect(buf, s, s, sx - 1.5, sy - 1.5, 3, 3, 92, 68, 52, 255);
    }
  }
  // Natural overlapping individual leaves or cherry blossom petals!
  const count = isSakura ? 95 : 88;
  for (let i = 0; i < count; i++) {
    const a = hash2D(i * 1.7, 3.1) * Math.PI * 2;
    const rad = Math.sqrt(hash2D(i * 2.9, 7.3)) * (s * 0.37);
    const cx = s / 2 + Math.cos(a) * rad;
    const cy = s * 0.48 + Math.sin(a) * rad * 0.9;
    const rot = a + (hash2D(i, 9.1) - 0.5) * 1.2;
    const tint = hash2D(i * 4.3, 1.9);

    if (isSakura) {
      const r = Math.round(238 + tint * 17);
      const g = Math.round(166 + tint * 56);
      const b = Math.round(188 + tint * 48);
      // 5-petal blossom shape approximation
      for (let p = 0; p < 5; p++) {
        const pa = rot + (p * Math.PI * 2) / 5;
        fillEllipse(buf, s, s, cx + Math.cos(pa) * 9, cy + Math.sin(pa) * 9, 9, 6.5, pa, r, g, b, 255);
      }
      fillEllipse(buf, s, s, cx, cy, 3.5, 3.5, 0, 224, 145, 165, 255);
    } else {
      const r = Math.round(46 + tint * 52);
      const g = Math.round(88 + tint * 64);
      const b = Math.round(36 + tint * 32);
      fillEllipse(buf, s, s, cx, cy, 18 + tint * 8, 9 + tint * 4, rot, r, g, b, 255);
    }
  }
  return encodePNG(s, s, buf);
}

function generateFacadePNGs({ baseRGB, isGlass, cols, rows, variant }) {
  const w = 512;
  const h = 1024;
  const colorBuf = Buffer.alloc(w * h * 4);
  const mrBuf = Buffer.alloc(w * h * 4);
  const heightArr = new Float32Array(256 * 512);

  const cellW = w / cols;
  const cellH = (h - 112) / rows;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const noise = (hash2D(x * 0.65, y * 0.65) - 0.5) * 14;
      const hs = Math.floor(y / 2) * 256 + Math.floor(x / 2);

      // Ground-floor retail glass storefront + subtle awnings
      if (y >= h - 112) {
        const lx = x % 170;
        const isWin = lx > 14 && lx < 156 && y > h - 88 && y < h - 8;
        if (y >= h - 112 && y < h - 98) {
          // Storefront awning / cornice
          const bay = Math.floor(x / 170);
          const awCol = bay % 2 === 0 ? [38, 74, 110] : [132, 42, 42];
          colorBuf[i] = awCol[0];
          colorBuf[i + 1] = awCol[1];
          colorBuf[i + 2] = awCol[2];
          colorBuf[i + 3] = 255;
          mrBuf[i] = 0; mrBuf[i + 1] = 205; mrBuf[i + 2] = 18; mrBuf[i + 3] = 255;
          heightArr[hs] = 0.95;
        } else if (isWin) {
          const grad = (y - (h - 88)) / 80;
          colorBuf[i] = Math.round(108 * (1 - grad) + 38 * grad);
          colorBuf[i + 1] = Math.round(138 * (1 - grad) + 52 * grad);
          colorBuf[i + 2] = Math.round(158 * (1 - grad) + 64 * grad);
          colorBuf[i + 3] = 255;
          mrBuf[i] = 0; mrBuf[i + 1] = 22; mrBuf[i + 2] = 185; mrBuf[i + 3] = 255;
          heightArr[hs] = 0.25;
        } else {
          colorBuf[i] = 64; colorBuf[i + 1] = 68; colorBuf[i + 2] = 74; colorBuf[i + 3] = 255;
          mrBuf[i] = 0; mrBuf[i + 1] = 212; mrBuf[i + 2] = 35; mrBuf[i + 3] = 255;
          heightArr[hs] = 0.8;
        }
        continue;
      }

      const r = Math.floor(y / cellH);
      const c = Math.floor(x / cellW);
      const lx = x - c * cellW;
      const ly = y - r * cellH;
      const padX = isGlass ? 4.5 : 10;
      const padY = isGlass ? 6 : 12;
      const inWindow = lx > padX && lx < cellW - padX && ly > padY && ly < cellH - padY;
      const isMullion = inWindow && Math.abs(lx - cellW / 2) < 1.8;

      if (inWindow && !isMullion) {
        const rnd = hash2D(c + variant * 11.3, r + variant * 5.7);
        const grad = ly / cellH;
        const blind = rnd > 0.66 && grad < 0.34 ? 0.38 : 0;
        const baseR = isGlass ? (rnd > 0.48 ? 112 : 76) : rnd > 0.58 ? 98 : 54;
        const baseG = isGlass ? (rnd > 0.48 ? 156 : 114) : rnd > 0.58 ? 132 : 76;
        const baseB = isGlass ? (rnd > 0.48 ? 186 : 142) : rnd > 0.58 ? 154 : 96;
        colorBuf[i] = Math.min(255, Math.round(baseR * (1 - grad * 0.4) * (1 - blind) + 232 * blind));
        colorBuf[i + 1] = Math.min(255, Math.round(baseG * (1 - grad * 0.4) * (1 - blind) + 230 * blind));
        colorBuf[i + 2] = Math.min(255, Math.round(baseB * (1 - grad * 0.34) * (1 - blind) + 222 * blind));
        colorBuf[i + 3] = 255;

        mrBuf[i] = 0;
        mrBuf[i + 1] = isGlass ? 16 : 28; // ultra-glossy sky-reflecting windows!
        mrBuf[i + 2] = isGlass ? 195 : 155;
        mrBuf[i + 3] = 255;
        heightArr[hs] = 0.15;
      } else {
        const ledgeShade = ly > cellH - 7 ? -28 : ly < 4 ? 14 : 0;
        const stain = hash2D(Math.floor(x / 6), r * 3.1) * -6;
        colorBuf[i] = Math.max(0, Math.min(255, Math.round(baseRGB[0] + noise + ledgeShade + stain)));
        colorBuf[i + 1] = Math.max(0, Math.min(255, Math.round(baseRGB[1] + noise + ledgeShade + stain)));
        colorBuf[i + 2] = Math.max(0, Math.min(255, Math.round(baseRGB[2] + noise + ledgeShade + stain)));
        colorBuf[i + 3] = 255;

        mrBuf[i] = 0;
        mrBuf[i + 1] = isGlass ? 132 : 226;
        mrBuf[i + 2] = isGlass ? 105 : 22;
        mrBuf[i + 3] = 255;
        heightArr[hs] = ly > cellH - 7 ? 1.0 : 0.78;
      }
    }
  }

  // Generate crisp window-recess normal map!
  const nRgba = Buffer.alloc(256 * 512 * 4);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 256; x++) {
      const hL = heightArr[y * 256 + ((x - 1 + 256) % 256)];
      const hR = heightArr[y * 256 + ((x + 1) % 256)];
      const hD = heightArr[((y - 1 + 512) % 512) * 256 + x];
      const hU = heightArr[((y + 1) % 512) * 256 + x];
      const dx = (hL - hR) * 2.2;
      const dy = (hD - hU) * 2.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * 256 + x) * 4;
      nRgba[i] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      nRgba[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nRgba[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nRgba[i + 3] = 255;
    }
  }

  return {
    baseColorPNG: encodePNG(w, h, colorBuf),
    metallicRoughnessPNG: encodePNG(w, h, mrBuf),
    normalPNG: encodePNG(256, 512, nRgba),
    normalScale: 0.75,
  };
}

function generateAsphaltPNGs() {
  const s = 256;
  const col = Buffer.alloc(s * s * 4);
  const mr = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const g = hash2D(x * 0.9, y * 0.9) * 28 + hash2D(x * 0.18, y * 0.18) * 14;
      const tireWear = Math.abs(x - s * 0.25) < 18 || Math.abs(x - s * 0.75) < 18 ? -9 : 0;
      const v = Math.max(24, Math.min(110, Math.round(44 + g + tireWear)));
      col[i] = v; col[i + 1] = v + 1; col[i + 2] = v + 3; col[i + 3] = 255;
      mr[i] = 0; mr[i + 1] = Math.round(212 + (tireWear < 0 ? -44 : 0) + (g - 20)); mr[i + 2] = 16; mr[i + 3] = 255;
    }
  }
  const normalPNG = makeNormalPNG(128, 1.9, (x, y) => hash2D(x * 0.85, y * 0.85) * 0.7 + hash2D(x * 0.25, y * 0.25) * 0.3);
  return { baseColorPNG: encodePNG(s, s, col), metallicRoughnessPNG: encodePNG(s, s, mr), normalPNG, normalScale: 0.55 };
}

function generateScramblePNG() {
  const s = 512;
  const col = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const g = hash2D(x * 0.8, y * 0.8) * 26;
      let r = 48 + g, gr = 50 + g, b = 54 + g;
      const u = x / s, v = y / s;
      const onEdgeN = v > 0.03 && v < 0.14 && u > 0.12 && u < 0.88 && Math.floor(u * 28) % 2 === 0;
      const onEdgeS = v > 0.86 && v < 0.97 && u > 0.12 && u < 0.88 && Math.floor(u * 28) % 2 === 0;
      const onEdgeW = u > 0.03 && u < 0.14 && v > 0.12 && v < 0.88 && Math.floor(v * 28) % 2 === 0;
      const onEdgeE = u > 0.86 && u < 0.97 && v > 0.12 && v < 0.88 && Math.floor(v * 28) % 2 === 0;
      const d1 = Math.abs(u - v), d2 = Math.abs(u + v - 1);
      const inMid = u > 0.15 && u < 0.85 && v > 0.15 && v < 0.85;
      const diag1 = inMid && d1 < 0.068 && Math.floor((u + v) * 22) % 2 === 0;
      const diag2 = inMid && d2 < 0.068 && Math.floor((u - v + 1) * 22) % 2 === 0;
      if (onEdgeN || onEdgeS || onEdgeW || onEdgeE || diag1 || diag2) {
        const wear = hash2D(x * 0.3, y * 0.3) * 20;
        r = 236 - wear; gr = 236 - wear; b = 230 - wear;
      }
      col[i] = Math.round(r); col[i + 1] = Math.round(gr); col[i + 2] = Math.round(b); col[i + 3] = 255;
    }
  }
  return encodePNG(s, s, col);
}

function generateConcretePNG() {
  const s = 256;
  const col = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const grout = x % 32 < 2 || y % 32 < 2 ? -35 : 0;
      const tv = (hash2D(Math.floor(x / 32), Math.floor(y / 32)) - 0.5) * 16;
      const gr = (hash2D(x, y) - 0.5) * 12;
      const v = Math.max(80, Math.min(240, Math.round(192 + tv + gr + grout)));
      col[i] = v; col[i + 1] = v - 2; col[i + 2] = v - 6; col[i + 3] = 255;
    }
  }
  return { baseColorPNG: encodePNG(s, s, col), normalPNG: makeNormalPNG(128, 2.5, (x, y) => (x % 32 < 2 || y % 32 < 2 ? 0 : 1)) };
}

function generateWoodPNG() {
  const s = 256;
  const col = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const plank = Math.floor(y / 32);
      const seam = y % 32 < 2 ? -44 : 0;
      const grain = Math.sin(x * 0.08 + plank * 3.1) * 9 + (hash2D(x * 0.2, y * 1.4) - 0.5) * 14;
      const pv = (hash2D(plank, 1.3) - 0.5) * 20;
      col[i] = Math.max(30, Math.min(230, Math.round(156 + grain + pv + seam)));
      col[i + 1] = Math.max(25, Math.min(210, Math.round(128 + grain + pv + seam)));
      col[i + 2] = Math.max(20, Math.min(180, Math.round(92 + grain + pv + seam)));
      col[i + 3] = 255;
    }
  }
  return encodePNG(s, s, col);
}

function generateVendingFrontPNG() {
  const w = 256, h = 512;
  const buf = Buffer.alloc(w * h * 4);
  fillRect(buf, w, h, 0, 0, w, h, 240, 244, 248, 255);
  // Top cold/hot banner strips
  fillRect(buf, w, h, 10, 12, w - 20, 26, 200, 32, 36, 255);
  // 3 illuminated rows of drink cans/bottles + blue cold & red hot price strips!
  const bottleColors = [
    [16, 125, 210], [22, 163, 74], [220, 38, 38], [234, 179, 8], [15, 23, 42],
    [14, 165, 233], [168, 85, 247], [249, 115, 22], [239, 246, 255], [20, 184, 166],
  ];
  for (let row = 0; row < 3; row++) {
    const sy = 56 + row * 94;
    fillRect(buf, w, h, 14, sy, w - 28, 72, 226, 234, 242, 255);
    for (let col = 0; col < 6; col++) {
      const bx = 24 + col * 36;
      const cc = bottleColors[(row * 6 + col) % bottleColors.length];
      fillRect(buf, w, h, bx, sy + 14, 22, 50, cc[0], cc[1], cc[2], 255);
      fillRect(buf, w, h, bx + 4, sy + 6, 14, 8, 245, 248, 250, 255); // bottle cap / top
      fillRect(buf, w, h, bx, sy + 30, 22, 12, 255, 255, 255, 255); // crisp label band
    }
    // Cold (blue) / Hot (red) selector bar
    const barCol = row === 2 ? [210, 38, 42] : [20, 115, 205];
    fillRect(buf, w, h, 14, sy + 74, w - 28, 12, barCol[0], barCol[1], barCol[2], 255);
  }
  // Control panel & coin slot area
  fillRect(buf, w, h, 18, 348, w - 36, 48, 212, 218, 225, 255);
  fillRect(buf, w, h, 186, 358, 36, 26, 20, 24, 30, 255); // IC card tap pad
  fillRect(buf, w, h, 36, 360, 48, 18, 15, 110, 180, 255); // price LED screen
  // Bottom pickup flap
  fillRect(buf, w, h, 18, 418, w - 36, 72, 28, 32, 38, 255);
  return encodePNG(w, h, buf);
}

// ============================================================================
// GLB EXPORTER + EMBEDDED PNG PBR TEXTURE INJECTOR (supports alphaMode: MASK)
// ============================================================================
const exporter = new GLTFExporter();
function exportRawGLB(scene) {
  return new Promise((resolve, reject) => {
    exporter.parse(scene, (res) => resolve(Buffer.from(res)), (err) => reject(err), { binary: true });
  });
}
function pad4(buf, fill = 0x00) {
  const r = buf.length % 4;
  return r === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - r, fill)]);
}
function injectTexturesIntoGLB(glbBuf, materialTextures) {
  if (!materialTextures || Object.keys(materialTextures).length === 0) return glbBuf;
  const jsonLen = glbBuf.readUInt32LE(12);
  const gltf = JSON.parse(glbBuf.slice(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen;
  const binLen = glbBuf.readUInt32LE(binStart);
  const binParts = [pad4(glbBuf.slice(binStart + 8, binStart + 8 + binLen), 0x00)];
  let offset = binParts[0].length;
  gltf.bufferViews = gltf.bufferViews || [];
  gltf.images = gltf.images || [];
  gltf.samplers = gltf.samplers || [];
  gltf.textures = gltf.textures || [];
  const repeatSampler = gltf.samplers.push({ wrapS: 10497, wrapT: 10497, magFilter: 9729, minFilter: 9987 }) - 1;
  const clampSampler = gltf.samplers.push({ wrapS: 33071, wrapT: 33071, magFilter: 9729, minFilter: 9987 }) - 1;

  const addPng = (pngBuf, name, clamp = false) => {
    const padded = pad4(pngBuf, 0x00);
    const bv = gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: pngBuf.length }) - 1;
    binParts.push(padded);
    offset += padded.length;
    const img = gltf.images.push({ bufferView: bv, mimeType: 'image/png', name }) - 1;
    return gltf.textures.push({ sampler: clamp ? clampSampler : repeatSampler, source: img, name }) - 1;
  };

  for (const mat of gltf.materials || []) {
    const slot = materialTextures[mat.name];
    if (!slot) continue;
    mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
    if (slot.baseColorPNG) {
      mat.pbrMetallicRoughness.baseColorTexture = { index: addPng(slot.baseColorPNG, `${mat.name}_albedo`, !!slot.clamp) };
      mat.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1];
    }
    if (slot.metallicRoughnessPNG) {
      mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: addPng(slot.metallicRoughnessPNG, `${mat.name}_mr`, !!slot.clamp) };
      mat.pbrMetallicRoughness.metallicFactor = 1.0;
      mat.pbrMetallicRoughness.roughnessFactor = 1.0;
    }
    if (slot.normalPNG) {
      mat.normalTexture = { index: addPng(slot.normalPNG, `${mat.name}_normal`, !!slot.clamp), scale: slot.normalScale ?? 0.65 };
    }
    if (slot.alphaMask) {
      mat.alphaMode = 'MASK';
      mat.alphaCutoff = 0.42;
      mat.doubleSided = true;
    }
  }

  const finalBin = Buffer.concat(binParts);
  gltf.buffers[0].byteLength = finalBin.length;
  const jsonBuf = pad4(Buffer.from(JSON.stringify(gltf), 'utf8'), 0x20);
  const total = 12 + 8 + jsonBuf.length + 8 + finalBin.length;
  const hdr = Buffer.alloc(12); hdr.writeUInt32LE(0x46546c67, 0); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(total, 8);
  const jHdr = Buffer.alloc(8); jHdr.writeUInt32LE(jsonBuf.length, 0); jHdr.writeUInt32LE(0x4e4f534a, 4);
  const bHdr = Buffer.alloc(8); bHdr.writeUInt32LE(finalBin.length, 0); bHdr.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([hdr, jHdr, jsonBuf, bHdr, finalBin]);
}

function countTris(scene) {
  let tris = 0;
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry) {
      tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    }
  });
  return Math.round(tris);
}

const manifest = [];
async function saveGLB(filename, scene, category, description, materialTextures = null, license = 'Original Sculpted Procedural (MIT)') {
  const raw = await exportRawGLB(scene);
  const buf = materialTextures ? injectTexturesIntoGLB(raw, materialTextures) : raw;
  fs.writeFileSync(path.join(OUT_DIR, filename), buf);
  const tris = countTris(scene);
  manifest.push({ file: `/assets/models/${filename}`, name: filename, category, description, bytes: buf.length, triangles: tris, license });
  console.log(`  ✓ ${filename.padEnd(36)} ${(buf.length / 1024).toFixed(1).padStart(7)} KB  |  ${String(tris).padStart(6)} tris`);
}

function addMesh(parent, geom, mat, pos = [0, 0, 0], rot = [0, 0, 0], name = '') {
  const m = new THREE.Mesh(geom, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function makeTube(pts, radius, radialSegs = 8, tubularSegs = 16) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
}

// Detailed Lathe-profile tire + multi-spoke alloy rim wheel factory!
function makeRealWheel(name, wr, ww, tireMat, rimMat, brakeMat) {
  const wg = new THREE.Group();
  wg.name = name;
  // Lathe rounded-shoulder rubber tire profile
  const pts = [
    new THREE.Vector2(wr * 0.62, -ww * 0.48),
    new THREE.Vector2(wr * 0.88, -ww * 0.5),
    new THREE.Vector2(wr, -ww * 0.4),
    new THREE.Vector2(wr, ww * 0.4),
    new THREE.Vector2(wr * 0.88, ww * 0.5),
    new THREE.Vector2(wr * 0.62, ww * 0.48),
    new THREE.Vector2(wr * 0.62, -ww * 0.48),
  ];
  const tire = new THREE.LatheGeometry(pts, 28);
  tire.rotateZ(Math.PI / 2);
  addMesh(wg, tire, tireMat);
  // Alloy barrel rim
  const rim = new THREE.CylinderGeometry(wr * 0.64, wr * 0.64, ww * 0.84, 24);
  rim.rotateZ(Math.PI / 2);
  addMesh(wg, rim, brakeMat);
  // Outer chrome rim lip
  const lipPts = [
    new THREE.Vector2(wr * 0.58, -ww * 0.44),
    new THREE.Vector2(wr * 0.65, -ww * 0.44),
    new THREE.Vector2(wr * 0.65, ww * 0.44),
    new THREE.Vector2(wr * 0.58, ww * 0.44),
  ];
  const lip = new THREE.LatheGeometry(lipPts, 24);
  lip.rotateZ(Math.PI / 2);
  addMesh(wg, lip, rimMat);
  // 5 sculpted alloy spokes on both visible sides
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5;
    addMesh(wg, new THREE.BoxGeometry(ww * 0.88, wr * 0.54, wr * 0.13), rimMat, [0, Math.cos(ang) * wr * 0.28, Math.sin(ang) * wr * 0.28], [ang, 0, 0]);
  }
  const hub = new THREE.CylinderGeometry(wr * 0.18, wr * 0.18, ww * 0.96, 12);
  hub.rotateZ(Math.PI / 2);
  addMesh(wg, hub, rimMat);
  return wg;
}

/**
 * Builds an extruded BEVELED automotive side-profile body — real sloped hood, raked windshield,
 * arched roof, rounded bumpers, and true curved wheel-arch cutouts!
 */
function buildSculptedCarBody(profilePts, width, bevelSize = 0.08, bevelThick = 0.12) {
  const sh = new THREE.Shape();
  // profilePts are [z_front_to_back, y_bottom_to_top]
  sh.moveTo(profilePts[0][0], profilePts[0][1]);
  for (let i = 1; i < profilePts.length; i++) {
    const p = profilePts[i];
    if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else sh.lineTo(p[0], p[1]);
  }
  sh.closePath();

  const innerW = Math.max(0.4, width - bevelThick * 2);
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: bevelThick,
    bevelSize,
    bevelSegments: 4,
    curveSegments: 14,
  });
  // Center extrusion along Z, then rotate so profile's X maps to car +Z forward & depth maps to X width!
  g.translate(0, 0, -innerW / 2);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

function buildRibbon(pts, width, y, thickness = 0) {
  if (pts.length < 2) return null;
  const positions = [], uvs = [], indices = [];
  let vCoord = 0;
  for (let i = 0; i < pts.length; i++) {
    const pCurr = pts[i];
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(pts.length - 1, i + 1)];
    let dx = pNext[0] - pPrev[0], dz = pNext[1] - pPrev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const nx = -dz * (width / 2), nz = dx * (width / 2);
    if (i > 0) vCoord += Math.hypot(pCurr[0] - pPrev[0], pCurr[1] - pPrev[1]) / 12;
    positions.push(pCurr[0] - nx, y, pCurr[1] - nz, pCurr[0] + nx, y, pCurr[1] + nz);
    uvs.push(0, vCoord, 1, vCoord);
    if (i > 0) {
      const b = i * 2;
      indices.push(b - 2, b - 1, b, b - 1, b + 1, b);
    }
  }
  if (thickness > 0) {
    const baseOffset = positions.length / 3;
    for (let i = 0; i < pts.length; i++) {
      positions.push(positions[i * 6], y - thickness, positions[i * 6 + 2]);
      positions.push(positions[i * 6 + 3], y - thickness, positions[i * 6 + 5]);
      uvs.push(0, 0, 1, 0);
      if (i > 0) {
        const t = i * 2, bo = baseOffset + i * 2;
        indices.push(t - 2, bo - 2, t, bo - 2, bo, t);
        indices.push(t - 1, t + 1, bo - 1, bo - 1, t + 1, bo + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function normalizeBuildingUVs(geom) {
  const pos = geom.attributes.position, norm = geom.attributes.normal, uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(norm.getY(i)) > 0.7) uv.setXY(i, 0.5, 0.99);
    else {
      const horiz = Math.abs(norm.getX(i)) > Math.abs(norm.getZ(i)) ? pos.getZ(i) : pos.getX(i);
      uv.setXY(i, horiz / 22, (pos.getY(i) / 38) * 0.88 + 0.02);
    }
  }
  uv.needsUpdate = true;
}

// ============================================================================
// MAIN EXPORT PIPELINE
// ============================================================================
async function main() {
  console.log('Redesigning all Tokyo .glb assets with real-world sculpted geometry...\n');

  const osm = JSON.parse(fs.readFileSync('src/game/world/realTokyoOsm.json', 'utf8'));
  const asphaltTex = generateAsphaltPNGs();
  const concreteTex = generateConcretePNG();
  const scramblePNG = generateScramblePNG();
  const woodPNG = generateWoodPNG();
  const barkTex = generateBarkPNGs();
  const greenSprayPNG = generateFoliageSprayPNG(false);
  const sakuraSprayPNG = generateFoliageSprayPNG(true);
  const vendingFrontPNG = generateVendingFrontPNG();

  // 1. REAL SHIBUYA BUILDINGS + ROOFTOP PENTHOUSES & AC UNITS
  const buckets = [[], [], [], []];
  for (const b of osm.buildings) {
    if (b.p.length < 3 || Math.abs(b.cx) > 540 || Math.abs(b.cz) > 515) continue;
    try {
      const shape = new THREE.Shape();
      shape.moveTo(b.p[0][0], -b.p[0][1]);
      for (let i = 1; i < b.p.length; i++) shape.lineTo(b.p[i][0], -b.p[i][1]);
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      const nonIdx = g.index ? g.toNonIndexed() : g;
      normalizeBuildingUVs(nonIdx);
      g.dispose();

      let bi = 1;
      if (b.h >= 55) bi = 0;
      else if (b.h >= 34 && hash2D(b.cx, b.cz) > 0.5) bi = 3;
      else if (hash2D(b.cx * 0.7, b.cz * 0.9) > 0.55) bi = 2;
      buckets[bi].push(nonIdx);

      // Add real architectural rooftop mechanical penthouse + parapet box on larger towers!
      if (b.h >= 22 && b.w >= 10 && b.d >= 10) {
        const ph = new THREE.BoxGeometry(b.w * 0.36, 3.6, b.d * 0.34);
        ph.translate(b.cx, b.h + 1.8, b.cz);
        const phN = ph.index ? ph.toNonIndexed() : ph;
        normalizeBuildingUVs(phN);
        buckets[bi].push(phN);
      }
    } catch {}
  }

  const buildingDefs = [
    { file: 'env_shibuya_glass_towers.glb', matName: 'GlassTowerMat', desc: 'Real OSM Shibuya glass skyscrapers with rooftop penthouses & PBR normal/roughness', rgb: [158, 178, 196], isGlass: true, cols: 8, rows: 14, v: 1 },
    { file: 'env_shibuya_concrete_towers.glb', matName: 'ConcreteTowerMat', desc: 'Real OSM Shibuya concrete towers with recessed windows & awnings', rgb: [212, 208, 199], isGlass: false, cols: 6, rows: 10, v: 2 },
    { file: 'env_shibuya_warm_buildings.glb', matName: 'WarmTileMat', desc: 'Real OSM Shibuya ceramic tile mid-rises', rgb: [204, 187, 166], isGlass: false, cols: 6, rows: 9, v: 3 },
    { file: 'env_shibuya_dark_towers.glb', matName: 'DarkTowerMat', desc: 'Real OSM Shibuya dark slate high-rises', rgb: [122, 132, 144], isGlass: true, cols: 8, rows: 12, v: 4 },
  ];
  for (let i = 0; i < 4; i++) {
    const def = buildingDefs[i];
    const s = new THREE.Scene();
    addMesh(s, mergeGeometries(buckets[i], false), new THREE.MeshStandardMaterial({ name: def.matName, roughness: 1.0, metalness: def.isGlass ? 0.58 : 0.16 }));
    await saveGLB(def.file, s, 'environment', def.desc, { [def.matName]: generateFacadePNGs({ baseRGB: def.rgb, isGlass: def.isGlass, cols: def.cols, rows: def.rows, variant: def.v }) }, 'Real geometry © OpenStreetMap contributors');
  }

  // 2. ROADS, EXPRESSWAY, RAILS, PARKS, SCRAMBLE DECAL, WATERFRONT
  const groundRoadList = [], elevRoadList = [], railList = [];
  for (const r of osm.roads) {
    const cl = r.p.filter(([x, z]) => Math.abs(x) < 560 && Math.abs(z) < 520);
    if (cl.length < 2) continue;
    if (r.e) { const g = buildRibbon(cl, r.w, 11.2, 1.35); if (g) elevRoadList.push(g); }
    else { const g = buildRibbon(cl, r.w, r.t === 'primary' ? 0.06 : r.t === 'secondary' ? 0.05 : 0.04, 0); if (g) groundRoadList.push(g); }
  }
  for (const rl of osm.rails) {
    const cl = rl.p.filter(([x, z]) => Math.abs(x) < 560 && Math.abs(z) < 520);
    if (cl.length < 2) continue;
    const g = buildRibbon(cl, 4.2, rl.e ? 8.8 : 0.12, rl.e ? 1.0 : 0);
    if (g) railList.push(g);
  }
  { const s = new THREE.Scene(); addMesh(s, mergeGeometries(groundRoadList, false), new THREE.MeshStandardMaterial({ name: 'RoadAsphaltMat', roughness: 0.92 })); await saveGLB('env_shibuya_roads.glb', s, 'environment', '408 real OSM Shibuya curved asphalt roads', { RoadAsphaltMat: asphaltTex }, 'Real geometry © OpenStreetMap contributors'); }
  { const s = new THREE.Scene(); addMesh(s, mergeGeometries(elevRoadList, false), new THREE.MeshStandardMaterial({ name: 'ExpresswayMat', roughness: 0.85 })); await saveGLB('env_shibuya_expressway.glb', s, 'environment', 'Shuto Expressway Route 3 elevated concrete viaducts', { ExpresswayMat: { baseColorPNG: concreteTex.baseColorPNG, normalPNG: concreteTex.normalPNG } }, 'Real geometry © OpenStreetMap contributors'); }
  { const s = new THREE.Scene(); addMesh(s, mergeGeometries(railList, false), new THREE.MeshStandardMaterial({ name: 'RailTrackMat', color: '#707780', roughness: 0.86, metalness: 0.42 })); await saveGLB('env_shibuya_rails.glb', s, 'environment', '60 real JR Yamanote / Tokyu / Keio rail tracks', null, 'Real geometry © OpenStreetMap contributors'); }
  {
    const pg = osm.parks.map((pk) => { if (pk.p.length < 3) return null; try { const sh = new THREE.Shape(); sh.moveTo(pk.p[0][0], -pk.p[0][1]); for (let i = 1; i < pk.p.length; i++) sh.lineTo(pk.p[i][0], -pk.p[i][1]); sh.closePath(); const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); return g.index ? g.toNonIndexed() : g; } catch { return null; } }).filter(Boolean);
    const s = new THREE.Scene(); addMesh(s, mergeGeometries(pg, false), new THREE.MeshStandardMaterial({ name: 'ParkGrassMat', color: '#588449', roughness: 0.96 })); await saveGLB('env_shibuya_parks.glb', s, 'environment', 'Miyashita Park & Sakuragaoka lawns', null, 'Real geometry © OpenStreetMap contributors');
  }
  { const s = new THREE.Scene(); const g = new THREE.PlaneGeometry(28, 28); g.rotateX(-Math.PI / 2); addMesh(s, g, new THREE.MeshStandardMaterial({ name: 'ScrambleMat', roughness: 0.85 })); await saveGLB('landmark_scramble_decal.glb', s, 'landmark', 'Shibuya Scramble diagonal zebra crossing', { ScrambleMat: { baseColorPNG: scramblePNG } }); }
  {
    const s = new THREE.Scene();
    const wood = new THREE.MeshStandardMaterial({ name: 'BoardwalkWoodMat', roughness: 0.88 });
    const conc = new THREE.MeshStandardMaterial({ name: 'SeawallConcMat', roughness: 0.92 });
    const sand = new THREE.MeshStandardMaterial({ name: 'BeachSandMat', color: '#d8c8a7', roughness: 0.95 });
    const steel = new THREE.MeshStandardMaterial({ name: 'PierSteelMat', color: '#cfd4d8', metalness: 0.82, roughness: 0.22 });
    const red = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
    addMesh(s, new THREE.BoxGeometry(1160, 0.28, 16), wood, [0, 0, 520]);
    addMesh(s, new THREE.BoxGeometry(532, 7.2, 1.8), conc, [-314, -3.5, 528]);
    addMesh(s, new THREE.BoxGeometry(532, 7.2, 1.8), conc, [314, -3.5, 528]);
    const rl = Math.hypot(34, 4.35), rt = Math.atan2(4.35, 34);
    addMesh(s, new THREE.BoxGeometry(96, 0.3, rl), sand, [0, -2.05, 545], [rt, 0, 0]);
    addMesh(s, new THREE.BoxGeometry(10.4, 0.45, 64), wood, [0, 1.25, 560]);
    addMesh(s, makeTube([[-4.85, 2.55, 529], [-4.85, 2.55, 591]], 0.06, 8, 8), steel);
    addMesh(s, makeTube([[4.85, 2.55, 529], [4.85, 2.55, 591]], 0.06, 8, 8), steel);
    // Lifebuoy ring on pier post
    addMesh(s, new THREE.TorusGeometry(0.42, 0.11, 10, 20), red, [4.85, 2.0, 548], [0, Math.PI / 2, 0]);
    for (const pz of [536, 550, 564, 578, 590]) {
      addMesh(s, new THREE.CylinderGeometry(0.45, 0.54, 9, 12), conc, [-4.2, -3.1, pz]);
      addMesh(s, new THREE.CylinderGeometry(0.45, 0.54, 9, 12), conc, [4.2, -3.1, pz]);
      addMesh(s, new THREE.CylinderGeometry(0.11, 0.13, 1.38, 10), steel, [-4.85, 1.9, pz]);
      addMesh(s, new THREE.CylinderGeometry(0.11, 0.13, 1.38, 10), steel, [4.85, 1.9, pz]);
    }
    await saveGLB('env_tokyo_bay_waterfront.glb', s, 'environment', 'Tokyo Bay boardwalk, seawall, beach, pier & lifebuoy', {
      BoardwalkWoodMat: { baseColorPNG: woodPNG }, SeawallConcMat: { baseColorPNG: concreteTex.baseColorPNG, normalPNG: concreteTex.normalPNG },
    });
  }

  // 3. PARABOLIC SCULPTED TOKYO TOWER .GLB (real Eiffel-like inward curve + X-lattice!)
  {
    const s = new THREE.Scene();
    const orange = new THREE.MeshStandardMaterial({ color: '#e03c1f', metalness: 0.5, roughness: 0.38 });
    const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.35, roughness: 0.42 });
    const glass = new THREE.MeshStandardMaterial({ color: '#1d364d', metalness: 0.9, roughness: 0.08 });
    const H = 148;
    const halfAt = (t) => 28 * Math.pow(1 - t, 1.48) + 2.8;
    const legSigns = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

    // 4 true curved parabolic steel main legs
    for (const [sx, sz] of legSigns) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const r = halfAt(t);
        pts.push([sx * r, t * H, sz * r]);
      }
      addMesh(s, makeTube(pts, 1.15, 8, 24), orange);
    }

    // Real horizontal truss collars & diagonal X-bracing across all 10 tiers!
    const tiers = 10;
    for (let k = 0; k < tiers; k++) {
      const t0 = k / tiers, t1 = (k + 1) / tiers;
      const y0 = t0 * H, y1 = t1 * H;
      const r0 = halfAt(t0), r1 = halfAt(t1);
      const colMat = k % 2 === 0 ? orange : white;
      for (let f = 0; f < 4; f++) {
        const a = legSigns[f], b = legSigns[(f + 1) % 4];
        const p00 = [a[0] * r0, y0, a[1] * r0];
        const p10 = [b[0] * r0, y0, b[1] * r0];
        const p01 = [a[0] * r1, y1, a[1] * r1];
        const p11 = [b[0] * r1, y1, b[1] * r1];
        addMesh(s, makeTube([p01, p11], 0.42, 6, 4), colMat);
        addMesh(s, makeTube([p00, p11], 0.24, 5, 2), colMat);
        addMesh(s, makeTube([p10, p01], 0.24, 5, 2), colMat);
      }
    }

    // Main Observatory Deck (two-level steel & glass)
    addMesh(s, new THREE.BoxGeometry(27, 8.5, 27), white, [0, 74, 0]);
    addMesh(s, new THREE.BoxGeometry(27.5, 3.6, 27.5), glass, [0, 74, 0]);
    addMesh(s, new THREE.BoxGeometry(24, 2.2, 24), orange, [0, 79.4, 0]);
    // Top Deck Observatory
    addMesh(s, new THREE.CylinderGeometry(7.2, 8.2, 7.2, 8), white, [0, 128, 0]);
    addMesh(s, new THREE.CylinderGeometry(7.5, 7.6, 2.8, 8), glass, [0, 128, 0]);
    // Tapered alternating Red/White Broadcast Spire
    addMesh(s, new THREE.CylinderGeometry(1.1, 2.4, 24, 12), orange, [0, 160, 0]);
    addMesh(s, new THREE.CylinderGeometry(0.65, 1.1, 20, 12), white, [0, 182, 0]);
    addMesh(s, new THREE.CylinderGeometry(0.25, 0.65, 18, 10), orange, [0, 201, 0]);
    await saveGLB('landmark_tokyo_tower.glb', s, 'landmark', 'Curved parabolic Tokyo Tower steel truss, X-bracing & dual decks');
  }

  // 4. REAL SUSPENSION RAINBOW BRIDGE .GLB (catenary cables + vertical suspender hangers!)
  {
    const s = new THREE.Scene();
    const white = new THREE.MeshStandardMaterial({ color: '#f1f5f9', metalness: 0.45, roughness: 0.4 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78 });
    const cableMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.28 });

    // Twin H-pylon towers
    for (const tx of [-95, 95]) {
      for (const tz of [-14, 14]) {
        addMesh(s, new THREE.BoxGeometry(5.6, 80, 5.6), white, [tx, 40, tz]);
        addMesh(s, new THREE.BoxGeometry(8.5, 8, 8.5), white, [tx, 4, tz]); // concrete caisson foot
      }
      addMesh(s, new THREE.BoxGeometry(4.4, 5.4, 30), white, [tx, 64, 0]);
      addMesh(s, new THREE.BoxGeometry(4.4, 4.2, 30), white, [tx, 42, 0]);
    }
    // Dual roadway deck + side truss chords
    addMesh(s, new THREE.BoxGeometry(480, 4.2, 26), deckMat, [0, 22, 0]);
    addMesh(s, new THREE.BoxGeometry(480, 1.2, 27.2), white, [0, 24.4, 0]);
    addMesh(s, new THREE.BoxGeometry(480, 1.2, 27.2), white, [0, 19.6, 0]);

    // Continuous smooth catenary main suspension cables + vertical steel hangers!
    for (const cz of [-14, 14]) {
      const mainSpan = [];
      for (let i = 0; i <= 20; i++) {
        const x = -95 + (i / 20) * 190;
        const y = 26 + Math.pow(x / 95, 2) * 52;
        mainSpan.push([x, y, cz]);
        if (i % 2 === 0 && i > 0 && i < 20) {
          addMesh(s, new THREE.CylinderGeometry(0.18, 0.18, y - 23, 6), cableMat, [x, (y + 23) / 2, cz]);
        }
      }
      addMesh(s, makeTube(mainSpan, 0.65, 8, 32), cableMat);
      // Side approach backstay cables
      addMesh(s, makeTube([[-220, 23, cz], [-155, 42, cz], [-95, 78, cz]], 0.6, 8, 12), cableMat);
      addMesh(s, makeTube([[95, 78, cz], [155, 42, cz], [220, 23, cz]], 0.6, 8, 12), cableMat);
    }
    await saveGLB('landmark_rainbow_bridge.glb', s, 'landmark', 'Rainbow Bridge H-pylons, catenary cables & vertical hangers');
  }

  // 5. STREAMLINED JR YAMANOTE LINE E235 TRAIN .GLB (beveled stainless cross-section + doors + pantographs!)
  {
    const s = new THREE.Scene();
    const steel = new THREE.MeshStandardMaterial({ color: '#dce2e8', metalness: 0.84, roughness: 0.18 });
    const green = new THREE.MeshStandardMaterial({ color: '#7cc23f', roughness: 0.34, metalness: 0.15 });
    const glass = new THREE.MeshStandardMaterial({ color: '#142433', metalness: 0.92, roughness: 0.06 });
    const dark = new THREE.MeshStandardMaterial({ color: '#22262c', roughness: 0.78 });
    const frameBlack = new THREE.MeshStandardMaterial({ color: '#11151b', roughness: 0.35, metalness: 0.3 });

    // Beveled real commuter train cross-section shape
    const sec = new THREE.Shape();
    sec.moveTo(-1.42, 0.35);
    sec.lineTo(1.42, 0.35);
    sec.lineTo(1.52, 0.85);
    sec.lineTo(1.52, 3.0);
    sec.quadraticCurveTo(1.52, 3.45, 0.95, 3.55);
    sec.lineTo(-0.95, 3.55);
    sec.quadraticCurveTo(-1.52, 3.45, -1.52, 3.0);
    sec.lineTo(-1.52, 0.85);
    sec.closePath();

    for (const [ci, cz] of [[-20, -20], [0, 0], [1, 20]]) {
      const carG = new THREE.ExtrudeGeometry(sec, { depth: 18.2, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.06, bevelSegments: 3 });
      carG.translate(0, 0, -9.1);
      addMesh(s, carG, steel, [0, 0, cz]);
      // Side lime-green doors & band (4 vertical doors per side — iconic E235 look!)
      for (const dz of [-6.4, -2.1, 2.1, 6.4]) {
        addMesh(s, new THREE.BoxGeometry(3.14, 2.1, 1.32), green, [0, 1.48, cz + dz]);
        addMesh(s, new THREE.BoxGeometry(3.17, 0.85, 0.85), glass, [0, 1.98, cz + dz]);
      }
      // Side continuous window ribbon between doors
      addMesh(s, new THREE.BoxGeometry(3.11, 0.96, 16.8), glass, [0, 2.08, cz]);
      // Roof HVAC pods + diamond pantograph on center car!
      addMesh(s, new THREE.BoxGeometry(1.9, 0.42, 3.8), dark, [0, 3.74, cz - 3.8]);
      addMesh(s, new THREE.BoxGeometry(1.9, 0.42, 3.8), dark, [0, 3.74, cz + 3.8]);
      if (ci === 0) {
        addMesh(s, makeTube([[-0.5, 3.65, cz - 0.6], [0, 4.35, cz], [0.5, 3.65, cz - 0.6]], 0.045, 6, 8), dark);
        addMesh(s, new THREE.BoxGeometry(1.4, 0.06, 0.18), dark, [0, 4.38, cz]);
      }
      // Detailed undercarriage bogies & flanged steel wheels
      for (const bz of [-6.2, 6.2]) {
        addMesh(s, new THREE.BoxGeometry(2.3, 0.5, 2.9), dark, [0, 0.25, cz + bz]);
        for (const wz of [-0.85, 0.85]) {
          const ax = new THREE.CylinderGeometry(0.36, 0.36, 2.1, 14);
          ax.rotateZ(Math.PI / 2);
          addMesh(s, ax, dark, [0, 0.2, cz + bz + wz]);
        }
      }
    }
    // Signature E235 sleek black-framed front cab face + lime gradient rim
    addMesh(s, new THREE.BoxGeometry(2.96, 2.95, 0.26), frameBlack, [0, 1.98, 29.22]);
    addMesh(s, new THREE.BoxGeometry(2.65, 2.65, 0.08), green, [0, 1.98, 29.34]);
    addMesh(s, new THREE.BoxGeometry(2.35, 1.25, 0.12), glass, [0, 2.38, 29.37]);
    addMesh(s, new THREE.BoxGeometry(0.32, 0.16, 0.08), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fffbe6', emissiveIntensity: 1.5 }), [-0.95, 1.05, 29.38]);
    addMesh(s, new THREE.BoxGeometry(0.32, 0.16, 0.08), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fffbe6', emissiveIntensity: 1.5 }), [0.95, 1.05, 29.38]);
    await saveGLB('prop_jr_yamanote_train.glb', s, 'vehicle', 'Streamlined beveled 3-car JR Yamanote Line E235 with doors & pantograph');
  }

  // 6. NATURAL BOTANICAL TREES (curved TubeGeometry limbs + alpha-cutout leaf/sakura spray cards!)
  for (const kind of ['green', 'sakura']) {
    const s = new THREE.Scene();
    const isSakura = kind === 'sakura';
    const barkMat = new THREE.MeshStandardMaterial({ name: 'BarkMat', roughness: 0.94 });
    const pitMat = new THREE.MeshStandardMaterial({ color: '#878884', roughness: 0.9 });
    const soilMat = new THREE.MeshStandardMaterial({ color: '#463529', roughness: 0.96 });
    const leafMat = new THREE.MeshStandardMaterial({ name: 'LeafSprayMat', roughness: 0.78, side: THREE.DoubleSide });

    addMesh(s, new THREE.BoxGeometry(2.2, 0.22, 2.2), pitMat, [0, 0.11, 0]);
    addMesh(s, new THREE.BoxGeometry(1.72, 0.06, 1.72), soilMat, [0, 0.23, 0]);

    // Slightly curved natural trunk
    addMesh(s, makeTube([[0, 0.15, 0], [0.08, 1.35, -0.04], [-0.04, 2.5, 0.06], [0.05, 3.35, 0]], 0.26, 10, 14), barkMat);

    // 5 organic spreading branches
    const branchTips = [
      [0.05, 4.9, 0.0],
      [-1.35, 4.25, 0.85],
      [1.3, 4.35, -0.75],
      [0.95, 4.45, 1.1],
      [-1.05, 4.15, -1.05],
    ];
    for (const tip of branchTips) {
      addMesh(s, makeTube([[0, 2.6, 0], [tip[0] * 0.45, 3.5, tip[2] * 0.45], tip], 0.1, 7, 10), barkMat);
    }

    // Airy crossed alpha-cutout botanical leaf/blossom cards clustered around every branch tip!
    const cardGeom = new THREE.PlaneGeometry(2.1, 2.1);
    let idx = 0;
    for (const tip of branchTips) {
      for (let c = 0; c < 11; c++) {
        idx++;
        const ox = (hash2D(idx * 1.7, 2.1) - 0.5) * 1.7;
        const oy = (hash2D(idx * 3.1, 5.3) - 0.4) * 1.35;
        const oz = (hash2D(idx * 2.3, 8.7) - 0.5) * 1.7;
        const ry = hash2D(idx, 1.1) * Math.PI * 2;
        const rx = (hash2D(idx, 4.2) - 0.5) * 1.1;
        const sc = 0.72 + hash2D(idx, 7.8) * 0.58;
        const m = addMesh(s, cardGeom, leafMat, [tip[0] + ox, tip[1] + oy, tip[2] + oz], [rx, ry, 0]);
        m.scale.set(sc, sc, sc);
      }
    }

    await saveGLB(`prop_tree_${kind}.glb`, s, 'prop', `Natural organic Japanese ${kind} tree with curved limbs & alpha-cutout foliage cards`, {
      BarkMat: barkTex,
      LeafSprayMat: { baseColorPNG: isSakura ? sakuraSprayPNG : greenSprayPNG, alphaMask: true, clamp: true },
    });
  }

  // 7. REALISTIC STREET PROPS
  // Vending machine with crisp PNG front beverage showcase!
  {
    const s = new THREE.Scene();
    const red = new THREE.MeshStandardMaterial({ color: '#c82428', metalness: 0.35, roughness: 0.3 });
    const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.32 });
    const frontMat = new THREE.MeshStandardMaterial({ name: 'VendingFrontMat', roughness: 0.22, metalness: 0.15 });
    const metal = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.4 });
    // Sculpted rounded-top body
    addMesh(s, new THREE.BoxGeometry(1.16, 2.1, 0.78), red, [0, 1.09, 0]);
    addMesh(s, new THREE.BoxGeometry(1.12, 0.08, 0.74), metal, [0, 0.04, 0]);
    addMesh(s, new THREE.BoxGeometry(1.14, 0.18, 0.8), white, [0, 2.08, 0]);
    addMesh(s, new THREE.PlaneGeometry(1.04, 1.88), frontMat, [0, 1.06, 0.395]);
    await saveGLB('prop_vending_machine.glb', s, 'prop', 'Japanese drink vending machine with detailed showcase PNG front', {
      VendingFrontMat: { baseColorPNG: vendingFrontPNG, clamp: true },
    });
  }

  // Curved cobra-head tapered Japanese streetlight
  {
    const s = new THREE.Scene();
    const poleMat = new THREE.MeshStandardMaterial({ color: '#70757a', metalness: 0.7, roughness: 0.32 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#f5faff', roughness: 0.18 });
    addMesh(s, new THREE.CylinderGeometry(0.18, 0.22, 0.16, 12), poleMat, [0, 0.08, 0]); // base flange
    addMesh(s, makeTube([[0, 0.1, 0], [0, 4.6, 0], [0.22, 5.5, 0], [0.85, 6.05, 0], [2.0, 6.15, 0]], 0.095, 10, 20), poleMat);
    addMesh(s, new THREE.BoxGeometry(0.76, 0.14, 0.36), poleMat, [2.15, 6.12, 0]);
    addMesh(s, new THREE.BoxGeometry(0.62, 0.04, 0.26), lensMat, [2.15, 6.04, 0]);
    await saveGLB('prop_streetlight.glb', s, 'prop', 'Smooth curved Japanese galvanized cobra-head streetlamp');
  }

  // Modern flat LED Japanese Traffic Signal Gantry with lens visors
  {
    const s = new THREE.Scene();
    const pole = new THREE.MeshStandardMaterial({ color: '#6b7075', metalness: 0.65, roughness: 0.38 });
    const housing = new THREE.MeshStandardMaterial({ color: '#24282e', roughness: 0.55 });
    addMesh(s, new THREE.CylinderGeometry(0.12, 0.18, 7.2, 12), pole, [0, 3.6, 0]);
    addMesh(s, new THREE.BoxGeometry(0.5, 0.9, 0.36), housing, [-0.28, 1.35, 0]); // control box
    addMesh(s, makeTube([[0, 6.4, 0], [6.2, 6.4, 0]], 0.11, 10, 12), pole);
    addMesh(s, new THREE.BoxGeometry(2.3, 0.72, 0.32), housing, [4.6, 6.4, 0.12]);
    // 3 Lenses + cylindrical sun-visor hoods!
    for (const [name, x, col] of [['lens_red', 3.92, '#dc2626'], ['lens_yellow', 4.6, '#eab308'], ['lens_green', 5.28, '#16a34a']]) {
      addMesh(s, new THREE.CylinderGeometry(0.21, 0.21, 0.08, 16), new THREE.MeshStandardMaterial({ color: col }), [x, 6.4, 0.28], [Math.PI / 2, 0, 0], name);
      const visor = new THREE.CylinderGeometry(0.23, 0.23, 0.28, 14, 1, true, -Math.PI * 0.5, Math.PI);
      visor.rotateX(Math.PI / 2);
      addMesh(s, visor, housing, [x, 6.4, 0.38]);
    }
    addMesh(s, new THREE.BoxGeometry(0.54, 1.0, 0.24), housing, [0.42, 3.05, 0.22]);
    await saveGLB('prop_traffic_signal.glb', s, 'prop', 'Japanese LED horizontal traffic signal gantry with lens sun-visors');
  }

  // Ergonomic curved-slat Tokyo park bench
  {
    const s = new THREE.Scene();
    const wood = new THREE.MeshStandardMaterial({ name: 'BenchWoodMat', roughness: 0.85 });
    const iron = new THREE.MeshStandardMaterial({ color: '#22262b', metalness: 0.78, roughness: 0.38 });
    const legShape = new THREE.Shape();
    legShape.moveTo(-0.24, 0); legShape.lineTo(-0.16, 0); legShape.lineTo(-0.12, 0.42);
    legShape.lineTo(0.18, 0.42); legShape.lineTo(0.24, 0); legShape.lineTo(0.32, 0);
    legShape.lineTo(0.25, 0.48); legShape.lineTo(-0.16, 0.5); legShape.lineTo(-0.28, 0.94);
    legShape.lineTo(-0.36, 0.92); legShape.lineTo(-0.24, 0.46); legShape.closePath();
    const legG = new THREE.ExtrudeGeometry(legShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.01 });
    legG.rotateY(Math.PI / 2);
    addMesh(s, legG, iron, [-0.92, 0, 0]);
    addMesh(s, legG.clone(), iron, [0.85, 0, 0]);
    for (let i = 0; i < 4; i++) addMesh(s, new THREE.BoxGeometry(2.12, 0.055, 0.1), wood, [0, 0.49, -0.14 + i * 0.115]);
    for (let i = 0; i < 3; i++) addMesh(s, new THREE.BoxGeometry(2.12, 0.11, 0.045), wood, [0, 0.64 + i * 0.135, -0.22 - i * 0.032], [-0.22, 0, 0]);
    await saveGLB('prop_bench.glb', s, 'prop', 'Ergonomic curved cast-iron & cedar slat Tokyo park bench', { BenchWoodMat: { baseColorPNG: woodPNG } });
  }

  // Curved tubular Japanese sidewalk guardrail
  {
    const s = new THREE.Scene();
    const white = new THREE.MeshStandardMaterial({ color: '#f1f5f9', metalness: 0.4, roughness: 0.36 });
    addMesh(s, makeTube([[0, 0.04, -2.9], [0, 0.62, -2.9], [0, 0.8, -2.7], [0, 0.8, 2.7], [0, 0.62, 2.9], [0, 0.04, 2.9]], 0.052, 8, 28), white);
    addMesh(s, makeTube([[0, 0.44, -2.9], [0, 0.44, 2.9]], 0.042, 8, 12), white);
    addMesh(s, new THREE.CylinderGeometry(0.045, 0.045, 0.78, 8), white, [0, 0.4, 0]);
    await saveGLB('prop_guardrail.glb', s, 'prop', 'Curved tubular white Japanese pedestrian guardrail');
  }

  // Lathed marine safety buoy
  {
    const s = new THREE.Scene();
    const pts = [new THREE.Vector2(0.01, -0.6), new THREE.Vector2(0.42, -0.45), new THREE.Vector2(0.48, 0.05), new THREE.Vector2(0.36, 0.35), new THREE.Vector2(0.14, 0.82), new THREE.Vector2(0.01, 0.85)];
    addMesh(s, new THREE.LatheGeometry(pts, 20), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.36 }));
    addMesh(s, new THREE.CylinderGeometry(0.39, 0.43, 0.14, 18), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.32 }), [0, 0.22, 0]);
    addMesh(s, new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#eab308', emissiveIntensity: 0.6 }), [0, 0.92, 0]);
    await saveGLB('prop_buoy.glb', s, 'prop', 'Lathed tapered Tokyo Bay harbor safety buoy with beacon');
  }

  // 8. SCULPTED REAL-WORLD BEVELED VEHICLES (Taxi, Kei Van, SUV, MPD Police Cruiser)
  const buildSculptedVehicle = async (filename, opts) => {
    const s = new THREE.Scene();
    const paint = new THREE.MeshStandardMaterial({ name: 'Body_Color', color: opts.color, metalness: 0.72, roughness: 0.18 });
    const trim = new THREE.MeshStandardMaterial({ color: opts.trimColor ?? '#1b1f26', roughness: 0.7, metalness: 0.22 });
    const glass = new THREE.MeshStandardMaterial({ color: '#102030', metalness: 0.92, roughness: 0.05 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.95, roughness: 0.12 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#16191e', roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#d4dae0', metalness: 0.92, roughness: 0.16 });
    const brakeMat = new THREE.MeshStandardMaterial({ color: '#374151', metalness: 0.65, roughness: 0.4 });
    const head = new THREE.MeshStandardMaterial({ name: 'Projector_Glass', color: '#f8fbff', emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.08 });
    const tail = new THREE.MeshStandardMaterial({ name: 'Taillight_Glass', color: '#991b1b', emissive: '#6e0d0d', emissiveIntensity: 0.3, roughness: 0.12 });

    // Main sculpted Bezier side-profile body!
    const bodyGeom = buildSculptedCarBody(opts.profile, opts.w, 0.07, 0.13);
    addMesh(s, bodyGeom, paint, [0, 0, 0], [0, 0, 0], 'body');

    // Separate glossy dark side-glass insert following cabin shape
    const winGeom = buildSculptedCarBody(opts.glassProfile, opts.w * 0.93, 0.02, 0.04);
    addMesh(s, winGeom, glass, [0, 0, 0], [0, 0, 0], 'glass');

    // Lower matte rocker / bumper splitter skirt + police lower black band
    addMesh(s, new THREE.BoxGeometry(opts.w * 0.98, opts.lowerBandH ?? 0.16, opts.l * 0.94), trim, [0, opts.lowerBandY ?? 0.36, 0]);

    // Front radiator grille + chrome bar + license plate
    addMesh(s, new THREE.BoxGeometry(opts.w * 0.56, 0.24, 0.08), trim, [0, opts.grilleY, opts.l / 2 + 0.02]);
    addMesh(s, new THREE.BoxGeometry(opts.w * 0.52, 0.04, 0.09), chrome, [0, opts.grilleY + 0.05, opts.l / 2 + 0.03]);
    addMesh(s, new THREE.BoxGeometry(0.36, 0.18, 0.04), new THREE.MeshStandardMaterial({ color: opts.kei ? '#f5d033' : '#f1f5f9' }), [0, opts.grilleY - 0.16, opts.l / 2 + 0.04]);

    // Sculpted headlamps & wraparound taillights
    for (const lx of [-opts.w * 0.35, opts.w * 0.35]) {
      addMesh(s, new THREE.BoxGeometry(0.34, 0.15, 0.12), head, [lx, opts.headY, opts.l / 2 - 0.04]);
      addMesh(s, new THREE.BoxGeometry(0.38, 0.14, 0.1), tail, [lx, opts.headY + 0.06, -opts.l / 2 + 0.04]);
      // Side wing mirrors on thin stalks
      addMesh(s, new THREE.BoxGeometry(0.2, 0.11, 0.18), paint, [Math.sign(lx) * (opts.w * 0.53), opts.mirrorY, opts.wb * 0.48]);
      // Dual chrome exhaust pipes
      addMesh(s, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), chrome, [lx * 0.72, 0.32, -opts.l / 2 - 0.02], [Math.PI / 2, 0, 0]);
    }

    // Taxi roof dome lantern / MPD V-boomerang lightbar / SUV roof rails
    if (opts.taxi) {
      addMesh(s, new THREE.BoxGeometry(0.56, 0.22, 0.28), new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.3 }), [0, opts.roofY + 0.11, 0.05]);
    }
    if (opts.police) {
      addMesh(s, new THREE.BoxGeometry(0.52, 0.16, 0.24), new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ff1744', emissiveIntensity: 0.8 }), [-0.28, opts.roofY + 0.08, -0.05], [0, 0.18, 0], 'siren_red');
      addMesh(s, new THREE.BoxGeometry(0.52, 0.16, 0.24), new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#00a8ff', emissiveIntensity: 0.8 }), [0.28, opts.roofY + 0.08, -0.05], [0, -0.18, 0], 'siren_blue');
    }
    if (opts.suv) {
      for (const rx of [-opts.w * 0.36, opts.w * 0.36]) addMesh(s, makeTube([[rx, opts.roofY + 0.06, -1.5], [rx, opts.roofY + 0.08, 0.6]], 0.035, 6, 8), chrome);
    }

    // 4 Real Lathe-Profile Tires + 5-Spoke Alloy Wheels!
    for (const [n, wx, wz] of [['wheel_fl', -opts.tr, opts.wb], ['wheel_fr', opts.tr, opts.wb], ['wheel_rl', -opts.tr, -opts.wb], ['wheel_rr', opts.tr, -opts.wb]]) {
      const wg = makeRealWheel(n, opts.wr, 0.26, tireMat, rimMat, brakeMat);
      wg.position.set(wx, opts.wr, wz);
      s.add(wg);
    }
    await saveGLB(filename, s, 'vehicle', opts.desc);
  };

  // Crown Comfort Taxi — authentic smooth 3-box Japanese sedan profile!
  await buildSculptedVehicle('car_taxi.glb', {
    color: '#eab308', w: 1.88, l: 4.68, wr: 0.35, wb: 1.42, tr: 0.89, taxi: true, grilleY: 0.56, headY: 0.68, mirrorY: 0.96, roofY: 1.5,
    profile: [
      [-2.24, 0.38], [2.26, 0.38], [2.32, 0.62, 2.2, 0.78], [1.65, 0.86, 1.15, 0.9],
      [0.42, 1.42], [-0.92, 1.44], [-1.52, 0.95], [-2.2, 0.88], [-2.32, 0.72, -2.26, 0.42],
    ],
    glassProfile: [
      [-1.42, 0.96], [1.05, 0.96], [0.42, 1.38], [-0.88, 1.39],
    ],
    desc: 'Sculpted beveled Toyota Crown Comfort Tokyo taxi with lathe wheels & lantern',
  });

  // Kei Van (Honda N-Box / Suzuki Every style)
  await buildSculptedVehicle('car_kei.glb', {
    color: '#f1f5f9', w: 1.58, l: 3.45, wr: 0.29, wb: 1.15, tr: 0.75, kei: true, grilleY: 0.48, headY: 0.66, mirrorY: 0.98, roofY: 1.68,
    profile: [
      [-1.64, 0.32], [1.64, 0.32], [1.72, 0.55, 1.66, 0.82], [1.22, 0.9],
      [0.86, 1.62], [-1.38, 1.64], [-1.62, 1.52, -1.66, 1.2], [-1.68, 0.42],
    ],
    glassProfile: [
      [-1.48, 0.98], [1.14, 0.98], [0.84, 1.54], [-1.38, 1.56],
    ],
    desc: 'Sculpted compact Japanese Kei van with curved roof & yellow plate',
  });

  // AWD SUV (Land Cruiser / Harrier style)
  await buildSculptedVehicle('car_suv.glb', {
    color: '#384654', w: 2.04, l: 4.86, wr: 0.42, wb: 1.5, tr: 0.95, suv: true, grilleY: 0.72, headY: 0.88, mirrorY: 1.14, roofY: 1.82,
    profile: [
      [-2.34, 0.48], [2.36, 0.48], [2.42, 0.76, 2.34, 0.98], [1.6, 1.08, 1.15, 1.12],
      [0.52, 1.74], [-1.72, 1.76], [-2.18, 1.66, -2.3, 1.2], [-2.36, 0.54],
    ],
    glassProfile: [
      [-2.05, 1.16], [1.06, 1.16], [0.5, 1.68], [-1.66, 1.7],
    ],
    desc: 'Sculpted AWD luxury SUV with roof rails & muscular wheel arches',
  });

  // Tokyo MPD Crown Athlete Patrol Cruiser
  await buildSculptedVehicle('car_police.glb', {
    color: '#f8fafc', trimColor: '#0f172a', lowerBandH: 0.34, lowerBandY: 0.48, w: 1.94, l: 4.74, wr: 0.35, wb: 1.44, tr: 0.91, police: true, grilleY: 0.56, headY: 0.68, mirrorY: 0.96, roofY: 1.46,
    profile: [
      [-2.28, 0.38], [2.28, 0.38], [2.36, 0.58, 2.24, 0.76], [1.65, 0.85, 1.16, 0.9],
      [0.36, 1.4], [-0.94, 1.42], [-1.58, 0.94], [-2.22, 0.86], [-2.34, 0.68, -2.28, 0.42],
    ],
    glassProfile: [
      [-1.44, 0.94], [1.06, 0.94], [0.36, 1.35], [-0.9, 1.37],
    ],
    desc: 'Sculpted Tokyo MPD black-and-white patrol cruiser with V-boomerang lightbar',
  });

  // Existing real high-poly GLBs
  for (const [f, cat, desc, lic] of [
    ['car_sports.glb', 'vehicle', 'Sculpted Draco-compressed high-poly sports car', 'Three.js MIT (ferrari.glb)'],
    ['human_player.glb', 'character', 'Rigged animated human (Idle / Walk / Run)', 'Three.js MIT (Soldier.glb)'],
    ['human_ped.glb', 'character', 'Rigged walking human pedestrian', 'Khronos glTF-Sample-Assets (CesiumMan.glb, CC BY 4.0)'],
  ]) {
    const p = path.join(OUT_DIR, f);
    if (fs.existsSync(p)) manifest.push({ file: `/assets/models/${f}`, name: f, category: cat, description: desc, bytes: fs.statSync(p).size, triangles: null, license: lic });
  }

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify({ generatedAt: new Date().toISOString(), count: manifest.length, models: manifest }, null, 2));
  console.log(`\n✓ Redesigned manifest.json with ${manifest.length} real-world sculpted .glb assets!`);
}

main().catch((err) => { console.error(err); process.exit(1); });
