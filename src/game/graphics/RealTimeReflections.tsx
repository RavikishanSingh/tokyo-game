import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { runtimeState } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';

/**
 * #9 Real-Time Environment Reflections (CubeCamera + PMREM)
 * Captures the live 360-degree Shibuya skyline, drifting clouds, moving traffic,
 * and Tokyo Tower into a GPU cubemap around the player/active car so clearcoat paint,
 * glass skyscrapers, chrome exhaust, and water reflect the real live city.
 */
export const RealTimeReflections: React.FC = () => {
  const { gl, scene } = useThree();
  const graphics = useGameStore((s) => s.settings.graphics);
  const toggleOn = useGameStore((s) => s.settings.realtimeReflections ?? true);
  const enabled = toggleOn && (graphics === 'high' || graphics === 'ultra');

  const cubeSize = graphics === 'ultra' ? 256 : 128;
  const frameRef = useRef(0);
  const lastCapturePosRef = useRef(new THREE.Vector3(9999, 9999, 9999));
  const lastTimeBucketRef = useRef(-1);
  const activePmremRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const prevEnvRef = useRef<THREE.Texture | null>(null);

  const resources = useMemo(() => {
    const cubeRT = new THREE.WebGLCubeRenderTarget(cubeSize, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const cubeCam = new THREE.CubeCamera(1.2, 650, cubeRT);
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileCubemapShader();
    return { cubeRT, cubeCam, pmrem };
  }, [gl, cubeSize]);

  useEffect(() => {
    prevEnvRef.current = scene.environment;
    return () => {
      if (activePmremRef.current) {
        if (scene.environment === activePmremRef.current.texture) {
          scene.environment = prevEnvRef.current;
        }
        activePmremRef.current.dispose();
        activePmremRef.current = null;
      }
      resources.cubeRT.dispose();
      resources.pmrem.dispose();
    };
  }, [resources, scene]);

  useFrame(() => {
    if (!enabled) return;
    frameRef.current += 1;

    const minFrames = graphics === 'ultra' ? 12 : 26;
    if (frameRef.current < minFrames) return;

    const vid = runtimeState.activeVehicleId;
    const v = vid ? runtimeState.vehicles[vid] : null;
    const targetX = v ? v.x : runtimeState.playerPos.x;
    const targetY = (v ? v.y : runtimeState.playerPos.y) + 2.6;
    const targetZ = v ? v.z : runtimeState.playerPos.z;
    const timeBucket = Math.floor(runtimeState.timeMinutes / 5);

    const movedDist = lastCapturePosRef.current.distanceTo(
      _tmpPos.set(targetX, targetY, targetZ),
    );
    const minDist = graphics === 'ultra' ? 1.5 : 3.0;
    const forceIdleRefresh = frameRef.current >= (graphics === 'ultra' ? 90 : 160);

    if (movedDist < minDist && timeBucket === lastTimeBucketRef.current && !forceIdleRefresh) {
      return;
    }

    frameRef.current = 0;
    lastCapturePosRef.current.set(targetX, targetY, targetZ);
    lastTimeBucketRef.current = timeBucket;

    // Temporarily hide active player/vehicle meshes & planar reflectors to avoid self-recursion
    const hidden: THREE.Object3D[] = [];
    scene.traverse((obj) => {
      if (obj.visible && (obj.userData?.skipCubeCapture || obj.userData?.isActiveVehicle)) {
        obj.visible = false;
        hidden.push(obj);
      }
    });

    const prevRT = gl.getRenderTarget();
    resources.cubeCam.position.set(targetX, targetY, targetZ);
    resources.cubeCam.update(gl, scene);
    gl.setRenderTarget(prevRT);

    for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;

    const nextPmrem = resources.pmrem.fromCubemap(resources.cubeRT.texture);
    if (!prevEnvRef.current && scene.environment) {
      prevEnvRef.current = scene.environment;
    }
    scene.environment = nextPmrem.texture;

    if (activePmremRef.current) {
      activePmremRef.current.dispose();
    }
    activePmremRef.current = nextPmrem;
  });

  return null;
};

const _tmpPos = new THREE.Vector3();
