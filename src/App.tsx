import React, { Suspense, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DayNightSystem } from './game/world/DayNightSystem';
import { WeatherSystem } from './game/world/WeatherSystem';
import { CascadedShadows } from './game/graphics/CascadedShadows';
import { RealTimeReflections } from './game/graphics/RealTimeReflections';
import { PostProcessingPipeline } from './game/graphics/PostProcessingPipeline';
import { OsmCityScene } from './game/world/OsmCityScene';
import { PlayerController } from './game/player/PlayerController';
import { VehicleManager } from './game/vehicles/VehicleManager';
import { PedestrianAI } from './game/npc/PedestrianAI';
import { TrafficAI } from './game/npc/TrafficAI';
import { PoliceAI } from './game/npc/PoliceAI';
import { MissionManager } from './game/missions/MissionManager';
import { WorldBridge } from './game/core/WorldBridge';
import { runtimeState } from './game/core/GameEngine';
import { GRAPHICS_PRESETS } from './game/core/GameConfig';
import { useGameStore } from './store/useGameStore';
import { clamp } from './utils/math';
import { listSaveSlots } from './game/save/SaveManager';
import { audioManager } from './game/audio/AudioManager';
import { HUD } from './ui/HUD/HUD';
import { FullMap } from './ui/Map/FullMap';
import { MainMenu } from './ui/Menus/MainMenu';
import { PauseMenu } from './ui/Menus/PauseMenu';
import { PhoneOverlay } from './ui/Menus/PhoneOverlay';
import { SettingsPanel } from './ui/Menus/SettingsPanel';
import { ControlsOverlay } from './ui/Menus/ControlsOverlay';
import { CreditsModal } from './ui/Menus/CreditsModal';
import { MobileControls } from './ui/Menus/MobileControls';

const SceneLoadingFallback: React.FC = () => (
  <mesh>
    <boxGeometry args={[0.1, 0.1, 0.1]} />
    <meshBasicMaterial visible={false} />
  </mesh>
);

export const App: React.FC = () => {
  const graphics = useGameStore((s) => s.settings.graphics);
  const preset = GRAPHICS_PRESETS[graphics];
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  // Detect existing IndexedDB saves on boot
  useEffect(() => {
    void listSaveSlots().then((slots) => {
      useGameStore.getState().setHasSavedGame(slots.some(Boolean));
    });
    return () => {
      audioManager.dispose();
    };
  }, []);

  // Global keyboard input & UI shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useGameStore.getState();
      const { keybinds } = store.settings;

      // Prevent browser scrolling on game keys
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }

      if (e.repeat) return;

      // Global UI toggles
      if (e.code === 'F3') {
        e.preventDefault();
        store.updateSettings({ showPerfMonitor: !store.settings.showPerfMonitor });
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (store.settingsOpen) {
          store.setSettingsOpen(false);
          return;
        }
        if (store.controlsOpen) {
          store.setControlsOpen(false);
          return;
        }
        if (store.creditsOpen) {
          store.setCreditsOpen(false);
          return;
        }
        if (store.mapOpen) {
          store.toggleMap(false);
          return;
        }
        if (store.phoneOpen) {
          store.togglePhone(false);
          return;
        }
        if (store.phase === 'playing') {
          store.setPhase('paused');
        } else if (store.phase === 'paused') {
          store.setPhase('playing');
        }
        return;
      }

      if (store.phase === 'playing') {
        if (e.code === keybinds.map) {
          store.toggleMap();
          return;
        }
        if (e.code === keybinds.inventory) {
          store.togglePhone();
          return;
        }
      }

      runtimeState.keys.add(e.code);
      runtimeState.justPressed.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      runtimeState.keys.delete(e.code);
    };

    const onBlur = () => {
      runtimeState.keys.clear();
      draggingRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Mouse camera orbit (Pointer Lock + seamless drag fallback) + wheel zoom
  useEffect(() => {
    const onPointerLockChange = () => {
      runtimeState.pointerLocked = document.pointerLockElement === containerRef.current;
    };

    const onMouseMove = (e: MouseEvent) => {
      const store = useGameStore.getState();
      if (store.phase !== 'playing' || store.mapOpen || store.phoneOpen || store.settingsOpen) return;

      const sens = store.settings.mouseSensitivity;
      const ySign = store.settings.invertY ? -1 : 1;

      if (runtimeState.pointerLocked || draggingRef.current) {
        runtimeState.cameraYaw -= e.movementX * sens;
        runtimeState.cameraPitch = clamp(
          runtimeState.cameraPitch + e.movementY * sens * ySign,
          -0.45,
          1.2,
        );
      }
    };

    const onMouseUp = () => {
      draggingRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      const store = useGameStore.getState();
      if (store.phase !== 'playing' || store.mapOpen || store.phoneOpen || store.settingsOpen) return;
      runtimeState.cameraDistance = clamp(runtimeState.cameraDistance + e.deltaY * 0.008, 3.2, 13.5);
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, []);

  const handleViewportMouseDown = (e: React.MouseEvent) => {
    const store = useGameStore.getState();
    if (store.phase !== 'playing' || store.mapOpen || store.phoneOpen || store.settingsOpen) return;
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;

    audioManager.unlock();
    draggingRef.current = true;
    // Left-click gently requests pointer lock; catch Promise rejection cleanly in iframes/webviews!
    if (e.button === 0 && !runtimeState.pointerLocked && containerRef.current?.requestPointerLock) {
      try {
        const res = containerRef.current.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock unsupported in this context; mouse-drag orbit handles camera cleanly.
          });
        }
      } catch {
        // Fallback drag stays active
      }
    }
  };

  return (
    <ErrorBoundary>
      <div
        ref={containerRef}
        onMouseDown={handleViewportMouseDown}
        className="relative w-full h-full bg-[#c5d8e8] overflow-hidden"
      >
        <Canvas
          shadows="soft"
          dpr={preset.dpr}
          camera={{ fov: 56, near: 0.15, far: preset.drawDistance, position: [0, 18, 42] }}
          gl={{
            antialias: graphics !== 'low',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.04,
            powerPreference: 'high-performance',
          }}
        >
          <DayNightSystem />
          <CascadedShadows />
          <RealTimeReflections />
          <WeatherSystem />
          <WorldBridge />

          <Suspense fallback={<SceneLoadingFallback />}>
            <Physics gravity={[0, -9.81, 0]} timeStep="vary">
              <OsmCityScene />
              <PlayerController />
              <VehicleManager />
            </Physics>
            <PedestrianAI />
            <TrafficAI />
            <PoliceAI />
            <MissionManager />
          </Suspense>

          {graphics !== 'low' && <PostProcessingPipeline />}
        </Canvas>

        {/* UI Layers */}
        <HUD />
        <MobileControls />
        <FullMap />
        <PhoneOverlay />
        <MainMenu />
        <PauseMenu />
        <SettingsPanel />
        <ControlsOverlay />
        <CreditsModal />
      </div>
    </ErrorBoundary>
  );
};

export default App;
