import { create } from 'zustand';
import { HudSnapshot } from '../game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'loading',
  loadingProgress: 0,
  loadingLabel: 'Initializing WebGPU Engine...',
  backend: 'WebGPU',
  fps: 60,
  speedKmh: 0,
  rpm: 950,
  redlineRpm: 7600,
  gear: 1,
  manualMode: false,
  nitro: 1,
  nitroActive: false,
  isDrifting: false,
  handbrake: false,
  headlightsOn: true,
  damage: 0,
  turnSignal: 0,
  reversing: false,
  inTunnel: false,
  autoWeather: false,
  roadWetness: 0.88,
  windSpeed: 5.2,
  carId: 'kitsune_gtr',
  carColor: '#0e52c2',
  weatherId: 'light_rain',
  cameraMode: 'chase_near',
  graphicsPreset: 'high',
  muted: false,
  district: 'SHIBUYA SCRAMBLE',
  hiDistrict: 'शिबुया क्रॉसिंग',
  headingDeg: 0,
  playerX: 0,
  playerZ: 42,
  playerY: 0,
  totalScore: 0,
  comboPoints: 0,
  comboMult: 1,
  comboLabel: '',
  comboTimer: 0,
  speedTrapFlash: null,
  activeRace: null,
  nearbyEvent: null,
  lastRaceResult: null,
};

interface GameStoreState {
  hud: HudSnapshot;
  showControls: boolean;
  setHud: (partial: Partial<HudSnapshot>) => void;
  toggleControls: () => void;
}

export const useGameStore = create<GameStoreState>((set) => ({
  hud: INITIAL_HUD,
  showControls: false,
  setHud: (partial) => set((state) => ({ hud: { ...state.hud, ...partial } })),
  toggleControls: () => set((state) => ({ showControls: !state.showControls })),
}));
