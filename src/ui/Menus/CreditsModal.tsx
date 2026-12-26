import React from 'react';
import { X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';

export const CreditsModal: React.FC = () => {
  const open = useGameStore((s) => s.creditsOpen);
  const setOpen = useGameStore((s) => s.setCreditsOpen);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md hud-glass hud-cyan-border rounded-2xl p-6 space-y-4 text-center">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-widest uppercase text-cyan-300">Credits</h2>
          <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg bg-pink-500/20 text-pink-300">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2 py-2">
          <div className="text-xl font-bold text-white">TOKYO — Open World 3D</div>
          <div className="font-jp text-sm text-amber-300">東京都渋谷区</div>
          <p className="text-xs text-slate-300 leading-relaxed pt-2">
            Built with React, TypeScript, Vite, Three.js, React Three Fiber, Drei, Rapier 3D physics,
            Zustand, Web Audio API synthesis, and IndexedDB persistence.
          </p>
          <p className="text-[11px] text-slate-400 pt-2 leading-relaxed">
            Real photo-textured Shibuya, Tokyo 3D city tiles: MLIT Project PLATEAU / codepawl (CC-BY-4.0).<br />
            Street map data: © OpenStreetMap contributors (ODbL).<br />
            Vehicles &amp; props: mint.gg CC0 3D Models + Three.js MIT (ferrari.glb, Soldier.glb) + Khronos CesiumMan.glb (CC BY 4.0).
          </p>
        </div>
      </div>
    </div>
  );
};
