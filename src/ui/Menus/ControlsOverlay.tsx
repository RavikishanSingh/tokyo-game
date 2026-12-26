import React from 'react';
import { X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';

const ROWS = [
  ['W / A / S / D', 'Move character / Drive & steer vehicle'],
  ['Shift', 'Sprint (on foot or swimming)'],
  ['Space', 'Jump / Handbrake Drift (in car) / Swim Up'],
  ['C', 'Crouch / Dive Underwater'],
  ['E', 'Interact (Enter car, Talk, Buy, Garage)'],
  ['F', 'Exit vehicle'],
  ['V', 'Switch 3rd-Person ↔ 1st-Person / Cockpit'],
  ['G', 'Toggle Flashlight'],
  ['H', 'Vehicle Horn'],
  ['L', 'Toggle Headlights'],
  ['R', 'Reset / Lift Vehicle'],
  ['M', 'Full-Screen Interactive Tokyo Map'],
  ['Tab', 'Phone (Missions, Inventory, Garage)'],
  ['Mouse / Drag', 'Orbit Camera (click canvas or drag)'],
  ['Wheel', 'Zoom Camera Distance'],
  ['Esc / P', 'Pause Menu & Save Game'],
];

export const ControlsOverlay: React.FC = () => {
  const open = useGameStore((s) => s.controlsOpen);
  const setOpen = useGameStore((s) => s.setControlsOpen);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg hud-glass hud-cyan-border rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-widest uppercase text-cyan-300">Controls Guide</h2>
          <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg bg-pink-500/20 text-pink-300">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-1.5 max-h-[60vh] overflow-y-auto pr-1">
          {ROWS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/65 text-xs">
              <span className="font-mono font-bold text-cyan-300">{k}</span>
              <span className="text-slate-300 text-right">{d}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
