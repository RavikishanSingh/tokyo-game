import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { VehicleMesh } from './VehicleMesh';
import { RealCarMesh } from './RealCarMesh';
import { VEHICLE_SPECS } from './VehicleConfigs';
import { runtimeState, isKeyDown, consumeJustPressed } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';
import { clamp, damp, lerpAngle } from '../../utils/math';
import { audioManager } from '../audio/AudioManager';
import { isOverWater } from '../world/WaterSystem';
import { WORLD_MAX_X, WORLD_MAX_Z, WORLD_MIN_X, WORLD_MIN_Z } from '../core/GameConfig';

interface VehicleControllerProps {
  id: string;
  specId: string;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  spawnYaw: number;
}

export const VehicleController: React.FC<VehicleControllerProps> = ({
  id,
  specId,
  spawnX,
  spawnY,
  spawnZ,
  spawnYaw,
}) => {
  const spec = VEHICLE_SPECS[specId] ?? VEHICLE_SPECS.kurogane_gtr;
  const rbRef = useRef<RapierRigidBody>(null);
  const visualRef = useRef<THREE.Group>(null);
  const headlightLeftRef = useRef<THREE.SpotLight>(null);
  const headlightTargetRef = useRef<THREE.Object3D>(new THREE.Object3D());
  const { camera, scene } = useThree();

  const [meshState, setMeshState] = useState({
    headlightsOn: true,
    braking: false,
    reversing: false,
    steerVisual: 0,
    wheelSpin: 0,
    pitchVisual: 0,
    rollVisual: 0,
  });

  const yawRef = useRef(spawnYaw);
  const forwardSpeedRef = useRef(0);
  const lateralSpeedRef = useRef(0);
  const wheelSpinRef = useRef(0);
  const steerRef = useRef(0);
  const pitchRef = useRef(0);
  const rollRef = useRef(0);
  const headlightsRef = useRef(false);
  const healthRef = useRef(100);
  const fuelRef = useRef(100);
  const chaseCamRef = useRef(new THREE.Vector3(spawnX, spawnY + 4, spawnZ - 8));
  const lastSyncRef = useRef(0);
  const sirenRef = useRef(0);
  const quatHelper = useRef(new THREE.Quaternion());
  const eulerHelper = useRef(new THREE.Euler(0, spawnYaw, 0));

  const phase = useGameStore((s) => s.phase);
  const activeVehicleId = useGameStore((s) => s.activeVehicleId);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const mapOpen = useGameStore((s) => s.mapOpen);
  const phoneOpen = useGameStore((s) => s.phoneOpen);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const keybinds = useGameStore((s) => s.settings.keybinds);
  const isActive = activeVehicleId === id;

  useEffect(() => {
    runtimeState.vehicles[id] = {
      id,
      specId,
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      yaw: spawnYaw,
      pitch: 0,
      roll: 0,
      speedMs: 0,
      speedKmh: 0,
      gear: 0,
      rpm: 900,
      health: 100,
      fuel: 100,
      headlightsOn: true,
      isDrifting: false,
      steerVisual: 0,
      wheelSpin: 0,
      inWater: false,
      occupied: false,
      spawnX,
      spawnY,
      spawnZ,
      spawnYaw,
    };
    const tgt = headlightTargetRef.current;
    scene.add(tgt);
    return () => {
      scene.remove(tgt);
      delete runtimeState.vehicles[id];
    };
  }, [id, specId, spawnX, spawnY, spawnZ, spawnYaw, scene]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const rb = rbRef.current;
    if (!rb) return;
    sirenRef.current += dt;

    // Handle reset upright shortcut
    if (runtimeState.pendingVehicleResetId === id) {
      rb.setTranslation({ x: spawnX, y: spawnY + 0.5, z: spawnZ }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      yawRef.current = spawnYaw;
      forwardSpeedRef.current = 0;
      lateralSpeedRef.current = 0;
      healthRef.current = 100;
      fuelRef.current = 100;
      runtimeState.pendingVehicleResetId = null;
    }

    const t = rb.translation();
    const vel = rb.linvel();
    const clampedX = clamp(t.x, WORLD_MIN_X + 2, WORLD_MAX_X - 2);
    const clampedZ = clamp(t.z, WORLD_MIN_Z + 2, WORLD_MAX_Z - 2);
    if (clampedX !== t.x || clampedZ !== t.z) {
      rb.setTranslation({ x: clampedX, y: t.y, z: clampedZ }, true);
    }

    const inWater = isOverWater(clampedX, clampedZ) && t.y < -0.2;
    const canControl = isActive && phase === 'playing' && !mapOpen && !phoneOpen && !settingsOpen;

    let throttle = 0;
    let steerInput = 0;
    let handbrake = false;

    if (canControl) {
      if (isKeyDown(keybinds.forward) || isKeyDown('ArrowUp')) throttle += 1;
      if (isKeyDown(keybinds.backward) || isKeyDown('ArrowDown')) throttle -= 1;
      if (isKeyDown(keybinds.left) || isKeyDown('ArrowLeft')) steerInput += 1;
      if (isKeyDown(keybinds.right) || isKeyDown('ArrowRight')) steerInput -= 1;

      throttle += runtimeState.mobile.moveY;
      steerInput -= runtimeState.mobile.moveX;
      handbrake = isKeyDown(keybinds.jump) || runtimeState.mobile.jump;

      if (consumeJustPressed(keybinds.headlights)) {
        headlightsRef.current = !headlightsRef.current;
      }
      if (consumeJustPressed(keybinds.horn)) {
        audioManager.playHorn();
      }
      if (consumeJustPressed(keybinds.resetVehicle)) {
        const curT = rb.translation();
        rb.setTranslation({ x: curT.x, y: curT.y + 1.2, z: curT.z }, true);
        forwardSpeedRef.current *= 0.2;
        lateralSpeedRef.current = 0;
      }
    }

    throttle = clamp(throttle, -1, 1);
    steerInput = clamp(steerInput, -1, 1);

    // Steering angle ramps smoothly & scales gently with speed
    const maxSpeedMs = spec.maxSpeedKmh / 3.6;
    const speedRatio = clamp(Math.abs(forwardSpeedRef.current) / maxSpeedMs, 0, 1);
    const speedSteerScale = 1 - speedRatio * 0.42;
    steerRef.current = damp(steerRef.current, steerInput * spec.steerAngle * speedSteerScale, 10, dt);

    // Compute forward & right vectors from yaw (car front faces +Z in local space!)
    const fwdX = Math.sin(yawRef.current);
    const fwdZ = Math.cos(yawRef.current);
    const rightX = Math.cos(yawRef.current);
    const rightZ = -Math.sin(yawRef.current);

    // Project actual physics velocity (preserves wall bounce & collisions!)
    const actualFwd = vel.x * fwdX + vel.z * fwdZ;
    const actualLat = vel.x * rightX + vel.z * rightZ;

    // Detect sudden collision impact!
    const prevSpeed = Math.abs(forwardSpeedRef.current);
    if (prevSpeed > 10 && Math.abs(actualFwd) < prevSpeed * 0.55) {
      const impactIntensity = clamp((prevSpeed - Math.abs(actualFwd)) / 24, 0.2, 1);
      if (Date.now() - runtimeState.lastImpactTime > 450) {
        runtimeState.lastImpactTime = Date.now();
        healthRef.current = Math.max(15, healthRef.current - impactIntensity * 12);
        audioManager.playImpact(impactIntensity);
        if (isActive && impactIntensity > 0.6) {
          useGameStore.getState().addWantedHeat(1);
        }
      }
    }

    forwardSpeedRef.current = actualFwd;
    lateralSpeedRef.current = actualLat;

    let isDrifting = false;
    let braking = false;
    let reversing = false;

    if (inWater) {
      // Water drag slows car quickly and floats/ejects safely
      forwardSpeedRef.current = damp(forwardSpeedRef.current, 0, 4.5, dt);
      lateralSpeedRef.current = damp(lateralSpeedRef.current, 0, 5.0, dt);
      if (isActive) {
        useGameStore.getState().pushToast('Vehicle Flooded — Exiting!', 'pink', 'Press F / Swim ashore');
        useGameStore.getState().setActiveVehicle(null);
        runtimeState.pendingPlayerTeleport = { x: clampedX, y: 1.2, z: clampedZ };
      }
    } else if (isActive) {
      if (throttle > 0.05) {
        if (forwardSpeedRef.current < -0.6) {
          braking = true;
          forwardSpeedRef.current += spec.brakeForce * dt;
        } else {
          forwardSpeedRef.current += spec.acceleration * throttle * dt;
          fuelRef.current = Math.max(0, fuelRef.current - 0.14 * dt);
        }
      } else if (throttle < -0.05) {
        if (forwardSpeedRef.current > 0.8) {
          braking = true;
          forwardSpeedRef.current -= spec.brakeForce * dt;
        } else {
          reversing = true;
          forwardSpeedRef.current -= spec.acceleration * 0.55 * (-throttle) * dt;
        }
      } else {
        // Rolling resistance drag
        forwardSpeedRef.current = damp(forwardSpeedRef.current, 0, 1.35, dt);
      }

      if (handbrake) {
        braking = true;
        forwardSpeedRef.current = damp(forwardSpeedRef.current, 0, 2.8, dt);
      }

      forwardSpeedRef.current = clamp(forwardSpeedRef.current, -maxSpeedMs * 0.35, maxSpeedMs);

      // Steering yaw integration when moving
      const moveFactor = clamp(Math.abs(forwardSpeedRef.current) / 5.5, 0, 1);
      const dirSign = forwardSpeedRef.current >= -0.2 ? 1 : -1;
      const driftTurnBoost = handbrake ? 1.48 : 1.0;
      const weatherGrip = useGameStore.getState().weather === 'heavy_rain' ? 0.82 : 1.0;

      yawRef.current += steerRef.current * moveFactor * dirSign * 2.55 * driftTurnBoost * dt;

      // Lateral grip / drifting feel!
      const latGrip = handbrake ? 2.4 : 8.5 * weatherGrip;
      lateralSpeedRef.current = damp(lateralSpeedRef.current, 0, latGrip, dt);
      isDrifting =
        Math.abs(forwardSpeedRef.current) > 8 && (handbrake || Math.abs(lateralSpeedRef.current) > 2.6);

      // Recompute world velocity from new heading + preserved lateral slip!
      const nFwdX = Math.sin(yawRef.current);
      const nFwdZ = Math.cos(yawRef.current);
      const nRightX = Math.cos(yawRef.current);
      const nRightZ = -Math.sin(yawRef.current);

      const finalVx = nFwdX * forwardSpeedRef.current + nRightX * lateralSpeedRef.current;
      const finalVz = nFwdZ * forwardSpeedRef.current + nRightZ * lateralSpeedRef.current;

      rb.setLinvel({ x: finalVx, y: Math.min(vel.y, 1.5), z: finalVz }, true);

      // Audio synthesizer engine + drift screech!
      const speedKmh = Math.abs(forwardSpeedRef.current) * 3.6;
      const gear = speedKmh < 1 ? 0 : Math.min(6, Math.ceil(speedKmh / 32));
      const rpm = 950 + ((speedKmh % 34) / 34) * 5600 + (Math.abs(throttle) > 0.1 ? 800 : 0);
      audioManager.updateEngine(speedKmh, throttle, isDrifting, true);

      // Visual suspension pitch & roll
      const targetPitch = braking ? 0.045 : throttle > 0 ? -0.025 : 0;
      const targetRoll = -steerInput * clamp(Math.abs(forwardSpeedRef.current) / 28, 0, 1) * 0.065;
      pitchRef.current = damp(pitchRef.current, targetPitch, 9, dt);
      rollRef.current = damp(rollRef.current, targetRoll, 9, dt);

      // Update camera!
      if (cameraMode === 'first_person') {
        // Right-hand-drive cockpit eye height right over steering wheel & hood!
        const seatOffsetX = -spec.width * 0.22;
        const seatY = clampedYOrDefault(t.y) + spec.height * 0.92;
        const seatFwd = -0.08;
        const cx = clampedX + nRightX * seatOffsetX + nFwdX * seatFwd;
        const cz = clampedZ + nRightZ * seatOffsetX + nFwdZ * seatFwd;
        camera.position.set(cx, seatY, cz);
        camera.lookAt(cx + nFwdX * 28, seatY - 0.45, cz + nFwdZ * 28);
      } else {
        const camDist = 7.8 + clamp(Math.abs(forwardSpeedRef.current) * 0.08, 0, 3.2);
        const targetCamX = clampedX - nFwdX * camDist + Math.sin(runtimeState.cameraYaw) * 0;
        const targetCamY = t.y + 3.25 + clamp(Math.abs(forwardSpeedRef.current) * 0.015, 0, 0.8);
        const targetCamZ = clampedZ - nFwdZ * camDist;

        chaseCamRef.current.set(
          damp(chaseCamRef.current.x, targetCamX, 8.5, dt),
          damp(chaseCamRef.current.y, targetCamY, 7.5, dt),
          damp(chaseCamRef.current.z, targetCamZ, 8.5, dt),
        );
        camera.position.copy(chaseCamRef.current);
        camera.lookAt(clampedX + nFwdX * 4.5, t.y + 1.15, clampedZ + nFwdZ * 4.5);
      }

      if (camera instanceof THREE.PerspectiveCamera) {
        const targetFov = clamp(62 + speedKmh * 0.095, 62, 82);
        if (Math.abs(camera.fov - targetFov) > 0.2) {
          camera.fov = damp(camera.fov, targetFov, 6, dt);
          camera.updateProjectionMatrix();
        }
      }

      // Sync shared runtime vehicle snapshot
      runtimeState.vehicles[id] = {
        ...runtimeState.vehicles[id],
        x: clampedX,
        y: t.y,
        z: clampedZ,
        yaw: yawRef.current,
        speedMs: forwardSpeedRef.current,
        speedKmh,
        gear: reversing ? -1 : gear,
        rpm,
        health: healthRef.current,
        fuel: fuelRef.current,
        headlightsOn: headlightsRef.current,
        isDrifting,
        occupied: true,
        inWater,
      };
    } else {
      // Parked vehicle naturally damps to rest
      forwardSpeedRef.current = damp(forwardSpeedRef.current, 0, 4.5, dt);
      lateralSpeedRef.current = damp(lateralSpeedRef.current, 0, 5.5, dt);
      rb.setLinvel({ x: vel.x * 0.88, y: Math.min(vel.y, 0.5), z: vel.z * 0.88 }, false);
      pitchRef.current = damp(pitchRef.current, 0, 8, dt);
      rollRef.current = damp(rollRef.current, 0, 8, dt);

      if (runtimeState.vehicles[id]) {
        runtimeState.vehicles[id].x = clampedX;
        runtimeState.vehicles[id].y = t.y;
        runtimeState.vehicles[id].z = clampedZ;
        runtimeState.vehicles[id].yaw = yawRef.current;
        runtimeState.vehicles[id].speedMs = 0;
        runtimeState.vehicles[id].speedKmh = 0;
        runtimeState.vehicles[id].occupied = false;
        runtimeState.vehicles[id].isDrifting = false;
      }
    }

    // Apply orientation cleanly to Rapier RigidBody & visual mesh
    eulerHelper.current.set(0, yawRef.current, 0);
    quatHelper.current.setFromEuler(eulerHelper.current);
    rb.setRotation(
      {
        x: quatHelper.current.x,
        y: quatHelper.current.y,
        z: quatHelper.current.z,
        w: quatHelper.current.w,
      },
      true,
    );

    wheelSpinRef.current += (forwardSpeedRef.current / Math.max(0.2, spec.wheelRadius)) * dt;

    if (visualRef.current) {
      // Lift car mesh cleanly by +0.09m above collider floor so tires kiss asphalt & Scramble decal!
      visualRef.current.position.set(clampedX, t.y - spec.height * 0.42 + 0.09, clampedZ);
      visualRef.current.rotation.y = yawRef.current;
    }

    // Real headlight spotlight beam when driven
    if (headlightLeftRef.current) {
      headlightLeftRef.current.intensity = isActive && headlightsRef.current ? 85 : 0;
      headlightLeftRef.current.position.set(
        clampedX + Math.sin(yawRef.current) * (spec.length * 0.52),
        t.y + 0.35,
        clampedZ + Math.cos(yawRef.current) * (spec.length * 0.52),
      );
      headlightTargetRef.current.position.set(
        clampedX + Math.sin(yawRef.current) * 28,
        t.y - 0.6,
        clampedZ + Math.cos(yawRef.current) * 28,
      );
      headlightLeftRef.current.target = headlightTargetRef.current;
    }

    // Throttled mesh visual prop updates (smooth wheels, brakes, headlights)
    lastSyncRef.current += dt;
    if (lastSyncRef.current >= (isActive ? 0.032 : 0.25)) {
      lastSyncRef.current = 0;
      setMeshState({
        headlightsOn: headlightsRef.current,
        braking,
        reversing,
        steerVisual: steerRef.current,
        wheelSpin: wheelSpinRef.current,
        pitchVisual: pitchRef.current,
        rollVisual: rollRef.current,
      });
    }
  });

  // Ensure engine audio quiets if player exits vehicle
  useEffect(() => {
    if (!isActive) {
      audioManager.updateEngine(0, 0, false, false);
    }
  }, [isActive]);

  return (
    <>
      <RigidBody
        ref={rbRef}
        position={[spawnX, spawnY, spawnZ]}
        rotation={[0, spawnYaw, 0]}
        colliders={false}
        enabledRotations={[false, true, false]}
        linearDamping={0.2}
        angularDamping={4.0}
        mass={spec.mass}
        ccd
      >
        <CuboidCollider args={[spec.width / 2, spec.height * 0.42, spec.length / 2]} />
      </RigidBody>

      <group ref={visualRef} userData={{ isActiveVehicle: isActive }}>
        <Suspense
          fallback={
            <VehicleMesh
              spec={spec}
              headlightsOn={meshState.headlightsOn}
              braking={meshState.braking}
              reversing={meshState.reversing}
              steerVisual={meshState.steerVisual}
              wheelSpin={meshState.wheelSpin}
              pitchVisual={meshState.pitchVisual}
              rollVisual={meshState.rollVisual}
              sirenActive={spec.hasPoliceBar && isActive}
              sirenPhase={sirenRef.current}
            />
          }
        >
          <RealCarMesh
            spec={spec}
            headlightsOn={meshState.headlightsOn}
            braking={meshState.braking}
            steerVisual={meshState.steerVisual}
            wheelSpin={meshState.wheelSpin}
            pitchVisual={meshState.pitchVisual}
            rollVisual={meshState.rollVisual}
            sirenActive={spec.hasPoliceBar && isActive}
            sirenPhase={sirenRef.current}
            showDriver={isActive && cameraMode !== 'first_person'}
          />
        </Suspense>
      </group>

      {isActive && (
        <spotLight
          ref={headlightLeftRef}
          angle={0.55}
          penumbra={0.55}
          distance={58}
          intensity={85}
          color="#e8f9ff"
        />
      )}
    </>
  );
};

function clampedYOrDefault(y: number): number {
  return Number.isFinite(y) ? y : 0.72;
}
