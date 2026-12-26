# Tokyo Open World

A browser-based 3D open-world action adventure set in real **Shibuya, Tokyo**, built with **React 18, TypeScript, Vite, Three.js, React Three Fiber, Drei, Rapier 3D, Zustand, and Tailwind CSS**.

Explore Shibuya on foot or behind the wheel, swim and dive in Tokyo Bay, take on missions, earn Yen, switch between crisp **4K OSM architecture** and **MLIT Project PLATEAU** photo-textured tiles, and deploy straight to Netlify.

---

## Features

### Real Shibuya Open World
- **1:1 OpenStreetMap Geometry (`realTokyoOsm.json`):** 1,407 building footprints, 408 curved roads across 5 tiers (`primary`, `secondary`, `tertiary`, `local`, and `pedestrian`), elevated Shuto Expressway viaducts, 60 rail tracks, parks, and a moving JR Yamanote Line train.
- **Exact 1:1 Roads, Crossings & Maps:** Raised 3D concrete curbs, asphalt intersection hub discs closing junctions cleanly, Center-gai brick/stone pedestrian mall, and a Shibuya Scramble Crossing decal drawn from the exact incoming road arm angles at `(2.0, 0.9)`. Both the HUD MiniMap and full-screen GPS map (`M`) match the 3D road widths 1:1.
- **4K PBR Texture Pipeline (`public/assets/textures/4k/`):**
  - `4096×4096` albedo maps for 4-lane Japanese arterials, 2-lane avenues, side streets (with *U-ji-ko* gutters & manholes), pedestrian promenades, sidewalks (with *tenji* tactile blocks), and the 5-arm Shibuya Scramble Crossing.
  - `2048×4096` architectural facade albedo sets (`glass`, `concrete`, `warmtile`, `dark`) paired with normal and packed metallic/roughness maps and real-world metric UVs (~3.4m/story with ground-floor retail lobbies).
  - Switchable in **Settings** between **`4K Crisp OSM`** (default) and **`PLATEAU Photo`** (MLIT Project PLATEAU tiles).
- **Landmarks & Waterfront:** Tokyo Tower, Rainbow Bridge, distant Mount Fuji silhouette, Tokyo Bay boardwalk, beach swim ramp, lookout pier, and Fresnel-reflective animated water.

### Gameplay Systems
- **Character Movement:** Walk, jog, sprint (`Shift`), jump (`Space`), crouch (`C`), swim on the surface, dive underwater (`C`) with oxygen meter, flashlight (`G`), third-person & first-person camera modes (`V`), pointer lock with seamless mouse-drag fallback, and scroll zoom.
- **Vehicles (6 Classes):** `Apex 458 Spider`, `Tokyo Crown Taxi`, `Akiba Volt Kei`, `Shinjuku Apex RS`, `Odaiba Cruiser AWD`, and `MPD Interceptor` — Rapier physics, drift handbrake (`Space`), headlights (`L`), horn (`H`), fuel/damage, reset (`R`), and garage purchasing/repair/summoning.
- **Living City & Missions:** Mission NPCs, casual Tokyo commuters, left-side Japanese traffic obeying Scramble signals, MPD police patrol/pursuit (`0–5` Wanted Stars with a Peaceful Mode toggle), 5 playable missions, `¥100,000` starting wallet, shops/vending machines, inventory, safehouse, procedural Web Audio, mobile touch controls, and 3-slot **IndexedDB** persistence.

### 15 Graphics Features (`src/game/graphics/`)
| # | Feature | Implementation | Preset / Toggle |
| --- | --- | --- | --- |
| 1 | Procedural Instancing | `ProceduralInstancing.tsx` (bollards, rooftop HVAC, boulevard trees) | All |
| 2 | PBR Textures | `public/assets/textures/4k/`, `src/utils/textures.ts`, GLB materials | All |
| 3 | Planar Reflections | `PlanarReflectionLayer.tsx` (`MeshReflectorMaterial` puddles & bay skim) | Med+ (toggle) |
| 4 | Emissive Bloom | `PostProcessingPipeline.tsx` (HDR `EffectComposer` + `UnrealBloomPass`) | Med+ (toggle) |
| 5 | Volumetric Light | `VolumetricEffects.tsx` (additive Fresnel streetlamp light shafts) | All |
| 6 | Colour Grading | `PostProcessingPipeline.tsx` (split-tone, contrast, vignette + ACES) | Med+ |
| 7 | Photoscanned Assets | MLIT Project PLATEAU Shibuya tiles (`EXT_meshopt_compression` + WebP) | Toggle (`PLATEAU Photo`) |
| 8 | Clearcoat Flake Shader | `ClearcoatFlakeMaterial.ts` (`onBeforeCompile` metallic micro-flake) | All (`car_sports.glb`) |
| 9 | Real-Time Reflections | `RealTimeReflections.tsx` (live `CubeCamera` + `PMREMGenerator`) | High+ (toggle) |
| 10 | Parallax Occlusion Mapping | `ParallaxOcclusionMaterial.tsx` (8-layer ray-marched granite pavers) | All |
| 11 | Cascaded Shadow Maps | `CascadedShadows.tsx` (3-cascade Three.js `CSM`, 0–320m) | High+ (toggle) |
| 12 | Leaf Translucency (SSS) | `ProceduralInstancing.tsx` (backlit foliage subsurface shader) | All |
| 13 | Volumetric Smoke | `VolumetricEffects.tsx` (drift tire smoke & subway vent steam) | All |
| 14 | God Rays | `PostProcessingPipeline.tsx` (16-tap radial crepuscular sun shafts) | Med+ (toggle) |
| 15 | Velocity Motion Blur | `PostProcessingPipeline.tsx` (speed + camera yaw edge-masked blur) | Med+ (toggle) |

> **Tip:** Press `F3` in-game to view FPS and draw calls, or open `Esc` → **Settings** to switch between `Low / Medium / High / Ultra` and toggle individual passes.

---

## Controls

| Key | Action |
| --- | --- |
| `W A S D` / Arrows | Move / Accelerate, Brake & Steer |
| `Shift` | Sprint |
| `Space` | Jump / Handbrake Drift / Surface (in water) |
| `C` | Crouch / Dive underwater |
| `E` | Interact / Enter vehicle |
| `F` | Exit vehicle |
| `V` | Toggle First-Person / Third-Person camera |
| `G` | Toggle flashlight |
| `L` | Toggle vehicle headlights |
| `H` | Honk horn |
| `R` | Reset vehicle upright |
| `M` | Full-screen GPS map (click to set waypoint) |
| `Tab` | Phone OS (Missions / Inventory / Garage) |
| `Esc` / `P` | Pause menu & Settings |
| `F3` | Toggle performance monitor |
| Mouse / Wheel | Camera orbit (click to lock or drag) / Zoom |

Keybindings can be rebound inside **Settings**.

---

## Local Development

**Requirements:** Node.js 22+ (or 18+), npm. Python 3 with `pillow` and `numpy` is only needed if regenerating the 4K textures.

```bash
# Install dependencies
npm install

# Start dev server (http://localhost:5173)
npm run dev

# Type-check & build for production
npm run typecheck
npm run build

# Preview production build
npm run preview
```

### Asset Regeneration Scripts
```bash
# Regenerate 4K road, sidewalk, Scramble, and building facade PBR textures
python scripts/generate-4k-textures.py

# Regenerate procedural GLB assets into public/assets/models/
npm run build:assets
```

---

## Deploy on Netlify

This repository includes a ready-to-use [`netlify.toml`](./netlify.toml):
- **Build command:** `npm run build` (`NODE_VERSION = "22"`)
- **Publish directory:** `dist`
- **SPA fallback:** `/* → /index.html` (`200`)
- **Headers:** `model/gltf-binary` & `application/wasm` MIME types plus long-term immutable caching for `/assets/models/*.glb`, `/assets/textures/*`, and `/draco/*`.

To deploy:
1. Go to [app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project**.
2. Select **`RavikishanSingh/tokyo-game`** (`main` branch).
3. Keep the defaults detected from `netlify.toml` and click **Deploy site**.

---

## Project Structure

```text
public/
  assets/models/       # Validated .glb vehicles, landmarks, props & PLATEAU tiles
  assets/textures/4k/  # 4K PBR roads, Scramble Crossing, sidewalk & facade textures
  draco/               # Three.js Draco mesh decoder files
scripts/
  generate-4k-textures.py
  build-glb-assets.mjs
src/
  game/
    audio/             # Procedural Web Audio engine, horn, rain & ambience
    core/              # GameConfig, GameEngine runtime state, WorldBridge
    economy/           # Yen wallet, shops, garage & safehouse purchases
    graphics/          # CSM, Bloom, God Rays, Motion Blur, POM, Flake, CubeCamera, SSS
    interaction/       # Contextual E-key interaction framework
    missions/          # 5 playable missions & objective markers
    npc/               # Pedestrians, left-side traffic AI & MPD police pursuit
    player/            # Rapier player controller, animations & cameras
    save/              # 3-slot versioned IndexedDB saves
    vehicles/          # Vehicle configs, physics controller & GLB/fallback meshes
    world/             # RealShibuya4K, OsmCityScene, DayNight, Weather & WaterSystem
  store/               # Zustand UI & game state
  types/               # Shared TypeScript interfaces
  ui/                  # HUD, MiniMap, FullMap, Phone OS, Menus & MobileControls
  utils/               # Math helpers & procedural PBR CanvasTextures
```

---

## Data & Asset Attributions

- **OpenStreetMap** building footprints, roads, rails & parks — `© OpenStreetMap contributors` (`ODbL`).
- **MLIT Project PLATEAU** Tokyo 3D building tiles (`plateau_shibuya_*.glb`) — `CC-BY-4.0`.
- **CC0 Vehicles & Props** (`mint.gg/free-3d-models`) — `CC0 1.0`.
- **Sample Models** (`car_sports.glb` / `ferrari.glb`, `human_player.glb` / `Soldier.glb`, `human_ped.glb` / `CesiumMan.glb`) — Three.js examples (`MIT`) and Khronos glTF-Sample-Assets (`CC BY 4.0`).

---

## License

Code is provided as-is for personal and educational use; third-party 3D models and map data remain under their respective licenses listed above.
