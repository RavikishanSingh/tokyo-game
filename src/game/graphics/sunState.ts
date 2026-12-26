import * as THREE from 'three';
import type { WeatherType } from '../../types/game';

export interface SunState {
  dayFactor: number;
  twilightFactor: number;
  isDark: boolean;
  /** Direction vector pointing FROM world origin TOWARD the sun */
  sunDirToSun: THREE.Vector3;
  /** Direction vector pointing FROM the sun TOWARD the ground (for CSM lights) */
  sunDirToGround: THREE.Vector3;
  sunIntensity: number;
  sunColor: THREE.Color;
}

const _sunDay = new THREE.Color('#fff4e0');
const _sunDusk = new THREE.Color('#ffc08a');
const _moon = new THREE.Color('#a4bdf0');
const _toSun = new THREE.Vector3();
const _toGround = new THREE.Vector3();
const _color = new THREE.Color();

/**
 * Single source of truth for Tokyo sun direction, daylight factor, and light color.
 * Shared across DayNightSystem, CascadedShadows (CSM), ClearcoatFlake, LeafSSS, and GodRays.
 */
export function computeSunState(timeMinutes: number, weather: WeatherType): SunState {
  const hour = timeMinutes / 60;
  let dayFactor = 0;
  let twilightFactor = 0;

  if (hour >= 6 && hour <= 18.5) {
    dayFactor = Math.sin(((hour - 6) / 12.5) * Math.PI);
  }
  if ((hour >= 5 && hour <= 7.5) || (hour >= 16.8 && hour <= 19.6)) {
    const dist = hour < 12 ? Math.abs(hour - 6.2) / 1.3 : Math.abs(hour - 18.1) / 1.4;
    twilightFactor = Math.max(0, 1 - dist);
  }

  const angle = ((hour - 6) / 12) * Math.PI;
  const sunX = Math.cos(angle) * 140;
  const sunY = Math.max(26, Math.abs(Math.sin(angle)) * 148);
  const sunZ = 75;

  _toSun.set(sunX, sunY, sunZ).normalize();
  _toGround.copy(_toSun).negate();

  let sunIntensity: number;
  if (dayFactor > 0.15) {
    _color.copy(_sunDusk).lerp(_sunDay, Math.max(0, Math.min(1, dayFactor)));
    sunIntensity = (1.15 + dayFactor * 1.75) * (weather === 'heavy_rain' ? 0.48 : weather === 'rain' ? 0.72 : 1);
  } else {
    _color.copy(_moon).lerp(_sunDusk, Math.max(0, Math.min(1, twilightFactor * 0.85)));
    sunIntensity = 0.65 + twilightFactor * 0.6;
  }

  return {
    dayFactor,
    twilightFactor,
    isDark: hour < 6.4 || hour > 18.2,
    sunDirToSun: _toSun,
    sunDirToGround: _toGround,
    sunIntensity,
    sunColor: _color,
  };
}
