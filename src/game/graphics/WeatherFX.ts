import * as THREE from 'three/webgpu';
import { getSurfaceInfo } from '../world/CityLayout';

interface Puff {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  sizeStart: number;
  sizeEnd: number;
  kind: 'smoke' | 'spray' | 'spark' | 'petal';
}

interface SkidMark {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
}

/**
 * High-performance GPU particle FX system:
 *  - 2,400 velocity-tilted rain streaks anchored around camera
 *  - 90 expanding ground raindrop splash rings
 *  - 160 floating sakura petals in Sakura Shrine Park
 *  - Tire smoke plumes + wet asphalt rooster-tail spray (InstancedMesh)
 *  - Orange wall-scrape sparks (InstancedMesh)
 *  - Persistent dark rubber skidmark quad pool
 */
export class WeatherFX {
  readonly group = new THREE.Group();

  private rainGeo: THREE.BufferGeometry;
  private rainLines: THREE.LineSegments;
  private rainPos: Float32Array;
  private rainSeeds: Float32Array;
  private readonly rainCount = 1350;
  private readonly rainBox = 72;

  private splashMesh: THREE.InstancedMesh;
  private splashData: Array<{ x: number; z: number; y: number; phase: number; speed: number }> = [];
  private readonly splashCount = 80;

  private puffMesh: THREE.InstancedMesh;
  private sparkMesh: THREE.InstancedMesh;
  private petalMesh: THREE.InstancedMesh;
  private puffs: Puff[] = [];
  private sparks: Puff[] = [];
  private petals: Array<{ pos: THREE.Vector3; phase: number; speed: number; rot: THREE.Euler }> = [];
  private readonly maxPuffs = 180;
  private readonly maxSparks = 80;
  private readonly maxPetals = 140;

  private skids: SkidMark[] = [];
  private skidCursor = 0;
  private readonly maxSkids = 220;

  private tmpMat = new THREE.Matrix4();
  private tmpQuat = new THREE.Quaternion();
  private tmpScale = new THREE.Vector3();
  private tmpColor = new THREE.Color();
  private tmpEuler = new THREE.Euler();

  constructor(scene: THREE.Scene, smokeTex: THREE.Texture, petalTex: THREE.Texture) {
    scene.add(this.group);

    // 1. Rain Streaks (LineSegments with per-drop seed)
    this.rainPos = new Float32Array(this.rainCount * 6);
    this.rainSeeds = new Float32Array(this.rainCount * 4);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainSeeds[i * 4 + 0] = (Math.random() - 0.5) * this.rainBox;
      this.rainSeeds[i * 4 + 1] = Math.random() * 44;
      this.rainSeeds[i * 4 + 2] = (Math.random() - 0.5) * this.rainBox;
      this.rainSeeds[i * 4 + 3] = 24 + Math.random() * 14; // fall speed
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    // 1. Rain Streaks (fine cinema raindrops anchored around camera)
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbfd8ff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);

    // 2. Expanding Splash Rings on Wet Asphalt
    const ringGeo = new THREE.RingGeometry(0.18, 0.25, 12);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc8e4ff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.splashMesh = new THREE.InstancedMesh(ringGeo, ringMat, this.splashCount);
    this.splashMesh.frustumCulled = false;
    for (let i = 0; i < this.splashCount; i++) {
      this.splashData.push({
        x: (Math.random() - 0.5) * 44,
        z: (Math.random() - 0.5) * 44,
        y: 0.03,
        phase: Math.random(),
        speed: 1.8 + Math.random() * 1.4,
      });
    }
    this.group.add(this.splashMesh);

    // 3. Tire Smoke / Wet Rooster-Tail Spray Pool
    const puffGeo = new THREE.PlaneGeometry(1, 1);
    const puffMat = new THREE.MeshBasicMaterial({
      map: smokeTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      color: 0xd8e2f0,
    });
    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, this.maxPuffs);
    this.puffMesh.frustumCulled = false;
    for (let i = 0; i < this.maxPuffs; i++) {
      this.puffs.push({
        active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        life: 0, maxLife: 1, sizeStart: 0.5, sizeEnd: 2.5, kind: 'smoke',
      });
    }
    this.group.add(this.puffMesh);

    // 4. Wall-Scrape / Exhaust Sparks
    const spGeo = new THREE.BoxGeometry(0.08, 0.08, 0.55);
    const spMat = new THREE.MeshBasicMaterial({
      color: 0xffaa38,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(spGeo, spMat, this.maxSparks);
    this.sparkMesh.frustumCulled = false;
    for (let i = 0; i < this.maxSparks; i++) {
      this.sparks.push({
        active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        life: 0, maxLife: 0.35, sizeStart: 1, sizeEnd: 0.1, kind: 'spark',
      });
    }
    this.group.add(this.sparkMesh);

    // 5. Floating Sakura Petals (Shrine Park + Bayfront!)
    const petGeo = new THREE.PlaneGeometry(0.28, 0.24);
    const petMat = new THREE.MeshBasicMaterial({
      map: petalTex,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
      color: 0xffc8dc,
    });
    this.petalMesh = new THREE.InstancedMesh(petGeo, petMat, this.maxPetals);
    this.petalMesh.frustumCulled = false;
    for (let i = 0; i < this.maxPetals; i++) {
      this.petals.push({
        pos: new THREE.Vector3(60 + Math.random() * 200, Math.random() * 14, -220 + Math.random() * 180),
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.9,
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      });
    }
    this.group.add(this.petalMesh);

    // 6. Skidmark Quad Pool
    const skidGeo = new THREE.PlaneGeometry(0.32, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c10,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    for (let i = 0; i < this.maxSkids; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.visible = false;
      this.group.add(m);
      this.skids.push({ mesh: m, active: false, age: 0 });
    }
  }

  public spawnPuff(pos: THREE.Vector3, vel: THREE.Vector3, kind: 'smoke' | 'spray', sizeStart = 0.55, sizeEnd = 3.0) {
    for (let i = 0; i < this.maxPuffs; i++) {
      const p = this.puffs[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(pos);
        p.vel.copy(vel);
        p.life = 0;
        p.maxLife = kind === 'smoke' ? 0.9 + Math.random() * 0.45 : 0.45 + Math.random() * 0.25;
        p.sizeStart = sizeStart;
        p.sizeEnd = sizeEnd;
        p.kind = kind;
        return;
      }
    }
  }

  public spawnSparks(pos: THREE.Vector3, normal: THREE.Vector3, count = 8) {
    let spawned = 0;
    for (let i = 0; i < this.maxSparks && spawned < count; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        s.pos.copy(pos);
        s.vel.set(
          normal.x * (4 + Math.random() * 9) + (Math.random() - 0.5) * 8,
          2.5 + Math.random() * 6.5,
          normal.z * (4 + Math.random() * 9) + (Math.random() - 0.5) * 8
        );
        s.life = 0;
        s.maxLife = 0.25 + Math.random() * 0.28;
        spawned++;
      }
    }
  }

  public addSkidmark(x: number, y: number, z: number, heading: number) {
    const s = this.skids[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.maxSkids;
    s.active = true;
    s.age = 0;
    s.mesh.visible = true;
    s.mesh.position.set(x, y + 0.032, z);
    s.mesh.rotation.set(0, heading, 0);
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    carPos: THREE.Vector3,
    carVel: THREE.Vector3,
    rainIntensity: number,
    elapsedTime: number,
    windSpeed = 4.0,
    carDamage = 0,
    inTunnel = false
  ) {
    const camPos = camera.position;
    const half = this.rainBox * 0.5;
    const showRain = rainIntensity > 0.02 && !inTunnel;
    this.rainLines.visible = showRain;
    this.splashMesh.visible = showRain;

    // 1. Update wind-slanted, velocity-tilted rain streaks
    if (showRain) {
      const mat = this.rainLines.material as THREE.LineBasicMaterial;
      mat.opacity = 0.08 + rainIntensity * 0.24;
      const activeDrops = Math.floor(this.rainCount * Math.min(1, 0.24 + rainIntensity * 0.76));
      const windX = -windSpeed * 0.68 - carVel.x * 0.16;
      const windZ = -windSpeed * 0.38 - carVel.z * 0.16;
      const streakLen = 0.44 + rainIntensity * 0.42;

      for (let i = 0; i < this.rainCount; i++) {
        if (i >= activeDrops) {
          this.rainPos[i * 6 + 1] = -999;
          this.rainPos[i * 6 + 4] = -999;
          continue;
        }
        const idx = i * 4;
        let rx = this.rainSeeds[idx + 0];
        let ry = this.rainSeeds[idx + 1];
        let rz = this.rainSeeds[idx + 2];
        const spd = this.rainSeeds[idx + 3] * (0.75 + rainIntensity * 0.6);

        rx += windX * dt;
        ry -= spd * dt;
        rz += windZ * dt;

        // Wrap relative to camera box
        const dx = rx - camPos.x;
        const dz = rz - camPos.z;
        if (dx < -half) rx += this.rainBox;
        if (dx > half) rx -= this.rainBox;
        if (dz < -half) rz += this.rainBox;
        if (dz > half) rz -= this.rainBox;
        if (ry < camPos.y - 12 || ry > camPos.y + 34) {
          ry = camPos.y + 22 + Math.random() * 12;
          rx = camPos.x + (Math.random() - 0.5) * this.rainBox;
          rz = camPos.z + (Math.random() - 0.5) * this.rainBox;
        }

        this.rainSeeds[idx + 0] = rx;
        this.rainSeeds[idx + 1] = ry;
        this.rainSeeds[idx + 2] = rz;

        const p = i * 6;
        this.rainPos[p + 0] = rx;
        this.rainPos[p + 1] = ry;
        this.rainPos[p + 2] = rz;
        this.rainPos[p + 3] = rx - windX * 0.032 * streakLen;
        this.rainPos[p + 4] = ry + spd * 0.036 * streakLen;
        this.rainPos[p + 5] = rz - windZ * 0.032 * streakLen;
      }
      (this.rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      // 2. Splash Rings on road around car
      for (let i = 0; i < this.splashCount; i++) {
        const sp = this.splashData[i];
        sp.phase += dt * sp.speed * (0.6 + rainIntensity * 0.9);
        if (sp.phase >= 1.0) {
          sp.phase -= 1.0;
          sp.x = carPos.x + (Math.random() - 0.5) * 42;
          sp.z = carPos.z + (Math.random() - 0.5) * 42;
          sp.y = getSurfaceInfo(sp.x, sp.z, carPos.y).height + 0.035;
        }
        const sc = 0.25 + sp.phase * 1.45;
        this.tmpScale.set(sc, 1, sc);
        this.tmpQuat.identity();
        this.tmpMat.compose(this.tmpColor.setRGB(sp.x, sp.y, sp.z) as unknown as THREE.Vector3, this.tmpQuat, this.tmpScale);
        // Set position explicitly
        this.tmpMat.setPosition(sp.x, sp.y, sp.z);
        this.splashMesh.setMatrixAt(i, this.tmpMat);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Billboarded Smoke / Spray puffs
    for (let i = 0; i < this.maxPuffs; i++) {
      const p = this.puffs[i];
      if (!p.active) {
        this.tmpMat.makeScale(0, 0, 0);
        this.puffMesh.setMatrixAt(i, this.tmpMat);
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.tmpMat.makeScale(0, 0, 0);
        this.puffMesh.setMatrixAt(i, this.tmpMat);
        continue;
      }
      const t = p.life / p.maxLife;
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 2.2);
      p.vel.y += (p.kind === 'smoke' ? 0.9 : -1.5) * dt;
      const sc = THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, t) * (1.0 - t * 0.25);
      this.tmpScale.set(sc, sc, 1);
      this.tmpMat.compose(p.pos, camera.quaternion, this.tmpScale);
      this.puffMesh.setMatrixAt(i, this.tmpMat);
      const bright = p.kind === 'spray' ? 0.85 : 0.95;
      this.tmpColor.setRGB(bright * (1 - t * 0.4), bright * (1 - t * 0.35), bright * (1 - t * 0.25));
      this.puffMesh.setColorAt(i, this.tmpColor);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;

    // 4. Sparks
    for (let i = 0; i < this.maxSparks; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        this.tmpMat.makeScale(0, 0, 0);
        this.sparkMesh.setMatrixAt(i, this.tmpMat);
        continue;
      }
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.tmpMat.makeScale(0, 0, 0);
        this.sparkMesh.setMatrixAt(i, this.tmpMat);
        continue;
      }
      s.vel.y -= 18 * dt;
      s.pos.addScaledVector(s.vel, dt);
      const t = 1 - s.life / s.maxLife;
      this.tmpScale.set(t, t, Math.max(0.3, s.vel.length() * 0.08));
      const dir = s.vel.clone().normalize();
      this.tmpQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      this.tmpMat.compose(s.pos, this.tmpQuat, this.tmpScale);
      this.sparkMesh.setMatrixAt(i, this.tmpMat);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;

    // 5. Floating wind-driven Sakura Petals near Sakura Shrine Park
    const petalWind = Math.max(0.6, windSpeed * 0.28);
    for (let i = 0; i < this.maxPetals; i++) {
      const pt = this.petals[i];
      pt.pos.x += (Math.sin(elapsedTime * 0.8 + pt.phase) * 1.1 - petalWind * 0.85) * dt;
      pt.pos.y -= pt.speed * (1.0 + windSpeed * 0.04) * dt;
      pt.pos.z += (Math.cos(elapsedTime * 0.65 + pt.phase) * 0.9 - petalWind * 0.32) * dt;
      if (pt.pos.y < 0.2) {
        pt.pos.y = 10 + Math.random() * 8;
        pt.pos.x = 60 + Math.random() * 210;
        pt.pos.z = -240 + Math.random() * 210;
      }
      pt.rot.x += dt * (1.5 + windSpeed * 0.14);
      pt.rot.y += dt * (2.1 + windSpeed * 0.12);
      this.tmpEuler.copy(pt.rot);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.set(1, 1, 1);
      this.tmpMat.compose(pt.pos, this.tmpQuat, this.tmpScale);
      this.petalMesh.setMatrixAt(i, this.tmpMat);
    }
    this.petalMesh.instanceMatrix.needsUpdate = true;

    // Rain droplet rebound mist off wet car hood/roof in heavy rain!
    if (showRain && rainIntensity > 0.38 && Math.random() < rainIntensity * 0.35) {
      this.spawnPuff(
        new THREE.Vector3(
          carPos.x + (Math.random() - 0.5) * 1.4,
          carPos.y + 1.08,
          carPos.z + (Math.random() - 0.5) * 2.4
        ),
        new THREE.Vector3(carVel.x * 0.35 - windSpeed * 0.15, 0.9 + Math.random() * 0.7, carVel.z * 0.35),
        'spray',
        0.18,
        0.55
      );
    }

    // Engine damage steam/smoke plume rising from hood when car is heavily damaged!
    if (carDamage > 0.42 && Math.random() < (carDamage - 0.35) * 0.45) {
      this.spawnPuff(
        new THREE.Vector3(carPos.x + (Math.random() - 0.5) * 0.6, carPos.y + 0.95, carPos.z),
        new THREE.Vector3(carVel.x * 0.18 + (Math.random() - 0.5) * 0.5, 2.2 + Math.random() * 1.2, carVel.z * 0.18),
        'smoke',
        0.42,
        1.95
      );
    }

    // 6. Slowly fade oldest skidmarks
    for (let i = 0; i < this.maxSkids; i++) {
      const sk = this.skids[i];
      if (!sk.active) continue;
      sk.age += dt;
      if (sk.age > 32) {
        sk.active = false;
        sk.mesh.visible = false;
      }
    }
  }

  public dispose() {
    this.rainGeo.dispose();
    (this.rainLines.material as THREE.Material).dispose();
    this.splashMesh.geometry.dispose();
    (this.splashMesh.material as THREE.Material).dispose();
    this.puffMesh.geometry.dispose();
    (this.puffMesh.material as THREE.Material).dispose();
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.petalMesh.geometry.dispose();
    (this.petalMesh.material as THREE.Material).dispose();
  }
}
