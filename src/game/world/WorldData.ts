import type { DistrictId, Vec3 } from '../../types/game';
import { hash2D } from '../../utils/math';

export interface RoadDef {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
  orientation: 'ns' | 'ew';
}

export interface IntersectionDef {
  id: string;
  x: number;
  z: number;
  size: number;
  isScramble?: boolean;
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  district: DistrictId;
  baseColor: string;
  accentColor: string;
  isGlassTower?: boolean;
  variant: number;
  hasSetback?: boolean;
  hasRoofBeacon?: boolean;
  hasBillboard?: boolean;
  billboardText?: string;
  billboardSub?: string;
  billboardBg?: string;
  billboardFg?: string;
  verticalSign?: string;
  verticalBg?: string;
  verticalFg?: string;
  facing?: 'n' | 's' | 'e' | 'w';
  isKonbini?: boolean;
  isGarage?: boolean;
}

export interface ShopDef {
  id: string;
  name: string;
  jpName: string;
  kind: 'shop' | 'vending' | 'garage' | 'safehouse';
  x: number;
  y: number;
  z: number;
  cost?: number;
  itemId?: string;
  itemName?: string;
  healAmount?: number;
  staminaAmount?: number;
}

export interface MissionNpcDef {
  id: string;
  name: string;
  jpRole: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  jacketColor: string;
  accentColor: string;
  missionIds: string[];
  greeting: string;
}

export interface StreetPropPos {
  x: number;
  z: number;
  yaw?: number;
}

export const ROAD_WIDTH = 16;
export const SIDEWALK_WIDTH = 5;
export const AVENUE_XS = [-100, 0, 100];
export const AVENUE_ZS = [-100, 0, 80];

export const ROADS: RoadDef[] = [];
export const INTERSECTIONS: IntersectionDef[] = [];

for (const rx of AVENUE_XS) {
  const segs: Array<[number, number]> = [
    [-200, -108],
    [-92, -8],
    [8, 72],
  ];
  segs.forEach(([z1, z2], idx) => {
    ROADS.push({
      id: `ns_${rx}_${idx}`,
      x: rx,
      z: (z1 + z2) / 2,
      width: ROAD_WIDTH,
      length: z2 - z1,
      orientation: 'ns',
    });
  });
}

for (const rz of AVENUE_ZS) {
  const segs: Array<[number, number]> = [
    [-190, -108],
    [-92, -8],
    [8, 92],
    [108, 190],
  ];
  segs.forEach(([x1, x2], idx) => {
    ROADS.push({
      id: `ew_${rz}_${idx}`,
      x: (x1 + x2) / 2,
      z: rz,
      width: x2 - x1,
      length: ROAD_WIDTH,
      orientation: 'ew',
    });
  });
}

for (const ix of AVENUE_XS) {
  for (const iz of AVENUE_ZS) {
    INTERSECTIONS.push({
      id: `int_${ix}_${iz}`,
      x: ix,
      z: iz,
      size: ROAD_WIDTH,
      isScramble: ix === 0 && iz === 0,
    });
  }
}

export interface CityBlock {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  district: DistrictId;
}

export const CITY_BLOCKS: CityBlock[] = [
  { minX: -88, maxX: -12, minZ: -88, maxZ: -12, district: 'shibuya' },
  { minX: 12, maxX: 88, minZ: -88, maxZ: -12, district: 'ginza' },
  { minX: -88, maxX: -12, minZ: 12, maxZ: 68, district: 'shibuya' },
  { minX: 12, maxX: 88, minZ: 12, maxZ: 68, district: 'ginza' },
  { minX: -190, maxX: -112, minZ: -88, maxZ: -12, district: 'shinjuku' },
  { minX: -190, maxX: -112, minZ: 12, maxZ: 68, district: 'shinjuku' },
  { minX: 112, maxX: 190, minZ: -88, maxZ: -12, district: 'ginza' },
  { minX: 112, maxX: 190, minZ: 12, maxZ: 68, district: 'ginza' },
  { minX: -88, maxX: -12, minZ: -190, maxZ: -112, district: 'akihabara' },
  { minX: 12, maxX: 88, minZ: -190, maxZ: -112, district: 'akihabara' },
  { minX: -190, maxX: -112, minZ: -190, maxZ: -112, district: 'shinjuku' },
  { minX: 112, maxX: 190, minZ: -190, maxZ: -112, district: 'residential' },
];

// Authentic everyday Japanese commercial signage (realistic printed colors!)
const SIGN_POOL = [
  { text: '渋谷駅', sub: 'SHIBUYA STATION', bg: '#f8fafc', fg: '#166534', v: '渋谷駅前' },
  { text: 'ラーメン', sub: 'RAMEN & GYOZA', bg: '#b91c1c', fg: '#fef3c7', v: '横浜家系' },
  { text: 'ビックカメラ', sub: 'ELECTRONICS · TAX FREE', bg: '#dc2626', fg: '#ffffff', v: '電気館' },
  { text: '銀座三越', sub: 'GINZA DEPARTMENT', bg: '#1e293b', fg: '#f8fafc', v: '銀座本店' },
  { text: 'UNIQLO', sub: '渋谷道玄坂店', bg: '#e11d48', fg: '#ffffff', v: '衣料館' },
  { text: 'TOWER', sub: 'MUSIC & BOOKS', bg: '#facc15', fg: '#b91c1c', v: '音楽書店' },
  { text: '珈琲館', sub: 'ROASTED COFFEE', bg: '#451a03', fg: '#fef3c7', v: '純喫茶室' },
  { text: 'ドラッグ', sub: 'PHARMACY · 薬局', bg: '#0284c7', fg: '#ffffff', v: '処方箋受付' },
  { text: 'カラオケ館', sub: 'KARAOKE', bg: '#1e3a8a', fg: '#ffffff', v: '年中無休' },
  { text: '紀伊國屋', sub: 'BOOKSTORE', bg: '#14532d', fg: '#fefce8', v: '新刊発売' },
];

// Realistic Japanese concrete, tile, limestone, and curtain-wall facade tones!
const BASE_PALETTES: Record<DistrictId, string[]> = {
  shibuya: ['#cfc9be', '#b8bdc2', '#d7d1c6', '#9ea8b2', '#c2bab0'],
  shinjuku: ['#8e9ba6', '#a8b0b8', '#c0c5c9', '#7b8794', '#b4afa7'],
  akihabara: ['#cfcac0', '#d6d2cb', '#b5b8bc', '#c4bbb0', '#aeb5ba'],
  ginza: ['#dedad2', '#e4e0d8', '#c9c6be', '#b7bcc2', '#d2cdc4'],
  residential: ['#dfd7ca', '#e8e2d8', '#c8c3ba', '#cbbca8', '#d4d7d4'],
  odaiba: ['#cfd6db', '#bcc5cd'],
  expressway: ['#9ca3af'],
};

export const BUILDINGS: BuildingDef[] = [];

// Hand-crafted realistic landmark buildings right around Shibuya Scramble Crossing!
BUILDINGS.push(
  {
    id: 'hero_shibuya_nw',
    x: -28,
    z: -28,
    w: 24,
    d: 24,
    h: 50,
    district: 'shibuya',
    baseColor: '#d4d3ce',
    accentColor: '#334155',
    isGlassTower: true,
    variant: 1,
    hasSetback: true,
    hasRoofBeacon: true,
    hasBillboard: true,
    billboardText: 'SHIBUYA 109',
    billboardSub: '渋谷ファッション・スクランブル',
    billboardBg: '#f8fafc',
    billboardFg: '#b91c1c',
    verticalSign: '渋谷センター',
    verticalBg: '#f8fafc',
    verticalFg: '#1e293b',
    facing: 's',
  },
  {
    id: 'hero_shibuya_ne',
    x: 28,
    z: -28,
    w: 24,
    d: 24,
    h: 62,
    district: 'shibuya',
    baseColor: '#9fb2c2',
    accentColor: '#1e3a5f',
    isGlassTower: true,
    variant: 2,
    hasSetback: true,
    hasRoofBeacon: true,
    hasBillboard: true,
    billboardText: 'SCRAMBLE SQ',
    billboardSub: '渋谷スクランブルスクエア',
    billboardBg: '#0f172a',
    billboardFg: '#f8fafc',
    verticalSign: '渋谷展望台',
    verticalBg: '#1e293b',
    verticalFg: '#f8fafc',
    facing: 'w',
  },
  {
    id: 'hero_shibuya_sw_konbini',
    x: -28,
    z: 28,
    w: 22,
    d: 20,
    h: 18,
    district: 'shibuya',
    baseColor: '#d7d3cb',
    accentColor: '#009944',
    variant: 3,
    isKonbini: true,
    hasBillboard: true,
    billboardText: 'FAMILY MART',
    billboardSub: '24H コンビニ · ATM',
    billboardBg: '#f8fafc',
    billboardFg: '#007a3d',
    facing: 'e',
  },
  {
    id: 'hero_shibuya_se_garage',
    x: 28,
    z: 28,
    w: 24,
    d: 22,
    h: 16,
    district: 'ginza',
    baseColor: '#c7c5bf',
    accentColor: '#475569',
    variant: 4,
    isGarage: true,
    hasBillboard: true,
    billboardText: 'TOKYO MOTORS',
    billboardSub: 'JDM SERVICE & SHOWROOM',
    billboardBg: '#1f2937',
    billboardFg: '#f8fafc',
    facing: 'w',
  },
);

// Procedural realistic block fill
let bCounter = 1;
CITY_BLOCKS.forEach((block, blockIdx) => {
  const stepX = block.district === 'residential' ? 24 : 26;
  const stepZ = block.district === 'residential' ? 22 : 25;

  for (let gx = block.minX + 13; gx <= block.maxX - 11; gx += stepX) {
    for (let gz = block.minZ + 13; gz <= block.maxZ - 11; gz += stepZ) {
      if (Math.abs(gx) < 42 && Math.abs(gz) < 42) continue;
      if (gz > -162 && gz < -134) continue;
      if (block.district === 'residential' && gx > 130 && gx < 175 && gz > -140 && gz < -118) continue;

      const r1 = hash2D(gx * 0.13 + blockIdx, gz * 0.17);
      const r2 = hash2D(gx * 0.29, gz * 0.11 + blockIdx);
      if (r1 < 0.08 && Math.abs(gx) > 45) continue;

      const palette = BASE_PALETTES[block.district];
      const baseColor = palette[Math.floor(r2 * palette.length) % palette.length];
      const sign = SIGN_POOL[Math.floor((r1 + r2) * 100) % SIGN_POOL.length];

      let h = 16 + r1 * 34;
      if (block.district === 'shinjuku') h = 30 + r1 * 58;
      else if (block.district === 'shibuya') h = 20 + r1 * 36;
      else if (block.district === 'ginza') h = 22 + r2 * 38;
      else if (block.district === 'akihabara') h = 16 + r1 * 26;
      else if (block.district === 'residential') h = 6.5 + r1 * 6.5;

      const w = block.district === 'residential' ? 12 + r2 * 6 : 16 + r2 * 5;
      const d = block.district === 'residential' ? 12 + r1 * 5 : 15 + r1 * 5;

      const facing: BuildingDef['facing'] =
        gz < 0 ? (r1 > 0.5 ? 's' : 'e') : r2 > 0.5 ? 'n' : 'w';

      const isGlassTower =
        (block.district === 'shinjuku' || block.district === 'ginza') && h > 36 && r2 > 0.35;

      BUILDINGS.push({
        id: `b_${bCounter++}`,
        x: gx,
        z: gz,
        w,
        d,
        h,
        district: block.district,
        baseColor,
        accentColor: sign.bg,
        isGlassTower,
        variant: (bCounter % 7) + 1,
        hasSetback: h > 34 && r2 > 0.35,
        hasRoofBeacon: h > 46,
        hasBillboard: block.district !== 'residential' && r1 > 0.42,
        billboardText: sign.text,
        billboardSub: sign.sub,
        billboardBg: sign.bg,
        billboardFg: sign.fg,
        verticalSign: block.district !== 'residential' && r2 > 0.52 ? sign.v : undefined,
        verticalBg: '#f8fafc',
        verticalFg: '#1f2937',
        facing,
      });
    }
  }
});

export const SHOPS: ShopDef[] = [
  {
    id: 'konbini_shibuya',
    name: 'Family Mart 24H',
    jpName: 'コンビニ・渋谷センター街',
    kind: 'shop',
    x: -14,
    y: 0.08,
    z: 14,
    cost: 650,
    itemId: 'tonkotsu_ramen',
    itemName: 'Hot Tonkotsu Bento',
    healAmount: 55,
    staminaAmount: 40,
  },
  {
    id: 'garage_ginza',
    name: 'Tokyo Motors Garage',
    jpName: '東京モータース・宮下',
    kind: 'garage',
    x: 155,
    y: 0.08,
    z: -41,
  },
  {
    id: 'ramen_shinjuku',
    name: 'Dogenzaka Ramen',
    jpName: '道玄坂ラーメン',
    kind: 'shop',
    x: -133,
    y: 0.08,
    z: -26,
    cost: 950,
    itemId: 'rich_ramen',
    itemName: 'Special Char-Siu Ramen',
    healAmount: 100,
    staminaAmount: 65,
  },
  {
    id: 'vending_crossing',
    name: 'Street Vending Machine',
    jpName: '自動販売機',
    kind: 'vending',
    x: 16,
    y: 0.08,
    z: 10,
    cost: 160,
    itemId: 'boss_coffee',
    itemName: 'Tokyo Canned Coffee',
    healAmount: 12,
    staminaAmount: 75,
  },
  {
    id: 'vending_akiba',
    name: 'Drink Dispenser',
    jpName: '飲料自販機',
    kind: 'vending',
    x: 26,
    y: 0.08,
    z: -178,
    cost: 240,
    itemId: 'neon_soda',
    itemName: 'Green Tea Bottle',
    healAmount: 20,
    staminaAmount: 100,
  },
  {
    id: 'vending_odaiba',
    name: 'Harbor Drink Kiosk',
    jpName: '湾岸キオスク',
    kind: 'vending',
    x: -22,
    y: 0.14,
    z: 520,
    cost: 180,
    itemId: 'sports_water',
    itemName: 'Pocari Bay Drink',
    healAmount: 18,
    staminaAmount: 85,
  },
  {
    id: 'safehouse_shibuya',
    name: 'Sakuragaoka Terrace Apt.',
    jpName: 'セーフハウス',
    kind: 'safehouse',
    x: 290,
    y: 0.08,
    z: 141,
    cost: 120000,
  },
];

export const MISSION_NPCS: MissionNpcDef[] = [
  {
    id: 'npc_kenji',
    name: 'Kenji Sato',
    jpRole: 'ストリート整備士',
    x: 9,
    y: 0.08,
    z: 8,
    yaw: Math.PI * 0.75,
    jacketColor: '#334155',
    accentColor: '#cbd5e1',
    missionIds: ['m1_neon_arrival', 'm2_scramble_drift'],
    greeting: 'Welcome to real Shibuya Scramble Crossing! Grab the sports car beside you and cruise Dogenzaka or Meiji Street.',
  },
  {
    id: 'npc_yuki',
    name: 'Yuki Tanaka',
    jpRole: '宇田川クーリエ',
    x: 24,
    y: 0.08,
    z: -180,
    yaw: 0,
    jacketColor: '#475569',
    accentColor: '#e2e8f0',
    missionIds: ['m3_akiba_delivery'],
    greeting: 'Priority package headed past Shibuya 109 down to Dogenzaka. Keep it clean.',
  },
  {
    id: 'npc_haruka',
    name: 'Haruka Mori',
    jpRole: '東京湾ダイバー',
    x: -10,
    y: 0.14,
    z: 520,
    yaw: Math.PI,
    jacketColor: '#0369a1',
    accentColor: '#f8fafc',
    missionIds: ['m4_harbor_depths'],
    greeting: 'Three salvage beacons went down near the Tokyo Bay pier. Dive underwater (C) to recover them!',
  },
  {
    id: 'npc_takahashi',
    name: 'Mr. Takahashi',
    jpRole: 'タクシー配車係',
    x: -130,
    y: 0.08,
    z: -24,
    yaw: Math.PI * 0.5,
    jacketColor: '#3f3f46',
    accentColor: '#f5b800',
    missionIds: ['m5_tokyo_fare'],
    greeting: 'VIP rider outside Shibuya 109 needs a ride south to Tokyo Bay Waterfront.',
  },
];

export const STREETLIGHTS: StreetPropPos[] = [];
for (const rx of AVENUE_XS) {
  for (let z = -170; z <= 68; z += 34) {
    if (Math.abs(z) < 13 || Math.abs(z + 100) < 13) continue;
    STREETLIGHTS.push({ x: rx - 9.4, z, yaw: 0 });
    STREETLIGHTS.push({ x: rx + 9.4, z, yaw: Math.PI });
  }
}
for (let x = -165; x <= 165; x += 33) {
  if (Math.abs(x) < 13 || Math.abs(x - 100) < 13 || Math.abs(x + 100) < 13) continue;
  STREETLIGHTS.push({ x, z: 91.5, yaw: -Math.PI / 2 });
}

export const TREES: Array<StreetPropPos & { kind: 'sakura' | 'green' | 'ginkgo' }> = [];
for (let x = -150; x <= 150; x += 26) {
  if (Math.abs(x) < 14) continue;
  TREES.push({ x, z: 95, kind: Math.abs(x) % 52 === 0 ? 'sakura' : 'green' });
}
const parkCoords: Array<[number, number]> = [
  [136, -124],
  [148, -121],
  [160, -125],
  [140, -136],
  [156, -135],
  [168, -130],
];
parkCoords.forEach(([x, z], idx) => TREES.push({ x, z, kind: idx % 2 === 0 ? 'sakura' : 'green' }));
for (const z of [-65, -35, 35, 58]) {
  TREES.push({ x: -11.4, z, kind: 'green' });
  TREES.push({ x: 11.4, z, kind: 'ginkgo' });
}

export const INITIAL_PLAYER_SPAWN: Vec3 = { x: 2, y: 1.2, z: 4 };

export const INITIAL_WORLD_VEHICLES = [
  { id: 'veh_gtr_shibuya', specId: 'kurogane_gtr', x: -5, y: 0.72, z: 1.5, yaw: Math.PI * 0.5 },
  { id: 'veh_taxi_shibuya', specId: 'crown_taxi', x: 18, y: 0.72, z: 2.5, yaw: -Math.PI * 0.5 },
  { id: 'veh_kei_109', specId: 'akiba_kei', x: -134, y: 0.72, z: -26, yaw: 0 },
  { id: 'veh_gt_meiji', specId: 'shinjuku_gt', x: 159, y: 0.72, z: -41, yaw: Math.PI },
  { id: 'veh_suv_bay', specId: 'harbor_suv', x: -18, y: 0.72, z: 514, yaw: Math.PI * 0.5 },
  { id: 'veh_police_station', specId: 'mpd_cruiser', x: 293, y: 0.72, z: 141, yaw: Math.PI },
];
