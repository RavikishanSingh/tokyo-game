import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { getMissionById } from './MissionDefinitions';
import { runtimeState } from '../core/GameEngine';
import { dist3D } from '../../utils/math';
import { audioManager } from '../audio/AudioManager';
import { VEHICLE_SPECS } from '../vehicles/VehicleConfigs';

export const MissionManager: React.FC = () => {
  const activeMission = useGameStore((s) => s.activeMission);
  const timerAccum = useRef(0);
  const beaconRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  const missionDef = activeMission ? getMissionById(activeMission.id) : undefined;
  const activeCheckpoint =
    missionDef && activeMission
      ? missionDef.checkpoints[activeMission.checkpointIndex]
      : undefined;

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    if (beaconRef.current) {
      beaconRef.current.position.y =
        (activeCheckpoint?.y ?? 0) + (activeCheckpoint?.isUnderwater ? Math.sin(t * 2.5) * 0.25 : 0);
      beaconRef.current.rotation.y = t * 1.4;
    }
    if (ringRef.current) {
      const s = 1 + Math.sin(t * 3.2) * 0.08;
      ringRef.current.scale.set(s, s, 1);
    }

    if (!activeMission || !missionDef || !activeCheckpoint) return;
    if (useGameStore.getState().phase !== 'playing') return;

    const p = runtimeState.playerPos;
    const d = dist3D(p.x, p.y, p.z, activeCheckpoint.x, activeCheckpoint.y, activeCheckpoint.z);

    // Update timer & distance HUD at ~5Hz
    timerAccum.current += dt;
    if (timerAccum.current >= 0.2) {
      timerAccum.current = 0;
      const store = useGameStore.getState();
      store.setMissionDistance(Math.round(d));
      if (activeMission.timeRemaining !== undefined) {
        const nextRemaining = Math.max(0, activeMission.timeRemaining - 0.2);
        store.updateActiveMission({ timeRemaining: nextRemaining });
        if (nextRemaining <= 0) {
          store.failMission('Time Expired!');
          audioManager.playImpact(0.7);
          return;
        }
      }
    }

    // Check checkpoint completion!
    if (d <= activeCheckpoint.radius) {
      const store = useGameStore.getState();
      const nextIdx = activeMission.checkpointIndex + 1;
      if (nextIdx >= missionDef.checkpoints.length) {
        let bonus = 0;
        if (missionDef.taxiBonus && runtimeState.activeVehicleId) {
          const specId = runtimeState.vehicles[runtimeState.activeVehicleId]?.specId;
          if (specId && VEHICLE_SPECS[specId]?.vehicleClass === 'taxi') {
            bonus = 15000;
            store.pushToast('Taxi Class Bonus!', 'amber', '+¥15,000 extra fare');
          }
        }
        store.completeMission(missionDef.id, missionDef.rewardYen + bonus, missionDef.title);
        audioManager.playChime('mission');
      } else {
        store.updateActiveMission({ checkpointIndex: nextIdx });
        audioManager.playChime('coin');
        store.pushToast(
          `Checkpoint Cleared`,
          'cyan',
          `Next: ${missionDef.checkpoints[nextIdx].label}`,
        );
      }
    }
  });

  if (!activeCheckpoint) return null;

  const color = activeCheckpoint.isUnderwater ? '#38bdf8' : '#fbbf24';

  return (
    <group
      ref={beaconRef}
      position={[activeCheckpoint.x, activeCheckpoint.y, activeCheckpoint.z]}
    >
      {/* Glowing vertical sky beam (visible across Tokyo!) */}
      <mesh position={[0, activeCheckpoint.isUnderwater ? 6 : 24, 0]}>
        <cylinderGeometry args={[0.45, 1.35, activeCheckpoint.isUnderwater ? 12 : 48, 16, 1, true]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {/* Pulsing ground/water ring */}
      <mesh ref={ringRef} position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[activeCheckpoint.radius * 0.42, activeCheckpoint.radius * 0.52, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* Floating diamond objective core */}
      <mesh position={[0, activeCheckpoint.isUnderwater ? 0.4 : 2.1, 0]}>
        <octahedronGeometry args={[0.85, 0]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <pointLight position={[0, 1.5, 0]} intensity={14} distance={18} color={color} />
    </group>
  );
};
