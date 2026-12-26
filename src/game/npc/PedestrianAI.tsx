import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MISSION_NPCS } from '../world/WorldData';
import { runtimeState } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';
import { GRAPHICS_PRESETS } from '../core/GameConfig';
import { isPedestrianScrambleGreen } from '../world/RoadSystem';
import { MISSIONS } from '../missions/MissionDefinitions';
import { CharacterMesh } from '../player/CharacterMesh';
import { RealHumanMesh } from '../player/RealHumanMesh';
import type { MovementState } from '../../types/game';
import { getSoftShadowTexture } from '../../utils/textures';

interface PedState {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  route: Array<{ x: number; z: number }>;
  wpIdx: number;
  isScrambleWalker: boolean;
  tint: string;
}

const RealPedAvatar: React.FC<{
  ped: PedState;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  registerRef: (g: THREE.Group | null) => void;
}> = ({ ped, scene, animations, registerRef }) => {
  const gRef = useRef<THREE.Group | null>(null);
  const animRef = useRef<THREE.Group>(null);
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);

  const cloned = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    c.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (!Array.isArray(obj.material) && obj.material) {
          const mat = (obj.material as THREE.MeshStandardMaterial).clone();
          mat.color.lerp(new THREE.Color(ped.tint), 0.35);
          obj.material = mat;
        }
      }
    });
    return c;
  }, [scene, ped.tint]);

  const { actions } = useAnimations(animations, animRef);

  useEffect(() => {
    const first = Object.values(actions)[0];
    first?.reset().play();
    return () => {
      Object.values(actions).forEach((a) => a?.stop());
    };
  }, [actions]);

  return (
    <group
      ref={(el) => {
        gRef.current = el;
        registerRef(el);
      }}
      position={[ped.x, 0.04, ped.z]}
    >
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.0, 1.0]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.72} />
      </mesh>
      <group ref={animRef} position={[0, 0.05, 0]} rotation={[0, 0, 0]} scale={[1.05, 1.05, 1.05]}>
        <primitive object={cloned} />
      </group>
    </group>
  );
};

const MissionNpcAvatar: React.FC<{ npc: (typeof MISSION_NPCS)[number] }> = ({ npc }) => {
  const stateRef = useRef<MovementState>('idle');
  const speedRef = useRef(0);
  const completedIds = useGameStore((s) => s.completedMissionIds);
  const activeMission = useGameStore((s) => s.activeMission);
  const markerRef = useRef<THREE.Mesh>(null);

  const hasAvailable = MISSIONS.some(
    (m) => npc.missionIds.includes(m.id) && !completedIds.includes(m.id) && activeMission?.id !== m.id,
  );

  useFrame((state) => {
    if (markerRef.current) {
      markerRef.current.rotation.y = state.clock.elapsedTime * 2.1;
      markerRef.current.position.y = 2.45 + Math.sin(state.clock.elapsedTime * 3.5) * 0.14;
    }
  });

  return (
    <group position={[npc.x, npc.y, npc.z]} rotation={[0, npc.yaw, 0]}>
      <CharacterMesh
        movementStateRef={stateRef}
        speedRef={speedRef}
        jacketColor={npc.jacketColor}
        accentColor={npc.accentColor}
        hairColor="#1c1917"
        pantsColor="#1e293b"
        staticMode
      />
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.75, 0.92, 24]} />
        <meshBasicMaterial color={hasAvailable ? '#eab308' : npc.accentColor} transparent opacity={0.85} />
      </mesh>
      {hasAvailable && (
        <mesh ref={markerRef} position={[0, 2.45, 0]}>
          <octahedronGeometry args={[0.3, 0]} />
          <meshBasicMaterial color="#eab308" />
        </mesh>
      )}
    </group>
  );
};

const PED_TINTS = ['#334155', '#475569', '#1e3a5f', '#7c2d12', '#14532d', '#4c1d95', '#e2e8f0', '#64748b'];

const RealPedCrowd: React.FC<{ count: number }> = ({ count }) => {
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const limbLRefs = useRef<Array<THREE.Mesh | null>>([]);
  const limbRRefs = useRef<Array<THREE.Mesh | null>>([]);
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);

  // Natural everyday Tokyo commuter crowd around Shibuya Scramble Crossing & nearby streets
  const peds = useMemo<Array<PedState & { pants: string; phase: number; skin: string }>>(() => {
    const routes: Array<Array<{ x: number; z: number }>> = [
      [{ x: -9, z: -7 }, { x: 11, z: 9 }],
      [{ x: 11, z: -7 }, { x: -9, z: 9 }],
      [{ x: 2, z: 1 }, { x: -58, z: -6 }, { x: -130, z: -24 }],
      [{ x: 2, z: 1 }, { x: 24, z: 2 }, { x: 85, z: 4 }],
      [{ x: 2, z: 1 }, { x: 8, z: -24 }, { x: 24, z: -90 }],
      [{ x: -4, z: 42 }, { x: -24, z: 18 }, { x: 2, z: 1 }],
    ];
    const pantsPal = ['#1e293b', '#334155', '#27272a', '#1f2937'];
    const skins = ['#e9c09d', '#e4b792', '#efcaa9'];
    const list: Array<PedState & { pants: string; phase: number; skin: string }> = [];
    for (let i = 0; i < 18; i++) {
      const isScramble = i < 8;
      const route = isScramble ? routes[i % 2] : routes[2 + (i % 4)];
      const wpIdx = i % route.length;
      const startPt = route[wpIdx];
      list.push({
        id: i,
        x: startPt.x + ((i % 3) - 1) * 1.4,
        z: startPt.z + ((Math.floor(i / 3) % 3) - 1) * 1.4,
        yaw: 0,
        speed: 1.45 + (i % 4) * 0.25,
        route,
        wpIdx: (wpIdx + 1) % route.length,
        isScrambleWalker: isScramble,
        tint: PED_TINTS[i % PED_TINTS.length],
        pants: pantsPal[i % pantsPal.length],
        phase: Math.random() * 10,
        skin: skins[i % skins.length],
      });
    }
    return list;
  }, []);

  const activeCount = Math.min(peds.length, Math.max(10, Math.floor(count * 0.65)));

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const scrambleGreen = isPedestrianScrambleGreen(runtimeState.trafficPhase);
    const px = runtimeState.playerPos.x;
    const pz = runtimeState.playerPos.z;
    const snaps = runtimeState.pedestrians;
    snaps.length = 0;

    for (let i = 0; i < activeCount; i++) {
      const p = peds[i];
      const g = groupRefs.current[i];
      if (!p || !g) continue;

      const target = p.route[p.wpIdx];
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const dist = Math.hypot(dx, dz);

      const insideCross = Math.hypot(p.x - 2, p.z - 1) < 11;
      const shouldWait = p.isScrambleWalker && !scrambleGreen && !insideCross && dist > 1.5;
      const dp = Math.hypot(p.x - px, p.z - pz);
      const speedMul = shouldWait || dp < 2.2 ? 0 : 1;

      if (dist < 1.2) {
        p.wpIdx = (p.wpIdx + 1) % p.route.length;
      } else if (speedMul > 0) {
        const vx = (dx / dist) * p.speed * speedMul;
        const vz = (dz / dist) * p.speed * speedMul;
        p.x += vx * dt;
        p.z += vz * dt;
        p.yaw = Math.atan2(vx, vz);
        p.phase += dt * p.speed * 4.4;
      }

      const lLeg = limbLRefs.current[i];
      const rLeg = limbRRefs.current[i];
      if (lLeg && rLeg) {
        const swing = speedMul > 0 ? Math.sin(p.phase) * 0.45 : 0;
        lLeg.rotation.x = swing;
        rLeg.rotation.x = -swing;
      }

      g.visible = dp < 240;
      g.position.set(p.x, 0.04, p.z);
      g.rotation.y = p.yaw;
      snaps.push({ x: p.x, y: 0.04, z: p.z, yaw: p.yaw });
    }
  });

  return (
    <>
      {peds.slice(0, activeCount).map((p, idx) => (
        <group
          key={p.id}
          ref={(el) => {
            groupRefs.current[idx] = el;
          }}
          position={[p.x, 0.04, p.z]}
        >
          <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.95, 0.95]} />
            <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.68} />
          </mesh>
          <mesh
            ref={(el) => {
              limbLRefs.current[idx] = el;
            }}
            position={[-0.1, 0.42, 0]}
            castShadow
          >
            <capsuleGeometry args={[0.075, 0.5, 4, 8]} />
            <meshStandardMaterial color={p.pants} roughness={0.86} />
          </mesh>
          <mesh
            ref={(el) => {
              limbRRefs.current[idx] = el;
            }}
            position={[0.1, 0.42, 0]}
            castShadow
          >
            <capsuleGeometry args={[0.075, 0.5, 4, 8]} />
            <meshStandardMaterial color={p.pants} roughness={0.86} />
          </mesh>
          <mesh position={[0, 1.06, 0]} castShadow>
            <capsuleGeometry args={[0.18, 0.28, 4, 10]} />
            <meshStandardMaterial color={p.tint} roughness={0.78} />
          </mesh>
          <mesh position={[0, 1.5, 0]} castShadow>
            <sphereGeometry args={[0.135, 12, 10]} />
            <meshStandardMaterial color={p.skin} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.54, -0.02]}>
            <sphereGeometry args={[0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
            <meshStandardMaterial color="#1c1917" roughness={0.78} />
          </mesh>
        </group>
      ))}
    </>
  );
};

export const PedestrianAI: React.FC = () => {
  const graphics = useGameStore((s) => s.settings.graphics);
  const targetCount = GRAPHICS_PRESETS[graphics].pedestrianCount;

  return (
    <group name="real_shibuya_humans">
      {MISSION_NPCS.map((npc) => (
        <MissionNpcAvatar key={npc.id} npc={npc} />
      ))}
      <Suspense fallback={null}>
        <RealPedCrowd count={targetCount} />
      </Suspense>
    </group>
  );
};

useGLTF.preload('/assets/models/human_ped.glb');
