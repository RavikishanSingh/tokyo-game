import React from 'react';
import { Flag, MapPin, X, Trophy, Sparkles, Sliders } from 'lucide-react';
import {
  CAR_SPECS,
  CarId,
  GraphicsPreset,
  PAINT_SWATCHES,
  WEATHER_PRESETS,
  WeatherPresetId,
} from '../game/types';
import { getCityLayout } from '../game/world/CityLayout';
import { useGameStore } from '../store/useGameStore';
import type { GameEngine } from '../game/core/GameEngine';

interface PauseGarageModalProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
}

export const PauseGarageModal: React.FC<PauseGarageModalProps> = ({ engineRef }) => {
  const hud = useGameStore((s) => s.hud);
  const events = getCityLayout().events;

  if (hud.phase === 'race_finish' && hud.lastRaceResult) {
    const res = hud.lastRaceResult;
    return (
      <div className="absolute inset-0 z-40 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="hud-glass rounded-2xl max-w-md w-full p-7 text-center border border-white/20">
          <Trophy className={`w-12 h-12 mx-auto mb-3 ${res.won ? 'text-amber-300' : 'text-sky-300'}`} />
          <div className="text-[11px] font-bold tracking-[0.26em] text-sky-300 uppercase">{res.eventName}</div>
          <h2 className="text-4xl font-black italic mt-1 text-white">
            {res.won ? 'VICTORY!' : `FINISH #${res.position}`}
          </h2>
          <div className="grid grid-cols-2 gap-3 my-5">
            <div className="bg-white/5 rounded-lg p-3">
              <div className="text-[10px] text-white/50 font-bold">TIME</div>
              <div className="text-xl font-black tabular-nums">{res.timeSec.toFixed(2)}s</div>
            </div>
            <div className="bg-white/5 rounded-lg p-3">
              <div className="text-[10px] text-white/50 font-bold">
                {res.driftScore > 0 ? 'DRIFT SCORE' : 'POSITION'}
              </div>
              <div className="text-xl font-black tabular-nums">
                {res.driftScore > 0 ? res.driftScore.toLocaleString() : `${res.position} / ${res.totalRacers}`}
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => engineRef.current?.startRaceEvent(res.eventId)}
              className="flex-1 py-3 rounded-lg bg-sky-400 text-slate-950 font-black tracking-wider text-sm hover:bg-sky-300 transition"
            >
              RETRY
            </button>
            <button
              onClick={() => engineRef.current?.exitRace()}
              className="flex-1 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold tracking-wider text-sm transition"
            >
              FREE ROAM
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase !== 'paused') return null;

  return (
    <div className="absolute inset-0 z-40 bg-black/55 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="hud-glass rounded-2xl max-w-4xl w-full p-4 sm:p-5 border border-white/20 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <div className="text-[9px] font-bold tracking-[0.28em] text-sky-300">TOKYO // HORIZON</div>
            <h2 className="text-xl font-black italic tracking-tight">GARAGE · EVENTS · SETTINGS</h2>
          </div>
          <button
            onClick={() => engineRef.current?.resumeGame()}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3.5">
          {/* Left: Vehicle Garage & Paint */}
          <div className="space-y-4">
            <div>
              <div className="text-[11px] font-black tracking-[0.2em] text-white/60 mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-300" /> SELECT SPORTS CAR
              </div>
              <div className="space-y-2">
                {(Object.keys(CAR_SPECS) as CarId[]).map((cid) => {
                  const sp = CAR_SPECS[cid];
                  const active = hud.carId === cid;
                  return (
                    <button
                      key={cid}
                      onClick={() => engineRef.current?.selectCar(cid)}
                      className={`w-full p-3 rounded-xl text-left border transition ${
                        active ? 'bg-sky-500/20 border-sky-400' : 'bg-white/5 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-black italic tracking-wide text-sm">{sp.name}</div>
                          <div className="text-[10px] text-white/60">{sp.subtitle}</div>
                        </div>
                        <div className="text-xs font-bold text-sky-300">{sp.maxSpeedKmh} KM/H</div>
                      </div>
                      <div className="grid grid-cols-4 gap-2 mt-2">
                        {(['speed', 'accel', 'handling', 'drift'] as const).map((k) => (
                          <div key={k}>
                            <div className="text-[8px] uppercase text-white/50">{k}</div>
                            <div className="h-1 bg-white/10 rounded-full overflow-hidden mt-0.5">
                              <div className="h-full bg-sky-400" style={{ width: `${sp.stats[k] * 10}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-black tracking-[0.2em] text-white/60 mb-2">METALLIC CLEARCOAT PAINT</div>
              <div className="flex flex-wrap gap-2">
                {PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    title={sw.name}
                    onClick={() => engineRef.current?.setPaintColor(sw.hex)}
                    className={`w-8 h-8 rounded-full border-2 transition ${
                      hud.carColor.toLowerCase() === sw.hex.toLowerCase()
                        ? 'border-white scale-110 shadow-lg'
                        : 'border-white/20 hover:scale-105'
                    }`}
                    style={{ background: sw.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right: Race Events, Fast Travel, Weather & Graphics */}
          <div className="space-y-4">
            <div>
              <div className="text-[11px] font-black tracking-[0.2em] text-white/60 mb-2 flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-rose-400" /> RACE & DRIFT EVENTS
              </div>
              <div className="space-y-2">
                {events.map((ev) => (
                  <button
                    key={ev.id}
                    onClick={() => engineRef.current?.startRaceEvent(ev.id)}
                    className="w-full p-2.5 rounded-xl text-left bg-white/5 hover:bg-white/15 border border-white/10 transition flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-black tracking-wide" style={{ color: ev.accent }}>
                        {ev.name} <span className="text-white/50 font-normal ml-1">{ev.hiName}</span>
                      </div>
                      <div className="text-[10px] text-white/60">{ev.description}</div>
                    </div>
                    <span className="text-[10px] font-black px-2 py-1 rounded bg-white/10 uppercase ml-2">
                      {ev.type}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-black tracking-[0.2em] text-white/60 mb-2 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-300" /> FAST TRAVEL DISTRICTS
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['shibuya', 'Shibuya'],
                  ['shinjuku', 'Shinjuku'],
                  ['sakura', 'Marigold Gardens'],
                  ['bayfront', 'Bayfront'],
                  ['expressway', 'Tokyo Expressway C1'],
                  ['industrial', 'Industrial Dock'],
                  ['tunnel', 'Bay Tunnel'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => engineRef.current?.teleportDistrict(key)}
                    className="py-1.5 px-2 rounded-lg text-[10px] font-bold bg-white/5 hover:bg-sky-500/30 border border-white/10 transition"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {hud.damage > 0.05 && (
                <button
                  onClick={() => engineRef.current?.repairCar()}
                  className="mt-2 w-full py-1.5 px-3 rounded-lg text-[10px] font-black tracking-wider bg-rose-500/25 hover:bg-rose-500/45 border border-rose-400/50 text-rose-200 transition"
                >
                  REPAIR VEHICLE ({Math.round(hud.damage * 100)}% DAMAGE)
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[11px] font-black tracking-[0.2em] text-white/60">WEATHER</div>
                  <button
                    onClick={() => engineRef.current?.setAutoWeather(!hud.autoWeather)}
                    className={`px-2 py-0.5 rounded text-[9px] font-black border transition ${
                      hud.autoWeather ? 'bg-sky-400 text-slate-950 border-sky-300' : 'bg-white/5 text-white/60 border-white/15'
                    }`}
                  >
                    AUTO
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(WEATHER_PRESETS) as WeatherPresetId[]).map((wid) => (
                    <button
                      key={wid}
                      onClick={() => engineRef.current?.setWeather(wid)}
                      className={`py-1 px-1.5 rounded-lg text-[9px] font-bold border transition ${
                        hud.weatherId === wid ? 'bg-white text-slate-950 border-white' : 'bg-white/5 border-white/10 hover:bg-white/15'
                      }`}
                    >
                      <span className="flex flex-col leading-tight">
                        <span>{WEATHER_PRESETS[wid].label}</span>
                        <span className="text-[8px] opacity-60">{WEATHER_PRESETS[wid].hiLabel}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-black tracking-[0.2em] text-white/60 mb-2 flex items-center gap-1">
                  <Sliders className="w-3 h-3" /> GRAPHICS
                </div>
                <div className="flex flex-col gap-1.5">
                  {(['ultra', 'high', 'balanced'] as GraphicsPreset[]).map((gp) => (
                    <button
                      key={gp}
                      onClick={() => engineRef.current?.setGraphicsPreset(gp)}
                      className={`py-1 px-2.5 rounded-lg text-[10px] font-bold uppercase border transition ${
                        hud.graphicsPreset === gp
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                          : 'bg-white/5 border-white/10 hover:bg-white/15'
                      }`}
                    >
                      {gp}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-white/10 flex justify-end">
          <button
            onClick={() => engineRef.current?.resumeGame()}
            className="px-7 py-2 rounded-lg bg-gradient-to-r from-sky-400 to-cyan-300 text-slate-950 font-black italic tracking-wider text-sm hover:scale-[1.02] transition"
          >
            RESUME DRIVING
          </button>
        </div>
      </div>
    </div>
  );
};
