import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { runtimeState } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';
import { GRAPHICS_PRESETS } from '../core/GameConfig';
import { computeSunState } from '../graphics/sunState';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform float uSunGlow;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float skyGrad = pow(clamp(dir.y, 0.0, 1.0), 0.48);
    vec3 col = mix(uHorizonColor, uZenithColor, skyGrad);

    // Subtle aerial perspective horizon scattering
    float haze = pow(1.0 - clamp(abs(dir.y), 0.0, 1.0), 5.5);
    col = mix(col, uHorizonColor * 1.08, haze * 0.62);

    // Soft realistic drifting Tokyo cumulus cloud layer!
    if (dir.y > 0.04) {
      vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.45 + vec2(uTime * 0.006, uTime * 0.002);
      float c = fbm(cloudUv);
      float cloudMask = smoothstep(0.50, 0.78, c) * smoothstep(0.04, 0.24, dir.y);
      vec3 cloudLit = mix(vec3(0.84, 0.88, 0.93), vec3(1.0, 0.99, 0.97), clamp(uSunGlow, 0.25, 1.0));
      col = mix(col, cloudLit, cloudMask * (0.48 + 0.22 * uSunGlow));
    }

    // Crisp sun disc & Mie scattering aureole
    float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
    col += vec3(1.0, 0.93, 0.82) * pow(sunDot, 10.0) * 0.28 * uSunGlow;
    col += vec3(1.0, 0.97, 0.90) * smoothstep(0.9986, 0.9996, sunDot) * 1.8 * uSunGlow;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function lerpColor(target: THREE.Color, a: THREE.Color, b: THREE.Color, t: number): void {
  target.copy(a).lerp(b, Math.max(0, Math.min(1, t)));
}

export const DayNightSystem: React.FC = () => {
  const { scene } = useThree();
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);
  const skyMeshRef = useRef<THREE.Mesh>(null);

  const weather = useGameStore((s) => s.weather);
  const graphics = useGameStore((s) => s.settings.graphics);
  const csmToggle = useGameStore((s) => s.settings.cascadedShadows ?? true);
  const timeSpeed = useGameStore((s) => s.settings.timeSpeed);
  const phase = useGameStore((s) => s.phase);
  const csmActive = csmToggle && (graphics === 'high' || graphics === 'ultra');

  const uniforms = useMemo(
    () => ({
      uZenithColor: { value: new THREE.Color('#2a6fb8') },
      uHorizonColor: { value: new THREE.Color('#cfe2f2') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.5).normalize() },
      uSunGlow: { value: 1.0 },
      uTime: { value: 0 },
    }),
    [],
  );

  const colors = useMemo(
    () => ({
      dayZenith: new THREE.Color('#286cb5'),
      dayHorizon: new THREE.Color('#d2e4f4'),
      duskZenith: new THREE.Color('#3b4e7d'),
      duskHorizon: new THREE.Color('#e6a982'),
      nightZenith: new THREE.Color('#0c1730'),
      nightHorizon: new THREE.Color('#253147'),
      cloudyTint: new THREE.Color('#8e9aa6'),
      fogDay: new THREE.Color('#cce0f0'),
      fogDusk: new THREE.Color('#d6ae97'),
      fogNight: new THREE.Color('#1c2638'),
      underwaterFog: new THREE.Color('#0d4d66'),
      sunDay: new THREE.Color('#fff4e0'),
      sunDusk: new THREE.Color('#ffc08a'),
      moon: new THREE.Color('#a4bdf0'),
      tmpZ: new THREE.Color(),
      tmpH: new THREE.Color(),
      tmpFog: new THREE.Color(),
      tmpSun: new THREE.Color(),
    }),
    [],
  );

  const preset = GRAPHICS_PRESETS[graphics];

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (phase === 'playing') {
      runtimeState.timeMinutes = (runtimeState.timeMinutes + timeSpeed * dt) % 1440;
    }

    const sun = computeSunState(runtimeState.timeMinutes, weather);
    const { dayFactor, twilightFactor } = sun;

    if (dayFactor > 0.22) {
      lerpColor(colors.tmpZ, colors.duskZenith, colors.dayZenith, Math.min(1, (dayFactor - 0.15) * 1.4));
      lerpColor(colors.tmpH, colors.duskHorizon, colors.dayHorizon, Math.min(1, (dayFactor - 0.15) * 1.4));
    } else {
      lerpColor(colors.tmpZ, colors.nightZenith, colors.duskZenith, Math.max(twilightFactor, dayFactor * 4));
      lerpColor(colors.tmpH, colors.nightHorizon, colors.duskHorizon, Math.max(twilightFactor, dayFactor * 4));
    }
    if (weather === 'cloudy' || weather === 'rain' || weather === 'heavy_rain') {
      const wMix = weather === 'heavy_rain' ? 0.65 : weather === 'rain' ? 0.48 : 0.36;
      colors.tmpZ.lerp(colors.cloudyTint, wMix);
      colors.tmpH.lerp(colors.cloudyTint, wMix);
    }

    const sunX = sun.sunDirToSun.x * 160;
    const sunY = sun.sunDirToSun.y * 160;
    const sunZ = sun.sunDirToSun.z * 160;

    if (skyMeshRef.current) {
      skyMeshRef.current.position.set(runtimeState.playerPos.x, 0, runtimeState.playerPos.z);
    }
    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uTime.value += dt;
      skyMatRef.current.uniforms.uZenithColor.value.copy(colors.tmpZ);
      skyMatRef.current.uniforms.uHorizonColor.value.copy(colors.tmpH);
      skyMatRef.current.uniforms.uSunDir.value.copy(sun.sunDirToSun);
      skyMatRef.current.uniforms.uSunGlow.value =
        weather === 'clear' ? Math.max(0.15, dayFactor) : 0.2;
    }

    if (runtimeState.isUnderwater) {
      scene.background = colors.underwaterFog;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(colors.underwaterFog);
        scene.fog.density = 0.052;
      }
    } else {
      scene.background = colors.tmpH;
      if (scene.fog instanceof THREE.FogExp2) {
        lerpColor(colors.tmpFog, colors.fogNight, colors.fogDay, Math.min(1, dayFactor * 1.15));
        if (twilightFactor > 0.1) colors.tmpFog.lerp(colors.fogDusk, twilightFactor * 0.45);
        if (weather === 'cloudy' || weather === 'rain' || weather === 'heavy_rain') {
          colors.tmpFog.lerp(colors.cloudyTint, 0.45);
        }
        scene.fog.color.copy(colors.tmpFog);
        scene.fog.density =
          weather === 'fog'
            ? 0.011
            : weather === 'heavy_rain'
              ? 0.0068
              : weather === 'rain'
                ? 0.0044
                : 0.002;
      }
    }

    if (dirLightRef.current) {
      dirLightRef.current.position.set(
        runtimeState.playerPos.x + sunX * 0.55,
        sunY,
        runtimeState.playerPos.z + sunZ * 0.55,
      );
      dirLightRef.current.target.position.set(runtimeState.playerPos.x, 0, runtimeState.playerPos.z);
      dirLightRef.current.target.updateMatrixWorld();

      dirLightRef.current.intensity = csmActive ? 0 : sun.sunIntensity;
      dirLightRef.current.color.copy(sun.sunColor);
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = runtimeState.isUnderwater ? 0.55 : 0.45 + dayFactor * 0.9;
    }

    if (ambientRef.current) {
      ambientRef.current.intensity = runtimeState.isUnderwater ? 0.38 : 0.22 + dayFactor * 0.26;
    }
  });

  return (
    <>
      {/* Procedural IBL Environment cubemap — gives cars, glass towers & steel true real sky reflections! */}
      <Environment resolution={256} frames={1} environmentIntensity={0.85}>
        <Lightformer form="ring" intensity={1.8} color="#9bc7f0" position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={26} />
        <Lightformer form="circle" intensity={3.2} color="#fff5e0" position={[14, 14, 10]} scale={8} />
        <Lightformer form="rect" intensity={1.1} color="#d7e6f5" position={[-12, 6, -8]} rotation={[0, Math.PI / 3, 0]} scale={[20, 10, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#78766f" position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[40, 40, 1]} />
      </Environment>

      {/* Atmospheric sky dome with drifting cumulus clouds */}
      <mesh ref={skyMeshRef} frustumCulled={false}>
        <sphereGeometry args={[950, 36, 22]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={SKY_VERTEX_SHADER}
          fragmentShader={SKY_FRAGMENT_SHADER}
          uniforms={uniforms}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* Subtle distant Mount Fuji silhouette on the far western Tokyo horizon! */}
      {weather === 'clear' && (
        <group position={[-760, -12, -120]}>
          <mesh>
            <coneGeometry args={[95, 78, 24]} />
            <meshStandardMaterial color="#8fa5bd" roughness={1} fog />
          </mesh>
          {/* Snow-capped peak */}
          <mesh position={[0, 22, 0]}>
            <coneGeometry args={[41, 34, 24]} />
            <meshStandardMaterial color="#eef4fa" roughness={0.95} fog />
          </mesh>
        </group>
      )}

      <fogExp2 attach="fog" args={['#cce0f0', 0.002]} />
      <ambientLight ref={ambientRef} intensity={0.44} color="#e2ecf5" />
      <hemisphereLight ref={hemiLightRef} args={['#a9d2f7', '#737067', 1.15]} />
      <directionalLight
        ref={dirLightRef}
        visible={!csmActive}
        castShadow={preset.shadows && !csmActive}
        position={[55, 92, 48]}
        intensity={csmActive ? 0 : 2.55}
        color="#fff4e0"
        shadow-mapSize={[preset.shadowMapSize, preset.shadowMapSize]}
        shadow-camera-left={-62}
        shadow-camera-right={62}
        shadow-camera-top={62}
        shadow-camera-bottom={-62}
        shadow-camera-near={5}
        shadow-camera-far={240}
        shadow-bias={-0.00025}
        shadow-normalBias={0.04}
        shadow-radius={4}
      />
    </>
  );
};
