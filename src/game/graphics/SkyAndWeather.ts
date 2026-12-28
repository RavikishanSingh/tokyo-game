import * as THREE from 'three/webgpu';
import {
  Fn,
  uniform,
  vec3,
  vec2,
  float,
  mix,
  smoothstep,
  clamp,
  pow,
  max,
  dot,
  normalize,
  sin,
  cos,
  fract,
  floor,
  abs,
  positionLocal,
  time,
} from 'three/tsl';
import { WEATHER_ORDER, WEATHER_PRESETS, WeatherPresetConfig, WeatherPresetId } from '../types';

/**
 * WebGPU TSL Volumetric Cloud & Atmospheric Sky Dome.
 * Renders Rayleigh + Mie horizon scattering, sun/moon disc, night stars,
 * multi-layer animated FBM volumetric clouds with directional silver-lining,
 * and storm lightning flashes. Drives synchronized lights, fog, and dynamic IBL!
 */
export class SkyAndWeather {
  readonly skyMesh: THREE.Mesh;
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;

  private uSunDir = uniform(new THREE.Vector3(-0.4, 0.2, -0.8));
  private uSkyTop = uniform(new THREE.Color('#060a18'));
  private uSkyHorizon = uniform(new THREE.Color('#23244a'));
  private uSunColor = uniform(new THREE.Color('#7ea2f0'));
  private uCloudCover = uniform(0.72);
  private uStarVis = uniform(0.95);
  private uLightning = uniform(0.0);
  private uCloudLit = uniform(new THREE.Color('#4a5680'));
  private uCloudDark = uniform(new THREE.Color('#0d1224'));

  public currentPresetId: WeatherPresetId = 'light_rain';
  public currentConfig: WeatherPresetConfig = { ...WEATHER_PRESETS.light_rain };
  private targetConfig: WeatherPresetConfig = WEATHER_PRESETS.light_rain;
  private pmremScene: THREE.Scene;
  private envSkyMesh: THREE.Mesh;
  private lightningTimer = 4.6;
  public lightningFlash = 0.0;
  public thunderDelayQueue: number[] = []; // Realistic distance-delayed thunder triggers!
  private lastEnvUpdatePreset: WeatherPresetId | null = null;
  private envSunElevSnap = 0;
  public sunDirection = new THREE.Vector3(-0.4, 0.5, -0.7).normalize();

  // Dynamic values read by renderer/engine/materials
  public wetness = WEATHER_PRESETS.light_rain.wetness;
  public roadWetness = WEATHER_PRESETS.light_rain.wetness; // Asymmetric wet-fast / dry-slow!
  public rainIntensity = WEATHER_PRESETS.light_rain.rainIntensity;
  public windSpeed = WEATHER_PRESETS.light_rain.windSpeed;
  public windGust = 0;
  public windDir = new THREE.Vector2(-0.86, -0.51).normalize();
  public autoWeather = false;
  private autoTimer = 42;
  public neonBoost = WEATHER_PRESETS.light_rain.neonBoost;
  public exposure = WEATHER_PRESETS.light_rain.exposure;
  public bloomStrength = WEATHER_PRESETS.light_rain.bloomStrength;
  public headlightsOn = WEATHER_PRESETS.light_rain.headlightsOn;

  constructor(scene: THREE.Scene) {
    const skyGeo = new THREE.SphereGeometry(980, 48, 32);
    const skyMat = new THREE.MeshBasicNodeMaterial();
    skyMat.side = THREE.BackSide;
    skyMat.depthWrite = false;
    skyMat.fog = false;

    const uSunDir = this.uSunDir;
    const uSkyTop = this.uSkyTop;
    const uSkyHorizon = this.uSkyHorizon;
    const uSunColor = this.uSunColor;
    const uCloudCover = this.uCloudCover;
    const uStarVis = this.uStarVis;
    const uLightning = this.uLightning;
    const uCloudLit = this.uCloudLit;
    const uCloudDark = this.uCloudDark;

    // Fast GPU value-noise 2D for silky multi-octave volumetric clouds
    const hash2 = Fn(([p]: [any]) => {
      return fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
    });

    const vnoise = Fn(([p]: [any]) => {
      const i = floor(p);
      const f = fract(p);
      const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
      const a = hash2(i);
      const b = hash2(i.add(vec2(1.0, 0.0)));
      const c = hash2(i.add(vec2(0.0, 1.0)));
      const d = hash2(i.add(vec2(1.0, 1.0)));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    });

    const fbmClouds = Fn(([p]: [any]) => {
      const v0 = vnoise(p).mul(0.50);
      const p1 = p.mul(2.04).add(vec2(17.3, 9.2));
      const v1 = vnoise(p1).mul(0.27);
      const p2 = p1.mul(2.11).add(vec2(5.1, 23.7));
      const v2 = vnoise(p2).mul(0.14);
      const p3 = p2.mul(2.07).add(vec2(11.4, 3.8));
      const v3 = vnoise(p3).mul(0.09);
      return v0.add(v1).add(v2).add(v3);
    });

    skyMat.colorNode = Fn(() => {
      const dir = normalize(positionLocal);
      const h = clamp(dir.y, 0.0, 1.0);
      const horizonCurve = pow(float(1.0).sub(h), 2.35);

      // Rayleigh zenith -> horizon gradient
      const baseSky = mix(uSkyTop, uSkyHorizon, horizonCurve);

      // Subtle atmospheric city-glow band along horizon during night/rain
      const cityGlow = pow(float(1.0).sub(abs(dir.y)), 6.5).mul(uStarVis).mul(0.32);
      const neonHorizon = vec3(0.42, 0.16, 0.44).mul(cityGlow);

      // Mie scattering sun/moon halo + crisp disc
      const sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
      const sunHalo = pow(sunDot, 10.0).mul(0.42).add(pow(sunDot, 96.0).mul(0.75));
      const sunDisc = smoothstep(0.9985, 0.9996, sunDot).mul(2.8);
      const skyWithSun = baseSky.add(neonHorizon).add(uSunColor.mul(sunHalo.add(sunDisc)));

      // Crisp procedural night starfield above horizon
      const starUv = dir.xz.div(max(dir.y, 0.18)).mul(92.0);
      const starCell = floor(starUv);
      const starProb = hash2(starCell);
      const starOn = smoothstep(0.9935, 0.999, starProb);
      const starFade = smoothstep(0.06, 0.35, dir.y).mul(uStarVis).mul(float(1.0).sub(uCloudCover.mul(0.72)));
      const stars = vec3(0.88, 0.93, 1.0).mul(starOn).mul(starFade).mul(1.1);

      // Projected dual-layer volumetric clouds (high wispy cirrus + lower billowing cumulus!)
      const proj = dir.xz.div(max(dir.y.add(0.14), 0.14));
      const drift = vec2(time.mul(0.022), time.mul(0.011));
      const driftHigh = vec2(time.mul(0.008), time.mul(-0.005));
      const uv0 = proj.mul(1.15).add(drift);
      const d0 = fbmClouds(uv0);
      const threshold = float(0.82).sub(uCloudCover.mul(0.56));
      const density = smoothstep(threshold, threshold.add(0.30), d0);

      // Subtle high-altitude cirrus veil
      const cirrus = smoothstep(0.54, 0.88, fbmClouds(proj.mul(2.1).add(driftHigh))).mul(0.28);

      // Directional self-shadow sample toward sun (gives genuine 3D billow volume!)
      const sunOffset = normalize(uSunDir).xz.mul(0.18);
      const dSun = fbmClouds(uv0.add(sunOffset));
      const shadowLit = clamp(float(0.68).add(d0.sub(dSun).mul(2.6)), 0.08, 1.0);
      const silverLining = pow(sunDot, 5.0).mul(float(1.0).sub(density.mul(0.55))).mul(0.75);

      // Base -> sunlit ridge -> lightning flash inside thunderheads
      const cloudCol = mix(uCloudDark, uCloudLit, shadowLit)
        .add(uSunColor.mul(silverLining))
        .add(vec3(0.78, 0.86, 1.0).mul(uLightning).mul(float(1.15).sub(density.mul(0.35))));

      const cloudFade = smoothstep(0.015, 0.22, dir.y);
      const cirrusCol = mix(uSkyHorizon, uCloudLit, 0.65);
      const withCirrus = mix(skyWithSun.add(stars), cirrusCol, cirrus.mul(cloudFade));
      const finalCol = mix(withCirrus, cloudCol, density.mul(cloudFade).mul(0.92));

      return finalCol;
    })();

    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -100;
    scene.add(this.skyMesh);

    // Lightweight mirror sky scene for fast PMREM IBL generation
    this.pmremScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 24, 16);
    this.envSkyMesh = new THREE.Mesh(
      envGeo,
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x101830 })
    );
    this.pmremScene.add(this.envSkyMesh);

    // Primary shadow-casting directional light (tight crisp 1024px frustum following player!)
    this.sunLight = new THREE.DirectionalLight('#8cb0f8', 1.15);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const shR = 46;
    this.sunLight.shadow.camera.left = -shR;
    this.sunLight.shadow.camera.right = shR;
    this.sunLight.shadow.camera.top = shR;
    this.sunLight.shadow.camera.bottom = -shR;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.06;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Sky/ground hemisphere fill light (cool indigo/azure top, warm neon asphalt bounce below)
    this.hemiLight = new THREE.HemisphereLight('#5c7bb8', '#332240', 0.92);
    scene.add(this.hemiLight);

    // Atmospheric distance fog
    this.fog = new THREE.FogExp2('#0e162a', 0.0019);
    scene.fog = this.fog;

    this.applyPresetImmediate('light_rain');
  }

  public setPreset(id: WeatherPresetId) {
    this.currentPresetId = id;
    this.targetConfig = WEATHER_PRESETS[id];
  }

  public setAutoWeather(enabled: boolean) {
    this.autoWeather = enabled;
    this.autoTimer = 38;
  }

  public cyclePreset(): WeatherPresetId {
    const idx = (WEATHER_ORDER.indexOf(this.currentPresetId) + 1) % WEATHER_ORDER.length;
    this.setPreset(WEATHER_ORDER[idx]);
    return WEATHER_ORDER[idx];
  }

  public applyPresetImmediate(id: WeatherPresetId) {
    this.currentPresetId = id;
    this.targetConfig = WEATHER_PRESETS[id];
    this.currentConfig = { ...this.targetConfig };
    this.roadWetness = this.targetConfig.wetness;
    this.windSpeed = this.targetConfig.windSpeed;
    this.syncUniforms();
  }

  public update(dt: number, cameraPos: THREE.Vector3, playerPos: THREE.Vector3, elapsedTime = 0) {
    // Keep sky dome locked around camera
    this.skyMesh.position.copy(cameraPos);

    // Optional seamless dynamic AUTO weather evolution!
    if (this.autoWeather) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        this.autoTimer = 36 + Math.random() * 24;
        this.cyclePreset();
      }
    }

    // Smoothly blend weather parameters
    const k = Math.min(1, dt * 0.65);
    const c = this.currentConfig;
    const t = this.targetConfig;
    const lerpNum = (a: number, b: number) => a + (b - a) * k;

    c.sunElevation = lerpNum(c.sunElevation, t.sunElevation);
    c.sunAzimuth = lerpNum(c.sunAzimuth, t.sunAzimuth);
    c.rainIntensity = lerpNum(c.rainIntensity, t.rainIntensity);
    c.cloudCoverage = lerpNum(c.cloudCoverage, t.cloudCoverage);
    c.windSpeed = lerpNum(c.windSpeed, t.windSpeed);
    c.fogDensity = lerpNum(c.fogDensity, t.fogDensity);
    c.sunIntensity = lerpNum(c.sunIntensity, t.sunIntensity);
    c.ambientIntensity = lerpNum(c.ambientIntensity, t.ambientIntensity);
    c.neonBoost = lerpNum(c.neonBoost, t.neonBoost);
    c.exposure = lerpNum(c.exposure, t.exposure);
    c.bloomStrength = lerpNum(c.bloomStrength, t.bloomStrength);

    // Asymmetric physically-inspired road wetting/drying!
    // Rain wets asphalt quickly; clear skies evaporate puddles gradually.
    if (c.rainIntensity > 0.05) {
      this.roadWetness = Math.min(1.0, this.roadWetness + dt * (0.045 + c.rainIntensity * 0.16));
    } else if (this.roadWetness > t.wetness) {
      this.roadWetness = Math.max(t.wetness, this.roadWetness - dt * 0.022);
    } else {
      this.roadWetness = Math.min(t.wetness, this.roadWetness + dt * 0.08);
    }
    c.wetness = this.roadWetness;

    // Wind gust harmonic modulation
    const gust = 0.5 + 0.5 * Math.sin(elapsedTime * 0.55) * Math.sin(elapsedTime * 1.13 + 0.7);
    this.windGust = gust;
    this.windSpeed = c.windSpeed * (0.72 + gust * 0.65);

    const colLerp = (a: string, b: string) =>
      '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
    c.fogColor = colLerp(c.fogColor, t.fogColor);
    c.skyTop = colLerp(c.skyTop, t.skyTop);
    c.skyHorizon = colLerp(c.skyHorizon, t.skyHorizon);
    c.sunColor = colLerp(c.sunColor, t.sunColor);
    c.headlightsOn = t.headlightsOn;
    c.lightning = t.lightning;

    // Storm lightning flashes + realistic delayed thunder queue (0.7s..2.8s!)
    if (c.lightning) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 4.5 + Math.random() * 6.5;
        this.thunderDelayQueue.push(0.75 + Math.random() * 2.1);
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    for (let i = this.thunderDelayQueue.length - 1; i >= 0; i--) {
      this.thunderDelayQueue[i] -= dt;
    }

    this.syncUniforms();

    // Texel-snapped directional shadow light following player car
    const snap = 1.0;
    const tx = Math.round(playerPos.x / snap) * snap;
    const tz = Math.round(playerPos.z / snap) * snap;
    this.sunLight.target.position.set(tx, playerPos.y, tz);
    this.sunLight.position.set(
      tx + this.sunDirection.x * 130,
      playerPos.y + Math.max(0.28, this.sunDirection.y) * 130,
      tz + this.sunDirection.z * 130
    );
  }

  private syncUniforms() {
    const c = this.currentConfig;
    const elevRad = THREE.MathUtils.degToRad(c.sunElevation);
    const azRad = THREE.MathUtils.degToRad(c.sunAzimuth);
    const skyElev = Math.max(elevRad, THREE.MathUtils.degToRad(16)); // Keep moon/sun angle usable for shadows at night
    this.sunDirection.set(
      Math.cos(skyElev) * Math.sin(azRad),
      Math.sin(skyElev),
      Math.cos(skyElev) * Math.cos(azRad)
    ).normalize();

    // Visual sun position on dome (actual elevation so moon isn't blinding sun at night)
    const domeElev = c.sunElevation < 0 ? THREE.MathUtils.degToRad(26) : elevRad;
    this.uSunDir.value.set(
      Math.cos(domeElev) * Math.sin(azRad),
      Math.sin(domeElev),
      Math.cos(domeElev) * Math.cos(azRad)
    ).normalize();

    this.uSkyTop.value.set(c.skyTop);
    this.uSkyHorizon.value.set(c.skyHorizon);
    this.uSunColor.value.set(c.sunColor);
    this.uCloudCover.value = c.cloudCoverage;
    this.uStarVis.value = THREE.MathUtils.clamp((-c.sunElevation + 8) / 22, 0, 1);
    this.uLightning.value = this.lightningFlash * 1.4;

    // Cloud lit/shadow tint matched to time of day
    if (c.sunElevation < 0) {
      this.uCloudLit.value.set('#3e4670');
      this.uCloudDark.value.set('#0a0f1f');
    } else if (c.sunElevation < 18) {
      this.uCloudLit.value.set('#ffd09e');
      this.uCloudDark.value.set('#5c465e');
    } else {
      this.uCloudLit.value.set('#f6f8ff');
      this.uCloudDark.value.set('#8ca2bf');
    }

    this.sunLight.color.set(c.sunColor);
    this.sunLight.intensity = c.sunIntensity + this.lightningFlash * 4.5;
    this.hemiLight.intensity = c.ambientIntensity + this.lightningFlash * 1.2;
    this.hemiLight.color.set(c.sunElevation < 0 ? '#5c7cd4' : (c.sunElevation < 18 ? '#ffbe92' : '#c6e2ff'));
    this.hemiLight.groundColor.set(c.sunElevation < 0 ? '#3a1e44' : '#42424a');

    this.fog.color.set(c.fogColor);
    this.fog.density = c.fogDensity;

    this.wetness = c.wetness;
    this.rainIntensity = c.rainIntensity;
    this.neonBoost = c.neonBoost;
    this.exposure = c.exposure;
    this.bloomStrength = c.bloomStrength;
    this.headlightsOn = c.headlightsOn;
  }

  /**
   * Generate crisp procedural PMREM cubemap matching current weather/sky/city glow
   * so car metallic clearcoat paint, chrome, glass, and wet asphalt reflect the world!
   */
  public updateEnvMapIfNeeded(renderer: THREE.WebGPURenderer, scene: THREE.Scene) {
    const elevShift = Math.abs(this.currentConfig.sunElevation - this.envSunElevSnap);
    if (this.lastEnvUpdatePreset === this.currentPresetId && elevShift < 6.0) return;
    this.lastEnvUpdatePreset = this.currentPresetId;
    this.envSunElevSnap = this.currentConfig.sunElevation;

    const c = this.currentConfig;
    const w = 256;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (c.sunElevation < 0) {
      grad.addColorStop(0.0, '#091026');
      grad.addColorStop(0.36, '#1c2a54');
      grad.addColorStop(0.49, '#5e2c6e');
      grad.addColorStop(0.53, '#0e1320');
      grad.addColorStop(1.0, '#06080e');
    } else if (c.id === 'golden_hour' || c.id === 'mist') {
      grad.addColorStop(0.0, '#274070');
      grad.addColorStop(0.35, '#bd6a5c');
      grad.addColorStop(0.50, '#ffbd78');
      grad.addColorStop(0.56, '#40343a');
      grad.addColorStop(1.0, '#1e191e');
    } else {
      grad.addColorStop(0.0, '#256ec7');
      grad.addColorStop(0.40, '#88b9eb');
      grad.addColorStop(0.50, '#d8ebff');
      grad.addColorStop(0.55, '#58606b');
      grad.addColorStop(1.0, '#282c32');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Paint bright Tokyo city neon light cards along horizon so car paint catches crisp specular streaks!
    const isNight = c.sunElevation < 0;
    const stripColors = isNight
      ? ['#ff3c9e', '#38d8ff', '#ffbe52', '#ffffff', '#ff5268', '#9c68ff']
      : ['#ffffff', '#ffe8c2', '#d2ebff'];
    const count = isNight ? 28 : 10;
    for (let i = 0; i < count; i++) {
      const sx = ((i * 37) % w);
      const sw = isNight ? 6 + (i % 5) * 4 : 18 + (i % 4) * 8;
      const sh = isNight ? 8 + (i % 4) * 5 : 6;
      const sy = isNight ? 52 + ((i * 11) % 14) - 8 : 34 + ((i * 7) % 18);
      ctx.fillStyle = stripColors[i % stripColors.length];
      ctx.globalAlpha = isNight ? 0.85 : 0.6;
      ctx.fillRect(sx, sy, sw, sh);
    }
    ctx.globalAlpha = 1.0;

    // Bright overhead sun/moon highlight for car hood glint
    ctx.fillStyle = c.sunColor;
    ctx.beginPath();
    ctx.arc(w * 0.62, isNight ? 24 : 28, isNight ? 10 : 16, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;

    try {
      const mat = this.envSkyMesh.material as THREE.MeshBasicMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const rt = pmrem.fromScene(this.pmremScene, 0.025);
      if (scene.environment) scene.environment.dispose();
      scene.environment = rt.texture;
      pmrem.dispose();
    } catch {
      scene.environment = tex;
    }
  }
}
