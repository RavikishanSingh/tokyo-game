import React, { Suspense, useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { useRapier } from '@react-three/rapier';
import * as THREE from 'three';
import { CharacterMesh } from './CharacterMesh';
import { RealHumanMesh } from './RealHumanMesh';
import { runtimeState, isKeyDown } from '../core/GameEngine';
import { useGameStore } from '../../store/useGameStore';
import type { MovementState } from '../../types/game';
import { clamp, damp, lerpAngle } from '../../utils/math';
import { getWaterSurfaceHeight, getFloorHeightInBay, isNearShoreExit, isOverWater } from '../world/WaterSystem';
import { getDistrictAt } from '../world/DistrictManager';
import { getChunkCoord } from '../world/ChunkManager';
import { audioManager } from '../audio/AudioManager';
import { WORLD_MAX_X, WORLD_MAX_Z, WORLD_MIN_X, WORLD_MIN_Z } from '../core/GameConfig';

export const PlayerController: React.FC = () => {
  const rigidBodyRef = useRef<RapierRigidBody>(null);
  const meshGroupRef = useRef<THREE.Group>(null);
  const flashlightRef = useRef<THREE.SpotLight>(null);
  const flashlightTargetRef = useRef<THREE.Object3D>(new THREE.Object3D());

  const { camera, scene } = useThree();
  const { world, rapier } = useRapier();

  const movementStateRef = useRef<MovementState>('idle');
  const speedRef = useRef(0);
  const lastGroundYRef = useRef(0.14);
  const wasInAirRef = useRef(false);
  const footstepTimerRef = useRef(0);
  const hudSyncTimerRef = useRef(0);
  const waterTimeRef = useRef(0);
  const camPosRef = useRef(new THREE.Vector3(8, 5, 12));
  const lookAtRef = useRef(new THREE.Vector3(2, 1.5, 4));

  const phase = useGameStore((s) => s.phase);
  const activeVehicleId = useGameStore((s) => s.activeVehicleId);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const keybinds = useGameStore((s) => s.settings.keybinds);
  const mapOpen = useGameStore((s) => s.mapOpen);
  const phoneOpen = useGameStore((s) => s.phoneOpen);
  const settingsOpen = useGameStore((s) => s.settingsOpen);

  useEffect(() => {
    const target = flashlightTargetRef.current;
    scene.add(target);
    return () => {
      scene.remove(target);
    };
  }, [scene]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    waterTimeRef.current += dt;

    // Cinematic aerial drone orbit over REAL Shibuya Scramble Crossing & skyline!
    if (phase === 'menu') {
      const t = waterTimeRef.current * 0.1;
      const radius = 66;
      const cx = 2 + Math.sin(t) * radius;
      const cz = 1 + Math.cos(t) * radius;
      camera.position.set(cx, 52 + Math.sin(t * 2) * 5, cz);
      camera.lookAt(2, 12, 1);
      if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 55) {
        camera.fov = 55;
        camera.updateProjectionMatrix();
      }
      return;
    }

    const rb = rigidBodyRef.current;
    if (!rb) return;

    // Handle explicit teleport ONLY when on foot (prevents stale activeVehicleId closure snapping player back onto car roof!)
    if (!runtimeState.activeVehicleId && runtimeState.pendingPlayerTeleport) {
      const tp = runtimeState.pendingPlayerTeleport;
      rb.setTranslation({ x: tp.x, y: tp.y, z: tp.z }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (tp.yaw !== undefined) runtimeState.playerYaw = tp.yaw;
      runtimeState.playerPos = { x: tp.x, y: tp.y, z: tp.z };
      runtimeState.pendingPlayerTeleport = null;
    }

    // Consume mobile camera drag
    if (runtimeState.mobile.cameraDragX || runtimeState.mobile.cameraDragY) {
      runtimeState.cameraYaw -= runtimeState.mobile.cameraDragX * 0.006;
      runtimeState.cameraPitch = clamp(
        runtimeState.cameraPitch + runtimeState.mobile.cameraDragY * 0.005,
        -0.35,
        1.15,
      );
      runtimeState.mobile.cameraDragX = 0;
      runtimeState.mobile.cameraDragY = 0;
    }

    const gameplayActive = phase === 'playing' && !mapOpen && !phoneOpen && !settingsOpen;

    // Keep capsule softly clear above car when driving (read live runtimeState.activeVehicleId, NOT stale React state!)
    if (runtimeState.activeVehicleId) {
      const v = runtimeState.vehicles[runtimeState.activeVehicleId];
      if (v) {
        rb.setTranslation({ x: v.x, y: v.y + 3.2, z: v.z }, false);
        rb.setLinvel({ x: 0, y: 0, z: 0 }, false);
        runtimeState.playerPos = { x: v.x, y: v.y + 0.8, z: v.z };
        runtimeState.playerYaw = v.yaw;
        runtimeState.inWater = v.inWater;
        runtimeState.isUnderwater = false;
        runtimeState.movementState = 'driving';
        movementStateRef.current = 'driving';
      }
      if (meshGroupRef.current) meshGroupRef.current.visible = false;
      if (flashlightRef.current) flashlightRef.current.intensity = 0;
    } else {
      if (meshGroupRef.current) meshGroupRef.current.visible = cameraMode !== 'first_person';

      const t = rb.translation();
      const vel = rb.linvel();

      // World boundary gentle clamp
      const clampedX = clamp(t.x, WORLD_MIN_X, WORLD_MAX_X);
      const clampedZ = clamp(t.z, WORLD_MIN_Z, WORLD_MAX_Z);
      if (clampedX !== t.x || clampedZ !== t.z) {
        rb.setTranslation({ x: clampedX, y: t.y, z: clampedZ }, true);
      }

      // Ground check via Rapier downward ray from capsule center
      const ray = new rapier.Ray({ x: clampedX, y: t.y + 0.15, z: clampedZ }, { x: 0, y: -1, z: 0 });
      const hit = world.castRay(ray, 1.35, true, undefined, undefined, undefined, rb);
      const grounded = !!hit && hit.timeOfImpact <= 1.25;

      // Water detection
      const waterY = getWaterSurfaceHeight(clampedX, clampedZ, waterTimeRef.current);
      const overBay = isOverWater(clampedX, clampedZ);
      const feetY = t.y - 0.9;
      const headY = t.y + 0.65;
      const inWater = overBay && feetY < waterY - 0.15;
      const underwater = overBay && headY < waterY - 0.08;

      runtimeState.inWater = inWater;
      runtimeState.isUnderwater = underwater;
      runtimeState.isGrounded = grounded;

      // Movement inputs
      let inputFwd = 0;
      let inputRight = 0;
      let sprinting = false;
      let jumping = false;
      let crouching = false;

      if (gameplayActive) {
        if (isKeyDown(keybinds.forward) || isKeyDown('ArrowUp')) inputFwd += 1;
        if (isKeyDown(keybinds.backward) || isKeyDown('ArrowDown')) inputFwd -= 1;
        if (isKeyDown(keybinds.right) || isKeyDown('ArrowRight')) inputRight += 1;
        if (isKeyDown(keybinds.left) || isKeyDown('ArrowLeft')) inputRight -= 1;

        inputFwd += runtimeState.mobile.moveY;
        inputRight += runtimeState.mobile.moveX;

        sprinting =
          isKeyDown(keybinds.sprint) || isKeyDown('ShiftRight') || runtimeState.mobile.sprint;
        jumping = isKeyDown(keybinds.jump) || runtimeState.mobile.jump;
        crouching = isKeyDown(keybinds.crouch) || runtimeState.mobile.crouch;
      }

      const inputLen = Math.hypot(inputFwd, inputRight);
      if (inputLen > 1) {
        inputFwd /= inputLen;
        inputRight /= inputLen;
      }

      // Compute camera-relative horizontal basis vectors
      const fwdX = -Math.sin(runtimeState.cameraYaw);
      const fwdZ = -Math.cos(runtimeState.cameraYaw);
      const rightX = Math.cos(runtimeState.cameraYaw);
      const rightZ = -Math.sin(runtimeState.cameraYaw);

      const wishX = fwdX * inputFwd + rightX * inputRight;
      const wishZ = fwdZ * inputFwd + rightZ * inputRight;

      let nextMovement: MovementState = 'idle';

      if (inWater) {
        // Swimming & Diving mode!
        rb.setGravityScale(0.0, true);
        const swimSpeed = sprinting && runtimeState.stamina > 4 ? 7.8 : 4.8;
        const floorY = getFloorHeightInBay(clampedX, clampedZ);

        let targetVy = 0;
        if (jumping) {
          // Near shoreline/ladder exit? Boost gracefully up onto deck/beach!
          if (isNearShoreExit(clampedX, clampedZ) && t.y >= waterY - 1.1) {
            targetVy = 7.4;
          } else {
            targetVy = 3.8;
          }
        } else if (crouching) {
          targetVy = -3.4;
        } else if (!underwater && t.y < waterY - 0.1) {
          // Natural buoyancy gently floats chest at surface!
          targetVy = clamp((waterY - 0.1 - t.y) * 5.0, -2.5, 2.8);
        } else if (underwater) {
          // Very mild positive buoyancy underwater so diving feels controlled
          targetVy = 0.25;
        }

        // Prevent sinking below seabed floor
        if (t.y - 0.7 < floorY && targetVy < 0) targetVy = 0;

        const targetVx = wishX * swimSpeed;
        const targetVz = wishZ * swimSpeed;
        rb.setLinvel(
          {
            x: damp(vel.x, targetVx, 7.5, dt),
            y: damp(vel.y, targetVy, 8.0, dt),
            z: damp(vel.z, targetVz, 7.5, dt),
          },
          true,
        );

        nextMovement = underwater ? 'dive' : 'swim';
        // Oxygen mechanics
        if (underwater) {
          runtimeState.oxygen = Math.max(0, runtimeState.oxygen - 7.5 * dt);
          if (runtimeState.oxygen <= 0) {
            runtimeState.health = Math.max(10, runtimeState.health - 9 * dt);
          }
        } else {
          runtimeState.oxygen = Math.min(100, runtimeState.oxygen + 28 * dt);
        }

        if (inputLen > 0.1) {
          const targetYaw = Math.atan2(wishX, wishZ);
          runtimeState.playerYaw = lerpAngle(runtimeState.playerYaw, targetYaw, 10 * dt);
          if (sprinting) runtimeState.stamina = Math.max(0, runtimeState.stamina - 10 * dt);
          else runtimeState.stamina = Math.min(100, runtimeState.stamina + 8 * dt);
        } else {
          runtimeState.stamina = Math.min(100, runtimeState.stamina + 14 * dt);
        }
      } else {
        // Normal Ground & Air movement!
        rb.setGravityScale(2.1, true);
        runtimeState.oxygen = Math.min(100, runtimeState.oxygen + 35 * dt);

        // Fall damage tracking
        if (grounded) {
          if (wasInAirRef.current && lastGroundYRef.current - t.y > 7.5) {
            const dmg = Math.min(45, (lastGroundYRef.current - t.y - 7.5) * 4.2);
            runtimeState.health = Math.max(10, runtimeState.health - dmg);
            audioManager.playImpact(0.6);
          }
          lastGroundYRef.current = t.y;
          wasInAirRef.current = false;
        } else {
          wasInAirRef.current = true;
        }

        const canSprint = sprinting && runtimeState.stamina > 2 && !crouching;
        const moveSpeed = crouching ? 3.2 : canSprint ? 11.4 : inputLen > 0.8 ? 6.6 : 4.2;
        const targetVx = wishX * moveSpeed;
        const targetVz = wishZ * moveSpeed;

        let nextVy = vel.y;
        if (jumping && grounded) {
          nextVy = 8.4;
          runtimeState.stamina = Math.max(0, runtimeState.stamina - 6);
          audioManager.playFootstep(false, 0.45);
        }

        const accelLambda = grounded ? 14 : 4.5;
        rb.setLinvel(
          {
            x: damp(vel.x, targetVx, accelLambda, dt),
            y: nextVy,
            z: damp(vel.z, targetVz, accelLambda, dt),
          },
          true,
        );

        const horizSpeed = Math.hypot(vel.x, vel.z);
        speedRef.current = horizSpeed;

        if (!grounded) {
          nextMovement = vel.y > 0.2 ? 'jump' : 'fall';
        } else if (crouching) {
          nextMovement = 'crouch';
        } else if (horizSpeed > 8.2) {
          nextMovement = 'sprint';
          runtimeState.stamina = Math.max(0, runtimeState.stamina - 16 * dt);
        } else if (horizSpeed > 5.0) {
          nextMovement = 'jog';
        } else if (horizSpeed > 0.35) {
          nextMovement = 'walk';
        } else {
          nextMovement = 'idle';
        }

        if (!canSprint) {
          runtimeState.stamina = Math.min(100, runtimeState.stamina + (horizSpeed < 1 ? 22 : 12) * dt);
        }

        // Character rotation smoothly follows wish direction (or camera in first-person)
        if (cameraMode === 'first_person') {
          runtimeState.playerYaw = runtimeState.cameraYaw + Math.PI;
        } else if (inputLen > 0.1) {
          const targetYaw = Math.atan2(wishX, wishZ);
          runtimeState.playerYaw = lerpAngle(runtimeState.playerYaw, targetYaw, 14 * dt);
        }

        // Footstep SFX
        if (grounded && horizSpeed > 1.2) {
          footstepTimerRef.current -= dt;
          if (footstepTimerRef.current <= 0) {
            audioManager.playFootstep(false, canSprint ? 0.4 : 0.25);
            footstepTimerRef.current = canSprint ? 0.27 : 0.42;
          }
        }
      }

      if (inWater && Math.hypot(vel.x, vel.z) > 1.0) {
        footstepTimerRef.current -= dt;
        if (footstepTimerRef.current <= 0) {
          audioManager.playFootstep(true, 0.35);
          footstepTimerRef.current = 0.55;
        }
      }

      movementStateRef.current = nextMovement;
      runtimeState.movementState = nextMovement;
      runtimeState.playerPos = { x: clampedX, y: t.y, z: clampedZ };
      runtimeState.playerVel = { x: vel.x, y: vel.y, z: vel.z };

      // Sync visual mesh transform
      if (meshGroupRef.current) {
        meshGroupRef.current.position.set(clampedX, t.y - 0.9, clampedZ);
        meshGroupRef.current.rotation.y = runtimeState.playerYaw;
      }

      // Third-person collision-aware / First-person camera!
      if (cameraMode === 'first_person') {
        const eyeY = t.y + (crouching ? 0.2 : 0.62);
        const lookDist = 10;
        const lx = clampedX - Math.sin(runtimeState.cameraYaw) * Math.cos(runtimeState.cameraPitch) * lookDist;
        const ly = eyeY - Math.sin(runtimeState.cameraPitch) * lookDist;
        const lz = clampedZ - Math.cos(runtimeState.cameraYaw) * Math.cos(runtimeState.cameraPitch) * lookDist;
        camera.position.set(clampedX, eyeY, clampedZ);
        camera.lookAt(lx, ly, lz);
      } else {
        const anchorY = t.y + (inWater ? 0.3 : 1.0);
        const dist = clamp(runtimeState.cameraDistance, 3.2, 13.5);
        const cosP = Math.cos(runtimeState.cameraPitch);
        const offX = Math.sin(runtimeState.cameraYaw) * cosP * dist;
        const offY = Math.sin(runtimeState.cameraPitch) * dist + 1.25;
        const offZ = Math.cos(runtimeState.cameraYaw) * cosP * dist;

        // Camera collision raycast to avoid clipping through skyscrapers!
        const dirLen = Math.hypot(offX, offY, offZ);
        const camRay = new rapier.Ray(
          { x: clampedX, y: anchorY, z: clampedZ },
          { x: offX / dirLen, y: offY / dirLen, z: offZ / dirLen },
        );
        const camHit = world.castRay(camRay, dirLen, true, undefined, undefined, undefined, rb);
        const safeFactor = camHit ? Math.max(0.28, (camHit.timeOfImpact - 0.45) / dirLen) : 1.0;

        const targetCamX = clampedX + offX * safeFactor;
        const targetCamY = Math.max(
          inWater ? getFloorHeightInBay(clampedX, clampedZ) + 0.6 : 0.65,
          anchorY + offY * safeFactor,
        );
        const targetCamZ = clampedZ + offZ * safeFactor;

        camPosRef.current.set(
          damp(camPosRef.current.x, targetCamX, 14, dt),
          damp(camPosRef.current.y, targetCamY, 14, dt),
          damp(camPosRef.current.z, targetCamZ, 14, dt),
        );
        lookAtRef.current.set(
          damp(lookAtRef.current.x, clampedX, 18, dt),
          damp(lookAtRef.current.y, anchorY, 18, dt),
          damp(lookAtRef.current.z, clampedZ, 18, dt),
        );

        camera.position.copy(camPosRef.current);
        camera.lookAt(lookAtRef.current);
      }

      // Dynamic sprint FOV boost
      if (camera instanceof THREE.PerspectiveCamera) {
        const targetFov = nextMovement === 'sprint' ? 68 : inWater ? 62 : 60;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = damp(camera.fov, targetFov, 7, dt);
          camera.updateProjectionMatrix();
        }
      }

      // Flashlight attachment
      if (flashlightRef.current) {
        flashlightRef.current.position.set(clampedX, t.y + 0.7, clampedZ);
        flashlightRef.current.intensity = runtimeState.flashlightOn ? 45 : 0;
        flashlightTargetRef.current.position.set(
          clampedX - Math.sin(runtimeState.cameraYaw) * 16,
          t.y - Math.sin(runtimeState.cameraPitch) * 10,
          clampedZ - Math.cos(runtimeState.cameraYaw) * 16,
        );
        flashlightRef.current.target = flashlightTargetRef.current;
      }

      runtimeState.cameraPos = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    }

    // Track district & chunk + throttled audio filter + HUD sync (~10Hz)
    runtimeState.activeChunk = getChunkCoord(runtimeState.playerPos.x, runtimeState.playerPos.z);
    audioManager.setUnderwaterFilter(runtimeState.isUnderwater);

    hudSyncTimerRef.current += dt;
    if (hudSyncTimerRef.current >= 0.1) {
      hudSyncTimerRef.current = 0;
      const store = useGameStore.getState();
      const distMeta = getDistrictAt(runtimeState.playerPos.x, runtimeState.playerPos.z);
      if (store.currentDistrict !== distMeta.id) {
        store.setCurrentDistrict(distMeta.id);
        store.pushToast(distMeta.name, 'cyan', distMeta.jpName);
      }
      const veh = runtimeState.activeVehicleId ? runtimeState.vehicles[runtimeState.activeVehicleId] : null;
      store.syncHudSnapshot({
        health: Math.round(runtimeState.health),
        stamina: Math.round(runtimeState.stamina),
        oxygen: Math.round(runtimeState.oxygen),
        movementState: runtimeState.movementState,
        inWater: runtimeState.inWater,
        isUnderwater: runtimeState.isUnderwater,
        speedKmh: veh ? Math.round(veh.speedKmh) : 0,
        gear: veh ? veh.gear : 0,
        vehicleHealth: veh ? Math.round(veh.health) : 100,
        vehicleFuel: veh ? Math.round(veh.fuel) : 100,
        isDrifting: veh ? veh.isDrifting : false,
        headlightsOn: veh ? veh.headlightsOn : false,
        flashlightOn: runtimeState.flashlightOn,
        displayTimeMinutes: runtimeState.timeMinutes,
      });
    }
  });

  return (
    <>
      <RigidBody
        ref={rigidBodyRef}
        position={[2, 1.2, 4]}
        colliders={false}
        enabledRotations={[false, false, false]}
        linearDamping={0.4}
        mass={1.0}
        ccd
      >
        <CapsuleCollider args={[0.52, 0.38]} />
      </RigidBody>

      <group ref={meshGroupRef}>
        <Suspense
          fallback={
            <CharacterMesh
              movementStateRef={movementStateRef}
              speedRef={speedRef}
              jacketColor="#243447"
              accentColor="#e2e8f0"
              hairColor="#1c1917"
              pantsColor="#334155"
              isPlayer
            />
          }
        >
          <RealHumanMesh movementStateRef={movementStateRef} tintColor="#253447" />
        </Suspense>
      </group>

      <spotLight
        ref={flashlightRef}
        angle={0.48}
        penumbra={0.6}
        distance={38}
        intensity={0}
        color="#e0f7ff"
      />
    </>
  );
};
