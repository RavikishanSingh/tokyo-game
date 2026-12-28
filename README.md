# TOKYO // HORIZON — Desi Street Racing in Tokyo

Built by [Ravikishan Singh](https://portfolio-ravik.netlify.app/). Set in Tokyo with Hindi labels, tricolor accents, desi storefronts, and marigold gardens.

This folder contains a local replica of the `game 2` project, merged with the car assets supplied for this game. It runs in the browser with React, Three.js, WebGPU and an automatic WebGL2 fallback.

## Game

- Open Tokyo driving world with Shibuya, the bayfront, traffic, weather, races, drift scoring, garage and camera options.
- The original garage cars remain available: Desi Night GT-R, Crimson RX-7 and Falcon V10.
- Six additional cars load when selected: Street Spec, Nissan Skyline GT-R, Porsche 911 GT3, Corvette C7, Mustang GT and Audi R8.
- The user supplied ZIP and RAR contents are extracted under `assets/extracted/`. Browser ready car models are in `public/assets/models/`.

## Run

```bash
npm install
npm run dev
```

Create a production build with:

```bash
npm run build
npm run preview
```

## Controls

- `W/A/S/D` or arrow keys to drive and steer
- `SPACE` for handbrake drift; `SHIFT` for nitro
- `C` to cycle the chase, hood and orbit cameras
- `T` to cycle weather; `H` for headlights
- `M`, `Q` and `E` for transmission controls
- `F` for horn; `R` to reset to the road
- `ESC` to open the garage and settings

The Blender conversion helper is `tools/convert_models.py`. Source FBX, OBJ, ZIP and RAR files remain in the project root and the extracted archive copies remain in `assets/extracted/`.
