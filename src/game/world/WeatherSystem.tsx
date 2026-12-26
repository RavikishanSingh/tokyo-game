import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { runtimeState } from '../core/GameEngine';
import { GRAPHICS_PRESETS } from '../core/GameConfig';

export const WeatherSystem: React.FC = () => {
  const weather = useGameStore((s) => s.weather);
  const graphics = useGameStore((s) => s.settings.graphics);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const count = GRAPHICS_PRESETS[graphics].rainCount;
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const drops = useMemo(() => {
    const arr = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      arr[i * 4 + 0] = (Math.random() - 0.5) * 90; // x offset
      arr[i * 4 + 1] = Math.random() * 44; // y height
      arr[i * 4 + 2] = (Math.random() - 0.5) * 90; // z offset
      arr[i * 4 + 3] = 28 + Math.random() * 14; // fall speed
    }
    return arr;
  }, [count]);

  const active = weather === 'rain' || weather === 'heavy_rain';
  const activeCount = weather === 'heavy_rain' ? count : Math.floor(count * 0.58);

  useFrame((_, rawDelta) => {
    if (!active || !meshRef.current) return;
    if (runtimeState.isUnderwater) {
      meshRef.current.visible = false;
      return;
    }
    meshRef.current.visible = true;
    const dt = Math.min(rawDelta, 0.05);
    const px = runtimeState.playerPos.x;
    const pz = runtimeState.playerPos.z;
    const slant = weather === 'heavy_rain' ? 0.14 : 0.06;

    for (let i = 0; i < activeCount; i++) {
      const i4 = i * 4;
      drops[i4 + 1] -= drops[i4 + 3] * dt;
      drops[i4 + 0] -= drops[i4 + 3] * slant * dt;
      if (drops[i4 + 1] < 0) {
        drops[i4 + 1] = 40 + Math.random() * 6;
        drops[i4 + 0] = (Math.random() - 0.5) * 90;
        drops[i4 + 2] = (Math.random() - 0.5) * 90;
      }
      dummy.position.set(px + drops[i4 + 0], drops[i4 + 1], pz + drops[i4 + 2]);
      dummy.rotation.set(0, 0, slant);
      dummy.scale.set(1, weather === 'heavy_rain' ? 1.55 : 1.0, 1);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.count = activeCount;
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[0.025, 0.95, 0.025]} />
      <meshBasicMaterial color="#9adfff" transparent opacity={weather === 'heavy_rain' ? 0.55 : 0.34} depthWrite={false} />
    </instancedMesh>
  );
};
