import * as THREE from 'three/webgpu';
import { CarSpec } from '../types';
import { VehiclePhysics } from '../physics/VehiclePhysics';

/**
 * Visual rig wrapping a Blender-sculpted hero car GLB:
 *  - Metallic clearcoat paint swap
 *  - Steerable front knuckles (`steer_fl/fr`), spinning rims/tires (`wheel_*`)
 *  - Independent wheel suspension vertical compression
 *  - Body pitch (squat/dive), roll, and heave
 *  - Blazing brake lights, headlights + real SpotLight beams & soft volumetric cones!
 *  - Exhaust shift-backfire & nitro blue-cyan flames!
 *  - Soft under-car ambient occlusion contact shadow grounding the car onto wet asphalt!
 */
export class VehicleVisual {
  readonly root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private model: THREE.Group | null = null;
  private paintMats: THREE.MeshPhysicalMaterial[] = [];
  private brakeMats: THREE.MeshStandardMaterial[] = [];
  private headlightMats: THREE.MeshStandardMaterial[] = [];
  private tailMats: THREE.MeshStandardMaterial[] = [];
  private steerNodes: THREE.Object3D[] = [];
  private wheelNodes: THREE.Object3D[] = [];
  private baseWheelY: number[] = [];

  private spotL: THREE.SpotLight | null = null;
  private spotR: THREE.SpotLight | null = null;
  private groundBeam: THREE.Mesh | null = null;
  private flames: THREE.Mesh[] = [];
  private contactShadow: THREE.Mesh;
  private plateTex: THREE.Texture | null = null;

  constructor(private isPlayer: boolean, flareTex?: THREE.Texture, plateTex?: THREE.Texture) {
    this.root.add(this.bodyPivot);
    this.plateTex = plateTex ?? null;

    // Grounded soft ambient-occlusion contact shadow underneath chassis (placed above road strips!)
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 256;
    const ctx = shadowCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 256);
    const g = ctx.createRadialGradient(64, 128, 12, 64, 128, 114);
    g.addColorStop(0, 'rgba(0,0,0,0.92)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.52)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    const sTex = new THREE.CanvasTexture(shadowCanvas);
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 5.15),
      new THREE.MeshBasicMaterial({ map: sTex, transparent: true, depthWrite: false, opacity: 0.78 })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.045;
    this.root.add(this.contactShadow);

    // Balanced LED headlight SpotLights (crisp road pool without washing pedestrians white!)
    if (this.isPlayer) {
      this.spotL = new THREE.SpotLight(0xeef6ff, 26, 48, Math.PI * 0.21, 0.72, 1.8);
      this.spotL.position.set(-0.72, 0.62, -2.0);
      this.spotL.target.position.set(-0.6, -0.35, -24);
      this.bodyPivot.add(this.spotL, this.spotL.target);

      this.spotR = new THREE.SpotLight(0xeef6ff, 26, 48, Math.PI * 0.21, 0.72, 1.8);
      this.spotR.position.set(0.72, 0.62, -2.0);
      this.spotR.target.position.set(0.6, -0.35, -24);
      this.bodyPivot.add(this.spotR, this.spotR.target);

      // Soft feathered ground headlight wash projected directly onto the wet asphalt!
      if (flareTex) {
        const beamMat = new THREE.MeshBasicMaterial({
          map: flareTex,
          color: 0xd8ecff,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        this.groundBeam = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 16.0), beamMat);
        this.groundBeam.rotation.x = -Math.PI / 2;
        this.groundBeam.position.set(0, 0.055, -9.8);
        this.root.add(this.groundBeam);
      }
    }

    // Exhaust backfire / Nitro flame cones
    const flGeo = new THREE.ConeGeometry(0.11, 0.85, 8);
    flGeo.rotateX(Math.PI / 2);
    flGeo.translate(0, 0, 0.42);
    const flMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const sx of [-0.56, 0.56]) {
      const f = new THREE.Mesh(flGeo, flMat);
      f.position.set(sx, 0.26, 2.28);
      f.visible = false;
      this.bodyPivot.add(f);
      this.flames.push(f);
    }
  }

  public setModel(template: THREE.Group, paintHex: string) {
    if (this.model) {
      this.bodyPivot.remove(this.model);
    }
    this.paintMats = [];
    this.brakeMats = [];
    this.headlightMats = [];
    this.tailMats = [];
    this.steerNodes = [];
    this.wheelNodes = [];
    this.baseWheelY = [];

    const clone = template.clone(true);
    clone.traverse((ch) => {
      if (ch.name === 'steer_fl' || ch.name === 'steer_fr') {
        this.steerNodes.push(ch);
      }
      if (ch.name === 'wheel_fl' || ch.name === 'wheel_fr' || ch.name === 'wheel_rl' || ch.name === 'wheel_rr') {
        this.wheelNodes.push(ch);
        this.baseWheelY.push(ch.position.y);
      }
      if (!(ch as THREE.Mesh).isMesh) return;
      const mesh = ch as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const orig = mesh.material as THREE.MeshStandardMaterial;
      const mn = orig?.name || '';

      if (mn.includes('paint_body')) {
        // Upgrade hero car paint to glossy metallic clearcoat MeshPhysicalMaterial!
        const pm = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(paintHex),
          metalness: 0.72,
          roughness: 0.22,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 1.0,
          envMapIntensity: 1.9,
        });
        mesh.material = pm;
        this.paintMats.push(pm);
      } else if (mn.includes('license_plate')) {
        mesh.material = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.6 });
      } else if (mn.includes('car_glass')) {
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#0a1220'),
          metalness: 0.25,
          roughness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          transparent: true,
          opacity: 0.82,
        });
      } else if (mn.includes('brake_lights')) {
        const bm = orig.clone();
        bm.emissive = new THREE.Color('#ff1018');
        bm.emissiveIntensity = 1.1;
        mesh.material = bm;
        this.brakeMats.push(bm);
      } else if (mn.includes('headlights_led')) {
        const hm = orig.clone();
        hm.emissive = new THREE.Color('#f4f9ff');
        hm.emissiveIntensity = 6.5;
        mesh.material = hm;
        this.headlightMats.push(hm);
      } else if (mn.includes('taillights_led')) {
        const tm = orig.clone();
        tm.emissive = new THREE.Color('#ff1822');
        tm.emissiveIntensity = 3.2;
        mesh.material = tm;
        this.tailMats.push(tm);
      }
    });

    this.model = clone;
    this.bodyPivot.add(clone);

    // Add crisp Japanese license plate quad flush on rear bumper (local geometry space, rotation-independent!)
    if (this.plateTex) {
      const oldPlate = this.bodyPivot.getObjectByName('jp_plate_decal');
      if (oldPlate) this.bodyPivot.remove(oldPlate);
      const plateMesh = clone.getObjectByName('license_plate') as THREE.Mesh | undefined;
      let plateY = 0.50;
      let plateZ = 2.38;
      if (plateMesh && plateMesh.geometry) {
        plateMesh.geometry.computeBoundingBox();
        const bb = plateMesh.geometry.boundingBox;
        if (bb) {
          plateY = (bb.min.y + bb.max.y) * 0.5 + plateMesh.position.y;
          plateZ = bb.max.z + plateMesh.position.z + 0.025;
        }
      }
      const pDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(0.38, 0.19),
        new THREE.MeshBasicMaterial({ map: this.plateTex })
      );
      pDecal.name = 'jp_plate_decal';
      pDecal.position.set(0, plateY, plateZ);
      this.bodyPivot.add(pDecal);
    }
  }

  public setPaint(hex: string) {
    for (const pm of this.paintMats) {
      pm.color.set(hex);
    }
  }

  public syncFromPhysics(p: VehiclePhysics, headlightsOn: boolean, elapsed: number) {
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(0, p.heading, 0);

    // Body pitch (squat/dive), roll, heave
    this.bodyPivot.position.y = p.heave;
    this.bodyPivot.rotation.set(p.pitch, 0, p.roll);

    // Steering knuckles
    for (const sn of this.steerNodes) {
      sn.rotation.y = p.steerAngle;
    }

    // Spinning wheels + suspension travel
    for (let i = 0; i < this.wheelNodes.length; i++) {
      const wn = this.wheelNodes[i];
      wn.rotation.x = p.wheelSpin;
      const comp = p.wheelCompress[i] ?? 0;
      wn.position.y = this.baseWheelY[i] - comp * 0.55;
    }

    // Brake light flare
    for (const bm of this.brakeMats) {
      bm.emissiveIntensity = p.braking ? 8.5 : (headlightsOn ? 1.8 : 0.35);
    }
    for (const tm of this.tailMats) {
      tm.emissiveIntensity = p.braking ? 6.0 : (headlightsOn ? 3.4 : 0.6);
    }
    for (const hm of this.headlightMats) {
      hm.emissiveIntensity = headlightsOn ? 7.5 : 0.4;
    }

    // Headlight SpotLights & soft asphalt wash
    if (this.spotL && this.spotR) {
      this.spotL.intensity = headlightsOn ? 26 : 0;
      this.spotR.intensity = headlightsOn ? 26 : 0;
    }
    if (this.groundBeam) {
      this.groundBeam.visible = headlightsOn;
    }

    // Nitro / Backfire exhaust flames
    const showFlame = p.nitroActive || p.backfireTimer > 0;
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      f.visible = showFlame;
      if (showFlame) {
        const flicker = 0.8 + 0.55 * Math.sin(elapsed * 65 + i * 3.1);
        f.scale.set(1, 1, (p.nitroActive ? 1.65 : 0.85) * flicker);
        (f.material as THREE.MeshBasicMaterial).color.setHex(p.nitroActive ? 0x38bdf8 : 0xff7b22);
      }
    }

    // Hide contact shadow softly when airborne
    this.contactShadow.visible = p.y < 10 && p.grounded;
  }

  public getRearWheelWorldPositions(spec: CarSpec): [THREE.Vector3, THREE.Vector3] {
    this.root.updateMatrixWorld(true);
    const l = new THREE.Vector3(-spec.trackRear * 0.5, 0.08, spec.rearZ).applyMatrix4(this.root.matrixWorld);
    const r = new THREE.Vector3(spec.trackRear * 0.5, 0.08, spec.rearZ).applyMatrix4(this.root.matrixWorld);
    return [l, r];
  }
}
