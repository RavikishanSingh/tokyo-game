import * as THREE from 'three/webgpu';
import { uv, float, pow, clamp, color } from 'three/tsl';
import { GameAssets } from '../world/AssetLoader';

interface DragonInstance {
  root: THREE.Group;
  wingL?: THREE.Object3D;
  wingLOut?: THREE.Object3D;
  wingR?: THREE.Object3D;
  wingROut?: THREE.Object3D;
  necks: THREE.Object3D[];
  tails: THREE.Object3D[];
  jaw?: THREE.Object3D;
  orbitCenter: THREE.Vector3;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
  figure8: boolean;
  trailL: THREE.Line;
  trailR: THREE.Line;
  histL: THREE.Vector3[];
  histR: THREE.Vector3[];
  trailInit: boolean;
}

interface MechAgent {
  root: THREE.Group;
  head?: THREE.Object3D;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  a: THREE.Vector3;
  b: THREE.Vector3;
  t: number;
  dir: number;
  speed: number;
  phase: number;
}

interface DroneAgent {
  root: THREE.Group;
  rotorL?: THREE.Object3D;
  rotorR?: THREE.Object3D;
  center: THREE.Vector3;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}

interface DeerAgent {
  root: THREE.Group;
  neck?: THREE.Object3D;
  legs: THREE.Object3D[];
  a: THREE.Vector3;
  b: THREE.Vector3;
  t: number;
  dir: number;
  speed: number;
  phase: number;
}

interface CraneAgent {
  root: THREE.Group;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  center: THREE.Vector3;
  radius: number;
  y: number;
  speed: number;
  phase: number;
}

interface KoiAgent {
  root: THREE.Group;
  tail?: THREE.Object3D;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

/**
 * Living Cyberpunk × Nature Ecosystem:
 *  - 2 Colossal Articulated Robotic Dragons soaring above Shibuya, Tokyo Tower & Waterfalls!
 *    (with animated wings, serpentine necks/tails, jaw roar & glowing energy wingtip trails!)
 *  - 14 Autonomous Bipedal Mech Security/Service Walkers patrolling sidewalks & Shrine Park!
 *  - 26 Ducted Hover Drones weaving between skyscrapers & waterfalls with searchlight cones!
 *  - 9 Sika Park Deer grazing & walking through Sakura Shrine Park & mossy riverbanks!
 *  - 22 Soaring White Cranes gliding over the waterfalls, Torii gates & Tokyo Bay!
 *  - 28 Shimmering Calico Koi Fish swimming beneath the translucent emerald river!
 */
export class CyberLifeSystem {
  readonly group = new THREE.Group();
  private dragons: DragonInstance[] = [];
  private mechs: MechAgent[] = [];
  private drones: DroneAgent[] = [];
  private deer: DeerAgent[] = [];
  private cranes: CraneAgent[] = [];
  private kois: KoiAgent[] = [];
  private tmpV = new THREE.Vector3();

  constructor(scene: THREE.Scene, assets: GameAssets) {
    scene.add(this.group);
    const tex = assets.textures;

    // -----------------------------------------------------------------------
    // 1. Massive Articulated Robotic Dragons!
    // -----------------------------------------------------------------------
    const dragonConfigs = [
      // Ryujin-01: Soars right across the hero Shibuya Scramble / Tokyo Tower / Cascade Spire vista!
      {
        scale: 1.05, center: new THREE.Vector3(24, 0, -118), rx: 145, rz: 105, baseY: 56, speed: 0.24, phase: 0.65,
        figure8: true, energyColor: 0x1ef2ff, armorTint: 0x1e2638,
      },
      // Akane-02: Crimson-Gold Mecha Dragon soaring over Shinjuku Arcology & Mountain Waterfalls!
      {
        scale: 0.92, center: new THREE.Vector3(-125, 0, -160), rx: 180, rz: 145, baseY: 88, speed: 0.19, phase: 2.8,
        figure8: true, energyColor: 0xff5a22, armorTint: 0x3b1820,
      },
      // Sora-03: Distant high-altitude emerald sentinel gliding across the far mountain amphitheater for scale!
      {
        scale: 1.32, center: new THREE.Vector3(60, 0, -340), rx: 280, rz: 120, baseY: 132, speed: 0.13, phase: 4.9,
        figure8: false, energyColor: 0x22ffbb, armorTint: 0x162b2c,
      },
    ];

    for (const cfg of dragonConfigs) {
      const clone = assets.models.creatures.cyber_dragon.clone(true);
      clone.scale.setScalar(cfg.scale);
      const necks: THREE.Object3D[] = [];
      const tails: THREE.Object3D[] = [];
      let wingL: THREE.Object3D | undefined;
      let wingLOut: THREE.Object3D | undefined;
      let wingR: THREE.Object3D | undefined;
      let wingROut: THREE.Object3D | undefined;
      let jaw: THREE.Object3D | undefined;

      clone.traverse((ch) => {
        if (ch.name === 'wing_l') wingL = ch;
        else if (ch.name === 'wing_l_outer') wingLOut = ch;
        else if (ch.name === 'wing_r') wingR = ch;
        else if (ch.name === 'wing_r_outer') wingROut = ch;
        else if (ch.name === 'dragon_jaw') jaw = ch;
        else if (ch.name.startsWith('neck_')) necks.push(ch);
        else if (ch.name.startsWith('tail_')) tails.push(ch);

        if ((ch as THREE.Mesh).isMesh) {
          const m = ch as THREE.Mesh;
          const orig = m.material as THREE.MeshStandardMaterial;
          const nm = orig?.name || '';
          if (nm.includes('dragon_armor')) {
            m.material = new THREE.MeshStandardMaterial({
              color: new THREE.Color(cfg.armorTint),
              map: tex.dragonArmorAlbedo,
              normalMap: tex.dragonArmorNormal,
              metalness: 0.88,
              roughness: 0.24,
            });
          } else if (nm.includes('dragon_energy')) {
            m.material = new THREE.MeshBasicMaterial({ color: cfg.energyColor });
          } else if (nm.includes('dragon_wing_membrane')) {
            m.material = new THREE.MeshBasicMaterial({
              color: cfg.energyColor,
              transparent: true,
              opacity: 0.44,
              side: THREE.DoubleSide,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
          }
        }
      });

      this.group.add(clone);

      // Glowing plasma wingtip trail ribbons!
      const makeTrail = () => {
        const pts = Array.from({ length: 22 }, () => new THREE.Vector3());
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: cfg.energyColor,
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
        });
        const line = new THREE.Line(geo, mat);
        line.frustumCulled = false;
        this.group.add(line);
        return { line, pts };
      };
      const tL = makeTrail();
      const tR = makeTrail();

      this.dragons.push({
        root: clone,
        wingL, wingLOut, wingR, wingROut, necks, tails, jaw,
        orbitCenter: cfg.center, rx: cfg.rx, rz: cfg.rz, baseY: cfg.baseY,
        speed: cfg.speed, phase: cfg.phase, figure8: cfg.figure8,
        trailL: tL.line, trailR: tR.line, histL: tL.pts, histR: tR.pts,
        trailInit: false,
      });
    }

    // -----------------------------------------------------------------------
    // 2. Autonomous Bipedal Mech Walkers
    // -----------------------------------------------------------------------
    const mechPaths: Array<[THREE.Vector3, THREE.Vector3]> = [
      [new THREE.Vector3(-19.5, 0.16, 26), new THREE.Vector3(-19.5, 0.16, 130)],
      [new THREE.Vector3(19.5, 0.16, -26), new THREE.Vector3(19.5, 0.16, -150)],
      [new THREE.Vector3(28, 0.16, -19.5), new THREE.Vector3(155, 0.16, -19.5)],
      [new THREE.Vector3(-28, 0.16, 19.5), new THREE.Vector3(-165, 0.16, 19.5)],
      [new THREE.Vector3(222, 0.16, -40), new THREE.Vector3(222, 0.16, -190)],
      [new THREE.Vector3(-120, 0.16, 434), new THREE.Vector3(120, 0.16, 434)],
      [new THREE.Vector3(48, 0.16, -52), new THREE.Vector3(82, 0.16, -180)],
      [new THREE.Vector3(-221, 0.16, -40), new THREE.Vector3(-221, 0.16, -180)],
      [new THREE.Vector3(25, 0.16, 222), new THREE.Vector3(180, 0.16, 222)],
      [new THREE.Vector3(-180, 0.16, -222), new THREE.Vector3(-35, 0.16, -222)],
      [new THREE.Vector3(19.5, 0.16, 45), new THREE.Vector3(19.5, 0.16, 170)],
      [new THREE.Vector3(-19.5, 0.16, -45), new THREE.Vector3(-19.5, 0.16, -170)],
      [new THREE.Vector3(158, 0.16, -78), new THREE.Vector3(198, 0.16, -195)],
      [new THREE.Vector3(-40, 0.16, 434), new THREE.Vector3(90, 0.16, 434)],
    ];

    const scanGeo = new THREE.ConeGeometry(0.9, 2.5, 10, 1, true);
    const scanMat = new THREE.MeshBasicNodeMaterial();
    scanMat.transparent = true;
    scanMat.depthWrite = false;
    scanMat.blending = THREE.AdditiveBlending;
    scanMat.side = THREE.DoubleSide;
    scanMat.colorNode = color(0x1eeaff);
    scanMat.opacityNode = pow(clamp(uv().y, 0.0, 1.0), 2.4).mul(0.11);

    mechPaths.forEach(([a, b], i) => {
      const clone = assets.models.creatures.mech_walker.clone(true);
      let head: THREE.Object3D | undefined;
      let legL: THREE.Object3D | undefined;
      let legR: THREE.Object3D | undefined;
      let armL: THREE.Object3D | undefined;
      let armR: THREE.Object3D | undefined;
      clone.traverse((ch) => {
        if (ch.name === 'mech_head') head = ch;
        else if (ch.name === 'leg_l') legL = ch;
        else if (ch.name === 'leg_r') legR = ch;
        else if (ch.name === 'arm_l') armL = ch;
        else if (ch.name === 'arm_r') armR = ch;
      });
      const beam = new THREE.Mesh(scanGeo, scanMat);
      beam.position.set(0, 1.25, -1.65);
      beam.rotation.x = 0.62;
      clone.add(beam);
      this.group.add(clone);
      this.mechs.push({
        root: clone, head, legL, legR, armL, armR,
        a, b, t: (i * 0.27) % 1, dir: i % 2 === 0 ? 1 : -1,
        speed: 1.6 + (i % 4) * 0.25, phase: i * 1.1,
      });
    });

    // -----------------------------------------------------------------------
    // 3. Weaving Autonomous Hover Drones (with searchlight beams!)
    // -----------------------------------------------------------------------
    const dLightGeo = new THREE.ConeGeometry(1.9, 9.0, 10, 1, true);
    const dLightMat = new THREE.MeshBasicNodeMaterial();
    dLightMat.transparent = true;
    dLightMat.depthWrite = false;
    dLightMat.blending = THREE.AdditiveBlending;
    dLightMat.side = THREE.DoubleSide;
    dLightMat.colorNode = color(0x38d8ff);
    dLightMat.opacityNode = pow(clamp(uv().y, 0.0, 1.0), 2.8).mul(0.08);
    for (let i = 0; i < 24; i++) {
      const clone = assets.models.creatures.drone.clone(true);
      clone.scale.setScalar(1.15);
      let rotorL: THREE.Object3D | undefined;
      let rotorR: THREE.Object3D | undefined;
      clone.traverse((ch) => {
        if (ch.name === 'rotor_l') rotorL = ch;
        else if (ch.name === 'rotor_r') rotorR = ch;
      });
      const cone = new THREE.Mesh(dLightGeo, dLightMat);
      cone.position.set(0, -4.8, -1.4);
      cone.rotation.x = 0.28;
      clone.add(cone);
      this.group.add(clone);
      this.drones.push({
        root: clone, rotorL, rotorR,
        center: new THREE.Vector3(((i % 6) - 2.5) * 95, 0, -200 + Math.floor(i / 6) * 140),
        radius: 24 + (i % 5) * 14,
        height: 15 + (i % 7) * 5.8,
        speed: 0.35 + (i % 4) * 0.14,
        phase: i * 0.85,
      });
    }

    // -----------------------------------------------------------------------
    // 4. Graceful Sika Park Deer (Sakura Shrine Park & Riverbanks!)
    // -----------------------------------------------------------------------
    const deerPairs: Array<[THREE.Vector3, THREE.Vector3]> = [
      [new THREE.Vector3(62, 0.16, -68), new THREE.Vector3(78, 0.16, -110)],
      [new THREE.Vector3(72, 0.16, -155), new THREE.Vector3(84, 0.16, -185)],
      [new THREE.Vector3(158, 0.16, -62), new THREE.Vector3(178, 0.16, -98)],
      [new THREE.Vector3(162, 0.16, -115), new THREE.Vector3(195, 0.16, -125)],
      [new THREE.Vector3(55, 0.16, -135), new THREE.Vector3(76, 0.16, -142)],
      [new THREE.Vector3(188, 0.16, -72), new THREE.Vector3(204, 0.16, -108)],
      [new THREE.Vector3(68, 0.16, -195), new THREE.Vector3(105, 0.16, -205)],
      [new THREE.Vector3(148, 0.16, -198), new THREE.Vector3(188, 0.16, -192)],
      [new THREE.Vector3(52, 0.16, -85), new THREE.Vector3(68, 0.16, -118)],
    ];
    deerPairs.forEach(([a, b], i) => {
      const clone = assets.models.creatures.sika_deer.clone(true);
      clone.scale.setScalar(1.05 + (i % 3) * 0.1);
      let neck: THREE.Object3D | undefined;
      const legs: THREE.Object3D[] = [];
      clone.traverse((ch) => {
        if (ch.name === 'neck_pivot') neck = ch;
        else if (ch.name.startsWith('leg_')) legs.push(ch);
      });
      this.group.add(clone);
      this.deer.push({ root: clone, neck, legs, a, b, t: (i * 0.31) % 1, dir: i % 2 === 0 ? 1 : -1, speed: 0.9 + (i % 3) * 0.25, phase: i * 1.3 });
    });

    // -----------------------------------------------------------------------
    // 5. Soaring Flocks of White Cranes over Waterfalls, Torii Gates & Bay!
    // -----------------------------------------------------------------------
    for (let i = 0; i < 20; i++) {
      const clone = assets.models.creatures.crane.clone(true);
      clone.scale.setScalar(1.15);
      let wingL: THREE.Object3D | undefined;
      let wingR: THREE.Object3D | undefined;
      clone.traverse((ch) => {
        if (ch.name === 'wing_l') wingL = ch;
        else if (ch.name === 'wing_r') wingR = ch;
      });
      this.group.add(clone);
      const isBay = i >= 12;
      this.cranes.push({
        root: clone, wingL, wingR,
        center: isBay ? new THREE.Vector3(0, 0, 800) : new THREE.Vector3(118, 0, -132),
        radius: isBay ? 85 + (i % 5) * 28 : 44 + (i % 6) * 14,
        y: isBay ? 24 + (i % 4) * 6 : 22 + (i % 5) * 5.5,
        speed: 0.28 + (i % 4) * 0.08,
        phase: i * 0.62,
      });
    }

    // -----------------------------------------------------------------------
    // 6. Shimmering Calico Koi Fish beneath Sakura Shrine Emerald River!
    // -----------------------------------------------------------------------
    const koiColors = [0xff6b1a, 0xffffff, 0xffd026, 0xee242c, 0xff8c42];
    for (let i = 0; i < 26; i++) {
      const clone = assets.models.creatures.koi.clone(true);
      clone.scale.setScalar(1.25 + (i % 3) * 0.22);
      let tail: THREE.Object3D | undefined;
      const c = koiColors[i % koiColors.length];
      clone.traverse((ch) => {
        if (ch.name === 'tail_fin') tail = ch;
        if ((ch as THREE.Mesh).isMesh && (ch as THREE.Mesh).name.includes('koi_body')) {
          (ch as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.15 });
        }
      });
      this.group.add(clone);
      this.kois.push({
        root: clone, tail,
        cx: 100 + (i % 4) * 12,
        cz: -195 + Math.floor(i / 4) * 20,
        rx: 5.5 + (i % 3) * 2.2,
        rz: 9.0 + (i % 4) * 2.6,
        speed: 0.55 + (i % 5) * 0.16,
        phase: i * 0.9,
      });
    }
  }

  public getNearestDragonDistance(px: number, py: number, pz: number): number {
    let best = 9999;
    for (const d of this.dragons) {
      const dist = d.root.position.distanceTo(this.tmpV.set(px, py, pz));
      if (dist < best) best = dist;
    }
    return best;
  }

  public update(dt: number, elapsed: number) {
    // 1. Robotic Dragons
    for (const d of this.dragons) {
      const t = elapsed * d.speed + d.phase;
      const x = d.orbitCenter.x + Math.sin(t) * d.rx;
      const z = d.orbitCenter.z + (d.figure8 ? Math.sin(t * 2) * d.rz * 0.58 : Math.cos(t) * d.rz);
      const y = d.baseY + Math.sin(t * 2.1) * 10.5;

      const tNext = t + 0.04;
      const nx = d.orbitCenter.x + Math.sin(tNext) * d.rx;
      const nz = d.orbitCenter.z + (d.figure8 ? Math.sin(tNext * 2) * d.rz * 0.58 : Math.cos(tNext) * d.rz);
      const ny = d.baseY + Math.sin(tNext * 2.1) * 10.5;

      d.root.position.set(x, y, z);
      d.root.lookAt(nx, ny, nz);
      // Slight graceful bank into turns (models face -Z)
      d.root.rotateY(Math.PI);
      d.root.rotateZ(Math.cos(t * 2) * 0.24);

      // Powerful slow majestic wingbeat + outer feather lag!
      const flap = Math.sin(elapsed * 2.15 + d.phase);
      const flapLag = Math.sin(elapsed * 2.15 + d.phase - 0.55);
      if (d.wingL) d.wingL.rotation.z = flap * 0.42;
      if (d.wingR) d.wingR.rotation.z = -flap * 0.42;
      if (d.wingLOut) d.wingLOut.rotation.z = flapLag * 0.36;
      if (d.wingROut) d.wingROut.rotation.z = -flapLag * 0.36;

      // Serpentine neck & 4-segment tail undulation + jaw roar pulse
      d.necks.forEach((n, idx) => {
        n.rotation.y = Math.sin(elapsed * 2.0 + d.phase - idx * 0.65) * 0.14;
        n.rotation.x = Math.cos(elapsed * 1.6 + idx * 0.4) * 0.06;
      });
      d.tails.forEach((tl, idx) => {
        tl.rotation.y = Math.sin(elapsed * 2.4 + d.phase - idx * 0.72) * 0.22;
      });
      if (d.jaw) d.jaw.rotation.x = Math.max(0, Math.sin(elapsed * 0.9 + d.phase)) * 0.28;

      // Update plasma wingtip trail histories IN-PLACE (ZERO per-frame GPU buffer allocation!)
      d.root.updateMatrixWorld(true);
      const tipL = d.wingLOut ? this.tmpV.set(-12, 0, -2).applyMatrix4(d.wingLOut.matrixWorld) : this.tmpV.set(x - 16, y, z);
      const lx = tipL.x, ly = tipL.y, lz = tipL.z;
      const tipR = d.wingROut ? this.tmpV.set(12, 0, -2).applyMatrix4(d.wingROut.matrixWorld) : this.tmpV.set(x + 16, y, z);
      const rx = tipR.x, ry = tipR.y, rz = tipR.z;
      const attrL = d.trailL.geometry.attributes.position as THREE.BufferAttribute;
      const attrR = d.trailR.geometry.attributes.position as THREE.BufferAttribute;
      if (!d.trailInit) {
        // Seed all 22 points at the wingtip on frame 1 so trails NEVER streak to (0, 0, 0)!
        for (let i = 0; i < attrL.count; i++) {
          attrL.setXYZ(i, lx, ly, lz);
          attrR.setXYZ(i, rx, ry, rz);
        }
        d.trailInit = true;
      } else {
        for (let i = attrL.count - 1; i > 0; i--) {
          attrL.setXYZ(i, attrL.getX(i - 1), attrL.getY(i - 1), attrL.getZ(i - 1));
          attrR.setXYZ(i, attrR.getX(i - 1), attrR.getY(i - 1), attrR.getZ(i - 1));
        }
        attrL.setXYZ(0, lx, ly, lz);
        attrR.setXYZ(0, rx, ry, rz);
      }
      attrL.needsUpdate = true;
      attrR.needsUpdate = true;
    }

    // 2. Autonomous Bipedal Mech Walkers
    for (const m of this.mechs) {
      const len = m.a.distanceTo(m.b) || 1;
      m.t += (m.dir * m.speed * dt) / len;
      if (m.t >= 1) { m.t = 1; m.dir = -1; }
      else if (m.t <= 0) { m.t = 0; m.dir = 1; }
      m.root.position.lerpVectors(m.a, m.b, m.t);
      const tgt = m.dir > 0 ? m.b : m.a;
      m.root.lookAt(tgt.x, m.root.position.y, tgt.z);
      m.root.rotateY(Math.PI);
      const stride = Math.sin(elapsed * 4.5 + m.phase) * 0.36;
      if (m.legL) m.legL.rotation.x = stride;
      if (m.legR) m.legR.rotation.x = -stride;
      if (m.armL) m.armL.rotation.x = -stride * 0.5;
      if (m.armR) m.armR.rotation.x = stride * 0.5;
      if (m.head) m.head.rotation.y = Math.sin(elapsed * 1.1 + m.phase) * 0.28;
    }

    // 3. Ducted Hover Drones
    for (const dr of this.drones) {
      const a = elapsed * dr.speed + dr.phase;
      const x = dr.center.x + Math.cos(a) * dr.radius;
      const z = dr.center.z + Math.sin(a) * dr.radius;
      const y = dr.height + Math.sin(elapsed * 1.8 + dr.phase) * 1.9;
      dr.root.position.set(x, y, z);
      dr.root.rotation.set(0.08, -a, 0.14);
      if (dr.rotorL) dr.rotorL.rotation.y = elapsed * 24;
      if (dr.rotorR) dr.rotorR.rotation.y = -elapsed * 24;
    }

    // 4. Grazing Sika Park Deer
    for (const d of this.deer) {
      const len = d.a.distanceTo(d.b) || 1;
      d.t += (d.dir * d.speed * dt) / len;
      if (d.t >= 1) { d.t = 1; d.dir = -1; }
      else if (d.t <= 0) { d.t = 0; d.dir = 1; }
      d.root.position.lerpVectors(d.a, d.b, d.t);
      const tgt = d.dir > 0 ? d.b : d.a;
      d.root.lookAt(tgt.x, d.root.position.y, tgt.z);
      d.root.rotateY(Math.PI);
      const g = Math.sin(elapsed * 5.2 + d.phase) * 0.32;
      d.legs.forEach((lg, idx) => {
        lg.rotation.x = idx === 0 || idx === 3 ? g : -g;
      });
      if (d.neck) d.neck.rotation.x = 0.18 + Math.max(0, Math.sin(elapsed * 0.7 + d.phase)) * 0.52;
    }

    // 5. Soaring Cranes
    for (const c of this.cranes) {
      const a = elapsed * c.speed + c.phase;
      c.root.position.set(c.center.x + Math.cos(a) * c.radius, c.y + Math.sin(elapsed * 0.9 + c.phase) * 2.2, c.center.z + Math.sin(a) * c.radius);
      c.root.rotation.set(0, -a, 0.16);
      const f = Math.sin(elapsed * 5.8 + c.phase) * 0.48;
      if (c.wingL) c.wingL.rotation.z = f;
      if (c.wingR) c.wingR.rotation.z = -f;
    }

    // 6. Swimming Koi Fish
    for (const k of this.kois) {
      const a = elapsed * k.speed + k.phase;
      const x = k.cx + Math.cos(a) * k.rx;
      const z = k.cz + Math.sin(a) * k.rz;
      k.root.position.set(x, 0.30, z); // Clearly gleaming right on/just inside emerald river surface!
      k.root.rotation.set(0, -a, 0);
      if (k.tail) k.tail.rotation.y = Math.sin(elapsed * 9.5 + k.phase) * 0.45;
    }
  }
}
