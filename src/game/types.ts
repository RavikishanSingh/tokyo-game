export type WeatherPresetId = 'midnight_rain' | 'golden_hour' | 'clear_day' | 'typhoon';
export type CarId = 'kitsune_gtr' | 'akatsuki_rx' | 'hayabusa_v10';
export type CameraMode = 'chase_near' | 'chase_far' | 'hood' | 'orbit';
export type GraphicsPreset = 'ultra' | 'high' | 'balanced';
export type GamePhase = 'loading' | 'title' | 'playing' | 'paused' | 'race_finish';
export type RaceEventId = 'shibuya_circuit' | 'bayshore_sprint' | 'sakura_drift';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  modelFile: string;
  defaultColor: string;
  accentColor: string;
  engineType: 'twinturbo_i6' | 'rotary' | 'v10_na';
  mass: number;
  maxPower: number; // N at wheel base peak
  maxSpeedKmh: number;
  redlineRpm: number;
  idleRpm: number;
  gears: number[]; // speed ratios
  finalDrive: number;
  wheelRadius: number;
  wheelbase: number;
  trackFront: number;
  trackRear: number;
  frontZ: number; // negative = forward (-Z)
  rearZ: number;
  gripFront: number;
  gripRear: number;
  driftFactor: number;
  brakeForce: number;
  stats: { speed: number; accel: number; handling: number; drift: number };
}

export const CAR_SPECS: Record<CarId, CarSpec> = {
  kitsune_gtr: {
    id: 'kitsune_gtr',
    name: 'KITSUNE GT-R',
    subtitle: 'TWIN-TURBO AWD COUPE · 620 PS',
    modelFile: '/game/models/car_kitsune_gtr.glb',
    defaultColor: '#1b6ef3',
    accentColor: '#38bdf8',
    engineType: 'twinturbo_i6',
    mass: 1580,
    maxPower: 13800,
    maxSpeedKmh: 318,
    redlineRpm: 7600,
    idleRpm: 950,
    gears: [3.4, 2.25, 1.58, 1.18, 0.92, 0.74],
    finalDrive: 3.7,
    wheelRadius: 0.355,
    wheelbase: 2.78,
    trackFront: 1.96,
    trackRear: 2.02,
    frontZ: -1.39,
    rearZ: 1.39,
    gripFront: 1.24,
    gripRear: 1.20,
    driftFactor: 0.88,
    brakeForce: 21500,
    stats: { speed: 8.9, accel: 9.2, handling: 9.0, drift: 8.6 },
  },
  akatsuki_rx: {
    id: 'akatsuki_rx',
    name: 'AKATSUKI RX-7',
    subtitle: 'APEX ROTARY RWD · 460 PS',
    modelFile: '/game/models/car_akatsuki_rx.glb',
    defaultColor: '#cf1726',
    accentColor: '#f59e0b',
    engineType: 'rotary',
    mass: 1290,
    maxPower: 11200,
    maxSpeedKmh: 294,
    redlineRpm: 9000,
    idleRpm: 1150,
    gears: [3.5, 2.18, 1.48, 1.12, 0.88, 0.72],
    finalDrive: 4.1,
    wheelRadius: 0.34,
    wheelbase: 2.66,
    trackFront: 1.88,
    trackRear: 1.94,
    frontZ: -1.33,
    rearZ: 1.33,
    gripFront: 1.20,
    gripRear: 1.06,
    driftFactor: 1.05,
    brakeForce: 18500,
    stats: { speed: 8.2, accel: 8.5, handling: 9.4, drift: 9.8 },
  },
  hayabusa_v10: {
    id: 'hayabusa_v10',
    name: 'HAYABUSA V10',
    subtitle: 'MID-ENGINE HYPERCAR · 780 PS',
    modelFile: '/game/models/car_hayabusa_v10.glb',
    defaultColor: '#e8edf5',
    accentColor: '#22d3ee',
    engineType: 'v10_na',
    mass: 1380,
    maxPower: 16200,
    maxSpeedKmh: 356,
    redlineRpm: 8800,
    idleRpm: 1050,
    gears: [3.2, 2.22, 1.62, 1.24, 0.99, 0.82, 0.69],
    finalDrive: 3.45,
    wheelRadius: 0.355,
    wheelbase: 2.74,
    trackFront: 2.00,
    trackRear: 2.08,
    frontZ: -1.42,
    rearZ: 1.32,
    gripFront: 1.32,
    gripRear: 1.28,
    driftFactor: 0.82,
    brakeForce: 24500,
    stats: { speed: 9.9, accel: 9.8, handling: 9.6, drift: 8.2 },
  },
};

export const PAINT_SWATCHES = [
  { name: 'Bayside Blue', hex: '#0e52c2' },
  { name: 'Rising Crimson', hex: '#cf1726' },
  { name: 'Pearl White', hex: '#e8edf5' },
  { name: 'Midnight Purple', hex: '#43196e' },
  { name: 'Sakura Rose', hex: '#df5589' },
  { name: 'Sunburst Gold', hex: '#e6a018' },
  { name: 'Stealth Graphite', hex: '#232833' },
  { name: 'Shuto Cyan', hex: '#0b93b8' },
];

export interface WeatherPresetConfig {
  id: WeatherPresetId;
  label: string;
  jpLabel: string;
  sunElevation: number; // degrees
  sunAzimuth: number; // degrees
  wetness: number; // 0..1
  rainIntensity: number; // 0..1
  cloudCoverage: number; // 0..1
  fogDensity: number;
  fogColor: string;
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  sunIntensity: number;
  ambientIntensity: number;
  headlightsOn: boolean;
  neonBoost: number;
  exposure: number;
  bloomStrength: number;
  lightning: boolean;
}

export const WEATHER_PRESETS: Record<WeatherPresetId, WeatherPresetConfig> = {
  midnight_rain: {
    id: 'midnight_rain',
    label: 'Midnight Rain',
    jpLabel: '深夜の雨',
    sunElevation: -14,
    sunAzimuth: 225,
    wetness: 0.90,
    rainIntensity: 0.58,
    cloudCoverage: 0.68,
    fogDensity: 0.0020,
    fogColor: '#0c1428',
    skyTop: '#050916',
    skyHorizon: '#282652',
    sunColor: '#8cb0f8',
    sunIntensity: 1.15,
    ambientIntensity: 1.05,
    headlightsOn: true,
    neonBoost: 1.45,
    exposure: 1.12,
    bloomStrength: 0.22,
    lightning: false,
  },
  golden_hour: {
    id: 'golden_hour',
    label: 'Golden Hour',
    jpLabel: '夕暮れ',
    sunElevation: 11,
    sunAzimuth: 252,
    wetness: 0.28,
    rainIntensity: 0.0,
    cloudCoverage: 0.44,
    fogDensity: 0.0012,
    fogColor: '#cc866e',
    skyTop: '#2c487d',
    skyHorizon: '#f5a064',
    sunColor: '#ffc07a',
    sunIntensity: 2.8,
    ambientIntensity: 1.12,
    headlightsOn: true,
    neonBoost: 0.42,
    exposure: 0.98,
    bloomStrength: 0.14,
    lightning: false,
  },
  clear_day: {
    id: 'clear_day',
    label: 'Tokyo Morning',
    jpLabel: '晴天',
    sunElevation: 44,
    sunAzimuth: 138,
    wetness: 0.0,
    rainIntensity: 0.0,
    cloudCoverage: 0.34,
    fogDensity: 0.00065,
    fogColor: '#bfd4e8',
    skyTop: '#246ec2',
    skyHorizon: '#bfd9f2',
    sunColor: '#fff7e8',
    sunIntensity: 3.0,
    ambientIntensity: 1.18,
    headlightsOn: false,
    neonBoost: 0.08,
    exposure: 0.95,
    bloomStrength: 0.06,
    lightning: false,
  },
  typhoon: {
    id: 'typhoon',
    label: 'Typhoon Storm',
    jpLabel: '台風',
    sunElevation: -8,
    sunAzimuth: 210,
    wetness: 1.0,
    rainIntensity: 0.95,
    cloudCoverage: 0.92,
    fogDensity: 0.0032,
    fogColor: '#0c121e',
    skyTop: '#04070e',
    skyHorizon: '#1d273c',
    sunColor: '#9ab4dc',
    sunIntensity: 0.85,
    ambientIntensity: 0.88,
    headlightsOn: true,
    neonBoost: 1.65,
    exposure: 1.10,
    bloomStrength: 0.28,
    lightning: true,
  },
};

export interface Vec2 {
  x: number;
  z: number;
}

export interface RaceEventSpec {
  id: RaceEventId;
  name: string;
  jpName: string;
  type: 'circuit' | 'sprint' | 'drift';
  laps: number;
  targetDriftScore?: number;
  accent: string;
  waypoints: Vec2[]; // Closed loop for circuit, open path for sprint/drift
  description: string;
}

export interface SkillToast {
  id: number;
  label: string;
  points: number;
}

export interface RaceResult {
  eventId: RaceEventId;
  eventName: string;
  position: number;
  totalRacers: number;
  timeSec: number;
  driftScore: number;
  won: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  loadingProgress: number;
  loadingLabel: string;
  backend: 'WebGPU' | 'WebGL2';
  fps: number;
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // -1 = R, 0 = N, 1..7
  manualMode: boolean;
  nitro: number; // 0..1
  nitroActive: boolean;
  isDrifting: boolean;
  handbrake: boolean;
  headlightsOn: boolean;
  carId: CarId;
  carColor: string;
  weatherId: WeatherPresetId;
  cameraMode: CameraMode;
  graphicsPreset: GraphicsPreset;
  muted: boolean;
  district: string;
  jpDistrict: string;
  headingDeg: number;
  playerX: number;
  playerZ: number;
  playerY: number;
  // Scoring
  totalScore: number;
  comboPoints: number;
  comboMult: number;
  comboLabel: string;
  comboTimer: number; // 0..1
  speedTrapFlash: { name: string; speedKmh: number; record: number } | null;
  // Active Race
  activeRace: {
    eventId: RaceEventId;
    name: string;
    type: 'circuit' | 'sprint' | 'drift';
    lap: number;
    totalLaps: number;
    checkpoint: number;
    totalCheckpoints: number;
    position: number;
    totalRacers: number;
    elapsedSec: number;
    countdown: number; // >0 before GO
    driftScore: number;
    targetDriftScore?: number;
    nextCheckpointDist: number;
  } | null;
  nearbyEvent: { id: RaceEventId; name: string; jpName: string; type: string; dist: number } | null;
  lastRaceResult: RaceResult | null;
}
