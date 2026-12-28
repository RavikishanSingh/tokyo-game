import React from 'react';
import { Play, CloudRain, Sunset, Sun, CloudLightning, CloudFog, Car } from 'lucide-react';
import { CAR_SPECS, CarId, WEATHER_PRESETS, WeatherPresetId } from '../game/types';
import { useGameStore } from '../store/useGameStore';
import type { GameEngine } from '../game/core/GameEngine';

interface TitleOverlayProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
}

const WEATHER_ICONS: Record<WeatherPresetId, React.ReactNode> = {
  light_rain: <CloudRain className="w-3.5 h-3.5" />,
  heavy_rain: <CloudRain className="w-3.5 h-3.5" />,
  drizzle: <CloudRain className="w-3.5 h-3.5" />,
  thunderstorm: <CloudLightning className="w-3.5 h-3.5" />,
  fog: <CloudFog className="w-3.5 h-3.5" />,
  mist: <CloudFog className="w-3.5 h-3.5" />,
  golden_hour: <Sunset className="w-3.5 h-3.5" />,
  clear_day: <Sun className="w-3.5 h-3.5" />,
};

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ engineRef }) => {
  const hud = useGameStore((s) => s.hud);

  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-between p-5 sm:p-8 pointer-events-none bg-gradient-to-b from-black/45 via-transparent to-black/35">
      {/* Top gradient vignette only for legibility — world shines live behind! */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.34em] text-emerald-300/90 mb-1">
            <span className="flex h-3.5 w-5 flex-col overflow-hidden rounded-sm border border-white/30" aria-label="Indian tricolour">
              <span className="flex-1 bg-[#ff9933]" />
              <span className="flex-1 bg-white" />
              <span className="flex-1 bg-[#138808]" />
            </span>
            <span>भारत × TOKYO</span>
            <span className="text-white/40">//</span>
            <span>{hud.backend} · DESI NIGHT DRIVE</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black italic tracking-tighter leading-none text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
            TOKYO <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ff9933] via-white to-[#138808]">HORIZON</span>
          </h1>
          <p className="text-[11px] sm:text-xs tracking-[0.2em] text-white/80 mt-1.5 font-medium drop-shadow">
            INDIAN STREET CULTURE · TOKYO LIGHTS · DRIFT · FREE ROAM
          </p>
        </div>

        <div className="hud-glass px-3 py-1.5 rounded-full text-[10px] font-bold tracking-widest flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{hud.fps} FPS</span>
          <span className="text-white/30">|</span>
          <span className="text-sky-300">{hud.backend}</span>
        </div>
      </div>

      {/* Bottom Launch Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="flex flex-col gap-3 pointer-events-auto">
          {/* Car quick selector */}
          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(CAR_SPECS) as CarId[]).map((cid) => {
              const spec = CAR_SPECS[cid];
              const active = hud.carId === cid;
              return (
                <button
                  key={cid}
                  onClick={() => engineRef.current?.selectCar(cid)}
                  className={`px-3.5 py-2 rounded-lg text-left transition flex items-center gap-2 border ${
                    active
                      ? 'bg-sky-500/30 border-sky-300 text-white shadow-lg shadow-sky-500/20'
                      : 'hud-glass border-white/10 text-white/75 hover:text-white hover:bg-white/15'
                  }`}
                >
                  <Car className="w-3.5 h-3.5" style={{ color: spec.accentColor }} />
                  <div>
                    <div className="text-[11px] font-black tracking-wider leading-tight">{spec.name}</div>
                    <div className="text-[9px] text-white/60 leading-tight">{spec.maxSpeedKmh} KM/H</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Weather quick selector */}
          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(WEATHER_PRESETS) as WeatherPresetId[]).map((wid) => {
              const w = WEATHER_PRESETS[wid];
              const active = hud.weatherId === wid;
              return (
                <button
                  key={wid}
                  onClick={() => engineRef.current?.setWeather(wid)}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-bold tracking-wider transition flex items-center gap-1.5 border ${
                    active
                      ? 'bg-white text-slate-950 border-white'
                      : 'hud-glass border-white/15 text-white/80 hover:bg-white/15'
                  }`}
                >
                  {WEATHER_ICONS[wid]}
                  <span className="flex items-center gap-1.5">
                    {w.label}
                    <span className="hidden xl:inline text-[9px] opacity-60">{w.hiLabel}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <button
            onClick={() => engineRef.current?.startGame()}
            className="title-cta hud-skew whitespace-nowrap shrink-0 px-10 py-4 rounded-lg bg-gradient-to-r from-[#ff9933] via-white to-[#138808] text-slate-950 font-black italic text-xl tracking-[0.14em] hover:scale-105 active:scale-95 transition flex items-center justify-center gap-3"
          >
            <span className="hud-unskew flex items-center gap-2.5 whitespace-nowrap">
              <Play className="w-5 h-5 fill-slate-950 shrink-0" />
              <span>DRIVE TOKYO</span>
            </span>
          </button>
          <a
            href="https://portfolio-ravik.netlify.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[9px] sm:text-[10px] font-bold tracking-[0.16em] text-white/75 hover:text-white transition drop-shadow"
          >
            BUILT BY RAVIKISHAN SINGH ↗
          </a>
        </div>
      </div>
    </div>
  );
};
