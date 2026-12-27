# SHUTO // HORIZON — Verdant Cyberpunk Tokyo

An open-world racing game built from scratch with **Blender 5.3**, **Three.js 0.170**, **WebGPU** (with automatic WebGL2 fallback), **TypeScript**, **React**, and **Tailwind CSS** — zero external assets.

## Features
- **Custom Blender 5.3.1 Asset Pipeline** (`tools/blender/`): 39 exported `.glb` models including 3 sculpted sports cars (*Kitsune GT-R*, *Akatsuki RX-7*, *Hayabusa V10*), 5 curved traffic vehicles, cyberpunk-nature megastructures, sky-bridges, volcanic karst mountains, Torii gates, Tokyo Tower, street furniture, articulated robotic dragons, autonomous mech walkers, hover drones, techwear citizens, sika deer, cranes, and koi fish.
- **Procedural PBR Textures & Signage** (`tools/generate_textures.py`, `tools/generate_cyber_textures.py`): 79 generated textures including asphalt/puddle maps, daylight-clean building facades + emissive maps, Japanese neon signage, giant curved media screens, highway gantries, alpha-tested sakura/ginkgo/banyan/fern foliage cards, hanging vine curtains, 1024px volcanic basalt rock, and cyber armor panels.
- **WebGPU TSL Rendering**: Volumetric FBM clouds, Rayleigh/Mie sky dome, wet asphalt with Fresnel-gated real-time planar reflections and raindrop ripples, translucent TSL waterfalls, open emerald koi river, selective HDR bloom, and 4 weather/time presets (*Midnight Rain*, *Golden Hour*, *Tokyo Morning*, *Typhoon Storm*).
- **Physics, Audio & AI**: 120 Hz fixed-timestep vehicle physics with suspension pitch/roll/heave, wet-coupled drifting, nitro boost, manual/automatic gearbox, procedural Web Audio engine synthesis, left-hand Tokyo traffic obeying signals, animated crowds with dynamic rain umbrellas, and 3 racing/drift events against AI rivals.

## Commands
```bash
npm install
npm run dev       # Start dev server
npm run build     # Typecheck + production build
npm run preview   # Preview production build
```

### Regenerate Assets (Optional)
```bash
python tools/generate_textures.py
python tools/generate_cyber_textures.py
blender --background --python tools/blender/build_vehicles_aaa.py
blender --background --python tools/blender/build_world_aaa.py
blender --background --python tools/blender/build_creatures_aaa.py
```

## Controls
- `W/A/S/D` or Arrow Keys — Drive & steer
- `SPACE` — Handbrake drift
- `SHIFT` — Nitro boost
- `C` — Cycle camera (`chase_near` / `chase_far` / `hood` / `orbit`)
- `T` — Cycle weather preset
- `H` — Toggle headlights
- `M` / `Q` / `E` — Manual transmission & shift
- `F` — Horn
- `R` — Reset to road
- `ESC` — Garage, paint, fast travel, races & graphics settings
