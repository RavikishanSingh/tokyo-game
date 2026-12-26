import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { runtimeState } from '../core/GameEngine';
import { computeSunState } from './sunState';

// #14 Screen-Space Radial God Rays (Crepuscular Sun Shafts)
const GOD_RAYS_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uSunScreen: { value: new THREE.Vector2(0.7, 0.78) },
    uExposure: { value: 0.14 },
    uDecay: { value: 0.94 },
    uDensity: { value: 0.62 },
    uWeight: { value: 0.24 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreen;
    uniform float uExposure;
    uniform float uDecay;
    uniform float uDensity;
    uniform float uWeight;
    varying vec2 vUv;
    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      if (uExposure < 0.001) {
        gl_FragColor = vec4(base, 1.0);
        return;
      }
      vec2 uv = vUv;
      vec2 delta = (uv - uSunScreen) * (1.0 / 16.0) * uDensity;
      float illum = 1.0;
      vec3 rays = vec3(0.0);
      for (int i = 0; i < 16; i++) {
        uv -= delta;
        vec3 s = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb;
        float lum = dot(s, vec3(0.299, 0.587, 0.114));
        float mask = smoothstep(0.72, 1.35, lum);
        rays += s * mask * illum * uWeight;
        illum *= uDecay;
      }
      gl_FragColor = vec4(base + rays * uExposure * vec3(1.0, 0.94, 0.82), 1.0);
    }
  `,
};

// #15 Per-Object / Velocity Radial & Directional Motion Blur
const MOTION_BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0.0 },
    uDir: { value: new THREE.Vector2(1.0, 0.0) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform vec2 uDir;
    varying vec2 vUv;
    void main() {
      if (uStrength < 0.001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      vec2 fromCenter = vUv - 0.5;
      float edgeMask = smoothstep(0.14, 0.65, length(fromCenter));
      vec2 blurVec = mix(uDir, fromCenter * 1.4, 0.65) * uStrength * edgeMask;
      vec3 sum = vec3(0.0);
      for (int i = -3; i <= 3; i++) {
        sum += texture2D(tDiffuse, clamp(vUv + blurVec * float(i) * 0.16, 0.0, 1.0)).rgb;
      }
      gl_FragColor = vec4(sum / 7.0, 1.0);
    }
  `,
};

// #6 Cinematic Colour Grading (filmic split-tone, vibrance, contrast curve & subtle vignette)
const COLOR_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.12 },
    uWarmth: { value: 0.03 },
    uVignette: { value: 0.24 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uWarmth;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      col = max(vec3(0.0), (col - 0.5) * uContrast + 0.5);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += vec3(uWarmth, uWarmth * 0.4, -uWarmth * 0.7) * smoothstep(0.4, 1.0, luma);
      col += vec3(-0.015, 0.005, 0.025) * (1.0 - smoothstep(0.0, 0.45, luma));
      col = mix(vec3(luma), col, uSaturation);
      float d = length(vUv - 0.5);
      col *= 1.0 - smoothstep(0.48, 0.92, d) * uVignette;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Native Three.js HDR EffectComposer Pipeline (HalfFloatType) combining:
 *   #4 Emissive Bloom (UnrealBloomPass)
 *   #14 Screen-Space God Rays
 *   #15 Velocity Motion Blur
 *   #6 Filmic Colour Grading
 *   OutputPass (ACES Tone Mapping + sRGB)
 */
export const PostProcessingPipeline: React.FC = () => {
  const { gl, scene, camera, size } = useThree();
  const graphics = useGameStore((s) => s.settings.graphics);
  const weather = useGameStore((s) => s.weather);
  const bloomOn = useGameStore((s) => s.settings.bloom ?? true);
  const godRaysOn = useGameStore((s) => s.settings.godRays ?? true);
  const motionBlurOn = useGameStore((s) => s.settings.motionBlur ?? true);

  const prevYawRef = useRef(runtimeState.cameraYaw);
  const sunWorldVec = useMemo(() => new THREE.Vector3(), []);

  const pipeline = useMemo(() => {
    const composer = new EffectComposer(gl);
    composer.addPass(new RenderPass(scene, camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      0.24,
      0.55,
      1.05,
    );
    composer.addPass(bloomPass);

    const godRaysPass = new ShaderPass(GOD_RAYS_SHADER);
    composer.addPass(godRaysPass);

    const motionBlurPass = new ShaderPass(MOTION_BLUR_SHADER);
    composer.addPass(motionBlurPass);

    const gradePass = new ShaderPass(COLOR_GRADING_SHADER);
    composer.addPass(gradePass);

    composer.addPass(new OutputPass());

    return { composer, bloomPass, godRaysPass, motionBlurPass, gradePass };
  }, [gl, scene, camera]);

  useEffect(() => {
    pipeline.composer.setSize(size.width, size.height);
    pipeline.bloomPass.setSize(size.width, size.height);
  }, [size, pipeline]);

  useEffect(() => {
    return () => {
      pipeline.composer.dispose();
    };
  }, [pipeline]);

  useFrame((_, rawDelta) => {
    const dt = Math.max(0.001, Math.min(rawDelta, 0.05));
    const hour = runtimeState.timeMinutes / 60;
    const sun = computeSunState(runtimeState.timeMinutes, weather);

    // #4 Emissive Bloom
    pipeline.bloomPass.enabled = bloomOn;
    pipeline.bloomPass.strength =
      graphics === 'ultra' ? (sun.isDark ? 0.42 : 0.24) : sun.isDark ? 0.34 : 0.18;

    // #14 God Rays projecting live shared sun vector
    sunWorldVec.set(
      runtimeState.playerPos.x + sun.sunDirToSun.x * 320,
      runtimeState.playerPos.y + sun.sunDirToSun.y * 320,
      runtimeState.playerPos.z + sun.sunDirToSun.z * 320,
    );
    sunWorldVec.project(camera);
    const inFront = sunWorldVec.z < 1.0 && sunWorldVec.x > -1.3 && sunWorldVec.x < 1.3;
    pipeline.godRaysPass.uniforms.uSunScreen.value.set(
      sunWorldVec.x * 0.5 + 0.5,
      sunWorldVec.y * 0.5 + 0.5,
    );
    pipeline.godRaysPass.uniforms.uExposure.value =
      godRaysOn && inFront && !sun.isDark && weather === 'clear'
        ? graphics === 'ultra'
          ? 0.16
          : 0.11
        : 0.0;

    // #15 Velocity Motion Blur (car speed + rapid camera orbit)
    const vid = runtimeState.activeVehicleId;
    const speedKmh = vid ? runtimeState.vehicles[vid]?.speedKmh ?? 0 : 0;
    const yawDelta = Math.abs(runtimeState.cameraYaw - prevYawRef.current) / dt;
    prevYawRef.current = runtimeState.cameraYaw;
    const speedBlur = Math.max(0, (speedKmh - 42) / 220) * 0.022;
    const panBlur = Math.min(0.015, yawDelta * 0.0022);
    pipeline.motionBlurPass.uniforms.uStrength.value = motionBlurOn
      ? graphics === 'medium'
        ? speedBlur * 0.6
        : speedBlur + panBlur
      : 0.0;

    // #6 Subtle mood adaptation in Colour Grading
    pipeline.gradePass.uniforms.uWarmth.value =
      hour > 16.5 && hour < 19.2 ? 0.065 : sun.isDark ? -0.02 : 0.028;
    pipeline.gradePass.uniforms.uContrast.value = sun.isDark ? 1.12 : 1.06;

    pipeline.composer.render();
  }, 1);

  return null;
};
