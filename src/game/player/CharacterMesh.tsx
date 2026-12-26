import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MovementState } from '../../types/game';

interface CharacterMeshProps {
  movementStateRef: React.MutableRefObject<MovementState>;
  speedRef: React.MutableRefObject<number>;
  jacketColor?: string;
  accentColor?: string;
  hairColor?: string;
  pantsColor?: string;
  isPlayer?: boolean;
  staticMode?: boolean;
}

export const CharacterMesh: React.FC<CharacterMeshProps> = ({
  movementStateRef,
  speedRef,
  jacketColor = '#243447',
  accentColor = '#e2e8f0',
  hairColor = '#1c1917',
  pantsColor = '#334155',
  staticMode = false,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const phaseRef = useRef(Math.random() * 10);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const state = staticMode ? 'idle' : movementStateRef.current;
    const speed = staticMode ? 0 : speedRef.current;

    const animFreq =
      state === 'sprint'
        ? 12.5
        : state === 'jog'
          ? 9.2
          : state === 'walk'
            ? 6.5
            : state === 'swim' || state === 'dive'
              ? 4.8
              : 1.8;
    phaseRef.current += dt * animFreq;
    const p = phaseRef.current;

    const root = rootRef.current;
    const torso = torsoRef.current;
    const la = leftArmRef.current;
    const ra = rightArmRef.current;
    const ll = leftLegRef.current;
    const rl = rightLegRef.current;
    const head = headRef.current;
    if (!root || !torso || !la || !ra || !ll || !rl || !head) return;

    if (state === 'swim' || state === 'dive') {
      root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, state === 'dive' ? 1.48 : 1.25, 0.14);
      root.position.y = THREE.MathUtils.lerp(root.position.y, 0.1, 0.14);
      la.rotation.x = Math.sin(p) * 1.15 - 1.6;
      ra.rotation.x = Math.sin(p + Math.PI) * 1.15 - 1.6;
      ll.rotation.x = Math.sin(p * 1.6) * 0.45;
      rl.rotation.x = Math.sin(p * 1.6 + Math.PI) * 0.45;
      head.rotation.x = -0.8;
      torso.rotation.y = Math.sin(p) * 0.16;
    } else if (state === 'jump' || state === 'fall') {
      root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, 0.08, 0.15);
      root.position.y = THREE.MathUtils.lerp(root.position.y, 0, 0.2);
      la.rotation.x = THREE.MathUtils.lerp(la.rotation.x, -0.75, 0.15);
      ra.rotation.x = THREE.MathUtils.lerp(ra.rotation.x, -0.35, 0.15);
      ll.rotation.x = THREE.MathUtils.lerp(ll.rotation.x, -0.42, 0.15);
      rl.rotation.x = THREE.MathUtils.lerp(rl.rotation.x, 0.38, 0.15);
      head.rotation.x = 0;
    } else if (state === 'crouch') {
      root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, 0.24, 0.16);
      root.position.y = THREE.MathUtils.lerp(root.position.y, -0.28, 0.16);
      const stride = Math.min(1, speed / 4) * 0.4;
      la.rotation.x = Math.sin(p) * stride;
      ra.rotation.x = -Math.sin(p) * stride;
      ll.rotation.x = -Math.sin(p) * stride - 0.35;
      rl.rotation.x = Math.sin(p) * stride - 0.35;
      head.rotation.x = -0.18;
    } else if (state === 'walk' || state === 'jog' || state === 'sprint') {
      const amp = state === 'sprint' ? 0.92 : state === 'jog' ? 0.65 : 0.44;
      root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, state === 'sprint' ? 0.18 : 0.05, 0.14);
      root.position.y = THREE.MathUtils.lerp(root.position.y, Math.abs(Math.sin(p)) * (state === 'sprint' ? 0.065 : 0.025), 0.25);
      la.rotation.x = Math.sin(p) * amp;
      ra.rotation.x = -Math.sin(p) * amp;
      ll.rotation.x = -Math.sin(p) * amp;
      rl.rotation.x = Math.sin(p) * amp;
      torso.rotation.y = Math.sin(p) * (state === 'sprint' ? 0.14 : 0.07);
      head.rotation.x = state === 'sprint' ? -0.1 : 0;
    } else {
      root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, 0, 0.14);
      root.position.y = THREE.MathUtils.lerp(root.position.y, 0, 0.16);
      torso.position.y = 1.12 + Math.sin(p) * 0.012;
      la.rotation.x = THREE.MathUtils.lerp(la.rotation.x, 0.05, 0.12);
      ra.rotation.x = THREE.MathUtils.lerp(ra.rotation.x, -0.04, 0.12);
      ll.rotation.x = THREE.MathUtils.lerp(ll.rotation.x, 0, 0.14);
      rl.rotation.x = THREE.MathUtils.lerp(rl.rotation.x, 0, 0.14);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, 0, 0.1);
      head.rotation.x = 0;
    }
  });

  return (
    <group>
      {/* Subtle ground contact shadow disc */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.42, 16]} />
        <meshBasicMaterial color="#111827" transparent opacity={0.28} depthWrite={false} />
      </mesh>

      <group ref={rootRef}>
        {/* Smooth Anatomical Torso */}
        <group ref={torsoRef} position={[0, 1.12, 0]}>
          <mesh castShadow>
            <capsuleGeometry args={[0.19, 0.28, 6, 12]} />
            <meshStandardMaterial color={jacketColor} roughness={0.78} />
          </mesh>
          {/* Natural white shirt collar peek */}
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.12, 0.16, 0.09, 10]} />
            <meshStandardMaterial color={accentColor} roughness={0.85} />
          </mesh>
          {/* Commuter backpack */}
          <mesh position={[0, 0.02, -0.18]} castShadow>
            <boxGeometry args={[0.28, 0.36, 0.14]} />
            <meshStandardMaterial color="#374151" roughness={0.88} />
          </mesh>

          {/* Rounded Head & Hair */}
          <group ref={headRef} position={[0, 0.42, 0]}>
            <mesh position={[0, -0.14, 0]}>
              <cylinderGeometry args={[0.06, 0.075, 0.12, 8]} />
              <meshStandardMaterial color="#ebc09f" roughness={0.72} />
            </mesh>
            <mesh castShadow>
              <sphereGeometry args={[0.145, 16, 14]} />
              <meshStandardMaterial color="#ebc09f" roughness={0.68} />
            </mesh>
            {/* Layered dark natural hair */}
            <mesh position={[0, 0.045, -0.02]} castShadow>
              <sphereGeometry args={[0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
              <meshStandardMaterial color={hairColor} roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.01, -0.09]}>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshStandardMaterial color={hairColor} roughness={0.75} />
            </mesh>
            {/* Eyes */}
            <mesh position={[-0.055, 0.01, 0.13]}>
              <sphereGeometry args={[0.018, 6, 6]} />
              <meshBasicMaterial color="#1f2937" />
            </mesh>
            <mesh position={[0.055, 0.01, 0.13]}>
              <sphereGeometry args={[0.018, 6, 6]} />
              <meshBasicMaterial color="#1f2937" />
            </mesh>
          </group>

          {/* Smooth Capsule Arms */}
          <group ref={leftArmRef} position={[-0.25, 0.18, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow>
              <capsuleGeometry args={[0.068, 0.36, 5, 10]} />
              <meshStandardMaterial color={jacketColor} roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.46, 0]}>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial color="#ebc09f" roughness={0.72} />
            </mesh>
          </group>
          <group ref={rightArmRef} position={[0.25, 0.18, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow>
              <capsuleGeometry args={[0.068, 0.36, 5, 10]} />
              <meshStandardMaterial color={jacketColor} roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.46, 0]}>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial color="#ebc09f" roughness={0.72} />
            </mesh>
          </group>
        </group>

        {/* Smooth Capsule Legs & Sneakers */}
        <group ref={leftLegRef} position={[-0.1, 0.8, 0]}>
          <mesh position={[0, -0.35, 0]} castShadow>
            <capsuleGeometry args={[0.082, 0.52, 6, 10]} />
            <meshStandardMaterial color={pantsColor} roughness={0.86} />
          </mesh>
          <mesh position={[0, -0.72, 0.04]} castShadow>
            <boxGeometry args={[0.14, 0.095, 0.24]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
          </mesh>
        </group>
        <group ref={rightLegRef} position={[0.1, 0.8, 0]}>
          <mesh position={[0, -0.35, 0]} castShadow>
            <capsuleGeometry args={[0.082, 0.52, 6, 10]} />
            <meshStandardMaterial color={pantsColor} roughness={0.86} />
          </mesh>
          <mesh position={[0, -0.72, 0.04]} castShadow>
            <boxGeometry args={[0.14, 0.095, 0.24]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
