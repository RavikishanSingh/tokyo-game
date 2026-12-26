import React, { useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { INITIAL_WORLD_VEHICLES } from '../world/WorldData';
import { VehicleController } from './VehicleController';
import { runtimeState } from '../core/GameEngine';

interface SpawnedVeh {
  id: string;
  specId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

let customVehCount = 1;

export const VehicleManager: React.FC = () => {
  const [vehicles, setVehicles] = useState<SpawnedVeh[]>(() =>
    INITIAL_WORLD_VEHICLES.map((v) => ({ ...v })),
  );

  useFrame(() => {
    if (runtimeState.pendingVehicleSpawnRequest) {
      const req = runtimeState.pendingVehicleSpawnRequest;
      runtimeState.pendingVehicleSpawnRequest = null;
      const newId = `veh_garage_${customVehCount++}`;
      setVehicles((prev) => [
        ...prev.slice(-8), // keep total active physics vehicles clean & performant
        { id: newId, specId: req.specId, x: req.x, y: req.y, z: req.z, yaw: req.yaw },
      ]);
    }
  });

  return (
    <group name="drivable_vehicles">
      {vehicles.map((v) => (
        <VehicleController
          key={v.id}
          id={v.id}
          specId={v.specId}
          spawnX={v.x}
          spawnY={v.y}
          spawnZ={v.z}
          spawnYaw={v.yaw}
        />
      ))}
    </group>
  );
};
