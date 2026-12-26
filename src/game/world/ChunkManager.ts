import { CHUNK_SIZE } from '../core/GameConfig';

export interface ChunkCoord {
  cx: number;
  cz: number;
}

export function getChunkCoord(x: number, z: number): ChunkCoord {
  return {
    cx: Math.floor(x / CHUNK_SIZE),
    cz: Math.floor(z / CHUNK_SIZE),
  };
}

export function isChunkActive(
  entityX: number,
  entityZ: number,
  centerX: number,
  centerZ: number,
  radiusChunks = 3,
): boolean {
  const ec = getChunkCoord(entityX, entityZ);
  const cc = getChunkCoord(centerX, centerZ);
  return Math.abs(ec.cx - cc.cx) <= radiusChunks && Math.abs(ec.cz - cc.cz) <= radiusChunks;
}

export function getDistanceLOD(
  entityX: number,
  entityZ: number,
  playerX: number,
  playerZ: number,
  highDist = 95,
  midDist = 180,
): 'high' | 'mid' | 'low' {
  const d = Math.hypot(entityX - playerX, entityZ - playerZ);
  if (d < highDist) return 'high';
  if (d < midDist) return 'mid';
  return 'low';
}
