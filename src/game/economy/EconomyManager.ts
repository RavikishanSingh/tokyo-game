import { useGameStore } from '../../store/useGameStore';
import { VEHICLE_SPECS } from '../vehicles/VehicleConfigs';
import { runtimeState } from '../core/GameEngine';
import { audioManager } from '../audio/AudioManager';

export function purchaseVehicle(specId: string): boolean {
  const spec = VEHICLE_SPECS[specId];
  if (!spec) return false;
  const store = useGameStore.getState();
  if (store.ownedVehicles.includes(specId)) {
    summonVehicle(specId);
    return true;
  }
  if (!store.spendYen(spec.price)) return false;
  store.addOwnedVehicle(specId);
  audioManager.playChime('coin');
  store.pushToast(`Purchased ${spec.name}`, 'amber', spec.jpName);
  summonVehicle(specId);
  return true;
}

export function summonVehicle(specId: string): void {
  const spec = VEHICLE_SPECS[specId];
  if (!spec) return;
  const px = runtimeState.playerPos.x;
  const pz = runtimeState.playerPos.z;
  const yaw = runtimeState.playerYaw;
  runtimeState.pendingVehicleSpawnRequest = {
    specId,
    x: px + Math.sin(yaw + Math.PI / 2) * 4.5,
    y: 0.9,
    z: pz + Math.cos(yaw + Math.PI / 2) * 4.5,
    yaw,
  };
  useGameStore.getState().pushToast(`${spec.name} Delivered`, 'cyan', 'Look beside you!');
  audioManager.playChime('ui');
}

export function repairCurrentVehicle(): boolean {
  const store = useGameStore.getState();
  const vid = runtimeState.activeVehicleId;
  if (!vid || !runtimeState.vehicles[vid]) {
    store.pushToast('No Active Vehicle', 'pink', 'Enter a vehicle first');
    return false;
  }
  if (!store.spendYen(2500)) return false;
  runtimeState.vehicles[vid].health = 100;
  runtimeState.vehicles[vid].fuel = 100;
  audioManager.playChime('coin');
  store.pushToast('Vehicle Restored & Refueled', 'green', '-¥2,500');
  return true;
}

export function purchaseApartment(aptId: string, name: string, cost: number): boolean {
  const store = useGameStore.getState();
  if (store.ownedApartments.includes(aptId)) {
    runtimeState.health = 100;
    runtimeState.stamina = 100;
    store.pushToast(`Rested at ${name}`, 'green', 'HP & Stamina restored');
    audioManager.playChime('mission');
    return true;
  }
  if (!store.spendYen(cost)) return false;
  store.addOwnedApartment(aptId);
  audioManager.playChime('mission');
  store.pushToast(`Safehouse Acquired: ${name}`, 'amber', 'Rest here anytime to heal!');
  return true;
}
