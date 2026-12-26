import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { runtimeState } from '../core/GameEngine';
import { computeSunState } from './sunState';

type MaterialCompileFn = THREE.Material['onBeforeCompile'];

/**
 * #11 Cascaded Shadow Maps (CSM)
 * Genuine 3-cascade directional sunlight shadow maps covering:
 *   Cascade 0 (0..~28m): razor-sharp player & vehicle shadows
 *   Cascade 1 (~28..110m): crisp street props & nearby building facades
 *   Cascade 2 (~110..320m): broad Shibuya skyline shadow sweep
 *
 * Chains existing onBeforeCompile hooks (Clearcoat Flake #8, Leaf SSS #12)
 * instead of overwriting them, and scans periodically for streamed PLATEAU GLB tiles.
 */
export const CascadedShadows: React.FC = () => {
  const { camera, scene, size } = useThree();
  const csmRef = useRef<CSM | null>(null);
  const patchedRef = useRef<Map<THREE.Material, MaterialCompileFn>>(new Map());
  const scanCounterRef = useRef(0);

  const graphics = useGameStore((s) => s.settings.graphics);
  const weather = useGameStore((s) => s.weather);
  const csmToggle = useGameStore((s) => s.settings.cascadedShadows ?? true);
  const enabled = csmToggle && (graphics === 'high' || graphics === 'ultra');

  const patchSceneMaterials = (csm: CSM) => {
    const patched = patchedRef.current;
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj.userData?.skipCSM) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || patched.has(mat)) continue;
        if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial)) continue;
        // Skip MeshReflectorMaterial (uses its own reflection render hook)
        if ('reflectorProps' in mat || mat.userData?.skipCSM) continue;

        const prevCompile = mat.onBeforeCompile;
        const prevCacheKey = mat.customProgramCacheKey;

        csm.setupMaterial(mat);
        const csmCompile = mat.onBeforeCompile;

        mat.onBeforeCompile = function (shader, renderer) {
          prevCompile?.call(mat, shader, renderer);
          csmCompile?.call(mat, shader, renderer);
        };
        if (prevCacheKey) {
          mat.customProgramCacheKey = () => `${prevCacheKey.call(mat)}_csm3`;
        } else {
          mat.customProgramCacheKey = () => 'std_csm3';
        }
        mat.needsUpdate = true;
        patched.set(mat, prevCompile);
      }
    });
  };

  useEffect(() => {
    if (!enabled) return;
    const sun = computeSunState(runtimeState.timeMinutes, weather);
    const csm = new CSM({
      maxFar: 320,
      cascades: 3,
      mode: 'practical',
      parent: scene,
      shadowMapSize: graphics === 'ultra' ? 2048 : 1024,
      lightDirection: sun.sunDirToGround.clone(),
      camera: camera as THREE.PerspectiveCamera,
      shadowBias: -0.00025,
      lightIntensity: sun.sunIntensity,
      lightNear: 1,
      lightFar: 420,
    });
    csm.fade = true;
    for (const light of csm.lights) {
      light.shadow.normalBias = 0.04;
      light.shadow.radius = 2.5;
    }
    csmRef.current = csm;
    patchSceneMaterials(csm);

    return () => {
      // Restore original onBeforeCompile hooks before disposing CSM
      patchedRef.current.forEach((prevCompile, mat) => {
        mat.onBeforeCompile = prevCompile;
        if (mat.defines) {
          delete mat.defines.USE_CSM;
          delete mat.defines.CSM_CASCADES;
          delete mat.defines.CSM_FADE;
        }
        mat.needsUpdate = true;
      });
      patchedRef.current.clear();
      csm.shaders.clear();
      csm.remove();
      csmRef.current = null;
    };
  }, [camera, scene, enabled, graphics]);

  useEffect(() => {
    csmRef.current?.updateFrustums();
  }, [size.width, size.height]);

  useFrame(() => {
    const csm = csmRef.current;
    if (!csm) return;

    const sun = computeSunState(runtimeState.timeMinutes, weather);
    csm.lightDirection.copy(sun.sunDirToGround);
    for (let i = 0; i < csm.lights.length; i++) {
      csm.lights[i].intensity = runtimeState.isUnderwater ? 0.2 : sun.sunIntensity;
      csm.lights[i].color.copy(sun.sunColor);
    }
    csm.update();

    // Pick up newly streamed PLATEAU tiles & spawned vehicles
    scanCounterRef.current += 1;
    if (scanCounterRef.current % 40 === 0) {
      patchSceneMaterials(csm);
    }
  });

  return null;
};
