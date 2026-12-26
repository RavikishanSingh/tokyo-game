import React, { useEffect, useState } from 'react';
import { runtimeState } from '../../game/core/GameEngine';
import { useGameStore } from '../../store/useGameStore';

export const MobileControls: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches && 'ontouchstart' in window);
  }, []);

  if (!isTouch || phase !== 'playing') return null;

  const setMove = (x: number, y: number) => {
    runtimeState.mobile.moveX = x;
    runtimeState.mobile.moveY = y;
  };

  return (
    <div className="fixed inset-x-4 bottom-60 z-20 flex items-end justify-between pointer-events-none md:hidden">
      {/* Virtual D-Pad */}
      <div className="pointer-events-auto grid grid-cols-3 gap-1.5 opacity-80">
        <div />
        <button
          onTouchStart={() => setMove(0, 1)}
          onTouchEnd={() => setMove(0, 0)}
          className="w-11 h-11 rounded-lg hud-glass text-cyan-300 font-bold"
        >
          ▲
        </button>
        <div />
        <button
          onTouchStart={() => setMove(-1, 0)}
          onTouchEnd={() => setMove(0, 0)}
          className="w-11 h-11 rounded-lg hud-glass text-cyan-300 font-bold"
        >
          ◀
        </button>
        <button
          onTouchStart={() => setMove(0, -1)}
          onTouchEnd={() => setMove(0, 0)}
          className="w-11 h-11 rounded-lg hud-glass text-cyan-300 font-bold"
        >
          ▼
        </button>
        <button
          onTouchStart={() => setMove(1, 0)}
          onTouchEnd={() => setMove(0, 0)}
          className="w-11 h-11 rounded-lg hud-glass text-cyan-300 font-bold"
        >
          ▶
        </button>
      </div>

      {/* Action buttons */}
      <div className="pointer-events-auto flex flex-col gap-2 opacity-85">
        <div className="flex gap-2">
          <button
            onTouchStart={() => {
              runtimeState.mobile.interact = true;
            }}
            className="w-12 h-12 rounded-full hud-glass border border-cyan-400/50 text-xs font-mono font-bold text-cyan-300"
          >
            E
          </button>
          <button
            onTouchStart={() => {
              runtimeState.mobile.jump = true;
            }}
            onTouchEnd={() => {
              runtimeState.mobile.jump = false;
            }}
            className="w-12 h-12 rounded-full hud-glass border border-amber-400/50 text-[10px] font-mono font-bold text-amber-300"
          >
            JMP
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onTouchStart={() => {
              runtimeState.mobile.crouch = true;
            }}
            onTouchEnd={() => {
              runtimeState.mobile.crouch = false;
            }}
            className="w-12 h-12 rounded-full hud-glass border border-sky-400/50 text-[10px] font-mono font-bold text-sky-300"
          >
            DIVE
          </button>
          <button
            onTouchStart={() => {
              runtimeState.mobile.sprint = true;
            }}
            onTouchEnd={() => {
              runtimeState.mobile.sprint = false;
            }}
            className="w-12 h-12 rounded-full hud-glass border border-pink-400/50 text-[10px] font-mono font-bold text-pink-300"
          >
            RUN
          </button>
        </div>
      </div>
    </div>
  );
};
