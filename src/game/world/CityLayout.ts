import { RaceEventSpec, Vec2 } from '../types';

/**
 * Single Source of Truth for the 1,100m x 1,100m Japanese Metropolis:
 *   - Road grid: arterial boulevards at X, Z in [-420, -240, 0, 240, 420]
 *   - Shibuya Scramble Core: (0, 0) intersection plaza
 *   - Shinjuku Skyscraper District: NW quadrant (x < -120, z < -120)
 *   - Sakura Shrine Park & Torii Avenue: NE quadrant (x > 120, z < -60)
 *   - Tokyo Tower Landmark Plaza: (240, -240) / overlooking central & park avenues
 *   - Tokyo Bayfront & Sparkling Water: z > 455 (with seawall promenade at z = 420)
 *   - Elevated Shuto Expressway Loop: rounded-corner ring road at radius ~335m, Y = 8.6m
 *     with 2 smooth drive-on/off ramps along Z=0 (west & east) connecting Y=0 <-> Y=8.6m!
 */

export const WORLD_HALF = 560;
export const ROAD_COORDS = [-420, -240, 0, 240, 420] as const;
export const ROAD_HALF_WIDTH = 13.0; // 26m wide 4-lane Tokyo boulevards
export const SIDEWALK_WIDTH = 8.0; // Wide Shibuya sidewalks extending to ±21m from center
export const BAY_WATER_Z = 456;
export const EXPRESSWAY_Y = 8.6;
export const EXPRESSWAY_HALF_W = 9.0; // 18m elevated deck (3 lanes + shoulders)

// Rounded-square expressway center coordinates (stays inside world, elevated cleanly above blocks!)
export const EXP_HALF = 330;
export const EXP_CORNER_R = 76;

export interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  kind: 'building' | 'pier' | 'landmark' | 'seawall' | 'barrier';
}

export interface BuildingSlot {
  x: number;
  z: number;
  w: number;
  d: number;
  rotY: number;
  kind: 'glass' | 'setback' | 'midrise' | 'flagship';
  scale: number;
  district: string;
}

export interface SurfaceInfo {
  height: number;
  slopeZ: number;
  slopeX: number;
  surfaceType: 'road' | 'sidewalk' | 'expressway' | 'ramp' | 'park' | 'water';
  gripMult: number;
}

export interface SpeedTrapSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  rotY: number;
  radius: number;
  recordKmh: number;
}

export interface TrafficLanePath {
  points: Vec2[];
  closed: boolean;
  speedLimit: number;
  elevated?: boolean;
}

export interface RampSpec {
  id: string;
  x0: number;
  z0: number; // ground entry Y=0
  x1: number;
  z1: number; // expressway junction Y=8.6
  halfWidth: number;
}

export const RAMPS: RampSpec[] = [
  // East ramp running north-south beside X=240 connecting Z=240 boulevard? Actually simpler & dead-clean:
  // East & West ramps running along Z = 120 directly from X=±240 road up to X=±330 expressway!
  // Length = 90m -> gentle 5.4 degree slope! Zero collision with buildings because block is reserved!
  { id: 'ramp_east_on', x0: 240, z0: 120, x1: 330, z1: 120, halfWidth: 6.2 },
  { id: 'ramp_west_on', x0: -240, z0: -120, x1: -330, z1: -120, halfWidth: 6.2 },
  { id: 'ramp_south_on', x0: -120, z0: 240, x1: -120, z1: 330, halfWidth: 6.2 },
  { id: 'ramp_north_on', x0: 120, z0: -240, x1: 120, z1: -330, halfWidth: 6.2 },
];

/** Signed distance to the rounded-square Shuto Expressway centerline (0 on centerline). */
export function expresswaySignedDist(x: number, z: number): number {
  const halfStraight = EXP_HALF - EXP_CORNER_R;
  const qx = Math.abs(x) - halfStraight;
  const qz = Math.abs(z) - halfStraight;
  const outX = Math.max(qx, 0);
  const outZ = Math.max(qz, 0);
  const outer = Math.hypot(outX, outZ);
  const inner = Math.min(Math.max(qx, qz), 0);
  return outer + inner - EXP_CORNER_R;
}

/** Sample closed loop points along the Shuto Expressway centerline. */
export function buildExpresswayPoints(segmentsPerCorner = 14): Vec2[] {
  const pts: Vec2[] = [];
  const hs = EXP_HALF - EXP_CORNER_R;
  const r = EXP_CORNER_R;
  const corners = [
    { cx: hs, cz: -hs, a0: -Math.PI / 2, a1: 0 },
    { cx: hs, cz: hs, a0: 0, a1: Math.PI / 2 },
    { cx: -hs, cz: hs, a0: Math.PI / 2, a1: Math.PI },
    { cx: -hs, cz: -hs, a0: Math.PI, a1: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= segmentsPerCorner; i++) {
      const a = c.a0 + ((c.a1 - c.a0) * i) / segmentsPerCorner;
      pts.push({ x: c.cx + Math.cos(a) * r, z: c.cz + Math.sin(a) * r });
    }
  }
  return pts;
}

export const EXPRESSWAY_POINTS: Vec2[] = buildExpresswayPoints(16);

export function evaluateRamp(x: number, z: number): { onRamp: boolean; y: number; sx: number; sz: number } {
  for (const r of RAMPS) {
    const vx = r.x1 - r.x0;
    const vz = r.z1 - r.z0;
    const len2 = vx * vx + vz * vz;
    const t = ((x - r.x0) * vx + (z - r.z0) * vz) / len2;
    if (t >= -0.02 && t <= 1.03) {
      const tc = Math.max(0, Math.min(1, t));
      const px = r.x0 + vx * tc;
      const pz = r.z0 + vz * tc;
      const dist = Math.hypot(x - px, z - pz);
      if (dist <= r.halfWidth) {
        // Smooth S-curve transition at bottom and top of ramp
        const smooth = tc * tc * (3 - 2 * tc);
        const deriv = (6 * tc * (1 - tc)) * EXPRESSWAY_Y / Math.sqrt(len2);
        const len = Math.sqrt(len2);
        return {
          onRamp: true,
          y: smooth * EXPRESSWAY_Y,
          sx: (vx / len) * deriv,
          sz: (vz / len) * deriv,
        };
      }
    }
  }
  return { onRamp: false, y: 0, sx: 0, sz: 0 };
}

export function isOnGroundRoad(x: number, z: number): boolean {
  if (z > BAY_WATER_Z - 6) return false;
  for (const rc of ROAD_COORDS) {
    if (Math.abs(x - rc) <= ROAD_HALF_WIDTH && Math.abs(z) <= BAY_WATER_Z - 6 && z >= -445) return true;
    if (Math.abs(z - rc) <= ROAD_HALF_WIDTH && Math.abs(x) <= 445) return true;
  }
  // Shibuya Scramble Plaza wider rounded square
  if (Math.abs(x) <= 24 && Math.abs(z) <= 24) return true;
  return false;
}

export function isOnSidewalk(x: number, z: number): boolean {
  if (z > BAY_WATER_Z) return false;
  const sw = ROAD_HALF_WIDTH + SIDEWALK_WIDTH;
  for (const rc of ROAD_COORDS) {
    if (Math.abs(x - rc) <= sw && z <= BAY_WATER_Z && z >= -445) return true;
    if (Math.abs(z - rc) <= sw && Math.abs(x) <= 445) return true;
  }
  return false;
}

/**
 * Evaluate exact road/ramp/expressway/sidewalk elevation for physics & rendering.
 * `prevY` lets vehicles drive cleanly UNDER the elevated expressway OR ON TOP of it!
 */
export function getSurfaceInfo(x: number, z: number, prevY = 0): SurfaceInfo {
  const expDist = Math.abs(expresswaySignedDist(x, z));
  const ramp = evaluateRamp(x, z);

  // If vehicle is elevated or transitioning onto the ramp
  if (prevY > 4.2 && expDist <= EXPRESSWAY_HALF_W + 0.8) {
    return { height: EXPRESSWAY_Y, slopeX: 0, slopeZ: 0, surfaceType: 'expressway', gripMult: 1.04 };
  }
  if (ramp.onRamp) {
    // Allow driving onto ramp from ground or off from expressway without snapping through side
    if (Math.abs(prevY - ramp.y) < 3.6 || (prevY < 1.2 && ramp.y < 1.8) || (prevY > 6.5 && ramp.y > 6.5)) {
      return { height: ramp.y, slopeX: ramp.sx, slopeZ: ramp.sz, surfaceType: 'ramp', gripMult: 1.0 };
    }
  }
  // Ground level checks
  if (z >= BAY_WATER_Z) {
    return { height: -2.6, slopeX: 0, slopeZ: 0, surfaceType: 'water', gripMult: 0.45 };
  }
  if (isOnGroundRoad(x, z)) {
    return { height: 0, slopeX: 0, slopeZ: 0, surfaceType: 'road', gripMult: 1.0 };
  }
  if (isOnSidewalk(x, z)) {
    return { height: 0.14, slopeX: 0, slopeZ: 0, surfaceType: 'sidewalk', gripMult: 0.92 };
  }
  return { height: 0.14, slopeX: 0, slopeZ: 0, surfaceType: 'park', gripMult: 0.78 };
}

export function getDistrictName(x: number, z: number, y = 0): { en: string; jp: string } {
  if (y > 4.5) return { en: 'SHUTO EXPRESSWAY C1', jp: '首都高速都心環状線' };
  if (x > 20 && x < 260 && z < 16 && z > -260) return { en: 'SAKURA SHRINE PARK', jp: '桜神社公園' };
  if (Math.hypot(x, z) < 110) return { en: 'SHIBUYA SCRAMBLE', jp: '渋谷スクランブル' };
  if (z > 300) return { en: 'TOKYO BAYFRONT', jp: 'お台場湾岸通り' };
  if (x < -100 && z < -60) return { en: 'SHINJUKU TOWERS', jp: '新宿高層ビル街' };
  if (x > 100 && z >= 16) return { en: 'AKIHABARA ELECTRIC', jp: '秋葉原電気街' };
  return { en: 'GINZA BOULEVARD', jp: '銀座中央通り' };
}

// Deterministic seeded RNG so layout, buildings, props, and colliders always match 100%
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface CityLayoutData {
  buildings: BuildingSlot[];
  colliders: AABBCollider[];
  trees: Array<{ x: number; z: number; kind: 'sakura' | 'ginkgo'; scale: number; rotY: number }>;
  toriiGates: Array<{ x: number; z: number; rotY: number; scale: number }>;
  tokyoTowerPos: Vec2;
  speedTraps: SpeedTrapSpec[];
  events: RaceEventSpec[];
  trafficLanes: TrafficLanePath[];
  pedestrianLoops: Vec2[][];
  gantries: Array<{ x: number; y: number; z: number; rotY: number; signIdx: number }>;
}

let cachedLayout: CityLayoutData | null = null;

export function getCityLayout(): CityLayoutData {
  if (cachedLayout) return cachedLayout;
  const rng = makeRng(202607);
  const buildings: BuildingSlot[] = [];
  const colliders: AABBCollider[] = [];
  const trees: CityLayoutData['trees'] = [];
  const toriiGates: CityLayoutData['toriiGates'] = [];
  const tokyoTowerPos: Vec2 = { x: 188, z: -182 };

  // Reserve a block center around every road pair: intervals between [-420,-240,0,240,420]
  const intervals: Array<[number, number]> = [
    [-420, -240],
    [-240, 0],
    [0, 240],
    [240, 420],
  ];

  // Clear margin from road centerline (road 13m + sidewalk 8m + building setback 6m = 27m)
  const margin = ROAD_HALF_WIDTH + SIDEWALK_WIDTH + 6;

  // Check if a building footprint overlaps elevated expressway or any ramp
  function blockedByInfra(cx: number, cz: number, hw: number, hd: number): boolean {
    const samplePts = [
      [cx, cz],
      [cx - hw, cz - hd], [cx + hw, cz - hd],
      [cx - hw, cz + hd], [cx + hw, cz + hd],
      [cx, cz - hd], [cx, cz + hd],
      [cx - hw, cz], [cx + hw, cz],
    ];
    for (const [px, pz] of samplePts) {
      if (Math.abs(expresswaySignedDist(px, pz)) < EXPRESSWAY_HALF_W + 9.5) return true;
      for (const r of RAMPS) {
        const vx = r.x1 - r.x0;
        const vz = r.z1 - r.z0;
        const len2 = vx * vx + vz * vz;
        const t = Math.max(0, Math.min(1, ((px - r.x0) * vx + (pz - r.z0) * vz) / len2));
        const dx = px - (r.x0 + vx * t);
        const dz = pz - (r.z0 + vz * t);
        if (Math.hypot(dx, dz) < r.halfWidth + 8.5) return true;
      }
    }
    return false;
  }

  for (const [x0, x1] of intervals) {
    for (const [z0, z1] of intervals) {
      const bx0 = x0 + margin;
      const bx1 = x1 - margin;
      const bz0 = z0 + margin;
      const bz1 = z1 - margin;
      const bcx = (bx0 + bx1) * 0.5;
      const bcz = (bz0 + bz1) * 0.5;

      // Reserve river corridor + Cascade Megastructure in NE Sakura Shrine Park!
      if (x0 === 0 && z0 === -240) {
        colliders.push({
          minX: tokyoTowerPos.x - 16, maxX: tokyoTowerPos.x + 16,
          minZ: tokyoTowerPos.z - 16, maxZ: tokyoTowerPos.z + 16,
          maxY: 165, kind: 'landmark',
        });
        // Cascade Waterfall Tower solid footprint
        colliders.push({ minX: 92, maxX: 144, minZ: -228, maxZ: -198, maxY: 96, kind: 'landmark' });
        // Sakura grove lining both west & east riverbanks (never blocking the emerald river X:92..144!)
        for (let i = 0; i < 42; i++) {
          const onWest = i % 2 === 0;
          const tx = onWest ? (bx0 + 6 + rng() * 52) : (152 + rng() * 56);
          const tz = bz0 + 12 + rng() * (bz1 - bz0 - 20);
          if (Math.hypot(tx - tokyoTowerPos.x, tz - tokyoTowerPos.z) < 34) continue;
          if (blockedByInfra(tx, tz, 4, 4)) continue;
          trees.push({ x: tx, z: tz, kind: 'sakura', scale: 0.95 + rng() * 0.65, rotY: rng() * Math.PI * 2 });
        }
        continue;
      }

      // 4 Iconic Shibuya Flagship Corner Towers framing Shibuya Scramble (0,0)!
      if (Math.abs(bcx) === 120 && Math.abs(bcz) === 120) {
        const cornerX = bcx > 0 ? bx0 + 18 : bx1 - 18;
        const cornerZ = bcz > 0 ? bz0 + 18 : bz1 - 18;
        const rotToCenter = Math.atan2(cornerX, cornerZ); // Blender +Y -> glTF -Z faces Shibuya Scramble!
        buildings.push({
          x: cornerX, z: cornerZ, w: 22, d: 22, rotY: rotToCenter,
          kind: 'flagship', scale: 1.0 + rng() * 0.2, district: 'shibuya',
        });
        colliders.push({
          minX: cornerX - 11.5, maxX: cornerX + 11.5,
          minZ: cornerZ - 11.5, maxZ: cornerZ + 11.5,
          maxY: 46, kind: 'building',
        });
      }

      // Fill block with tightly-packed Japanese buildings (3x3 sub-grid slots)
      const cols = 3;
      const rows = 3;
      const cellW = (bx1 - bx0) / cols;
      const cellD = (bz1 - bz0) / rows;
      for (let ix = 0; ix < cols; ix++) {
        for (let iz = 0; iz < rows; iz++) {
          const cx = bx0 + (ix + 0.5) * cellW;
          const cz = bz0 + (iz + 0.5) * cellD;
          // Skip flagship corner slot
          if (Math.abs(bcx) === 120 && Math.abs(bcz) === 120) {
            const cornerX = bcx > 0 ? bx0 + 18 : bx1 - 18;
            const cornerZ = bcz > 0 ? bz0 + 18 : bz1 - 18;
            if (Math.hypot(cx - cornerX, cz - cornerZ) < 34) continue;
          }
          // Skip if under/too close to Shuto Expressway or ramps
          if (blockedByInfra(cx, cz, 15, 15)) continue;
          // Skip some southern lots to keep sweeping ocean bayfront sightline open
          if (z0 === 240 && iz === 2 && rng() < 0.45) {
            trees.push({ x: cx, z: cz, kind: rng() < 0.55 ? 'sakura' : 'ginkgo', scale: 1.0 + rng() * 0.4, rotY: rng() * 6.28 });
            continue;
          }

          const isShinjuku = cx < -60 && cz < -60;
          const isShibuya = Math.hypot(cx, cz) < 220;
          const rVal = rng();
          let kind: BuildingSlot['kind'] = 'midrise';
          let scale = 0.85 + rng() * 0.45;
          let bw = 18;
          let bd = 16;

          if (isShinjuku) {
            kind = rVal < 0.55 ? 'glass' : (rVal < 0.88 ? 'setback' : 'midrise');
            scale = kind === 'midrise' ? 1.05 + rng() * 0.4 : 0.95 + rng() * 0.55;
            bw = kind === 'glass' ? 24 : 22;
            bd = kind === 'glass' ? 24 : 20;
          } else if (isShibuya) {
            kind = rVal < 0.25 ? 'glass' : (rVal < 0.52 ? 'setback' : 'midrise');
            scale = 0.92 + rng() * 0.52;
            bw = kind === 'glass' ? 22 : (kind === 'setback' ? 22 : 18);
            bd = kind === 'glass' ? 22 : (kind === 'setback' ? 18 : 16);
          } else {
            kind = rVal < 0.22 ? 'glass' : (rVal < 0.48 ? 'setback' : 'midrise');
            scale = 0.82 + rng() * 0.42;
            bw = kind === 'midrise' ? 18 : 22;
            bd = kind === 'midrise' ? 16 : 20;
          }

          // Snap rotation to face nearest boulevard
          const distX = Math.min(...ROAD_COORDS.map((rc) => Math.abs(cx - rc)));
          const distZ = Math.min(...ROAD_COORDS.map((rc) => Math.abs(cz - rc)));
          let rotY = 0;
          if (distX < distZ) {
            const nearest = ROAD_COORDS.reduce((a, b) => (Math.abs(cx - a) < Math.abs(cx - b) ? a : b));
            rotY = nearest > cx ? Math.PI * 0.5 : -Math.PI * 0.5;
          } else {
            const nearest = ROAD_COORDS.reduce((a, b) => (Math.abs(cz - a) < Math.abs(cz - b) ? a : b));
            rotY = nearest > cz ? 0 : Math.PI;
          }

          // Exact half-extents respecting 90deg rotation (scaled to max 1.1x footprint for clean spacing)
          const footScale = Math.min(1.08, Math.max(0.88, scale * 0.85));
          const ew = (rotY === 0 || Math.abs(rotY) > 3 ? bw : bd) * footScale;
          const ed = (rotY === 0 || Math.abs(rotY) > 3 ? bd : bw) * footScale;
          const hApprox = kind === 'glass' ? 92 * scale : (kind === 'setback' ? 70 * scale : 28 * scale);

          buildings.push({ x: cx, z: cz, w: ew, d: ed, rotY, kind, scale, district: isShinjuku ? 'shinjuku' : (isShibuya ? 'shibuya' : 'metro') });
          colliders.push({
            minX: cx - ew * 0.52,
            maxX: cx + ew * 0.52,
            minZ: cz - ed * 0.52,
            maxZ: cz + ed * 0.52,
            maxY: hApprox,
            kind: 'building',
          });
        }
      }
    }
  }

  // Framing Vermilion Torii Gates along Sakura Shrine Park Avenue (X=240 north-south & Z=-240 east-west)
  toriiGates.push(
    { x: 240, z: -150, rotY: 0, scale: 1.05 },
    { x: 240, z: -90, rotY: 0, scale: 1.05 },
    { x: 145, z: -240, rotY: Math.PI * 0.5, scale: 1.05 },
    { x: 85, z: -240, rotY: Math.PI * 0.5, scale: 1.05 },
  );

  // Avenue trees along sidewalks (ginkgo on boulevards, sakura near park & bayfront)
  for (const rc of ROAD_COORDS) {
    for (let pos = -390; pos <= 390; pos += 44) {
      // Keep intersections clear
      if (ROAD_COORDS.some((o) => Math.abs(pos - o) < 34)) continue;
      // Bayfront Sakura Promenade along Z=420 south edge
      if (rc === 420) {
        trees.push({ x: pos, z: 441, kind: 'sakura', scale: 1.05 + rng() * 0.35, rotY: rng() * 6.28 });
      } else {
        const isPark = pos < -40 && rc >= 0;
        const kind = isPark ? 'sakura' : 'ginkgo';
        trees.push({ x: rc + 18.2, z: pos, kind, scale: 0.88 + rng() * 0.28, rotY: rng() * 6.28 });
        trees.push({ x: rc - 18.2, z: pos, kind, scale: 0.88 + rng() * 0.28, rotY: rng() * 6.28 });
      }
    }
  }

  // Expressway T-Pier colliders (spaced nicely around the ring, never blocking ground road intersections!)
  for (let i = 0; i < EXPRESSWAY_POINTS.length; i += 4) {
    const p = EXPRESSWAY_POINTS[i];
    if (ROAD_COORDS.some((rc) => Math.abs(p.x - rc) < 18 || Math.abs(p.z - rc) < 18)) continue;
    colliders.push({
      minX: p.x - 2.3, maxX: p.x + 2.3,
      minZ: p.z - 2.3, maxZ: p.z + 2.3,
      maxY: EXPRESSWAY_Y, kind: 'pier',
    });
  }

  // Highway Overhead Gantries
  const gantries: CityLayoutData['gantries'] = [
    { x: 0, y: 0, z: -135, rotY: 0, signIdx: 0 },
    { x: 0, y: 0, z: 145, rotY: 0, signIdx: 2 },
    { x: -135, y: 0, z: 0, rotY: Math.PI * 0.5, signIdx: 1 },
    { x: 135, y: 0, z: 0, rotY: Math.PI * 0.5, signIdx: 3 },
    { x: 330, y: EXPRESSWAY_Y, z: 0, rotY: 0, signIdx: 0 },
    { x: -330, y: EXPRESSWAY_Y, z: 0, rotY: 0, signIdx: 1 },
    { x: 0, y: EXPRESSWAY_Y, z: 330, rotY: Math.PI * 0.5, signIdx: 2 },
    { x: 0, y: EXPRESSWAY_Y, z: -330, rotY: Math.PI * 0.5, signIdx: 3 },
  ];

  // World boundary seawall collider
  colliders.push({ minX: -500, maxX: 500, minZ: BAY_WATER_Z - 3, maxZ: BAY_WATER_Z + 12, maxY: 6, kind: 'seawall' });

  // Speed Traps
  const speedTraps: SpeedTrapSpec[] = [
    { id: 'trap_shibuya', name: 'SHIBUYA STRAIGHT', x: 0, z: -88, rotY: 0, radius: 14, recordKmh: 215 },
    { id: 'trap_bayfront', name: 'BAYSHORE RUN', x: 0, z: 420, rotY: Math.PI * 0.5, radius: 14, recordKmh: 240 },
    { id: 'trap_expressway', name: 'SHUTO C1 FLYOVER', x: 330, z: -80, rotY: 0, radius: 12, recordKmh: 275 },
  ];

  // 3 Forza-style Open-World Racing Events
  const events: RaceEventSpec[] = [
    {
      id: 'shibuya_circuit',
      name: 'SHIBUYA MIDNIGHT CIRCUIT',
      jpName: '渋谷深夜グランプリ',
      type: 'circuit',
      laps: 2,
      accent: '#38bdf8',
      description: '2-Lap high-speed neon street circuit through Shibuya Scramble, Shinjuku Towers & Sakura Ave.',
      waypoints: [
        { x: 0, z: 60 }, { x: 0, z: -120 }, { x: 0, z: -240 },
        { x: -160, z: -240 }, { x: -240, z: -240 }, { x: -240, z: 0 },
        { x: -240, z: 240 }, { x: 0, z: 240 }, { x: 240, z: 240 },
        { x: 240, z: 0 }, { x: 0, z: 0 },
      ],
    },
    {
      id: 'bayshore_sprint',
      name: 'SHUTO BAYSHORE SPRINT',
      jpName: '湾岸スプリント',
      type: 'sprint',
      laps: 1,
      accent: '#f43f5e',
      description: 'Point-to-point flat-out blast from Shibuya Core down Tokyo Bayfront to Sakura Gate.',
      waypoints: [
        { x: -140, z: 0 }, { x: -240, z: 0 }, { x: -240, z: 220 },
        { x: -240, z: 420 }, { x: -40, z: 420 }, { x: 200, z: 420 },
        { x: 420, z: 420 }, { x: 420, z: 180 }, { x: 420, z: -120 },
        { x: 420, z: -240 }, { x: 240, z: -240 }, { x: 240, z: -60 },
      ],
    },
    {
      id: 'sakura_drift',
      name: 'SAKURA TORII DRIFT',
      jpName: '桜鳥居ドリフト',
      type: 'drift',
      laps: 1,
      targetDriftScore: 6500,
      accent: '#f472b6',
      description: 'Chain sideways drifts beneath the glowing vermilion Torii gates to beat 6,500 points!',
      waypoints: [
        { x: 240, z: 80 }, { x: 240, z: -110 }, { x: 240, z: -240 },
        { x: 100, z: -240 }, { x: 0, z: -240 }, { x: 0, z: -100 },
        { x: 0, z: 0 }, { x: 140, z: 0 }, { x: 240, z: 0 },
      ],
    },
  ];

  // Traffic lanes (Japanese LEFT-HAND driving offset!)
  const trafficLanes: TrafficLanePath[] = [];
  const laneOff = 4.6;
  // North-South & East-West arterial loops
  for (const rc of [-240, 0, 240]) {
    // Northbound (x = rc - laneOff, z decreasing)
    trafficLanes.push({
      points: [{ x: rc - laneOff, z: 410 }, { x: rc - laneOff, z: -410 }],
      closed: false,
      speedLimit: 13.5,
    });
    // Southbound (x = rc + laneOff, z increasing)
    trafficLanes.push({
      points: [{ x: rc + laneOff, z: -410 }, { x: rc + laneOff, z: 410 }],
      closed: false,
      speedLimit: 13.5,
    });
    // Eastbound (z = rc - laneOff, x increasing)
    trafficLanes.push({
      points: [{ x: -410, z: rc - laneOff }, { x: 410, z: rc - laneOff }],
      closed: false,
      speedLimit: 13.5,
    });
    // Westbound (z = rc + laneOff, x decreasing)
    trafficLanes.push({
      points: [{ x: 410, z: rc + laneOff }, { x: -410, z: rc + laneOff }],
      closed: false,
      speedLimit: 13.5,
    });
  }
  // Elevated Shuto Expressway fast traffic loop (2 opposite lanes!)
  trafficLanes.push({
    points: EXPRESSWAY_POINTS.map((p) => {
      const len = Math.hypot(p.x, p.z) || 1;
      return { x: p.x - (p.x / len) * 3.8, z: p.z - (p.z / len) * 3.8 };
    }),
    closed: true,
    speedLimit: 24.0,
    elevated: true,
  });
  trafficLanes.push({
    points: EXPRESSWAY_POINTS.slice().reverse().map((p) => {
      const len = Math.hypot(p.x, p.z) || 1;
      return { x: p.x + (p.x / len) * 3.8, z: p.z + (p.z / len) * 3.8 };
    }),
    closed: true,
    speedLimit: 22.0,
    elevated: true,
  });

  // Animated Pedestrian Crowd Loops around Shibuya Scramble & Sidewalks
  const pedestrianLoops: Vec2[][] = [
    // Shibuya Scramble diagonal + perimeter crossing!
    [{ x: -17, z: -17 }, { x: 17, z: 17 }],
    [{ x: 17, z: -17 }, { x: -17, z: 17 }],
    [{ x: -18, z: -18 }, { x: 18, z: -18 }],
    [{ x: 18, z: -18 }, { x: 18, z: 18 }],
    [{ x: 18, z: 18 }, { x: -18, z: 18 }],
    [{ x: -18, z: 18 }, { x: -18, z: -18 }],
    // Busy Shibuya sidewalks extending outward
    [{ x: 17, z: 24 }, { x: 17, z: 190 }],
    [{ x: -17, z: 24 }, { x: -17, z: 190 }],
    [{ x: 17, z: -24 }, { x: 17, z: -190 }],
    [{ x: -17, z: -24 }, { x: -17, z: -190 }],
    [{ x: 24, z: 17 }, { x: 190, z: 17 }],
    [{ x: -24, z: -17 }, { x: -190, z: -17 }],
    // Bayfront promenade stroll
    [{ x: -180, z: 438 }, { x: 180, z: 438 }],
  ];

  cachedLayout = {
    buildings,
    colliders,
    trees,
    toriiGates,
    tokyoTowerPos,
    speedTraps,
    events,
    trafficLanes,
    pedestrianLoops,
    gantries,
  };
  return cachedLayout;
}
