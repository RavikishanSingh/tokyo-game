import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import rawOsm from '../world/realTokyoOsm.json';
import { hash2D } from '../../utils/math';
import { runtimeState } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';
import { computeSunState } from './sunState';

const OSM_DATA = rawOsm as unknown as {
  buildings: Array<{ cx: number; cz: number; w: number; h: number }>;
  roads: Array<{ p: Array<[number, number]>; t: string; w: number; e?: number }>;
};

/**
 * #12 Leaf Translucency (Subsurface Scattering) Shader
 * Backlights foliage canopies whenever sunlight travels through leaves toward the camera.
 */
function createTranslucentLeafMaterial(baseColor: string, sssColor: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.78,
    metalness: 0.0,
  });

  const uSunDir = { value: new THREE.Vector3(0.45, 0.72, 0.5).normalize() };
  mat.userData.uSunDir = uSunDir;
  mat.customProgramCacheKey = () => `leaf_sss_v2_${baseColor}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uSunDir;
    shader.uniforms.uSssColor = { value: new THREE.Color(sssColor) };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vLeafWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         #ifdef USE_INSTANCING
           vLeafWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
         #else
           vLeafWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uSunDir;
         uniform vec3 uSssColor;
         varying vec3 vLeafWorldPos;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 leafView = normalize(vLeafWorldPos - cameraPosition);
         float backLit = pow(clamp(dot(leafView, -normalize(uSunDir)), 0.0, 1.0), 3.0);
         outgoingLight += uSssColor * backLit * 0.48;
         #include <opaque_fragment>`,
      );
  };
  return mat;
}

/**
 * #1 Procedural Instancing (hundreds of Shibuya street props in just 5 GPU draw calls!)
 * + #12 Leaf Translucency (Subsurface Scattering) on instanced canopies!
 */
export const ProceduralInstancing: React.FC = () => {
  const bollardRef = useRef<THREE.InstancedMesh>(null);
  const acUnitRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const sakuraCrownRef = useRef<THREE.InstancedMesh>(null);
  const weather = useGameStore((s) => s.weather);

  const leafMat = useMemo(() => createTranslucentLeafMaterial('#47783e', '#b9e368'), []);
  const sakuraMat = useMemo(() => createTranslucentLeafMaterial('#efb2c6', '#ffdce7'), []);

  useEffect(() => {
    return () => {
      leafMat.dispose();
      sakuraMat.dispose();
    };
  }, [leafMat, sakuraMat]);

  const { bollards, acUnits, trees } = useMemo(() => {
    const bList: Array<[number, number]> = [];
    const acList: Array<[number, number, number, number]> = [];
    const tList: Array<{ x: number; z: number; s: number; sakura: boolean }> = [];

    for (const r of OSM_DATA.roads) {
      if (r.e || (r.t !== 'primary' && r.t !== 'secondary' && r.t !== 'tertiary')) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const p0 = r.p[i];
        const p1 = r.p[i + 1];
        const dx = p1[0] - p0[0];
        const dz = p1[1] - p0[1];
        const len = Math.hypot(dx, dz);
        if (len < 14 || Math.abs(p0[0]) > 420 || Math.abs(p0[1]) > 420) continue;
        const nx = (-dz / len) * (r.w * 0.5 + 1.2);
        const nz = (dx / len) * (r.w * 0.5 + 1.2);

        if (bList.length < 180) {
          bList.push([p0[0] + nx, p0[1] + nz]);
          if (len > 26 && bList.length < 180) {
            bList.push([p0[0] + dx * 0.5 - nx, p0[1] + dz * 0.5 - nz]);
          }
        }
        if (tList.length < 70 && len > 24 && Math.hypot(p0[0], p0[1]) > 24) {
          tList.push({
            x: p0[0] + dx * 0.5 + nx * 1.18,
            z: p0[1] + dz * 0.5 + nz * 1.18,
            s: 0.85 + hash2D(p0[0], p0[1]) * 0.45,
            sakura: hash2D(p0[1], p0[0]) > 0.62,
          });
        }
      }
    }

    for (const b of OSM_DATA.buildings) {
      if (acList.length >= 160 || b.h < 18 || b.w < 8 || Math.abs(b.cx) > 460 || Math.abs(b.cz) > 440) continue;
      const offset = (hash2D(b.cx, b.cz) - 0.5) * Math.min(b.w, 6);
      acList.push([b.cx + offset, b.h - 24.6 + 0.9, b.cz, 0.8 + hash2D(b.cz, b.cx) * 0.9]);
    }

    return { bollards: bList, acUnits: acList, trees: tList };
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();

    if (bollardRef.current) {
      bollards.forEach(([x, z], i) => {
        dummy.position.set(x, 0.42, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bollardRef.current!.setMatrixAt(i, dummy.matrix);
      });
      bollardRef.current.instanceMatrix.needsUpdate = true;
    }

    if (acUnitRef.current) {
      acUnits.forEach(([x, y, z, s], i) => {
        dummy.position.set(x, Math.max(8, y), z);
        dummy.rotation.set(0, (i % 4) * (Math.PI / 2), 0);
        dummy.scale.set(s, s * 0.7, s);
        dummy.updateMatrix();
        acUnitRef.current!.setMatrixAt(i, dummy.matrix);
      });
      acUnitRef.current.instanceMatrix.needsUpdate = true;
    }

    let gIdx = 0;
    let sIdx = 0;
    trees.forEach((t, i) => {
      dummy.position.set(t.x, 1.6 * t.s, t.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, 4.1 * t.s, t.z);
      dummy.scale.set(t.s * 1.25, t.s, t.s * 1.25);
      dummy.updateMatrix();
      if (t.sakura && sakuraCrownRef.current) {
        sakuraCrownRef.current.setMatrixAt(sIdx++, dummy.matrix);
      } else if (crownRef.current) {
        crownRef.current.setMatrixAt(gIdx++, dummy.matrix);
      }
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current) {
      crownRef.current.count = gIdx;
      crownRef.current.instanceMatrix.needsUpdate = true;
    }
    if (sakuraCrownRef.current) {
      sakuraCrownRef.current.count = sIdx;
      sakuraCrownRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [bollards, acUnits, trees]);

  useFrame(() => {
    const sun = computeSunState(runtimeState.timeMinutes, weather);
    leafMat.userData.uSunDir.value.copy(sun.sunDirToSun);
    sakuraMat.userData.uSunDir.value.copy(sun.sunDirToSun);
  });

  return (
    <group name="procedural_instanced_tokyo">
      <instancedMesh ref={bollardRef} args={[undefined, undefined, Math.max(1, bollards.length)]} castShadow>
        <cylinderGeometry args={[0.09, 0.11, 0.84, 8]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.65} roughness={0.35} />
      </instancedMesh>

      <instancedMesh ref={acUnitRef} args={[undefined, undefined, Math.max(1, acUnits.length)]} castShadow>
        <boxGeometry args={[2.2, 1.5, 1.8]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.68} metalness={0.32} />
      </instancedMesh>

      <instancedMesh ref={trunkRef} args={[undefined, undefined, Math.max(1, trees.length)]} castShadow>
        <cylinderGeometry args={[0.14, 0.28, 3.2, 7]} />
        <meshStandardMaterial color="#594537" roughness={0.94} />
      </instancedMesh>

      <instancedMesh ref={crownRef} args={[undefined, undefined, Math.max(1, trees.length)]} castShadow material={leafMat}>
        <icosahedronGeometry args={[1.65, 1]} />
      </instancedMesh>

      <instancedMesh ref={sakuraCrownRef} args={[undefined, undefined, Math.max(1, trees.length)]} castShadow material={sakuraMat}>
        <icosahedronGeometry args={[1.55, 1]} />
      </instancedMesh>
    </group>
  );
};
