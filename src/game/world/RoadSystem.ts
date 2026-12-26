import type { Vec3 } from '../../types/game';

/**
 * Japanese left-side road loop waypoints (clockwise around inner & outer avenues).
 * In Three.js right-handed Y-up:
 *   Heading +Z (south) -> left lane is +X side
 *   Heading -Z (north) -> left lane is -X side
 *   Heading +X (east)  -> left lane is -Z side
 *   Heading -X (west)  -> left lane is +Z side
 */
export interface TrafficLoop {
  id: string;
  points: Vec3[];
  speedMs: number;
}

const L = 3.2; // Left-hand lane offset from road center

export const TRAFFIC_LOOPS: TrafficLoop[] = [
  // Inner Core Loop A (Clockwise on left lanes — Shibuya -> Ginza -> Akihabara -> Shinjuku -> Bayfront)
  {
    id: 'loop_outer_cw',
    speedMs: 11.5,
    points: [
      { x: 100 - L, y: 0.0, z: 80 - L }, // East road bottom facing North (-Z -> left is -X = 96.8)
      { x: 100 - L, y: 0.0, z: -100 + L }, // Turn West onto Akihabara Ave (+Z side = -96.8)
      { x: -100 + L, y: 0.0, z: -100 + L }, // Turn South onto Shinjuku West Ave (+X side = -96.8)
      { x: -100 + L, y: 0.0, z: 80 - L }, // Turn East onto Bayfront Promenade (-Z side = 76.8)
    ],
  },
  // Outer Loop B (Counter-clockwise on opposite left lanes!)
  {
    id: 'loop_outer_ccw',
    speedMs: 10.5,
    points: [
      { x: -100 - L, y: 0.0, z: 80 + L }, // West road going North (-X side)
      { x: -100 - L, y: 0.0, z: -100 - L }, // Turn East onto Akihabara Ave (-Z side)
      { x: 100 + L, y: 0.0, z: -100 - L }, // Turn South onto Ginza Blvd (+X side)
      { x: 100 + L, y: 0.0, z: 80 + L }, // Turn West onto Bayfront Promenade (+Z side)
    ],
  },
  // Shibuya Central North-South Cross Loop
  {
    id: 'loop_central_ns',
    speedMs: 10.0,
    points: [
      { x: 0 - L, y: 0.0, z: 76 }, // Central Ave going North (-X left lane)
      { x: 0 - L, y: 0.0, z: -96.8 }, // Turn West on Akihabara Ave
      { x: -96.8, y: 0.0, z: -96.8 }, // Wait: let's keep right-hand turning cleanly on left lanes:
      { x: -96.8, y: 0.0, z: 76.8 }, // Go South down Shinjuku West Ave (+X left lane)
    ],
  },
  // Real Shibuya verified open road loop fallback
  {
    id: 'loop_real_shibuya',
    speedMs: 11.0,
    points: [
      { x: 2, y: 0, z: 1 },
      { x: 25, y: 0, z: -181 },
      { x: 159, y: 0, z: -41 },
      { x: 293, y: 0, z: 141 },
      { x: -8, y: 0, z: 171 },
      { x: -274, y: 0, z: 66 },
      { x: -134, y: 0, z: -26 },
    ],
  },
];

// Clean up loop_central_ew to strictly follow Japanese left-hand lane on every edge:
TRAFFIC_LOOPS[3].points = [
  { x: -96.8, y: 0.0, z: 0 - L }, // Going East (+X) along Main St: left is -Z (-3.2)
  { x: 100 + L, y: 0.0, z: 0 - L }, // Turn South (+Z) down Ginza Blvd: left is +X (103.2)
  { x: 100 + L, y: 0.0, z: 80 + L }, // Turn West (-X) along Bayfront: left is +Z (83.2)
  { x: -96.8, y: 0.0, z: 80 + L }, // Turn North (-Z) up Shinjuku? Keep exact:
];
// Ensure West edge goes North on -100 - L:
TRAFFIC_LOOPS[3].points[0] = { x: -100 - L, y: 0.0, z: 0 - L };
TRAFFIC_LOOPS[3].points[3] = { x: -100 - L, y: 0.0, z: 80 + L };

export type SignalColor = 'green' | 'yellow' | 'red';

/**
 * Traffic light phases for Shibuya Scramble & city intersections:
 *   0: NS green / EW red      (10s)
 *   1: NS yellow / EW red     (2.5s)
 *   2: EW green / NS red      (10s)
 *   3: EW yellow / NS red     (2.5s)
 *   4: ALL-RED SCRAMBLE WALK! (8s) — Pedestrians cross diagonally!
 */
export function advanceTrafficPhase(
  currentPhase: number,
  timer: number,
  dt: number,
): { phase: number; timer: number } {
  const durations = [10, 2.5, 10, 2.5, 8];
  let nextTimer = timer + dt;
  let nextPhase = currentPhase;
  if (nextTimer >= durations[currentPhase]) {
    nextTimer -= durations[currentPhase];
    nextPhase = (currentPhase + 1) % 5;
  }
  return { phase: nextPhase, timer: nextTimer };
}

export function getTrafficSignalColor(phase: number, axis: 'ns' | 'ew'): SignalColor {
  if (axis === 'ns') {
    if (phase === 0) return 'green';
    if (phase === 1) return 'yellow';
    return 'red';
  }
  if (phase === 2) return 'green';
  if (phase === 3) return 'yellow';
  return 'red';
}

export function isPedestrianScrambleGreen(phase: number): boolean {
  return phase === 4;
}
