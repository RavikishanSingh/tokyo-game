import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { runtimeState, consumeJustPressed } from './GameEngine';
import { useGameStore } from '../../store/useGameStore';
import { executeInteraction, exitCurrentVehicle, findClosestInteraction } from '../interaction/InteractionManager';
import { audioManager } from '../audio/AudioManager';

export const WorldBridge: React.FC = () => {
  const { gl } = useThree();
  const interactTimerRef = useRef(0);
  const fpsFramesRef = useRef(0);
  const fpsAccumRef = useRef(0);
  const weather = useGameStore((s) => s.weather);

  useEffect(() => {
    audioManager.updateRainAmbience(weather);
  }, [weather]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // Performance monitor stats
    fpsFramesRef.current += 1;
    fpsAccumRef.current += rawDelta;
    if (fpsAccumRef.current >= 0.5) {
      runtimeState.fps = Math.round(fpsFramesRef.current / fpsAccumRef.current);
      runtimeState.drawCalls = gl.info.render.calls;
      runtimeState.triangles = gl.info.render.triangles;
      fpsFramesRef.current = 0;
      fpsAccumRef.current = 0;
    }

    const store = useGameStore.getState();
    const { keybinds } = store.settings;

    if (store.phase === 'playing' && !store.mapOpen && !store.phoneOpen && !store.settingsOpen) {
      // One-shot gameplay triggers
      if (consumeJustPressed(keybinds.camera)) {
        store.toggleCameraMode();
      }
      if (consumeJustPressed(keybinds.flashlight)) {
        runtimeState.flashlightOn = !runtimeState.flashlightOn;
        store.pushToast(runtimeState.flashlightOn ? 'Flashlight ON' : 'Flashlight OFF', 'cyan');
      }
      if (consumeJustPressed(keybinds.exitVehicle) && runtimeState.activeVehicleId) {
        exitCurrentVehicle();
      }
      if (consumeJustPressed(keybinds.interact) || runtimeState.mobile.interact) {
        runtimeState.mobile.interact = false;
        if (runtimeState.activeVehicleId) {
          // Pressing E inside vehicle only triggers exit if stopped
          const v = runtimeState.vehicles[runtimeState.activeVehicleId];
          if (v && Math.abs(v.speedKmh) < 10) {
            exitCurrentVehicle();
          }
        } else {
          const target = findClosestInteraction();
          if (target) executeInteraction(target);
        }
      }

      // Poll contextual interaction prompt at ~8Hz
      interactTimerRef.current += dt;
      if (interactTimerRef.current >= 0.12) {
        interactTimerRef.current = 0;
        const found = findClosestInteraction();
        const prev = store.interactionTarget;
        if ((found?.id ?? null) !== (prev?.id ?? null) || found?.label !== prev?.label) {
          store.setInteractionTarget(found);
        }
      }
    } else if (store.interactionTarget) {
      store.setInteractionTarget(null);
    }
  });

  return null;
};
