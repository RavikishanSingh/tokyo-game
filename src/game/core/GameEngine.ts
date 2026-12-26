import type { MovementState, RuntimeVehicleState, Vec3 } from '../../types/game';

export interface MobileInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive forward)
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
  interact: boolean;
  cameraDragX: number;
  cameraDragY: number;
}

export interface RuntimePedestrianSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface RuntimeTrafficSnapshot {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: string;
  isPolice?: boolean;
  speed: number;
}

export interface RuntimeState {
  // Player
  playerPos: Vec3;
  playerVel: Vec3;
  playerYaw: number;
  movementState: MovementState;
  isGrounded: boolean;
  inWater: boolean;
  isUnderwater: boolean;
  health: number;
  stamina: number;
  oxygen: number;
  flashlightOn: boolean;
  activeVehicleId: string | null;
  pendingPlayerTeleport: { x: number; y: number; z: number; yaw?: number } | null;

  // Camera
  cameraYaw: number;
  cameraPitch: number;
  cameraDistance: number;
  cameraPos: Vec3;

  // Vehicles
  vehicles: Record<string, RuntimeVehicleState>;
  pendingVehicleResetId: string | null;
  pendingVehicleSpawnRequest: { specId: string; x: number; y: number; z: number; yaw: number } | null;

  // World
  timeMinutes: number; // 0..1440 (default 19:30 -> 1170)
  trafficPhase: number; // 0: NS Green, 1: NS Yellow, 2: EW Green, 3: EW Yellow, 4: Scramble All-Walk!
  trafficPhaseTimer: number;
  activeChunk: { cx: number; cz: number };
  fps: number;
  drawCalls: number;
  triangles: number;

  // AI snapshots for minimap & interaction/police
  pedestrians: RuntimePedestrianSnapshot[];
  traffic: RuntimeTrafficSnapshot[];
  policeAlertPos: Vec3 | null;
  wantedDecayTimer: number;
  lastImpactTime: number;

  // Input flags
  keys: Set<string>;
  mobile: MobileInputState;
  pointerLocked: boolean;
  justPressed: Set<string>;
  lastInteractionTrigger: number;
}

export const runtimeState: RuntimeState = {
  playerPos: { x: 2, y: 1.2, z: 4 },
  playerVel: { x: 0, y: 0, z: 0 },
  playerYaw: Math.PI,
  movementState: 'idle',
  isGrounded: true,
  inWater: false,
  isUnderwater: false,
  health: 100,
  stamina: 100,
  oxygen: 100,
  flashlightOn: false,
  activeVehicleId: null,
  pendingPlayerTeleport: null,

  cameraYaw: 0.9,
  cameraPitch: 0.24,
  cameraDistance: 7.5,
  cameraPos: { x: 8, y: 5, z: 10 },

  vehicles: {},
  pendingVehicleResetId: null,
  pendingVehicleSpawnRequest: null,

  timeMinutes: 14 * 60 + 15, // Realistic sunny Tokyo afternoon start!
  trafficPhase: 0,
  trafficPhaseTimer: 0,
  activeChunk: { cx: 0, cz: 0 },
  fps: 60,
  drawCalls: 0,
  triangles: 0,

  pedestrians: [],
  traffic: [],
  policeAlertPos: null,
  wantedDecayTimer: 0,
  lastImpactTime: 0,

  keys: new Set<string>(),
  mobile: {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jump: false,
    crouch: false,
    interact: false,
    cameraDragX: 0,
    cameraDragY: 0,
  },
  pointerLocked: false,
  justPressed: new Set<string>(),
  lastInteractionTrigger: 0,
};

export function consumeJustPressed(code: string): boolean {
  if (runtimeState.justPressed.has(code)) {
    runtimeState.justPressed.delete(code);
    return true;
  }
  return false;
}

export function isKeyDown(code: string): boolean {
  return runtimeState.keys.has(code);
}
