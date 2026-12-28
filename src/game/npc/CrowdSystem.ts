import * as THREE from 'three/webgpu';
import { Vec2 } from '../types';
import { getCityLayout } from '../world/CityLayout';

interface PedAgent {
  group: THREE.Group;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  umbrella: THREE.Group;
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
const SKIN_COLORS = ['#edc7a7', '#d9a77e', '#bd805d', '#f0cfb4', '#a9694e', '#d6b08f'];
const HAIR_COLORS = ['#151318', '#30231e', '#3b3030', '#101c2c', '#50352b', '#242830'];
const PANTS_COLORS = ['#202633', '#343039', '#253b39', '#49403b', '#252b38', '#4a4c53'];

/**
 * Animated Tokyo Pedestrian Crowds:
 *  - 136 articulated Blender pedestrians crossing Shibuya and strolling the expanded streets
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

    const total = 136;
    for (let i = 0; i < total; i++) {
      const loop = layout.pedestrianLoops[i % layout.pedestrianLoops.length];
      const a = loop[0];
      const b = loop[1];
      const clone = pedTemplate.clone(true);
      const jCol = JACKET_COLORS[(i * 7) % JACKET_COLORS.length];
      const skinCol = SKIN_COLORS[(i * 5) % SKIN_COLORS.length];
      const hairCol = HAIR_COLORS[(i * 3) % HAIR_COLORS.length];
      const pantsCol = PANTS_COLORS[(i * 5 + 2) % PANTS_COLORS.length];
      const wearsVisor = i % 4 === 0;
      const height = 0.94 + ((i * 17) % 13) * 0.01;
      clone.scale.set(0.96 + ((i * 11) % 8) * 0.01, height, 0.96 + ((i * 7) % 7) * 0.01);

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
          const varyMaterial = (source: THREE.Material): THREE.Material => {
            const tuned = source.clone();
            const material = tuned as THREE.MeshStandardMaterial;
            const name = source.name.toLowerCase();
            if (name.includes('ped_jacket') || name.includes('jacket')) {
              material.color?.set(jCol);
              material.roughness = 0.74;
              material.metalness = 0.02;
            } else if (name.includes('ped_skin') || name.includes('skin')) {
              material.color?.set(skinCol);
              material.roughness = 0.68;
              material.metalness = 0;
            } else if (name.includes('ped_hair') || name.includes('hair')) {
              material.color?.set(hairCol);
              material.roughness = 0.56;
              material.metalness = 0;
            } else if (name.includes('ped_pants') || name.includes('pants')) {
              material.color?.set(pantsCol);
              material.roughness = 0.82;
              material.metalness = 0;
            } else if (name.includes('ped_visor') || name.includes('visor')) {
              m.visible = wearsVisor;
              const visor = material as THREE.MeshStandardMaterial;
              visor.emissive?.set(i % 5 === 0 ? '#ec4899' : (i % 3 === 0 ? '#28cfff' : '#15222b'));
              visor.emissiveIntensity = i % 5 === 0 || i % 3 === 0 ? 1.15 : 0.12;
              visor.roughness = 0.24;
              visor.metalness = 0.32;
            }
            return tuned;
          };
          m.material = Array.isArray(m.material)
            ? m.material.map(varyMaterial)
            : varyMaterial(m.material);
        }
      });

      // Give most pedestrians visible faces; a smaller group keeps the glowing Tokyo visors.
      if (!wearsVisor) {
        const face = new THREE.Group();
        const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf3ede4, roughness: 0.48 });
        const eyeDark = new THREE.MeshStandardMaterial({ color: 0x24202a, roughness: 0.42 });
        const lipMat = new THREE.MeshStandardMaterial({ color: 0x563c39, roughness: 0.78 });
        const noseMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.7 });
        const eyeGeo = new THREE.SphereGeometry(0.012, 8, 6);
        const pupilGeo = new THREE.SphereGeometry(0.0055, 7, 5);
        for (const eyeX of [-0.04, 0.04]) {
          const eye = new THREE.Mesh(eyeGeo, eyeWhite);
          eye.scale.set(1.3, 0.85, 0.55);
          eye.position.set(eyeX, 1.645, -0.108);
          face.add(eye);
          const pupil = new THREE.Mesh(pupilGeo, eyeDark);
          pupil.position.set(eyeX, 1.645, -0.119);
          face.add(pupil);
        }
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.012, 7, 6), noseMat);
        nose.scale.set(0.72, 1.15, 0.78);
        nose.position.set(0, 1.617, -0.11);
        face.add(nose);
        const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.004), lipMat);
        mouth.position.set(0, 1.584, -0.112);
        face.add(mouth);
        clone.add(face);
      }

      const uCol = UMBRELLA_COLORS[i % UMBRELLA_COLORS.length];
      const umbrella = new THREE.Group();
      const canopy = new THREE.Mesh(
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
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.015, 0.34, 6),
        new THREE.MeshStandardMaterial({ color: 0x333d48, roughness: 0.48, metalness: 0.24 })
      );
      handle.position.y = 1.68;
      umbrella.add(canopy, handle);
      clone.add(umbrella);
      this.group.add(clone);

      this.agents.push({
        group: clone,
        legL, legR, armL, armR,
        umbrella,
        a, b,
        t: Math.random(),
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 1.3 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        latOff: (Math.random() - 0.5) * 3.4,
      });
    }
  }

  public update(
    dt: number,
    elapsed: number,
    rainIntensity: number,
    camX = 0,
    camZ = 0,
    playerX = 0,
    playerZ = 0,
    windSpeed = 3.0
  ) {
    const showUmb = rainIntensity > 0.18;
    const windTilt = Math.min(0.28, windSpeed * 0.018);

    for (let i = 0; i < this.agents.length; i++) {
      const p = this.agents[i];
      const dx = p.b.x - p.a.x;
      const dz = p.b.z - p.a.z;
      const len = Math.hypot(dx, dz) || 1;

      const nx = -dz / len;
      const nz = dx / len;
      let wx = p.a.x + dx * p.t + nx * p.latOff;
      let wz = p.a.z + dz * p.t + nz * p.latOff;

      // Crosswalk signal awareness around Shibuya Scramble center (pause near curb during heavy traffic window!)
      const inScramble = Math.abs(wx) < 20 && Math.abs(wz) < 20;
      const pedPhase = elapsed % 14;
      const waitAtCurb = inScramble && Math.hypot(wx, wz) > 13.5 && pedPhase > 2.2 && pedPhase < 5.6;

      // Vehicle awareness: dodge aside cleanly if the player car approaches fast!
      const toCarX = wx - playerX;
      const toCarZ = wz - playerZ;
      const dCar = Math.hypot(toCarX, toCarZ);
      let dodging = false;
      let dodgeOffX = 0;
      let dodgeOffZ = 0;
      if (dCar < 10.5 && dCar > 0.01) {
        dodging = true;
        const push = (1.0 - dCar / 10.5) * 2.8;
        dodgeOffX = (toCarX / dCar) * push;
        dodgeOffZ = (toCarZ / dCar) * push;
      }

      if (!waitAtCurb) {
        p.t += (p.dir * p.speed * (dodging ? 1.5 : 1.0) * dt) / len;
        if (p.t >= 1) { p.t = 1; p.dir = -1; }
        else if (p.t <= 0) { p.t = 0; p.dir = 1; }
      }

      wx = p.a.x + dx * p.t + nx * p.latOff + dodgeOffX;
      wz = p.a.z + dz * p.t + nz * p.latOff + dodgeOffZ;
      const dist2 = (wx - camX) * (wx - camX) + (wz - camZ) * (wz - camZ);
      if (dist2 > 180 * 180) {
        p.group.visible = false;
        continue;
      }
      p.group.visible = true;
      const stepPhase = elapsed * 7.2 * (p.speed / 1.5) + p.phase;
      p.group.position.set(wx, 0.16 + (waitAtCurb ? 0 : Math.abs(Math.sin(stepPhase)) * 0.018), wz);
      const heading = dodging
        ? Math.atan2(-toCarX, -toCarZ)
        : Math.atan2(-(dx * p.dir), -(dz * p.dir));
      p.group.rotation.y = heading;

      if (dist2 < 110 * 110) {
        if (waitAtCurb) {
          if (p.legL) p.legL.rotation.x = 0;
          if (p.legR) p.legR.rotation.x = 0;
          if (p.armL) p.armL.rotation.x = 0;
          if (p.armR) p.armR.rotation.x = 0;
        } else {
          const swing = Math.sin(stepPhase * (dodging ? 1.6 : 1.0)) * (dodging ? 0.62 : 0.45);
          if (p.legL) p.legL.rotation.x = swing;
          if (p.legR) p.legR.rotation.x = -swing;
          if (p.armL) p.armL.rotation.x = -swing * 0.6;
          if (p.armR) p.armR.rotation.x = swing * 0.6;
        }
      }

      p.umbrella.visible = showUmb;
      if (showUmb) {
        p.umbrella.rotation.z = Math.sin(elapsed * 2.2 + p.phase) * 0.06 + windTilt;
      }
    }
  }
}
