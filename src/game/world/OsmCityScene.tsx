import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import rawOsm from './realTokyoOsm.json';
import { SHOPS } from './WorldData';
import { WATER_LEVEL } from '../core/GameConfig';
import { runtimeState } from '../core/GameEngine';
import { advanceTrafficPhase, getTrafficSignalColor } from './RoadSystem';
import { BAY_SHORE_START_Z, BEACH_RAMP_END_Z, SEABED_Y } from './WaterSystem';
import { useGameStore } from '../../store/useGameStore';
import { RealBuildings4K, RealRoads4K } from './RealShibuya4K';
import { ParallaxOcclusionPlaza } from '../graphics/ParallaxOcclusionMaterial';
import { ProceduralInstancing } from '../graphics/ProceduralInstancing';
import { PlanarReflectionLayer } from '../graphics/PlanarReflectionLayer';
import { VolumetricEffects } from '../graphics/VolumetricEffects';

interface OsmBuilding { p: Array<[number, number]>; h: number; cx: number; cz: number; w: number; d: number; n?: string; }
interface OsmRoad { p: Array<[number, number]>; t: string; w: number; e?: number; n?: string; }
interface OsmRail { p: Array<[number, number]>; e?: number; n?: string; }
interface OsmPark { p: Array<[number, number]>; n?: string; }

export const REAL_TOKYO_OSM = rawOsm as unknown as {
  center: { lat: number; lon: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  buildings: OsmBuilding[];
  roads: OsmRoad[];
  rails: OsmRail[];
  parks: OsmPark[];
};

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying float vWave;
  varying vec3 vNormalApprox;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float w1 = sin(wp.x * 0.08 + uTime * 1.45) * 0.08;
    float w2 = cos(wp.z * 0.11 - uTime * 1.1) * 0.06;
    float w3 = sin((wp.x + wp.z) * 0.045 + uTime * 0.9) * 0.04;
    float w = w1 + w2 + w3;
    float dx = cos(wp.x * 0.08 + uTime * 1.45) * 0.006;
    float dz = -sin(wp.z * 0.11 - uTime * 1.1) * 0.007;
    vNormalApprox = normalize(vec3(-dx * 10.0, 1.0, -dz * 10.0));
    wp.y += w;
    vWave = w;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uShoreZ;
  varying vec3 vWorldPos;
  varying float vWave;
  varying vec3 vNormalApprox;
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, vNormalApprox)), 3.2);
    vec3 shallowColor = vec3(0.18, 0.50, 0.58);
    vec3 deepColor = vec3(0.05, 0.22, 0.37);
    vec3 skyReflect = vec3(0.62, 0.80, 0.94);
    float distShore = clamp((vWorldPos.z - uShoreZ) / 36.0, 0.0, 1.0);
    vec3 waterBody = mix(shallowColor, deepColor, distShore);
    float r1 = sin(vWorldPos.x * 0.95 + uTime * 2.1 + vWorldPos.z * 0.32);
    float r2 = cos(vWorldPos.z * 1.15 - uTime * 1.7 + vWorldPos.x * 0.41);
    vec3 sunDir = normalize(vec3(0.45, 0.65, 0.5));
    vec3 microN = normalize(vNormalApprox + vec3(r1 * 0.08, 0.0, r2 * 0.08));
    float sunSpec = pow(max(0.0, dot(microN, normalize(sunDir + viewDir))), 85.0);
    float foamBand = 1.0 - smoothstep(0.0, 3.6, abs(vWorldPos.z - (uShoreZ + 3.0)) + vWave * 3.0);
    vec3 col = mix(waterBody, skyReflect, clamp(fresnel * 0.65, 0.08, 0.68));
    col += vec3(1.0, 0.98, 0.93) * sunSpec * 1.35 + vec3(0.95, 0.98, 1.0) * foamBand * 0.42;
    gl_FragColor = vec4(col, mix(0.64, 0.92, clamp(distShore + fresnel * 0.35, 0.0, 1.0)));
  }
`;

// Real MLIT Project PLATEAU 1km × 1km photo-textured Shibuya, Tokyo tiles (~2.26 km × 1.85 km total!)
const PLATEAU_Y_OFFSET = -24.6;
const PLATEAU_TILES: Array<{ id: string; url: string; pos: [number, number, number] }> = [
  { id: 'ne_scramble', url: '/assets/models/plateau_shibuya_ne.glb', pos: [515.6, PLATEAU_Y_OFFSET, -333.9] },
  { id: 'nw_109', url: '/assets/models/plateau_shibuya_nw.glb', pos: [-616.1, PLATEAU_Y_OFFSET, -335.4] },
  { id: 'se_ebisu', url: '/assets/models/plateau_shibuya_se.glb', pos: [514.4, PLATEAU_Y_OFFSET, 590.6] },
  { id: 'sw_cerulean', url: '/assets/models/plateau_shibuya_sw.glb', pos: [-617.4, PLATEAU_Y_OFFSET, 589.1] },
];

function prepMesh(root: THREE.Object3D, castShadow = true, receiveShadow = true, envIntensity = 1.0, polygonOffset = false): THREE.Object3D {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;
      if (obj.material && !Array.isArray(obj.material) && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.envMapIntensity = envIntensity;
        if (polygonOffset) {
          obj.material.polygonOffset = true;
          obj.material.polygonOffsetFactor = -1;
        }
      }
    }
  });
  return root;
}

/**
 * Loads real MLIT Project PLATEAU photo-textured buildings (LOD2 + LOD1) cleanly,
 * hiding the flat untextured PLATEAU ground sheet so our crisp dark PBR asphalt OSM roads
 * & tiled sidewalks render cleanly with zero Z-fighting!
 */
const PlateauTileMesh: React.FC<{ url: string; position: [number, number, number] }> = ({ url, position }) => {
  const [visual, setVisual] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    void MeshoptDecoder.ready.then(() => {
      loader.load(
        url,
        (gltf) => {
          if (cancelled) return;
          gltf.scene.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const nm = (obj.name || '').toLowerCase();
            // Hide untextured flat grey terrain/road sheets so our crisp PBR OSM roads & tiled sidewalks shine cleanly!
            if (nm.includes('terrain') || nm.includes('roads')) {
              obj.visible = false;
              return;
            }
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material && !Array.isArray(obj.material) && obj.material instanceof THREE.MeshStandardMaterial) {
              obj.material.envMapIntensity = nm.includes('lod2') ? 1.15 : 0.85;
              // Soften overly pitch-black untextured LOD1 facades slightly for realistic sunny daylight bounce
              if (nm.includes('lod1') && !obj.material.map) {
                obj.material.color.lerp(new THREE.Color('#c8ccd0'), 0.42);
              }
            }
          });
          setVisual(gltf.scene);
        },
        undefined,
        (err) => console.warn('PLATEAU tile load error:', url, err),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return visual ? <primitive object={visual} position={position} /> : null;
};

const GLBStatic: React.FC<{
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  polygonOffset?: boolean;
}> = ({ url, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, castShadow = true, receiveShadow = true, polygonOffset = false }) => {
  const { scene } = useGLTF(url);
  const cloned = useMemo(
    () => prepMesh(scene.clone(true), castShadow, receiveShadow, 1.0, polygonOffset),
    [scene, castShadow, receiveShadow, polygonOffset],
  );
  return <primitive object={cloned} position={position} rotation={rotation} scale={[scale, scale, scale]} />;
};

// Realistic proportioned Japanese horizontal LED traffic signal gantry (replaces oversized yellow pedestal!)
const RealTrafficGantry: React.FC<{
  position: [number, number, number];
  rotY: number;
  axis: 'ns' | 'ew';
}> = ({ position, rotY, axis }) => {
  const redRef = useRef<THREE.MeshBasicMaterial>(null);
  const yellowRef = useRef<THREE.MeshBasicMaterial>(null);
  const greenRef = useRef<THREE.MeshBasicMaterial>(null);
  const pedRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((_, rawDelta) => {
    if (axis === 'ns') {
      const next = advanceTrafficPhase(runtimeState.trafficPhase, runtimeState.trafficPhaseTimer, Math.min(rawDelta, 0.05));
      runtimeState.trafficPhase = next.phase;
      runtimeState.trafficPhaseTimer = next.timer;
    }
    const sig = getTrafficSignalColor(runtimeState.trafficPhase, axis);
    if (redRef.current) redRef.current.color.set(sig === 'red' ? '#ff2942' : '#3a1418');
    if (yellowRef.current) yellowRef.current.color.set(sig === 'yellow' ? '#facc15' : '#383012');
    if (greenRef.current) greenRef.current.color.set(sig === 'green' ? '#10d978' : '#103322');
    if (pedRef.current) pedRef.current.color.set(runtimeState.trafficPhase === 4 ? '#10d978' : '#ff2942');
  });

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 3.6, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.16, 7.2, 10]} />
        <meshStandardMaterial color="#6e7378" metalness={0.62} roughness={0.38} />
      </mesh>
      <mesh position={[3.0, 6.5, 0]}>
        <boxGeometry args={[6.0, 0.18, 0.18]} />
        <meshStandardMaterial color="#6e7378" metalness={0.62} roughness={0.38} />
      </mesh>
      <mesh position={[4.6, 6.5, 0.12]}>
        <boxGeometry args={[2.1, 0.56, 0.28]} />
        <meshStandardMaterial color="#23272e" roughness={0.55} />
      </mesh>
      <mesh position={[3.95, 6.5, 0.28]}>
        <circleGeometry args={[0.18, 12]} />
        <meshBasicMaterial ref={redRef} color="#ff2942" />
      </mesh>
      <mesh position={[4.6, 6.5, 0.28]}>
        <circleGeometry args={[0.18, 12]} />
        <meshBasicMaterial ref={yellowRef} color="#383012" />
      </mesh>
      <mesh position={[5.25, 6.5, 0.28]}>
        <circleGeometry args={[0.18, 12]} />
        <meshBasicMaterial ref={greenRef} color="#103322" />
      </mesh>
      <mesh position={[0.35, 3.1, 0.18]}>
        <boxGeometry args={[0.42, 0.78, 0.2]} />
        <meshStandardMaterial color="#23272e" />
      </mesh>
      <mesh position={[0.35, 3.1, 0.3]}>
        <circleGeometry args={[0.13, 10]} />
        <meshBasicMaterial ref={pedRef} color="#ff2942" />
      </mesh>
    </group>
  );
};

// Clean natural organic Japanese tree (zero white base disc, zero woven blob!)
const NaturalStreetTree: React.FC<{ x: number; z: number; sakura?: boolean }> = React.memo(({ x, z, sakura }) => {
  const pal = sakura ? ['#f2b6c8', '#e8a0b6', '#f7cedc'] : ['#3d6e37', '#4e8344', '#2e572a'];
  return (
    <group position={[x, 0, z]}>
      {/* Dark mulch tree pit flush in sidewalk */}
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[1.9, 0.08, 1.9]} />
        <meshStandardMaterial color="#4b3a2d" roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.8, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.32, 3.6, 8]} />
        <meshStandardMaterial color="#594537" roughness={0.94} />
      </mesh>
      <mesh position={[0, 4.35, 0]} castShadow>
        <icosahedronGeometry args={[1.55, 1]} />
        <meshStandardMaterial color={pal[0]} roughness={0.88} />
      </mesh>
      <mesh position={[-0.95, 3.85, 0.45]} castShadow>
        <icosahedronGeometry args={[1.1, 1]} />
        <meshStandardMaterial color={pal[1]} roughness={0.9} />
      </mesh>
      <mesh position={[0.88, 3.95, -0.45]} castShadow>
        <icosahedronGeometry args={[1.15, 1]} />
        <meshStandardMaterial color={pal[2]} roughness={0.86} />
      </mesh>
      <mesh position={[0.2, 5.2, 0.3]} castShadow>
        <icosahedronGeometry args={[0.92, 1]} />
        <meshStandardMaterial color={pal[2]} roughness={0.85} />
      </mesh>
    </group>
  );
});

// Clean detailed Japanese vending machine (cold blue / hot red rows + glass display)
const JapaneseVendingMachine: React.FC = () => (
  <group>
    <mesh position={[0, 1.08, 0]} castShadow>
      <boxGeometry args={[1.12, 2.16, 0.78]} />
      <meshStandardMaterial color="#c82428" roughness={0.32} metalness={0.25} />
    </mesh>
    <mesh position={[0, 2.08, 0.01]}>
      <boxGeometry args={[1.14, 0.16, 0.8]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.32} />
    </mesh>
    <mesh position={[0, 1.38, 0.395]}>
      <planeGeometry args={[0.96, 1.1]} />
      <meshStandardMaterial color="#eaf3f8" roughness={0.22} />
    </mesh>
    {[1.65, 1.35, 1.05].map((ry, ri) => (
      <mesh key={ri} position={[0, ry - 0.1, 0.405]}>
        <boxGeometry args={[0.9, 0.055, 0.02]} />
        <meshStandardMaterial color={ri === 2 ? '#dc2626' : '#0284c7'} />
      </mesh>
    ))}
    <mesh position={[0, 0.44, 0.37]}>
      <boxGeometry args={[0.88, 0.36, 0.1]} />
      <meshStandardMaterial color="#1e293b" roughness={0.6} />
    </mesh>
  </group>
);

const GLBTrain: React.FC<{ track: Array<[number, number]> }> = ({ track }) => {
  const { scene } = useGLTF('/assets/models/prop_jr_yamanote_train.glb');
  const cloned = useMemo(() => prepMesh(scene.clone(true), true, true, 1.35), [scene]);
  const ref = useRef<THREE.Group>(null);
  const prog = useRef(0);

  useFrame((_, rawDelta) => {
    if (!ref.current || track.length < 2) return;
    prog.current = (prog.current + Math.min(rawDelta, 0.05) * 0.055) % 1;
    const p0 = track[0];
    const p1 = track[track.length - 1];
    ref.current.position.set(p0[0] + (p1[0] - p0[0]) * prog.current, 14.5, p0[1] + (p1[1] - p0[1]) * prog.current);
    ref.current.rotation.y = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
  });

  return (
    <group ref={ref} scale={[10.5, 10.5, 10.5]}>
      <primitive object={cloned} />
    </group>
  );
};

const GLBBuoys: React.FC = () => {
  const { scene } = useGLTF('/assets/models/prop_buoy.glb');
  const coords = useMemo(() => [[-30, 556], [30, 558], [-42, 584], [42, 586]], []);
  const copies = useMemo(() => coords.map(() => prepMesh(scene.clone(true))), [scene, coords]);
  const refs = useRef<Array<THREE.Group | null>>([]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    refs.current.forEach((g, idx) => {
      if (!g) return;
      g.position.y = WATER_LEVEL + Math.sin(t * 1.8 + idx * 1.3) * 0.1;
      g.rotation.z = Math.sin(t * 1.2 + idx) * 0.08;
    });
  });

  return (
    <>
      {coords.map(([x, z], idx) => (
        <group
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          position={[x, WATER_LEVEL, z]}
        >
          <primitive object={copies[idx]} />
        </group>
      ))}
    </>
  );
};

export const OsmCityScene: React.FC = () => {
  const buildingStyle = useGameStore((s) => s.settings.buildingStyle ?? 'crisp4k');

  // Building colliders derived from real OSM footprints so player never clips through PLATEAU buildings!
  const { colliders, yamanoteTrack } = useMemo(() => {
    const colList: Array<{ cx: number; cz: number; hw: number; hd: number; hh: number }> = [];
    for (const b of REAL_TOKYO_OSM.buildings) {
      if (Math.abs(b.cx) > 540 || Math.abs(b.cz) > 515) continue;
      if (Math.hypot(b.cx - 2, b.cz - 1) > 16 && b.w >= 3 && b.d >= 3) {
        colList.push({
          cx: b.cx,
          cz: b.cz,
          hw: Math.min(b.w * 0.44, 40),
          hd: Math.min(b.d * 0.44, 40),
          hh: b.h / 2,
        });
      }
    }
    const segs = REAL_TOKYO_OSM.rails.filter((r) => (r.n || '').toLowerCase().includes('yamanote'));
    return {
      colliders: colList,
      yamanoteTrack: segs[0]?.p ?? ([[80, -350], [80, 350]] as Array<[number, number]>),
    };
  }, []);

  const waterMatRef = useRef<THREE.ShaderMaterial>(null);
  const waterUniforms = useMemo(() => ({ uTime: { value: 0 }, uShoreZ: { value: BAY_SHORE_START_Z } }), []);

  useFrame((_, rawDelta) => {
    if (waterMatRef.current) {
      waterMatRef.current.uniforms.uTime.value += Math.min(rawDelta, 0.05);
    }
  });

  const rampDZ = BEACH_RAMP_END_Z - BAY_SHORE_START_Z;
  const rampStartY = 0.14;
  const rampEndY = SEABED_Y * 0.62;
  const rampDY = rampEndY - rampStartY;
  const rampLength = Math.hypot(rampDZ, rampDY);
  const rampAngleX = Math.atan2(-rampDY, rampDZ);

  return (
    <group name="real_plateau_shibuya_world">
      {/* Ground slab + Tokyo Bay ramp/seabed + exact real OSM building colliders */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1200, 1, 1000]} position={[0, -1, 0]} />
        <CuboidCollider args={[580, 0.07, 8]} position={[0, 0.07, 520]} />
        <CuboidCollider args={[266, 3.8, 1]} position={[-314, -3.6, BAY_SHORE_START_Z]} />
        <CuboidCollider args={[266, 3.8, 1]} position={[314, -3.6, BAY_SHORE_START_Z]} />
        <CuboidCollider
          args={[48, 0.3, rampLength / 2]}
          position={[0, (rampStartY + rampEndY) / 2 - 0.3, (BAY_SHORE_START_Z + BEACH_RAMP_END_Z) / 2]}
          rotation={[rampAngleX, 0, 0]}
        />
        <CuboidCollider args={[580, 0.5, 110]} position={[0, SEABED_Y - 0.5, 635]} />
        <CuboidCollider args={[5.2, 0.25, 32]} position={[0, 1.2, BAY_SHORE_START_Z + 32]} />
        {colliders.map((c, idx) => (
          <CuboidCollider key={idx} args={[c.hw, c.hh, c.hd]} position={[c.cx, c.hh, c.cz]} />
        ))}
      </RigidBody>

      {/* Seabed */}
      <mesh position={[0, SEABED_Y, 635]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1160, 220]} />
        <meshStandardMaterial color="#586c6d" roughness={0.96} />
      </mesh>

      {/* #10 Parallax Occlusion Mapping (POM) beveled granite sidewalk relief around Shibuya Scramble
          (sits cleanly at y=0.008 between base sidewalk -0.02 and 4K asphalt roads 0.040..0.068) */}
      <ParallaxOcclusionPlaza position={[2, 0.008, 0.9]} size={[160, 160]} />

      {/* Exact 1:1 4K Roads (5 stacked tiers, raised 3D curbs, junction hub discs, exact-angle Scramble 4K) */}
      <RealRoads4K />
      <GLBStatic url="/assets/models/env_shibuya_expressway.glb" />
      <GLBStatic url="/assets/models/env_shibuya_rails.glb" />
      <GLBStatic url="/assets/models/env_shibuya_parks.glb" castShadow={false} position={[0, 0.036, 0]} />

      {/* 1,407 Razor-Sharp 4K Real OSM Buildings (exact 1:1 match to MiniMap/FullMap/Roads!)
          or optional legacy MLIT PLATEAU photo-textured tiles via Settings toggle */}
      {buildingStyle === 'crisp4k' ? (
        <RealBuildings4K />
      ) : (
        PLATEAU_TILES.map((tile) => (
          <PlateauTileMesh key={tile.id} url={tile.url} position={tile.pos} />
        ))
      )}

      {/* Waterfront, Tokyo Tower & Rainbow Bridge */}
      <GLBStatic url="/assets/models/env_tokyo_bay_waterfront.glb" />
      <GLBStatic url="/assets/models/landmark_tokyo_tower.glb" position={[760, 0, 95]} scale={1.1} />
      <GLBStatic url="/assets/models/landmark_rainbow_bridge.glb" position={[0, 0, 695]} />

      {/* Real ~19k-tri CC0 Commuter Electric Train gliding along real Yamanote Line! */}
      <GLBTrain track={yamanoteTrack} />

      {/* Real-proportion horizontal LED traffic signal gantries around Scramble */}
      <RealTrafficGantry position={[-12, 0, -10]} rotY={0} axis="ns" />
      <RealTrafficGantry position={[15, 0, -10]} rotY={-Math.PI / 2} axis="ew" />
      <RealTrafficGantry position={[15, 0, 14]} rotY={Math.PI} axis="ns" />
      <RealTrafficGantry position={[-12, 0, 14]} rotY={Math.PI / 2} axis="ew" />

      {/* Clean natural green & sakura street trees (zero white pedestal discs!) */}
      {[
        [-18, 19, true], [20, 19, false], [-18, -16, false], [22, -16, true],
        [-40, 514, true], [40, 514, true], [-76, 514, false], [76, 514, false],
        [152, -48, true], [168, -32, false],
      ].map(([tx, tz, sakura], i) => (
        <NaturalStreetTree key={i} x={tx as number} z={tz as number} sakura={sakura as boolean} />
      ))}

      {/* Grounded LED streetlights */}
      {[
        [-17, 12, 0], [18, -12, Math.PI], [-60, -8, 0], [60, 8, Math.PI],
        [-24, 516, -Math.PI / 2], [24, 516, -Math.PI / 2],
      ].map(([lx, lz, lyaw], i) => (
        <GLBStatic key={i} url="/assets/models/prop_streetlight.glb" position={[lx, 3.2, lz]} rotation={[0, lyaw, 0]} scale={3.4} />
      ))}

      {/* Detailed Japanese vending machines & clean shop rings */}
      {SHOPS.map((shop) => (
        <group key={shop.id} position={[shop.x, 0.04, shop.z]}>
          {shop.kind === 'vending' && <JapaneseVendingMachine />}
          <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.35, 1.72, 28]} />
            <meshBasicMaterial
              color={shop.kind === 'garage' ? '#d97706' : shop.kind === 'safehouse' ? '#2563eb' : '#16a34a'}
              transparent
              opacity={0.72}
            />
          </mesh>
        </group>
      ))}

      <GLBBuoys />

      {/* #1 Procedural Instancing (bollards, rooftop HVAC, trees) + #12 Leaf Translucency (SSS) */}
      <ProceduralInstancing />

      {/* #3 Real-Time Planar Reflections (wet Shibuya rain puddles + calm Tokyo Bay harbor skim) */}
      <PlanarReflectionLayer />

      {/* #5 Volumetric Streetlamp Light Shafts + #13 Volumetric Tire Drift Smoke & Steam */}
      <VolumetricEffects />

      {/* Fresnel-Reflective Sunlit Tokyo Bay Water Surface */}
      <mesh position={[0, WATER_LEVEL, 635]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[1160, 214, 80, 44]} />
        <shaderMaterial
          ref={waterMatRef}
          vertexShader={WATER_VERTEX_SHADER}
          fragmentShader={WATER_FRAGMENT_SHADER}
          uniforms={waterUniforms}
          transparent
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};

[
  '/assets/models/env_shibuya_expressway.glb',
  '/assets/models/env_shibuya_rails.glb',
  '/assets/models/env_shibuya_parks.glb',
  '/assets/models/env_tokyo_bay_waterfront.glb',
  '/assets/models/landmark_tokyo_tower.glb',
  '/assets/models/landmark_rainbow_bridge.glb',
  '/assets/models/prop_jr_yamanote_train.glb',
  '/assets/models/prop_streetlight.glb',
  '/assets/models/prop_buoy.glb',
].forEach((u) => useGLTF.preload(u));
