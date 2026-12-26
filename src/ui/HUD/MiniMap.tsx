import React, { useEffect, useRef } from 'react';
import { runtimeState } from '../../game/core/GameEngine';
import { MISSION_NPCS, SHOPS } from '../../game/world/WorldData';
import { REAL_TOKYO_OSM } from '../../game/world/OsmCityScene';
import { BAY_SHORE_START_Z } from '../../game/world/WaterSystem';
import { useGameStore } from '../../store/useGameStore';
import { getMissionById } from '../../game/missions/MissionDefinitions';

export const MiniMap: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toggleMap = useGameStore((s) => s.toggleMap);

  useEffect(() => {
    let raf = 0;
    const size = 188;
    const scale = 0.72; // Wide authentic street-map zoom for real Shibuya!

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const px = runtimeState.playerPos.x;
          const pz = runtimeState.playerPos.z;
          const store = useGameStore.getState();

          ctx.clearRect(0, 0, size, size);
          ctx.fillStyle = '#edece6';
          ctx.fillRect(0, 0, size, size);

          const toX = (wx: number) => size / 2 + (wx - px) * scale;
          const toY = (wz: number) => size / 2 + (wz - pz) * scale;

          // Tokyo Bay south waterfront
          const bayY = toY(BAY_SHORE_START_Z);
          if (bayY < size) {
            ctx.fillStyle = '#99c7e8';
            ctx.fillRect(0, Math.max(0, bayY), size, size - Math.max(0, bayY));
          }

          // Real OSM Parks (Miyashita Park & Sakuragaoka)
          ctx.fillStyle = '#c2e0b4';
          for (const pk of REAL_TOKYO_OSM.parks) {
            if (pk.p.length < 3) continue;
            ctx.beginPath();
            ctx.moveTo(toX(pk.p[0][0]), toY(pk.p[0][1]));
            for (let i = 1; i < pk.p.length; i++) ctx.lineTo(toX(pk.p[i][0]), toY(pk.p[i][1]));
            ctx.closePath();
            ctx.fill();
          }

          // Real OSM Building Footprints (1,407 buildings!)
          ctx.fillStyle = '#dad7cf';
          ctx.strokeStyle = '#c9c5bc';
          ctx.lineWidth = 0.5;
          for (const b of REAL_TOKYO_OSM.buildings) {
            if (Math.abs(b.cx - px) > 170 || Math.abs(b.cz - pz) > 170) continue;
            ctx.beginPath();
            ctx.moveTo(toX(b.p[0][0]), toY(b.p[0][1]));
            for (let i = 1; i < b.p.length; i++) ctx.lineTo(toX(b.p[i][0]), toY(b.p[i][1]));
            ctx.closePath();
            ctx.fill();
          }

          // Real OSM Roads (exact 1:1 width match to 3D 4K roads!)
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const r of REAL_TOKYO_OSM.roads) {
            if (r.p.length < 2) continue;
            const isPed = r.t === 'pedestrian';
            ctx.strokeStyle = r.e
              ? isPed
                ? '#c8c4bc'
                : '#f5be52'
              : isPed
                ? '#d7c8b8'
                : '#ffffff';
            ctx.lineWidth = Math.max(isPed ? 1.5 : 2, r.w * scale);
            ctx.beginPath();
            ctx.moveTo(toX(r.p[0][0]), toY(r.p[0][1]));
            for (let i = 1; i < r.p.length; i++) ctx.lineTo(toX(r.p[i][0]), toY(r.p[i][1]));
            ctx.stroke();
          }

          // Shibuya Scramble X crosswalk marker at exact hub (2.0, 0.9)
          const sx = toX(2.0);
          const sy = toY(0.9);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sx - 6, sy - 6);
          ctx.lineTo(sx + 6, sy + 6);
          ctx.moveTo(sx + 6, sy - 6);
          ctx.lineTo(sx - 6, sy + 6);
          ctx.stroke();

          // Real JR Yamanote / Tokyu / Keio Rail Lines
          ctx.strokeStyle = '#6db84b';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          for (const rl of REAL_TOKYO_OSM.rails) {
            if (rl.p.length < 2) continue;
            ctx.beginPath();
            ctx.moveTo(toX(rl.p[0][0]), toY(rl.p[0][1]));
            for (let i = 1; i < rl.p.length; i++) ctx.lineTo(toX(rl.p[i][0]), toY(rl.p[i][1]));
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // Shops / Garage
          for (const shop of SHOPS) {
            ctx.fillStyle = shop.kind === 'garage' ? '#d97706' : shop.kind === 'shop' ? '#16a34a' : '#0284c7';
            ctx.beginPath();
            ctx.arc(toX(shop.x), toY(shop.z), 3, 0, Math.PI * 2);
            ctx.fill();
          }

          // Mission NPCs
          for (const npc of MISSION_NPCS) {
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(toX(npc.x), toY(npc.z), 3.3, 0, Math.PI * 2);
            ctx.fill();
          }

          // Parked cars
          for (const v of Object.values(runtimeState.vehicles)) {
            if (v.occupied) continue;
            ctx.fillStyle = '#334155';
            ctx.fillRect(toX(v.x) - 2, toY(v.z) - 2, 4, 4);
          }

          // GPS Route line
          let targetPt: { x: number; z: number } | null = null;
          let targetColor = '#2563eb';
          if (store.activeMission) {
            const def = getMissionById(store.activeMission.id);
            const cp = def?.checkpoints[store.activeMission.checkpointIndex];
            if (cp) {
              targetPt = { x: cp.x, z: cp.z };
              targetColor = cp.isUnderwater ? '#0284c7' : '#d97706';
            }
          } else if (store.customWaypoint) {
            targetPt = { x: store.customWaypoint.x, z: store.customWaypoint.z };
          }
          if (targetPt) {
            const tx = toX(targetPt.x);
            const ty = toY(targetPt.z);
            ctx.strokeStyle = targetColor;
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(size / 2, size / 2);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = targetColor;
            ctx.beginPath();
            ctx.arc(Math.max(8, Math.min(size - 8, tx)), Math.max(8, Math.min(size - 8, ty)), 4.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Player blue nav arrow
          ctx.save();
          ctx.translate(size / 2, size / 2);
          ctx.rotate(-runtimeState.playerYaw + Math.PI);
          ctx.fillStyle = '#2563eb';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(5, 6);
          ctx.lineTo(0, 3);
          ctx.lineTo(-5, 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.fillRect(size / 2 - 9, 4, 18, 13);
          ctx.fillStyle = '#1e293b';
          ctx.font = '700 10px "Space Grotesk", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('N', size / 2, 14);
        }
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <button
      onClick={() => toggleMap(true)}
      title="Open Real Shibuya Tokyo Map [M]"
      className="relative group rounded-xl overflow-hidden p-1 bg-white/90 shadow-lg border-2 border-white cursor-pointer transition hover:scale-[1.02]"
    >
      <canvas ref={canvasRef} width={188} height={188} className="block w-[164px] h-[164px] sm:w-[188px] sm:h-[188px] rounded-lg" />
      <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/80 text-[10px] font-mono text-white">
        [M] MAP
      </div>
    </button>
  );
};
