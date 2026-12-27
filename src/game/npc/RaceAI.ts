import * as THREE from 'three/webgpu';
import { CAR_SPECS, CarId, RaceEventSpec } from '../types';
import { VehiclePhysics } from '../physics/VehiclePhysics';
import { VehicleVisual } from '../vehicles/VehicleVisual';
import { AABBCollider } from '../world/CityLayout';

interface AIRacer {
  id: string;
  carId: CarId;
  color: string;
  physics: VehiclePhysics;
  visual: VehicleVisual;
  waypointIdx: number;
  lap: number;
  finished: boolean;
  finishTime: number;
  skill: number;
  lateralBias: number;
}

const RIVAL_CONFIGS: Array<{ carId: CarId; color: string; skill: number; lat: number }> = [
  { carId: 'akatsuki_rx', color: '#cf1726', skill: 0.94, lat: -3.8 },
  { carId: 'hayabusa_v10', color: '#e6a018', skill: 0.98, lat: 3.8 },
  { carId: 'kitsune_gtr', color: '#0b93b8', skill: 0.90, lat: -1.8 },
];

/**
 * Competitive Racing AI Rivals using our Blender hero car GLBs & real VehiclePhysics!
 * Pure Pursuit spline lookahead + corner braking + gentle rubber-banding + overtaking offset.
 */
export class RaceAI {
  readonly group = new THREE.Group();
  public racers: AIRacer[] = [];
  private active = false;
  private event: RaceEventSpec | null = null;

  constructor(scene: THREE.Scene, carTemplates: Record<string, THREE.Group>) {
    scene.add(this.group);
    RIVAL_CONFIGS.forEach((rc, i) => {
      const physics = new VehiclePhysics(CAR_SPECS[rc.carId]);
      const visual = new VehicleVisual(false);
      visual.setModel(carTemplates[rc.carId], rc.color);
      visual.root.visible = false;
      this.group.add(visual.root);
      this.racers.push({
        id: `ai_${i}`,
        carId: rc.carId,
        color: rc.color,
        physics,
        visual,
        waypointIdx: 1,
        lap: 1,
        finished: false,
        finishTime: 0,
        skill: rc.skill,
        lateralBias: rc.lat,
      });
    });
  }

  public startRace(event: RaceEventSpec) {
    this.event = event;
    this.active = true;
    const p0 = event.waypoints[0];
    const p1 = event.waypoints[1];
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const heading = Math.atan2(-dx, -dz);
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;

    this.racers.forEach((r, i) => {
      const back = 6.5 + Math.floor(i / 2) * 7.5;
      const side = (i % 2 === 0 ? -1 : 1) * 3.4;
      r.physics.reset(
        p0.x - (dx / len) * back + nx * side,
        0,
        p0.z - (dz / len) * back + nz * side,
        heading
      );
      r.waypointIdx = 1;
      r.lap = 1;
      r.finished = false;
      r.finishTime = 0;
      r.visual.root.visible = true;
    });
  }

  public stopRace() {
    this.active = false;
    this.event = null;
    for (const r of this.racers) r.visual.root.visible = false;
  }

  public getProgressScore(r: AIRacer): number {
    if (!this.event) return 0;
    const n = this.event.waypoints.length;
    const curWp = this.event.waypoints[r.waypointIdx % n];
    const d = Math.hypot(curWp.x - r.physics.x, curWp.z - r.physics.z);
    return (r.lap - 1) * n * 1000 + r.waypointIdx * 1000 - d;
  }

  public update(
    dt: number,
    elapsed: number,
    canMove: boolean,
    playerProgress: number,
    wetness: number,
    headlightsOn: boolean,
    colliders: AABBCollider[],
    playerPos: { x: number; z: number }
  ) {
    if (!this.active || !this.event) return;
    const wps = this.event.waypoints;
    const n = wps.length;

    for (const r of this.racers) {
      if (!canMove) {
        r.visual.syncFromPhysics(r.physics, headlightsOn, elapsed);
        continue;
      }

      const tgt = wps[r.waypointIdx % n];
      const next = wps[(r.waypointIdx + 1) % n];
      const dist = Math.hypot(tgt.x - r.physics.x, tgt.z - r.physics.z);
      if (dist < 22) {
        r.waypointIdx++;
        if (r.waypointIdx >= n) {
          if (this.event.type === 'circuit' && r.lap < this.event.laps) {
            r.lap++;
            r.waypointIdx = 0;
          } else {
            r.waypointIdx = n - 1;
            if (!r.finished) {
              r.finished = true;
              r.finishTime = elapsed;
            }
          }
        }
      }

      // Compute Pure Pursuit steer target
      const tx = tgt.x + (r.lateralBias * 0.5);
      const tz = tgt.z;
      const toX = tx - r.physics.x;
      const toZ = tz - r.physics.z;
      const desiredHeading = Math.atan2(-toX, -toZ);
      let diff = desiredHeading - r.physics.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const steer = Math.max(-1, Math.min(1, diff * 2.1));

      // Corner sharpness prediction for braking
      const v1x = tgt.x - r.physics.x;
      const v1z = tgt.z - r.physics.z;
      const v2x = next.x - tgt.x;
      const v2z = next.z - tgt.z;
      const l1 = Math.hypot(v1x, v1z) || 1;
      const l2 = Math.hypot(v2x, v2z) || 1;
      const dotTurn = (v1x * v2x + v1z * v2z) / (l1 * l2);
      const sharpCorner = dist < 60 && dotTurn < 0.55;

      // Gentle rubber-banding keeps pack racing tightly & excitingly!
      const myProg = this.getProgressScore(r);
      const gap = playerProgress - myProg;
      const throttleScale = Math.max(0.68, Math.min(1.06, r.skill + gap * 0.00018));

      const braking = sharpCorner && r.physics.speedKmh > 105;
      const throttle = braking || r.finished ? 0 : throttleScale;
      const brake = braking || r.finished ? 0.65 : 0;

      // Avoid slamming right into player rear bumper
      const dp = Math.hypot(playerPos.x - r.physics.x, playerPos.z - r.physics.z);
      const steerAvoid = dp < 6 ? steer + 0.35 : steer;

      r.physics.step(
        dt,
        {
          throttle,
          brake,
          steer: Math.max(-1, Math.min(1, steerAvoid)),
          handbrake: sharpCorner && r.physics.speedKmh > 130,
          nitro: !braking && gap > 1400,
        },
        wetness,
        colliders
      );

      r.visual.syncFromPhysics(r.physics, headlightsOn, elapsed);
    }
  }
}
