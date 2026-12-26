import { create } from 'zustand';
import type {
  ActiveMissionState,
  CameraMode,
  DistrictId,
  GamePhase,
  GameSettings,
  InteractionTarget,
  InventoryItem,
  MovementState,
  SaveDataV1,
  ToastMessage,
  Vec3,
  WeatherType,
} from '../types/game';
import { DEFAULT_SETTINGS } from '../game/core/GameConfig';
import { runtimeState } from '../game/core/GameEngine';

let toastCounter = 1;

export interface GameStoreState {
  phase: GamePhase;
  cameraMode: CameraMode;
  mapOpen: boolean;
  phoneOpen: boolean;
  phoneTab: 'inventory' | 'missions' | 'garage';
  settingsOpen: boolean;
  controlsOpen: boolean;
  creditsOpen: boolean;
  hasSavedGame: boolean;
  audioUnlocked: boolean;

  // Player & HUD snapshot (throttled updates ~10Hz)
  currentDistrict: DistrictId;
  health: number;
  stamina: number;
  oxygen: number;
  movementState: MovementState;
  inWater: boolean;
  isUnderwater: boolean;
  activeVehicleId: string | null;
  activeVehicleName: string;
  speedKmh: number;
  gear: number;
  vehicleHealth: number;
  vehicleFuel: number;
  isDrifting: boolean;
  headlightsOn: boolean;
  flashlightOn: boolean;
  wantedLevel: number;
  wantedSearching: boolean;

  // World
  weather: WeatherType;
  displayTimeMinutes: number;
  customWaypoint: Vec3 | null;

  // Economy & Inventory
  yen: number;
  ownedVehicles: string[];
  ownedApartments: string[];
  inventory: InventoryItem[];

  // Missions
  completedMissionIds: string[];
  activeMission: ActiveMissionState | null;
  missionDistance: number;

  // Interaction
  interactionTarget: InteractionTarget | null;

  // Toasts
  toasts: ToastMessage[];

  // Settings
  settings: GameSettings;

  // Actions
  setPhase: (phase: GamePhase) => void;
  toggleMap: (open?: boolean) => void;
  togglePhone: (open?: boolean, tab?: 'inventory' | 'missions' | 'garage') => void;
  setSettingsOpen: (open: boolean) => void;
  setControlsOpen: (open: boolean) => void;
  setCreditsOpen: (open: boolean) => void;
  setHasSavedGame: (has: boolean) => void;
  setAudioUnlocked: (unlocked: boolean) => void;
  toggleCameraMode: () => void;
  setWeather: (weather: WeatherType) => void;
  setTimeMinutes: (minutes: number) => void;
  setCustomWaypoint: (wp: Vec3 | null) => void;
  setInteractionTarget: (target: InteractionTarget | null) => void;
  setActiveVehicle: (id: string | null, name?: string) => void;
  setCurrentDistrict: (id: DistrictId) => void;
  setWantedLevel: (level: number, searching?: boolean) => void;
  addWantedHeat: (deltaStars: number) => void;

  // Economy
  addYen: (amount: number) => void;
  spendYen: (amount: number) => boolean;
  addOwnedVehicle: (specId: string) => void;
  addOwnedApartment: (aptId: string) => void;
  addItem: (item: InventoryItem) => void;
  useItem: (itemId: string) => void;

  // Missions
  acceptMission: (missionId: string, timeLimit?: number) => void;
  updateActiveMission: (partial: Partial<ActiveMissionState>) => void;
  completeMission: (missionId: string, rewardYen: number, title: string) => void;
  failMission: (reason: string) => void;
  abandonMission: () => void;
  setMissionDistance: (dist: number) => void;

  // HUD snapshot sync
  syncHudSnapshot: (snap: {
    health: number;
    stamina: number;
    oxygen: number;
    movementState: MovementState;
    inWater: boolean;
    isUnderwater: boolean;
    speedKmh: number;
    gear: number;
    vehicleHealth: number;
    vehicleFuel: number;
    isDrifting: boolean;
    headlightsOn: boolean;
    flashlightOn: boolean;
    displayTimeMinutes: number;
  }) => void;

  // Toasts
  pushToast: (text: string, accent?: ToastMessage['accent'], subtext?: string) => void;
  dismissToast: (id: number) => void;

  // Settings
  updateSettings: (partial: Partial<GameSettings>) => void;
  updateKeybind: (action: keyof GameSettings['keybinds'], code: string) => void;

  // Save/Load
  buildSaveData: (slot: number) => SaveDataV1;
  applySaveData: (save: SaveDataV1) => void;
  resetNewGame: () => void;
}

const STARTING_INVENTORY: InventoryItem[] = [
  {
    id: 'onigiri',
    name: 'Salmon Onigiri',
    jpName: '鮭おにぎり',
    category: 'food',
    quantity: 2,
    description: 'Convenience store classic. Restores 35 HP.',
    healAmount: 35,
    value: 220,
  },
  {
    id: 'boss_coffee',
    name: 'Tokyo Canned Coffee',
    jpName: '缶コーヒー',
    category: 'drink',
    quantity: 2,
    description: 'Hot vending machine brew. Restores 60 Stamina & 10 HP.',
    healAmount: 10,
    staminaAmount: 60,
    value: 160,
  },
];

export const useGameStore = create<GameStoreState>((set, get) => ({
  phase: 'menu',
  cameraMode: 'third_person',
  mapOpen: false,
  phoneOpen: false,
  phoneTab: 'missions',
  settingsOpen: false,
  controlsOpen: false,
  creditsOpen: false,
  hasSavedGame: false,
  audioUnlocked: false,

  currentDistrict: 'shibuya',
  health: 100,
  stamina: 100,
  oxygen: 100,
  movementState: 'idle',
  inWater: false,
  isUnderwater: false,
  activeVehicleId: null,
  activeVehicleName: '',
  speedKmh: 0,
  gear: 0,
  vehicleHealth: 100,
  vehicleFuel: 100,
  isDrifting: false,
  headlightsOn: true,
  flashlightOn: false,
  wantedLevel: 0,
  wantedSearching: false,

  weather: 'clear',
  displayTimeMinutes: 14 * 60 + 15,
  customWaypoint: null,

  yen: 100000,
  ownedVehicles: ['kurogane_gtr'],
  ownedApartments: [],
  inventory: STARTING_INVENTORY.map((i) => ({ ...i })),

  completedMissionIds: [],
  activeMission: null,
  missionDistance: 0,

  interactionTarget: null,
  toasts: [],
  settings: { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_SETTINGS.keybinds } },

  setPhase: (phase) => {
    if (phase !== 'playing' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      phase,
      ...(phase === 'playing'
        ? { mapOpen: false, phoneOpen: false, settingsOpen: false, controlsOpen: false, creditsOpen: false }
        : {}),
    });
  },

  toggleMap: (open) => {
    const next = open !== undefined ? open : !get().mapOpen;
    if (next && document.pointerLockElement) document.exitPointerLock?.();
    set({ mapOpen: next, ...(next ? { phoneOpen: false, settingsOpen: false } : {}) });
  },

  togglePhone: (open, tab) => {
    const cur = get();
    const next = open !== undefined ? open : !cur.phoneOpen;
    if (next && document.pointerLockElement) document.exitPointerLock?.();
    set({
      phoneOpen: next,
      phoneTab: tab ?? cur.phoneTab,
      ...(next ? { mapOpen: false, settingsOpen: false } : {}),
    });
  },

  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setControlsOpen: (open) => set({ controlsOpen: open }),
  setCreditsOpen: (open) => set({ creditsOpen: open }),
  setHasSavedGame: (has) => set({ hasSavedGame: has }),
  setAudioUnlocked: (unlocked) => set({ audioUnlocked: unlocked }),

  toggleCameraMode: () => {
    const next: CameraMode = get().cameraMode === 'third_person' ? 'first_person' : 'third_person';
    set({ cameraMode: next });
    get().pushToast(next === 'first_person' ? 'Camera: First-Person' : 'Camera: Third-Person', 'cyan');
  },

  setWeather: (weather) => set({ weather }),

  setTimeMinutes: (minutes) => {
    const norm = ((minutes % 1440) + 1440) % 1440;
    runtimeState.timeMinutes = norm;
    set({ displayTimeMinutes: norm });
  },

  setCustomWaypoint: (wp) => set({ customWaypoint: wp }),
  setInteractionTarget: (target) => set({ interactionTarget: target }),

  setActiveVehicle: (id, name = '') => {
    runtimeState.activeVehicleId = id;
    set({ activeVehicleId: id, activeVehicleName: name });
  },

  setCurrentDistrict: (id) => {
    if (get().currentDistrict !== id) {
      set({ currentDistrict: id });
    }
  },

  setWantedLevel: (level, searching = false) => {
    const clamped = Math.max(0, Math.min(5, Math.floor(level)));
    set({ wantedLevel: clamped, wantedSearching: clamped > 0 ? searching : false });
  },

  addWantedHeat: (deltaStars) => {
    if (get().settings.peacefulMode) return;
    const prev = get().wantedLevel;
    const next = Math.max(0, Math.min(5, prev + deltaStars));
    runtimeState.wantedDecayTimer = 22;
    runtimeState.policeAlertPos = { ...runtimeState.playerPos };
    if (next > prev) {
      get().pushToast(`WANTED LEVEL ★${next}`, 'pink', 'Tokyo MPD alerted — evade pursuit');
    }
    set({ wantedLevel: next, wantedSearching: false });
  },

  addYen: (amount) => set((s) => ({ yen: Math.max(0, s.yen + Math.round(amount)) })),

  spendYen: (amount) => {
    const rounded = Math.round(amount);
    if (get().yen < rounded) {
      get().pushToast('Insufficient Funds', 'pink', `Need ¥${rounded.toLocaleString()}`);
      return false;
    }
    set((s) => ({ yen: s.yen - rounded }));
    return true;
  },

  addOwnedVehicle: (specId) =>
    set((s) => ({
      ownedVehicles: s.ownedVehicles.includes(specId) ? s.ownedVehicles : [...s.ownedVehicles, specId],
    })),

  addOwnedApartment: (aptId) =>
    set((s) => ({
      ownedApartments: s.ownedApartments.includes(aptId) ? s.ownedApartments : [...s.ownedApartments, aptId],
    })),

  addItem: (item) =>
    set((s) => {
      const existing = s.inventory.find((i) => i.id === item.id);
      if (existing) {
        return {
          inventory: s.inventory.map((i) =>
            i.id === item.id ? { ...i, quantity: i.quantity + item.quantity } : i,
          ),
        };
      }
      return { inventory: [...s.inventory, item] };
    }),

  useItem: (itemId) => {
    const item = get().inventory.find((i) => i.id === itemId);
    if (!item || item.quantity <= 0) return;
    if (item.healAmount) {
      runtimeState.health = Math.min(100, runtimeState.health + item.healAmount);
    }
    if (item.staminaAmount) {
      runtimeState.stamina = Math.min(100, runtimeState.stamina + item.staminaAmount);
    }
    set((s) => ({
      health: runtimeState.health,
      stamina: runtimeState.stamina,
      inventory: s.inventory
        .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0),
    }));
    get().pushToast(`Used ${item.name}`, 'green', item.healAmount ? `+${item.healAmount} HP` : undefined);
  },

  acceptMission: (missionId, timeLimit) => {
    set({
      activeMission: {
        id: missionId,
        checkpointIndex: 0,
        collectedIds: [],
        timeRemaining: timeLimit,
        startedAt: Date.now(),
      },
      missionDistance: 0,
    });
  },

  updateActiveMission: (partial) =>
    set((s) => ({
      activeMission: s.activeMission ? { ...s.activeMission, ...partial } : null,
    })),

  completeMission: (missionId, rewardYen, title) => {
    set((s) => ({
      completedMissionIds: s.completedMissionIds.includes(missionId)
        ? s.completedMissionIds
        : [...s.completedMissionIds, missionId],
      activeMission: null,
      missionDistance: 0,
      yen: s.yen + Math.round(rewardYen),
    }));
    get().pushToast(`MISSION COMPLETE: ${title}`, 'amber', `+¥${Math.round(rewardYen).toLocaleString()}`);
  },

  failMission: (reason) => {
    set({ activeMission: null, missionDistance: 0 });
    get().pushToast('MISSION FAILED', 'pink', reason);
  },

  abandonMission: () => {
    set({ activeMission: null, missionDistance: 0 });
    get().pushToast('Mission Abandoned', 'amber');
  },

  setMissionDistance: (dist) => set({ missionDistance: dist }),

  syncHudSnapshot: (snap) => set(snap),

  pushToast: (text, accent = 'cyan', subtext) => {
    const id = toastCounter++;
    set((s) => ({
      toasts: [...s.toasts.slice(-3), { id, text, accent, subtext }],
    }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 3400);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  updateSettings: (partial) =>
    set((s) => {
      const next = { ...s.settings, ...partial };
      if (partial.peacefulMode && s.wantedLevel > 0) {
        return { settings: next, wantedLevel: 0, wantedSearching: false };
      }
      return { settings: next };
    }),

  updateKeybind: (action, code) =>
    set((s) => ({
      settings: {
        ...s.settings,
        keybinds: { ...s.settings.keybinds, [action]: code },
      },
    })),

  buildSaveData: (slot) => {
    const s = get();
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      slot,
      player: {
        x: runtimeState.playerPos.x,
        y: Math.max(0.5, runtimeState.playerPos.y),
        z: runtimeState.playerPos.z,
        yaw: runtimeState.playerYaw,
        health: runtimeState.health,
        stamina: runtimeState.stamina,
      },
      economy: {
        yen: s.yen,
        ownedVehicles: [...s.ownedVehicles],
        ownedApartments: [...s.ownedApartments],
        inventory: s.inventory.map((i) => ({ ...i })),
      },
      missions: {
        completedIds: [...s.completedMissionIds],
        active: s.activeMission ? { ...s.activeMission } : null,
      },
      world: {
        timeMinutes: runtimeState.timeMinutes,
        weather: s.weather,
      },
      settings: {
        ...s.settings,
        keybinds: { ...s.settings.keybinds },
      },
    };
  },

  applySaveData: (save) => {
    runtimeState.pendingPlayerTeleport = {
      x: save.player.x,
      y: Math.max(0.6, save.player.y),
      z: save.player.z,
      yaw: save.player.yaw,
    };
    runtimeState.health = save.player.health;
    runtimeState.stamina = save.player.stamina;
    runtimeState.oxygen = 100;
    runtimeState.activeVehicleId = null;
    runtimeState.timeMinutes = save.world.timeMinutes;

    set({
      phase: 'playing',
      mapOpen: false,
      phoneOpen: false,
      settingsOpen: false,
      activeVehicleId: null,
      activeVehicleName: '',
      health: save.player.health,
      stamina: save.player.stamina,
      oxygen: 100,
      yen: save.economy.yen,
      ownedVehicles: save.economy.ownedVehicles,
      ownedApartments: save.economy.ownedApartments,
      inventory: save.economy.inventory,
      completedMissionIds: save.missions.completedIds,
      activeMission: save.missions.active,
      weather: save.world.weather,
      displayTimeMinutes: save.world.timeMinutes,
      settings: {
        ...DEFAULT_SETTINGS,
        ...save.settings,
        keybinds: { ...DEFAULT_SETTINGS.keybinds, ...(save.settings?.keybinds ?? {}) },
      },
      wantedLevel: 0,
      wantedSearching: false,
    });
    get().pushToast('Save Loaded', 'cyan', `Welcome back to Tokyo`);
  },

  resetNewGame: () => {
    runtimeState.pendingPlayerTeleport = { x: 2, y: 1.2, z: 4, yaw: -Math.PI * 0.5 };
    runtimeState.health = 100;
    runtimeState.stamina = 100;
    runtimeState.oxygen = 100;
    runtimeState.activeVehicleId = null;
    runtimeState.timeMinutes = 14 * 60 + 15;
    runtimeState.cameraYaw = 0.9;
    runtimeState.cameraPitch = 0.24;

    set({
      phase: 'playing',
      cameraMode: 'third_person',
      mapOpen: false,
      phoneOpen: false,
      settingsOpen: false,
      controlsOpen: false,
      creditsOpen: false,
      activeVehicleId: null,
      activeVehicleName: '',
      health: 100,
      stamina: 100,
      oxygen: 100,
      yen: 100000,
      ownedVehicles: ['kurogane_gtr'],
      ownedApartments: [],
      inventory: STARTING_INVENTORY.map((i) => ({ ...i })),
      completedMissionIds: [],
      activeMission: null,
      missionDistance: 0,
      customWaypoint: null,
      wantedLevel: 0,
      wantedSearching: false,
      weather: 'clear',
      displayTimeMinutes: 14 * 60 + 15,
      currentDistrict: 'shibuya',
    });
    get().pushToast('TOKYO', 'cyan', 'Shibuya Crossing · Meet Kenji near the station');
  },
}));
