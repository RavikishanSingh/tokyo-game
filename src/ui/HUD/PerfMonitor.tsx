import React, { useEffect, useState } from 'react';
import { runtimeState } from '../../game/core/GameEngine';
import { useGameStore } from '../../store/useGameStore';

export const PerfMonitor: React.FC = () => {
  const show = useGameStore((s) => s.settings.showPerfMonitor);
  const [stats, setStats] = useState({ fps: 60, calls: 0, tris: 0, chunk: '0,0', state: 'idle' });

  useEffect(() => {
    if (!show) return;
    const id = window.setInterval(() => {
      setStats({
        fps: runtimeState.fps,
        calls: runtimeState.drawCalls,
        tris: runtimeState.triangles,
        chunk: `${runtimeState.activeChunk.cx},${runtimeState.activeChunk.cz}`,
        state: runtimeState.movementState,
      });
    }, 350);
    return () => window.clearInterval(id);
  }, [show]);

  if (!show) return null;

  return (
    <div className="hud-glass rounded-lg px-3 py-2 font-mono text-[10px] text-cyan-300 space-y-0.5 pointer-events-none">
      <div>FPS: <span className={stats.fps >= 45 ? 'text-emerald-400' : 'text-amber-400'}>{stats.fps}</span></div>
      <div>DRAW: {stats.calls} · TRIS: {(stats.tris / 1000).toFixed(1)}k</div>
      <div>CHUNK: [{stats.chunk}] · {stats.state.toUpperCase()}</div>
      <div>
        POS: {runtimeState.playerPos.x.toFixed(0)}, {runtimeState.playerPos.y.toFixed(1)}, {runtimeState.playerPos.z.toFixed(0)}
      </div>
    </div>
  );
};
