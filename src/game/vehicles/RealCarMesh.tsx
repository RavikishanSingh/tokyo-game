import React, { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { VehicleSpec } from '../../types/game';
import { getSoftShadowTexture } from '../../utils/textures';
import { createClearcoatFlakeMaterial } from '../graphics/ClearcoatFlakeMaterial';
import { computeSunState } from '../graphics/sunState';
import { runtimeState } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';

interface RealCarMeshProps {
  spec: VehicleSpec;
  headlightsOn: boolean;
  braking: boolean;
  steerVisual: number;
  wheelSpin: number;
  pitchVisual?: number;
  rollVisual?: number;
  sirenActive?: boolean;
  sirenPhase?: number;
  showDriver?: boolean;
}

useGLTF.setDecoderPath('/draco/');

function getModelConfig(spec: VehicleSpec): { url: string; flipPI: boolean; scale: number; yLift: number } {
  switch (spec.vehicleClass) {
    case 'police':
      return { url: '/assets/models/car_police.glb', flipPI: false, scale: 2.48, yLift: 0.91 };
    case 'taxi':
      return { url: '/assets/models/car_taxi.glb', flipPI: false, scale: 2.46, yLift: 0.90 };
    case 'suv':
      return { url: '/assets/models/car_suv.glb', flipPI: false, scale: 2.52, yLift: 0.88 };
    case 'kei':
      return { url: '/assets/models/car_kei.glb', flipPI: false, scale: 2.15, yLift: 0.69 };
    default:
      return { url: '/assets/models/car_sports.glb', flipPI: true, scale: 1.0, yLift: 0.04 };
  }
}

export const RealCarMesh: React.FC<RealCarMeshProps> = ({
  spec,
  headlightsOn,
  braking,
  steerVisual,
  wheelSpin,
  pitchVisual = 0,
  rollVisual = 0,
  sirenActive = false,
  sirenPhase = 0,
  showDriver = false,
}) => {
  const { url, flipPI, scale, yLift } = getModelConfig(spec);
  const { scene } = useGLTF(url);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const wheelRefs = useRef<{ fl?: THREE.Object3D; fr?: THREE.Object3D; rl?: THREE.Object3D; rr?: THREE.Object3D }>({});
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);
  const weather = useGameStore((s) => s.weather);
  const bodyMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);

  const cloned = useMemo(() => {
    const root = scene.clone(true);
    const bodyMat = flipPI ? createClearcoatFlakeMaterial(spec.primaryColor) : null;
    bodyMatRef.current = bodyMat;

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const matName = Array.isArray(obj.material) ? '' : (obj.material?.name || '').toLowerCase();
        if (flipPI && bodyMat && (obj.name.toLowerCase() === 'body' || matName === 'body_color')) {
          obj.material = bodyMat;
        } else if (obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material.envMapIntensity = 1.6;
        }
      }
      if (obj.name === 'wheel_fl') wheelRefs.current.fl = obj;
      if (obj.name === 'wheel_fr') wheelRefs.current.fr = obj;
      if (obj.name === 'wheel_rl') wheelRefs.current.rl = obj;
      if (obj.name === 'wheel_rr') wheelRefs.current.rr = obj;
    });

    return root;
  }, [scene, spec.primaryColor, flipPI]);

  useEffect(() => {
    if (!flipPI) return;
    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return;
      const matName = (obj.material.name || '').toLowerCase();
      if (matName.includes('taillight')) {
        const m = obj.material as THREE.MeshStandardMaterial;
        m.emissive?.set(braking ? '#ff1744' : '#4a0404');
        m.emissiveIntensity = braking ? 2.2 : 0.4;
      } else if (matName.includes('projector')) {
        const m = obj.material as THREE.MeshStandardMaterial;
        m.emissive?.set(headlightsOn ? '#f5fbff' : '#000000');
        m.emissiveIntensity = headlightsOn ? 2.0 : 0;
      }
    });
  }, [cloned, braking, headlightsOn, flipPI]);

  useFrame(() => {
    const w = wheelRefs.current;
    if (w.fl) {
      w.fl.rotation.x = -wheelSpin;
      w.fl.rotation.y = steerVisual;
    }
    if (w.fr) {
      w.fr.rotation.x = -wheelSpin;
      w.fr.rotation.y = steerVisual;
    }
    if (w.rl) w.rl.rotation.x = -wheelSpin;
    if (w.rr) w.rr.rotation.x = -wheelSpin;

    if (bodyGroupRef.current) {
      bodyGroupRef.current.rotation.x = pitchVisual;
      bodyGroupRef.current.rotation.z = rollVisual;
    }

    if (bodyMatRef.current?.userData?.uSunDir) {
      const sun = computeSunState(runtimeState.timeMinutes, weather);
      bodyMatRef.current.userData.uSunDir.value.copy(sun.sunDirToSun);
    }
  });

  useEffect(() => {
    return () => {
      bodyMatRef.current?.dispose();
    };
  }, [cloned]);

  const redOn = sirenActive && Math.sin(sirenPhase * 12) > 0;
  const blueOn = sirenActive && !redOn;

  const sx = flipPI ? spec.width / 2.05 : scale;
  const sy = flipPI ? spec.height / 1.28 : scale;
  const sz = flipPI ? spec.length / 4.55 : scale;

  return (
    <group>
      {/* Smooth feathered radial AO contact shadow (NO hard grey rectangle!) */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[spec.width * 1.48, spec.length * 1.38]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>

      <group
        ref={bodyGroupRef}
        position={[0, yLift, 0]}
        rotation={[0, flipPI ? Math.PI : 0, 0]}
        scale={[sx, sy, sz]}
      >
        <primitive object={cloned} />
      </group>

      {/* Seated casual driver silhouette visible inside open-top convertible! */}
      {showDriver && (
        <group position={[-spec.width * 0.2, 0.56, -0.18]}>
          {/* Torso */}
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.17, 0.22, 5, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
          {/* Head + dark hair */}
          <mesh position={[0, 0.6, 0]} castShadow>
            <sphereGeometry args={[0.135, 12, 10]} />
            <meshStandardMaterial color="#e8be9e" roughness={0.68} />
          </mesh>
          <mesh position={[0, 0.64, -0.02]}>
            <sphereGeometry args={[0.142, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
            <meshStandardMaterial color="#18181b" roughness={0.78} />
          </mesh>
        </group>
      )}

      {spec.hasPoliceBar && sirenActive && (
        <group position={[0, spec.height + 0.16, 0]}>
          <pointLight position={[-0.35, 0.1, 0]} intensity={redOn ? 18 : 0} distance={14} color="#ff1744" />
          <pointLight position={[0.35, 0.1, 0]} intensity={blueOn ? 18 : 0} distance={14} color="#00a8ff" />
        </group>
      )}
    </group>
  );
};

[
  '/assets/models/car_sports.glb',
  '/assets/models/car_taxi.glb',
  '/assets/models/car_kei.glb',
  '/assets/models/car_suv.glb',
  '/assets/models/car_police.glb',
].forEach((u) => useGLTF.preload(u));
