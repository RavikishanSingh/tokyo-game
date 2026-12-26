import React from 'react';
import { Backpack, Car, CheckCircle2, Target, Wrench, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { MISSIONS } from '../../game/missions/MissionDefinitions';
import { VEHICLE_CATALOG_LIST } from '../../game/vehicles/VehicleConfigs';
import { formatYen } from '../../utils/math';
import { purchaseVehicle, repairCurrentVehicle, summonVehicle } from '../../game/economy/EconomyManager';
import { audioManager } from '../../game/audio/AudioManager';

export const PhoneOverlay: React.FC = () => {
  const phoneOpen = useGameStore((s) => s.phoneOpen);
  const phoneTab = useGameStore((s) => s.phoneTab);
  const togglePhone = useGameStore((s) => s.togglePhone);
  const yen = useGameStore((s) => s.yen);
  const inventory = useGameStore((s) => s.inventory);
  const useItem = useGameStore((s) => s.useItem);
  const activeMission = useGameStore((s) => s.activeMission);
  const completedIds = useGameStore((s) => s.completedMissionIds);
  const acceptMission = useGameStore((s) => s.acceptMission);
  const abandonMission = useGameStore((s) => s.abandonMission);
  const ownedVehicles = useGameStore((s) => s.ownedVehicles);
  const activeVehicleId = useGameStore((s) => s.activeVehicleId);
  const pushToast = useGameStore((s) => s.pushToast);

  if (!phoneOpen) return null;

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-2xl h-[78vh] hud-glass hud-cyan-border rounded-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="text-xs font-mono tracking-widest text-cyan-300 uppercase">Neo-Tokyo OS</div>
            <div className="text-sm font-bold text-amber-300 font-mono">{formatYen(yen)}</div>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-900/70 p-1 rounded-xl border border-white/10">
            <button
              onClick={() => togglePhone(true, 'missions')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                phoneTab === 'missions' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Target className="w-3.5 h-3.5" /> Missions
            </button>
            <button
              onClick={() => togglePhone(true, 'inventory')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                phoneTab === 'inventory' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Backpack className="w-3.5 h-3.5" /> Bag
            </button>
            <button
              onClick={() => togglePhone(true, 'garage')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                phoneTab === 'garage' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Car className="w-3.5 h-3.5" /> Garage
            </button>
          </div>
          <button
            onClick={() => togglePhone(false)}
            className="p-2 rounded-lg bg-pink-500/20 text-pink-300 border border-pink-400/40 hover:bg-pink-500/30"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {phoneTab === 'missions' &&
            MISSIONS.map((m) => {
              const completed = completedIds.includes(m.id);
              const isActive = activeMission?.id === m.id;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl p-4 border transition ${
                    isActive
                      ? 'bg-amber-500/10 border-amber-400/50'
                      : completed
                        ? 'bg-emerald-500/10 border-emerald-400/30'
                        : 'bg-slate-900/60 border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{m.title}</span>
                        <span className="text-[11px] font-jp text-slate-400">{m.jpTitle}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-800 text-cyan-300">
                          {m.type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">{m.description}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-amber-300">{formatYen(m.rewardYen)}</div>
                      {m.timeLimitSeconds && (
                        <div className="text-[10px] font-mono text-slate-400">{m.timeLimitSeconds}s limit</div>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      {m.checkpoints.length} checkpoints {m.taxiBonus ? '· Taxi bonus +¥15,000' : ''}
                    </span>
                    {isActive ? (
                      <button
                        onClick={abandonMission}
                        className="px-3 py-1.5 rounded-lg bg-pink-500/20 border border-pink-400/40 text-pink-300 text-xs font-bold"
                      >
                        Abandon
                      </button>
                    ) : completed ? (
                      <span className="flex items-center gap-1 text-xs font-bold text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> Completed
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          acceptMission(m.id, m.timeLimitSeconds);
                          audioManager.playChime('mission');
                          pushToast(`Accepted: ${m.title}`, 'amber', m.checkpoints[0].label);
                          togglePhone(false);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300"
                      >
                        Track & Start
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

          {phoneTab === 'inventory' &&
            (inventory.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-sm">
                Bag is empty. Visit <span className="text-emerald-300">Neon Mart 24H</span> or a street vending machine!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {inventory.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl p-4 bg-slate-900/65 border border-white/10 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{item.name}</span>
                        <span className="px-2 py-0.5 rounded bg-cyan-400/15 text-cyan-300 text-xs font-mono">
                          ×{item.quantity}
                        </span>
                      </div>
                      <div className="text-[11px] font-jp text-slate-400">{item.jpName}</div>
                      <p className="text-xs text-slate-300 mt-1.5">{item.description}</p>
                    </div>
                    <button
                      onClick={() => {
                        useItem(item.id);
                        audioManager.playChime('ui');
                      }}
                      className="w-full py-1.5 rounded-lg bg-emerald-400 text-slate-950 text-xs font-bold hover:bg-emerald-300"
                    >
                      Use Item
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {phoneTab === 'garage' && (
            <div className="space-y-3">
              {activeVehicleId && (
                <button
                  onClick={() => repairCurrentVehicle()}
                  className="w-full py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-2 hover:bg-amber-500/25"
                >
                  <Wrench className="w-4 h-4" /> Repair & Refuel Current Vehicle (¥2,500)
                </button>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {VEHICLE_CATALOG_LIST.map((v) => {
                  const owned = ownedVehicles.includes(v.id);
                  return (
                    <div
                      key={v.id}
                      className="rounded-xl p-4 bg-slate-900/65 border border-white/10 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white">{v.name}</span>
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                            style={{ backgroundColor: v.primaryColor }}
                          />
                        </div>
                        <div className="text-[11px] font-jp text-slate-400">{v.jpName}</div>
                        <div className="flex gap-3 mt-2 text-[11px] font-mono text-slate-300">
                          <span>TOP {v.maxSpeedKmh} KM/H</span>
                          <span className="uppercase text-cyan-300">{v.vehicleClass}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (owned) summonVehicle(v.id);
                          else purchaseVehicle(v.id);
                          togglePhone(false);
                        }}
                        className={`w-full py-2 rounded-lg text-xs font-bold transition ${
                          owned
                            ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                            : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        }`}
                      >
                        {owned ? 'Summon Nearby' : `Buy · ${formatYen(v.price)}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
