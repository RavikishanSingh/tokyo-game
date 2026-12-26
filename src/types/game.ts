export type GamePhase = 'menu' | 'playing' | 'paused';

export type DistrictId =
  | 'shibuya'
  | 'shinjuku'
  | 'akihabara'
  | 'ginza'
  | 'odaiba'
  | 'residential'
  | 'expressway';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'heavy_rain' | 'fog';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type CameraMode = 'third_person' | 'first_person';

export type VehicleClass =
  | 'sports'
  | 'taxi'
  | 'kei'
  | 'sedan'
  | 'police'
  | 'truck'
  | 'suv';

export type MovementState =
  | 'idle'
  | 'walk'
  | 'jog'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'crouch'
  | 'swim'
  | 'dive'
  | 'driving';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  sprint: string;
  jump: string;
  crouch: string;
  interact: string;
  exitVehicle: string;
  camera: string;
  flashlight: string;
  map: string;
  inventory: string;
  horn: string;
  headlights: string;
  resetVehicle: string;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  timeSpeed: number; // in-game minutes per real second
  peacefulMode: boolean;
  showPerfMonitor: boolean;
  bloom?: boolean;
  godRays?: boolean;
  motionBlur?: boolean;
  planarReflections?: boolean;
  cascadedShadows?: boolean;
  realtimeReflections?: boolean;
  buildingStyle?: 'crisp4k' | 'plateau';
  invertY: boolean;
  mouseSensitivity: number;
  masterVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  musicVolume: number;
  keybinds: KeyBindings;
}

export interface InventoryItem {
  id: string;
  name: string;
  jpName: string;
  category: 'food' | 'drink' | 'relic' | 'tool';
  quantity: number;
  description: string;
  healAmount?: number;
  staminaAmount?: number;
  value: number;
}

export interface InteractionTarget {
  id: string;
  kind: 'vehicle' | 'npc' | 'shop' | 'vending' | 'garage' | 'safehouse' | 'relic' | 'mission_pickup';
  label: string;
  sublabel?: string;
  cost?: number;
  position: Vec3;
  distance: number;
  vehicleId?: string;
  npcId?: string;
  missionId?: string;
  shopId?: string;
}

export type MissionType = 'story' | 'driving' | 'delivery' | 'diving' | 'taxi';
export type MissionStatus = 'available' | 'active' | 'completed' | 'failed';

export interface MissionCheckpoint {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  isUnderwater?: boolean;
  collected?: boolean;
}

export interface MissionDefinition {
  id: string;
  title: string;
  jpTitle: string;
  type: MissionType;
  giverNpcId: string;
  description: string;
  rewardYen: number;
  timeLimitSeconds?: number;
  requireVehicle?: boolean;
  taxiBonus?: boolean;
  checkpoints: MissionCheckpoint[];
}

export interface ActiveMissionState {
  id: string;
  checkpointIndex: number;
  collectedIds: string[];
  timeRemaining?: number;
  startedAt: number;
  damagePenalty?: number;
}

export interface ToastMessage {
  id: number;
  text: string;
  accent?: 'cyan' | 'pink' | 'amber' | 'green';
  subtext?: string;
}

export interface SaveDataV1 {
  version: 1;
  savedAt: string;
  slot: number;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    health: number;
    stamina: number;
  };
  economy: {
    yen: number;
    ownedVehicles: string[];
    ownedApartments: string[];
    inventory: InventoryItem[];
  };
  missions: {
    completedIds: string[];
    active: ActiveMissionState | null;
  };
  world: {
    timeMinutes: number; // 0..1440
    weather: WeatherType;
  };
  settings: GameSettings;
}

export interface VehicleSpec {
  id: string;
  name: string;
  jpName: string;
  vehicleClass: VehicleClass;
  price: number;
  maxSpeedKmh: number;
  acceleration: number;
  brakeForce: number;
  steerAngle: number;
  suspensionRest: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  mass: number;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelBaseHalf: number;
  trackHalf: number;
  primaryColor: string;
  accentColor: string;
  glowColor: string;
  hasSpoiler?: boolean;
  hasTaxiSign?: boolean;
  hasPoliceBar?: boolean;
}

export interface RuntimeVehicleState {
  id: string;
  specId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speedMs: number;
  speedKmh: number;
  gear: number;
  rpm: number;
  health: number;
  fuel: number;
  headlightsOn: boolean;
  isDrifting: boolean;
  steerVisual: number;
  wheelSpin: number;
  inWater: boolean;
  occupied: boolean;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  spawnYaw: number;
}
