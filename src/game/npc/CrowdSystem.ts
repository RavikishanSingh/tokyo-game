import * as THREE from 'three/webgpu';
import { Vec2 } from '../types';
import { getCityLayout } from '../world/CityLayout';

interface PedAgent {
  group: THREE.Group;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  umbrella: THREE.Mesh;
  a: Vec2;
  b: Vec2;
  t: number;
  dir: number;
  speed: number;
  phase: number;
  latOff: number;
}

const JACKET_COLORS = [
  '#232b3d', '#8c1d2c', '#d8dce4', '#2c4c48', '#4d3a68', '#c88c38', '#3c5e8c', '#18191e', '#b85e78',
];
const UMBRELLA_COLORS = ['#dbeeff', '#1e293b', '#991b1b', '#0ea5e9', '#e2e8f0'];

/**
 * Animated Tokyo Pedestrian Crowds:
 *  - 92 articulated Blender pedestrians crossing Shibuya Scramble & strolling sidewalks
 *  - Smooth leg/arm swing walk cycle
 *  - Translucent Tokyo vinyl & colored umbrellas pop up dynamically whenever it rains!
 */
export class CrowdSystem {
  readonly group = new THREE.Group();
  private agents: PedAgent[] = [];

  constructor(scene: THREE.Scene, pedTemplate: THREE.Group) {
    scene.add(this.group);
    const layout = getCityLayout();
    const umbGeo = new THREE.ConeGeometry(0.56, 0.24, 8, 1, true);
    umbGeo.translate(0, 1.98, 0);

    const total = 92;
    for (let i = 0; i < total; i++) {
      const loop = layout.pedestrianLoops[i % layout.pedestrianLoops.length];
      const a = loop[0];
      const b = loop[1];
      const clone = pedTemplate.clone(true);
      const jCol = JACKET_COLORS[(i * 7) % JACKET_COLORS.length];

      let legL: THREE.Object3D | undefined;
      let legR: THREE.Object3D | undefined;
      let armL: THREE.Object3D | undefined;
      let armR: THREE.Object3D | undefined;

      clone.traverse((ch) => {
        if (ch.name === 'leg_l') legL = ch;
        else if (ch.name === 'leg_r') legR = ch;
        else if (ch.name === 'arm_l') armL = ch;
        else if (ch.name === 'arm_r') armR = ch;
        if ((ch as THREE.Mesh).isMesh) {
          const m = ch as THREE.Mesh;
          if ((m.material as THREE.MeshStandardMaterial)?.name?.includes('ped_jacket')) {
            m.material = new THREE.MeshStandardMaterial({ color: jCol, roughness: 0.78 });
          }
        }
      });

      const uCol = UMBRELLA_COLORS[i % UMBRELLA_COLORS.length];
      const umb = new THREE.Mesh(
        umbGeo,
        new THREE.MeshStandardMaterial({
          color: uCol,
          transparent: true,
          opacity: uCol === '#dbeeff' ? 0.52 : 0.88,
          side: THREE.DoubleSide,
          roughness: 0.25,
          emissive: new THREE.Color(uCol === '#0ea5e9' ? '#0ea5e9' : (uCol === '#991b1b' ? '#991b1b' : '#223344')),
          emissiveIntensity: 0.35,
        })
      );
      clone.add(umb);
      this.group.add(clone);

      this.agents.push({
        group: clone,
        legL, legR, armL, armR,
        umbrella: umb,
        a, b,
        t: Math.random(),
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 1.3 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        latOff: (Math.random() - 0.5) * 3.4,
      });
    }
  }

  public update(dt: number, elapsed: number, rainIntensity: number, camX = 0, camZ = 0) {
    const showUmb = rainIntensity > 0.2;
    for (let i = 0; i < this.agents.length; i++) {
      const p = this.agents[i];
      const dx = p.b.x - p.a.x;
      const dz = p.b.z - p.a.z;
      const len = Math.hypot(dx, dz) || 1;
      p.t += (p.dir * p.speed * dt) / len;
      if (p.t >= 1) { p.t = 1; p.dir = -1; }
      else if (p.t <= 0) { p.t = 0; p.dir = 1; }

      const nx = -dz / len;
      const nz = dx / len;
      const wx = p.a.x + dx * p.t + nx * p.latOff;
      const wz = p.a.z + dz * p.t + nz * p.latOff;
      const dist2 = (wx - camX) * (wx - camX) + (wz - camZ) * (wz - camZ);
      if (dist2 > 180 * 180) {
        p.group.visible = false;
        continue;
      }
      p.group.visible = true;
      p.group.position.set(wx, 0.16, wz);
      const heading = Math.atan2(-(dx * p.dir), -(dz * p.dir));
      p.group.rotation.y = heading;

      if (dist2 < 110 * 110) {
        const swing = Math.sin(elapsed * 7.2 * (p.speed / 1.5) + p.phase) * 0.45;
        if (p.legL) p.legL.rotation.x = swing;
        if (p.legR) p.legR.rotation.x = -swing;
        if (p.armL) p.armL.rotation.x = -swing * 0.6;
        if (p.armR) p.armR.rotation.x = swing * 0.6;
      }

      p.umbrella.visible = showUmb;
    }
  }
}
