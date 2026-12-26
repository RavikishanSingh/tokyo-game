import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { runtimeState } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';

const CONE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const CONE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewPos;
  void main() {
    float edgeFade = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.65);
    float vertFade = smoothstep(0.0, 0.85, vUv.y);
    float alpha = edgeFade * vertFade * uIntensity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * #5 Volumetric Light Cones + #13 Volumetric Tire Drift Smoke & Exhaust Steam Particles
 */
export const VolumetricEffects: React.FC = () => {
  const weather = useGameStore((s) => s.weather);
  const coneMatRef = useRef<THREE.ShaderMaterial>(null);

  const coneUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#ffe7be') },
      uIntensity: { value: 0.08 },
    }),
    [],
  );

  // Soft radial puff sprite for #13 Volumetric Smoke
  const smokeTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(235, 240, 246, 0.72)');
    g.addColorStop(0.55, 'rgba(210, 218, 226, 0.28)');
    g.addColorStop(1, 'rgba(210, 218, 226, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }, []);

  useEffect(() => {
    return () => {
      smokeTex.dispose();
    };
  }, [smokeTex]);

  const PARTICLE_COUNT = 160;
  const ptsRef = useRef<THREE.Points>(null);
  const { positions, vel, life } = useMemo(() => {
    const pos = new Float32Array(PARTICLE_COUNT * 3);
    const v = new Float32Array(PARTICLE_COUNT * 3);
    const lf = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pos[i * 3 + 0] = -14 + (Math.random() - 0.5) * 1.4;
      pos[i * 3 + 1] = 0.2 + Math.random() * 4;
      pos[i * 3 + 2] = 18 + (Math.random() - 0.5) * 1.4;
      v[i * 3 + 0] = (Math.random() - 0.5) * 0.4;
      v[i * 3 + 1] = 0.9 + Math.random() * 0.8;
      v[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      lf[i] = Math.random();
    }
    return { positions: pos, vel: v, life: lf };
  }, []);

  const cursorRef = useRef(0);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const hour = runtimeState.timeMinutes / 60;
    const isDark = hour < 6.4 || hour > 18.0;
    if (coneMatRef.current) {
      coneMatRef.current.uniforms.uIntensity.value = isDark
        ? 0.22
        : weather === 'fog' || weather === 'heavy_rain'
          ? 0.14
          : 0.045;
    }

    const vid = runtimeState.activeVehicleId;
    const v = vid ? runtimeState.vehicles[vid] : null;
    if (v && (v.isDrifting || v.speedKmh > 18)) {
      const spawns = v.isDrifting ? 6 : 2;
      for (let s = 0; s < spawns; s++) {
        const i = cursorRef.current % PARTICLE_COUNT;
        cursorRef.current++;
        const side = s % 2 === 0 ? -0.82 : 0.82;
        positions[i * 3 + 0] = v.x - Math.sin(v.yaw) * 1.85 + Math.cos(v.yaw) * side;
        positions[i * 3 + 1] = Math.max(0.18, v.y - 0.25);
        positions[i * 3 + 2] = v.z - Math.cos(v.yaw) * 1.85 - Math.sin(v.yaw) * side;
        vel[i * 3 + 0] = (Math.random() - 0.5) * 1.8;
        vel[i * 3 + 1] = v.isDrifting ? 1.6 + Math.random() * 1.2 : 0.7 + Math.random() * 0.5;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 1.8;
        life[i] = 1.0;
      }
    }

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      life[i] -= dt * 0.55;
      if (life[i] <= 0) {
        const ventIdx = i % 3;
        const vx = ventIdx === 0 ? -15 : ventIdx === 1 ? 19 : 8;
        const vz = ventIdx === 0 ? 18 : ventIdx === 1 ? -14 : 26;
        positions[i * 3 + 0] = vx + (Math.random() - 0.5) * 0.9;
        positions[i * 3 + 1] = 0.1;
        positions[i * 3 + 2] = vz + (Math.random() - 0.5) * 0.9;
        vel[i * 3 + 0] = 0.25 + (Math.random() - 0.5) * 0.5;
        vel[i * 3 + 1] = 0.9 + Math.random() * 0.8;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
        life[i] = 0.8 + Math.random() * 0.6;
      } else {
        positions[i * 3 + 0] += vel[i * 3 + 0] * dt;
        positions[i * 3 + 1] += vel[i * 3 + 1] * dt;
        positions[i * 3 + 2] += vel[i * 3 + 2] * dt;
        vel[i * 3 + 0] *= 0.985;
        vel[i * 3 + 2] *= 0.985;
      }
    }

    if (ptsRef.current) {
      ptsRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  const streetLightCones: Array<[number, number]> = [
    [-15, 12],
    [16, -12],
    [-58, -8],
    [58, 8],
    [-22, 516],
    [22, 516],
  ];

  return (
    <group name="volumetric_lights_and_smoke" userData={{ skipCubeCapture: true }}>
      {/* #5 Volumetric Light Shafts under Shibuya Streetlamps */}
      {streetLightCones.map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 3.0, lz]} userData={{ skipCubeCapture: true }}>
          <coneGeometry args={[3.8, 6.0, 18, 1, true]} />
          <shaderMaterial
            ref={i === 0 ? coneMatRef : undefined}
            vertexShader={CONE_VERT}
            fragmentShader={CONE_FRAG}
            uniforms={coneUniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* #13 Volumetric Smoke / Exhaust / Tire Drift & Subway Vent Steam */}
      <points ref={ptsRef} frustumCulled={false} userData={{ skipCubeCapture: true }}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={smokeTex}
          size={2.6}
          transparent
          opacity={0.44}
          depthWrite={false}
          color="#edf2f7"
          sizeAttenuation
        />
      </points>
    </group>
  );
};
