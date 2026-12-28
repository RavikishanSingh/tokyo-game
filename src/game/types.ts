export type WeatherPresetId =
  | 'clear_day'
  | 'golden_hour'
  | 'mist'
  | 'fog'
  | 'drizzle'
  | 'light_rain'
  | 'heavy_rain'
  | 'thunderstorm';
export type CarId =
  | 'kitsune_gtr'
  | 'akatsuki_rx'
  | 'hayabusa_v10'
  | 'nismo_gtr'
  | 'street_spec'
  | 'porsche_911'
  | 'corvette_c7'
  | 'mustang_gt'
  | 'audi_r8';
export type CameraMode = 'chase_near' | 'chase_far' | 'hood' | 'orbit' | 'cinematic';
export type GraphicsPreset = 'ultra' | 'high' | 'balanced';
export type GamePhase = 'loading' | 'title' | 'playing' | 'paused' | 'race_finish';
export type RaceEventId = 'shibuya_circuit' | 'bayshore_sprint' | 'sakura_drift' | 'tokyo_outer_loop';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  modelFile: string;
  modelYawOffset?: number;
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
    name: 'DESI NIGHT GT-R',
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
    name: 'CRIMSON RX-7',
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
    name: 'FALCON V10',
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
  nismo_gtr: {
    id: 'nismo_gtr',
    name: 'NISSAN SKYLINE GT-R',
    subtitle: 'TRACK-SPEC TWIN-TURBO AWD · 600 PS',
    modelFile: '/assets/models/nissan-gtr.glb',
    modelYawOffset: Math.PI,
    defaultColor: '#c72a31',
    accentColor: '#ff5a53',
    engineType: 'twinturbo_i6',
    mass: 1730,
    maxPower: 13900,
    maxSpeedKmh: 320,
    redlineRpm: 7200,
    idleRpm: 900,
    gears: [3.4, 2.3, 1.6, 1.2, 0.92, 0.74],
    finalDrive: 3.7,
    wheelRadius: 0.36,
    wheelbase: 2.78,
    trackFront: 1.93,
    trackRear: 1.90,
    frontZ: -1.39,
    rearZ: 1.39,
    gripFront: 1.25,
    gripRear: 1.22,
    driftFactor: 0.86,
    brakeForce: 22400,
    stats: { speed: 9.0, accel: 9.1, handling: 9.2, drift: 8.7 },
  },
  street_spec: {
    id: 'street_spec',
    name: 'STREET SPEC',
    subtitle: 'NIGHT RUN CUSTOM · RWD',
    modelFile: '/assets/models/street-spec.glb',
    defaultColor: '#e6e4de',
    accentColor: '#ff715f',
    engineType: 'twinturbo_i6',
    mass: 1510,
    maxPower: 12700,
    maxSpeedKmh: 305,
    redlineRpm: 7400,
    idleRpm: 900,
    gears: [3.3, 2.2, 1.55, 1.16, 0.91, 0.73],
    finalDrive: 3.8,
    wheelRadius: 0.35,
    wheelbase: 2.72,
    trackFront: 1.9,
    trackRear: 1.94,
    frontZ: -1.38,
    rearZ: 1.38,
    gripFront: 1.18,
    gripRear: 1.08,
    driftFactor: 0.99,
    brakeForce: 20500,
    stats: { speed: 8.6, accel: 8.7, handling: 9.0, drift: 9.4 },
  },
  porsche_911: {
    id: 'porsche_911',
    name: '911 GT3',
    subtitle: 'GT3 FLAT-SIX RWD · 502 PS',
    modelFile: '/assets/models/porsche-911-gt3.glb',
    modelYawOffset: Math.PI,
    defaultColor: '#dedbd3',
    accentColor: '#f3bd4f',
    engineType: 'twinturbo_i6',
    mass: 1435,
    maxPower: 12500,
    maxSpeedKmh: 318,
    redlineRpm: 9000,
    idleRpm: 950,
    gears: [3.7, 2.4, 1.7, 1.3, 1.0, 0.82],
    finalDrive: 3.6,
    wheelRadius: 0.36,
    wheelbase: 2.46,
    trackFront: 1.94,
    trackRear: 1.9,
    frontZ: -1.23,
    rearZ: 1.23,
    gripFront: 1.28,
    gripRear: 1.22,
    driftFactor: 0.87,
    brakeForce: 21800,
    stats: { speed: 9.3, accel: 9.4, handling: 9.8, drift: 8.4 },
  },
  corvette_c7: {
    id: 'corvette_c7',
    name: 'CORVETTE C7',
    subtitle: 'STINGRAY V8 RWD · 495 PS',
    modelFile: '/assets/models/corvette-c7.glb',
    modelYawOffset: Math.PI,
    defaultColor: '#2e6393',
    accentColor: '#75b8ee',
    engineType: 'v10_na',
    mass: 1510,
    maxPower: 13200,
    maxSpeedKmh: 305,
    redlineRpm: 6600,
    idleRpm: 760,
    gears: [3.0, 2.1, 1.6, 1.25, 1.0, 0.78, 0.62],
    finalDrive: 3.4,
    wheelRadius: 0.355,
    wheelbase: 2.71,
    trackFront: 1.6,
    trackRear: 1.58,
    frontZ: -1.35,
    rearZ: 1.35,
    gripFront: 1.17,
    gripRear: 1.12,
    driftFactor: 0.94,
    brakeForce: 21000,
    stats: { speed: 8.8, accel: 8.9, handling: 9.1, drift: 9.0 },
  },
  mustang_gt: {
    id: 'mustang_gt',
    name: 'MUSTANG GT',
    subtitle: 'AMERICAN V8 RWD · 450 PS',
    modelFile: '/assets/models/mustang-gt.glb',
    defaultColor: '#a74437',
    accentColor: '#f28a68',
    engineType: 'v10_na',
    mass: 1700,
    maxPower: 11800,
    maxSpeedKmh: 285,
    redlineRpm: 7000,
    idleRpm: 750,
    gears: [3.0, 2.1, 1.55, 1.15, 0.9, 0.73],
    finalDrive: 3.55,
    wheelRadius: 0.36,
    wheelbase: 2.72,
    trackFront: 1.62,
    trackRear: 1.64,
    frontZ: -1.36,
    rearZ: 1.36,
    gripFront: 1.12,
    gripRear: 1.03,
    driftFactor: 1.05,
    brakeForce: 20200,
    stats: { speed: 8.3, accel: 8.4, handling: 8.1, drift: 9.6 },
  },
  audi_r8: {
    id: 'audi_r8',
    name: 'AUDI R8 V10',
    subtitle: 'MID-ENGINE QUATTRO · 562 PS',
    modelFile: '/assets/models/r8.fbx',
    modelYawOffset: Math.PI,
    defaultColor: '#8c999c',
    accentColor: '#c6e5e8',
    engineType: 'v10_na',
    mass: 1595,
    maxPower: 13900,
    maxSpeedKmh: 320,
    redlineRpm: 8700,
    idleRpm: 950,
    gears: [3.1, 2.15, 1.57, 1.22, 0.98, 0.8, 0.67],
    finalDrive: 3.44,
    wheelRadius: 0.35,
    wheelbase: 2.65,
    trackFront: 1.64,
    trackRear: 1.6,
    frontZ: -1.32,
    rearZ: 1.32,
    gripFront: 1.27,
    gripRear: 1.24,
    driftFactor: 0.86,
    brakeForce: 22000,
    stats: { speed: 9.1, accel: 9.2, handling: 9.4, drift: 8.3 },
  },
};

export const PAINT_SWATCHES = [
  { name: 'Bayside Blue', hex: '#0e52c2' },
  { name: 'Rising Crimson', hex: '#cf1726' },
  { name: 'Pearl White', hex: '#e8edf5' },
  { name: 'Midnight Purple', hex: '#43196e' },
  { name: 'Gulabi Pink', hex: '#df5589' },
  { name: 'Sunburst Gold', hex: '#e6a018' },
  { name: 'Stealth Graphite', hex: '#232833' },
  { name: 'Tokyo Cyan', hex: '#0b93b8' },
];

export interface WeatherPresetConfig {
  id: WeatherPresetId;
  label: string;
  hiLabel: string;
  sunElevation: number; // degrees
  sunAzimuth: number; // degrees
  wetness: number; // 0..1 target road wetness
  rainIntensity: number; // 0..1
  cloudCoverage: number; // 0..1
  windSpeed: number; // m/s sustained crosswind/foliage breeze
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

export const WEATHER_ORDER: WeatherPresetId[] = [
  'light_rain',
  'heavy_rain',
  'drizzle',
  'thunderstorm',
  'fog',
  'mist',
  'golden_hour',
  'clear_day',
];

export const WEATHER_PRESETS: Record<WeatherPresetId, WeatherPresetConfig> = {
  clear_day: {
    id: 'clear_day',
    label: 'Clear Skies',
    hiLabel: 'साफ़ आसमान',
    sunElevation: 46,
    sunAzimuth: 138,
    wetness: 0.0,
    rainIntensity: 0.0,
    cloudCoverage: 0.24,
    windSpeed: 2.2,
    fogDensity: 0.00058,
    fogColor: '#c2d7ec',
    skyTop: '#246ec2',
    skyHorizon: '#c0dbf4',
    sunColor: '#fff7e8',
    sunIntensity: 3.1,
    ambientIntensity: 1.18,
    headlightsOn: false,
    neonBoost: 0.06,
    exposure: 0.94,
    bloomStrength: 0.05,
    lightning: false,
  },
  golden_hour: {
    id: 'golden_hour',
    label: 'Golden Hour',
    hiLabel: 'सुनहरा समय',
    sunElevation: 11,
    sunAzimuth: 252,
    wetness: 0.22,
    rainIntensity: 0.0,
    cloudCoverage: 0.42,
    windSpeed: 3.4,
    fogDensity: 0.0012,
    fogColor: '#c68268',
    skyTop: '#2c487d',
    skyHorizon: '#f29b60',
    sunColor: '#ffbe76',
    sunIntensity: 2.75,
    ambientIntensity: 1.10,
    headlightsOn: true,
    neonBoost: 0.44,
    exposure: 0.98,
    bloomStrength: 0.13,
    lightning: false,
  },
  mist: {
    id: 'mist',
    label: 'Neon Mist',
    hiLabel: 'नीली धुंध',
    sunElevation: 6,
    sunAzimuth: 115,
    wetness: 0.46,
    rainIntensity: 0.0,
    cloudCoverage: 0.58,
    windSpeed: 1.4,
    fogDensity: 0.0031,
    fogColor: '#36415c',
    skyTop: '#162038',
    skyHorizon: '#586888',
    sunColor: '#d8c8b8',
    sunIntensity: 1.35,
    ambientIntensity: 1.04,
    headlightsOn: true,
    neonBoost: 1.05,
    exposure: 1.04,
    bloomStrength: 0.19,
    lightning: false,
  },
  fog: {
    id: 'fog',
    label: 'Dense Fog',
    hiLabel: 'घना कोहरा',
    sunElevation: -4,
    sunAzimuth: 215,
    wetness: 0.55,
    rainIntensity: 0.0,
    cloudCoverage: 0.88,
    windSpeed: 1.1,
    fogDensity: 0.0052,
    fogColor: '#1b2234',
    skyTop: '#0d1322',
    skyHorizon: '#2a3348',
    sunColor: '#9fb0cf',
    sunIntensity: 0.72,
    ambientIntensity: 0.92,
    headlightsOn: true,
    neonBoost: 1.32,
    exposure: 1.08,
    bloomStrength: 0.22,
    lightning: false,
  },
  drizzle: {
    id: 'drizzle',
    label: 'Drizzle',
    hiLabel: 'हल्की फुहार',
    sunElevation: -12,
    sunAzimuth: 230,
    wetness: 0.68,
    rainIntensity: 0.24,
    cloudCoverage: 0.66,
    windSpeed: 3.6,
    fogDensity: 0.0022,
    fogColor: '#0e162a',
    skyTop: '#060a18',
    skyHorizon: '#27294f',
    sunColor: '#8eb2f2',
    sunIntensity: 1.18,
    ambientIntensity: 1.06,
    headlightsOn: true,
    neonBoost: 1.35,
    exposure: 1.11,
    bloomStrength: 0.19,
    lightning: false,
  },
  light_rain: {
    id: 'light_rain',
    label: 'Light Rain',
    hiLabel: 'हल्की बारिश',
    sunElevation: -14,
    sunAzimuth: 225,
    wetness: 0.88,
    rainIntensity: 0.52,
    cloudCoverage: 0.70,
    windSpeed: 5.2,
    fogDensity: 0.0020,
    fogColor: '#0c1428',
    skyTop: '#050916',
    skyHorizon: '#282652',
    sunColor: '#8cb0f8',
    sunIntensity: 1.15,
    ambientIntensity: 1.05,
    headlightsOn: true,
    neonBoost: 1.42,
    exposure: 1.12,
    bloomStrength: 0.21,
    lightning: false,
  },
  heavy_rain: {
    id: 'heavy_rain',
    label: 'Heavy Rain',
    hiLabel: 'तेज़ बारिश',
    sunElevation: -10,
    sunAzimuth: 215,
    wetness: 1.0,
    rainIntensity: 0.82,
    cloudCoverage: 0.88,
    windSpeed: 9.4,
    fogDensity: 0.0031,
    fogColor: '#0b1120',
    skyTop: '#040710',
    skyHorizon: '#1d2740',
    sunColor: '#8da8d4',
    sunIntensity: 0.92,
    ambientIntensity: 0.92,
    headlightsOn: true,
    neonBoost: 1.54,
    exposure: 1.10,
    bloomStrength: 0.24,
    lightning: false,
  },
  thunderstorm: {
    id: 'thunderstorm',
    label: 'Thunderstorm',
    hiLabel: 'आंधी-तूफ़ान',
    sunElevation: -8,
    sunAzimuth: 210,
    wetness: 1.0,
    rainIntensity: 1.0,
    cloudCoverage: 0.96,
    windSpeed: 14.5,
    fogDensity: 0.0038,
    fogColor: '#090e1a',
    skyTop: '#03060d',
    skyHorizon: '#192238',
    sunColor: '#9ab6e0',
    sunIntensity: 0.78,
    ambientIntensity: 0.84,
    headlightsOn: true,
    neonBoost: 1.62,
    exposure: 1.09,
    bloomStrength: 0.26,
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
  hiName: string;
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
  damage: number; // 0..1 progressive visual & handling damage
  turnSignal: -1 | 0 | 1;
  reversing: boolean;
  inTunnel: boolean;
  autoWeather: boolean;
  roadWetness: number; // 0..1 asymmetric wet/dry surface state
  windSpeed: number; // m/s
  carId: CarId;
  carColor: string;
  weatherId: WeatherPresetId;
  cameraMode: CameraMode;
  graphicsPreset: GraphicsPreset;
  muted: boolean;
  district: string;
  hiDistrict: string;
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
  nearbyEvent: { id: RaceEventId; name: string; hiName: string; type: string; dist: number } | null;
  lastRaceResult: RaceResult | null;
}
