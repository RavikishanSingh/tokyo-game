import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import {
  CAR_SPECS,
  CameraMode,
  CarId,
  GamePhase,
  GraphicsPreset,
  RaceEventId,
  RaceEventSpec,
  RaceResult,
  WeatherPresetId,
} from '../types';
import { useGameStore } from '../../store/useGameStore';
import { loadAdditionalCarModel, loadAllGameAssets, GameAssets } from '../world/AssetLoader';
import { SkyAndWeather } from '../graphics/SkyAndWeather';
import { WeatherFX } from '../graphics/WeatherFX';
import { BuiltCity, buildCity } from '../world/CityBuilder';
import { WaterAndNatureFX } from '../graphics/WaterAndNatureFX';
import { CyberLifeSystem } from '../npc/CyberLifeSystem';
import { getCityLayout, getDistrictName, getSurfaceInfo, isInTunnel, ROAD_COORDS, TUNNEL_ZONES } from '../world/CityLayout';
import { VehiclePhysics } from '../physics/VehiclePhysics';
import { VehicleVisual } from '../vehicles/VehicleVisual';
import { TrafficSystem } from '../npc/TrafficSystem';
import { CrowdSystem } from '../npc/CrowdSystem';
import { RaceAI } from '../npc/RaceAI';
import { AudioEngine } from '../audio/AudioEngine';

export class GameEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGPURenderer;
  private postProcessing: THREE.PostProcessing | null = null;
  private bloomNode: ReturnType<typeof bloom> | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;

  private assets!: GameAssets;
  private sky!: SkyAndWeather;
  private city!: BuiltCity;
  private waterFX!: WaterAndNatureFX;
  private cyberLife!: CyberLifeSystem;
  private fx!: WeatherFX;
  private traffic!: TrafficSystem;
  private crowds!: CrowdSystem;
  private raceAI!: RaceAI;
  private audio = new AudioEngine();

  private playerPhysics!: VehiclePhysics;
  private playerVisual!: VehicleVisual;
  private importedCarModels = new Map<CarId, THREE.Group>();
  private carLoadToken = 0;

  private backend: 'WebGPU' | 'WebGL2' = 'WebGPU';
  private phase: GamePhase = 'loading';
  private carId: CarId = 'kitsune_gtr';
  private carColor: string = CAR_SPECS.kitsune_gtr.defaultColor;
  private cameraMode: CameraMode = 'chase_near';
  private graphicsPreset: GraphicsPreset = 'high';
  private headlightsOn = true;

  // Input state
  private keys = new Set<string>();
  private shiftUpPending = false;
  private shiftDownPending = false;
  private touchSteer = 0;
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchHandbrake = false;

  // Camera rig state
  private camPos = new THREE.Vector3(6, 2.8, 52);
  private camLook = new THREE.Vector3(0, 1.0, 40);
  private shakeIntensity = 0;
  private orbitAngle = 0.55;

  // Skill Combo / Scoring
  private totalScore = 0;
  private comboPoints = 0;
  private comboMult = 1.0;
  private comboLabel = '';
  private comboTimer = 0;
  private speedTrapCooldowns = new Map<string, number>();
  private speedTrapFlash: { name: string; speedKmh: number; record: number; timer: number } | null = null;

  // Active Race State
  private activeEvent: RaceEventSpec | null = null;
  private raceLap = 1;
  private raceCheckpoint = 1;
  private raceElapsed = 0;
  private raceCountdown = 0;
  private lastCountdownBeep = 4;
  private raceDriftScore = 0;
  private lastRaceResult: RaceResult | null = null;
  private checkpointMeshes: THREE.Mesh[] = [];
  private checkpointArrow: THREE.Mesh | null = null;

  // Timing & Loop
  private rafId = 0;
  private lastFrameTime = 0;
  private elapsed = 0;
  private accumulator = 0;
  private hudSyncTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private disposed = false;
  private skidTimer = 0;
  private smokeTimer = 0;
  private lastLightningFlash = 0;
  private dynScale = 1.0;
  private adaptTimer = 2.0;

  // Exposed read-only/helper telemetry for UI minimap
  public getMinimapState() {
    return {
      playerX: this.playerPhysics?.x ?? 0,
      playerZ: this.playerPhysics?.z ?? 42,
      playerY: this.playerPhysics?.y ?? 0,
      heading: this.playerPhysics?.heading ?? 0,
      traffic: this.traffic?.cars.map((c) => ({ x: c.x, z: c.z, y: c.y })) ?? [],
      rivals: this.activeEvent ? this.raceAI.racers.map((r) => ({ x: r.physics.x, z: r.physics.z, color: r.color })) : [],
      activeEvent: this.activeEvent,
      raceCheckpoint: this.raceCheckpoint,
    };
  }

  constructor(container: HTMLElement) {
    this.container = container;
    this.init();
  }

  private async init() {
    const setHud = useGameStore.getState().setHud;
    setHud({ phase: 'loading', loadingProgress: 0.04, loadingLabel: 'Initializing WebGPU Renderer...' });

    // Create WebGPU Renderer (auto-falls back to WebGL2 cleanly if WebGPU unavailable)
    this.renderer = new THREE.WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    await this.renderer.init();
    const isWebGpu = Boolean((this.renderer.backend as { isWebGPUBackend?: boolean })?.isWebGPUBackend);
    this.backend = isWebGpu ? 'WebGPU' : 'WebGL2';

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      64,
      (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight),
      0.25,
      1400
    );

    // Load all Blender GLBs & procedural Japanese textures
    this.assets = await loadAllGameAssets((pct, label) => {
      if (!this.disposed) setHud({ loadingProgress: pct, loadingLabel: label, backend: this.backend });
    });

    if (this.disposed) return;
    setHud({ loadingProgress: 0.96, loadingLabel: 'Building Tokyo Metropolis...' });

    // Sky & Volumetric Clouds + Lighting + IBL
    this.sky = new SkyAndWeather(this.scene);
    this.sky.updateEnvMapIfNeeded(this.renderer, this.scene);

    // Dense Japanese City + Elevated Expressway + Real-Time Planar Wet Asphalt Reflections!
    this.city = buildCity(this.scene, this.assets, true);

    // Animated TSL Waterfalls, Translucent Emerald River, Plunge Mist, God-Rays & Bioluminescent Spores!
    this.waterFX = new WaterAndNatureFX(
      this.scene,
      this.assets.textures.waterfallFoam,
      this.assets.textures.smokePuff,
      this.assets.textures.riverBedAlbedo,
      this.city.waterfalls
    );

    // Living Ecosystem: Colossal Robotic Dragons, Bipedal Mech Walkers, Hover Drones, Deer, Cranes & Koi!
    this.cyberLife = new CyberLifeSystem(this.scene, this.assets);

    // Subtle cool-cyan/violet cinematic rear rim fill light so dark metallic sports car curves pop!
    const rimFill = new THREE.DirectionalLight('#9bc4ff', 0.85);
    rimFill.position.set(18, 22, 48);
    this.scene.add(rimFill);

    // Weather particles, rain streaks, splash rings, smoke, sparks, sakura petals, skidmarks
    this.fx = new WeatherFX(this.scene, this.assets.textures.smokePuff, this.assets.textures.marigoldPetal);

    // Player sports car spawned right on the iconic south approach to Shibuya Scramble!
    this.playerPhysics = new VehiclePhysics(CAR_SPECS[this.carId]);
    this.playerPhysics.reset(0, 0, 42, 0);
    this.playerVisual = new VehicleVisual(true, this.assets.textures.lightFlare, this.assets.textures.licensePlate);
    this.playerVisual.setModel(this.assets.models.cars[this.carId], this.carColor, CAR_SPECS[this.carId].modelYawOffset);
    this.scene.add(this.playerVisual.root);

    // Dynamic left-hand Japanese traffic, crowds with umbrellas, and AI racers
    this.traffic = new TrafficSystem(this.scene, this.assets);
    this.crowds = new CrowdSystem(this.scene, this.assets.models.props.pedestrian);
    this.raceAI = new RaceAI(this.scene, this.assets.models.cars);

    // Floating directional race waypoint chevron above player car during races
    const arrowGeo = new THREE.ConeGeometry(0.65, 1.8, 4);
    arrowGeo.rotateX(-Math.PI / 2);
    this.checkpointArrow = new THREE.Mesh(
      arrowGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 })
    );
    this.checkpointArrow.visible = false;
    this.scene.add(this.checkpointArrow);

    // WebGPU TSL PostProcessing + Selective HDR Bloom
    try {
      const pp = new THREE.PostProcessing(this.renderer);
      const scenePass = pass(this.scene, this.camera);
      const sceneColor = scenePass.getTextureNode('output');
      const bl = bloom(sceneColor, this.sky.bloomStrength, 0.30, 1.32);
      pp.outputNode = sceneColor.add(bl);
      this.postProcessing = pp;
      this.bloomNode = bl;
    } catch (e) {
      console.warn('PostProcessing unavailable, using direct render:', e);
      this.postProcessing = null;
    }

    // Bind listeners
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);

    // Expose lightweight debug handle for automated visual inspection
    (window as unknown as Record<string, unknown>).__SHUTO__ = {
      startPlay: () => this.startGame(),
      setWeather: (id: WeatherPresetId) => this.setWeather(id),
      setCar: (id: CarId) => this.selectCar(id),
      setPaint: (hex: string) => this.setPaintColor(hex),
      setCamera: (mode: CameraMode) => { this.cameraMode = mode; },
      startEvent: (id: RaceEventId) => this.startRaceEvent(id),
      teleport: (x: number, y: number, z: number, heading = 0) => {
        this.playerPhysics.reset(x, y, z, heading);
        this.snapCamera();
      },
      setDriveInput: (thr: number, str: number, hb = false) => {
        this.touchThrottle = thr;
        this.touchSteer = str;
        this.touchHandbrake = hb;
      },
      getStats: () => ({
        backend: this.backend,
        fps: this.currentFps,
        phase: this.phase,
        x: Math.round(this.playerPhysics.x * 10) / 10,
        y: Math.round(this.playerPhysics.y * 10) / 10,
        z: Math.round(this.playerPhysics.z * 10) / 10,
        speedKmh: Math.round(this.playerPhysics.speedKmh),
        weather: this.sky.currentPresetId,
        carId: this.carId,
      }),
    };

    // Frame cinematic hero camera for live Title Screen
    this.phase = 'title';
    setHud({
      phase: 'title',
      loadingProgress: 1,
      loadingLabel: 'Ready',
      backend: this.backend,
    });

    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (e.repeat) return;
    if (this.phase === 'playing') {
      if (code === 'Escape' || code === 'KeyP') this.togglePause();
      else if (code === 'KeyC') this.cycleCamera();
      else if (code === 'KeyT') this.cycleWeather();
      else if (code === 'KeyH') this.toggleHeadlights();
      else if (code === 'KeyR') this.resetToRoad();
      else if (code === 'KeyE') this.shiftUpPending = true;
      else if (code === 'KeyQ') this.shiftDownPending = true;
      else if (code === 'KeyM') this.playerPhysics.manualMode = !this.playerPhysics.manualMode;
      else if (code === 'KeyF') this.audio.playHorn();
      else if (code === 'Enter') this.tryEnterNearbyEvent();
    } else if (this.phase === 'paused') {
      if (code === 'Escape' || code === 'KeyP') this.resumeGame();
    } else if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') this.startGame();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // --- Public Controls called by React HUD / Menus ---
  public startGame() {
    this.audio.start();
    this.phase = 'playing';
    this.audio.playChime(587, 0.22);
    this.syncHudImmediate();
  }

  public togglePause() {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
    this.syncHudImmediate();
  }

  public resumeGame() {
    this.phase = 'playing';
    this.syncHudImmediate();
  }

  public selectCar(id: CarId) {
    this.carId = id;
    const spec = CAR_SPECS[id];
    this.carColor = spec.defaultColor;
    this.playerPhysics.setCarSpec(spec);
    const loadedModel = this.assets.models.cars[id] ?? this.importedCarModels.get(id);
    if (loadedModel) {
      this.playerVisual.setModel(loadedModel, this.carColor, spec.modelYawOffset);
    } else {
      const token = ++this.carLoadToken;
      void loadAdditionalCarModel(spec.modelFile).then((model) => {
        this.importedCarModels.set(id, model);
        if (this.disposed || token !== this.carLoadToken || this.carId !== id) return;
        this.playerVisual.setModel(model, this.carColor, spec.modelYawOffset);
        this.syncHudImmediate();
      }).catch((error: unknown) => {
        if (this.disposed || token !== this.carLoadToken || this.carId !== id) return;
        console.error(`Unable to load ${spec.name}; keeping the current vehicle visible.`, error);
        this.syncHudImmediate();
      });
    }
    this.syncHudImmediate();
  }

  public setPaintColor(hex: string) {
    this.carColor = hex;
    this.playerVisual.setPaint(hex);
    this.syncHudImmediate();
  }

  public setWeather(id: WeatherPresetId) {
    this.sky.applyPresetImmediate(id);
    this.headlightsOn = id !== 'clear_day';
    this.syncHudImmediate();
  }

  public cycleWeather() {
    const next = this.sky.cyclePreset();
    this.headlightsOn = next !== 'clear_day';
    this.syncHudImmediate();
  }

  public cycleCamera() {
    const order: CameraMode[] = ['chase_near', 'chase_far', 'hood', 'orbit', 'cinematic'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.syncHudImmediate();
  }

  public setAutoWeather(enabled: boolean) {
    this.sky.setAutoWeather(enabled);
    this.syncHudImmediate();
  }

  public repairCar() {
    this.playerPhysics.repair();
    this.audio.playChime(660, 0.2);
    this.syncHudImmediate();
  }

  public toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.syncHudImmediate();
  }

  public toggleMute() {
    this.audio.start();
    this.audio.setMuted(!this.audio.isMuted());
    this.syncHudImmediate();
  }

  public setGraphicsPreset(preset: GraphicsPreset) {
    this.graphicsPreset = preset;
    if (preset === 'ultra') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      this.city.setPlanarReflections(true);
    } else if (preset === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.city.setPlanarReflections(true);
    } else {
      this.renderer.setPixelRatio(1);
      this.city.setPlanarReflections(false);
    }
    this.syncHudImmediate();
  }

  public resetToRoad() {
    const p = this.playerPhysics;
    // Snap safely to nearest boulevard axis or expressway
    if (p.y > 4.5) {
      this.playerPhysics.reset(p.x, 8.6, p.z, p.heading);
    } else {
      const nearestX = ROAD_COORDS.reduce((a, b) => Math.abs(p.x - a) < Math.abs(p.x - b) ? a : b);
      const nearestZ = ROAD_COORDS.reduce((a, b) => Math.abs(p.z - a) < Math.abs(p.z - b) ? a : b);
      if (Math.abs(p.x - nearestX) < Math.abs(p.z - nearestZ)) {
        this.playerPhysics.reset(nearestX, 0, p.z, 0);
      } else {
        this.playerPhysics.reset(p.x, 0, nearestZ, Math.PI / 2);
      }
    }
    this.snapCamera();
  }

  public teleportDistrict(name: 'shibuya' | 'shinjuku' | 'sakura' | 'bayfront' | 'expressway' | 'industrial' | 'tunnel') {
    const map: Record<typeof name, [number, number, number, number]> = {
      shibuya: [0, 0, 42, 0],
      shinjuku: [-240, 0, -100, 0],
      sakura: [240, 0, -40, 0],
      bayfront: [-80, 0, 660, -Math.PI / 2],
      expressway: [330, 8.6, 80, 0],
      industrial: [-280, 0, 676, -Math.PI / 2],
      tunnel: [42, 0, 420, -Math.PI / 2],
    };
    const [x, y, z, h] = map[name];
    this.playerPhysics.reset(x, y, z, h);
    this.snapCamera();
    this.phase = 'playing';
    this.syncHudImmediate();
  }

  public setTouchInput(steer: number, throttle: number, brake: number, handbrake: boolean) {
    this.touchSteer = steer;
    this.touchThrottle = throttle;
    this.touchBrake = brake;
    this.touchHandbrake = handbrake;
  }

  // --- Race Events ---
  public startRaceEvent(eventId: RaceEventId) {
    this.audio.start();
    const layout = getCityLayout();
    const ev = layout.events.find((e) => e.id === eventId);
    if (!ev) return;

    this.activeEvent = ev;
    this.raceLap = 1;
    this.raceCheckpoint = 1;
    this.raceElapsed = 0;
    this.raceCountdown = 3.2;
    this.lastCountdownBeep = 4;
    this.raceDriftScore = 0;
    this.lastRaceResult = null;
    this.phase = 'playing';

    const p0 = ev.waypoints[0];
    const p1 = ev.waypoints[1];
    const heading = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
    this.playerPhysics.reset(p0.x, 0, p0.z, heading);
    this.snapCamera();

    if (ev.type !== 'drift') {
      this.raceAI.startRace(ev);
    } else {
      this.raceAI.stopRace();
    }
    // Hide open-world event start beacons during active race so they never block camera!
    for (const eb of this.city.eventBeacons) eb.group.visible = false;
    this.rebuildCheckpointMeshes();
    this.syncHudImmediate();
  }

  public exitRace() {
    this.activeEvent = null;
    this.raceAI.stopRace();
    this.clearCheckpointMeshes();
    for (const eb of this.city.eventBeacons) eb.group.visible = true;
    if (this.checkpointArrow) this.checkpointArrow.visible = false;
    if (this.phase === 'race_finish') this.phase = 'playing';
    this.syncHudImmediate();
  }

  private tryEnterNearbyEvent() {
    if (this.activeEvent) return;
    const layout = getCityLayout();
    for (const ev of layout.events) {
      const s = ev.waypoints[0];
      if (Math.hypot(this.playerPhysics.x - s.x, this.playerPhysics.z - s.z) < 16) {
        this.startRaceEvent(ev.id);
        return;
      }
    }
  }

  private clearCheckpointMeshes() {
    for (const m of this.checkpointMeshes) this.city.checkpointGroup.remove(m);
    this.checkpointMeshes = [];
  }

  private rebuildCheckpointMeshes() {
    this.clearCheckpointMeshes();
    if (!this.activeEvent) return;
    const col = new THREE.Color(this.activeEvent.accent);
    const activeMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
    const nextMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
    const n = this.activeEvent.waypoints.length;

    const curIdx = this.raceCheckpoint % n;
    const nxtIdx = (this.raceCheckpoint + 1) % n;

    [curIdx, nxtIdx].forEach((idx, order) => {
      const wp = this.activeEvent!.waypoints[idx];
      const nextWp = this.activeEvent!.waypoints[(idx + 1) % n];
      const rot = Math.atan2(nextWp.x - wp.x, nextWp.z - wp.z);
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(8.5, order === 0 ? 0.45 : 0.25, 10, 28, Math.PI),
        order === 0 ? activeMat : nextMat
      );
      arch.position.set(wp.x, 0.2, wp.z);
      arch.rotation.y = rot;
      this.city.checkpointGroup.add(arch);
      this.checkpointMeshes.push(arch);
    });
  }

  private snapCamera() {
    const p = this.playerPhysics;
    const fx = -Math.sin(p.heading);
    const fz = -Math.cos(p.heading);
    this.camPos.set(p.x - fx * 7.8, p.y + 2.75, p.z - fz * 7.8);
    this.camLook.set(p.x + fx * 6, p.y + 1.15, p.z + fz * 6);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private addSkillPoints(label: string, pts: number) {
    if (this.comboTimer <= 0) {
      this.comboPoints = 0;
      this.comboMult = 1.0;
    }
    this.comboLabel = label;
    this.comboPoints += pts;
    this.comboMult = Math.min(5.0, this.comboMult + 0.04);
    this.comboTimer = 1.0;
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    // FPS tracking
    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const layout = getCityLayout();
    const p = this.playerPhysics;
    const inTunnel = isInTunnel(p.x, p.y, p.z);

    // Gather driving input
    const locked = this.phase !== 'playing' || this.raceCountdown > 0;
    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kbSteer = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
                    (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const input = {
      throttle: locked ? 0 : Math.max(kbThrottle, this.touchThrottle),
      brake: locked ? 0 : Math.max(kbBrake, this.touchBrake),
      steer: locked ? 0 : Math.max(-1, Math.min(1, kbSteer + this.touchSteer)),
      handbrake: locked ? true : (this.keys.has('Space') || this.touchHandbrake),
      nitro: locked ? false : (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')),
      shiftUp: this.shiftUpPending,
      shiftDown: this.shiftDownPending,
    };
    this.shiftUpPending = false;
    this.shiftDownPending = false;

    // Fixed 120 Hz physics substeps for rock-solid suspension & drift feel
    if (this.phase !== 'paused') {
      this.accumulator += dt;
      const fixedDt = 1 / 120;
      let steps = 0;
      while (this.accumulator >= fixedDt && steps < 6) {
        p.step(fixedDt, input, this.sky.roadWetness, layout.colliders, inTunnel ? 0 : this.sky.windSpeed);
        this.accumulator -= fixedDt;
        steps++;
      }

      // Trigger Audio FX from physics events
      if (p.justShifted) this.audio.playShiftPop();
      if (p.bovTriggered) this.audio.playBovFlutter();

      // Drain wall/guardrail collisions -> sparks + camera shake + metallic crunch
      while (p.collisions.length > 0) {
        const col = p.collisions.pop()!;
        this.shakeIntensity = Math.min(0.65, this.shakeIntensity + col.impactSpeed * 0.018);
        this.fx.spawnSparks(
          new THREE.Vector3(col.pointX, col.pointY, col.pointZ),
          new THREE.Vector3(col.normalX, 0.35, col.normalZ),
          10
        );
        this.audio.playCollision(col.impactSpeed);
        if (this.comboPoints > 0 && col.impactSpeed > 6) {
          // Break combo on hard slam
          this.comboPoints = 0;
          this.comboMult = 1;
          this.comboTimer = 0;
          this.comboLabel = '';
        }
      }

      // Tire smoke / wet rooster-tail spray / skidmarks
      this.smokeTimer -= dt;
      this.skidTimer -= dt;
      if ((p.isDrifting || (this.sky.wetness > 0.4 && p.speedKmh > 65)) && p.grounded) {
        const [rl, rr] = this.playerVisual.getRearWheelWorldPositions(p.spec);
        if (this.smokeTimer <= 0) {
          this.smokeTimer = p.isDrifting ? 0.032 : 0.065;
          const isWetSpray = !p.isDrifting && this.sky.wetness > 0.4;
          const kind = isWetSpray ? 'spray' : (this.sky.wetness > 0.65 ? 'spray' : 'smoke');
          const velBase = new THREE.Vector3(-p.vx * 0.12, isWetSpray ? 1.8 : 1.1, -p.vz * 0.12);
          this.fx.spawnPuff(rl, velBase.clone(), kind, 0.45, p.isDrifting ? 2.6 : 1.9);
          this.fx.spawnPuff(rr, velBase.clone(), kind, 0.45, p.isDrifting ? 2.6 : 1.9);
        }
        if (p.isDrifting && this.skidTimer <= 0) {
          this.skidTimer = 0.04;
          this.fx.addSkidmark(rl.x, p.y, rl.z, p.heading);
          this.fx.addSkidmark(rr.x, p.y, rr.z, p.heading);
        }
      }

      // Drift & Speed skill combo accumulation
      if (this.phase === 'playing' && !locked) {
        if (p.isDrifting && p.speedKmh > 30) {
          const dPts = Math.round(p.speedKmh * p.slipRatio * dt * 28);
          this.addSkillPoints('DRIFT', dPts);
          if (this.activeEvent?.type === 'drift') {
            this.raceDriftScore += dPts;
          }
        } else if (p.speedKmh > 215 && p.grounded) {
          this.addSkillPoints('TOP SPEED', Math.round(dt * 120));
        }

        if (this.comboTimer > 0) {
          this.comboTimer -= dt * 0.36;
          if (this.comboTimer <= 0) {
            this.totalScore += Math.round(this.comboPoints * this.comboMult);
            this.comboPoints = 0;
            this.comboMult = 1;
            this.comboLabel = '';
            this.comboTimer = 0;
          }
        }

        // Speed Traps
        for (const trap of layout.speedTraps) {
          const cd = this.speedTrapCooldowns.get(trap.id) ?? 0;
          if (cd > 0) {
            this.speedTrapCooldowns.set(trap.id, cd - dt);
            continue;
          }
          const trapY = trap.id === 'trap_expressway' ? 8.6 : 0;
          if (Math.abs(p.y - trapY) < 3.5 && Math.hypot(p.x - trap.x, p.z - trap.z) < trap.radius) {
            this.speedTrapCooldowns.set(trap.id, 6.0);
            const kmh = Math.round(p.speedKmh);
            if (kmh > trap.recordKmh) trap.recordKmh = kmh;
            this.speedTrapFlash = { name: trap.name, speedKmh: kmh, record: trap.recordKmh, timer: 3.4 };
            this.audio.playChime(880, 0.25);
          }
        }
        if (this.speedTrapFlash) {
          this.speedTrapFlash.timer -= dt;
          if (this.speedTrapFlash.timer <= 0) this.speedTrapFlash = null;
        }
      }

      // Active Race Logic
      if (this.activeEvent && this.phase === 'playing') {
        if (this.raceCountdown > 0) {
          this.raceCountdown -= dt;
          const ceil = Math.ceil(this.raceCountdown);
          if (ceil < this.lastCountdownBeep && ceil >= 0) {
            this.lastCountdownBeep = ceil;
            this.audio.playChime(ceil === 0 ? 880 : 440, ceil === 0 ? 0.35 : 0.16);
          }
        } else {
          this.raceElapsed += dt;
          const wps = this.activeEvent.waypoints;
          const n = wps.length;
          const cur = wps[this.raceCheckpoint % n];
          const dist = Math.hypot(p.x - cur.x, p.z - cur.z);

          // Orient overhead guidance arrow toward next checkpoint
          if (this.checkpointArrow) {
            this.checkpointArrow.visible = true;
            this.checkpointArrow.position.set(p.x, p.y + 3.6 + Math.sin(this.elapsed * 4) * 0.2, p.z);
            this.checkpointArrow.lookAt(cur.x, p.y + 3.6, cur.z);
          }

          if (dist < 17) {
            this.audio.playChime(740, 0.14);
            this.raceCheckpoint++;
            if (this.raceCheckpoint >= n) {
              if (this.activeEvent.type === 'circuit' && this.raceLap < this.activeEvent.laps) {
                this.raceLap++;
                this.raceCheckpoint = 0;
              } else {
                // Finished event!
                const pos = this.computePlayerPosition();
                const won = this.activeEvent.type === 'drift'
                  ? this.raceDriftScore >= (this.activeEvent.targetDriftScore ?? 5000)
                  : pos === 1;
                this.lastRaceResult = {
                  eventId: this.activeEvent.id,
                  eventName: this.activeEvent.name,
                  position: pos,
                  totalRacers: this.activeEvent.type === 'drift' ? 1 : 4,
                  timeSec: this.raceElapsed,
                  driftScore: this.raceDriftScore,
                  won,
                };
                this.audio.playChime(won ? 1046 : 523, 0.45);
                this.phase = 'race_finish';
                if (this.checkpointArrow) this.checkpointArrow.visible = false;
                this.syncHudImmediate();
              }
            }
            this.rebuildCheckpointMeshes();
          }
        }

        // Update AI Rivals
        const pProg = this.computePlayerProgress();
        this.raceAI.update(
          dt,
          this.elapsed,
          this.raceCountdown <= 0,
          pProg,
          this.sky.wetness,
          this.headlightsOn,
          layout.colliders,
          { x: p.x, z: p.z }
        );
      }

      // Sync Player Car Visual (dynamic rain sheen & damage cues!)
      this.playerVisual.syncFromPhysics(p, this.headlightsOn, this.elapsed, this.sky.roadWetness);

      // Update Traffic & Animated Crowds
      this.traffic.update(
        dt,
        this.elapsed,
        p.x,
        p.y,
        p.z,
        p.vx,
        p.vz,
        p.speedKmh,
        this.headlightsOn,
        (hit) => {
          p.x += hit.nx * 0.45;
          p.z += hit.nz * 0.45;
          p.vx = hit.nx * Math.max(4, hit.impact * 0.42);
          p.vz = hit.nz * Math.max(4, hit.impact * 0.42);
          this.shakeIntensity = Math.min(0.5, this.shakeIntensity + 0.16);
          this.fx.spawnSparks(new THREE.Vector3(hit.x, hit.y + 0.7, hit.z), new THREE.Vector3(hit.nx, 0.4, hit.nz), 8);
          this.audio.playCollision(hit.impact);
        },
        () => {
          if (this.phase === 'playing') this.addSkillPoints('NEAR MISS', 450);
        },
        this.sky.roadWetness
      );
      this.crowds.update(
        dt,
        this.elapsed,
        this.sky.rainIntensity,
        this.camera.position.x,
        this.camera.position.z,
        p.x,
        p.z,
        this.sky.windSpeed
      );

      // Update Spatialized Web Audio (interior muffling, tunnel resonance, river/waterfall roar, dragon drone!)
      const wfDist = Math.hypot(p.x - 118, p.z - -150);
      const dragonDist = this.cyberLife.getNearestDragonDistance(p.x, p.y, p.z);
      const shibuyaDist = Math.hypot(p.x, p.z);
      this.audio.update(
        p.spec,
        p.rpm,
        input.throttle,
        p.turboBoost,
        p.slipRatio,
        this.sky.roadWetness,
        this.sky.rainIntensity,
        p.nitroActive,
        p.speedKmh,
        {
          windSpeed: this.sky.windSpeed,
          waterfallDist: wfDist,
          dragonDist,
          shibuyaDist,
          interiorMode: this.cameraMode === 'hood',
          inTunnel,
        }
      );
    }

    // Update Camera
    this.updateCamera(dt, p);

    // Update Sky, Volumetric Clouds, Dynamic IBL, Delayed Thunder, City Neon/Signals & Weather FX
    this.sky.update(dt, this.camera.position, new THREE.Vector3(p.x, p.y, p.z), this.elapsed);
    this.sky.updateEnvMapIfNeeded(this.renderer, this.scene);
    // Drain distance-delayed thunder queue for authentic flash-then-roll acoustics!
    for (let ti = this.sky.thunderDelayQueue.length - 1; ti >= 0; ti--) {
      if (this.sky.thunderDelayQueue[ti] <= 0) {
        this.sky.thunderDelayQueue.splice(ti, 1);
        this.audio.playThunder();
      }
    }
    this.lastLightningFlash = this.sky.lightningFlash;

    // Gentle adaptive dynamic resolution scaling to preserve smooth frame pacing
    this.adaptTimer -= dt;
    if (this.adaptTimer <= 0 && this.phase === 'playing') {
      this.adaptTimer = 1.6;
      const baseDpr = Math.min(window.devicePixelRatio || 1, 1.25);
      if (this.currentFps < 36 && this.dynScale > 0.76) {
        this.dynScale = Math.max(0.76, this.dynScale - 0.08);
        this.renderer.setPixelRatio(Math.max(0.75, baseDpr * this.dynScale));
      } else if (this.currentFps > 54 && this.dynScale < 1.0) {
        this.dynScale = Math.min(1.0, this.dynScale + 0.06);
        this.renderer.setPixelRatio(baseDpr * this.dynScale);
      }
    }

    this.renderer.toneMappingExposure = this.sky.exposure;
    if (this.bloomNode) {
      this.bloomNode.strength.value = this.sky.bloomStrength;
    }

    this.city.setPlanarReflections(!inTunnel && this.graphicsPreset !== 'balanced');
    this.city.updateDynamic(this.elapsed, this.sky.neonBoost, this.sky.roadWetness, this.sky.rainIntensity, this.sky.windSpeed);
    this.waterFX.update(this.elapsed, this.camera, this.sky.neonBoost);
    this.cyberLife.update(dt, this.elapsed);
    this.fx.update(
      dt,
      this.camera,
      new THREE.Vector3(p.x, p.y, p.z),
      new THREE.Vector3(p.vx, p.vy, p.vz),
      this.sky.rainIntensity,
      this.elapsed,
      this.sky.windSpeed,
      p.damage,
      inTunnel
    );

    // Render via WebGPU PostProcessing (with selective HDR bloom!) or direct render fallback
    if (this.postProcessing) {
      this.postProcessing.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Throttled HUD snapshot push (~25 Hz)
    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.04;
      this.syncHudImmediate();
    }
  };

  private updateCamera(dt: number, p: VehiclePhysics) {
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;

    const fx = -Math.sin(p.heading);
    const fz = -Math.cos(p.heading);
    const rx = Math.cos(p.heading);
    const rz = -Math.sin(p.heading);

    if (this.phase === 'title') {
      // Hero low-slung wide cinematic framing: Kitsune GT-R rims/taillights bottom-left,
      // upright SHIBUYA SKY mid-left, glowing skybridge vines center, soaring cyber dragon & sky above,
      // translucent waterfall spire & glowing Torii right!
      this.orbitAngle += dt * 0.08;
      const dist = 8.4;
      const ang = 0.56 + Math.sin(this.orbitAngle) * 0.14;
      this.camera.position.set(
        p.x + Math.sin(ang) * dist,
        p.y + 1.58 + Math.sin(this.elapsed * 0.35) * 0.08,
        p.z + Math.cos(ang) * dist
      );
      this.camera.lookAt(p.x - 1.1, p.y + 4.4, p.z - 22.0);
      this.camera.fov = 60;
      this.camera.updateProjectionMatrix();
      return;
    }

    // Speed-dynamic Horizon FOV kick!
    const targetFov =
      this.cameraMode === 'hood' ? 72 + Math.min(14, p.speedKmh * 0.05) :
      62 + Math.min(19, p.speedKmh * 0.068) + (p.nitroActive ? 6 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'hood') {
      const targetPos = new THREE.Vector3(p.x + fx * 0.55, p.y + 1.24 + p.heave, p.z + fz * 0.55);
      const targetLook = new THREE.Vector3(p.x + fx * 28, p.y + 1.05, p.z + fz * 28);
      this.camera.position.copy(targetPos);
      this.camera.lookAt(targetLook);
      return;
    }

    if (this.cameraMode === 'orbit') {
      this.orbitAngle += dt * 0.4;
      this.camera.position.set(
        p.x + Math.sin(this.orbitAngle) * 8.2,
        p.y + 2.6,
        p.z + Math.cos(this.orbitAngle) * 8.2
      );
      this.camera.lookAt(p.x, p.y + 1.0, p.z);
      return;
    }

    if (this.cameraMode === 'cinematic') {
      // Sweeping low-angle Forza Horizon showcase pan for free-roam exploration!
      this.orbitAngle += dt * 0.28;
      const sway = Math.sin(this.orbitAngle) * 1.4;
      const desired = new THREE.Vector3(
        p.x + Math.sin(this.orbitAngle) * 10.5 - fx * 3.5,
        p.y + 1.65 + Math.cos(this.elapsed * 0.45) * 0.45,
        p.z + Math.cos(this.orbitAngle) * 10.5 - fz * 3.5
      );
      this.camPos.lerp(desired, 1 - Math.exp(-dt * 3.2));
      this.camLook.lerp(new THREE.Vector3(p.x + rx * sway * 0.4, p.y + 1.05, p.z + rz * sway * 0.4), 1 - Math.exp(-dt * 6.0));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    // Smooth Forza third-person chase camera with drift lateral lead + collision/tunnel avoidance!
    const distBase = this.cameraMode === 'chase_far' ? 10.6 : 7.3;
    const dist = distBase + (p.nitroActive ? 0.9 : 0) + Math.min(1.2, p.speedKmh * 0.004);
    const height = this.cameraMode === 'chase_far' ? 3.5 : 2.38;
    const driftLead = THREE_clamp(p.lateralSpeed * 0.16, -2.6, 2.6);

    const desiredPos = new THREE.Vector3(
      p.x - fx * dist - rx * driftLead + sx,
      Math.max(getSurfaceInfo(p.x - fx * dist, p.z - fz * dist, p.y).height + 0.9, p.y + height) + sy,
      p.z - fz * dist - rz * driftLead
    );

    // Clamp camera height strictly below tunnel ceiling when inside Bayshore/Westside tunnel!
    for (const tz of TUNNEL_ZONES) {
      const inT = tz.axis === 'ew'
        ? Math.abs(desiredPos.z - tz.cz) < tz.halfW && Math.abs(desiredPos.x - tz.cx) < tz.length * 0.5 + 2
        : Math.abs(desiredPos.x - tz.cx) < tz.halfW && Math.abs(desiredPos.z - tz.cz) < tz.length * 0.5 + 2;
      if (inT && p.y < 6.0) desiredPos.y = Math.min(desiredPos.y, tz.ceilingY - 1.35);
    }

    // Pull chase camera smoothly forward if a building facade sits between car & camera!
    const cols = getCityLayout().colliders;
    for (let ci = 0; ci < cols.length; ci++) {
      const c = cols[ci];
      if (c.kind !== 'building' || p.y > c.maxY - 1.0) continue;
      if (desiredPos.x > c.minX - 0.8 && desiredPos.x < c.maxX + 0.8 && desiredPos.z > c.minZ - 0.8 && desiredPos.z < c.maxZ + 0.8) {
        desiredPos.lerp(new THREE.Vector3(p.x, p.y + 1.85, p.z), 0.62);
        break;
      }
    }
    const desiredLook = new THREE.Vector3(
      p.x + fx * 5.2 + rx * driftLead * 0.35,
      p.y + 1.15,
      p.z + fz * 5.2 + rz * driftLead * 0.35
    );

    const kPos = 1 - Math.exp(-dt * 9.5);
    const kLook = 1 - Math.exp(-dt * 14.0);
    this.camPos.lerp(desiredPos, kPos);
    this.camLook.lerp(desiredLook, kLook);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private computePlayerProgress(): number {
    if (!this.activeEvent) return 0;
    const n = this.activeEvent.waypoints.length;
    const cur = this.activeEvent.waypoints[this.raceCheckpoint % n];
    const d = Math.hypot(cur.x - this.playerPhysics.x, cur.z - this.playerPhysics.z);
    return (this.raceLap - 1) * n * 1000 + this.raceCheckpoint * 1000 - d;
  }

  private computePlayerPosition(): number {
    if (!this.activeEvent || this.activeEvent.type === 'drift') return 1;
    const pProg = this.computePlayerProgress();
    let ahead = 0;
    for (const r of this.raceAI.racers) {
      if (this.raceAI.getProgressScore(r) > pProg) ahead++;
    }
    return 1 + ahead;
  }

  private syncHudImmediate() {
    const p = this.playerPhysics;
    const dist = getDistrictName(p.x, p.z, p.y);
    const layout = getCityLayout();
    let nearbyEvent: { id: RaceEventId; name: string; hiName: string; type: string; dist: number } | null = null;
    if (!this.activeEvent) {
      for (const ev of layout.events) {
        const d = Math.hypot(p.x - ev.waypoints[0].x, p.z - ev.waypoints[0].z);
        if (d < 28 && (!nearbyEvent || d < nearbyEvent.dist)) {
          nearbyEvent = { id: ev.id, name: ev.name, hiName: ev.hiName, type: ev.type, dist: Math.round(d) };
        }
      }
    }

    const activeRace = this.activeEvent
      ? {
          eventId: this.activeEvent.id,
          name: this.activeEvent.name,
          type: this.activeEvent.type,
          lap: this.raceLap,
          totalLaps: this.activeEvent.laps,
          checkpoint: this.raceCheckpoint,
          totalCheckpoints: this.activeEvent.waypoints.length,
          position: this.computePlayerPosition(),
          totalRacers: this.activeEvent.type === 'drift' ? 1 : 4,
          elapsedSec: this.raceElapsed,
          countdown: Math.max(0, this.raceCountdown),
          driftScore: this.raceDriftScore,
          targetDriftScore: this.activeEvent.targetDriftScore,
          nextCheckpointDist: Math.round(
            Math.hypot(
              p.x - this.activeEvent.waypoints[this.raceCheckpoint % this.activeEvent.waypoints.length].x,
              p.z - this.activeEvent.waypoints[this.raceCheckpoint % this.activeEvent.waypoints.length].z
            )
          ),
        }
      : null;

    useGameStore.getState().setHud({
      phase: this.phase,
      backend: this.backend,
      fps: this.currentFps,
      speedKmh: Math.round(p.speedKmh),
      rpm: Math.round(p.rpm),
      redlineRpm: p.spec.redlineRpm,
      gear: p.gear,
      manualMode: p.manualMode,
      nitro: p.nitro,
      nitroActive: p.nitroActive,
      isDrifting: p.isDrifting,
      handbrake: this.keys.has('Space') || this.touchHandbrake,
      headlightsOn: this.headlightsOn,
      damage: p.damage,
      turnSignal: p.turnSignal,
      reversing: p.reversing,
      inTunnel: isInTunnel(p.x, p.y, p.z),
      autoWeather: this.sky.autoWeather,
      roadWetness: this.sky.roadWetness,
      windSpeed: Math.round(this.sky.windSpeed * 10) / 10,
      carId: this.carId,
      carColor: this.carColor,
      weatherId: this.sky.currentPresetId,
      cameraMode: this.cameraMode,
      graphicsPreset: this.graphicsPreset,
      muted: this.audio.isMuted(),
      district: dist.en,
      hiDistrict: dist.hi,
      headingDeg: Math.round(((-p.heading * 180) / Math.PI + 360) % 360),
      playerX: p.x,
      playerZ: p.z,
      playerY: p.y,
      totalScore: this.totalScore,
      comboPoints: Math.round(this.comboPoints),
      comboMult: Number(this.comboMult.toFixed(1)),
      comboLabel: this.comboLabel,
      comboTimer: this.comboTimer,
      speedTrapFlash: this.speedTrapFlash
        ? { name: this.speedTrapFlash.name, speedKmh: this.speedTrapFlash.speedKmh, record: this.speedTrapFlash.record }
        : null,
      activeRace,
      nearbyEvent,
      lastRaceResult: this.lastRaceResult,
    });
  }

  public dispose() {
    this.disposed = true;
    this.carLoadToken += 1;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.audio.dispose();
    this.playerVisual?.dispose();
    this.fx?.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

function THREE_clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
