import React, { useEffect, useMemo, useRef } from 'react';
import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { MovementState } from '../../types/game';
import { getSoftShadowTexture } from '../../utils/textures';

interface RealHumanMeshProps {
  movementStateRef: React.MutableRefObject<MovementState>;
  staticMode?: boolean;
  tintColor?: string;
}

export const RealHumanMesh: React.FC<RealHumanMeshProps> = ({
  movementStateRef,
  staticMode = false,
  tintColor,
}) => {
  const { scene, animations } = useGLTF('/assets/models/human_player.glb');
  const groupRef = useRef<THREE.Group>(null);
  const currentAnimRef = useRef<string>('');
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);

  const cloned = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    c.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (tintColor && obj.material && !Array.isArray(obj.material)) {
          const mat = (obj.material as THREE.MeshStandardMaterial).clone();
          mat.color.lerp(new THREE.Color(tintColor), 0.35);
          obj.material = mat;
        }
      }
    });
    return c;
  }, [scene, tintColor]);

  const { actions } = useAnimations(animations, groupRef);

  useEffect(() => {
    const idle = actions['Idle'];
    if (idle) {
      idle.reset().play();
      currentAnimRef.current = 'Idle';
    }
    return () => {
      Object.values(actions).forEach((a) => a?.stop());
    };
  }, [actions]);

  useFrame(() => {
    const st = staticMode ? 'idle' : movementStateRef.current;
    const desired =
      st === 'sprint' || st === 'jog'
        ? 'Run'
        : st === 'walk' || st === 'crouch' || st === 'swim' || st === 'dive'
          ? 'Walk'
          : 'Idle';

    if (desired !== currentAnimRef.current) {
      const prev = actions[currentAnimRef.current];
      const next = actions[desired];
      if (next) {
        prev?.fadeOut(0.18);
        next.reset().fadeIn(0.18).play();
        currentAnimRef.current = desired;
      }
    }

    if (groupRef.current) {
      const targetRotX = st === 'dive' ? 1.4 : st === 'swim' ? 1.15 : 0;
      groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetRotX, 0.14);
      const targetY = st === 'crouch' ? -0.18 : 0;
      groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetY, 0.14);
    }
  });

  return (
    <group>
      {/* Soft radial ground contact shadow */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.1, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.78} />
      </mesh>
      <group ref={groupRef} position={[0, 0.04, 0]} rotation={[0, Math.PI, 0]} scale={[1, 1, 1]}>
        <primitive object={cloned} />
      </group>
    </group>
  );
};

useGLTF.preload('/assets/models/human_player.glb');
