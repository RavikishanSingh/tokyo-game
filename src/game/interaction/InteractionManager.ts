import { runtimeState } from '../core/GameEngine';
import { MISSION_NPCS, SHOPS } from '../world/WorldData';
import { VEHICLE_SPECS } from '../vehicles/VehicleConfigs';
import { MISSIONS } from '../missions/MissionDefinitions';
import { useGameStore } from '../../store/useGameStore';
import { dist2D } from '../../utils/math';
import { audioManager } from '../audio/AudioManager';
import { purchaseApartment } from '../economy/EconomyManager';
import type { InteractionTarget } from '../../types/game';

export function findClosestInteraction(): InteractionTarget | null {
  const store = useGameStore.getState();
  if (store.phase !== 'playing' || runtimeState.activeVehicleId) return null;

  const px = runtimeState.playerPos.x;
  const pz = runtimeState.playerPos.z;
  let best: InteractionTarget | null = null;

  // 1. Check nearby drivable vehicles
  for (const v of Object.values(runtimeState.vehicles)) {
    if (v.inWater) continue;
    const d = dist2D(px, pz, v.x, v.z);
    if (d < 4.6 && (!best || d < best.distance)) {
      const spec = VEHICLE_SPECS[v.specId];
      best = {
        id: `veh_${v.id}`,
        kind: 'vehicle',
        label: `Enter ${spec?.name ?? 'Vehicle'}`,
        sublabel: spec?.jpName,
        position: { x: v.x, y: v.y, z: v.z },
        distance: d,
        vehicleId: v.id,
      };
    }
  }

  // 2. Check Mission NPCs
  for (const npc of MISSION_NPCS) {
    const d = dist2D(px, pz, npc.x, npc.z);
    if (d < 4.0 && (!best || d < best.distance)) {
      const availableMission = MISSIONS.find(
        (m) =>
          npc.missionIds.includes(m.id) &&
          !store.completedMissionIds.includes(m.id) &&
          store.activeMission?.id !== m.id,
      );
      best = {
        id: `npc_${npc.id}`,
        kind: 'npc',
        label: availableMission ? `Talk to ${npc.name}` : `Chat with ${npc.name}`,
        sublabel: availableMission ? `Mission: ${availableMission.title}` : npc.jpRole,
        position: { x: npc.x, y: npc.y, z: npc.z },
        distance: d,
        npcId: npc.id,
        missionId: availableMission?.id,
      };
    }
  }

  // 3. Check Shops, Vending Machines, Garage, Safehouse
  for (const shop of SHOPS) {
    const d = dist2D(px, pz, shop.x, shop.z);
    if (d < 4.2 && (!best || d < best.distance)) {
      let label = shop.name;
      let sublabel = shop.jpName;
      if (shop.kind === 'vending' || shop.kind === 'shop') {
        label = `Buy ${shop.itemName ?? 'Snack'}`;
        sublabel = `${shop.name} · ¥${(shop.cost ?? 0).toLocaleString()}`;
      } else if (shop.kind === 'garage') {
        label = 'Open Kurogane Garage';
        sublabel = 'Buy, summon & repair vehicles';
      } else if (shop.kind === 'safehouse') {
        const owned = store.ownedApartments.includes(shop.id);
        label = owned ? 'Rest & Save at Safehouse' : `Buy ${shop.name}`;
        sublabel = owned ? 'Full Heal + Stamina' : `¥${(shop.cost ?? 0).toLocaleString()}`;
      }
      best = {
        id: `shop_${shop.id}`,
        kind: shop.kind,
        label,
        sublabel,
        cost: shop.cost,
        position: { x: shop.x, y: shop.y, z: shop.z },
        distance: d,
        shopId: shop.id,
      };
    }
  }

  return best;
}

export function executeInteraction(target: InteractionTarget): void {
  const store = useGameStore.getState();

  if (target.kind === 'vehicle' && target.vehicleId) {
    const v = runtimeState.vehicles[target.vehicleId];
    if (!v) return;
    const spec = VEHICLE_SPECS[v.specId];
    store.setActiveVehicle(v.id, spec?.name ?? 'Vehicle');
    store.pushToast(spec?.name ?? 'Vehicle', 'cyan', '[WASD] Drive · [Space] Drift · [F] Exit · [V] Cockpit');
    audioManager.playChime('ui');
    return;
  }

  if (target.kind === 'npc' && target.npcId) {
    const npc = MISSION_NPCS.find((n) => n.id === target.npcId);
    if (!npc) return;
    if (target.missionId && !store.activeMission) {
      const m = MISSIONS.find((x) => x.id === target.missionId);
      if (m) {
        store.acceptMission(m.id, m.timeLimitSeconds);
        audioManager.playChime('mission');
        store.pushToast(`Mission Started: ${m.title}`, 'amber', m.checkpoints[0].label);
        return;
      }
    }
    audioManager.playChime('ui');
    store.pushToast(npc.name, 'cyan', npc.greeting);
    if (store.activeMission) {
      store.togglePhone(true, 'missions');
    }
    return;
  }

  if ((target.kind === 'shop' || target.kind === 'vending') && target.shopId) {
    const shop = SHOPS.find((s) => s.id === target.shopId);
    if (!shop) return;
    if (!store.spendYen(shop.cost ?? 0)) return;
    store.addItem({
      id: shop.itemId ?? 'snack',
      name: shop.itemName ?? 'Tokyo Snack',
      jpName: shop.jpName,
      category: shop.kind === 'vending' ? 'drink' : 'food',
      quantity: 1,
      description: `Restores ${shop.healAmount ?? 25} HP & ${shop.staminaAmount ?? 50} Stamina.`,
      healAmount: shop.healAmount,
      staminaAmount: shop.staminaAmount,
      value: shop.cost ?? 200,
    });
    audioManager.playChime('coin');
    store.pushToast(`Bought ${shop.itemName}`, 'green', 'Added to Inventory [Tab]');
    return;
  }

  if (target.kind === 'garage') {
    store.togglePhone(true, 'garage');
    audioManager.playChime('ui');
    return;
  }

  if (target.kind === 'safehouse' && target.shopId) {
    const shop = SHOPS.find((s) => s.id === target.shopId);
    if (shop) {
      purchaseApartment(shop.id, shop.name, shop.cost ?? 120000);
    }
  }
}

export function exitCurrentVehicle(): void {
  const store = useGameStore.getState();
  const vid = runtimeState.activeVehicleId;
  if (!vid) return;
  const v = runtimeState.vehicles[vid];
  if (v) {
    // Exit generously 3.2m clear of the door on Japanese left curbside so player NEVER lands on the roof!
    const exitX = v.x + Math.cos(v.yaw) * 3.2;
    const exitZ = v.z - Math.sin(v.yaw) * 3.2;
    const exitY = Math.max(0.95, v.y + 0.35);
    runtimeState.pendingPlayerTeleport = { x: exitX, y: exitY, z: exitZ, yaw: v.yaw };
    runtimeState.playerPos = { x: exitX, y: exitY, z: exitZ };
  }
  store.setActiveVehicle(null);
  audioManager.updateEngine(0, 0, false, false);
}
