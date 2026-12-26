import { WATER_LEVEL } from '../core/GameConfig';

export const BAY_SHORE_START_Z = 528;
export const BEACH_RAMP_MIN_X = -48;
export const BEACH_RAMP_MAX_X = 48;
export const BEACH_RAMP_END_Z = 562;
export const SEABED_Y = -6.8;

export function getWaterSurfaceHeight(x: number, z: number, timeSec = 0): number {
  if (z < BAY_SHORE_START_Z - 2) return -999;
  const wave1 = Math.sin(x * 0.08 + timeSec * 1.45) * 0.09;
  const wave2 = Math.cos(z * 0.11 - timeSec * 1.1) * 0.07;
  const wave3 = Math.sin((x + z) * 0.045 + timeSec * 0.9) * 0.05;
  return WATER_LEVEL + wave1 + wave2 + wave3;
}

export function isOverWater(x: number, z: number): boolean {
  return z >= BAY_SHORE_START_Z + 1.5;
}

export function getFloorHeightInBay(x: number, z: number): number {
  if (z < BAY_SHORE_START_Z) return 0.14;
  if (x >= BEACH_RAMP_MIN_X && x <= BEACH_RAMP_MAX_X && z <= BEACH_RAMP_END_Z) {
    const t = (z - BAY_SHORE_START_Z) / (BEACH_RAMP_END_Z - BAY_SHORE_START_Z);
    return 0.14 + t * (SEABED_Y * 0.62 - 0.14);
  }
  if (z > BEACH_RAMP_END_Z) {
    const deepT = Math.min(1, (z - BEACH_RAMP_END_Z) / 40);
    return SEABED_Y * 0.62 + deepT * (SEABED_Y - SEABED_Y * 0.62);
  }
  return SEABED_Y * 0.78;
}

export function getWaterDepthAt(x: number, z: number, timeSec = 0): number {
  if (z < BAY_SHORE_START_Z) return 0;
  return Math.max(0, getWaterSurfaceHeight(x, z, timeSec) - getFloorHeightInBay(x, z));
}

export function isNearShoreExit(x: number, z: number): boolean {
  if (x >= BEACH_RAMP_MIN_X && x <= BEACH_RAMP_MAX_X && z <= BAY_SHORE_START_Z + 8 && z >= BAY_SHORE_START_Z - 2) {
    return true;
  }
  const ladderXs = [-160, -90, 90, 160];
  if (z <= BAY_SHORE_START_Z + 5 && z >= BAY_SHORE_START_Z - 2) {
    return ladderXs.some((lx) => Math.abs(x - lx) < 5);
  }
  return false;
}
