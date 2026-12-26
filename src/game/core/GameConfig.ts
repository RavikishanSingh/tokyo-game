import type { DistrictId, GameSettings, GraphicsQuality, KeyBindings } from '../../types/game';

export const GAME_TITLE = 'TOKYO: OPEN WORLD';
export const GAME_JP_TITLE = '東京オープンワールド';
export const SAVE_VERSION = 1;
export const CHUNK_SIZE = 80;
export const WATER_LEVEL = -0.35;
export const WORLD_MIN_X = -1050;
export const WORLD_MAX_X = 1050;
export const WORLD_MIN_Z = -750;
export const WORLD_MAX_Z = 750;

export const DEFAULT_KEYBINDS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  crouch: 'KeyC',
  interact: 'KeyE',
  exitVehicle: 'KeyF',
  camera: 'KeyV',
  flashlight: 'KeyG',
  map: 'KeyM',
  inventory: 'Tab',
  horn: 'KeyH',
  headlights: 'KeyL',
  resetVehicle: 'KeyR',
};

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'high',
  timeSpeed: 0.25, // gentle natural daylight progression
  peacefulMode: false,
  showPerfMonitor: false,
  bloom: true,
  godRays: true,
  motionBlur: true,
  planarReflections: true,
  cascadedShadows: true,
  realtimeReflections: true,
  buildingStyle: 'crisp4k',
  invertY: false,
  mouseSensitivity: 0.0028,
  masterVolume: 0.72,
  sfxVolume: 0.8,
  ambientVolume: 0.45,
  musicVolume: 0.22,
  keybinds: DEFAULT_KEYBINDS,
};

export const GRAPHICS_PRESETS: Record<
  GraphicsQuality,
  {
    dpr: [number, number];
    shadows: boolean;
    shadowMapSize: number;
    rainCount: number;
    drawDistance: number;
    pedestrianCount: number;
  }
> = {
  low: {
    dpr: [0.75, 1],
    shadows: false,
    shadowMapSize: 512,
    rainCount: 350,
    drawDistance: 240,
    pedestrianCount: 16,
  },
  medium: {
    dpr: [1, 1.25],
    shadows: true,
    shadowMapSize: 1024,
    rainCount: 700,
    drawDistance: 950,
    pedestrianCount: 24,
  },
  high: {
    dpr: [1, 1.75],
    shadows: true,
    shadowMapSize: 2048,
    rainCount: 1100,
    drawDistance: 1200,
    pedestrianCount: 30,
  },
  ultra: {
    dpr: [1.5, 2],
    shadows: true,
    shadowMapSize: 2048,
    rainCount: 1800,
    drawDistance: 1400,
    pedestrianCount: 32,
  },
};

export interface DistrictMeta {
  id: DistrictId;
  name: string;
  jpName: string;
  subtitle: string;
  accent: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export const DISTRICTS: DistrictMeta[] = [
  {
    id: 'shibuya',
    name: 'Shibuya Crossing',
    jpName: '渋谷スクランブル交差点',
    subtitle: 'Real OSM Center · Scramble & Center-gai',
    accent: '#16a34a',
    bounds: { minX: -120, maxX: 140, minZ: -110, maxZ: 130 },
  },
  {
    id: 'shinjuku',
    name: 'Dogenzaka / SHIBUYA109',
    jpName: '道玄坂・109周辺',
    subtitle: 'Real Shibuya West Commercial',
    accent: '#2563eb',
    bounds: { minX: -520, maxX: -120, minZ: -440, maxZ: 515 },
  },
  {
    id: 'akihabara',
    name: 'Udagawa / Jinnan',
    jpName: '宇田川町・神南',
    subtitle: 'Tower Records & Park Ave',
    accent: '#dc2626',
    bounds: { minX: -120, maxX: 140, minZ: -440, maxZ: -110 },
  },
  {
    id: 'ginza',
    name: 'Meiji-dori / Aoyama',
    jpName: '明治通り・青山方面',
    subtitle: 'Miyashita Park & Shibuya Cross Tower',
    accent: '#d97706',
    bounds: { minX: 140, maxX: 520, minZ: -110, maxZ: 515 },
  },
  {
    id: 'residential',
    name: 'Miyashita & Harajuku Edge',
    jpName: '宮下パーク・神宮前',
    subtitle: 'Parks & Rail Viaduct',
    accent: '#059669',
    bounds: { minX: 140, maxX: 520, minZ: -440, maxZ: -110 },
  },
  {
    id: 'expressway',
    name: 'Cerulean / Sakuragaoka',
    jpName: '桜丘・セルリアンタワー',
    subtitle: 'High-Rise Towers & Expressway',
    accent: '#ea580c',
    bounds: { minX: -120, maxX: 140, minZ: 130, maxZ: 515 },
  },
  {
    id: 'odaiba',
    name: 'Tokyo Bay / Waterfront',
    jpName: '東京湾・お台場海浜',
    subtitle: 'Beach Ramp, Pier & Swim Zone',
    accent: '#0284c7',
    bounds: { minX: -520, maxX: 520, minZ: 515, maxZ: 660 },
  },
];
