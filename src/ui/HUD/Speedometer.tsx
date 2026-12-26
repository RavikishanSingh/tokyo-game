import React from 'react';
import { Fuel, Lightbulb, Shield, Volume2 } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';

export const Speedometer: React.FC = () => {
  const activeVehicleId = useGameStore((s) => s.activeVehicleId);
  const activeVehicleName = useGameStore((s) => s.activeVehicleName);
  const speedKmh = useGameStore((s) => s.speedKmh);
  const gear = useGameStore((s) => s.gear);
  const vehicleHealth = useGameStore((s) => s.vehicleHealth);
  const vehicleFuel = useGameStore((s) => s.vehicleFuel);
  const isDrifting = useGameStore((s) => s.isDrifting);
  const headlightsOn = useGameStore((s) => s.headlightsOn);

  if (!activeVehicleId) return null;

  const gearLabel = gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear);
  const rpmPct = Math.min(100, (speedKmh % 36) / 36 * 100);

  return (
    <div className="hud-glass hud-cyan-border rounded-2xl p-4 w-[240px] space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wider text-cyan-300 uppercase truncate max-w-[160px]">
          {activeVehicleName}
        </span>
        {isDrifting && (
          <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-pink-500/25 border border-pink-400/60 text-pink-300 animate-subtle-pulse">
            DRIFT
          </span>
        )}
      </div>

      <div className="flex items-end justify-between">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-4xl font-bold leading-none tabular-nums text-white neon-text-cyan">
            {String(speedKmh).padStart(3, '0')}
          </span>
          <span className="text-[11px] font-mono text-slate-400">KM/H</span>
        </div>
        <div className="w-10 h-10 rounded-lg bg-slate-950/75 border border-cyan-400/40 flex items-center justify-center">
          <span className={`font-mono text-xl font-bold ${gear < 0 ? 'text-pink-400' : 'text-cyan-300'}`}>
            {gearLabel}
          </span>
        </div>
      </div>

      {/* RPM bar */}
      <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-75"
          style={{
            width: `${speedKmh > 0 ? Math.max(12, rpmPct) : 5}%`,
            background: rpmPct > 80 ? 'linear-gradient(90deg, #00f0ff, #ff2e7a)' : 'linear-gradient(90deg, #0284c7, #00f0ff)',
          }}
        />
      </div>

      {/* Status bars */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
            <span className="flex items-center gap-1"><Shield className="w-3 h-3 text-emerald-400" /> HP</span>
            <span>{vehicleHealth}%</span>
          </div>
          <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: `${vehicleHealth}%` }} />
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
            <span className="flex items-center gap-1"><Fuel className="w-3 h-3 text-amber-400" /> FUEL</span>
            <span>{vehicleFuel}%</span>
          </div>
          <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all" style={{ width: `${vehicleFuel}%` }} />
          </div>
        </div>
      </div>

      {/* Micro hints */}
      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-white/10">
        <span className={headlightsOn ? 'text-cyan-300 flex items-center gap-1' : 'flex items-center gap-1'}>
          <Lightbulb className="w-3 h-3" /> [L]
        </span>
        <span className="flex items-center gap-1"><Volume2 className="w-3 h-3" /> [H] Horn</span>
        <span>[F] Exit</span>
      </div>
    </div>
  );
};
