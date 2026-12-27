import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadedTextures {
  asphaltAlbedo: THREE.Texture;
  asphaltNormal: THREE.Texture;
  asphaltRough: THREE.Texture;
  asphaltPuddle: THREE.Texture;
  roadBoulevard: THREE.Texture;
  roadExpressway: THREE.Texture;
  scrambleCrosswalk: THREE.Texture;
  sidewalkAlbedo: THREE.Texture;
  sidewalkNormal: THREE.Texture;
  sidewalkRough: THREE.Texture;
  concretePier: THREE.Texture;
  concretePierNormal: THREE.Texture;
  vendingFront: THREE.Texture;
  smokePuff: THREE.Texture;
  sakuraPetal: THREE.Texture;
  lightFlare: THREE.Texture;
  licensePlate: THREE.Texture;
  // NEO-SHUTO cyberpunk & nature textures
  leafSakuraCard: THREE.Texture;
  leafGinkgoCard: THREE.Texture;
  leafLushCard: THREE.Texture;
  leafFernCard: THREE.Texture;
  vineCurtain: THREE.Texture;
  mossRockAlbedo: THREE.Texture;
  mossRockNormal: THREE.Texture;
  mossRockRough: THREE.Texture;
  grassMossAlbedo: THREE.Texture;
  grassMossNormal: THREE.Texture;
  barkAlbedo: THREE.Texture;
  barkNormal: THREE.Texture;
  barkBamboo: THREE.Texture;
  riverBedAlbedo: THREE.Texture;
  waterfallFoam: THREE.Texture;
  cyberPanelAlbedo: THREE.Texture;
  cyberPanelEmissive: THREE.Texture;
  cyberPanelNormal: THREE.Texture;
  cyberPanelRough: THREE.Texture;
  dragonArmorAlbedo: THREE.Texture;
  dragonArmorNormal: THREE.Texture;
  holoAds: THREE.Texture[];
  facades: Record<'glass' | 'concrete' | 'tile' | 'arcade', {
    albedo: THREE.Texture;
    emissive: THREE.Texture;
    rough: THREE.Texture;
    normal: THREE.Texture;
  }>;
  signsVert: THREE.Texture[];
  screensMedia: THREE.Texture[];
  storefronts: THREE.Texture[];
  gantries: THREE.Texture[];
}

export interface LoadedModels {
  cars: Record<string, THREE.Group>;
  traffic: Record<string, THREE.Group>;
  buildings: Record<string, THREE.Group>;
  landmarks: Record<string, THREE.Group>;
  env: Record<string, THREE.Group>;
  props: Record<string, THREE.Group>;
  creatures: Record<string, THREE.Group>;
}

export interface GameAssets {
  textures: LoadedTextures;
  models: LoadedModels;
}

export async function loadAllGameAssets(
  onProgress: (pct: number, label: string) => void
): Promise<GameAssets> {
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();

  const totalSteps = 91;
  let done = 0;
  const tick = (label: string) => {
    done++;
    onProgress(Math.min(0.95, done / totalSteps), label);
  };

  const loadTex = (path: string, srgb = true, repeat = true, flipY = true): Promise<THREE.Texture> =>
    new Promise((resolve, reject) => {
      texLoader.load(
        `/game/textures/${path}`,
        (t) => {
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          t.flipY = flipY;
          t.anisotropy = 8;
          tick(`Loading texture ${path}`);
          resolve(t);
        },
        undefined,
        () => reject(new Error(`Failed to load texture: ${path}`))
      );
    });

  const loadGlb = (path: string): Promise<THREE.Group> =>
    new Promise((resolve, reject) => {
      gltfLoader.load(
        `/game/models/${path}`,
        (gltf) => {
          tick(`Loading model ${path}`);
          resolve(gltf.scene as unknown as THREE.Group);
        },
        undefined,
        () => reject(new Error(`Failed to load GLB: ${path}`))
      );
    });

  const loadFacade = async (name: 'glass' | 'concrete' | 'tile' | 'arcade') => {
    const [albedo, emissive, rough, normal] = await Promise.all([
      loadTex(`facade_${name}_albedo.jpg`, true),
      loadTex(`facade_${name}_emissive.jpg`, true),
      loadTex(`facade_${name}_roughness.jpg`, false),
      loadTex(`facade_${name}_normal.png`, false),
    ]);
    return { albedo, emissive, rough, normal };
  };

  const [
    asphaltAlbedo, asphaltNormal, asphaltRough, asphaltPuddle,
    roadBoulevard, roadExpressway, scrambleCrosswalk,
    sidewalkAlbedo, sidewalkNormal, sidewalkRough,
    concretePier, concretePierNormal, vendingFront,
    smokePuff, sakuraPetal, lightFlare, licensePlate,
    leafSakuraCard, leafGinkgoCard, leafLushCard, leafFernCard, vineCurtain,
    mossRockAlbedo, mossRockNormal, mossRockRough,
    grassMossAlbedo, grassMossNormal, barkAlbedo, barkNormal, barkBamboo,
    riverBedAlbedo, waterfallFoam,
    cyberPanelAlbedo, cyberPanelEmissive, cyberPanelNormal, cyberPanelRough,
    dragonArmorAlbedo, dragonArmorNormal, holoAds,
    fGlass, fConc, fTile, fArc,
    signsVert, screensMedia, storefronts, gantries,
    carGtr, carRx, carHyper,
    tSedan, tTaxi, tKei, tHatch, tTruck,
    bGlass, bSetback, bMidrise, bFlagship, bSkybridge, bWaterfall,
    lTower, lTorii, lGantry,
    eMountain, eRock,
    pLamp, pSignal, pVend, pSakura, pGinkgo, pBanyan, pFern, pBamboo, pArchBridge, pToro, pPed, pBench, pLotus, pShelter,
    cDragon, cMech, cDrone, cDeer, cCrane, cKoi,
  ] = await Promise.all([
    loadTex('asphalt_albedo.jpg', true),
    loadTex('asphalt_normal.png', false),
    loadTex('asphalt_roughness.jpg', false),
    loadTex('asphalt_puddle.jpg', false),
    loadTex('road_boulevard.jpg', true),
    loadTex('road_expressway.jpg', true),
    loadTex('scramble_crosswalk.png', true, false),
    loadTex('sidewalk_albedo.jpg', true),
    loadTex('sidewalk_normal.png', false),
    loadTex('sidewalk_roughness.jpg', false),
    loadTex('concrete_pier.jpg', true),
    loadTex('concrete_pier_normal.png', false),
    loadTex('vending_front.jpg', true, false, false),
    loadTex('smoke_puff.png', true, false),
    loadTex('sakura_petal.png', true, false),
    loadTex('light_flare.png', true, false),
    loadTex('license_plate_0.jpg', true, false),
    loadTex('leaf_sakura_card.png', true, false, false),
    loadTex('leaf_ginkgo_card.png', true, false, false),
    loadTex('leaf_lush_card.png', true, false, false),
    loadTex('leaf_fern_card.png', true, false, false),
    loadTex('vine_curtain.png', true, false, true),
    loadTex('moss_rock_albedo.jpg', true),
    loadTex('moss_rock_normal.png', false),
    loadTex('moss_rock_roughness.jpg', false),
    loadTex('grass_moss_albedo.jpg', true),
    loadTex('grass_moss_normal.png', false),
    loadTex('bark_albedo.jpg', true),
    loadTex('bark_normal.png', false),
    loadTex('bark_bamboo.jpg', true),
    loadTex('river_bed_albedo.jpg', true),
    loadTex('waterfall_foam.png', true, true, true),
    loadTex('cyber_panel_albedo.jpg', true),
    loadTex('cyber_panel_emissive.jpg', true),
    loadTex('cyber_panel_normal.png', false),
    loadTex('cyber_panel_roughness.jpg', false),
    loadTex('dragon_armor_albedo.jpg', true),
    loadTex('dragon_armor_normal.png', false),
    Promise.all([
      loadTex('holo_jp_ad_0.png', true, false),
      loadTex('holo_jp_ad_1.png', true, false),
    ]),
    loadFacade('glass'),
    loadFacade('concrete'),
    loadFacade('tile'),
    loadFacade('arcade'),
    Promise.all(Array.from({ length: 8 }, (_, i) => loadTex(`sign_vert_${i}.jpg`, true, false))),
    Promise.all(Array.from({ length: 4 }, (_, i) => loadTex(`screen_media_${i}.jpg`, true, true, false))),
    Promise.all(Array.from({ length: 4 }, (_, i) => loadTex(`storefront_${i}.jpg`, true, false))),
    Promise.all(Array.from({ length: 4 }, (_, i) => loadTex(`gantry_${i}.jpg`, true, true, false))),
    loadGlb('car_kitsune_gtr.glb'),
    loadGlb('car_akatsuki_rx.glb'),
    loadGlb('car_hayabusa_v10.glb'),
    loadGlb('traffic_sedan.glb'),
    loadGlb('traffic_taxi.glb'),
    loadGlb('traffic_kei.glb'),
    loadGlb('traffic_hatch.glb'),
    loadGlb('traffic_truck.glb'),
    loadGlb('bld_skyscraper_glass.glb'),
    loadGlb('bld_skyscraper_setback.glb'),
    loadGlb('bld_midrise_commercial.glb'),
    loadGlb('bld_corner_flagship.glb'),
    loadGlb('bld_skybridge.glb'),
    loadGlb('bld_waterfall_tower.glb'),
    loadGlb('landmark_tokyo_tower.glb'),
    loadGlb('landmark_torii_gate.glb'),
    loadGlb('landmark_highway_gantry.glb'),
    loadGlb('env_mountain_ridge.glb'),
    loadGlb('env_rock_cluster.glb'),
    loadGlb('prop_streetlight.glb'),
    loadGlb('prop_traffic_light.glb'),
    loadGlb('prop_vending_machine.glb'),
    loadGlb('prop_tree_sakura.glb'),
    loadGlb('prop_tree_ginkgo.glb'),
    loadGlb('prop_tree_banyan.glb'),
    loadGlb('prop_bush_fern.glb'),
    loadGlb('prop_bamboo_cluster.glb'),
    loadGlb('prop_arch_bridge.glb'),
    loadGlb('prop_toro_lantern.glb'),
    loadGlb('prop_pedestrian.glb'),
    loadGlb('prop_cyber_bench.glb'),
    loadGlb('prop_holo_lotus.glb'),
    loadGlb('prop_bus_shelter.glb'),
    loadGlb('creature_cyber_dragon.glb'),
    loadGlb('robot_mech_walker.glb'),
    loadGlb('robot_drone.glb'),
    loadGlb('wildlife_sika_deer.glb'),
    loadGlb('wildlife_crane.glb'),
    loadGlb('wildlife_koi.glb'),
  ]);

  return {
    textures: {
      asphaltAlbedo, asphaltNormal, asphaltRough, asphaltPuddle,
      roadBoulevard, roadExpressway, scrambleCrosswalk,
      sidewalkAlbedo, sidewalkNormal, sidewalkRough,
      concretePier, concretePierNormal, vendingFront,
      smokePuff, sakuraPetal, lightFlare, licensePlate,
      leafSakuraCard, leafGinkgoCard, leafLushCard, leafFernCard, vineCurtain,
      mossRockAlbedo, mossRockNormal, mossRockRough,
      grassMossAlbedo, grassMossNormal, barkAlbedo, barkNormal, barkBamboo,
      riverBedAlbedo, waterfallFoam,
      cyberPanelAlbedo, cyberPanelEmissive, cyberPanelNormal, cyberPanelRough,
      dragonArmorAlbedo, dragonArmorNormal, holoAds,
      facades: { glass: fGlass, concrete: fConc, tile: fTile, arcade: fArc },
      signsVert, screensMedia, storefronts, gantries,
    },
    models: {
      cars: { kitsune_gtr: carGtr, akatsuki_rx: carRx, hayabusa_v10: carHyper },
      traffic: { sedan: tSedan, taxi: tTaxi, kei: tKei, hatch: tHatch, truck: tTruck },
      buildings: {
        glass: bGlass,
        setback: bSetback,
        midrise: bMidrise,
        flagship: bFlagship,
        skybridge: bSkybridge,
        waterfall_tower: bWaterfall,
      },
      landmarks: { tokyo_tower: lTower, torii_gate: lTorii, highway_gantry: lGantry },
      env: { mountain_ridge: eMountain, rock_cluster: eRock },
      props: {
        streetlight: pLamp,
        traffic_light: pSignal,
        vending_machine: pVend,
        tree_sakura: pSakura,
        tree_ginkgo: pGinkgo,
        tree_banyan: pBanyan,
        bush_fern: pFern,
        bamboo_cluster: pBamboo,
        arch_bridge: pArchBridge,
        toro_lantern: pToro,
        pedestrian: pPed,
        cyber_bench: pBench,
        holo_lotus: pLotus,
        bus_shelter: pShelter,
      },
      creatures: {
        cyber_dragon: cDragon,
        mech_walker: cMech,
        drone: cDrone,
        sika_deer: cDeer,
        crane: cCrane,
        koi: cKoi,
      },
    },
  };
}
