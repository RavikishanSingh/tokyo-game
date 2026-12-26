import React from 'react';
import { MeshReflectorMaterial } from '@react-three/drei';
import { useGameStore } from '../../store/useGameStore';
import { BAY_SHORE_START_Z } from '../world/WaterSystem';

/**
 * #3 Real-Time Planar Reflections (MeshReflectorMaterial)
 * - Active wet Shibuya Scramble mirror puddles during Rain / Heavy Rain
 * - Calm Tokyo Bay shoreline harbor mirror sheet on Medium/High/Ultra
 */
export const PlanarReflectionLayer: React.FC = () => {
  const weather = useGameStore((s) => s.weather);
  const graphics = useGameStore((s) => s.settings.graphics);
  const planarToggle = useGameStore((s) => s.settings.planarReflections ?? true);
  const isWet = weather === 'rain' || weather === 'heavy_rain';
  const allowReflect = planarToggle && (graphics === 'high' || graphics === 'ultra' || graphics === 'medium');

  if (!allowReflect) return null;

  const res = graphics === 'ultra' ? 512 : 256;

  return (
    <group name="planar_reflections" userData={{ skipCubeCapture: true, skipCSM: true }}>
      {/* Wet Shibuya Scramble Rain Mirror Puddle Sheet */}
      {isWet && (
        <mesh
          position={[2, 0.095, 0.9]}
          rotation={[-Math.PI / 2, 0, 0]}
          userData={{ skipCubeCapture: true, skipCSM: true }}
        >
          <planeGeometry args={[52, 52]} />
          <MeshReflectorMaterial
            mirror={0.62}
            blur={[260, 80]}
            resolution={res}
            mixBlur={0.8}
            mixStrength={1.25}
            roughness={0.22}
            depthScale={0.2}
            color="#2a313a"
            metalness={0.5}
            transparent
            depthWrite={false}
            opacity={weather === 'heavy_rain' ? 0.52 : 0.34}
          />
        </mesh>
      )}

      {/* Subtle mirror-accurate planar reflection skim along calm Tokyo Bay shoreline */}
      <mesh
        position={[0, -0.31, BAY_SHORE_START_Z + 28]}
        rotation={[-Math.PI / 2, 0, 0]}
        userData={{ skipCubeCapture: true, skipCSM: true }}
      >
        <planeGeometry args={[260, 56]} />
        <MeshReflectorMaterial
          mirror={0.55}
          blur={[300, 100]}
          resolution={res}
          mixBlur={0.6}
          mixStrength={0.9}
          roughness={0.18}
          color="#1f536e"
          metalness={0.65}
          transparent
          depthWrite={false}
          opacity={0.28}
        />
      </mesh>
    </group>
  );
};
