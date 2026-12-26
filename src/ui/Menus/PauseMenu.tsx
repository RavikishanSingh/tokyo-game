import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  FolderOpen,
  Home,
  Map as MapIcon,
  Play,
  Save,
  Settings,
  Trash2,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { deleteSaveSlot, listSaveSlots, loadGameFromSlot, saveGameToSlot } from '../../game/save/SaveManager';
import type { SaveDataV1 } from '../../types/game';
import { formatYen } from '../../utils/math';
import { audioManager } from '../../game/audio/AudioManager';

export const PauseMenu: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const setPhase = useGameStore((s) => s.setPhase);
  const toggleMap = useGameStore((s) => s.toggleMap);
  const togglePhone = useGameStore((s) => s.togglePhone);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const buildSaveData = useGameStore((s) => s.buildSaveData);
  const applySaveData = useGameStore((s) => s.applySaveData);
  const pushToast = useGameStore((s) => s.pushToast);
  const setHasSavedGame = useGameStore((s) => s.setHasSavedGame);

  const [slots, setSlots] = useState<Array<SaveDataV1 | null>>([null, null, null]);
  const [showSlots, setShowSlots] = useState(false);

  const refreshSlots = async () => {
    const list = await listSaveSlots();
    setSlots(list);
    setHasSavedGame(list.some(Boolean));
  };

  useEffect(() => {
    if (phase === 'paused') {
      void refreshSlots();
    }
  }, [phase]);

  if (phase !== 'paused') return null;

  const handleSave = async (slot: number) => {
    const ok = await saveGameToSlot(buildSaveData(slot));
    if (ok) {
      audioManager.playChime('coin');
      pushToast(`Saved to Slot ${slot}`, 'green', 'Persisted in IndexedDB');
      await refreshSlots();
    } else {
      pushToast('Save failed', 'pink');
    }
  };

  const handleLoad = async (slot: number) => {
    const save = await loadGameFromSlot(slot);
    if (save) {
      applySaveData(save);
      audioManager.playChime('ui');
    }
  };

  const handleDelete = async (slot: number) => {
    await deleteSaveSlot(slot);
    await refreshSlots();
    pushToast(`Cleared Slot ${slot}`, 'amber');
  };

  return (
    <div className="fixed inset-0 z-30 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="hud-glass hud-cyan-border rounded-2xl p-6 w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="text-[11px] font-mono tracking-[0.25em] text-slate-300 uppercase">Paused</div>
          <h2 className="text-2xl font-bold tracking-wider text-white mt-0.5">TOKYO</h2>
        </div>

        {!showSlots ? (
          <div className="flex flex-col gap-2.5">
            <button
              onClick={() => setPhase('playing')}
              className="w-full py-3 rounded-xl bg-cyan-400 text-slate-950 font-bold tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-cyan-300 transition"
            >
              <Play className="w-4 h-4 fill-slate-950" /> Resume
            </button>
            <button
              onClick={() => {
                setPhase('playing');
                toggleMap(true);
              }}
              className="w-full py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-semibold flex items-center justify-center gap-2 hover:border-cyan-400/50 transition"
            >
              <MapIcon className="w-4 h-4 text-cyan-400" /> Tokyo Map
            </button>
            <button
              onClick={() => {
                setPhase('playing');
                togglePhone(true, 'missions');
              }}
              className="w-full py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-semibold flex items-center justify-center gap-2 hover:border-cyan-400/50 transition"
            >
              <Briefcase className="w-4 h-4 text-amber-400" /> Missions / Inventory / Garage
            </button>
            <button
              onClick={() => setShowSlots(true)}
              className="w-full py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-semibold flex items-center justify-center gap-2 hover:border-emerald-400/50 transition"
            >
              <Save className="w-4 h-4 text-emerald-400" /> Save / Load Game
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="w-full py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-semibold flex items-center justify-center gap-2 hover:border-cyan-400/50 transition"
            >
              <Settings className="w-4 h-4 text-slate-300" /> Settings
            </button>
            <button
              onClick={() => setPhase('menu')}
              className="w-full py-2.5 rounded-xl bg-pink-500/15 border border-pink-400/35 text-pink-200 font-semibold flex items-center justify-center gap-2 hover:bg-pink-500/25 transition mt-1"
            >
              <Home className="w-4 h-4" /> Main Menu
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {[1, 2, 3].map((slotNum, idx) => {
              const s = slots[idx];
              return (
                <div key={slotNum} className="rounded-xl bg-slate-900/70 border border-white/10 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-bold text-cyan-300">SLOT {slotNum}</div>
                    {s ? (
                      <div className="text-[11px] text-slate-300 truncate">
                        {formatYen(s.economy.yen)} · {s.missions.completedIds.length} missions
                        <div className="text-[10px] text-slate-500">
                          {new Date(s.savedAt).toLocaleString()}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">Empty</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => void handleSave(slotNum)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/30"
                    >
                      Save
                    </button>
                    {s && (
                      <>
                        <button
                          onClick={() => void handleLoad(slotNum)}
                          className="p-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 hover:bg-cyan-500/30"
                          title="Load"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => void handleDelete(slotNum)}
                          className="p-1.5 rounded-lg bg-pink-500/20 border border-pink-400/40 text-pink-300 hover:bg-pink-500/30"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <button
              onClick={() => setShowSlots(false)}
              className="w-full py-2 rounded-xl bg-slate-800 text-xs font-mono text-slate-300 hover:bg-slate-700"
            >
              Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
