import React from 'react';

interface SpeedometerProps {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number;
  manualMode: boolean;
  nitro: number;
  nitroActive: boolean;
  isDrifting: boolean;
  handbrake: boolean;
  headlightsOn: boolean;
}

export const Speedometer: React.FC<SpeedometerProps> = ({
  speedKmh,
  rpm,
  redlineRpm,
  gear,
  manualMode,
  nitro,
  nitroActive,
  isDrifting,
  handbrake,
  headlightsOn,
}) => {
  const pct = Math.max(0, Math.min(1, rpm / Math.max(1000, redlineRpm)));
  const r = 74;
  const startDeg = 135;
  const sweepDeg = 250;
  const endAngle = (startDeg + sweepDeg * pct) * (Math.PI / 180);
  const startRad = startDeg * (Math.PI / 180);
  const maxEndRad = (startDeg + sweepDeg) * (Math.PI / 180);
  const redStartRad = (startDeg + sweepDeg * 0.84) * (Math.PI / 180);

  const cx = 92;
  const cy = 92;
  const arcPath = (a0: number, a1: number, rad = r) => {
    const x0 = cx + Math.cos(a0) * rad;
    const y0 = cy + Math.sin(a0) * rad;
    const x1 = cx + Math.cos(a1) * rad;
    const y1 = cy + Math.sin(a1) * rad;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rad} ${rad} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };

  const gearLabel = gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear);
  const isRedline = pct >= 0.86;

  return (
    <div className="flex flex-col items-end gap-2 pointer-events-none">
      <div className="relative w-[184px] h-[184px] hud-glass rounded-full flex items-center justify-center">
        <svg viewBox="0 0 184 184" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="rpmGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="65%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor="#f43f5e" />
            </linearGradient>
          </defs>
          {/* Track */}
          <path d={arcPath(startRad, maxEndRad)} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="9" strokeLinecap="round" />
          {/* Redline marker */}
          <path d={arcPath(redStartRad, maxEndRad)} fill="none" stroke="rgba(244,63,94,0.38)" strokeWidth="9" strokeLinecap="round" />
          {/* Active RPM Sweep */}
          {pct > 0.01 && (
            <path
              d={arcPath(startRad, endAngle)}
              fill="none"
              stroke={isRedline ? '#ff2a55' : 'url(#rpmGrad)'}
              strokeWidth="9"
              strokeLinecap="round"
            />
          )}
          {/* Inner Nitro Arc */}
          <path d={arcPath(startRad, maxEndRad, 60)} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" strokeLinecap="round" />
          {nitro > 0.02 && (
            <path
              d={arcPath(startRad, startRad + (maxEndRad - startRad) * nitro, 60)}
              fill="none"
              stroke={nitroActive ? '#7dd3fc' : '#0ea5e9'}
              strokeWidth="4"
              strokeLinecap="round"
            />
          )}
        </svg>

        <div className="relative z-10 flex flex-col items-center justify-center mt-2">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span
              className={`w-7 h-7 rounded-md flex items-center justify-center text-base font-black border ${
                isRedline
                  ? 'bg-rose-500/80 border-rose-300 text-white'
                  : 'bg-white/10 border-white/25 text-sky-300'
              }`}
            >
              {gearLabel}
            </span>
            <span className="text-[9px] font-bold tracking-widest text-white/55">
              {manualMode ? 'MT' : 'AT'}
            </span>
          </div>
          <div className="text-[46px] leading-none font-black italic tracking-tight tabular-nums text-white drop-shadow">
            {speedKmh}
          </div>
          <div className="text-[10px] font-bold tracking-[0.22em] text-sky-300/90 mt-0.5">KM/H</div>
          <div className="text-[9px] font-mono tabular-nums text-white/50 mt-0.5">
            {(rpm / 1000).toFixed(1)}K RPM
          </div>
        </div>
      </div>

      {/* Status pill chips */}
      <div className="flex items-center gap-1.5">
        {isDrifting && (
          <span className="px-2 py-0.5 rounded text-[9px] font-black tracking-widest bg-pink-500/80 text-white">
            DRIFT
          </span>
        )}
        {nitroActive && (
          <span className="px-2 py-0.5 rounded text-[9px] font-black tracking-widest bg-sky-400/90 text-slate-950">
            BOOST
          </span>
        )}
        {handbrake && (
          <span className="px-2 py-0.5 rounded text-[9px] font-black tracking-widest bg-amber-500/85 text-slate-950">
            E-BRK
          </span>
        )}
        <span
          className={`px-2 py-0.5 rounded text-[9px] font-bold tracking-widest hud-glass ${
            headlightsOn ? 'text-amber-200' : 'text-white/40'
          }`}
        >
          {headlightsOn ? 'LIGHTS' : 'DRL'}
        </span>
      </div>
    </div>
  );
};
