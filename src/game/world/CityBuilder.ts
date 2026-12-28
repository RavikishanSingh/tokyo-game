import * as THREE from 'three/webgpu';
import {
  Fn,
  vec3,
  float,
  mix,
  sin,
  cos,
  positionLocal,
  positionWorld,
  time,
  cameraPosition,
  normalize,
  dot,
  pow,
  clamp,
  uniform,
} from 'three/tsl';
import { GameAssets } from './AssetLoader';
import {
  BAY_WATER_Z,
  EXPRESSWAY_HALF_W,
  EXPRESSWAY_POINTS,
  EXPRESSWAY_Y,
  RAMPS,
  ROAD_COORDS,
  ROAD_HALF_WIDTH,
  SIDEWALK_WIDTH,
  TUNNEL_ZONES,
  getCityLayout,
  isNearTunnelStructure,
} from './CityLayout';
import { WetRoadSystem, createWetRoadMaterial } from '../graphics/WetAsphaltMaterial';
import { WaterfallSpec } from '../graphics/WaterAndNatureFX';

export interface SignalLightGroup {
  phase: 'ns' | 'ew';
  redMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

export interface BuiltCity {
  group: THREE.Group;
  wetRoadSystems: WetRoadSystem[];
  emissiveMaterials: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number }>;
  screenMaterials: THREE.MeshBasicMaterial[];
  lampBulbMat: THREE.MeshStandardMaterial;
  lampGlowPools: THREE.Mesh[];
  signalGroups: SignalLightGroup[];
  eventBeacons: Array<{ id: string; group: THREE.Group; ring: THREE.Mesh }>;
  waterfalls: WaterfallSpec[];
  checkpointGroup: THREE.Group;
  updateDynamic(elapsed: number, neonBoost: number, wetness: number, rainIntensity: number, windSpeed?: number): void;
  setPlanarReflections(enabled: boolean): void;
}

/**
 * Builds the entire densely detailed Japanese Metropolis from Blender GLBs + PBR textures
 * + InstancedMesh props + Elevated Shuto Expressway + Tokyo Tower + Bayfront Water!
 */
export function buildCity(
  scene: THREE.Scene,
  assets: GameAssets,
  enablePlanarReflector: boolean
): BuiltCity {
  const layout = getCityLayout();
  const group = new THREE.Group();
  scene.add(group);

  const wetRoadSystems: WetRoadSystem[] = [];
  const emissiveMaterials: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number }> = [];
  const screenMaterials: THREE.MeshBasicMaterial[] = [];
  const lampGlowPools: THREE.Mesh[] = [];
  const signalGroups: SignalLightGroup[] = [];
  const tex = assets.textures;

  // -------------------------------------------------------------------------
  // 1. Primary Wet Reflective Asphalt Ground Plane + Real-Time Planar Reflector
  // -------------------------------------------------------------------------
  const wetGround = createWetRoadMaterial(
    tex.asphaltAlbedo,
    tex.asphaltNormal,
    tex.asphaltRough,
    tex.asphaltPuddle,
    46,
    46,
    enablePlanarReflector,
    tex.asphaltDetailOverlay
  );
  wetRoadSystems.push(wetGround);
  const groundGeo = new THREE.PlaneGeometry(1660, 1550);
  const groundMesh = new THREE.Mesh(groundGeo, wetGround.material);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, 0, -55); // Expanded land ends at the outer Tokyo Bay seawall
  groundMesh.receiveShadow = true;
  if (wetGround.groundReflector) {
    // Attach reflector target to horizontal road mesh (rotated -PI/2 X => local +Z points UP +Y!)
    groundMesh.add(wetGround.groundReflector.target);
  }
  group.add(groundMesh);

  // Far dark distant ground apron so horizon never drops off into void
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x0b101d, roughness: 0.9 });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(2800, 2200), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.35, -600);
  group.add(apron);

  // -------------------------------------------------------------------------
  // 2. Boulevard Lane Marking Strips & Shibuya Scramble Crosswalk Plaza
  // -------------------------------------------------------------------------
  const createRoadStripMat = (roadTex: THREE.Texture) => {
    return new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.48,
      metalness: 0.04,
      transparent: true,
      opacity: 0.56, // Let underlying real-time crisp asphalt + puddle reflector shine through!
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  };

  // Explicit vertex UV scaling (avoids Three.js 0.170 WebGPU clone texture.repeat quirk!)
  const makeScaledPlane = (w: number, len: number, repX: number, repY: number) => {
    const g = new THREE.PlaneGeometry(w, len);
    const uvAttr = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * repX, uvAttr.getY(i) * repY);
    }
    uvAttr.needsUpdate = true;
    return g;
  };

  const nsRoadMat = createRoadStripMat(tex.roadBoulevard);
  const roadSpan = BAY_WATER_Z * 2 + 110;
  const roadRepeat = roadSpan / 28;
  for (const rc of ROAD_COORDS) {
    // Outer Tokyo boulevards run from the mountain edge to the new bayfront.
    const nsMesh = new THREE.Mesh(makeScaledPlane(ROAD_HALF_WIDTH * 2, roadSpan, 1, roadRepeat), nsRoadMat);
    nsMesh.rotation.x = -Math.PI / 2;
    nsMesh.position.set(rc, 0.015, -55);
    nsMesh.receiveShadow = true;
    group.add(nsMesh);

    // East-West arterial strip (swapped orientation cleanly via YXZ Euler!)
    const ewMesh = new THREE.Mesh(makeScaledPlane(ROAD_HALF_WIDTH * 2, roadSpan, 1, roadRepeat), nsRoadMat);
    ewMesh.rotation.order = 'YXZ';
    ewMesh.rotation.x = -Math.PI / 2;
    ewMesh.rotation.y = Math.PI / 2;
    ewMesh.position.set(0, 0.018, rc);
    ewMesh.receiveShadow = true;
    group.add(ewMesh);
  }

  // Iconic Shibuya Scramble Zebra Crosswalks (4 sides + 2 huge diagonals!)
  const cwMat = new THREE.MeshStandardMaterial({
    map: tex.scrambleCrosswalk,
    transparent: true,
    roughness: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const cwPlacements: Array<[number, number, number, number, number]> = [
    [0, 15.5, 0, 26, 6.5],
    [0, -15.5, 0, 26, 6.5],
    [15.5, 0, Math.PI / 2, 26, 6.5],
    [-15.5, 0, Math.PI / 2, 26, 6.5],
    [0, 0, Math.PI / 4, 34, 6.2],
    [0, 0, -Math.PI / 4, 34, 6.2],
  ];
  for (const [cx, cz, rz, w, d] of cwPlacements) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), cwMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rz;
    m.position.set(cx, 0.032, cz);
    group.add(m);
  }

  // -------------------------------------------------------------------------
  // 3. Raised Japanese Sidewalk City Blocks (with yellow tactile edge strips!)
  // -------------------------------------------------------------------------
  // Sidewalk box + scaled UVs
  const swMat = new THREE.MeshStandardMaterial({
    map: tex.sidewalkAlbedo,
    normalMap: tex.sidewalkNormal,
    roughnessMap: tex.sidewalkRough,
    roughness: 0.68,
    metalness: 0.04,
  });
  tex.sidewalkAlbedo.repeat.set(14, 14);
  tex.sidewalkNormal.repeat.set(14, 14);
  tex.sidewalkRough.repeat.set(14, 14);

  const intervals: Array<[number, number]> = ROAD_COORDS.slice(0, -1).map((start, i) => [start, ROAD_COORDS[i + 1]]);
  tex.grassMossAlbedo.repeat.set(16, 16);
  tex.grassMossNormal.repeat.set(16, 16);
  const parkGrassMat = new THREE.MeshStandardMaterial({
    map: tex.grassMossAlbedo,
    normalMap: tex.grassMossNormal,
    roughness: 0.90,
  });
  for (const [x0, x1] of intervals) {
    for (const [z0, z1] of intervals) {
      const bx0 = x0 + ROAD_HALF_WIDTH;
      const bx1 = x1 - ROAD_HALF_WIDTH;
      const bz0 = z0 + ROAD_HALF_WIDTH;
      const bz1 = z1 - ROAD_HALF_WIDTH;
      const bw = bx1 - bx0;
      const bd = bz1 - bz0;
      // Carve an OPEN river channel right through Sakura Shrine Park (X: 92..144) with mossy basalt embankment walls!
      if (x0 === 0 && z0 === -240) {
        const blkL = new THREE.Mesh(new THREE.BoxGeometry(79, 0.16, bd), swMat);
        blkL.position.set(52.5, 0.08, (bz0 + bz1) * 0.5);
        blkL.receiveShadow = true;
        group.add(blkL);
        const blkR = new THREE.Mesh(new THREE.BoxGeometry(83, 0.16, bd), swMat);
        blkR.position.set(185.5, 0.08, (bz0 + bz1) * 0.5);
        blkR.receiveShadow = true;
        group.add(blkR);
        // South retaining plaza edge closing river neatly before the road
        const blkS = new THREE.Mesh(new THREE.BoxGeometry(56, 0.16, 44), swMat);
        blkS.position.set(118, 0.08, -35);
        blkS.receiveShadow = true;
        group.add(blkS);
        // Wet mossy stone river embankments lining X=91.5 and X=144.5 + south weir wall
        const bankWallMat = new THREE.MeshStandardMaterial({
          map: tex.mossRockAlbedo,
          normalMap: tex.mossRockNormal,
          roughness: 0.78,
        });
        const wallL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 152), bankWallMat);
        wallL.position.set(91.3, 0.05, -132);
        group.add(wallL);
        const wallR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 152), bankWallMat);
        wallR.position.set(144.7, 0.05, -132);
        group.add(wallR);
        const wallS = new THREE.Mesh(new THREE.BoxGeometry(54.8, 1.0, 1.6), bankWallMat);
        wallS.position.set(118, 0.05, -56.5);
        group.add(wallS);
        // Lush mossy shrine forest floor turf on both banks!
        const parkL = new THREE.Mesh(new THREE.BoxGeometry(72, 0.06, bd - 14), parkGrassMat);
        parkL.position.set(56, 0.17, (bz0 + bz1) * 0.5);
        parkL.receiveShadow = true;
        group.add(parkL);
        const parkR = new THREE.Mesh(new THREE.BoxGeometry(74, 0.06, bd - 14), parkGrassMat);
        parkR.position.set(181, 0.17, (bz0 + bz1) * 0.5);
        parkR.receiveShadow = true;
        group.add(parkR);
      } else {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.16, bd), swMat);
        blk.position.set((bx0 + bx1) * 0.5, 0.08, (bz0 + bz1) * 0.5);
        blk.receiveShadow = true;
        group.add(blk);
      }
    }
  }

  // Continuous stone-and-concrete boardwalk between the last boulevard and the shore.
  const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(1520, 0.16, 32), swMat);
  boardwalk.position.set(0, 0.08, BAY_WATER_Z - 24);
  boardwalk.receiveShadow = true;
  group.add(boardwalk);

  // Waterfront Bayfront Seawall Promenade + Railing
  const seawallMat = new THREE.MeshStandardMaterial({
    map: tex.concretePier,
    normalMap: tex.concretePierNormal,
    roughness: 0.72,
  });
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(1520, 4.2, 10), seawallMat);
  seawall.position.set(0, -1.7, BAY_WATER_Z - 4);
  seawall.receiveShadow = true;
  group.add(seawall);

  // -------------------------------------------------------------------------
  // 4. Animated Tokyo Bay Reflective Water (TSL Wave Shader!)
  // -------------------------------------------------------------------------
  const waterMat = new THREE.MeshStandardNodeMaterial();
  waterMat.roughness = 0.08;
  waterMat.metalness = 0.78;
  waterMat.colorNode = Fn(() => {
    const wp = positionWorld.xz;
    const wave1 = sin(wp.x.mul(0.09).add(time.mul(1.2))).mul(cos(wp.y.mul(0.07).sub(time.mul(0.9))));
    const wave2 = sin(wp.x.mul(0.22).sub(time.mul(2.1)).add(wp.y.mul(0.18)));
    const ripple = wave1.mul(0.5).add(wave2.mul(0.5));
    const vd = normalize(cameraPosition.sub(positionWorld));
    const fresnel = pow(float(1.0).sub(clamp(dot(vec3(0.0, 1.0, 0.0), vd), 0.0, 1.0)), 3.0);
    const deepCol = vec3(0.015, 0.045, 0.095);
    const reflCol = vec3(0.12, 0.18, 0.34).add(vec3(0.16, 0.06, 0.18).mul(clamp(ripple.add(0.5), 0.0, 1.0)));
    return mix(deepCol, reflCol, fresnel.mul(0.85).add(0.15));
  })();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2800, 900), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -2.1, BAY_WATER_Z + 448);
  group.add(water);

  // Distant Tokyo Bay Skyline Silhouette / Rainbow Bridge hints across the water
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf5,
    emissive: new THREE.Color('#c8e2ff'),
    emissiveIntensity: 1.5,
    roughness: 0.4,
  });
  emissiveMaterials.push({ mat: bridgeMat, baseIntensity: 1.5 });
  for (const bx of [-220, 220]) {
    const towerP = new THREE.Mesh(new THREE.BoxGeometry(8, 72, 18), bridgeMat);
    towerP.position.set(bx, 34, BAY_WATER_Z + 280);
    group.add(towerP);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 46), bridgeMat);
    cross.position.set(bx, 54, BAY_WATER_Z + 280);
    group.add(cross);
  }
  const deckSpan = new THREE.Mesh(new THREE.BoxGeometry(920, 4.5, 18), bridgeMat);
  deckSpan.position.set(0, 22, BAY_WATER_Z + 280);
  group.add(deckSpan);

  // -------------------------------------------------------------------------
  // 5. Building PBR Materials (Applying our procedural Japanese Facade Sets!)
  // -------------------------------------------------------------------------
  const makeFacadeMat = (name: 'glass' | 'concrete' | 'tile' | 'arcade' | 'danchi', baseEmissive: number, metal: number) => {
    const f = tex.facades[name];
    const mat = new THREE.MeshStandardMaterial({
      map: f.albedo,
      emissiveMap: f.emissive,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: baseEmissive,
      roughnessMap: f.rough,
      normalMap: f.normal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      metalness: metal,
      roughness: name === 'glass' ? 0.35 : (name === 'danchi' ? 0.86 : 0.72),
    });
    emissiveMaterials.push({ mat, baseIntensity: baseEmissive });
    return mat;
  };

  const facGlassMat = makeFacadeMat('glass', 1.25, 0.58);
  const facConcMat = makeFacadeMat('concrete', 0.92, 0.14);
  const facTileMat = makeFacadeMat('tile', 1.05, 0.16);
  const facArcMat = makeFacadeMat('arcade', 1.25, 0.3);
  const facDanchiMat = makeFacadeMat('danchi', 0.78, 0.06);

  const indMetalMat = new THREE.MeshStandardMaterial({
    map: tex.industrialMetalAlbedo,
    normalMap: tex.industrialMetalNormal,
    roughnessMap: tex.industrialMetalRough,
    metalness: 0.58,
    roughness: 0.58,
  });

  const tunnelWallMat = new THREE.MeshStandardMaterial({
    map: tex.tunnelWallAlbedo,
    emissiveMap: tex.tunnelWallEmissive,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.0,
    normalMap: tex.tunnelWallNormal,
    roughness: 0.74,
  });

  const containerMats = tex.containers.map((ct) => new THREE.MeshStandardMaterial({
    map: ct,
    metalness: 0.42,
    roughness: 0.62,
  }));
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: new THREE.Color('#ff2211'),
    emissiveIntensity: 2.4,
  });
  emissiveMaterials.push({ mat: beaconMat, baseIntensity: 2.4 });
  const crownNeonMat = new THREE.MeshStandardMaterial({
    color: 0x38d8ff,
    emissive: new THREE.Color('#38d8ff'),
    emissiveIntensity: 1.9,
  });
  emissiveMaterials.push({ mat: crownNeonMat, baseIntensity: 1.9 });
  const flagshipNeonMat = new THREE.MeshStandardMaterial({
    color: 0xff3c9e,
    emissive: new THREE.Color('#ff3c9e'),
    emissiveIntensity: 2.1,
  });
  emissiveMaterials.push({ mat: flagshipNeonMat, baseIntensity: 2.1 });

  // Prepare billboard screen materials (flipY=false handles glTF V; U is already left-to-right!)
  tex.screensMedia.forEach((st) => {
    st.needsUpdate = true;
    const sm = new THREE.MeshBasicMaterial({ map: st });
    screenMaterials.push(sm);
  });

  // Prepare vertical neon blade sign materials
  const vertSignMats = tex.signsVert.map((st) => {
    const m = new THREE.MeshStandardMaterial({
      map: st,
      emissiveMap: st,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.75,
      roughness: 0.25,
    });
    emissiveMaterials.push({ mat: m, baseIntensity: 1.75 });
    return m;
  });

  // Prepare ground-floor storefront signboards
  const storefrontMats = tex.storefronts.map((st) => {
    const m = new THREE.MeshStandardMaterial({
      map: st,
      emissiveMap: st,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.3,
      roughness: 0.35,
    });
    emissiveMaterials.push({ mat: m, baseIntensity: 1.3 });
    return m;
  });

  // Cyber-metal, moss & mossy basalt rock shared PBR materials!
  const cyberMetalMat = new THREE.MeshStandardMaterial({
    map: tex.cyberPanelAlbedo,
    emissiveMap: tex.cyberPanelEmissive,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.85,
    normalMap: tex.cyberPanelNormal,
    roughnessMap: tex.cyberPanelRough,
    metalness: 0.78,
    roughness: 0.34,
  });
  emissiveMaterials.push({ mat: cyberMetalMat, baseIntensity: 0.85 });

  const mossRockMat = new THREE.MeshStandardMaterial({
    map: tex.mossRockAlbedo,
    normalMap: tex.mossRockNormal,
    roughnessMap: tex.mossRockRough,
    roughness: 0.84,
    metalness: 0.06,
  });

  const terraceMossMat = new THREE.MeshStandardMaterial({
    map: tex.grassMossAlbedo,
    normalMap: tex.grassMossNormal,
    roughness: 0.90,
  });

  const barkMat = new THREE.MeshStandardMaterial({
    map: tex.barkAlbedo,
    normalMap: tex.barkNormal,
    roughness: 0.92,
  });

  // Shared GPU Wind-Strength uniform driving organic TSL vertex sway on all foliage & vines!
  const uWindStrength = uniform(0.35);
  const makeWindFoliageMat = (map: THREE.Texture, rough: number, amp: number, emissiveHex?: string) => {
    const mat = new THREE.MeshStandardNodeMaterial({
      map,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: rough,
    });
    if (emissiveHex) {
      mat.emissive = new THREE.Color(emissiveHex);
      mat.emissiveIntensity = 0.28;
    }
    const heightWeight = clamp(positionLocal.y.mul(0.28), 0.0, 1.0);
    const swayX = sin(time.mul(1.85).add(positionWorld.x.mul(0.18)).add(positionWorld.z.mul(0.11)))
      .mul(heightWeight).mul(uWindStrength).mul(amp);
    const swayZ = cos(time.mul(1.42).add(positionWorld.z.mul(0.21)))
      .mul(heightWeight).mul(uWindStrength).mul(amp * 0.65);
    mat.positionNode = positionLocal.add(vec3(swayX, float(0.0), swayZ));
    return mat;
  };

  const leafMarigoldMat = makeWindFoliageMat(tex.leafMarigoldCard, 0.65, 0.26);
  const leafGinkgoMat = makeWindFoliageMat(tex.leafGinkgoCard, 0.65, 0.24);
  const leafLushMat = makeWindFoliageMat(tex.leafLushCard, 0.68, 0.26);
  const leafFernMat = makeWindFoliageMat(tex.leafFernCard, 0.70, 0.18);
  const vineMat = makeWindFoliageMat(tex.vineCurtain, 0.72, 0.34, '#0c4a3e');
  emissiveMaterials.push({ mat: vineMat as unknown as THREE.MeshStandardMaterial, baseIntensity: 0.28 });

  const waterfalls: WaterfallSpec[] = [];

  // Helper to apply custom materials onto cloned Blender buildings (UVs now natively upright!)
  const assignBuildingMats = (clone: THREE.Object3D, screenIdx: number) => {
    clone.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const oldMat = mesh.material as THREE.MeshStandardMaterial;
      const mn = oldMat?.name || '';
      if (mn.includes('facade_glass')) mesh.material = facGlassMat;
      else if (mn.includes('facade_concrete')) mesh.material = facConcMat;
      else if (mn.includes('facade_tile')) mesh.material = facTileMat;
      else if (mn.includes('facade_arcade')) mesh.material = facArcMat;
      else if (mn.includes('facade_danchi')) mesh.material = facDanchiMat;
      else if (mn.includes('industrial_metal')) mesh.material = indMetalMat;
      else if (mn.includes('cyber_metal')) mesh.material = cyberMetalMat;
      else if (mn.includes('moss_rock')) mesh.material = mossRockMat;
      else if (mn.includes('terrace_moss')) mesh.material = terraceMossMat;
      else if (mn.includes('aviation_beacon')) mesh.material = beaconMat;
      else if (mn.includes('crown_neon') || mn.includes('emerald_core') || mn.includes('bridge_neon')) mesh.material = crownNeonMat;
      else if (mn.includes('neon_ring') || mn.includes('neon_accent')) mesh.material = flagshipNeonMat;
      else if (mn.includes('flagship_screen')) {
        mesh.material = screenMaterials[screenIdx % screenMaterials.length];
      }
      mesh.castShadow = false;
      mesh.receiveShadow = true;
    });
  };

  // Place buildings + vertical Japanese neon blade signs + ground-floor storefronts!
  const signGeo = new THREE.BoxGeometry(0.54, 11.8, 2.85);
  const storeGeo = new THREE.PlaneGeometry(14.0, 4.4);
  const signTransforms: Array<{ mat: THREE.Matrix4; bucket: number }> = [];
  let flagshipCount = 0;

  layout.buildings.forEach((b, idx) => {
    const template = assets.models.buildings[b.kind];
    const clone = template.clone(true);
    const sx = b.kind === 'flagship' ? 1.0 : Math.min(1.08, Math.max(0.88, b.scale * 0.85));
    const sy = b.scale;
    clone.scale.set(sx, sy, sx);
    clone.position.set(b.x, 0.16, b.z);
    clone.rotation.y = b.rotY;
    assignBuildingMats(clone, b.kind === 'flagship' ? flagshipCount++ : idx);
    group.add(clone);

    const isCore = Math.hypot(b.x, b.z) < 290 && b.kind !== 'danchi' && b.kind !== 'warehouse';
    // Attach projecting vertical glowing Japanese neon signs along central avenues!
    if (isCore && (b.kind === 'midrise' || b.kind === 'setback' || b.kind === 'flagship')) {
      const fwd = new THREE.Vector3(Math.sin(b.rotY), 0, Math.cos(b.rotY));
      const right = new THREE.Vector3(Math.cos(b.rotY), 0, -Math.sin(b.rotY));
      const halfDepth = b.kind === 'midrise' ? 8.2 * sx : (b.kind === 'setback' ? 11.2 * sx : 10.6);
      const count = b.kind === 'midrise' ? 2 : 1;
      for (let s = 0; s < count; s++) {
        const lat = count === 2 ? (s === 0 ? -5.8 : 5.8) : (idx % 2 === 0 ? -6.5 : 6.5);
        const h = 11.5 + ((idx + s * 3) % 4) * 4.2;
        const pos = new THREE.Vector3(b.x, h, b.z)
          .addScaledVector(fwd, halfDepth + 1.45)
          .addScaledVector(right, lat);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.rotY);
        const sc = new THREE.Vector3(1, 0.85 + ((idx + s) % 3) * 0.25, 1);
        const m4 = new THREE.Matrix4().compose(pos, q, sc);
        signTransforms.push({ mat: m4, bucket: (idx + s * 3) % vertSignMats.length });
      }
      // Glowing Japanese storefront strip at ground floor facing street!
      if (b.kind === 'midrise') {
        const sMesh = new THREE.Mesh(storeGeo, storefrontMats[idx % storefrontMats.length]);
        const pos = new THREE.Vector3(b.x, 2.35, b.z).addScaledVector(fwd, halfDepth + 0.36);
        sMesh.position.copy(pos);
        sMesh.rotation.y = b.rotY;
        group.add(sMesh);
      }
    }
  });

  // Batch vertical neon signs per texture via InstancedMesh (tiny draw call count!)
  for (let bi = 0; bi < vertSignMats.length; bi++) {
    const items = signTransforms.filter((it) => it.bucket === bi);
    if (items.length === 0) continue;
    const im = new THREE.InstancedMesh(signGeo, vertSignMats[bi], items.length);
    items.forEach((it, i) => im.setMatrixAt(i, it.mat));
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }

  // -------------------------------------------------------------------------
  // 6. Iconic Landmarks: Tokyo Tower & Vermilion Shinto Torii Gates
  // -------------------------------------------------------------------------
  // Move Tokyo Tower slightly east so Cascade Waterfall Spire & River sit heroically side-by-side!
  const tower = assets.models.landmarks.tokyo_tower.clone(true);
  tower.position.set(188, 0.16, -182);
  tower.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
    if (m.name.includes('tower_red')) {
      const rm = m.clone();
      rm.emissiveIntensity = 0.72;
      emissiveMaterials.push({ mat: rm, baseIntensity: 0.72 });
      (ch as THREE.Mesh).material = rm;
    } else if (m.name.includes('tower_white')) {
      const wm = m.clone();
      wm.emissiveIntensity = 0.25;
      emissiveMaterials.push({ mat: wm, baseIntensity: 0.25 });
      (ch as THREE.Mesh).material = wm;
    } else if (m.name.includes('tower_deck_glass')) {
      const dm = m.clone();
      dm.emissiveIntensity = 1.45;
      emissiveMaterials.push({ mat: dm, baseIntensity: 1.45 });
      (ch as THREE.Mesh).material = dm;
    }
  });
  group.add(tower);

  for (const tg of layout.toriiGates) {
    const gate = assets.models.landmarks.torii_gate.clone(true);
    gate.position.set(tg.x, 0, tg.z);
    gate.rotation.y = tg.rotY;
    gate.scale.setScalar(tg.scale);
    group.add(gate);
  }

  // -------------------------------------------------------------------------
  // 7. Elevated Shuto Expressway Loop + T-Piers + Ramps + Green Gantries
  // -------------------------------------------------------------------------
  const expRoadTex = tex.roadExpressway;
  const expDeckMat = new THREE.MeshStandardMaterial({
    map: expRoadTex,
    roughness: 0.42,
    metalness: 0.08,
  });
  const expConcMat = new THREE.MeshStandardMaterial({
    map: tex.concretePier,
    normalMap: tex.concretePierNormal,
    roughness: 0.72,
  });
  const expRailMat = new THREE.MeshStandardMaterial({
    color: 0xd0d5dc,
    metalness: 0.55,
    roughness: 0.42,
  });

  // Build swept ribbon deck + barrier walls along EXPRESSWAY_POINTS
  const expPts = EXPRESSWAY_POINTS;
  const nPts = expPts.length;
  const hw = EXPRESSWAY_HALF_W;
  const deckVerts: number[] = [];
  const deckUvs: number[] = [];
  const deckIdx: number[] = [];
  const sideVerts: number[] = [];
  const sideUvs: number[] = [];
  const sideIdx: number[] = [];

  for (let i = 0; i <= nPts; i++) {
    const p = expPts[i % nPts];
    const pNext = expPts[(i + 1) % nPts];
    const tx = pNext.x - p.x;
    const tz = pNext.z - p.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;

    deckVerts.push(
      p.x - nx * hw, EXPRESSWAY_Y, p.z - nz * hw,
      p.x + nx * hw, EXPRESSWAY_Y, p.z + nz * hw
    );
    deckUvs.push(0, i * 0.72, 1, i * 0.72);

    // Side parapet + girder belly box cross-section
    sideVerts.push(
      p.x - nx * (hw + 0.5), EXPRESSWAY_Y + 1.05, p.z - nz * (hw + 0.5),
      p.x - nx * (hw + 0.5), EXPRESSWAY_Y - 1.35, p.z - nz * (hw + 0.5),
      p.x + nx * (hw + 0.5), EXPRESSWAY_Y - 1.35, p.z + nz * (hw + 0.5),
      p.x + nx * (hw + 0.5), EXPRESSWAY_Y + 1.05, p.z + nz * (hw + 0.5)
    );
    const vLen = i * 0.8;
    sideUvs.push(0, vLen, 0.25, vLen, 0.75, vLen, 1.0, vLen);
  }
  for (let i = 0; i < nPts; i++) {
    const a = i * 2;
    deckIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    const s = i * 4;
    // Left outer wall, bottom soffit, right outer wall
    sideIdx.push(
      s, s + 1, s + 4, s + 1, s + 5, s + 4,
      s + 1, s + 2, s + 5, s + 2, s + 6, s + 5,
      s + 2, s + 3, s + 6, s + 3, s + 7, s + 6
    );
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckVerts, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUvs, 2));
  deckGeo.setIndex(deckIdx);
  deckGeo.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deckGeo, expDeckMat);
  deckMesh.material.side = THREE.DoubleSide;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sideVerts, 3));
  sideGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sideUvs, 2));
  sideGeo.setIndex(sideIdx);
  sideGeo.computeVertexNormals();
  const sideMesh = new THREE.Mesh(sideGeo, expConcMat);
  sideMesh.material.side = THREE.DoubleSide;
  sideMesh.castShadow = true;
  sideMesh.receiveShadow = true;
  group.add(sideMesh);

  // Express T-Piers (skipping ground intersections!)
  const pierColGeo = new THREE.BoxGeometry(3.2, EXPRESSWAY_Y - 1.2, 3.2);
  const pierCapGeo = new THREE.BoxGeometry(16.0, 1.4, 3.8);
  for (let i = 0; i < expPts.length; i += 4) {
    const p = expPts[i];
    if (ROAD_COORDS.some((rc) => Math.abs(p.x - rc) < 18 || Math.abs(p.z - rc) < 18)) continue;
    const pn = expPts[(i + 1) % expPts.length];
    const yaw = Math.atan2(pn.x - p.x, pn.z - p.z);
    const col = new THREE.Mesh(pierColGeo, expConcMat);
    col.position.set(p.x, (EXPRESSWAY_Y - 1.2) * 0.5, p.z);
    col.rotation.y = yaw;
    col.castShadow = true;
    group.add(col);
    const cap = new THREE.Mesh(pierCapGeo, expConcMat);
    cap.position.set(p.x, EXPRESSWAY_Y - 1.7, p.z);
    cap.rotation.y = yaw;
    group.add(cap);
  }

  // 4 Smooth S-Curved Drive-On/Off Ramps connecting surface boulevards <-> Y=8.6m Expressway!
  for (const r of RAMPS) {
    const segs = 22;
    const rVerts: number[] = [];
    const rUvs: number[] = [];
    const rIdx: number[] = [];
    const vx = r.x1 - r.x0;
    const vz = r.z1 - r.z0;
    const len = Math.hypot(vx, vz);
    const nx = -vz / len;
    const nz = vx / len;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const smooth = t * t * (3 - 2 * t);
      const x = r.x0 + vx * t;
      const z = r.z0 + vz * t;
      const y = smooth * EXPRESSWAY_Y;
      rVerts.push(x - nx * r.halfWidth, y, z - nz * r.halfWidth, x + nx * r.halfWidth, y, z + nz * r.halfWidth);
      rUvs.push(0, t * 4, 1, t * 4);
      // Side walls on ramp
      if (i < segs) {
        const a = i * 2;
        rIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    const rMat = expDeckMat.clone();
    rMat.side = THREE.DoubleSide;
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.receiveShadow = true;
    group.add(rMesh);

    // Subtle glowing blue chevron entry guide pillars along ramps
    const guideMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 2.8,
    });
    emissiveMaterials.push({ mat: guideMat, baseIntensity: 2.8 });
    for (let gi = 1; gi < 6; gi++) {
      const t = gi / 6;
      const y = t * t * (3 - 2 * t) * EXPRESSWAY_Y;
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.35, 0.35), guideMat);
        post.position.set(r.x0 + vx * t + s * nx * (r.halfWidth + 0.35), y + 0.7, r.z0 + vz * t + s * nz * (r.halfWidth + 0.35));
        group.add(post);
      }
    }
    // Concrete underside support at midpoint
    const midP = new THREE.Mesh(new THREE.BoxGeometry(r.halfWidth * 1.9, EXPRESSWAY_Y * 0.45, 2.2), expConcMat);
    midP.position.set((r.x0 + r.x1) * 0.5, EXPRESSWAY_Y * 0.22, (r.z0 + r.z1) * 0.5);
    midP.rotation.y = Math.atan2(vx, vz);
    group.add(midP);
  }

  // Overhead Shuto Expressway Green Gantries with readable upright Japanese signage!
  const gantryPanelMats = tex.gantries.map((gt) => {
    gt.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({
      map: gt,
      emissiveMap: gt,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.55,
      roughness: 0.34,
    });
    emissiveMaterials.push({ mat: m, baseIntensity: 0.55 });
    return m;
  });
  for (const g of layout.gantries) {
    const clone = assets.models.landmarks.highway_gantry.clone(true);
    clone.position.set(g.x, g.y, g.z);
    clone.rotation.y = g.rotY;
    clone.scale.set(g.y > 0 ? 1.18 : 1.56, 1.12, 1.0);
    clone.traverse((ch) => {
      if (!(ch as THREE.Mesh).isMesh) return;
      const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (m.name.includes('gantry_sign') || (ch as THREE.Mesh).name.includes('gantry_panel')) {
        (ch as THREE.Mesh).material = gantryPanelMats[g.signIdx % gantryPanelMats.length];
      }
    });
    group.add(clone);
  }

  // -------------------------------------------------------------------------
  // 8. Street Furniture (Streetlights, Signals, Vending Machines, Trees)
  // -------------------------------------------------------------------------
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe8c2,
    emissive: new THREE.Color('#ffd390'),
    emissiveIntensity: 3.4,
  });
  emissiveMaterials.push({ mat: lampBulbMat, baseIntensity: 3.4 });

  // Place curved Japanese streetlights along every boulevard & glowing light pools on wet asphalt!
  const lampPoolGeo = new THREE.PlaneGeometry(16, 16);
  lampPoolGeo.rotateX(-Math.PI / 2);
  const lampPoolMat = new THREE.MeshBasicMaterial({
    map: tex.lightFlare,
    color: 0xffc885,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const lampTransforms: THREE.Matrix4[] = [];
  for (const rc of ROAD_COORDS) {
    for (let pos = -680; pos <= 680; pos += 56) {
      if (ROAD_COORDS.some((o) => Math.abs(pos - o) < 28)) continue;
      // Alternating sides along NS & EW roads
      const side = Math.abs(pos) % 112 < 56 ? 1 : -1;
      const lx = rc + side * (ROAD_HALF_WIDTH + 1.4);
      const lz = pos;
      // Keep tunnel walls & portals clear of streetlamp poles!
      if (isNearTunnelStructure(lx, lz, 3.5)) continue;
      const rot = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      lampTransforms.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(lx, 0.16, lz),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot),
          new THREE.Vector3(1, 1, 1)
        )
      );
      // Warm shimmering glow pool on wet Shibuya asphalt
      if (Math.hypot(lx, lz) < 280) {
        const p = new THREE.Mesh(lampPoolGeo, lampPoolMat);
        p.position.set(rc + side * (ROAD_HALF_WIDTH - 2.2), 0.04, lz);
        group.add(p);
        lampGlowPools.push(p);
      }
    }
  }
  // Instanced streetlights
  const lampTemplate = assets.models.props.streetlight;
  lampTemplate.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const mesh = ch as THREE.Mesh;
    const mat = (mesh.material as THREE.MeshStandardMaterial).name.includes('lamp_led')
      ? lampBulbMat
      : (mesh.material as THREE.Material);
    const im = new THREE.InstancedMesh(mesh.geometry, mat, lampTransforms.length);
    lampTransforms.forEach((m4, i) => im.setMatrixAt(i, m4));
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Synchronized Japanese Traffic Lights at main intersections
  const makeSigMats = (phase: 'ns' | 'ew'): SignalLightGroup => {
    const redMat = new THREE.MeshStandardMaterial({ color: 0x330808, emissive: new THREE.Color('#ff1c14'), emissiveIntensity: 0.2 });
    const amberMat = new THREE.MeshStandardMaterial({ color: 0x332404, emissive: new THREE.Color('#ffaa14'), emissiveIntensity: 0.1 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x043322, emissive: new THREE.Color('#14f090'), emissiveIntensity: 3.5 });
    const sg = { phase, redMat, amberMat, greenMat };
    signalGroups.push(sg);
    return sg;
  };
  const sigNS = makeSigMats('ns');
  const sigEW = makeSigMats('ew');
  for (const ix of [-240, 0, 240]) {
    for (const iz of [-240, 0, 240]) {
      const corners: Array<[number, number, number, SignalLightGroup]> = [
        [ix - 15.5, iz + 15.5, 0, sigNS],
        [ix + 15.5, iz - 15.5, Math.PI, sigNS],
        [ix + 15.5, iz + 15.5, Math.PI * 0.5, sigEW],
        [ix - 15.5, iz - 15.5, -Math.PI * 0.5, sigEW],
      ];
      for (const [cx, cz, ry, sg] of corners) {
        const clone = assets.models.props.traffic_light.clone(true);
        clone.position.set(cx, 0.16, cz);
        clone.rotation.y = ry;
        clone.traverse((ch) => {
          if (!(ch as THREE.Mesh).isMesh) return;
          const nm = (ch as THREE.Mesh).name;
          if (nm.includes('lens_red')) (ch as THREE.Mesh).material = sg.redMat;
          else if (nm.includes('lens_amber')) (ch as THREE.Mesh).material = sg.amberMat;
          else if (nm.includes('lens_green')) (ch as THREE.Mesh).material = sg.greenMat;
        });
        group.add(clone);
      }
    }
  }

  // Vending Machines dotting Shibuya sidewalks!
  const vmFrontMat = new THREE.MeshStandardMaterial({
    map: tex.vendingFront,
    emissiveMap: tex.vendingFront,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  emissiveMaterials.push({ mat: vmFrontMat, baseIntensity: 1.45 });
  const vmPositions: Array<[number, number, number]> = [];
  for (let i = -180; i <= 180; i += 60) {
    if (Math.abs(i) < 30) continue;
    vmPositions.push([20.2, i, -Math.PI * 0.5], [-20.2, i, Math.PI * 0.5], [i, 20.2, Math.PI], [i, -20.2, 0]);
  }
  const vmTemplate = assets.models.props.vending_machine;
  vmTemplate.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const mesh = ch as THREE.Mesh;
    const m = (mesh.material as THREE.MeshStandardMaterial).name.includes('vm_front')
      ? vmFrontMat
      : (mesh.material as THREE.Material);
    const im = new THREE.InstancedMesh(mesh.geometry, m, vmPositions.length);
    vmPositions.forEach(([vx, vz, ry], i) => {
      im.setMatrixAt(
        i,
        new THREE.Matrix4().compose(
          new THREE.Vector3(vx, 0.16, vz),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
          new THREE.Vector3(1, 1, 1)
        )
      );
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Sakura, Ginkgo & Ancient Banyan Trees (Alpha-Tested Botanical Foliage Cards — ZERO spheres!)
  const extraBanyans: Array<{ x: number; z: number; scale: number; rotY: number }> = [
    { x: 64, z: -60, scale: 1.45, rotY: 0.4 },
    { x: 86, z: -172, scale: 1.65, rotY: 1.9 },
    { x: 152, z: -86, scale: 1.5, rotY: 2.5 },
    { x: 156, z: -158, scale: 1.6, rotY: 0.8 },
    { x: 62, z: -190, scale: 1.35, rotY: 3.1 },
    { x: 196, z: -118, scale: 1.5, rotY: 1.2 },
    { x: -120, z: 438, scale: 1.35, rotY: 0.5 },
    { x: 205, z: 438, scale: 1.35, rotY: 2.2 }, // Moved clear east of Bayshore Acoustic Tunnel!
    { x: 34, z: -34, scale: 1.15, rotY: 0.9 },
    { x: -34, z: -34, scale: 1.15, rotY: 2.4 },
  ];
  const treeBatches: Array<{ key: 'tree_sakura' | 'tree_ginkgo' | 'tree_banyan'; leafMat: THREE.Material; items: Array<{ x: number; z: number; scale: number; rotY: number }> }> = [
    { key: 'tree_sakura', leafMat: leafMarigoldMat, items: layout.trees.filter((t) => t.kind === 'marigold') },
    { key: 'tree_ginkgo', leafMat: leafGinkgoMat, items: layout.trees.filter((t) => t.kind === 'ginkgo') },
    { key: 'tree_banyan', leafMat: leafLushMat, items: extraBanyans },
  ];
  for (const batch of treeBatches) {
    if (batch.items.length === 0) continue;
    const tpl = assets.models.props[batch.key];
    tpl.traverse((ch) => {
      if (!(ch as THREE.Mesh).isMesh) return;
      const mesh = ch as THREE.Mesh;
      const isLeaf = mesh.name.includes('tree_leaves');
      const mat = isLeaf ? batch.leafMat : barkMat;
      const im = new THREE.InstancedMesh(mesh.geometry, mat, batch.items.length);
      batch.items.forEach((tr, i) => {
        im.setMatrixAt(
          i,
          new THREE.Matrix4().compose(
            new THREE.Vector3(tr.x, 0.16, tr.z),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tr.rotY),
            new THREE.Vector3(tr.scale, tr.scale, tr.scale)
          )
        );
      });
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = true;
      group.add(im);
    });
  }

  // Dense Understory: Fern Shrubs, Bamboo Groves, Mossy Boulders & Warm Stone Toro Lanterns!
  const fernSpots: Array<[number, number, number]> = [];
  for (let i = 0; i < 64; i++) {
    const isEast = i % 2 === 0;
    const fx = isEast ? 148 + ((i * 23) % 58) : 34 + ((i * 19) % 54);
    const fz = -212 + ((i * 31) % 175);
    fernSpots.push([fx, fz, 0.85 + (i % 5) * 0.25]);
  }
  assets.models.props.bush_fern.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const im = new THREE.InstancedMesh((ch as THREE.Mesh).geometry, leafFernMat, fernSpots.length);
    fernSpots.forEach(([fx, fz, sc], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(fx, 0.16, fz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.1),
        new THREE.Vector3(sc, sc, sc)
      ));
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  const bambooSpots: Array<[number, number, number]> = [
    [42, -55, 1.2], [46, -92, 1.35], [40, -145, 1.4], [52, -188, 1.25],
    [195, -52, 1.3], [202, -95, 1.4], [198, -162, 1.35], [164, -205, 1.2],
    [186, -202, 1.3], [78, -204, 1.2], [35, -196, 1.15], [150, -45, 1.25],
  ];
  const bambooCulmMat = new THREE.MeshStandardMaterial({ map: tex.barkBamboo, roughness: 0.48 });
  assets.models.props.bamboo_cluster.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const m = (ch as THREE.Mesh).name.includes('leaves') ? leafLushMat : bambooCulmMat;
    const im = new THREE.InstancedMesh((ch as THREE.Mesh).geometry, m, bambooSpots.length);
    bambooSpots.forEach(([bx, bz, sc], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(bx, 0.16, bz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.9),
        new THREE.Vector3(sc, sc, sc)
      ));
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Mossy Basalt Boulders lining Sakura River & Cascade Plunge Pool
  const rockSpots: Array<[number, number, number]> = [
    [94, -192, 1.8], [142, -192, 2.0], [93, -155, 1.5], [144, -148, 1.4],
    [94, -110, 1.35], [144, -95, 1.55], [96, -70, 1.6], [140, -68, 1.45],
    [118, -198, 2.2], [75, -80, 1.2], [166, -120, 1.3], [48, -122, 1.15],
  ];
  assets.models.env.rock_cluster.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const im = new THREE.InstancedMesh((ch as THREE.Mesh).geometry, mossRockMat, rockSpots.length);
    rockSpots.forEach(([rx, rz, sc], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(rx, 0.12, rz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.4),
        new THREE.Vector3(sc, sc, sc)
      ));
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Ornate Japanese Cyber-Arch Footbridges spanning Sakura Emerald River!
  for (const bz of [-102, -158]) {
    const br = assets.models.props.arch_bridge.clone(true);
    br.position.set(118, 0.28, bz);
    br.scale.set(2.5, 1.35, 1.15);
    group.add(br);
  }

  // Stone Toro Garden Lanterns glowing warm amber along riverbanks & Torii avenues
  const toroSpots: Array<[number, number]> = [];
  for (let z = -66; z >= -196; z -= 26) {
    toroSpots.push([88, z], [148, z]);
  }
  const toroGlowMat = new THREE.MeshBasicMaterial({ color: 0xffb852 });
  assets.models.props.toro_lantern.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const isGlow = (ch as THREE.Mesh).name.includes('glow');
    const im = new THREE.InstancedMesh((ch as THREE.Mesh).geometry, isGlow ? toroGlowMat : mossRockMat, toroSpots.length);
    toroSpots.forEach(([tx, tz], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(tx, 0.16, tz));
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Glowing Cyber Planter Benches along Shibuya sidewalks & Sakura riverbanks
  const benchSpots: Array<[number, number, number]> = [
    [18.8, 36, -Math.PI / 2], [-18.8, 36, Math.PI / 2],
    [18.8, -42, -Math.PI / 2], [-18.8, -42, Math.PI / 2],
    [88, -79, Math.PI / 2], [88, -131, Math.PI / 2], [88, -170, Math.PI / 2],
    [148, -79, -Math.PI / 2], [148, -131, -Math.PI / 2], [148, -170, -Math.PI / 2],
    [-60, 434, 0], [60, 434, 0], [0, 434, 0],
  ];
  assets.models.props.cyber_bench.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const mesh = ch as THREE.Mesh;
    const isNeon = mesh.name.includes('neon');
    const im = new THREE.InstancedMesh(mesh.geometry, isNeon ? crownNeonMat : mesh.material, benchSpots.length);
    benchSpots.forEach(([bx, bz, ry], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(bx, 0.16, bz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
        new THREE.Vector3(1, 1, 1)
      ));
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Floating Glowing Lotus Pads & Blossoms across Sakura Emerald Koi River!
  const lotusSpots: Array<[number, number, number, number]> = [
    [98, -74, 0.9, 0.2], [104, -84, 1.15, 1.4], [134, -76, 1.0, 2.3], [128, -90, 0.85, 0.7],
    [102, -118, 1.1, 1.8], [136, -126, 0.95, 2.9], [110, -140, 1.2, 0.5], [130, -146, 0.9, 1.1],
    [100, -172, 1.15, 2.4], [138, -178, 1.05, 0.3], [112, -184, 0.85, 1.6], [126, -170, 1.1, 2.8],
    [96, -142, 0.8, 0.9], [140, -108, 1.0, 1.9],
  ];
  assets.models.props.holo_lotus.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const mesh = ch as THREE.Mesh;
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, lotusSpots.length);
    lotusSpots.forEach(([lx, lz, sc, ry], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(lx, 0.23, lz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
        new THREE.Vector3(sc, sc, sc)
      ));
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Futuristic Glass-and-Titanium Tokyo Cyber Bus Shelters along major boulevards!
  const shelterSpots: Array<[number, number, number]> = [
    [17.6, 86, -Math.PI / 2], [-17.6, 118, Math.PI / 2],
    [17.6, -102, -Math.PI / 2], [-17.6, -138, Math.PI / 2],
    [96, 17.6, Math.PI], [-96, -17.6, 0],
    [-222.4, -74, Math.PI / 2], [257.6, 74, -Math.PI / 2],
  ];
  assets.models.props.bus_shelter.traverse((ch) => {
    if (!(ch as THREE.Mesh).isMesh) return;
    const mesh = ch as THREE.Mesh;
    const mat = mesh.name.includes('neon') ? crownNeonMat : (mesh.name.includes('metal') ? cyberMetalMat : mesh.material);
    const im = new THREE.InstancedMesh(mesh.geometry, mat, shelterSpots.length);
    shelterSpots.forEach(([sx, sz, ry], i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(
        new THREE.Vector3(sx, 0.16, sz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
        new THREE.Vector3(1, 1, 1)
      ));
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  });

  // Subtle Road-Edge Cyber Cat-Eye LED Reflectors framing central Shibuya boulevards!
  const catEyeGeo = new THREE.BoxGeometry(0.22, 0.06, 0.42);
  const catEyeMat = new THREE.MeshBasicMaterial({ color: 0x38d8ff });
  const catEyePositions: THREE.Matrix4[] = [];
  for (let p = -230; p <= 230; p += 20) {
    if (Math.abs(p) < 28) continue;
    catEyePositions.push(
      new THREE.Matrix4().makeTranslation(-12.4, 0.05, p),
      new THREE.Matrix4().makeTranslation(12.4, 0.05, p),
      new THREE.Matrix4().compose(new THREE.Vector3(p, 0.05, -12.4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(1, 1, 1)),
      new THREE.Matrix4().compose(new THREE.Vector3(p, 0.05, 12.4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(1, 1, 1))
    );
  }
  const catEyes = new THREE.InstancedMesh(catEyeGeo, catEyeMat, catEyePositions.length);
  catEyePositions.forEach((m4, i) => catEyes.setMatrixAt(i, m4));
  catEyes.instanceMatrix.needsUpdate = true;
  group.add(catEyes);

  // -------------------------------------------------------------------------
  // 9. Monumental Verdant Cascade Spire, Sky-Bridges, Mountains & Waterfalls!
  // -------------------------------------------------------------------------
  // Towering Cascade Megastructure anchoring the head of Sakura Shrine Emerald River!
  const cascade = assets.models.buildings.waterfall_tower.clone(true);
  cascade.position.set(118, 0.16, -214);
  cascade.rotation.y = 0; // +Z spillways pour straight SOUTH into the emerald koi river!
  assignBuildingMats(cascade, 0);
  group.add(cascade);
  waterfalls.push(
    { x: 118, yTop: 78, yBottom: 54, z: -201, width: 16, rotY: 0 },
    { x: 118, yTop: 54, yBottom: 26, z: -200, width: 20, rotY: 0 },
    { x: 118, yTop: 26, yBottom: -0.2, z: -199, width: 24, rotY: 0 },
  );

  // Hide distant mountain/vine clutter from planar reflector by setting reasonable draw cost
  waterfalls.push(
    { x: -120, yTop: 52, yBottom: 0, z: -48, width: 12, rotY: 0 },
    { x: 64, yTop: 48, yBottom: 0, z: -214, width: 11, rotY: 0 },
  );

  // Dramatic Cyber Sky-Bridges arcing high above boulevards (Y = 20m..24m — zero collision!)
  const bridgePlacements: Array<[number, number, number, number]> = [
    [0, 21.5, -58, 0],
    [0, 23.0, 96, 0],
    [-240, 22.0, -108, 0],
    [-115, 20.5, 0, Math.PI * 0.5],
  ];
  for (const [bx, by, bz, ry] of bridgePlacements) {
    const sb = assets.models.buildings.skybridge.clone(true);
    sb.position.set(bx, by, bz);
    sb.rotation.y = ry;
    assignBuildingMats(sb, 0);
    group.add(sb);
  }

  // Lush Cascading Vine Curtains draped across Flagship Towers, Sky-Bridges & Boulevards!
  const vineGeo = new THREE.PlaneGeometry(11.5, 22.0);
  const vineInstSpots: THREE.Matrix4[] = [];
  layout.buildings.forEach((b, idx) => {
    if (b.kind === 'danchi') return; // Keep concrete apartment balconies clean & readable
    if (idx % 2 !== 0 && b.kind !== 'flagship' && b.kind !== 'warehouse') return;
    const h = b.kind === 'glass' ? 38 : (b.kind === 'setback' ? 28 : (b.kind === 'warehouse' ? 7.5 : 16));
    const fwd = new THREE.Vector3(Math.sin(b.rotY), 0, Math.cos(b.rotY));
    const dist = b.kind === 'midrise' || b.kind === 'warehouse' ? 8.4 : 12.6;
    const pos = new THREE.Vector3(b.x, h, b.z).addScaledVector(fwd, dist);
    if (isNearTunnelStructure(pos.x, pos.z, 8.0)) return;
    vineInstSpots.push(
      new THREE.Matrix4().compose(
        pos,
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.rotY),
        b.kind === 'warehouse'
          ? new THREE.Vector3(0.65, 0.45, 1)
          : new THREE.Vector3(0.95 + (idx % 3) * 0.25, 0.85 + (idx % 4) * 0.22, 1)
      )
    );
  });
  // Drape glowing vines under sky-bridges
  for (const [bx, by, bz, ry] of bridgePlacements) {
    for (const off of [-14, 0, 14]) {
      const px = bx + Math.cos(ry) * off;
      const pz = bz - Math.sin(ry) * off;
      vineInstSpots.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(px, by - 7.5, pz),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
          new THREE.Vector3(0.7, 0.72, 1)
        )
      );
    }
  }
  const vineMesh = new THREE.InstancedMesh(vineGeo, vineMat, vineInstSpots.length);
  vineInstSpots.forEach((m4, i) => vineMesh.setMatrixAt(i, m4));
  vineMesh.instanceMatrix.needsUpdate = true;
  group.add(vineMesh);

  // Floating Holographic Kanji Cyber Ads beside Shibuya Scramble!
  const holoGeo = new THREE.PlaneGeometry(16, 8);
  const holoSpecs: Array<[number, number, number, number, number]> = [
    [-34, 24, -46, 0.45, 0],
    [36, 26, -54, -0.52, 1],
    [-42, 22, 58, 2.5, 1],
    [118, 42, -184, 0, 0],
  ];
  for (const [hx, hy, hz, ry, idx] of holoSpecs) {
    const hm = new THREE.MeshBasicMaterial({
      map: tex.holoAds[idx % tex.holoAds.length],
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const hMesh = new THREE.Mesh(holoGeo, hm);
    hMesh.position.set(hx, hy, hz);
    hMesh.rotation.y = ry;
    group.add(hMesh);
  }

  // Surrounding Karst / Volcanic Mountain Amphitheater + Massive Horizon Waterfalls!
  const mtnPlacements: Array<[number, number, number, number, number]> = [
    [0, -970, 0, 2.6, 1.45],
    [-440, -930, 0.55, 2.2, 1.25],
    [460, -930, -0.55, 2.3, 1.35],
    [-960, -140, Math.PI * 0.48, 2.5, 1.15],
    [960, -140, -Math.PI * 0.48, 2.5, 1.2],
    [-920, 260, Math.PI * 0.56, 1.9, 0.95],
    [920, 260, -Math.PI * 0.56, 1.9, 0.95],
    [-420, 860, 0.2, 1.5, 0.85], // Dramatic coastal karst sea-stack in Tokyo Bay!
    [430, 860, -0.3, 1.6, 0.9],
  ];
  for (const [mx, mz, ry, sx, sy] of mtnPlacements) {
    const mtn = assets.models.env.mountain_ridge.clone(true);
    mtn.position.set(mx, -2, mz);
    mtn.rotation.y = ry;
    mtn.scale.set(sx, sy, sx);
    mtn.traverse((ch) => {
      if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).material = mossRockMat;
    });
    group.add(mtn);
  }
  // Colossal distant mountain waterfalls plunging from the amphitheater!
  waterfalls.push(
    { x: -165, yTop: 120, yBottom: 0, z: -870, width: 34, rotY: 0.15 },
    { x: 185, yTop: 132, yBottom: 0, z: -870, width: 38, rotY: -0.15 },
    { x: -810, yTop: 95, yBottom: 0, z: -120, width: 28, rotY: Math.PI * 0.48 },
    { x: 810, yTop: 104, yBottom: 0, z: -140, width: 30, rotY: -Math.PI * 0.48 },
  );

  // Bayfront Guardrail along promenade edge
  const railCount = Math.floor(1520 / 10);
  const railGeo = new THREE.BoxGeometry(9.2, 0.18, 0.16);
  const railInst = new THREE.InstancedMesh(railGeo, expRailMat, railCount);
  const postGeo = new THREE.BoxGeometry(0.18, 1.05, 0.18);
  const postInst = new THREE.InstancedMesh(postGeo, expRailMat, railCount);
  for (let i = 0; i < railCount; i++) {
    const rx = -760 + i * 10;
    railInst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(rx, 0.96, BAY_WATER_Z - 7.5));
    postInst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(rx - 4.6, 0.54, BAY_WATER_Z - 7.5));
  }
  railInst.instanceMatrix.needsUpdate = true;
  postInst.instanceMatrix.needsUpdate = true;
  group.add(railInst, postInst);

  // Speed Trap Sleek Horizon-Style Metallic Sensor Gates
  const trapPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 });
  const trapGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
  for (const st of layout.speedTraps) {
    const trapG = new THREE.Group();
    const y = st.id === 'trap_expressway' ? EXPRESSWAY_Y : 0;
    trapG.position.set(st.x, y, st.z);
    trapG.rotation.y = st.rotY;
    for (const sx of [-st.radius + 1.0, st.radius - 1.0]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.38, 6.2, 0.38), trapPoleMat);
      p.position.set(sx, 3.1, 0);
      trapG.add(p);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.2, 0.42), trapGlowMat);
      strip.position.set(sx, 3.2, 0);
      trapG.add(strip);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry((st.radius - 1.0) * 2, 0.16, 0.22), trapGlowMat);
    bar.position.set(0, 6.2, 0);
    trapG.add(bar);
    group.add(trapG);
  }

  // Open-World Race Event Start Beacons (sleek low ground rings!)
  const eventBeacons: BuiltCity['eventBeacons'] = [];
  for (const ev of layout.events) {
    const start = ev.waypoints[0];
    const eg = new THREE.Group();
    eg.position.set(start.x, 0.08, start.z);
    const col = new THREE.Color(ev.accent);
    const ringMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 8, 32), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25;
    eg.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 28, 20, 1, true), beamMat);
    beam.position.y = 14;
    eg.add(beam);
    group.add(eg);
    eventBeacons.push({ id: ev.id, group: eg, ring });
  }

  // -------------------------------------------------------------------------
  // 10. Prompt 3 Districts: Acoustic Tunnels, Utility Poles + Catenary Cables,
  //     Kaiyo Industrial Dock (Containers & Port Cranes) & Sidewalk Maintenance Bots!
  // -------------------------------------------------------------------------
  // A) Roofed Shuto Acoustic Tunnel Modules (with hazard curb walls & turbine fans!)
  const tunnelLedMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9e,
    emissive: new THREE.Color('#ffd078'),
    emissiveIntensity: 3.4,
  });
  for (const tz of TUNNEL_ZONES) {
    const segLen = tz.length / tz.segments;
    for (let si = 0; si < tz.segments; si++) {
      const offset = -tz.length * 0.5 + (si + 0.5) * segLen;
      const seg = assets.models.env.tunnel_segment.clone(true);
      seg.position.set(
        tz.axis === 'ew' ? tz.cx + offset : tz.cx,
        0,
        tz.axis === 'ew' ? tz.cz : tz.cz + offset
      );
      seg.rotation.y = tz.axis === 'ew' ? Math.PI * 0.5 : 0;
      seg.traverse((ch) => {
        if (!(ch as THREE.Mesh).isMesh) return;
        const m = ch as THREE.Mesh;
        if (m.name.includes('tunnel_inner_walls')) m.material = tunnelWallMat;
        else if (m.name.includes('tunnel_lights')) m.material = tunnelLedMat;
      });
      group.add(seg);
    }
  }

  // B) Japanese Concrete Utility Poles (Instanced) + Sagging Catenary Overhead Cables!
  const poleCount = layout.utilityPoles.length;
  if (poleCount > 0) {
    assets.models.env.utility_pole.traverse((ch) => {
      if (!(ch as THREE.Mesh).isMesh) return;
      const mesh = ch as THREE.Mesh;
      const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, poleCount);
      layout.utilityPoles.forEach((up, i) => {
        im.setMatrixAt(i, new THREE.Matrix4().compose(
          new THREE.Vector3(up.x, 0.16, up.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), up.rotY),
          new THREE.Vector3(1, 1, 1)
        ));
      });
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    });

    // Sagging catenary power lines grouped in a single super-fast LineSegments draw call!
    const wireVerts: number[] = [];
    const byGroup = new Map<number, typeof layout.utilityPoles>();
    for (const p of layout.utilityPoles) {
      if (!byGroup.has(p.groupId)) byGroup.set(p.groupId, []);
      byGroup.get(p.groupId)!.push(p);
    }
    const segsPerWire = 6;
    byGroup.forEach((poles) => {
      for (let i = 0; i < poles.length - 1; i++) {
        const a = poles[i];
        const b = poles[i + 1];
        if (Math.hypot(b.x - a.x, b.z - a.z) > 62) continue; // skip across wide intersections
        for (const hOff of [8.2, 9.2]) {
          for (const lat of [-0.95, 0.95]) {
            const ox = Math.cos(a.rotY) * lat;
            const oz = -Math.sin(a.rotY) * lat;
            for (let s = 0; s < segsPerWire; s++) {
              const t0 = s / segsPerWire;
              const t1 = (s + 1) / segsPerWire;
              const sag0 = 4 * t0 * (1 - t0) * 0.72;
              const sag1 = 4 * t1 * (1 - t1) * 0.72;
              wireVerts.push(
                a.x + (b.x - a.x) * t0 + ox, hOff - sag0, a.z + (b.z - a.z) * t0 + oz,
                a.x + (b.x - a.x) * t1 + ox, hOff - sag1, a.z + (b.z - a.z) * t1 + oz
              );
            }
          }
        }
      }
    });
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
    const wireMat = new THREE.LineBasicMaterial({ color: 0x161a22, transparent: true, opacity: 0.72 });
    group.add(new THREE.LineSegments(wireGeo, wireMat));
  }

  // C) Kaiyo Bayfront Industrial Shipping Containers (batched per logistics texture!)
  for (let ti = 0; ti < containerMats.length; ti++) {
    const items = layout.containers.filter((c) => c.texIdx === ti);
    if (items.length === 0) continue;
    assets.models.props.shipping_container.traverse((ch) => {
      if (!(ch as THREE.Mesh).isMesh) return;
      const mesh = ch as THREE.Mesh;
      const mat = mesh.name.includes('container_body') ? containerMats[ti] : mesh.material;
      const im = new THREE.InstancedMesh(mesh.geometry, mat, items.length);
      items.forEach((c, i) => {
        im.setMatrixAt(i, new THREE.Matrix4().compose(
          new THREE.Vector3(c.x, c.y, c.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.rotY),
          new THREE.Vector3(1, 1, 1)
        ));
      });
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    });
  }

  // D) Towering Bayfront Port Container Gantry Cranes overlooking Tokyo Bay!
  for (const cr of layout.cranes) {
    const crane = assets.models.props.crane_gantry.clone(true);
    crane.position.set(cr.x, 0.16, cr.z);
    crane.rotation.y = cr.rotY;
    group.add(crane);
  }

  // E) Autonomous Sidewalk Maintenance Bots gliding cleanly along sidewalks!
  const maintBots: Array<{ root: THREE.Group; ax: number; az: number; bx: number; bz: number; speed: number; phase: number }> = [];
  const botRoutes: Array<[number, number, number, number]> = [
    [16.8, 32, 16.8, 128],
    [-16.8, -32, -16.8, -128],
    [32, 16.8, 120, 16.8],
    [-130, 434, 60, 434],
    [224, -40, 224, -150],
    [-256, 20, -256, -80],
  ];
  botRoutes.forEach(([ax, az, bx, bz], i) => {
    const bot = assets.models.props.maintenance_bot.clone(true);
    bot.position.set(ax, 0.16, az);
    group.add(bot);
    maintBots.push({ root: bot, ax, az, bx, bz, speed: 0.08 + (i % 3) * 0.02, phase: i * 1.3 });
  });

  // F) Industrial Warehouse Smokestack Steam Plumes (Kaiyo Industrial Dock living atmosphere!)
  const steamStacks: Array<{ x: number; y: number; z: number }> = [];
  layout.buildings.forEach((b) => {
    if (b.kind !== 'warehouse') return;
    const cR = Math.cos(b.rotY);
    const sR = Math.sin(b.rotY);
    const lx = -6.0 * b.scale;
    const lz = 4.2 * b.scale;
    steamStacks.push({
      x: b.x + lx * cR + lz * sR,
      y: 21.8 * b.scale,
      z: b.z - lx * sR + lz * cR,
    });
  });
  const puffsPerStack = 4;
  const totalSteam = steamStacks.length * puffsPerStack;
  let steamMesh: THREE.InstancedMesh | null = null;
  if (totalSteam > 0) {
    const steamMat = new THREE.MeshBasicMaterial({
      map: tex.smokePuff,
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    steamMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), steamMat, totalSteam);
    steamMesh.frustumCulled = false;
    group.add(steamMesh);
  }
  const tmpSteamM = new THREE.Matrix4();
  const tmpSteamS = new THREE.Vector3();
  const tmpSteamQ = new THREE.Quaternion();
  const tmpSteamP = new THREE.Vector3();

  // Active Race Checkpoint Group (populated dynamically by GameEngine)
  const checkpointGroup = new THREE.Group();
  group.add(checkpointGroup);

  return {
    group,
    wetRoadSystems,
    emissiveMaterials,
    screenMaterials,
    lampBulbMat,
    lampGlowPools,
    signalGroups,
    eventBeacons,
    waterfalls,
    checkpointGroup,
    updateDynamic(elapsed: number, neonBoost: number, wetness: number, rainIntensity: number, windSpeed = 4.0) {
      for (const w of wetRoadSystems) {
        w.setWeather(wetness, rainIntensity);
      }
      // Update GPU wind-driven vertex sway across every tree, fern, bamboo & hanging vine!
      uWindStrength.value = Math.min(2.2, 0.25 + windSpeed * 0.12);

      // Drift industrial dock smokestack steam plumes gently downwind!
      if (steamMesh) {
        let si = 0;
        const wDrift = Math.max(2.0, windSpeed * 0.9);
        for (let k = 0; k < steamStacks.length; k++) {
          const st = steamStacks[k];
          for (let j = 0; j < puffsPerStack; j++) {
            const life = (elapsed * 0.22 + j / puffsPerStack + k * 0.17) % 1.0;
            const sc = 3.2 + life * 11.5;
            tmpSteamP.set(st.x - life * wDrift * 1.4, st.y + life * 16.0, st.z - life * wDrift * 0.8);
            tmpSteamS.set(sc, sc * 0.8, 1);
            tmpSteamQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), elapsed * 0.1 + j);
            tmpSteamM.compose(tmpSteamP, tmpSteamQ, tmpSteamS);
            steamMesh.setMatrixAt(si++, tmpSteamM);
          }
        }
        steamMesh.instanceMatrix.needsUpdate = true;
      }

      // Animate autonomous sidewalk maintenance bots smoothly back and forth
      for (const b of maintBots) {
        const ping = 0.5 - 0.5 * Math.cos(elapsed * b.speed * Math.PI + b.phase);
        const goingFwd = Math.sin(elapsed * b.speed * Math.PI + b.phase) >= 0;
        const x = b.ax + (b.bx - b.ax) * ping;
        const z = b.az + (b.bz - b.az) * ping;
        b.root.position.set(x, 0.16, z);
        const dx = (b.bx - b.ax) * (goingFwd ? 1 : -1);
        const dz = (b.bz - b.az) * (goingFwd ? 1 : -1);
        b.root.rotation.y = Math.atan2(-dx, -dz);
      }

      // Disable interior window glow completely in bright Tokyo Morning!
      for (const item of emissiveMaterials) {
        item.mat.emissiveIntensity = item.baseIntensity * neonBoost;
      }
      // Also make arcade/glass/danchi facades turn realistic matte daylight glass in Clear Skies
      const isDay = neonBoost < 0.2;
      facArcMat.emissiveIntensity = isDay ? 0.0 : 1.25 * neonBoost;
      facGlassMat.emissiveIntensity = isDay ? 0.0 : 1.25 * neonBoost;
      facConcMat.emissiveIntensity = isDay ? 0.0 : 0.92 * neonBoost;
      facTileMat.emissiveIntensity = isDay ? 0.0 : 1.05 * neonBoost;
      facDanchiMat.emissiveIntensity = isDay ? 0.0 : 0.85 * neonBoost;
      // Lift glass/concrete daylight tint slightly so daytime skyscrapers reflect sunlit sky cleanly
      facGlassMat.color.setHex(isDay ? 0xb8cde3 : 0xffffff);
      facConcMat.color.setHex(isDay ? 0xe5e5e8 : 0xffffff);
      facTileMat.color.setHex(isDay ? 0xe6ddd4 : 0xffffff);
      facArcMat.color.setHex(isDay ? 0xc8ccd6 : 0xffffff);
      facDanchiMat.color.setHex(isDay ? 0xe6e4de : 0xffffff);

      // Subtle animated pulse on wet puddle glow pools
      const poolOpacity = Math.max(0, (neonBoost - 0.55) * 0.14 * (0.35 + wetness * 0.85));
      lampPoolMat.opacity = poolOpacity;
      for (const p of lampGlowPools) p.visible = poolOpacity > 0.015;

      // Subtle living screen brightness modulation
      for (let i = 0; i < screenMaterials.length; i++) {
        const pulse = 0.92 + 0.08 * Math.sin(elapsed * 2.2 + i * 1.9);
        screenMaterials[i].color.setScalar((0.68 + neonBoost * 0.28) * pulse);
      }

      // Synchronized Japanese traffic light cycle (14s total)
      const cycle = elapsed % 14;
      for (const sg of signalGroups) {
        const isMyTurn = (sg.phase === 'ns' && cycle < 7) || (sg.phase === 'ew' && cycle >= 7);
        const phaseT = sg.phase === 'ns' ? cycle : cycle - 7;
        const green = isMyTurn && phaseT < 5.2;
        const amber = isMyTurn && phaseT >= 5.2;
        const red = !isMyTurn;
        sg.greenMat.emissiveIntensity = green ? 3.8 : 0.08;
        sg.amberMat.emissiveIntensity = amber ? 3.8 : 0.08;
        sg.redMat.emissiveIntensity = red ? 3.8 : 0.08;
      }

      // Pulse floating Race Event Beacons
      for (let i = 0; i < eventBeacons.length; i++) {
        const b = eventBeacons[i];
        b.ring.position.y = 0.85 + Math.sin(elapsed * 2.8 + i) * 0.35;
        b.ring.rotation.z = elapsed * 0.6;
        const s = 1 + Math.sin(elapsed * 3.0 + i) * 0.05;
        b.ring.scale.set(s, s, 1);
      }
    },
    setPlanarReflections(enabled: boolean) {
      for (const w of wetRoadSystems) {
        w.setReflectionEnabled(enabled);
      }
    },
  };
}
