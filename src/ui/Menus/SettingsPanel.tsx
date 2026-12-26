import React, { useState } from 'react';
import { CloudRain, Key, Monitor, Sun, Volume2, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import type { GraphicsQuality, KeyBindings, WeatherType } from '../../types/game';
import { audioManager } from '../../game/audio/AudioManager';

const WEATHER_OPTIONS: Array<{ id: WeatherType; label: string }> = [
  { id: 'clear', label: 'Clear' },
  { id: 'cloudy', label: 'Cloudy' },
  { id: 'rain', label: 'Rain' },
  { id: 'heavy_rain', label: 'Heavy Rain' },
  { id: 'fog', label: 'Fog' },
];

const TIME_PRESETS = [
  { label: 'Morning 08:30', minutes: 8 * 60 + 30 },
  { label: 'Afternoon 14:15', minutes: 14 * 60 + 15 },
  { label: 'Sunset 17:45', minutes: 17 * 60 + 45 },
  { label: 'Night 21:00', minutes: 21 * 60 },
];

const KEYBIND_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'forward', label: 'Move / Accelerate' },
  { key: 'backward', label: 'Back / Brake' },
  { key: 'left', label: 'Left / Steer L' },
  { key: 'right', label: 'Right / Steer R' },
  { key: 'sprint', label: 'Sprint' },
  { key: 'jump', label: 'Jump / Drift / Surface' },
  { key: 'crouch', label: 'Crouch / Dive' },
  { key: 'interact', label: 'Interact / Enter' },
  { key: 'exitVehicle', label: 'Exit Vehicle' },
  { key: 'camera', label: 'Toggle Camera' },
  { key: 'flashlight', label: 'Flashlight' },
  { key: 'horn', label: 'Horn' },
  { key: 'headlights', label: 'Headlights' },
];

export const SettingsPanel: React.FC = () => {
  const open = useGameStore((s) => s.settingsOpen);
  const setOpen = useGameStore((s) => s.setSettingsOpen);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const updateKeybind = useGameStore((s) => s.updateKeybind);
  const weather = useGameStore((s) => s.weather);
  const setWeather = useGameStore((s) => s.setWeather);
  const setTimeMinutes = useGameStore((s) => s.setTimeMinutes);

  const [rebinding, setRebinding] = useState<keyof KeyBindings | null>(null);

  if (!open) return null;

  const handleListenKey = (action: keyof KeyBindings) => {
    setRebinding(action);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      updateKeybind(action, e.code);
      setRebinding(null);
      window.removeEventListener('keydown', onKey);
    };
    window.addEventListener('keydown', onKey, { once: true });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[86vh] hud-glass hud-cyan-border rounded-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-widest uppercase text-cyan-300">System Settings</h2>
          <button
            onClick={() => setOpen(false)}
            className="p-2 rounded-lg bg-pink-500/20 text-pink-300 border border-pink-400/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Graphics */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono text-cyan-300 uppercase">
              <Monitor className="w-4 h-4" /> Graphics Quality
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => updateSettings({ graphics: q })}
                  className={`py-2 rounded-lg text-xs font-bold uppercase border transition ${
                    settings.graphics === q
                      ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                      : 'bg-slate-900/70 text-slate-300 border-white/10 hover:border-cyan-400/40'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
              {(
                [
                  ['bloom', 'Emissive Bloom (Med+)'],
                  ['godRays', 'God Rays / Sun Shafts (Med+)'],
                  ['motionBlur', 'Velocity Motion Blur (Med+)'],
                  ['planarReflections', 'Planar Reflections (Med+)'],
                  ['cascadedShadows', 'Cascaded Shadows CSM (High+)'],
                  ['realtimeReflections', 'Live CubeCamera Env (High+)'],
                ] as const
              ).map(([flag, label]) => (
                <label
                  key={flag}
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-900/50 border border-white/10 text-[11px] text-slate-300 cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={settings[flag] ?? true}
                    onChange={(e) => updateSettings({ [flag]: e.target.checked })}
                    className="accent-cyan-400 w-3.5 h-3.5"
                  />
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2">
              <label className="text-xs text-slate-300">Building Architecture Source</label>
              <div className="flex gap-1.5">
                {(['crisp4k', 'plateau'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => updateSettings({ buildingStyle: mode })}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase border transition ${
                      (settings.buildingStyle ?? 'crisp4k') === mode
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-900/70 text-slate-300 border-white/10'
                    }`}
                  >
                    {mode === 'crisp4k' ? '4K Crisp OSM' : 'PLATEAU Photo'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <label className="text-xs text-slate-300">Show Performance Monitor (FPS / Draw Calls)</label>
              <input
                type="checkbox"
                checked={settings.showPerfMonitor}
                onChange={(e) => updateSettings({ showPerfMonitor: e.target.checked })}
                className="accent-cyan-400 w-4 h-4"
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="text-xs text-slate-300">Peaceful Exploration Mode (disable police wanted level)</label>
              <input
                type="checkbox"
                checked={settings.peacefulMode}
                onChange={(e) => updateSettings({ peacefulMode: e.target.checked })}
                className="accent-cyan-400 w-4 h-4"
              />
            </div>
          </div>

          {/* Time & Weather */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-300 uppercase">
              <Sun className="w-4 h-4" /> Time of Day
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TIME_PRESETS.map((tp) => (
                <button
                  key={tp.label}
                  onClick={() => setTimeMinutes(tp.minutes)}
                  className="py-2 rounded-lg bg-slate-900/70 border border-white/10 text-xs text-slate-200 hover:border-amber-400/50"
                >
                  {tp.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs font-mono text-sky-300 uppercase pt-2">
              <CloudRain className="w-4 h-4" /> Weather
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {WEATHER_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  onClick={() => setWeather(w.id)}
                  className={`py-2 rounded-lg text-xs font-semibold border transition ${
                    weather === w.id
                      ? 'bg-sky-400 text-slate-950 border-sky-300'
                      : 'bg-slate-900/70 text-slate-300 border-white/10 hover:border-sky-400/40'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Audio */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-300 uppercase">
              <Volume2 className="w-4 h-4" /> Audio Levels
            </div>
            {(
              [
                ['masterVolume', 'Master'],
                ['sfxVolume', 'SFX / Engine / Horn'],
                ['ambientVolume', 'City & Rain Ambience'],
                ['musicVolume', 'City-Pop Synth'],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="flex items-center gap-3">
                <span className="text-xs text-slate-300 w-40">{label}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings[k]}
                  onChange={(e) => {
                    updateSettings({ [k]: parseFloat(e.target.value) });
                    audioManager.syncVolumes();
                  }}
                  className="flex-1 accent-cyan-400"
                />
                <span className="text-[11px] font-mono text-slate-400 w-10 text-right">
                  {Math.round(settings[k] * 100)}%
                </span>
              </div>
            ))}
          </div>

          {/* Key Rebinding */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono text-pink-300 uppercase">
              <Key className="w-4 h-4" /> Key Bindings (click to rebind)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {KEYBIND_LABELS.map((item) => (
                <button
                  key={item.key}
                  onClick={() => handleListenKey(item.key)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/70 border border-white/10 hover:border-cyan-400/50 text-xs"
                >
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-mono text-cyan-300">
                    {rebinding === item.key ? 'PRESS KEY...' : settings.keybinds[item.key].replace('Key', '')}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
