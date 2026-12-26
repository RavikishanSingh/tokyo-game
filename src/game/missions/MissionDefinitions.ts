import type { MissionDefinition } from '../../types/game';

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'm1_neon_arrival',
    title: 'Arrival in Shibuya',
    jpTitle: '渋谷スクランブル',
    type: 'story',
    giverNpcId: 'npc_kenji',
    description: 'Take the sports car from Shibuya Scramble Crossing past SHIBUYA 109 and out to Meiji Street.',
    rewardYen: 35000,
    checkpoints: [
      { id: 'c1', label: 'SHIBUYA 109 Front', x: -134, y: 0.5, z: -26, radius: 14 },
      { id: 'c2', label: 'Meiji-dori / Miyashita', x: 159, y: 0.5, z: -41, radius: 15 },
    ],
  },
  {
    id: 'm2_scramble_drift',
    title: 'Shibuya Circuit Run',
    jpTitle: '渋谷サーキット',
    type: 'driving',
    giverNpcId: 'npc_kenji',
    description: 'Loop through real Jingu-dori, Meiji Street, Roppongi Street, and Dogen-zaka before time runs out.',
    rewardYen: 60000,
    timeLimitSeconds: 110,
    requireVehicle: true,
    checkpoints: [
      { id: 'd1', label: 'Jingu-dori North', x: 25, y: 0.5, z: -181, radius: 15 },
      { id: 'd2', label: 'Meiji-dori East', x: 159, y: 0.5, z: -41, radius: 15 },
      { id: 'd3', label: 'Roppongi St / Police HQ', x: 293, y: 0.5, z: 141, radius: 16 },
      { id: 'd4', label: 'Shibuya Scramble Finish', x: 2, y: 0.5, z: 1, radius: 15 },
    ],
  },
  {
    id: 'm3_akiba_delivery',
    title: 'Udagawa Courier Drop',
    jpTitle: '宇田川クーリエ便',
    type: 'delivery',
    giverNpcId: 'npc_yuki',
    description: 'Rush an express parcel from Jingu-dori North down to Dogen-zaka West.',
    rewardYen: 50000,
    timeLimitSeconds: 95,
    checkpoints: [
      { id: 'a1', label: 'Collect Express Parcel', x: 25, y: 0.5, z: -180, radius: 12 },
      { id: 'a2', label: 'Dogen-zaka Drop-Off', x: -274, y: 0.5, z: 66, radius: 15 },
    ],
  },
  {
    id: 'm4_harbor_depths',
    title: 'Tokyo Bay Salvage',
    jpTitle: '東京湾サルベージ',
    type: 'diving',
    giverNpcId: 'npc_haruka',
    description: 'Head to Tokyo Bay Waterfront (south), swim along the pier, and dive underwater (C) for 3 beacons.',
    rewardYen: 75000,
    checkpoints: [
      { id: 'w1', label: 'Beacon Alpha (Underwater)', x: -8, y: -2.4, z: 546, radius: 7, isUnderwater: true },
      { id: 'w2', label: 'Beacon Beta (Pier Deep)', x: 8, y: -3.2, z: 562, radius: 7, isUnderwater: true },
      { id: 'w3', label: 'Beacon Gamma (Bay Floor)', x: -6, y: -3.6, z: 576, radius: 7, isUnderwater: true },
    ],
  },
  {
    id: 'm5_tokyo_fare',
    title: 'Tokyo Express Fare',
    jpTitle: '東京湾エクスプレス',
    type: 'taxi',
    giverNpcId: 'npc_takahashi',
    description: 'Pick up the VIP rider near Shibuya 109 and drive south to Tokyo Bay Waterfront. +¥15,000 bonus in a Taxi!',
    rewardYen: 45000,
    taxiBonus: true,
    checkpoints: [
      { id: 't1', label: 'Pickup at Shibuya 109', x: -134, y: 0.5, z: -26, radius: 14 },
      { id: 't2', label: 'Tokyo Bay Waterfront', x: 0, y: 0.5, z: 514, radius: 16 },
    ],
  },
];

export function getMissionById(id: string): MissionDefinition | undefined {
  return MISSIONS.find((m) => m.id === id);
}
