import * as THREE from 'three/webgpu';
import { GameAssets } from '../world/AssetLoader';
import { EXPRESSWAY_Y, TrafficLanePath, getCityLayout } from '../world/CityLayout';

interface TrafficCar {
  mesh: THREE.Group;
  kind: 'sedan' | 'taxi' | 'kei' | 'hatch' | 'truck' | 'shuttle';
  lane: TrafficLanePath;
  segIdx: number;
  segT: number;
  speed: number;
  targetSpeed: number;
  laneShift: number; // dynamic lateral lane-change overtake offset
  targetLaneShift: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  radius: number;
  paintMats: THREE.MeshPhysicalMaterial[];
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  nearMissCooldown: number;
}

const TRAFFIC_COLORS = [
  '#dce1e8', '#1c2432', '#6e7682', '#9b242c', '#254c85', '#345c44', '#c99f2c', '#e6ded0',
];

/**
 * Dynamic Japanese Left-Hand Traffic AI:
 *  - 34 Blender-modeled sedans, Tokyo taxis, kei vans, hatchbacks & delivery trucks
 *  - Ground arterial avenues + fast elevated Shuto Expressway loop traffic!
 *  - Stops cleanly at red lights and behind player/other vehicles
 *  - Emits Near-Miss triggers for Forza-style skill combos!
 */
export class TrafficSystem {
  readonly group = new THREE.Group();
  public cars: TrafficCar[] = [];

  constructor(scene: THREE.Scene, assets: GameAssets) {
    scene.add(this.group);
    const layout = getCityLayout();
    const kinds = ['sedan', 'taxi', 'kei', 'hatch', 'truck', 'shuttle'] as const;

    const totalCars = 40;
    for (let i = 0; i < totalCars; i++) {
      const kind = kinds[i % kinds.length];
      const lane = layout.trafficLanes[i % layout.trafficLanes.length];
      const clone = assets.models.traffic[kind].clone(true);
      const paintMats: THREE.MeshPhysicalMaterial[] = [];
      const hlMats: THREE.MeshStandardMaterial[] = [];
      const tlMats: THREE.MeshStandardMaterial[] = [];
      const paintColor =
        kind === 'taxi' ? '#101520' :
        kind === 'shuttle' ? '#dce6f2' :
        TRAFFIC_COLORS[(i * 3) % TRAFFIC_COLORS.length];

      clone.traverse((ch) => {
        if (!(ch as THREE.Mesh).isMesh) return;
        const m = ch as THREE.Mesh;
        const orig = m.material as THREE.MeshStandardMaterial;
        const nm = orig?.name || '';
        if (nm.includes('paint_body')) {
          const pm = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(paintColor),
            metalness: kind === 'truck' ? 0.15 : 0.62,
            roughness: 0.28,
            clearcoat: 0.78,
          });
          m.material = pm;
          paintMats.push(pm);
        } else if (nm.includes('headlights_led')) {
          const hm = orig.clone();
          hm.emissive = new THREE.Color('#fff4d8');
          hm.emissiveIntensity = 4.2;
          m.material = hm;
          hlMats.push(hm);
        } else if (nm.includes('taillights_led')) {
          const tm = orig.clone();
          tm.emissive = new THREE.Color('#ff1418');
          tm.emissiveIntensity = 2.6;
          m.material = tm;
          tlMats.push(tm);
        } else if (nm.includes('plate_white')) {
          m.material = new THREE.MeshStandardMaterial({ color: 0xeff2ec, roughness: 0.38 });
        }
        m.castShadow = false;
        m.receiveShadow = true;
      });

      const segIdx = Math.floor(Math.random() * Math.max(1, lane.points.length - 1));
      const segT = Math.random();
      // Varied driving personalities (trucks/shuttles cruise steadily; taxis/sedans brisk)
      const driverStyle = kind === 'truck' || kind === 'shuttle' ? 0.76 : (0.82 + (i % 5) * 0.11);
      const baseSpeed = lane.speedLimit * driverStyle;
      this.group.add(clone);

      this.cars.push({
        mesh: clone,
        kind,
        lane,
        segIdx,
        segT,
        speed: baseSpeed,
        targetSpeed: baseSpeed,
        laneShift: 0,
        targetLaneShift: 0,
        x: 0,
        y: lane.elevated ? EXPRESSWAY_Y : 0,
        z: 0,
        heading: 0,
        radius: kind === 'truck' || kind === 'shuttle' ? 2.9 : 1.75,
        paintMats,
        headlightMats: hlMats,
        taillightMats: tlMats,
        nearMissCooldown: 0,
      });
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerVx: number,
    playerVz: number,
    playerSpeedKmh: number,
    headlightsOn: boolean,
    onImpact: (car: { x: number; y: number; z: number; nx: number; nz: number; impact: number }) => void,
    onNearMiss: () => void,
    wetness = 0.5
  ) {
    const cycle = elapsed % 14;
    const nsRed = cycle >= 6.4;
    const ewRed = cycle < 6.4;
    const carRough = Math.max(0.16, 0.30 - wetness * 0.12);
    const carCoatRough = Math.max(0.03, 0.14 - wetness * 0.10);

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.nearMissCooldown > 0) c.nearMissCooldown -= dt;

      const pts = c.lane.points;
      const p0 = pts[c.segIdx];
      const p1 = pts[(c.segIdx + 1) % pts.length];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const segLen = Math.hypot(dx, dz) || 1;
      const dirX = dx / segLen;
      const dirZ = dz / segLen;
      const rightX = -dirZ;
      const rightZ = dirX;
      c.heading = Math.atan2(-dirX, -dirZ); // Three.js -Z forward convention!

      c.x = p0.x + dx * c.segT + rightX * c.laneShift;
      c.z = p0.z + dz * c.segT + rightZ * c.laneShift;
      c.y = c.lane.elevated ? EXPRESSWAY_Y : 0;

      // Traffic signal awareness at surface intersections
      let stop = false;
      c.targetLaneShift = 0;
      if (!c.lane.elevated) {
        const isNS = Math.abs(dirZ) > Math.abs(dirX);
        if ((isNS && nsRed) || (!isNS && ewRed)) {
          for (const inter of [-240, 0, 240]) {
            const ahead = isNS ? (inter - c.z) * dirZ : (inter - c.x) * dirX;
            if (ahead > 14 && ahead < 26) {
              stop = true;
              break;
            }
          }
        }
      }

      // Car-to-car spacing & gentle overtaking lane shifts on same road!
      if (!stop) {
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          const o = this.cars[j];
          if (Math.abs(o.y - c.y) > 2.5) continue;
          const vx = o.x - c.x;
          const vz = o.z - c.z;
          const fwd = vx * dirX + vz * dirZ;
          if (fwd > 2.5 && fwd < 16.5) {
            const lat = Math.abs(vx * rightX + vz * rightZ);
            if (lat < 3.0) {
              // On expressway or open stretch, brisk cars smoothly nudge over to overtake!
              if (c.lane.elevated && c.targetSpeed > o.speed + 2.0) {
                c.targetLaneShift = (i % 2 === 0 ? 1 : -1) * 3.4;
              } else {
                stop = true;
                break;
              }
            }
          }
        }
      }
      c.laneShift += (c.targetLaneShift - c.laneShift) * Math.min(1, dt * 1.8);

      // Brake behind player or slower car ahead
      const toPx = playerX - c.x;
      const toPz = playerZ - c.z;
      if (Math.abs(playerY - c.y) < 3.0) {
        const distP = Math.hypot(toPx, toPz);
        const fwdDot = toPx * dirX + toPz * dirZ;
        const latDist = Math.abs(-toPx * dirZ + toPz * dirX);
        if (fwdDot > 2 && fwdDot < 15 && latDist < 3.4) {
          stop = true;
        }
        // Collision impulse vs player
        const minD = c.radius + 1.5;
        if (distP < minD && distP > 0.01) {
          const nx = toPx / distP;
          const nz = toPz / distP;
          c.speed *= 0.25;
          onImpact({ x: c.x, y: c.y, z: c.z, nx, nz, impact: Math.hypot(playerVx, playerVz) });
        } else if (distP > minD + 0.4 && distP < 5.6 && playerSpeedKmh > 95 && c.nearMissCooldown <= 0) {
          c.nearMissCooldown = 2.6;
          onNearMiss();
        }
      }

      // Smooth speed update
      const want = stop ? 0 : c.targetSpeed;
      c.speed += (want - c.speed) * Math.min(1, dt * (stop ? 5.5 : 2.2));

      // Advance along lane
      c.segT += (c.speed * dt) / segLen;
      if (c.segT >= 1.0) {
        if (c.lane.closed) {
          c.segIdx = (c.segIdx + 1) % pts.length;
          c.segT -= 1.0;
        } else {
          if (c.segIdx + 1 >= pts.length - 1) {
            c.segIdx = 0;
            c.segT = 0;
          } else {
            c.segIdx++;
            c.segT -= 1.0;
          }
        }
      }

      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.y = c.heading;

      const brakingNow = c.speed < c.targetSpeed * 0.6;
      for (const pm of c.paintMats) {
        pm.roughness = carRough;
        pm.clearcoatRoughness = carCoatRough;
      }
      for (const hm of c.headlightMats) hm.emissiveIntensity = headlightsOn ? 2.4 : 0.25;
      for (const tm of c.taillightMats) tm.emissiveIntensity = brakingNow ? 5.2 : (headlightsOn ? 1.9 : 0.35);
    }
  }
}
