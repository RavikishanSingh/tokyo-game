import React, { useEffect, useRef } from 'react';
import { BAY_WATER_Z, EXPRESSWAY_POINTS, ROAD_COORDS, TUNNEL_ZONES, getCityLayout } from '../game/world/CityLayout';
import type { GameEngine } from '../game/core/GameEngine';

interface MinimapProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
  district: string;
  hiDistrict: string;
}

export const Minimap: React.FC<MinimapProps> = ({ engineRef, district, hiDistrict }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const layout = getCityLayout();
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const eng = engineRef.current;
      if (!canvas || !eng) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const s = eng.getMinimapState();
      const W = canvas.width;
      const H = canvas.height;
      const scale = 0.34; // world meters -> px

      ctx.clearRect(0, 0, W, H);
      ctx.save();
      // Circular clip
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2);
      ctx.clip();

      // Background
      ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
      ctx.fillRect(0, 0, W, H);

      // Translate & rotate map so player heading points UP!
      ctx.translate(W / 2, H / 2);
      ctx.rotate(s.heading);
      ctx.scale(scale, scale);
      ctx.translate(-s.playerX, -s.playerZ);

      // Tokyo Bay Water
      ctx.fillStyle = 'rgba(14, 52, 98, 0.85)';
      ctx.fillRect(-900, BAY_WATER_Z, 1800, 700);

      // Road grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 22;
      for (const rc of ROAD_COORDS) {
        ctx.beginPath();
        ctx.moveTo(rc, -790);
        ctx.lineTo(rc, BAY_WATER_Z - 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-790, rc);
        ctx.lineTo(790, rc);
        ctx.stroke();
      }

      // Elevated Shuto Expressway loop
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      EXPRESSWAY_POINTS.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.z);
        else ctx.lineTo(p.x, p.z);
      });
      ctx.closePath();
      ctx.stroke();

      // Sakura Shrine Park tint
      ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
      ctx.fillRect(26, -214, 188, 188);

      // Kaiyo Industrial Dock tint (SW bayfront)
      ctx.fillStyle = 'rgba(234, 179, 8, 0.16)';
      ctx.fillRect(-410, 260, 290, 182);

      // Acoustic Tunnel stretches
      ctx.fillStyle = 'rgba(251, 191, 36, 0.42)';
      for (const tz of TUNNEL_ZONES) {
        if (tz.axis === 'ew') ctx.fillRect(tz.cx - tz.length * 0.5, tz.cz - tz.halfW, tz.length, tz.halfW * 2);
        else ctx.fillRect(tz.cx - tz.halfW, tz.cz - tz.length * 0.5, tz.halfW * 2, tz.length);
      }

      // Active Race GPS line
      if (s.activeEvent) {
        ctx.strokeStyle = s.activeEvent.accent;
        ctx.lineWidth = 11;
        ctx.beginPath();
        s.activeEvent.waypoints.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.z);
          else ctx.lineTo(p.x, p.z);
        });
        if (s.activeEvent.type === 'circuit') ctx.closePath();
        ctx.stroke();

        const nextWp = s.activeEvent.waypoints[s.raceCheckpoint % s.activeEvent.waypoints.length];
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(nextWp.x, nextWp.z, 18, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Show Open-World Race Event Start Icons
        for (const ev of layout.events) {
          const p = ev.waypoints[0];
          ctx.fillStyle = ev.accent;
          ctx.beginPath();
          ctx.arc(p.x, p.z, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      }

      // Tokyo Tower dot
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(layout.tokyoTowerPos.x, layout.tokyoTowerPos.z, 12, 0, Math.PI * 2);
      ctx.fill();

      // Traffic dots
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      for (const t of s.traffic) {
        ctx.beginPath();
        ctx.arc(t.x, t.z, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // AI Rivals
      for (const r of s.rivals) {
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(r.x, r.z, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.restore();

      // Outer subtle glass bezel
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2);
      ctx.stroke();

      // Player directional arrow fixed at center pointing UP
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#05080f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 7);
      ctx.lineTo(0, 3);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [engineRef]);

  return (
    <div className="flex flex-col items-start gap-2 pointer-events-none">
      <div className="relative rounded-full shadow-2xl overflow-hidden hud-glass p-1">
        <canvas ref={canvasRef} width={174} height={174} className="block w-[156px] h-[156px] sm:w-[174px] sm:h-[174px]" />
      </div>
      <div className="hud-glass px-3 py-1 rounded-md flex items-center gap-2">
        <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
        <div>
          <div className="text-[10px] font-bold tracking-[0.14em] text-white/95 leading-tight">{district}</div>
          <div className="text-[9px] text-sky-300/80 leading-tight">{hiDistrict}</div>
        </div>
      </div>
    </div>
  );
};
