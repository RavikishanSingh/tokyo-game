import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { runtimeState } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';
import { computeSunState } from './sunState';

const POM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const POM_FRAG = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uTileRepeat;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;

  float tileHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  // Procedural Japanese beveled granite sidewalk slab heightfield
  float heightField(vec2 uv) {
    vec2 scaled = uv * uTileRepeat;
    vec2 tile = fract(scaled);
    vec2 id = floor(scaled);
    float bevelX = smoothstep(0.0, 0.07, tile.x) * smoothstep(1.0, 0.93, tile.x);
    float bevelY = smoothstep(0.0, 0.07, tile.y) * smoothstep(1.0, 0.93, tile.y);
    float slab = bevelX * bevelY;
    float micro = tileHash(id) * 0.14 + tileHash(floor(uv * (uTileRepeat * 8.0))) * 0.08;
    return clamp(slab * 0.8 + micro * slab, 0.0, 1.0);
  }

  void main() {
    // 8-layer real ray-marched Parallax Occlusion Mapping (POM)
    const float numLayers = 8.0;
    float layerDepth = 1.0 / numLayers;
    float currentDepth = 0.0;
    vec2 viewTS = vViewDir.xz / max(0.32, vViewDir.y);
    vec2 deltaUv = viewTS * 0.0022 / numLayers;
    vec2 uv = vUv;
    float h = heightField(uv);

    for (int i = 0; i < 8; i++) {
      if (currentDepth >= (1.0 - h)) break;
      uv -= deltaUv;
      h = heightField(uv);
      currentDepth += layerDepth;
    }

    // Smooth parallax normal gradient
    float e = 0.0008;
    float hL = heightField(uv - vec2(e, 0.0));
    float hR = heightField(uv + vec2(e, 0.0));
    float hD = heightField(uv - vec2(0.0, e));
    float hU = heightField(uv + vec2(0.0, e));
    vec3 N = normalize(vec3((hL - hR) * 4.2, 1.0, (hD - hU) * 4.2));

    vec2 id = floor(uv * uTileRepeat);
    float tint = (tileHash(id) - 0.5) * 0.08;
    vec3 stone = vec3(0.76 + tint, 0.74 + tint, 0.71 + tint);
    vec3 grout = vec3(0.38, 0.37, 0.35);
    vec3 albedo = mix(grout, stone, smoothstep(0.05, 0.25, h));

    // Self-shadowed grout ambient occlusion + crisp directional sun shading
    vec3 sunDir = normalize(uSunDir);
    float diff = max(0.28, dot(N, sunDir));
    float ao = mix(0.55, 1.0, h);
    vec3 col = albedo * (0.48 + 0.62 * diff) * ao;

    // Fade gently into base sidewalk edges so no hard square border shows
    vec2 edge = abs(vUv - 0.5) * 2.0;
    float edgeFade = 1.0 - smoothstep(0.78, 1.0, max(edge.x, edge.y));
    gl_FragColor = vec4(col, edgeFade);
  }
`;

/**
 * #10 Parallax Occlusion Mapping (POM) Sidewalk Plaza Overlay
 * Sits cleanly at y=0.008 (above base sidewalk slab -0.02 and BELOW asphalt roads 0.04..0.06)
 * so ray-marched beveled granite stone paver depth relief wraps around Shibuya Crossing
 * sidewalks without covering asphalt roads or Scramble crosswalk markings!
 */
export const ParallaxOcclusionPlaza: React.FC<{
  position: [number, number, number];
  size?: [number, number];
}> = ({ position, size = [160, 160] }) => {
  const weather = useGameStore((s) => s.weather);
  const tileRepeat = Math.round(size[0] * 0.65);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: POM_VERT,
        fragmentShader: POM_FRAG,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0.45, 0.75, 0.5).normalize() },
          uTileRepeat: { value: tileRepeat },
        },
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    [tileRepeat],
  );

  useEffect(() => {
    return () => {
      mat.dispose();
    };
  }, [mat]);

  useFrame(() => {
    const sun = computeSunState(runtimeState.timeMinutes, weather);
    mat.uniforms.uSunDir.value.copy(sun.sunDirToSun);
  });

  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[size[0], size[1]]} />
      <primitive object={mat} attach="material" />
    </mesh>
  );
};
