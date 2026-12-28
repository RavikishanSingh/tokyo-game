import React, { useEffect, useRef } from 'react';
import { GameEngine } from './game/core/GameEngine';
import { useGameStore } from './store/useGameStore';
import { TitleOverlay } from './ui/TitleOverlay';
import { HUD } from './ui/HUD';
import { PauseGarageModal } from './ui/PauseGarageModal';

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const phase = useGameStore((s) => s.hud.phase);
  const progress = useGameStore((s) => s.hud.loadingProgress);
  const loadingLabel = useGameStore((s) => s.hud.loadingLabel);

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new GameEngine(containerRef.current);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#05070e]">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {phase === 'loading' && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#05070e] p-6">
          <div className="text-[11px] font-bold tracking-[0.35em] text-sky-400 mb-2">भारत × टोक्यो · WEBGPU</div>
          <h1 className="text-4xl sm:text-5xl font-black italic tracking-tight text-white">
            TOKYO <span className="text-sky-400">HORIZON</span>
          </h1>
          <div className="w-72 sm:w-96 h-1.5 bg-white/10 rounded-full overflow-hidden mt-6">
            <div
              className="h-full bg-gradient-to-r from-[#ff9933] via-white to-[#138808] transition-all duration-150"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <div className="text-[11px] text-white/55 font-mono mt-3 tracking-wide truncate max-w-sm">
            {loadingLabel}
          </div>
        </div>
      )}

      {phase === 'title' && <TitleOverlay engineRef={engineRef} />}
      {(phase === 'playing' || phase === 'paused' || phase === 'race_finish') && (
        <HUD engineRef={engineRef} />
      )}
      <PauseGarageModal engineRef={engineRef} />
    </div>
  );
}

export default App;
