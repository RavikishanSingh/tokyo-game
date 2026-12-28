import * as THREE from 'three/webgpu';
import {
  Fn,
  vec2,
  vec3,
  float,
  mix,
  sin,
  cos,
  clamp,
  pow,
  dot,
  normalize,
  uv,
  texture,
  positionWorld,
  cameraPosition,
  time,
} from 'three/tsl';

export interface WaterfallSpec {
  x: number;
  yTop: number;
  yBottom: number;
  z: number;
  width: number;
  rotY: number;
}

/**
 * WebGPU TSL Waterfalls, Translucent Emerald Koi River, Billowing Plunge Mist,
 * Atmospheric Volumetric Light Shafts & Bioluminescent Forest Spores!
 */
export class WaterAndNatureFX {
  readonly group = new THREE.Group();
  private mistParticles: Array<{ pos: THREE.Vector3; phase: number; speed: number; baseY: number; baseX: number; baseZ: number; scale: number }> = [];
  private mistMesh: THREE.InstancedMesh;
  private sporeMesh: THREE.InstancedMesh;
  private spores: Array<{ pos: THREE.Vector3; phase: number; radius: number }> = [];
  private rayMats: THREE.MeshBasicMaterial[] = [];
  private tmpMat = new THREE.Matrix4();
  private tmpScale = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    waterfallTex: THREE.Texture,
    smokeTex: THREE.Texture,
    riverBedTex: THREE.Texture,
    waterfalls: WaterfallSpec[]
  ) {
    scene.add(this.group);

    // 1. Animated WebGPU TSL Translucent Turquoise-Foam Waterfall Shader
    const makeWaterfallMat = (speedMult: number) => {
      const mat = new THREE.MeshBasicNodeMaterial();
      mat.transparent = true;
      mat.depthWrite = false;
      mat.side = THREE.DoubleSide;

      const u = uv().x;
      const v = uv().y;
      const scroll1 = vec2(u.mul(1.6), v.mul(1.4).add(time.mul(0.95 * speedMult)));
      const scroll2 = vec2(u.mul(2.8).add(sin(v.mul(7.0).add(time.mul(1.4))).mul(0.05)), v.mul(2.1).add(time.mul(1.55 * speedMult)));
      const f1 = texture(waterfallTex, scroll1).a;
      const f2 = texture(waterfallTex, scroll2).a;
      const foam = clamp(f1.mul(0.62).add(f2.mul(0.50)), 0.0, 1.0);
      // Smooth feathered left/right & plunge fade so edges dissolve naturally into mist!
      const edgeFade = pow(sin(u.mul(Math.PI)), 1.6);
      const crestFoam = pow(v, 3.8).mul(0.55);
      const baseFoam = pow(float(1.0).sub(v), 2.8).mul(0.85);
      const intensity = clamp(foam.mul(0.75).add(crestFoam).add(baseFoam), 0.0, 1.0);

      const deepAqua = vec3(0.08, 0.52, 0.68);
      const brightMist = vec3(0.78, 0.96, 1.0);
      mat.colorNode = mix(deepAqua, brightMist, clamp(intensity.mul(0.88), 0.0, 1.0));
      mat.opacityNode = intensity.mul(edgeFade).mul(0.68);
      return mat;
    };

    const wfMatMain = makeWaterfallMat(1.0);
    const wfMatFast = makeWaterfallMat(1.35);

    for (let i = 0; i < waterfalls.length; i++) {
      const wf = waterfalls[i];
      const h = wf.yTop - wf.yBottom;
      const geo = new THREE.PlaneGeometry(wf.width, h, 2, 4);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < posAttr.count; vi++) {
        const yNorm = (posAttr.getY(vi) + h * 0.5) / h;
        const curveOut = (1.0 - yNorm * yNorm) * Math.min(5.0, h * 0.12);
        posAttr.setZ(vi, curveOut);
      }
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, i % 2 === 0 ? wfMatMain : wfMatFast);
      mesh.position.set(wf.x, (wf.yTop + wf.yBottom) * 0.5, wf.z);
      mesh.rotation.y = wf.rotY;
      this.group.add(mesh);

      // Rich plunge pool mist cloud concealing base seam!
      const count = Math.min(8, Math.max(4, Math.floor(wf.width / 3.8)));
      const outX = Math.sin(wf.rotY) * Math.min(5.0, h * 0.12);
      const outZ = Math.cos(wf.rotY) * Math.min(5.0, h * 0.12);
      for (let m = 0; m < count; m++) {
        const spread = ((m / Math.max(1, count - 1)) - 0.5) * wf.width * 1.1;
        const bx = wf.x + outX + Math.cos(wf.rotY) * spread;
        const bz = wf.z + outZ - Math.sin(wf.rotY) * spread;
        this.mistParticles.push({
          pos: new THREE.Vector3(bx, wf.yBottom + 3.0, bz),
          baseX: bx, baseY: wf.yBottom + 2.2, baseZ: bz,
          phase: Math.random() * 6.28,
          speed: 0.42 + Math.random() * 0.35,
          scale: 9.5 + Math.min(18, wf.width * 0.55),
        });
      }
    }

    // -----------------------------------------------------------------------
    // 2. Translucent Emerald Sakura Shrine River Channel + Cobblestone Bed (OPEN channel!)
    // -----------------------------------------------------------------------
    riverBedTex.repeat.set(8, 12);
    const bedMat = new THREE.MeshStandardMaterial({
      map: riverBedTex,
      roughness: 0.85,
      color: 0x165e54,
    });
    const riverBed = new THREE.Mesh(new THREE.PlaneGeometry(54, 152), bedMat);
    riverBed.rotation.x = -Math.PI / 2;
    riverBed.position.set(118, -0.35, -132);
    this.group.add(riverBed);

    const riverMat = new THREE.MeshStandardNodeMaterial();
    riverMat.transparent = true;
    riverMat.roughness = 0.14;
    riverMat.metalness = 0.16;
    riverMat.colorNode = Fn(() => {
      const wp = positionWorld.xz;
      const w1 = sin(wp.y.mul(0.28).add(time.mul(2.1))).mul(cos(wp.x.mul(0.22).sub(time.mul(1.4))));
      const w2 = sin(wp.x.mul(0.45).add(wp.y.mul(0.32)).add(time.mul(2.8)));
      const rip = w1.mul(0.5).add(w2.mul(0.5)).mul(0.5).add(0.5);
      const vd = normalize(cameraPosition.sub(positionWorld));
      const fres = pow(float(1.0).sub(clamp(dot(vec3(0.0, 1.0, 0.0), vd), 0.0, 1.0)), 2.6);
      const emerald = vec3(0.02, 0.44, 0.39);
      const foam = vec3(0.28, 0.88, 0.84);
      return mix(emerald, foam, fres.mul(0.34).add(rip.mul(0.32)));
    })();
    riverMat.emissiveNode = vec3(0.015, 0.16, 0.14);
    riverMat.opacityNode = float(0.84);
    const riverSurf = new THREE.Mesh(new THREE.PlaneGeometry(54, 150), riverMat);
    riverSurf.rotation.x = -Math.PI / 2;
    riverSurf.position.set(118, 0.22, -132); // Cleanly visible above ground plane (y=0) right beneath arched bridge!
    this.group.add(riverSurf);

    // Glowing submerged cyan shoreline river strip lights
    const shoreGlowMat = new THREE.MeshBasicMaterial({ color: 0x22e8c8, transparent: true, opacity: 0.45 });
    for (const sx of [92.5, 143.5]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 142), shoreGlowMat);
      strip.position.set(sx, 0.22, -132);
      this.group.add(strip);
    }

    // -----------------------------------------------------------------------
    // 3. Billowing Waterfall Plunge Mist Billboards (InstancedMesh)
    // -----------------------------------------------------------------------
    const mistGeo = new THREE.PlaneGeometry(1, 1);
    const mistMat = new THREE.MeshBasicMaterial({
      map: smokeTex,
      color: 0xcff4ff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, Math.max(1, this.mistParticles.length));
    this.mistMesh.frustumCulled = false;
    this.group.add(this.mistMesh);

    // -----------------------------------------------------------------------
    // 4. Atmospheric Volumetric Light Shafts (Cyber Canyon God-Rays!)
    // -----------------------------------------------------------------------
    const rayGeo = new THREE.ConeGeometry(16, 120, 12, 1, true);
    const raySpots: Array<[number, number, number, number, number]> = [
      [118, 52, -165, 0.22, 0x72f2ff],
      [-55, 58, -58, -0.18, 0x80d8ff],
      [65, 56, -72, 0.25, 0xff9ec4],
      [-185, 62, -185, -0.22, 0x99ccff],
      [168, 65, -168, 0.15, 0xffc88a],
    ];
    for (const [rx, ry, rz, tilt, col] of raySpots) {
      const rm = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ray = new THREE.Mesh(rayGeo, rm);
      ray.position.set(rx, ry, rz);
      ray.rotation.z = tilt;
      this.group.add(ray);
      this.rayMats.push(rm);
    }

    // -----------------------------------------------------------------------
    // 5. Bioluminescent Floating Forest Spores (Sakura Park & River Sanctuary!)
    // -----------------------------------------------------------------------
    const sporeCount = 110;
    const spGeo = new THREE.OctahedronGeometry(0.14, 0);
    const spMat = new THREE.MeshBasicMaterial({
      color: 0x56ffe0,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sporeMesh = new THREE.InstancedMesh(spGeo, spMat, sporeCount);
    this.sporeMesh.frustumCulled = false;
    for (let i = 0; i < sporeCount; i++) {
      this.spores.push({
        pos: new THREE.Vector3(38 + Math.random() * 185, 0.8 + Math.random() * 11, -225 + Math.random() * 195),
        phase: Math.random() * 6.28,
        radius: 0.8 + Math.random() * 1.4,
      });
    }
    this.group.add(this.sporeMesh);
  }

  public update(elapsed: number, camera: THREE.PerspectiveCamera, neonBoost: number) {
    // Billboard plunge pool mist clouds gently breathing upward
    for (let i = 0; i < this.mistParticles.length; i++) {
      const mp = this.mistParticles[i];
      const t = (elapsed * mp.speed + mp.phase) % (Math.PI * 2);
      const lift = (Math.sin(t) * 0.5 + 0.5) * mp.scale * 0.45;
      mp.pos.set(mp.baseX + Math.cos(t * 0.7) * 1.8, mp.baseY + lift, mp.baseZ + Math.sin(t * 0.7) * 1.8);
      const sc = mp.scale * (0.85 + 0.3 * Math.sin(t * 1.3));
      this.tmpScale.set(sc, sc * 0.72, 1);
      this.tmpMat.compose(mp.pos, camera.quaternion, this.tmpScale);
      this.mistMesh.setMatrixAt(i, this.tmpMat);
    }
    this.mistMesh.instanceMatrix.needsUpdate = true;

    // Gentle volumetric god-ray visibility matched to time/rain atmosphere
    const rOp = neonBoost < 0.2 ? 0.020 : (neonBoost > 1.0 ? 0.028 : 0.032);
    for (const rm of this.rayMats) rm.opacity = rOp;

    // Floating glowing forest spores
    const sporeVis = neonBoost > 0.25;
    this.sporeMesh.visible = sporeVis;
    if (sporeVis) {
      for (let i = 0; i < this.spores.length; i++) {
        const sp = this.spores[i];
        const y = sp.pos.y + Math.sin(elapsed * 1.4 + sp.phase) * 0.9;
        const x = sp.pos.x + Math.cos(elapsed * 0.65 + sp.phase) * sp.radius;
        const z = sp.pos.z + Math.sin(elapsed * 0.55 + sp.phase) * sp.radius;
        const s = 0.65 + 0.5 * Math.sin(elapsed * 3.8 + sp.phase);
        this.tmpScale.set(s, s, s);
        this.tmpMat.makeTranslation(x, y, z);
        this.tmpMat.scale(this.tmpScale);
        this.sporeMesh.setMatrixAt(i, this.tmpMat);
      }
      this.sporeMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
