import { DISTRICTS, type DistrictMeta } from '../core/GameConfig';
import type { DistrictId } from '../../types/game';

export function getDistrictAt(x: number, z: number): DistrictMeta {
  // Odaiba / Bay takes precedence for waterfront
  if (z >= 88) {
    return DISTRICTS.find((d) => d.id === 'odaiba')!;
  }
  for (const d of DISTRICTS) {
    if (d.id === 'odaiba') continue;
    const b = d.bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return d;
    }
  }
  return DISTRICTS[0];
}

export function getDistrictById(id: DistrictId): DistrictMeta {
  return DISTRICTS.find((d) => d.id === id) ?? DISTRICTS[0];
}
