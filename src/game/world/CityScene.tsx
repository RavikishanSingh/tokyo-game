import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import * as THREE from 'three';
import {
  BUILDINGS,
  CITY_BLOCKS,
  INTERSECTIONS,
  ROADS,
  SHOPS,
  STREETLIGHTS,
  TREES,
  type BuildingDef,
} from './WorldData';
import {
  getAsphaltPBR,
  getBuildingFacadeTextures,
  getKonbiniAwningTexture,
  getRealSignTexture,
  getRoadSegmentTexture,
  getSandBoardwalkTexture,
  getScrambleCrossingTexture,
  getSidewalkNormalMap,
  getSidewalkTexture,
} from '../../utils/textures';
import { WATER_LEVEL } from '../core/GameConfig';
import { runtimeState } from '../core/GameEngine';
import { advanceTrafficPhase, getTrafficSignalColor } from './RoadSystem';
import { useGameStore } from '../../store/useGameStore';
import { BAY_SHORE_START_Z, BEACH_RAMP_END_Z, SEABED_Y } from './WaterSystem';

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWave;
  varying vec3 vNormalApprox;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float w1 = sin(wp.x * 0.08 + uTime * 1.45) * 0.08;
    float w2 = cos(wp.z * 0.11 - uTime * 1.1) * 0.06;
    float w3 = sin((wp.x + wp.z) * 0.045 + uTime * 0.9) * 0.04;
    float w = w1 + w2 + w3;
    float dx = cos(wp.x * 0.08 + uTime * 1.45) * 0.08 * 0.08 + cos((wp.x + wp.z) * 0.045 + uTime * 0.9) * 0.04 * 0.045;
    float dz = -sin(wp.z * 0.11 - uTime * 1.1) * 0.06 * 0.11 + cos((wp.x + wp.z) * 0.045 + uTime * 0.9) * 0.04 * 0.045;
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
  varying vec2 vUv;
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

    // Subtle sunlit micro-ripple normal perturbation
    float r1 = sin(vWorldPos.x * 0.95 + uTime * 2.1 + vWorldPos.z * 0.32);
    float r2 = cos(vWorldPos.z * 1.15 - uTime * 1.7 + vWorldPos.x * 0.41);
    vec3 sunDir = normalize(vec3(0.45, 0.65, 0.5));
    vec3 microN = normalize(vNormalApprox + vec3(r1 * 0.08, 0.0, r2 * 0.08));
    vec3 halfVec = normalize(sunDir + viewDir);
    float sunSpec = pow(max(0.0, dot(microN, halfVec)), 85.0);

    // Subtle underwater caustic shimmer along shallow beach
    float caustic = pow(max(0.0, sin(vWorldPos.x * 0.65 + uTime * 1.2) * cos(vWorldPos.z * 0.65 - uTime)), 4.0) * (1.0 - distShore);

    // Realistic gentle white shore surf foam
    float foamBand = 1.0 - smoothstep(0.0, 3.6, abs(vWorldPos.z - (uShoreZ + 3.0)) + vWave * 3.0);
    float foamBreak = smoothstep(0.2, 0.8, sin(vWorldPos.x * 0.5 + uTime * 1.1) * 0.5 + 0.5);

    vec3 col = mix(waterBody, skyReflect, clamp(fresnel * 0.65, 0.08, 0.68));
    col += vec3(0.55, 0.85, 0.92) * caustic * 0.14;
    col += vec3(1.0, 0.98, 0.93) * sunSpec * 1.35;
    col += vec3(0.95, 0.98, 1.0) * foamBand * (0.25 + 0.25 * foamBreak);

    gl_FragColor = vec4(col, mix(0.62, 0.92, clamp(distShore + fresnel * 0.35, 0.0, 1.0)));
  }
`;

const BuildingItem: React.FC<{ b: BuildingDef }> = React.memo(({ b }) => {
  const { map, roughnessMap, emissiveMap } = useMemo(
    () =>
      getBuildingFacadeTextures({
        variant: b.variant,
        baseColor: b.baseColor,
        accentColor: b.accentColor,
        isGlassTower: b.isGlassTower,
      }),
    [b.variant, b.baseColor, b.accentColor, b.isGlassTower],
  );

  const billboardTex = useMemo(() => {
    if (!b.hasBillboard || !b.billboardText) return null;
    return getRealSignTexture(
      b.billboardText,
      b.billboardSub ?? '',
      b.billboardBg ?? '#f8fafc',
      b.billboardFg ?? '#1e293b',
      false,
    );
  }, [b.hasBillboard, b.billboardText, b.billboardSub, b.billboardBg, b.billboardFg]);

  const verticalTex = useMemo(() => {
    if (!b.verticalSign) return null;
    return getRealSignTexture(
      b.verticalSign,
      '',
      b.verticalBg ?? '#f8fafc',
      b.verticalFg ?? '#1f2937',
      true,
    );
  }, [b.verticalSign, b.verticalBg, b.verticalFg]);

  const konbiniAwningTex = useMemo(() => (b.isKonbini ? getKonbiniAwningTexture() : null), [b.isKonbini]);

  const hour = runtimeState.timeMinutes / 60;
  const isNight = hour < 6 || hour > 18.5;
  const is109 = b.id === 'hero_shibuya_nw';

  const facingRot =
    b.facing === 's' ? 0 : b.facing === 'n' ? Math.PI : b.facing === 'e' ? Math.PI / 2 : -Math.PI / 2;
  const facingDist = b.facing === 's' || b.facing === 'n' ? b.d / 2 : b.w / 2;

  return (
    <group position={[b.x, 0, b.z]}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[b.w / 2, b.h / 2, b.d / 2]} position={[0, b.h / 2, 0]} />
      </RigidBody>

      {/* Main building body with PBR roughnessMap (glossy sky-reflecting glass vs matte concrete!) */}
      <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, b.h, b.d]} />
        <meshStandardMaterial
          map={map}
          roughnessMap={roughnessMap}
          emissiveMap={emissiveMap}
          emissive="#fff2d6"
          emissiveIntensity={isNight ? 0.85 : 0.03}
          roughness={1.0}
          metalness={b.isGlassTower ? 0.58 : 0.16}
          envMapIntensity={b.isGlassTower ? 1.45 : 0.9}
        />
      </mesh>

      {/* Architectural corner structural fins on high-rises */}
      {b.h > 26 && (
        <>
          {[
            [-b.w / 2, -b.d / 2],
            [b.w / 2, -b.d / 2],
            [-b.w / 2, b.d / 2],
            [b.w / 2, b.d / 2],
          ].map(([fx, fz], idx) => (
            <mesh key={idx} position={[fx, b.h / 2, fz]}>
              <boxGeometry args={[0.75, b.h, 0.75]} />
              <meshStandardMaterial color="#8f959c" roughness={0.62} metalness={0.3} />
            </mesh>
          ))}
        </>
      )}

      {/* Iconic curved cylindrical Shibuya 109 tower drum! */}
      {is109 && (
        <mesh position={[b.w * 0.42, b.h * 0.5, b.d * 0.42]} castShadow>
          <cylinderGeometry args={[5.2, 5.2, b.h * 1.02, 24]} />
          <meshStandardMaterial color="#e6e7e8" roughness={0.32} metalness={0.42} envMapIntensity={1.2} />
        </mesh>
      )}

      {/* Roof parapet cap */}
      <mesh position={[0, b.h + 0.35, 0]} receiveShadow>
        <boxGeometry args={[b.w + 0.55, 0.72, b.d + 0.55]} />
        <meshStandardMaterial color="#8a8e92" roughness={0.86} metalness={0.08} />
      </mesh>

      {/* Rooftop mechanical penthouse + realistic HVAC chiller boxes */}
      {b.hasSetback && (
        <group position={[0, b.h + 0.7, 0]}>
          <mesh position={[0, 2.5, 0]} castShadow>
            <boxGeometry args={[b.w * 0.58, 5.0, b.d * 0.58]} />
            <meshStandardMaterial color="#a4a8ac" roughness={0.8} metalness={0.12} />
          </mesh>
          <mesh position={[-b.w * 0.32, 0.85, b.d * 0.28]}>
            <boxGeometry args={[2.6, 1.7, 2.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.65} metalness={0.35} />
          </mesh>
        </group>
      )}

      {/* Aviation antenna */}
      {b.hasRoofBeacon && (
        <group position={[0, b.h + (b.hasSetback ? 6.8 : 2.2), 0]}>
          <mesh position={[0, -0.8, 0]}>
            <cylinderGeometry args={[0.08, 0.16, 3.2, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.9, 0]}>
            <sphereGeometry args={[0.26, 8, 8]} />
            <meshBasicMaterial color="#dc2626" />
          </mesh>
        </group>
      )}

      {/* Konbini authentic daylight fascia */}
      {b.isKonbini && konbiniAwningTex && (
        <mesh position={[b.w / 2 + 0.85, 4.1, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <boxGeometry args={[b.d * 0.9, 1.5, 1.6]} />
          <meshStandardMaterial map={konbiniAwningTex} roughness={0.42} />
        </mesh>
      )}

      {/* Automotive garage shutter bay */}
      {b.isGarage && (
        <group position={[-b.w / 2 - 0.12, 2.8, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh>
            <planeGeometry args={[10, 5.2]} />
            <meshStandardMaterial color="#333840" roughness={0.6} metalness={0.4} />
          </mesh>
          <mesh position={[0, 2.75, 0.05]}>
            <boxGeometry args={[11, 0.35, 0.3]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
          </mesh>
        </group>
      )}

      {/* Printed facade signage */}
      {billboardTex && (
        <group rotation={[0, facingRot, 0]}>
          <mesh position={[0, Math.min(b.h * 0.56, 15.5), facingDist + 0.22]}>
            <boxGeometry args={[Math.min(b.w * 0.86, 14), 3.8, 0.28]} />
            <meshStandardMaterial map={billboardTex} roughness={0.48} metalness={0.05} />
          </mesh>
        </group>
      )}

      {/* Vertical Japanese blade sign */}
      {verticalTex && (
        <group rotation={[0, facingRot, 0]}>
          <mesh position={[b.w * 0.48, Math.min(b.h * 0.45, 12.2), facingDist + 1.0]}>
            <boxGeometry args={[0.32, 7.2, 1.8]} />
            <meshStandardMaterial map={verticalTex} roughness={0.45} />
          </mesh>
        </group>
      )}
    </group>
  );
});

const OrganicTree: React.FC<{ x: number; z: number; kind: 'sakura' | 'green' | 'ginkgo' }> = React.memo(
  ({ x, z, kind }) => {
    const palette =
      kind === 'sakura'
        ? ['#f2b8c9', '#e8a2b7', '#f7ceda']
        : kind === 'ginkgo'
          ? ['#8ca63c', '#748d2d', '#a4be4f']
          : ['#3e6e38', '#4f8245', '#2f572b'];

    return (
      <group position={[x, 0.14, z]}>
        {/* Recessed stone soil pit with dark mulch */}
        <mesh position={[0, 0.14, 0]} receiveShadow>
          <boxGeometry args={[2.1, 0.28, 2.1]} />
          <meshStandardMaterial color="#878884" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.29, 0]}>
          <boxGeometry args={[1.65, 0.04, 1.65]} />
          <meshStandardMaterial color="#4e3d2f" roughness={0.96} />
        </mesh>
        {/* Tapered bark trunk + secondary fork */}
        <mesh position={[0, 1.85, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.34, 3.4, 8]} />
          <meshStandardMaterial color="#594537" roughness={0.94} />
        </mesh>
        <mesh position={[0.32, 3.0, 0.1]} rotation={[0, 0, -0.45]} castShadow>
          <cylinderGeometry args={[0.08, 0.14, 1.5, 6]} />
          <meshStandardMaterial color="#594537" roughness={0.94} />
        </mesh>
        {/* Multi-layered natural foliage crown clusters */}
        <mesh position={[0, 4.35, 0]} castShadow>
          <dodecahedronGeometry args={[1.55, 1]} />
          <meshStandardMaterial color={palette[0]} roughness={0.86} />
        </mesh>
        <mesh position={[-0.95, 3.9, 0.45]} castShadow>
          <dodecahedronGeometry args={[1.1, 1]} />
          <meshStandardMaterial color={palette[1]} roughness={0.88} />
        </mesh>
        <mesh position={[0.85, 4.0, -0.4]} castShadow>
          <dodecahedronGeometry args={[1.18, 1]} />
          <meshStandardMaterial color={palette[2]} roughness={0.85} />
        </mesh>
        <mesh position={[0.2, 5.15, 0.35]} castShadow>
          <dodecahedronGeometry args={[0.98, 1]} />
          <meshStandardMaterial color={palette[2]} roughness={0.84} />
        </mesh>
      </group>
    );
  },
);

const TrafficSignals: React.FC = () => {
  const nsLightRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const ewLightRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const pedLightRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const next = advanceTrafficPhase(runtimeState.trafficPhase, runtimeState.trafficPhaseTimer, dt);
    runtimeState.trafficPhase = next.phase;
    runtimeState.trafficPhaseTimer = next.timer;

    const nsColor = getTrafficSignalColor(next.phase, 'ns');
    const ewColor = getTrafficSignalColor(next.phase, 'ew');
    const nsHex = nsColor === 'green' ? '#16a34a' : nsColor === 'yellow' ? '#eab308' : '#dc2626';
    const ewHex = ewColor === 'green' ? '#16a34a' : ewColor === 'yellow' ? '#eab308' : '#dc2626';
    const pedHex = next.phase === 4 ? '#16a34a' : '#dc2626';

    nsLightRefs.current.forEach((m) => m && m.color.set(nsHex));
    ewLightRefs.current.forEach((m) => m && m.color.set(ewHex));
    pedLightRefs.current.forEach((m) => m && m.color.set(pedHex));
  });

  const corners = [
    { x: -9.2, z: -9.2, rot: 0 },
    { x: 9.2, z: -9.2, rot: -Math.PI / 2 },
    { x: 9.2, z: 9.2, rot: Math.PI },
    { x: -9.2, z: 9.2, rot: Math.PI / 2 },
  ];

  return (
    <group>
      {corners.map((c, idx) => (
        <group key={idx} position={[c.x, 0.14, c.z]} rotation={[0, c.rot, 0]}>
          <mesh position={[0, 3.6, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.18, 7.2, 10]} />
            <meshStandardMaterial color="#6d7278" metalness={0.58} roughness={0.42} />
          </mesh>
          <mesh position={[3.2, 6.4, 0]}>
            <boxGeometry args={[6.4, 0.2, 0.2]} />
            <meshStandardMaterial color="#6d7278" metalness={0.58} roughness={0.42} />
          </mesh>
          <mesh position={[4.5, 6.4, 0.15]}>
            <boxGeometry args={[2.0, 0.68, 0.42]} />
            <meshStandardMaterial color="#272a2f" roughness={0.6} />
          </mesh>
          <mesh position={[4.5, 6.4, 0.4]}>
            <sphereGeometry args={[0.24, 10, 10]} />
            <meshBasicMaterial
              ref={(el) => {
                if (idx % 2 === 0) nsLightRefs.current[idx] = el;
                else ewLightRefs.current[idx] = el;
              }}
              color="#16a34a"
            />
          </mesh>
          <mesh position={[0.4, 2.9, 0.25]}>
            <boxGeometry args={[0.5, 0.5, 0.2]} />
            <meshBasicMaterial
              ref={(el) => {
                pedLightRefs.current[idx] = el;
              }}
              color="#dc2626"
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

export const CityScene: React.FC = () => {
  const weather = useGameStore((s) => s.weather);
  const isWet = weather === 'rain' || weather === 'heavy_rain';

  const roadHTex = useMemo(() => getRoadSegmentTexture(true), []);
  const roadVTex = useMemo(() => getRoadSegmentTexture(false), []);
  const asphaltPBR = useMemo(() => getAsphaltPBR(), []);
  const scrambleTex = useMemo(() => getScrambleCrossingTexture(), []);
  const sidewalkTex = useMemo(() => getSidewalkTexture(), []);
  const sidewalkNormal = useMemo(() => getSidewalkNormalMap(), []);
  const boardwalkTex = useMemo(() => getSandBoardwalkTexture(), []);
  const expresswaySignTex = useMemo(
    () => getRealSignTexture('首都高速 C1 環状線', 'SHINJUKU ◀  ▶ ODAIBA BAY', '#006837', '#ffffff', false),
    [],
  );

  const waterMatRef = useRef<THREE.ShaderMaterial>(null);
  const waterUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uShoreZ: { value: BAY_SHORE_START_Z },
    }),
    [],
  );

  const highwayCarRefs = useRef<Array<THREE.Mesh | null>>([]);
  const jrTrainRef = useRef<THREE.Group>(null);
  const buoyRefs = useRef<Array<THREE.Group | null>>([]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    if (waterMatRef.current) {
      waterMatRef.current.uniforms.uTime.value += dt;
    }
    highwayCarRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const dir = idx % 2 === 0 ? 1 : -1;
      mesh.position.x += dir * (22 + (idx % 3) * 5) * dt;
      if (mesh.position.x > 210) mesh.position.x = -210;
      if (mesh.position.x < -210) mesh.position.x = 210;
    });
    if (jrTrainRef.current) {
      jrTrainRef.current.position.z += 16 * dt;
      if (jrTrainRef.current.position.z > 215) jrTrainRef.current.position.z = -225;
    }
    buoyRefs.current.forEach((b, idx) => {
      if (!b) return;
      b.position.y = WATER_LEVEL + Math.sin(t * 1.8 + idx * 1.4) * 0.1;
      b.rotation.z = Math.sin(t * 1.2 + idx) * 0.09;
    });
  });

  const rampDZ = BEACH_RAMP_END_Z - BAY_SHORE_START_Z;
  const rampStartY = 0.14;
  const rampEndY = SEABED_Y * 0.62;
  const rampDY = rampEndY - rampStartY;
  const rampLength = Math.hypot(rampDZ, rampDY);
  const rampAngleX = Math.atan2(-rampDY, rampDZ);

  return (
    <group name="tokyo_city_photoreal">
      {/* Main solid ground slab */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[250, 1, 167]} position={[0, -1, -63]} />
      </RigidBody>
      <mesh position={[0, -0.02, -63]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[500, 334]} />
        <meshStandardMaterial color="#8d9094" roughness={isWet ? 0.3 : 0.9} metalness={0.04} />
      </mesh>

      {/* PBR Asphalt Roads with normalMap + roughnessMap! */}
      {ROADS.map((r) => (
        <mesh key={r.id} position={[r.x, 0.02, r.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[r.width, r.length]} />
          <meshStandardMaterial
            map={r.orientation === 'ew' ? roadHTex : roadVTex}
            normalMap={asphaltPBR.normalMap}
            normalScale={new THREE.Vector2(0.45, 0.45)}
            roughnessMap={asphaltPBR.roughnessMap}
            roughness={isWet ? 0.25 : 0.95}
            metalness={isWet ? 0.35 : 0.06}
            envMapIntensity={isWet ? 1.4 : 0.65}
          />
        </mesh>
      ))}

      {/* Intersections & High-Res Shibuya Scramble Crossing */}
      {INTERSECTIONS.map((inter) => (
        <mesh key={inter.id} position={[inter.x, 0.03, inter.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[inter.size + 0.5, inter.size + 0.5]} />
          <meshStandardMaterial
            map={inter.isScramble ? scrambleTex : undefined}
            normalMap={asphaltPBR.normalMap}
            normalScale={new THREE.Vector2(0.4, 0.4)}
            color={inter.isScramble ? '#ffffff' : '#383b40'}
            roughness={isWet ? 0.22 : 0.85}
            metalness={isWet ? 0.32 : 0.05}
          />
        </mesh>
      ))}

      {/* Pale Tokyo concrete sidewalks with tile grout normalMap */}
      {CITY_BLOCKS.map((blk, i) => {
        const bw = blk.maxX - blk.minX + 8;
        const bd = blk.maxZ - blk.minZ + 8;
        const bx = (blk.minX + blk.maxX) / 2;
        const bz = (blk.minZ + blk.maxZ) / 2;
        return (
          <group key={i}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[bw / 2, 0.07, bd / 2]} position={[bx, 0.07, bz]} />
            </RigidBody>
            <mesh position={[bx, 0.07, bz]} receiveShadow>
              <boxGeometry args={[bw, 0.14, bd]} />
              <meshStandardMaterial
                map={sidewalkTex}
                normalMap={sidewalkNormal}
                normalScale={new THREE.Vector2(0.55, 0.55)}
                roughness={isWet ? 0.42 : 0.9}
                metalness={0.02}
              />
            </mesh>
          </group>
        );
      })}

      {/* Authentic white Japanese street guardrails near Shibuya Scramble sidewalks */}
      {[
        [-10, 26, 0, 14],
        [10, 26, 0, 14],
        [-10, -26, 0, 14],
        [10, -26, 0, 14],
      ].map(([gx, gz, rot, len], idx) => (
        <group key={idx} position={[gx, 0.14, gz]} rotation={[0, rot, 0]}>
          <mesh position={[0, 0.72, 0]}>
            <boxGeometry args={[0.08, 0.1, len]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.4} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <boxGeometry args={[0.08, 0.08, len]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.4} metalness={0.3} />
          </mesh>
          {[-len / 2 + 1, 0, len / 2 - 1].map((pz) => (
            <mesh key={pz} position={[0, 0.4, pz]}>
              <cylinderGeometry args={[0.05, 0.05, 0.8, 6]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.45} metalness={0.3} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Yellow Japanese tactile Braille paving strips */}
      {[
        [-12, 12, 10, 0.55],
        [12, 12, 10, 0.55],
        [-12, -12, 10, 0.55],
        [12, -12, 10, 0.55],
      ].map(([tx, tz, tw, td], idx) => (
        <mesh key={idx} position={[tx, 0.15, tz]}>
          <boxGeometry args={[tw, 0.02, td]} />
          <meshStandardMaterial color="#e0b824" roughness={0.85} />
        </mesh>
      ))}

      {/* Yanaka Sakura Park lush grass & benches */}
      <mesh position={[152, 0.15, -130]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[48, 34]} />
        <meshStandardMaterial color="#588449" roughness={0.96} />
      </mesh>
      {[
        [144, -128, 0],
        [160, -128, Math.PI],
        [-22, 92, 0],
        [22, 92, 0],
      ].map(([bx, bz, byaw], idx) => (
        <group key={idx} position={[bx, 0.14, bz]} rotation={[0, byaw, 0]}>
          <mesh position={[0, 0.44, 0]} castShadow>
            <boxGeometry args={[2.1, 0.1, 0.55]} />
            <meshStandardMaterial color="#7c5e42" roughness={0.88} />
          </mesh>
          <mesh position={[-0.85, 0.22, 0]}>
            <boxGeometry args={[0.1, 0.44, 0.46]} />
            <meshStandardMaterial color="#334155" metalness={0.5} />
          </mesh>
          <mesh position={[0.85, 0.22, 0]}>
            <boxGeometry args={[0.1, 0.44, 0.46]} />
            <meshStandardMaterial color="#334155" metalness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Buildings */}
      {BUILDINGS.map((b) => (
        <BuildingItem key={b.id} b={b} />
      ))}

      {/* Live traffic signals */}
      <TrafficSignals />

      {/* Elevated Shuto Expressway C1 Overpass */}
      <group position={[0, 11.5, -148]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[440, 1.4, 15]} />
          <meshStandardMaterial color="#8d9196" roughness={0.88} />
        </mesh>
        <mesh position={[0, 1.5, 7.2]}>
          <boxGeometry args={[440, 1.8, 0.45]} />
          <meshStandardMaterial color="#a6aaae" roughness={0.82} />
        </mesh>
        <mesh position={[0, 1.5, -7.2]}>
          <boxGeometry args={[440, 1.8, 0.45]} />
          <meshStandardMaterial color="#a6aaae" roughness={0.82} />
        </mesh>
        <mesh position={[0, 5.2, 7.5]}>
          <boxGeometry args={[18, 4.2, 0.4]} />
          <meshStandardMaterial map={expresswaySignTex} roughness={0.45} />
        </mesh>
        {[-150, -55, 55, 150].map((px) => (
          <mesh key={px} position={[px, -6.2, 0]} castShadow>
            <boxGeometry args={[3.4, 12.2, 5.2]} />
            <meshStandardMaterial color="#919498" roughness={0.9} />
          </mesh>
        ))}
        {[-180, -95, -20, 60, 130, 185].map((lx, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              highwayCarRefs.current[idx] = el;
            }}
            position={[lx, 1.35, idx % 2 === 0 ? 3.2 : -3.2]}
          >
            <boxGeometry args={[4.4, 1.25, 1.85]} />
            <meshPhysicalMaterial
              color={['#f1f5f9', '#334155', '#b91c1c', '#1e40af', '#cbd5e1', '#d97706'][idx % 6]}
              roughness={0.22}
              metalness={0.55}
              clearcoat={0.9}
            />
          </mesh>
        ))}
      </group>

      {/* Iconic JR Yamanote Line elevated viaduct & silver/lime-green train */}
      <group position={[50, 8.8, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[6.2, 0.9, 320]} />
          <meshStandardMaterial color="#9c9e9e" roughness={0.9} />
        </mesh>
        <group ref={jrTrainRef} position={[0, 2.0, -40]}>
          {[-20, 0, 20].map((cz) => (
            <group key={cz} position={[0, 0, cz]}>
              <mesh castShadow>
                <boxGeometry args={[3.0, 3.2, 18.2]} />
                <meshStandardMaterial color="#dce1e6" metalness={0.72} roughness={0.22} envMapIntensity={1.3} />
              </mesh>
              <mesh position={[0, -0.35, 0]}>
                <boxGeometry args={[3.06, 0.55, 18.24]} />
                <meshStandardMaterial color="#80c342" roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.45, 0]}>
                <boxGeometry args={[3.04, 0.95, 16.5]} />
                <meshStandardMaterial color="#2c3e50" roughness={0.12} metalness={0.85} envMapIntensity={1.5} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* Iconic Tokyo Tower red-and-white landmark */}
      <group position={[185, 0, 35]}>
        <mesh position={[0, 22, 0]}>
          <coneGeometry args={[18, 44, 4]} />
          <meshStandardMaterial color="#d9381e" wireframe />
        </mesh>
        <mesh position={[0, 26, 0]}>
          <boxGeometry args={[14, 5, 14]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.55} />
        </mesh>
        <mesh position={[0, 56, 0]}>
          <coneGeometry args={[9, 58, 4]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.45} />
        </mesh>
        <mesh position={[0, 92, 0]}>
          <cylinderGeometry args={[0.6, 2.2, 26, 8]} />
          <meshStandardMaterial color="#d9381e" roughness={0.4} />
        </mesh>
      </group>

      {/* Galvanized streetlights */}
      {STREETLIGHTS.map((sl, i) => (
        <group key={i} position={[sl.x, 0.14, sl.z]} rotation={[0, sl.yaw ?? 0, 0]}>
          <mesh position={[0, 3.1, 0]}>
            <cylinderGeometry args={[0.09, 0.13, 6.2, 8]} />
            <meshStandardMaterial color="#6e7378" metalness={0.62} roughness={0.38} />
          </mesh>
          <mesh position={[1.1, 6.1, 0]}>
            <boxGeometry args={[2.2, 0.14, 0.16]} />
            <meshStandardMaterial color="#6e7378" metalness={0.5} />
          </mesh>
          <mesh position={[2.0, 5.98, 0]}>
            <boxGeometry args={[0.65, 0.1, 0.32]} />
            <meshStandardMaterial color="#eef2f6" roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Multi-layered botanical street trees */}
      {TREES.map((t, i) => (
        <OrganicTree key={i} x={t.x} z={t.z} kind={t.kind} />
      ))}

      {/* Realistic vending machines & minimal ground interaction pads */}
      {SHOPS.map((shop) => (
        <group key={shop.id} position={[shop.x, shop.y, shop.z]}>
          {shop.kind === 'vending' && (
            <>
              <mesh position={[0, 1.1, 0]} castShadow>
                <boxGeometry args={[1.15, 2.2, 0.85]} />
                <meshStandardMaterial color="#d42b2b" roughness={0.35} metalness={0.28} />
              </mesh>
              <mesh position={[0, 1.35, 0.44]}>
                <planeGeometry args={[0.9, 1.3]} />
                <meshStandardMaterial color="#eef2f6" roughness={0.28} />
              </mesh>
            </>
          )}
          {shop.kind === 'garage' && (
            <mesh position={[2.2, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.1, 2.4, 32]} />
              <meshBasicMaterial color="#d97706" transparent opacity={0.75} />
            </mesh>
          )}
          {shop.kind === 'shop' && (
            <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.2, 1.48, 28]} />
              <meshBasicMaterial color="#16a34a" transparent opacity={0.75} />
            </mesh>
          )}
          {shop.kind === 'safehouse' && (
            <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.5, 1.85, 28]} />
              <meshBasicMaterial color="#0284c7" transparent opacity={0.75} />
            </mesh>
          )}
        </group>
      ))}

      {/* ================= ODAIBA / TOKYO BAY WATERFRONT ================= */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[250, 0.07, 8]} position={[0, 0.07, 96]} />
      </RigidBody>
      <mesh position={[0, 0.14, 96]} receiveShadow>
        <boxGeometry args={[500, 0.02, 16]} />
        <meshStandardMaterial map={boardwalkTex} roughness={isWet ? 0.42 : 0.88} />
      </mesh>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[108, 3.8, 1]} position={[-142, -3.6, 104]} />
        <CuboidCollider args={[108, 3.8, 1]} position={[142, -3.6, 104]} />
      </RigidBody>
      <mesh position={[-142, -3.5, 104]}>
        <boxGeometry args={[216, 7.2, 1.6]} />
        <meshStandardMaterial color="#8f9396" roughness={0.92} />
      </mesh>
      <mesh position={[142, -3.5, 104]}>
        <boxGeometry args={[216, 7.2, 1.6]} />
        <meshStandardMaterial color="#8f9396" roughness={0.92} />
      </mesh>

      {[-142, 142].map((rx) => (
        <mesh key={rx} position={[rx, 1.15, 103.5]}>
          <boxGeometry args={[214, 0.1, 0.12]} />
          <meshStandardMaterial color="#d2d7dc" metalness={0.75} roughness={0.28} envMapIntensity={1.2} />
        </mesh>
      ))}
      {[-118, -82, -48, 48, 82, 118].map((lx) => (
        <mesh key={lx} position={[lx, -0.1, 104.9]}>
          <boxGeometry args={[1.3, 3.2, 0.25]} />
          <meshStandardMaterial color="#eab308" roughness={0.6} />
        </mesh>
      ))}

      {/* Sunlit sandy beach ramp */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[34, 0.3, rampLength / 2]}
          position={[0, (rampStartY + rampEndY) / 2 - 0.3, (BAY_SHORE_START_Z + BEACH_RAMP_END_Z) / 2]}
          rotation={[rampAngleX, 0, 0]}
        />
      </RigidBody>
      <mesh
        position={[0, (rampStartY + rampEndY) / 2 - 0.05, (BAY_SHORE_START_Z + BEACH_RAMP_END_Z) / 2]}
        rotation={[rampAngleX, 0, 0]}
        receiveShadow
      >
        <boxGeometry args={[68, 0.14, rampLength]} />
        <meshStandardMaterial color="#d8c8a7" roughness={0.95} />
      </mesh>

      {/* Sandy seabed & boulders */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[250, 0.5, 90]} position={[0, SEABED_Y - 0.5, 190]} />
      </RigidBody>
      <mesh position={[0, SEABED_Y, 190]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[500, 180]} />
        <meshStandardMaterial color="#586c6d" roughness={0.96} />
      </mesh>
      {[
        [-12, -5.2, 134, 2.2],
        [15, -5.6, 148, 2.8],
        [-22, -6.0, 158, 3.1],
        [8, -5.8, 165, 2.0],
        [28, -5.4, 142, 2.5],
      ].map(([rx, ry, rz, s], idx) => (
        <mesh key={idx} position={[rx, ry, rz]}>
          <dodecahedronGeometry args={[s, 1]} />
          <meshStandardMaterial color="#4b5a5c" roughness={0.96} />
        </mesh>
      ))}

      {/* Bobbing red/white harbor safety buoys */}
      {[
        [-24, 128],
        [24, 130],
        [-32, 152],
        [32, 154],
      ].map(([bx, bz], idx) => (
        <group
          key={idx}
          ref={(el) => {
            buoyRefs.current[idx] = el;
          }}
          position={[bx, WATER_LEVEL, bz]}
        >
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.38, 0.42, 0.9, 10]} />
            <meshStandardMaterial color={idx % 2 === 0 ? '#dc2626' : '#f8fafc'} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.68, 0]}>
            <cylinderGeometry args={[0.16, 0.34, 0.3, 10]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Odaiba Lookout Timber Pier */}
      <group>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[4.2, 0.15, 4.2]} position={[0, 0.72, 100]} rotation={[-0.16, 0, 0]} />
          <CuboidCollider args={[5.2, 0.25, 31]} position={[0, 1.2, 135]} />
        </RigidBody>
        <mesh position={[0, 0.78, 100]} rotation={[-0.16, 0, 0]} receiveShadow>
          <boxGeometry args={[8.4, 0.22, 8.3]} />
          <meshStandardMaterial color="#968166" roughness={0.86} />
        </mesh>
        <mesh position={[0, 1.25, 135]} receiveShadow castShadow>
          <boxGeometry args={[10.4, 0.42, 62]} />
          <meshStandardMaterial color="#8c785f" roughness={0.85} />
        </mesh>
        {[114, 128, 142, 156, 164].map((pz) => (
          <React.Fragment key={pz}>
            <mesh position={[-4.2, -3.2, pz]}>
              <cylinderGeometry args={[0.45, 0.52, 8.8, 10]} />
              <meshStandardMaterial color="#686d70" roughness={0.92} />
            </mesh>
            <mesh position={[4.2, -3.2, pz]}>
              <cylinderGeometry args={[0.45, 0.52, 8.8, 10]} />
              <meshStandardMaterial color="#686d70" roughness={0.92} />
            </mesh>
            <mesh position={[-4.85, 2.0, pz]}>
              <cylinderGeometry args={[0.12, 0.14, 1.2, 10]} />
              <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.35} />
            </mesh>
            <mesh position={[4.85, 2.0, pz]}>
              <cylinderGeometry args={[0.12, 0.14, 1.2, 10]} />
              <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.35} />
            </mesh>
          </React.Fragment>
        ))}
        <mesh position={[-4.85, 2.55, 135]}>
          <boxGeometry args={[0.1, 0.1, 60]} />
          <meshStandardMaterial color="#d2d7dc" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[4.85, 2.55, 135]}>
          <boxGeometry args={[0.1, 0.1, 60]} />
          <meshStandardMaterial color="#d2d7dc" metalness={0.75} roughness={0.28} />
        </mesh>
      </group>

      {/* White Rainbow Bridge */}
      <group position={[0, 0, 232]}>
        {[-72, 72].map((tx) => (
          <group key={tx} position={[tx, 0, 0]}>
            <mesh position={[0, 28, 0]}>
              <boxGeometry args={[3.8, 58, 3.8]} />
              <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
            </mesh>
            <mesh position={[0, 44, 0]}>
              <boxGeometry args={[18, 2.2, 3.2]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 18, 0]}>
          <boxGeometry args={[340, 2.4, 10]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
        </mesh>
      </group>

      {/* Fresnel-Reflective Sunlit Tokyo Bay Water Surface */}
      <mesh position={[0, WATER_LEVEL, 190]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[500, 176, 80, 44]} />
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
