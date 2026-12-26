import React, { Suspense, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { runtimeState } from '../core/GameEngine';
import { lerpAngle, clamp } from '../../utils/math';
import { getSoftShadowTexture } from '../../utils/textures';
import { audioManager } from '../audio/AudioManager';

export const PoliceAI: React.FC = () => {
  const { scene } = useGLTF('/assets/models/car_police.glb');
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);
  const unitRef = useRef<THREE.Group>(null);
  const posRef = useRef({ x: 293, z: 141, yaw: Math.PI, speed: 9.5 });
  const phaseRef = useRef(0);

  const wantedLevel = useGameStore((s) => s.wantedLevel);
  const peacefulMode = useGameStore((s) => s.settings.peacefulMode);

  const { cloned, mats } = useMemo(() => {
    const c = scene.clone(true);
    const refs: { red: THREE.MeshStandardMaterial | null; blue: THREE.MeshStandardMaterial | null } = {
      red: null,
      blue: null,
    };
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.name === 'siren_red' && o.material instanceof THREE.MeshStandardMaterial) {
        const m = o.material.clone();
        o.material = m;
        refs.red = m;
      }
      if (o.name === 'siren_blue' && o.material instanceof THREE.MeshStandardMaterial) {
        const m = o.material.clone();
        o.material = m;
        refs.blue = m;
      }
    });
    return { cloned: c, mats: refs };
  }, [scene]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    phaseRef.current += dt;
    const p = posRef.current;
    const px = runtimeState.playerPos.x;
    const pz = runtimeState.playerPos.z;
    const activePursuit = wantedLevel > 0 && !peacefulMode;

    if (activePursuit) {
      const dx = px - p.x;
      const dz = pz - p.z;
      const dist = Math.hypot(dx, dz);
      p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), 3.2 * dt);
      const pursueSpeed = dist > 12 ? 16 + wantedLevel * 2.5 : 0;
      p.speed += (pursueSpeed - p.speed) * Math.min(1, 3.5 * dt);
      p.x += Math.sin(p.yaw) * p.speed * dt;
      p.z = Math.min(510, p.z + Math.cos(p.yaw) * p.speed * dt);

      const isEscaping = dist > 75;
      useGameStore.getState().setWantedLevel(wantedLevel, isEscaping);
      if (isEscaping) {
        runtimeState.wantedDecayTimer -= dt;
        if (runtimeState.wantedDecayTimer <= 0) {
          const nextLvl = wantedLevel - 1;
          useGameStore.getState().setWantedLevel(nextLvl, nextLvl > 0);
          runtimeState.wantedDecayTimer = 18;
          if (nextLvl === 0) useGameStore.getState().pushToast('Evaded Tokyo MPD', 'green', 'Wanted level cleared');
        }
      } else {
        runtimeState.wantedDecayTimer = 18;
      }

      audioManager.updateSiren(true, phaseRef.current, clamp(1 - dist / 110, 0.12, 1));
      const flash = Math.sin(phaseRef.current * 14) > 0;
      if (mats.red) {
        mats.red.emissive.set(flash ? '#ff1744' : '#3a0a16');
        mats.red.emissiveIntensity = flash ? 2.5 : 0.2;
      }
      if (mats.blue) {
        mats.blue.emissive.set(!flash ? '#00a8ff' : '#0b223d');
        mats.blue.emissiveIntensity = !flash ? 2.5 : 0.2;
      }
    } else {
      const t = phaseRef.current * 0.08;
      const targetX = 120 + Math.cos(t) * 160;
      const targetZ = 40 + Math.sin(t) * 120;
      const dx = targetX - p.x;
      const dz = targetZ - p.z;
      p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), 4 * dt);
      p.x += dx * dt * 0.28;
      p.z += dz * dt * 0.28;
      if (mats.red) mats.red.emissiveIntensity = 0.2;
      if (mats.blue) mats.blue.emissiveIntensity = 0.2;
      audioManager.updateSiren(false, phaseRef.current, 0);
    }

    if (unitRef.current) {
      unitRef.current.position.set(p.x, 0.04, p.z);
      unitRef.current.rotation.y = p.yaw;
    }

    runtimeState.traffic.push({
      id: 'mpd_patrol_unit',
      x: p.x,
      y: 0.04,
      z: p.z,
      yaw: p.yaw,
      color: '#ffffff',
      isPolice: true,
      speed: p.speed,
    });
  });

  return (
    <group ref={unitRef} name="tokyo_mpd_patrol_glb">
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.8, 6.4]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.82} />
      </mesh>
      <Suspense fallback={null}>
        <group position={[0, 0.89, 0]} scale={[2.48, 2.48, 2.48]}>
          <primitive object={cloned} />
        </group>
      </Suspense>
    </group>
  );
};
