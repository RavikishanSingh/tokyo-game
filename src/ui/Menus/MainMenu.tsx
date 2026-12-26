import React from 'react';
import { Award, Keyboard, Play, RotateCcw, Settings } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { GAME_JP_TITLE, GAME_TITLE } from '../../game/core/GameConfig';
import { audioManager } from '../../game/audio/AudioManager';
import { loadGameFromSlot } from '../../game/save/SaveManager';

export const MainMenu: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);
  const resetNewGame = useGameStore((s) => s.resetNewGame);
  const applySaveData = useGameStore((s) => s.applySaveData);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const setControlsOpen = useGameStore((s) => s.setControlsOpen);
  const setCreditsOpen = useGameStore((s) => s.setCreditsOpen);
  const pushToast = useGameStore((s) => s.pushToast);

  if (phase !== 'menu') return null;

  const handleNewGame = () => {
    audioManager.unlock();
    audioManager.playChime('mission');
    resetNewGame();
  };

  const handleContinue = async () => {
    audioManager.unlock();
    const save = await loadGameFromSlot(1);
    if (save) {
      applySaveData(save);
      audioManager.playChime('coin');
    } else {
      pushToast('No save found in Slot 1', 'amber');
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-between px-8 md:px-20 bg-gradient-to-r from-slate-950/75 via-slate-900/30 to-transparent pointer-events-auto">
      <div className="max-w-lg space-y-7">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur border border-white/25 text-[11px] font-mono tracking-[0.2em] text-white uppercase">
            Shibuya · Shinjuku · Akihabara · Ginza · Odaiba
          </div>
          <h1 className="text-6xl md:text-8xl font-bold tracking-tight leading-[0.92] text-white drop-shadow-xl">
            TOKYO
          </h1>
          <div className="flex items-center gap-3">
            <span className="font-jp text-lg font-bold tracking-widest text-amber-300 drop-shadow">
              {GAME_JP_TITLE}
            </span>
            <span className="h-px flex-1 bg-white/40" />
          </div>
          <p className="text-sm text-slate-100 max-w-md leading-relaxed drop-shadow">
            Explore a realistic daylight recreation of Tokyo. Cross Shibuya Scramble alongside the JR Yamanote Line,
            drive left-side traffic, spot Tokyo Tower & Rainbow Bridge, and swim across Odaiba Bay.
          </p>
        </div>

        <div className="flex flex-col gap-3 max-w-xs">
          {hasSavedGame && (
            <button
              onClick={handleContinue}
              className="w-full py-3.5 px-6 rounded-xl bg-white text-slate-950 font-bold tracking-widest uppercase flex items-center justify-center gap-2.5 shadow-xl hover:bg-slate-100 transition"
            >
              <Play className="w-4 h-4 fill-slate-950" /> Continue
            </button>
          )}
          <button
            onClick={handleNewGame}
            className={`w-full py-3.5 px-6 rounded-xl font-bold tracking-widest uppercase flex items-center justify-center gap-2.5 transition ${
              hasSavedGame
                ? 'hud-glass text-white hover:bg-white/20'
                : 'bg-white text-slate-950 shadow-xl hover:bg-slate-100'
            }`}
          >
            {hasSavedGame ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-slate-950" />}
            {hasSavedGame ? 'New Game' : 'Play Tokyo'}
          </button>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              onClick={() => setSettingsOpen(true)}
              className="hud-glass rounded-xl py-2.5 px-2 text-xs font-semibold text-white hover:bg-white/20 flex flex-col items-center gap-1 transition"
            >
              <Settings className="w-4 h-4" /> Settings
            </button>
            <button
              onClick={() => setControlsOpen(true)}
              className="hud-glass rounded-xl py-2.5 px-2 text-xs font-semibold text-white hover:bg-white/20 flex flex-col items-center gap-1 transition"
            >
              <Keyboard className="w-4 h-4" /> Controls
            </button>
            <button
              onClick={() => setCreditsOpen(true)}
              className="hud-glass rounded-xl py-2.5 px-2 text-xs font-semibold text-white hover:bg-white/20 flex flex-col items-center gap-1 transition"
            >
              <Award className="w-4 h-4" /> Credits
            </button>
          </div>
        </div>

        <div className="text-[11px] font-mono text-white/75">
          {GAME_TITLE} · Press [M] for Street Map · Time/Weather adjustable in Settings
        </div>
      </div>
    </div>
  );
};
