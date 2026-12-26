import React, { Suspense, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSoftShadowTexture } from '../../utils/textures';
import { TRAFFIC_LOOPS, getTrafficSignalColor } from '../world/RoadSystem';
import { runtimeState } from '../core/GameEngine';
import { lerpAngle } from '../../utils/math';

interface AiCar {
  id: string;
  loopIdx: number;
  wpIdx: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  color: string;
  modelUrl: string;
}

const GLB_MODELS = [
  '/assets/models/car_taxi.glb',
  '/assets/models/car_kei.glb',
  '/assets/models/car_suv.glb',
];

const AI_PALETTE = ['#e2e8f0', '#334155', '#0f172a', '#b91c1c', '#1d4ed8', '#eab308', '#0d9488', '#64748b'];

const TrafficGLBInstance: React.FC<{ url: string; color: string }> = ({ url }) => {
  const { scene } = useGLTF(url);
  const scale = url.includes('suv') ? 2.5 : url.includes('taxi') ? 2.45 : 2.15;
  const yLift = url.includes('suv') ? 0.85 : url.includes('taxi') ? 0.88 : 0.67;
  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material instanceof THREE.MeshStandardMaterial) {
          o.material.envMapIntensity = 1.4;
        }
      }
    });
    return c;
  }, [scene]);
  return (
    <group position={[0, yLift, 0]} scale={[scale, scale, scale]}>
      <primitive object={cloned} />
    </group>
  );
};

export const TrafficAI: React.FC = () => {
  const carRefs = useRef<Array<THREE.Group | null>>([]);
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);

  const cars = useMemo<AiCar[]>(() => {
    const result: AiCar[] = [];
    const loop = TRAFFIC_LOOPS[3]; // 7 well-spaced real Shibuya road points
    for (let i = 0; i < 6; i++) {
      // Strictly skip index 0 (Scramble spawn) and space cars cleanly at distinct segments!
      const wpIdx = (i + 1) % loop.points.length;
      const nextIdx = (wpIdx + 1) % loop.points.length;
      const p0 = loop.points[wpIdx];
      const p1 = loop.points[nextIdx];
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      const isTaxi = i % 2 === 0;
      result.push({
        id: `ai_car_${i}`,
        loopIdx: 3,
        wpIdx: nextIdx,
        x: p0.x,
        z: p0.z,
        yaw,
        speed: 8.5,
        maxSpeed: 10 + (i % 3) * 1.5,
        color: isTaxi ? '#eab308' : AI_PALETTE[i % AI_PALETTE.length],
        modelUrl: isTaxi ? GLB_MODELS[0] : GLB_MODELS[(i % 2) + 1],
      });
    }
    return result;
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const phase = runtimeState.trafficPhase;
    const nsColor = getTrafficSignalColor(phase, 'ns');
    const ewColor = getTrafficSignalColor(phase, 'ew');
    const px = runtimeState.playerPos.x;
    const pz = runtimeState.playerPos.z;
    const trafficSnaps = runtimeState.traffic;
    trafficSnaps.length = 0;

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const g = carRefs.current[i];
      const loop = TRAFFIC_LOOPS[car.loopIdx];
      const target = loop.points[car.wpIdx];

      const dx = target.x - car.x;
      const dz = target.z - car.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2) car.wpIdx = (car.wpIdx + 1) % loop.points.length;

      const desiredYaw = Math.atan2(dx, dz);
      car.yaw = lerpAngle(car.yaw, desiredYaw, 6 * dt);

      const fwdX = Math.sin(car.yaw);
      const fwdZ = Math.cos(car.yaw);
      const movingNS = Math.abs(fwdZ) > Math.abs(fwdX);

      let stop = false;
      const distToScramble = Math.hypot(car.x - 2, car.z - 1);
      if (distToScramble > 9 && distToScramble < 20) {
        const dotToward = ((2 - car.x) * fwdX + (1 - car.z) * fwdZ) / Math.max(0.1, distToScramble);
        if (dotToward > 0.65) {
          if (movingNS && nsColor !== 'green') stop = true;
          if (!movingNS && ewColor !== 'green') stop = true;
        }
      }

      const playerDist = Math.hypot(px - car.x, pz - car.z);
      if (playerDist < 8.5 && ((px - car.x) * fwdX + (pz - car.z) * fwdZ) / Math.max(0.1, playerDist) > 0.8) {
        stop = true;
      }

      const targetSpeed = stop ? 0 : car.maxSpeed;
      car.speed += (targetSpeed - car.speed) * Math.min(1, (stop ? 7.5 : 3.2) * dt);
      car.x += fwdX * car.speed * dt;
      car.z += fwdZ * car.speed * dt;

      if (g) {
        g.position.set(car.x, 0.04, car.z);
        g.rotation.y = car.yaw;
      }
      trafficSnaps.push({ id: car.id, x: car.x, y: 0.04, z: car.z, yaw: car.yaw, color: car.color, speed: car.speed });
    }
  });

  return (
    <group name="real_glb_left_side_traffic">
      {cars.map((car, idx) => (
        <group
          key={car.id}
          ref={(el) => {
            carRefs.current[idx] = el;
          }}
          position={[car.x, 0.04, car.z]}
        >
          <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.7, 6.2]} />
            <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.8} />
          </mesh>
          <Suspense fallback={null}>
            <TrafficGLBInstance url={car.modelUrl} color={car.color} />
          </Suspense>
        </group>
      ))}
    </group>
  );
};
