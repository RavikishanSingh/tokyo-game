import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin, Navigation, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { runtimeState } from '../../game/core/GameEngine';
import { MISSION_NPCS, SHOPS } from '../../game/world/WorldData';
import { REAL_TOKYO_OSM } from '../../game/world/OsmCityScene';
import { BAY_SHORE_START_Z } from '../../game/world/WaterSystem';
import { getMissionById } from '../../game/missions/MissionDefinitions';

const REAL_MAP_LABELS = [
  { name: 'Shibuya Scramble 渋谷スクランブル', x: 2, z: 1, major: true },
  { name: 'SHIBUYA 109', x: -162, z: -12 },
  { name: 'MAGNET SHIBUYA', x: 34, z: -41 },
  { name: 'Cerulean Tower', x: -112, z: 348 },
  { name: 'Shibuya FUKURAS', x: -35, z: 205 },
  { name: 'Shibuya Mark City', x: -99, z: 105 },
  { name: 'Shibuya Cross Tower', x: 434, z: 79 },
  { name: 'Miyashita Park', x: 112, z: -195 },
  { name: 'Dogen-zaka 道玄坂', x: -250, z: 45 },
  { name: 'Meiji-dori 明治通り', x: 162, z: -38 },
  { name: 'Tokyo Bay Waterfront 東京湾', x: 0, z: 565, major: true },
];

export const FullMap: React.FC = () => {
  const mapOpen = useGameStore((s) => s.mapOpen);
  const toggleMap = useGameStore((s) => s.toggleMap);
  const customWaypoint = useGameStore((s) => s.customWaypoint);
  const setCustomWaypoint = useGameStore((s) => s.setCustomWaypoint);
  const activeMission = useGameStore((s) => s.activeMission);
  const pushToast = useGameStore((s) => s.pushToast);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(0.88);
  const [pan, setPan] = useState({ x: 0, z: 60 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; startPanX: number; startPanZ: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanZ: 0,
    moved: false,
  });

  useEffect(() => {
    if (!mapOpen) return;
    let raf = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const w = canvas.width;
        const h = canvas.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          ctx.fillStyle = '#eeece6';
          ctx.fillRect(0, 0, w, h);

          const toX = (wx: number) => w / 2 + (wx - pan.x) * zoom;
          const toY = (wz: number) => h / 2 + (wz - pan.z) * zoom;

          // Tokyo Bay south waterfront
          const bayY = toY(BAY_SHORE_START_Z);
          ctx.fillStyle = '#99c7e8';
          ctx.fillRect(0, bayY, w, h - bayY);
          ctx.fillStyle = '#f2e7cb';
          ctx.fillRect(toX(-48), toY(BAY_SHORE_START_Z), 96 * zoom, 12 * zoom);
          ctx.fillStyle = '#d6cfc2';
          ctx.fillRect(toX(-5.2), toY(BAY_SHORE_START_Z), 10.4 * zoom, 64 * zoom);

          // Real OSM Parks
          ctx.fillStyle = '#c2e0b4';
          for (const pk of REAL_TOKYO_OSM.parks) {
            if (pk.p.length < 3) continue;
            ctx.beginPath();
            ctx.moveTo(toX(pk.p[0][0]), toY(pk.p[0][1]));
            for (let i = 1; i < pk.p.length; i++) ctx.lineTo(toX(pk.p[i][0]), toY(pk.p[i][1]));
            ctx.closePath();
            ctx.fill();
          }

          // ALL 1,407 Real OSM Shibuya Building Footprints!
          ctx.fillStyle = '#dbd8d0';
          ctx.strokeStyle = '#c5c1b8';
          ctx.lineWidth = 0.7;
          for (const b of REAL_TOKYO_OSM.buildings) {
            ctx.beginPath();
            ctx.moveTo(toX(b.p[0][0]), toY(b.p[0][1]));
            for (let i = 1; i < b.p.length; i++) ctx.lineTo(toX(b.p[i][0]), toY(b.p[i][1]));
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }

          // ALL 408 Real OSM Curved Roads (exact 1:1 width match to 3D 4K roads!)
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const r of REAL_TOKYO_OSM.roads) {
            if (r.p.length < 2) continue;
            const isPed = r.t === 'pedestrian';
            ctx.strokeStyle = r.e
              ? isPed
                ? '#9ca3af'
                : '#d9931c'
              : isPed
                ? '#bfa995'
                : '#b8bec6';
            ctx.lineWidth = Math.max(1.8, r.w * zoom + 1.4);
            ctx.beginPath();
            ctx.moveTo(toX(r.p[0][0]), toY(r.p[0][1]));
            for (let i = 1; i < r.p.length; i++) ctx.lineTo(toX(r.p[i][0]), toY(r.p[i][1]));
            ctx.stroke();

            ctx.strokeStyle = r.e
              ? isPed
                ? '#e5e7eb'
                : '#f5be52'
              : isPed
                ? '#e6d6c4'
                : '#ffffff';
            ctx.lineWidth = Math.max(1.2, r.w * zoom);
            ctx.beginPath();
            ctx.moveTo(toX(r.p[0][0]), toY(r.p[0][1]));
            for (let i = 1; i < r.p.length; i++) ctx.lineTo(toX(r.p[i][0]), toY(r.p[i][1]));
            ctx.stroke();
          }

          // Shibuya Scramble diagonal X crosswalk at exact (2.0, 0.9)
          const scx = toX(2.0);
          const scy = toY(0.9);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = Math.max(1.5, 1.4 * zoom);
          ctx.beginPath();
          ctx.moveTo(scx - 10 * zoom, scy - 10 * zoom);
          ctx.lineTo(scx + 10 * zoom, scy + 10 * zoom);
          ctx.moveTo(scx + 10 * zoom, scy - 10 * zoom);
          ctx.lineTo(scx - 10 * zoom, scy + 10 * zoom);
          ctx.stroke();

          // Real JR Yamanote / Tokyu / Keio Rail Tracks
          ctx.strokeStyle = '#6db84b';
          ctx.lineWidth = 3;
          ctx.setLineDash([7, 5]);
          for (const rl of REAL_TOKYO_OSM.rails) {
            if (rl.p.length < 2) continue;
            ctx.beginPath();
            ctx.moveTo(toX(rl.p[0][0]), toY(rl.p[0][1]));
            for (let i = 1; i < rl.p.length; i++) ctx.lineTo(toX(rl.p[i][0]), toY(rl.p[i][1]));
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // Real landmark labels
          ctx.textAlign = 'center';
          for (const lm of REAL_MAP_LABELS) {
            ctx.font = lm.major ? '700 12px "Space Grotesk", sans-serif' : '600 10px "Space Grotesk", sans-serif';
            ctx.fillStyle = lm.major ? '#0f172a' : '#334155';
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 3;
            ctx.strokeText(lm.name, toX(lm.x), toY(lm.z));
            ctx.fillText(lm.name, toX(lm.x), toY(lm.z));
          }

          // Shops & Garage
          for (const shop of SHOPS) {
            ctx.fillStyle =
              shop.kind === 'garage'
                ? '#d97706'
                : shop.kind === 'safehouse'
                  ? '#7c3aed'
                  : shop.kind === 'shop'
                    ? '#16a34a'
                    : '#0284c7';
            ctx.beginPath();
            ctx.arc(toX(shop.x), toY(shop.z), 5.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          // Mission NPCs
          for (const npc of MISSION_NPCS) {
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(toX(npc.x), toY(npc.z), 6, 0, Math.PI * 2);
            ctx.fill();
          }

          // Parked vehicles
          for (const v of Object.values(runtimeState.vehicles)) {
            if (v.occupied) continue;
            ctx.fillStyle = '#334155';
            ctx.fillRect(toX(v.x) - 3.5, toY(v.z) - 3.5, 7, 7);
          }

          // Custom GPS Waypoint
          if (customWaypoint) {
            const wx = toX(customWaypoint.x);
            const wy = toY(customWaypoint.z);
            ctx.strokeStyle = '#2563eb';
            ctx.setLineDash([6, 4]);
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(toX(runtimeState.playerPos.x), toY(runtimeState.playerPos.z));
            ctx.lineTo(wx, wy);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(wx, wy, 8, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Active mission marker
          if (activeMission) {
            const def = getMissionById(activeMission.id);
            const cp = def?.checkpoints[activeMission.checkpointIndex];
            if (cp) {
              ctx.strokeStyle = cp.isUnderwater ? '#0284c7' : '#d97706';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(toX(cp.x), toY(cp.z), 10, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = '#1e293b';
              ctx.font = '700 11px "Space Grotesk", sans-serif';
              ctx.fillText(cp.label, toX(cp.x), toY(cp.z) - 14);
            }
          }

          // Player arrow
          ctx.save();
          ctx.translate(toX(runtimeState.playerPos.x), toY(runtimeState.playerPos.z));
          ctx.rotate(-runtimeState.playerYaw + Math.PI);
          ctx.fillStyle = '#2563eb';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(7, 8);
          ctx.lineTo(0, 4);
          ctx.lineTo(-7, 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [mapOpen, pan, zoom, customWaypoint, activeMission]);

  if (!mapOpen) return null;

  const handleMouseDown = (e: React.MouseEvent) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: pan.x,
      startPanZ: pan.z,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    setPan({ x: dragRef.current.startPanX - dx / zoom, z: dragRef.current.startPanZ - dy / zoom });
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * canvasRef.current.width;
      const sy = ((e.clientY - rect.top) / rect.height) * canvasRef.current.height;
      const wx = pan.x + (sx - canvasRef.current.width / 2) / zoom;
      const wz = pan.z + (sy - canvasRef.current.height / 2) / zoom;
      setCustomWaypoint({ x: wx, y: 0.5, z: wz });
      pushToast('GPS Waypoint Set', 'cyan', `(${Math.round(wx)}, ${Math.round(wz)})`);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-5xl h-[86vh] bg-white text-slate-900 shadow-2xl rounded-2xl overflow-hidden flex flex-col border border-slate-200">
        <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Navigation className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-sm font-bold tracking-wide text-slate-900">
                Real Shibuya, Tokyo Map · 東京都渋谷区 (1,407 buildings · 408 roads)
              </h2>
              <p className="text-[11px] text-slate-500">
                Drag to pan · Scroll to zoom · Click anywhere to place GPS pin · © OpenStreetMap contributors
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {customWaypoint && (
              <button
                onClick={() => setCustomWaypoint(null)}
                className="px-3 py-1.5 rounded-lg bg-red-50 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-100"
              >
                Clear Pin
              </button>
            )}
            <button
              onClick={() => setPan({ x: runtimeState.playerPos.x, z: runtimeState.playerPos.z })}
              className="p-2 rounded-lg bg-slate-100 text-blue-600 hover:bg-slate-200"
              title="Center on Player"
            >
              <Crosshair className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(3.5, z + 0.25))}
              className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.45, z - 0.25))}
              className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={() => toggleMap(false)}
              className="p-2 rounded-lg bg-slate-900 text-white hover:bg-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 overflow-hidden">
          <canvas
            ref={canvasRef}
            width={1024}
            height={700}
            className="w-full h-full object-cover cursor-crosshair"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              dragRef.current.active = false;
            }}
            onWheel={(e) => {
              setZoom((z) => Math.max(0.45, Math.min(3.5, z - e.deltaY * 0.0008)));
            }}
          />

          <div className="absolute bottom-4 left-4 bg-white/95 shadow-lg border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap gap-3 text-[11px] text-slate-700 font-medium">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> You</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-600" /> NPC</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-600" /> Garage</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-green-600" /> Konbini</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-1 bg-[#6db84b] rounded" /> Real JR / Tokyu Rail</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-1.5 bg-[#f5be52] rounded" /> Shuto Expressway</span>
            <span className="flex items-center gap-1.5"><MapPin className="w-3 h-3 text-amber-600" /> Objective</span>
          </div>
        </div>
      </div>
    </div>
  );
};
