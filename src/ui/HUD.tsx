import React from 'react';
import { Volume2, VolumeX, CloudRain, Car, HelpCircle, Flag, RotateCcw } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { CAR_SPECS, WEATHER_PRESETS } from '../game/types';
import { Minimap } from './Minimap';
import { Speedometer } from './Speedometer';
import type { GameEngine } from '../game/core/GameEngine';

interface HUDProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
}

const fmtTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
};

export const HUD: React.FC<HUDProps> = ({ engineRef }) => {
  const hud = useGameStore((s) => s.hud);
  const showControls = useGameStore((s) => s.showControls);
  const toggleControls = useGameStore((s) => s.toggleControls);
  const weather = WEATHER_PRESETS[hud.weatherId];

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 sm:p-5 z-20">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Score & Active Race Progress */}
        <div className="flex flex-col gap-2">
          <div className="hud-glass px-3.5 py-2 rounded-lg flex items-center gap-3">
            <div>
              <div className="text-[9px] font-bold tracking-[0.2em] text-white/50">SKILL SCORE</div>
              <div className="text-lg font-black tabular-nums leading-tight text-white">
                {hud.totalScore.toLocaleString()}
              </div>
            </div>
            <div className="h-6 w-px bg-white/15" />
            <div>
              <div className="text-[9px] font-bold tracking-[0.2em] text-white/50">CAR</div>
              <div className="text-[11px] font-bold text-sky-300 leading-tight uppercase whitespace-nowrap">
                {CAR_SPECS[hud.carId].name}
              </div>
            </div>
          </div>

          {hud.activeRace && (
            <div className="hud-glass px-3.5 py-2.5 rounded-lg border-l-4 border-sky-400">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[10px] font-black tracking-[0.16em] text-sky-300">
                  {hud.activeRace.name}
                </span>
                <button
                  onClick={() => engineRef.current?.exitRace()}
                  className="pointer-events-auto text-[9px] px-2 py-0.5 rounded bg-white/10 hover:bg-rose-500/70 font-bold"
                >
                  EXIT
                </button>
              </div>
              <div className="flex items-baseline gap-4 mt-1">
                {hud.activeRace.type === 'drift' ? (
                  <div>
                    <span className="text-2xl font-black italic tabular-nums text-pink-300">
                      {hud.activeRace.driftScore.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-white/60 ml-1">
                      / {hud.activeRace.targetDriftScore?.toLocaleString()} PTS
                    </span>
                  </div>
                ) : (
                  <div className="text-2xl font-black italic tabular-nums text-white">
                    {hud.activeRace.position}
                    <span className="text-xs font-bold text-white/60">/{hud.activeRace.totalRacers}</span>
                  </div>
                )}
                {hud.activeRace.type === 'circuit' && (
                  <div className="text-xs font-bold text-white/80">
                    LAP {hud.activeRace.lap}/{hud.activeRace.totalLaps}
                  </div>
                )}
                <div className="text-xs font-mono tabular-nums text-white/75">
                  {fmtTime(hud.activeRace.elapsedSec)}
                </div>
                <div className="text-[10px] font-bold text-amber-300">
                  {hud.activeRace.nextCheckpointDist}m
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Combo Multiplier / Countdown / Speed Trap Flash */}
        <div className="flex flex-col items-center gap-2 mt-1">
          {hud.activeRace && hud.activeRace.countdown > 0.05 && (
            <div className="text-7xl font-black italic text-white drop-shadow-[0_0_24px_rgba(56,189,248,0.9)]">
              {Math.ceil(hud.activeRace.countdown)}
            </div>
          )}

          {hud.comboPoints > 0 && (
            <div className="hud-glass hud-skew px-5 py-2 rounded-md border border-pink-400/50 toast-enter">
              <div className="hud-unskew flex items-baseline gap-2">
                <span className="text-[11px] font-black tracking-[0.2em] text-pink-300">{hud.comboLabel}</span>
                <span className="text-2xl font-black italic tabular-nums text-white">
                  +{hud.comboPoints.toLocaleString()}
                </span>
                <span className="text-sm font-black text-amber-300">×{hud.comboMult.toFixed(1)}</span>
              </div>
              <div className="hud-unskew w-full h-1 bg-white/15 rounded-full mt-1 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-pink-500 transition-all duration-75"
                  style={{ width: `${Math.max(0, Math.min(100, hud.comboTimer * 100))}%` }}
                />
              </div>
            </div>
          )}

          {hud.speedTrapFlash && (
            <div className="hud-glass px-5 py-2 rounded-lg border border-amber-400/70 toast-enter text-center">
              <div className="text-[9px] font-black tracking-[0.25em] text-amber-300">SPEED TRAP · {hud.speedTrapFlash.name}</div>
              <div className="text-3xl font-black italic tabular-nums text-white">
                {hud.speedTrapFlash.speedKmh} <span className="text-xs font-bold text-amber-200">KM/H</span>
              </div>
            </div>
          )}

          {hud.nearbyEvent && !hud.activeRace && (
            <button
              onClick={() => engineRef.current?.startRaceEvent(hud.nearbyEvent!.id)}
              className="pointer-events-auto hud-glass px-4 py-2 rounded-lg border border-sky-400/60 hover:bg-sky-500/30 transition flex items-center gap-2 toast-enter"
            >
              <Flag className="w-4 h-4 text-sky-300" />
              <div className="text-left">
                <div className="text-[10px] font-black tracking-widest text-white">{hud.nearbyEvent.name}</div>
                <div className="text-[9px] text-sky-300">PRESS ENTER OR CLICK TO RACE · {hud.nearbyEvent.hiName}</div>
              </div>
            </button>
          )}
        </div>

        {/* Top-Right: WebGPU Badge, FPS, Quick Action Pills */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            {hud.inTunnel && (
              <div className="hud-glass px-2.5 py-1 rounded-md text-[10px] font-black tracking-wider text-amber-300 border border-amber-400/40">
                TUNNEL
              </div>
            )}
            {hud.damage > 0.12 && (
              <div className="hud-glass px-2.5 py-1 rounded-md flex items-center gap-1.5 text-[10px] font-bold text-rose-300 border border-rose-400/40">
                <span>DMG</span>
                <div className="w-10 h-1.5 bg-white/15 rounded-full overflow-hidden">
                  <div className="h-full bg-rose-400" style={{ width: `${Math.round(hud.damage * 100)}%` }} />
                </div>
              </div>
            )}
            <div className="hud-glass px-2.5 py-1 rounded-md flex items-center gap-2 text-[10px] font-bold tracking-wider">
              <span className={`w-1.5 h-1.5 rounded-full ${hud.backend === 'WebGPU' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              <span>{hud.backend}</span>
              <span className="text-white/40">|</span>
              <span className="tabular-nums text-sky-300">{hud.fps} FPS</span>
            </div>
            <button
              onClick={() => engineRef.current?.cycleWeather()}
              title="Cycle Weather (T)"
              className="pointer-events-auto hud-glass px-2.5 py-1 rounded-md flex items-center gap-1.5 text-[10px] font-bold hover:bg-white/15 transition"
            >
              <CloudRain className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden sm:inline">{weather.label}{hud.autoWeather ? ' · AUTO' : ''}</span>
            </button>
            <button
              onClick={() => engineRef.current?.togglePause()}
              title="Garage / Map / Settings (Esc)"
              className="pointer-events-auto hud-glass px-2.5 py-1 rounded-md flex items-center gap-1.5 text-[10px] font-bold hover:bg-white/15 transition"
            >
              <Car className="w-3.5 h-3.5 text-pink-300" />
              <span className="hidden sm:inline">GARAGE</span>
            </button>
            <button
              onClick={() => engineRef.current?.toggleMute()}
              title="Toggle Audio"
              className="pointer-events-auto hud-glass p-1.5 rounded-md hover:bg-white/15 transition"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-white/85" />}
            </button>
            <button
              onClick={toggleControls}
              title="Controls"
              className="pointer-events-auto hud-glass p-1.5 rounded-md hover:bg-white/15 transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-white/85" />
            </button>
          </div>

          {showControls && (
            <div className="hud-glass p-3 rounded-lg text-[10px] leading-relaxed text-white/85 w-52 pointer-events-auto">
              <div className="font-black tracking-[0.2em] text-sky-300 mb-1.5">CONTROLS</div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                <span className="text-white/50">W / S / ↑ ↓</span><span>Throttle / Brake</span>
                <span className="text-white/50">A / D / ← →</span><span>Steer</span>
                <span className="text-white/50">SPACE</span><span>Handbrake Drift</span>
                <span className="text-white/50">SHIFT</span><span>Nitro Boost</span>
                <span className="text-white/50">C</span><span>Camera Mode</span>
                <span className="text-white/50">T</span><span>Cycle Weather</span>
                <span className="text-white/50">H</span><span>Headlights</span>
                <span className="text-white/50">F</span><span>Horn</span>
                <span className="text-white/50">M / Q / E</span><span>Manual / Shift</span>
                <span className="text-white/50">R</span><span>Reset to Road</span>
                <span className="text-white/50">ESC</span><span>Garage & Events</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row */}
      <div className="flex items-end justify-between gap-4">
        <Minimap engineRef={engineRef} district={hud.district} hiDistrict={hud.hiDistrict} />

        {/* Subtle Center Quick-Hint Pill */}
        <div className="hidden md:flex items-center gap-3 hud-glass px-3.5 py-1.5 rounded-full text-[10px] font-semibold tracking-wider text-white/70">
          <span><kbd className="text-white font-bold">WASD</kbd> Drive</span>
          <span className="text-white/25">·</span>
          <span><kbd className="text-white font-bold">SPACE</kbd> Drift</span>
          <span className="text-white/25">·</span>
          <span><kbd className="text-white font-bold">SHIFT</kbd> Nitro</span>
          <span className="text-white/25">·</span>
          <span><kbd className="text-white font-bold">T</kbd> Weather</span>
          <span className="text-white/25">·</span>
          <span><kbd className="text-white font-bold">ESC</kbd> Garage / Races</span>
          <button
            onClick={() => engineRef.current?.resetToRoad()}
            className="pointer-events-auto ml-1 p-1 rounded-full hover:bg-white/15"
            title="Reset to Road (R)"
          >
            <RotateCcw className="w-3 h-3 text-sky-300" />
          </button>
        </div>

        <Speedometer
          speedKmh={hud.speedKmh}
          rpm={hud.rpm}
          redlineRpm={hud.redlineRpm}
          gear={hud.gear}
          manualMode={hud.manualMode}
          nitro={hud.nitro}
          nitroActive={hud.nitroActive}
          isDrifting={hud.isDrifting}
          handbrake={hud.handbrake}
          headlightsOn={hud.headlightsOn}
        />
      </div>
    </div>
  );
};
