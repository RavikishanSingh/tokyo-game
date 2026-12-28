import * as THREE from 'three/webgpu';
import {
  Fn,
  uniform,
  texture,
  uv,
  vec2,
  vec3,
  float,
  mix,
  smoothstep,
  clamp,
  pow,
  max,
  dot,
  normalize,
  sin,
  cos,
  fract,
  floor,
  length,
  positionWorld,
  cameraPosition,
  time,
  reflector,
} from 'three/tsl';

export interface WetRoadSystem {
  material: THREE.MeshStandardNodeMaterial;
  groundReflector: ReturnType<typeof reflector> | null;
  setWeather(wetness: number, rainIntensity: number): void;
  setReflectionEnabled(enabled: boolean): void;
}

/**
 * Photorealistic WebGPU TSL Wet Asphalt + Puddle + Ripple + Planar Reflection shader.
 * Blends:
 *  - PBR tiled asphalt albedo / normal / roughness
 *  - World-space multi-scale puddle pooling mask
 *  - Animated concentric raindrop ripples inside puddles
 *  - Real-time half-res planar reflector (inverted skyscrapers, neon, taillights, clouds!)
 */
export function createWetRoadMaterial(
  baseMap: THREE.Texture,
  normalMap: THREE.Texture,
  roughMap: THREE.Texture,
  puddleMap: THREE.Texture,
  repeatX: number,
  repeatY: number,
  enablePlanarReflector: boolean,
  detailOverlayMap?: THREE.Texture
): WetRoadSystem {
  const uWetness = uniform(0.94);
  const uRain = uniform(0.65);
  const uReflStrength = uniform(enablePlanarReflector ? 0.85 : 0.0);

  let groundReflector: ReturnType<typeof reflector> | null = null;
  if (enablePlanarReflector) {
    // A little above quarter resolution keeps neon, signs, and skyline edges legible on wet roads.
    groundReflector = reflector({ resolution: 0.30, bounces: false, generateMipmaps: false });
  }

  const mat = new THREE.MeshStandardNodeMaterial();
  const baseUv = positionWorld.xz.mul(0.085); // Crisp world-space asphalt mineral grain (zero stretch!)
  const puddleUv = positionWorld.xz.mul(0.018);

  // Subtle animated puddle raindrop ripples in world space
  const ripplePulse = Fn(([wp]: [any]) => {
    const cell = wp.mul(0.82);
    const id = floor(cell);
    const f = fract(cell).sub(0.5);
    const seed = fract(sin(dot(id, vec2(127.1, 311.7))).mul(43758.5453));
    const phase = fract(time.mul(1.35).add(seed));
    const dist = length(f);
    const ring = sin(dist.sub(phase.mul(0.45)).mul(48.0));
    const env = smoothstep(0.14, 0.0, dist.sub(phase.mul(0.45)).abs())
      .mul(float(1.0).sub(phase))
      .mul(smoothstep(0.0, 0.15, phase));
    return ring.mul(env);
  });

  const baseColorTex = texture(baseMap, baseUv);
  const puddleTex = texture(puddleMap, puddleUv).r;
  const roughTex = texture(roughMap, baseUv).r;
  const detailTex = detailOverlayMap ? texture(detailOverlayMap, positionWorld.xz.mul(0.028)) : null;

  // Dynamic puddle coverage rises smoothly with wetness (0 in dry daytime!)
  const puddleMask = smoothstep(
    float(0.62).sub(uWetness.mul(0.38)),
    float(0.86).sub(uWetness.mul(0.28)),
    puddleTex
  ).mul(smoothstep(0.18, 0.65, uWetness));

  // Blend subtle bitumen tar patches & micro-cracks to eliminate road uniformity
  const patchedBase = detailTex
    ? mix(baseColorTex.rgb, detailTex.rgb, detailTex.a.mul(0.55))
    : baseColorTex.rgb;

  // Porous asphalt darkens realistically when damp/wet!
  const darken = float(1.0).sub(uWetness.mul(0.36)).sub(puddleMask.mul(0.20));
  const wetAlbedo = patchedBase.mul(darken);

  // Wet film + mirror puddle roughness (world-space crisp grain, zero stretch!)
  const baseRough = clamp(roughTex.mul(float(1.0).sub(uWetness.mul(0.42))), 0.24, 0.96);
  mat.roughnessNode = mix(baseRough, float(0.04), puddleMask);
  mat.metalnessNode = mix(float(0.03), float(0.14), puddleMask);
  normalMap.repeat.set(repeatX, repeatY);
  mat.normalMap = normalMap;
  mat.normalScale = new THREE.Vector2(0.35, 0.35);

  if (groundReflector) {
    // Gentle liquid raindrop ripple distortion inside puddles (no stretched streaks!)
    const rip = ripplePulse(positionWorld.xz).mul(uRain).mul(puddleMask);
    const ripOff = vec2(
      rip.mul(0.008),
      cos(time.mul(2.8).add(positionWorld.x.mul(0.35))).mul(0.001).mul(uRain).mul(puddleMask)
    );
    if (groundReflector.uvNode) {
      groundReflector.uvNode = groundReflector.uvNode.add(ripOff);
    }

    // Distance & Fresnel gated mirror reflection (zero reflection on dry daytime roads!)
    const viewDir = normalize(cameraPosition.sub(positionWorld));
    const ndv = clamp(dot(vec3(0.0, 1.0, 0.0), viewDir), 0.0, 1.0);
    const fresnel = pow(float(1.0).sub(ndv), 3.0).mul(0.84).add(0.16);
    const dist = length(cameraPosition.xz.sub(positionWorld.xz));
    const distFade = smoothstep(300.0, 36.0, dist);
    const wetGate = smoothstep(0.08, 0.5, uWetness);
    const reflMask = clamp(
      puddleMask.mul(0.98).add(uWetness.mul(0.24)).mul(fresnel).mul(uReflStrength).mul(distFade).mul(wetGate),
      0.0,
      0.82
    );

    const reflCol = groundReflector.rgb.mul(reflMask);
    mat.colorNode = mix(wetAlbedo, wetAlbedo.mul(0.42), puddleMask.mul(0.65));
    mat.emissiveNode = reflCol.mul(0.95);
  } else {
    mat.colorNode = wetAlbedo;
  }

  return {
    material: mat,
    groundReflector,
    setWeather(wetness: number, rainIntensity: number) {
      uWetness.value = wetness;
      uRain.value = rainIntensity;
    },
    setReflectionEnabled(enabled: boolean) {
      uReflStrength.value = enabled ? 0.85 : 0.0;
    },
  };
}
