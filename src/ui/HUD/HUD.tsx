import React from 'react';
import {
  Cloud,
  CloudFog,
  CloudRain,
  Compass,
  Flashlight,
  Heart,
  MapPin,
  Smartphone,
  Star,
  Sun,
  Waves,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { getDistrictById } from '../../game/world/DistrictManager';
import { formatTime, formatYen } from '../../utils/math';
import { getMissionById } from '../../game/missions/MissionDefinitions';
import { MiniMap } from './MiniMap';
import { Speedometer } from './Speedometer';
import { PerfMonitor } from './PerfMonitor';

const WeatherIcon: React.FC<{ weather: string }> = ({ weather }) => {
  if (weather === 'clear') return <Sun className="w-3.5 h-3.5 text-amber-300" />;
  if (weather === 'cloudy') return <Cloud className="w-3.5 h-3.5 text-slate-300" />;
  if (weather === 'fog') return <CloudFog className="w-3.5 h-3.5 text-slate-400" />;
  return <CloudRain className="w-3.5 h-3.5 text-cyan-300" />;
};

export const HUD: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const districtId = useGameStore((s) => s.currentDistrict);
  const health = useGameStore((s) => s.health);
  const stamina = useGameStore((s) => s.stamina);
  const oxygen = useGameStore((s) => s.oxygen);
  const inWater = useGameStore((s) => s.inWater);
  const isUnderwater = useGameStore((s) => s.isUnderwater);
  const yen = useGameStore((s) => s.yen);
  const timeMinutes = useGameStore((s) => s.displayTimeMinutes);
  const weather = useGameStore((s) => s.weather);
  const wantedLevel = useGameStore((s) => s.wantedLevel);
  const wantedSearching = useGameStore((s) => s.wantedSearching);
  const activeMission = useGameStore((s) => s.activeMission);
  const missionDistance = useGameStore((s) => s.missionDistance);
  const interactionTarget = useGameStore((s) => s.interactionTarget);
  const flashlightOn = useGameStore((s) => s.flashlightOn);
  const activeVehicleId = useGameStore((s) => s.activeVehicleId);
  const toasts = useGameStore((s) => s.toasts);
  const togglePhone = useGameStore((s) => s.togglePhone);

  if (phase !== 'playing') return null;

  const district = getDistrictById(districtId);
  const missionDef = activeMission ? getMissionById(activeMission.id) : undefined;
  const activeCheckpoint =
    missionDef && activeMission ? missionDef.checkpoints[activeMission.checkpointIndex] : undefined;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Underwater immersion tint overlay */}
      {isUnderwater && (
        <div className="fixed inset-0 underwater-overlay pointer-events-none transition-opacity duration-300" />
      )}

      {/* TOP LEFT: Perf Monitor + District Stamp */}
      <div className="absolute top-4 left-4 flex flex-col gap-2">
        <div className="hud-glass rounded-xl px-3.5 py-2 flex items-center gap-2.5">
          <MapPin className="w-4 h-4 shrink-0" style={{ color: district.accent }} />
          <div>
            <div className="text-xs font-bold tracking-wider uppercase text-white leading-tight">
              {district.name}
            </div>
            <div className="text-[10px] font-jp text-slate-300 leading-tight">{district.jpName}</div>
          </div>
        </div>
        <PerfMonitor />
      </div>

      {/* TOP CENTER: Active Mission Tracker */}
      {missionDef && activeCheckpoint && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 hud-glass rounded-xl px-4 py-2.5 border border-amber-400/40 min-w-[260px] max-w-[90vw]">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[10px] font-mono tracking-widest uppercase text-amber-300">
              {missionDef.title}
            </span>
            {activeMission?.timeRemaining !== undefined && (
              <span
                className={`font-mono text-xs font-bold tabular-nums ${
                  activeMission.timeRemaining < 15 ? 'text-pink-400 animate-subtle-pulse' : 'text-cyan-300'
                }`}
              >
                {activeMission.timeRemaining.toFixed(0)}s
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 mt-1">
            <span className="text-xs font-medium text-white truncate">{activeCheckpoint.label}</span>
            <span className="font-mono text-xs text-amber-300 shrink-0 flex items-center gap-1">
              <Compass className="w-3 h-3" /> {missionDistance}m
            </span>
          </div>
        </div>
      )}

      {/* TOP RIGHT: Wallet, Clock, Weather, Wanted Level */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
        <div className="hud-glass rounded-xl px-4 py-2 flex items-center gap-4">
          <div className="font-mono text-base font-bold text-amber-300 tabular-nums tracking-tight">
            {formatYen(yen)}
          </div>
          <div className="h-4 w-px bg-white/15" />
          <div className="flex items-center gap-1.5 font-mono text-xs text-slate-200">
            <WeatherIcon weather={weather} />
            <span>{formatTime(timeMinutes)}</span>
          </div>
        </div>

        {/* Wanted Stars */}
        {wantedLevel > 0 && (
          <div className="hud-glass hud-pink-border rounded-lg px-3 py-1.5 flex items-center gap-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                className={`w-4 h-4 ${
                  i < wantedLevel
                    ? `fill-pink-400 text-pink-300 ${wantedSearching ? 'opacity-65' : 'animate-subtle-pulse'}`
                    : 'text-slate-600'
                }`}
              />
            ))}
            {wantedSearching && (
              <span className="ml-1.5 text-[10px] font-mono text-cyan-300 uppercase">Searching</span>
            )}
          </div>
        )}

        {/* Quick Phone Button */}
        <button
          onClick={() => togglePhone(true, 'missions')}
          className="pointer-events-auto hud-glass rounded-lg px-2.5 py-1 text-[10px] font-mono text-slate-300 hover:text-cyan-300 hover:border-cyan-400/50 transition flex items-center gap-1.5"
        >
          <Smartphone className="w-3 h-3" /> [TAB] PHONE
        </button>
      </div>

      {/* TOAST NOTIFICATIONS */}
      <div className="absolute top-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-20">
        {toasts.map((t) => {
          const border =
            t.accent === 'pink'
              ? 'border-pink-400/55 text-pink-200'
              : t.accent === 'amber'
                ? 'border-amber-400/55 text-amber-200'
                : t.accent === 'green'
                  ? 'border-emerald-400/55 text-emerald-200'
                  : 'border-cyan-400/55 text-cyan-200';
          return (
            <div key={t.id} className={`toast-enter hud-glass rounded-lg px-4 py-1.5 border ${border} text-center`}>
              <div className="text-xs font-bold tracking-wider uppercase">{t.text}</div>
              {t.subtext && <div className="text-[11px] text-slate-300 font-normal mt-0.5">{t.subtext}</div>}
            </div>
          );
        })}
      </div>

      {/* CENTER-BOTTOM: Contextual Interaction Prompt */}
      {interactionTarget && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 hud-glass hud-cyan-border rounded-xl px-4 py-2.5 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-cyan-400 text-slate-950 font-mono font-bold text-sm flex items-center justify-center shadow-lg">
            E
          </div>
          <div>
            <div className="text-xs font-bold text-white tracking-wide">{interactionTarget.label}</div>
            {interactionTarget.sublabel && (
              <div className="text-[10px] text-cyan-200/80">{interactionTarget.sublabel}</div>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM LEFT: Mini-Map + Vitals */}
      <div className="pointer-events-auto absolute bottom-4 left-4 flex flex-col gap-2">
        <MiniMap />
        <div className="hud-glass rounded-xl p-2.5 space-y-1.5 w-[172px] sm:w-[196px]">
          <div className="flex items-center gap-2">
            <Heart className="w-3.5 h-3.5 text-pink-400 shrink-0" />
            <div className="flex-1 h-2 rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 to-rose-400 transition-all duration-150"
                style={{ width: `${health}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <div className="flex-1 h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-300 transition-all duration-150"
                style={{ width: `${stamina}%` }}
              />
            </div>
          </div>
          {inWater && (
            <div className="flex items-center gap-2">
              <Waves className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <div className="flex-1 h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    oxygen < 30 ? 'bg-pink-500 animate-subtle-pulse' : 'bg-sky-300'
                  }`}
                  style={{ width: `${oxygen}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM RIGHT: Speedometer (in car) OR Compact Key Hints */}
      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {activeVehicleId ? (
          <Speedometer />
        ) : (
          <div className="hidden md:flex hud-glass rounded-xl px-3.5 py-2 items-center gap-3 text-[10px] font-mono text-slate-300">
            <span>[WASD] Move</span>
            <span>[Shift] Sprint</span>
            <span>[Space] {inWater ? 'Surface' : 'Jump'}</span>
            <span>[C] {inWater ? 'Dive' : 'Crouch'}</span>
            <span>[V] Cam</span>
            <span className={flashlightOn ? 'text-cyan-300 flex items-center gap-0.5' : 'flex items-center gap-0.5'}>
              <Flashlight className="w-3 h-3" />[G]
            </span>
            <span>[ESC] Menu</span>
          </div>
        )}
      </div>
    </div>
  );
};
