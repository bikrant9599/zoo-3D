import * as THREE from 'three';

import { WorldState, DELIVERY_MAN_COST, DELIVERY_MAN_SALARY, DELIVERY_STAFF_ROSTER, DEFAULT_DELIVERY_VAN } from './core/WorldState.js';
import { AudioSystem } from './core/AudioSystem.js';
import { CollisionWorld } from './core/CollisionWorld.js';
import { createTextureLibrary } from './core/Textures.js';
import { EnvironmentSystem } from './environment/TerrainAndSky.js';
import { AtmosphereSystem } from './environment/AtmosphereSystem.js';
import { VegetationSystem } from './environment/Vegetation.js';
import { WildBirdSystem } from './environment/WildBirdSystem.js';
import { PostFXPipeline } from './core/PostFX.js';
import { ZooArchitecture } from './zoo/ZooArchitecture.js';
import { EnclosureSystem } from './zoo/Enclosures.js';
import { ViewingCounterSystem } from './zoo/ViewingCounters.js';
import { AquariumSystem } from './zoo/AquariumSystem.js';
import { ShopSystem } from './zoo/ShopSystem.js';
import { SafariTrainSystem } from './zoo/SafariTrainSystem.js';
import { DeliveryVanSystem } from './zoo/DeliveryVanSystem.js';
import { isPointInsideLocalBooth } from './core/CollisionWorld.js';
import { COUNTER_MAN_COST } from './zoo/CounterStaffHelper.js';
import { AnimalSystem } from './entities/AnimalAI.js';
import { VisitorSystem } from './entities/VisitorSystem.js';
import { ManagerCharacter } from './entities/ManagerCharacter.js';
import { ManagementCamera } from './camera/ManagementCamera.js';
import { TouchControls, detectMobileProfile } from './core/TouchControls.js';
import { SafeStorage } from './core/SafeStorage.js';
import { platformSDK, PLATFORM_ID } from './core/PlatformSDK.js';
import { Telemetry } from './core/Telemetry.js';
import { GraphicsQualityManager } from './core/GraphicsQuality.js';
import { ICONS, stripLeadingEmoji } from './ui/Icons.js';
import { GameJuice } from './ui/GameJuice.js';
import { ANIMAL_SPECS } from './data/AnimalCatalog.js';
import { ENCLOSURE_SPECS } from './zoo/ZooLayout.js';
import { ExpansionBoundarySystem, EXPANSION_GATES } from './zoo/ExpansionBoundarySystem.js';
import { updateZoneColorTransitions } from './core/WorldZoneShader.js';
import {
  STARTING_BALANCE,
  TRAIN_PROGRESSION,
  ZONE_PROGRESSION,
  formatINR,
  getEnclosureUnlockPrice,
  getEnclosureViewingPrice,
  getShopUnlockPrice,
  getTrainUnlockPrice,
  getZoneUnlockPrice,
  isPointNorthOfTier1Fence
} from './data/ProgressionConfig.js';

class ZooTycoonApp {
  constructor() {
    this.canvas = document.getElementById('zoo-canvas');
    this.telemetry = new Telemetry();
    this.worldState = new WorldState();
    this.audio = new AudioSystem();
    if (!platformSDK.isAudioEnabled()) {
      this.audio.setForceMuted(true);
    }
    this.collisionWorld = new CollisionWorld();
    this.clock = new THREE.Clock();

    this.activeZone = null;
    this.lastPromptKey = '';
    this.markerRings = [];
    this.encRings = new Map();
    this.shopRings = new Map();
    this.trainRings = new Map();
    this._hudCache = {};
    this._frameCount = 0;
    this.deviceProfile = detectMobileProfile(platformSDK.getDeviceType());
    this._isMobile = this.deviceProfile.isMobile;
    this._isTouch = this.deviceProfile.isTouch;
    this.qualityMgr = new GraphicsQualityManager(this.deviceProfile);
    this._maxDpr = this.qualityMgr.maxDpr;
    this._minDpr = this.qualityMgr.minDpr;
    this._dpr = this.qualityMgr.dpr;
    this._shadowInterval = this.qualityMgr.shadowInterval;
    this._pageHidden = false;
    this._contextLost = false;
    this._adPaused = false;
    this._inTitleScreen = true;
    this._objRefreshTimer = 0;
    this._rewardCheckTimer = 0;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._autoSaveTimer = 0;
    this._staffCollectTimer = 0;
    this._deliveryRefreshTimer = 0;
    this._confirmAction = null;
    this._ledgerTab = 'zones';
    this._ledgerOpen = false;
    this._tutorialStep = 0;

    this._boot();
  }

  _setLoadProgress(pct, label) {
    const fill = document.getElementById('loader-fill');
    const txt = document.getElementById('loader-status');
    const pctEl = document.getElementById('loader-pct');
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    if (fill) fill.style.width = `${p}%`;
    if (txt && label) txt.textContent = label;
    if (pctEl) pctEl.textContent = `${p}%`;
    platformSDK.setLoadingProgress(p);
  }

  _showWebGLError(title, message) {
    const loader = document.getElementById('loading-screen');
    if (loader) loader.classList.add('fade-out');
    const err = document.getElementById('webgl-error');
    const tEl = document.getElementById('webgl-error-title');
    const mEl = document.getElementById('webgl-error-text');
    if (tEl && title) tEl.textContent = title;
    if (mEl && message) mEl.textContent = message;
    if (err) err.classList.remove('hidden');
    document.getElementById('btn-webgl-retry')?.addEventListener('click', () => {
      window.location.reload();
    }, { once: true });
  }

  _yieldFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  async _boot() {
    try {
      this._setLoadProgress(6, 'Connecting platform services…');
      platformSDK.setAdLifecycleCallbacks({
        onPause: () => {
          this._adPaused = true;
          this.worldState.save();
          SafeStorage.flush();
          this.audio.setForceMuted(true);
        },
        onResume: () => {
          this._adPaused = false;
          this.audio.setForceMuted(!platformSDK.isAudioEnabled());
          this.clock.getDelta();
          this._syncRewardedAdButton();
        },
        onAudioChange: (isEnabled) => {
          this.audio.setForceMuted(!isEnabled);
          const audioBtn = document.getElementById('btn-audio-toggle');
          if (audioBtn) audioBtn.innerHTML = (!isEnabled || this.audio.muted) ? ICONS.volumeOff : ICONS.volumeOn;
        },
        onReady: () => {
          this._syncRewardedAdButton();
        },
        onRewardGranted: () => {
          const res = this.worldState.grantAdReward(25000, 'Rewarded Ad Bonus');
          if (res.ok) {
            this.audio.playActionChime('unlock');
            this.telemetry.trackProgressionCompleted('rewarded_ad_bonus', 0, 'monetization', 'bonus_cash');
            this.showToast(`🎁 Thanks for watching! +${formatINR(res.amount)} added to your balance.`);
            this.updateHUD();
            if (this._ledgerOpen) this.renderLedger();
          }
          this._syncRewardedAdButton();
        },
        onRewardSkipped: (reason) => {
          if (reason === 'skipped') {
            this.showToast('Ad closed early — watch the full ad to earn ₹25,000.');
          } else if (reason === 'limit') {
            this.showToast('Hourly rewarded ad limit reached. Please try again later.');
          } else if (reason === 'no_ad' || reason === 'timeout') {
            this.showToast('No rewarded ad available right now. Please try again shortly.');
          }
          this._syncRewardedAdButton();
        }
      });
      await platformSDK.init();
      platformSDK.gameLoadingStart();
      if (!platformSDK.isAudioEnabled()) {
        this.audio.setForceMuted(true);
      }
      this._syncRewardedAdButton();

      this._setLoadProgress(12, 'Initializing WebGL renderer…');
      this.initRendererAndScene();
      await this._yieldFrame();

      await this.buildWorld();
      this.juice = new GameJuice(this.scene, this.camera);
      this.bindUI();
      this._showTitleScreen();

      window.addEventListener('beforeunload', () => {
        this.worldState.save();
        SafeStorage.flush();
      });
      window.addEventListener('pagehide', () => {
        this.worldState.save();
        SafeStorage.flush();
      });
      document.addEventListener('visibilitychange', () => {
        this._pageHidden = Boolean(document.hidden);
        if (this._pageHidden) {
          this.worldState.save();
          SafeStorage.flush();
          this.audio.setForceMuted(true);
          platformSDK.gameplayStop();
        } else {
          this.audio.setForceMuted(!platformSDK.isAudioEnabled() || this._adPaused);
          this.clock.getDelta(); // Drop background elapsed delta so sim never jumps on mobile resume
          platformSDK.gameplayStart();
        }
      });

      this._setLoadProgress(100, 'Welcome to WildPark Tycoon!');
      await this._yieldFrame();
      const loader = document.getElementById('loading-screen');
      if (loader) loader.classList.add('fade-out');
      platformSDK.gameLoadingFinished();
      this.animate();
    } catch (err) {
      console.error('WildPark Tycoon boot error:', err);
      this._showWebGLError(
        'WebGL Could Not Start',
        err?.message?.includes('WebGL')
          ? 'Your browser or device does not support WebGL 3D rendering. Please enable hardware acceleration or try a newer browser.'
          : 'Something interrupted loading the 3D zoo. Tap Reload Game to try again.'
      );
    }
  }

  initRendererAndScene() {
    if (!this.canvas) throw new Error('WebGL canvas missing');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.deviceProfile.isLowEnd,
      powerPreference: 'high-performance'
    });
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._contextLost = true;
      this.telemetry.recordWebGLContextLoss();
      platformSDK.gameplayStop();
      this._showWebGLError('Graphics Context Paused', 'WebGL was interrupted by your device. Tap Reload Game if it does not resume automatically.');
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._contextLost = false;
      document.getElementById('webgl-error')?.classList.add('hidden');
      this.renderer.shadowMap.needsUpdate = true;
      this.clock.getDelta();
      platformSDK.gameplayStart();
    });
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    this.renderer.setSize(vw, vh);
    this.qualityMgr.applyToRenderer(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // Update smoothly every 3-8 frames for huge GPU win!
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, vw / vh, 0.65, 900);
  }

  async buildWorld() {
    this._setLoadProgress(20, 'Generating textures & terrain…');
    this.textures = createTextureLibrary();
    await this._yieldFrame();

    this._setLoadProgress(32, 'Building daylight sky & park grounds…');
    this.envSystem = new EnvironmentSystem(this.scene, this.textures, {
      shadowSize: this.qualityMgr.getPreset().shadowSize
    });
    const qPreset = this.qualityMgr.getPreset();
    this.atmosphere = new AtmosphereSystem(this.renderer, this.scene, this.envSystem._sunNorm, {
      particleScale: qPreset.particleScale ?? 1.0,
      envIntensity: qPreset.envIntensity ?? 0.72
    });
    await this._yieldFrame();

    this._setLoadProgress(46, 'Constructing roads, gates & enclosures…');
    this.archSystem = new ZooArchitecture(this.scene, this.textures, this.envSystem, this.worldState);
    this.enclosureSystem = new EnclosureSystem(this.scene, this.textures);
    this.viewingCounters = new ViewingCounterSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    await this._yieldFrame();

    this._setLoadProgress(60, 'Stocking aquariums, shops & safari trains…');
    this.aquariumSystem = new AquariumSystem(this.scene, this.textures, this.collisionWorld);
    this.shopSystem = new ShopSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.trainSystem = new SafariTrainSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.archSystem.attachEntryDoor(this.collisionWorld);
    await this._yieldFrame();

    this._setLoadProgress(74, 'Planting trees, grass, flowers & wild birds…');
    this.vegSystem = new VegetationSystem(this.scene, this.textures);
    this.wildBirdSystem = new WildBirdSystem(this.scene, { isLowEnd: this.deviceProfile.isLowEnd });
    await this._yieldFrame();

    this._setLoadProgress(86, 'Welcoming animals, visitors & Money Car…');
    this.animalSystem = new AnimalSystem(this.scene, this.textures, this.enclosureSystem, this.collisionWorld);
    this.expansionBounds = new ExpansionBoundarySystem(this.scene, this.worldState);
    this.buildWorldInteractionRings();
    this.applyProgressionState();
    this.visitorSystem = new VisitorSystem(this.scene, this.worldState, this.collisionWorld, this.shopSystem, this.trainSystem, this.expansionBounds);
    this.visitorSystem.onAngryEvent = ({ type, visitor, counterName }) => {
      if (type === 'angry') {
        this.showToast(`😡 ${visitor.name} is angry waiting at ${counterName}! Serve in 10s or they leave!`);
      } else {
        this.showToast(`🚶 ${visitor.name} got tired of waiting and left ${counterName} without paying.`);
      }
    };
    this.manager = new ManagerCharacter(this.scene, this.visitorSystem.factory, this.audio, this.collisionWorld);
    this.manager.trainSystem = this.trainSystem;
    this.manager.expansionBounds = this.expansionBounds;
    this.deliverySystem = new DeliveryVanSystem(
      this.scene,
      this.worldState,
      this.archSystem,
      this.viewingCounters,
      this.shopSystem,
      this.trainSystem,
      this.collisionWorld
    );
    this.deliverySystem.onNotify = (msg) => {
      this.showToast(msg);
      if (this._ledgerOpen && this._ledgerTab === 'delivery') this.renderLedger();
    };
    this.camCtrl = new ManagementCamera(this.camera, this.canvas, this.manager);
    this.touchControls = new TouchControls(this.manager, this.camCtrl, this.audio, platformSDK.getDeviceType());
    this._setLoadProgress(95, 'Optimizing shaders, reflections & grading…');
    this.applySharpAnisotropy();
    const probeTex = this.atmosphere?.captureLocalReflectionProbe();
    if (probeTex) this.envSystem.setWaterReflectionProbe(probeTex);
    this.postFX = new PostFXPipeline(this.renderer, this.scene, this.camera, this.qualityMgr.getPreset().usePostFX);
    await this._yieldFrame();
  }

  _showTitleScreen() {
    this._inTitleScreen = true;
    document.body.classList.add('on-title');
    this.camCtrl?.startShowcase(16, -63);
    const overlay = document.getElementById('title-overlay');
    const playBtn = document.getElementById('btn-play-game');
    if (!overlay || !playBtn) {
      this._startActiveGameplay();
      return;
    }
    overlay.classList.remove('hidden');
    const start = () => {
      if (!this._inTitleScreen) return;
      this.audio.resume();
      this._startActiveGameplay();
    };
    playBtn.addEventListener('click', start, { once: true });
    window.addEventListener('keydown', (e) => {
      if (!this._inTitleScreen) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        start();
      }
    }, { once: true });
  }

  _startActiveGameplay() {
    this._inTitleScreen = false;
    document.body.classList.remove('on-title');
    document.getElementById('title-overlay')?.classList.add('hidden');
    document.getElementById('objective-pill')?.classList.remove('hidden');
    this.camCtrl?.returnToPlayer();
    this.clock.getDelta();
    this.telemetry.resetWindow();
    platformSDK.gameplayStart();
    this.telemetry.trackProgressionStarted(
      this.worldState.isTier1Complete() ? 'south_zoo' : 'section_1',
      this.worldState.isTier1Complete() ? 16 : 1,
      'zoo'
    );
    this._initTutorial();
    this._updateObjectiveGuide();
    if (this.worldState.hasSavedProgress) {
      this.showToast(`Loaded saved zoo: ${this.worldState.getUnlockedEnclosureCount()}/45 Enclosures, ${this.worldState.getUnlockedShopCount()}/10 Shops unlocked.`);
    } else {
      this.showToast('Start at Rabbit Meadow (₹300/guest) and Gift Shop. Collect cash to unlock more of the zoo.');
    }
  }

  _updateObjectiveGuide() {
    const labelEl = document.getElementById('obj-label');
    const fillEl = document.getElementById('obj-fill');
    if (!labelEl || !fillEl || this._inTitleScreen) return;

    // 1. Prioritize any counter with meaningful uncollected cash waiting (instant gratifying loop!)
    let bestCashTarget = null;
    let bestCash = 0;
    const considerCash = (amount, x, z, label) => {
      if (amount > bestCash) {
        bestCash = amount;
        bestCashTarget = { x, z, amount, label };
      }
    };
    considerCash(this.worldState.ticketCounterCash, 1.5, -77.7, 'Entry Counter');
    for (const [id, c] of Object.entries(this.worldState.enclosureCounters)) {
      const vis = this.viewingCounters.counters.get(id);
      if (vis) considerCash(c.cash || 0, vis.vc.managerCollectPos.x, vis.vc.managerCollectPos.z, c.counterName || 'Counter');
    }
    for (const shop of this.shopSystem.shops) {
      const s = this.worldState.shopCounters[shop.spec.id];
      if (s) considerCash(s.cash || 0, shop.collectSpot.x, shop.collectSpot.z, s.name || 'Shop');
    }
    if (bestCash >= 900 && bestCashTarget) {
      labelEl.textContent = `Collect ${formatINR(bestCashTarget.amount)} at ${bestCashTarget.label}`;
      fillEl.style.width = '100%';
      this.juice?.setBeaconTarget({ x: bestCashTarget.x, z: bestCashTarget.z });
      return;
    }

    // 2. Otherwise guide to the cheapest accessible locked enclosure or shop!
    const tier1Done = this.worldState.isTier1Complete();
    let bestUnlock = null;
    for (const enc of ENCLOSURE_SPECS) {
      if (this.worldState.isEnclosureUnlocked(enc.id)) continue;
      if (!tier1Done && !isPointNorthOfTier1Fence(enc.center.x, enc.center.z)) continue;
      const price = getEnclosureUnlockPrice(enc.id);
      if (!bestUnlock || price < bestUnlock.price) {
        bestUnlock = {
          name: enc.shortName || enc.name,
          price,
          x: enc.viewingCounter?.managerCollectPos.x ?? enc.center.x,
          z: enc.viewingCounter?.managerCollectPos.z ?? enc.center.z
        };
      }
    }
    for (const shop of this.shopSystem.shops) {
      if (this.worldState.isShopUnlocked(shop.spec.id)) continue;
      if (!tier1Done && !isPointNorthOfTier1Fence(shop.spec.center.x, shop.spec.center.z)) continue;
      const price = getShopUnlockPrice(shop.spec.id);
      if (!bestUnlock || price < bestUnlock.price) {
        bestUnlock = {
          name: shop.spec.name,
          price,
          x: shop.collectSpot.x,
          z: shop.collectSpot.z
        };
      }
    }
    if (bestUnlock) {
      const pct = Math.max(0, Math.min(100, Math.round((this.worldState.cash / Math.max(1, bestUnlock.price)) * 100)));
      labelEl.textContent = pct >= 100
        ? `Ready: Unlock ${bestUnlock.name} (${formatINR(bestUnlock.price)})`
        : `Unlock ${bestUnlock.name}: ${formatINR(this.worldState.cash)} / ${formatINR(bestUnlock.price)}`;
      fillEl.style.width = `${pct}%`;
      this.juice?.setBeaconTarget({ x: bestUnlock.x, z: bestUnlock.z });
    } else {
      labelEl.textContent = 'All sections unlocked!';
      fillEl.style.width = '100%';
      this.juice?.setBeaconTarget(null);
    }
  }

  _initTutorial() {
    const tutCard = document.getElementById('tutorial-card');
    if (!tutCard) return;
    const done = SafeStorage.getItem('wildpark_tutorial_done_v1') === '1';
    if (done || this.worldState.hasSavedProgress) {
      tutCard.classList.add('hidden');
      return;
    }
    const useTouchCopy = this._isMobile || this._isTouch || this.deviceProfile.isTablet;
    const steps = useTouchCopy
      ? [
          { title: 'Walk & Look', text: 'Drag the bottom-left joystick to move and swipe the screen to rotate the camera.' },
          { title: 'Serve & Collect Cash', text: 'Walk inside the open right side of Rabbit Meadow or Gift Shop to serve guests and collect green ₹500 bundles.' },
          { title: 'Unlock More Zoo', text: 'Earn ₹75,000+ and visit locked enclosures or tap MENU to open the Business Ledger and expand.' },
          { title: 'Money Car (₹5L)', text: 'Buy the Money Car at the Entry Car Shop to collect cash from every unlocked counter automatically!' }
        ]
      : [
          { title: 'Walk & Look', text: 'Use WASD / Arrow keys (Shift to run) to walk, drag to rotate, and scroll to zoom.' },
          { title: 'Serve & Collect Cash', text: 'Walk inside the open right side of Rabbit Meadow or Gift Shop, then press E to collect cash.' },
          { title: 'Unlock More Zoo', text: 'Approach any locked enclosure or shop to unlock it, or press L to open the Business Ledger.' },
          { title: 'Money Car (₹5L)', text: 'Visit the Car Shop near the entrance to buy the Money Car for automatic cash collection!' }
        ];

    const renderStep = () => {
      const s = steps[this._tutorialStep];
      const stepEl = document.getElementById('tut-step-label');
      const titleEl = document.getElementById('tut-title');
      const textEl = document.getElementById('tut-text');
      const nextBtn = document.getElementById('btn-tut-next');
      if (stepEl) stepEl.textContent = `STEP ${this._tutorialStep + 1} / ${steps.length}`;
      if (titleEl) titleEl.textContent = s.title;
      if (textEl) textEl.textContent = s.text;
      if (nextBtn) nextBtn.textContent = this._tutorialStep === steps.length - 1 ? 'Start Playing' : 'Next';
    };
    const finish = () => {
      SafeStorage.setItem('wildpark_tutorial_done_v1', '1');
      tutCard.classList.add('hidden');
      this.telemetry.trackProgressionCompleted('tutorial', 0, 'onboarding');
      platformSDK.happyTime(0.4);
    };
    document.getElementById('btn-tut-skip')?.addEventListener('click', finish);
    document.getElementById('btn-tut-next')?.addEventListener('click', () => {
      if (this._tutorialStep >= steps.length - 1) finish();
      else {
        this._tutorialStep++;
        renderStep();
      }
    });
    tutCard.classList.remove('hidden');
    renderStep();
  }

  // Upgrade all scene map textures (signboards, roads, grass, wood, shops) to sharp anisotropic filtering!
  applySharpAnisotropy() {
    const maxAniso = Math.min(8, this.renderer.capabilities?.getMaxAnisotropy?.() || 4);
    const seen = new Set();
    const bump = (tex) => {
      if (!tex || seen.has(tex.uuid)) return;
      seen.add(tex.uuid);
      if ((tex.anisotropy || 1) < maxAniso) {
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
      }
    };
    this.scene.traverse((obj) => {
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) {
        bump(m.map);
        bump(m.bumpMap);
        bump(m.normalMap);
        bump(m.roughnessMap);
      }
    });
  }

  getDefaultGendersForSpec(spec) {
    if (spec.id === 'rabbit') return ['M', 'F', 'M', 'F'];
    if (spec.aquatic) return spec.maxCapacity >= 10 ? ['M', 'F', 'M', 'F'] : ['M', 'F', 'F'];
    if (spec.category === 'Birds') return ['M', 'F', 'M', 'F'];
    return spec.maxCapacity <= 5 ? ['M', 'F'] : ['M', 'F', 'F'];
  }

  spawnSpeciesPopulation(spec, enc, savedGenders = null) {
    if (!spec || !enc) return;
    const isAqua = Boolean(spec.aquatic);
    const current = isAqua
      ? this.aquariumSystem.getGenderCountsBySpecies(spec.id)
      : this.animalSystem.getGenderCountsBySpecies(spec.id);

    if (savedGenders && (savedGenders.M > 0 || savedGenders.F > 0)) {
      const needM = Math.max(0, savedGenders.M - current.M);
      const needF = Math.max(0, savedGenders.F - current.F);
      for (let i = 0; i < needM; i++) {
        if (isAqua) this.aquariumSystem.spawnAquaticAnimal(spec.id, 'M');
        else this.animalSystem.spawnSingleAnimal(enc, null, null, null, spec.id, 'M');
      }
      for (let i = 0; i < needF; i++) {
        if (isAqua) this.aquariumSystem.spawnAquaticAnimal(spec.id, 'F');
        else this.animalSystem.spawnSingleAnimal(enc, null, null, null, spec.id, 'F');
      }
    } else if (current.M + current.F === 0) {
      for (const g of this.getDefaultGendersForSpec(spec)) {
        if (isAqua) this.aquariumSystem.spawnAquaticAnimal(spec.id, g);
        else this.animalSystem.spawnSingleAnimal(enc, null, null, null, spec.id, g);
      }
    }

    const updated = isAqua
      ? this.aquariumSystem.getGenderCountsBySpecies(spec.id)
      : this.animalSystem.getGenderCountsBySpecies(spec.id);
    enc.animalCount = updated.M + updated.F;
    this.worldState.setSpeciesGenderCounts(spec.id, updated.M, updated.F);
  }

  applyProgressionState() {
    // STRICT RULE: Only unlocked enclosures & shops are colorful/active/populated!
    for (const spec of ANIMAL_SPECS) {
      const enc = ENCLOSURE_SPECS.find((e) => e.id === spec.enclosureId);
      if (!enc) continue;
      const unlocked = this.worldState.isEnclosureUnlocked(enc.id);
      enc.active = unlocked;

      if (spec.aquatic) {
        this.aquariumSystem.setAquariumLocked(spec.id, !unlocked);
      } else {
        this.enclosureSystem.setEnclosureLocked(enc.id, !unlocked);
      }
      this.viewingCounters.refreshCounterSign(enc.id);

      const ring = this.encRings.get(enc.id);
      if (ring) ring.material = unlocked ? this.ringMatGold : this.ringMatGray;

      if (unlocked) {
        const savedG = this.worldState.speciesGenderCounts[spec.id];
        this.spawnSpeciesPopulation(spec, enc, savedG);
      } else {
        enc.animalCount = 0;
        this.worldState.setSpeciesGenderCounts(spec.id, 0, 0);
      }
    }

    for (const shop of this.shopSystem.shops) {
      const unlocked = this.worldState.isShopUnlocked(shop.spec.id);
      this.shopSystem.setShopLocked(shop.spec.id, !unlocked);
      const ring = this.shopRings.get(shop.spec.id);
      if (ring) ring.material = unlocked ? this.ringMatGold : this.ringMatGray;
    }

    // Apply initial zone grayscale shader masks & train lock states instantly (smooth fade happens on live unlocks!)
    updateZoneColorTransitions(0, this.worldState, true);
    this.expansionBounds?.syncZoneStates(true);
    this.trainSystem?.syncTrainLockStates();
    for (const [trainId, ring] of this.trainRings.entries()) {
      ring.material = this.worldState.isTrainUnlocked(trainId) ? this.ringMatGold : this.ringMatGray;
    }
  }

  buildWorldInteractionRings() {
    // Share 1 RingGeometry + 3 materials across all interaction rings (gold=active, gray=locked, green=keeper)
    const ringGeo = new THREE.RingGeometry(0.85, 1.05, 20);
    this.ringMatGold = new THREE.MeshBasicMaterial({ color: '#f5b942', side: THREE.DoubleSide, transparent: true, opacity: 0.55 });
    this.ringMatGreen = new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide, transparent: true, opacity: 0.55 });
    this.ringMatGray = new THREE.MeshBasicMaterial({ color: '#cbd5e1', side: THREE.DoubleSide, transparent: true, opacity: 0.45 });

    const addRing = (x, z, mat) => {
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.08, z);
      this.scene.add(ring);
      this.markerRings.push(ring);
      return ring;
    };

    addRing(1.5, -76.4, this.ringMatGold); // Main Entrance Entry Counter
    addRing(26.5, -53.0, this.ringMatGreen); // Rabbit Enclosure keeper gate

    for (const enc of ENCLOSURE_SPECS) {
      if (enc.viewingCounter) {
        const r = addRing(enc.viewingCounter.managerCollectPos.x, enc.viewingCounter.managerCollectPos.z, this.ringMatGray);
        this.encRings.set(enc.id, r);
      }
    }
    for (const shop of this.shopSystem.shops) {
      const r = addRing(shop.collectSpot.x, shop.collectSpot.z, this.ringMatGray);
      this.shopRings.set(shop.spec.id, r);
    }
    for (const st of this.trainSystem.stations) {
      const trainId = st.id === 'east_station' ? 'train_2' : 'train_1';
      const r = addRing(st.managerCollectPos.x, st.managerCollectPos.z, this.worldState.isTrainUnlocked(trainId) ? this.ringMatGold : this.ringMatGray);
      this.trainRings.set(trainId, r);
    }
  }

  bindUI() {
    // Unlock environmental Web Audio on first user input
    const unlockAudio = () => {
      this.audio.resume();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    const handleResize = () => {
      const w = Math.max(1, window.visualViewport?.width || window.innerWidth);
      const h = Math.max(1, window.visualViewport?.height || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(this._dpr);
      this.renderer.setSize(w, h);
      this.postFX?.setSize(w, h, this._dpr);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 160));
    window.visualViewport?.addEventListener('resize', handleResize);

    // Graphics quality toggle (HD / MED / LOW)
    const qualityBtn = document.getElementById('btn-quality-toggle');
    if (qualityBtn) {
      const labelFor = (m) => (m === 'high' ? 'HD' : m === 'medium' ? 'MED' : 'LOW');
      qualityBtn.textContent = labelFor(this.qualityMgr.mode);
      qualityBtn.addEventListener('click', () => {
        const preset = this.qualityMgr.cyclePreset(this.renderer);
        this._dpr = this.qualityMgr.dpr;
        this._maxDpr = this.qualityMgr.maxDpr;
        this._minDpr = this.qualityMgr.minDpr;
        this._shadowInterval = this.qualityMgr.shadowInterval;
        this.postFX?.setEnabled(Boolean(preset.usePostFX));
        this.atmosphere?.setEnvironmentIntensity(preset.envIntensity ?? 0.62);
        const w = Math.max(1, window.visualViewport?.width || window.innerWidth);
        const h = Math.max(1, window.visualViewport?.height || window.innerHeight);
        this.postFX?.setSize(w, h, this._dpr);
        qualityBtn.textContent = labelFor(preset.id);
        this.showToast(`🎮 Graphics quality set to ${preset.label}`);
      });
    }

    // Camera view toggle (Third-Person <-> Aerial)
    document.getElementById('btn-view-toggle').addEventListener('click', () => {
      const mode = this.camCtrl.toggleAerialView();
      this.showToast(mode === 'aerial' ? '🎥 Aerial Zoo Overview (Walk or press V to return)' : '🚶 Third-Person Manager View');
    });

    // Delivery "CAR FULL — Collect Money" Top-Up Banner Collect button
    document.getElementById('btn-car-full-collect')?.addEventListener('click', () => {
      const res = this.deliverySystem?.summonFullCarToOrganizer(this.audio);
      if (res?.ok) {
        this.showToast(`🚗 Money Car is driving to you with ${formatINR(res.amount)}!`);
        this.updateHUD();
        if (this._ledgerOpen && this._ledgerTab === 'delivery') this.renderLedger();
      }
    });

    // Audio mute toggle
    const audioBtn = document.getElementById('btn-audio-toggle');
    audioBtn.innerHTML = (this.audio.muted || this.audio.forceMuted) ? ICONS.volumeOff : ICONS.volumeOn;
    audioBtn.addEventListener('click', () => {
      this.audio.resume();
      const muted = this.audio.toggleMute();
      audioBtn.innerHTML = muted ? ICONS.volumeOff : ICONS.volumeOn;
    });

    // Optional GameMonetize Rewarded Ad button (shown ONLY when sdk.rewardedReady() is true)
    const rewardBtn = document.getElementById('btn-rewarded-ad');
    if (rewardBtn) {
      rewardBtn.addEventListener('click', async () => {
        if (!platformSDK.isRewardedReady()) {
          this._syncRewardedAdButton();
          return;
        }
        rewardBtn.disabled = true;
        try {
          await platformSDK.showRewarded();
        } finally {
          rewardBtn.disabled = false;
          this._syncRewardedAdButton();
        }
      });
    }

    // Business Ledger Drawer toggle (L key on PC/laptop + touch-only MENU button on phones/tablets)
    const ledgerBtn = document.getElementById('btn-ledger-toggle');
    if (ledgerBtn) ledgerBtn.addEventListener('click', () => this.toggleLedger());
    const ledgerMobileBtn = document.getElementById('btn-ledger-mobile');
    if (ledgerMobileBtn) ledgerMobileBtn.addEventListener('click', () => this.toggleLedger());
    document.getElementById('btn-ledger-close').addEventListener('click', () => this.toggleLedger(false));
    for (const tab of document.querySelectorAll('.ledger-tab')) {
      tab.addEventListener('click', () => {
        this._ledgerTab = tab.dataset.tab;
        for (const t of document.querySelectorAll('.ledger-tab')) t.classList.toggle('active', t === tab);
        this.renderLedger();
      });
    }
    document.getElementById('btn-reset-save').addEventListener('click', () => this.openResetConfirmation());

    // Confirmation Modal wiring
    const backdrop = document.getElementById('confirm-backdrop');
    document.getElementById('confirm-cancel').addEventListener('click', () => this.closeConfirmModal());
    document.getElementById('confirm-ok').addEventListener('click', () => {
      const fn = this._confirmAction;
      this.closeConfirmModal();
      if (fn) fn();
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeConfirmModal();
    });

    // Keyboard interaction shortcuts: E = primary, B = secondary, L = ledger, Enter = confirm
    // (Skip Esc on Playgama builds per requirement 1.5.2 — browsers reserve Esc to exit fullscreen.)
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (this._confirmAction !== null || !backdrop.classList.contains('hidden')) {
        if (k === 'escape' && PLATFORM_ID !== 'playgama') this.closeConfirmModal();
        else if (k === 'enter' && !document.getElementById('confirm-ok').disabled) {
          const fn = this._confirmAction;
          this.closeConfirmModal();
          if (fn) fn();
        }
        return;
      }
      if (k === 'l') {
        this.toggleLedger();
      } else if (k === 'escape' && PLATFORM_ID !== 'playgama') {
        this.toggleLedger();
      } else if (k === 'e' && this.activeZone?.primaryAction) {
        this.activeZone.primaryAction();
      } else if (k === 'b' && this.activeZone?.secondaryAction) {
        this.activeZone.secondaryAction();
      } else if (k === 'h' && this.activeZone?.hireAction) {
        this.activeZone.hireAction();
      }
    });
  }

  openConfirmModal({ title, rows, warning = '', okLabel = 'Confirm', okClass = '', disabled = false, onConfirm }) {
    document.getElementById('confirm-title').textContent = title;
    const body = document.getElementById('confirm-body');
    body.innerHTML = rows.map((r) => `<div class="confirm-row"><span>${r.label}</span><b class="${r.cls || ''}">${r.value}</b></div>`).join('');
    const warnEl = document.getElementById('confirm-warning');
    if (warning) {
      warnEl.textContent = warning;
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = okLabel;
    okBtn.className = `act-btn ${okClass}`.trim();
    okBtn.disabled = disabled;
    this._confirmAction = disabled ? null : onConfirm;
    document.getElementById('confirm-backdrop').classList.remove('hidden');
  }

  closeConfirmModal() {
    this._confirmAction = null;
    document.getElementById('confirm-backdrop').classList.add('hidden');
  }

  toggleLedger(forceState) {
    this._ledgerOpen = typeof forceState === 'boolean' ? forceState : !this._ledgerOpen;
    document.getElementById('ledger-drawer').classList.toggle('hidden', !this._ledgerOpen);
    if (this._ledgerOpen) this.renderLedger();
  }

  directionHint(x, z) {
    const dx = x - this.manager.x;
    const dz = z - this.manager.z;
    const d = Math.round(Math.hypot(dx, dz));
    const ns = Math.abs(dz) > 6 ? (dz < 0 ? 'N' : 'S') : '';
    const ew = Math.abs(dx) > 6 ? (dx > 0 ? 'E' : 'W') : '';
    return `${d}m${ns || ew ? ` ${ns}${ew}` : ''}`;
  }

  renderLedger() {
    const sumEl = document.getElementById('ledger-summary');
    const listEl = document.getElementById('ledger-list');
    const uncollected = this.worldState.getCounterCash();
    const cs = this.visitorSystem.getCustomerStats();
    sumEl.innerHTML = `
      <div class="ledger-stat">Balance / Uncollected<b class="green">${formatINR(this.worldState.cash)} <small style="color:#f5b942">(${formatINR(uncollected)})</small></b></div>
      <div class="ledger-stat">Earned / Spent<b class="green">${formatINR(this.worldState.totalEarned)} <small style="color:#cbd5e1">/ ${formatINR(this.worldState.totalSpent)}</small></b></div>
      <div class="ledger-stat">Counter Men Hired<b class="gold">${this.worldState.getHiredCounterManCount()} (₹40k each)</b></div>
      <div class="ledger-stat">Inside / Target<b class="gold">${cs.inside} / ${cs.target}</b></div>
      <div class="ledger-stat">Viewing / Shopping<b>${cs.viewing} / ${cs.shopping}</b></div>
      <div class="ledger-stat">On Trains / Unlocked<b>${cs.ridingTrain} • ${this.worldState.getUnlockedTrainCount()}/2</b></div>
    `;

    if (this._ledgerTab === 'zones') {
      const p1 = this.worldState.getTier1Progress();
      const tierItem = `<div class="ledger-item ${p1.complete ? '' : 'locked'}">
        <div>
          <div class="ledger-item-title">🚧 Section 1 (North Tier Fence)</div>
          <div class="ledger-item-meta">${p1.complete
            ? 'Complete! South Zoo Fence is OPEN'
            : `Unlock all North enclosures & shops: ${p1.unlocked} / ${p1.total} (${p1.total - p1.unlocked} left)`}</div>
        </div>
        <span class="ledger-badge ${p1.complete ? 'open' : 'lock'}">${p1.complete ? 'OPEN' : `${p1.unlocked}/${p1.total}`}</span>
      </div>`;
      const nextShop = this.expansionBounds?.getNextLockedShop();
      const nextItems = [tierItem];
      if (nextShop) {
        const uPrice = getShopUnlockPrice(nextShop.id);
        const canAff = this.worldState.cash >= uPrice;
        const hint = this.directionHint(nextShop.collectSpot?.x ?? nextShop.center.x, nextShop.collectSpot?.z ?? nextShop.center.z);
        nextItems.push(`<div class="ledger-item locked">
          <div>
            <div class="ledger-item-title">⭐ Next Shop: ${nextShop.name}</div>
            <div class="ledger-item-meta">${nextShop.type} • Unlock ${formatINR(uPrice)} • ${hint}</div>
          </div>
          <button type="button" class="ledger-unlock-btn ${canAff ? '' : 'cant-afford'}" data-unlock-shop="${nextShop.id}">UNLOCK</button>
        </div>`);
      }
      const trainItems = Object.values(TRAIN_PROGRESSION).map((t) => {
        const unlocked = this.worldState.isTrainUnlocked(t.id);
        const st = this.trainSystem.stations.find((s) => s.id === t.stationId);
        const cash = this.worldState.trainCounters[t.stationId]?.cash || 0;
        const canAff = this.worldState.cash >= t.unlockPrice;
        const hint = st ? this.directionHint(st.boothPos.x, st.boothPos.z) : '';
        return `<div class="ledger-item ${unlocked ? '' : 'locked'}">
          <div>
            <div class="ledger-item-title">🚂 ${t.name}</div>
            <div class="ledger-item-meta">${unlocked
              ? `Active • Ticket ₹60 • Cash ${formatINR(cash)} • ${hint}`
              : `Unlock ${formatINR(t.unlockPrice)} • Station ${hint}`}</div>
          </div>
          ${unlocked
            ? '<span class="ledger-badge open">RUNNING</span>'
            : `<button type="button" class="ledger-unlock-btn ${canAff ? '' : 'cant-afford'}" data-unlock-train="${t.id}">UNLOCK</button>`}
        </div>`;
      });
      listEl.innerHTML = [...nextItems, ...trainItems].join('');
    } else if (this._ledgerTab === 'delivery') {
      this.renderDeliveryTab(listEl);
    } else if (this._ledgerTab === 'enclosures') {
      const tier1Done = this.worldState.isTier1Complete();
      const items = [...ENCLOSURE_SPECS].sort((a, b) => {
        const ua = this.worldState.isEnclosureUnlocked(a.id) ? 0 : 1;
        const ub = this.worldState.isEnclosureUnlocked(b.id) ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return getEnclosureUnlockPrice(a.id) - getEnclosureUnlockPrice(b.id);
      });
      listEl.innerHTML = items.map((enc) => {
        const unlocked = this.worldState.isEnclosureUnlocked(enc.id);
        const uPrice = getEnclosureUnlockPrice(enc.id);
        const vPrice = getEnclosureViewingPrice(enc.id);
        const cState = this.worldState.enclosureCounters[enc.id];
        const waiting = cState?.cash || 0;
        const behindFence = !tier1Done && !isPointNorthOfTier1Fence(enc.center.x, enc.center.z);
        const canAff = this.worldState.cash >= uPrice && !behindFence;
        const hint = enc.viewingCounter ? this.directionHint(enc.viewingCounter.managerCollectPos.x, enc.viewingCounter.managerCollectPos.z) : '';
        return `<div class="ledger-item ${unlocked ? '' : 'locked'}">
          <div>
            <div class="ledger-item-title">${enc.shortName || enc.name}</div>
            <div class="ledger-item-meta">${unlocked
              ? `Ticket ${formatINR(vPrice)} • Cash ${formatINR(waiting)} • ${hint}`
              : `Unlock ${formatINR(uPrice)} • Ticket ${formatINR(vPrice)}${behindFence ? ' • Section 2' : ''} • ${hint}`}</div>
          </div>
          ${unlocked
            ? '<span class="ledger-badge open">UNLOCKED</span>'
            : `<button type="button" class="ledger-unlock-btn ${canAff ? '' : 'cant-afford'}" data-unlock-enc="${enc.id}">${behindFence ? 'SEC 2' : 'UNLOCK'}</button>`}
        </div>`;
      }).join('');
    } else if (this._ledgerTab === 'shops') {
      const tier1Done = this.worldState.isTier1Complete();
      const items = [...this.shopSystem.shops].sort((a, b) => {
        const ua = this.worldState.isShopUnlocked(a.spec.id) ? 0 : 1;
        const ub = this.worldState.isShopUnlocked(b.spec.id) ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return getShopUnlockPrice(a.spec.id) - getShopUnlockPrice(b.spec.id);
      });
      listEl.innerHTML = items.map((shop) => {
        const unlocked = this.worldState.isShopUnlocked(shop.spec.id);
        const uPrice = getShopUnlockPrice(shop.spec.id);
        const sState = this.worldState.shopCounters[shop.spec.id];
        const waiting = sState?.cash || 0;
        const behindFence = !tier1Done && !isPointNorthOfTier1Fence(shop.spec.center.x, shop.spec.center.z);
        const canAff = this.worldState.cash >= uPrice && !behindFence;
        const hint = this.directionHint(shop.collectSpot.x, shop.collectSpot.z);
        return `<div class="ledger-item ${unlocked ? '' : 'locked'}">
          <div>
            <div class="ledger-item-title">${shop.spec.name}</div>
            <div class="ledger-item-meta">${unlocked
              ? `${shop.spec.type} • ${formatINR(shop.spec.itemPrice)} • Cash ${formatINR(waiting)} • ${hint}`
              : `Unlock ${formatINR(uPrice)} • ${shop.spec.type}${behindFence ? ' • Section 2' : ''} • ${hint}`}</div>
          </div>
          ${unlocked
            ? '<span class="ledger-badge open">UNLOCKED</span>'
            : `<button type="button" class="ledger-unlock-btn ${canAff ? '' : 'cant-afford'}" data-unlock-shop="${shop.spec.id}">${behindFence ? 'SEC 2' : 'UNLOCK'}</button>`}
        </div>`;
      }).join('');
    } else {
      const txs = this.worldState.transactions;
      if (!txs.length) {
        listEl.innerHTML = `<div class="ledger-item"><div class="ledger-item-meta">No collections or unlocks recorded yet. Collect cash from counters to begin!</div></div>`;
      } else {
        listEl.innerHTML = txs.slice(0, 60).map((tx) => {
          const isPos = tx.amount >= 0;
          return `<div class="ledger-item">
            <div>
              <div class="ledger-item-title">${tx.label}</div>
              <div class="ledger-item-meta">Day ${tx.day} • Balance ${formatINR(tx.balanceAfter)}</div>
            </div>
            <span class="ledger-badge ${isPos ? 'open' : 'lock'}">${isPos ? '+' : '-'}${formatINR(Math.abs(tx.amount))}</span>
          </div>`;
        }).join('');
      }
    }

    // Bind clickable UNLOCK buttons inside Ledger tabs (works identically on PC & mobile!)
    listEl.querySelectorAll('[data-unlock-enc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-unlock-enc');
        const enc = ENCLOSURE_SPECS.find((e) => e.id === id);
        if (enc) this.openUnlockEnclosureModal(enc);
      });
    });
    listEl.querySelectorAll('[data-unlock-shop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-unlock-shop');
        const shop = this.shopSystem.shops.find((s) => s.spec.id === id);
        if (shop) this.openUnlockShopModal(shop);
      });
    });
    listEl.querySelectorAll('[data-unlock-train]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.getAttribute('data-unlock-train');
        const tInfo = TRAIN_PROGRESSION[tid];
        const st = tInfo ? this.trainSystem.stations.find((s) => s.id === tInfo.stationId) : null;
        if (tInfo && st) this.openUnlockTrainModal(tid, st);
      });
    });
  }

  renderDeliveryTab(listEl) {
    const snap = this.deliverySystem.getStatusSnapshot();
    if (!snap.hired) {
      const canAfford = this.worldState.cash >= DELIVERY_MAN_COST;
      const rosterOpts = DELIVERY_STAFF_ROSTER.map((n) => `<option value="${n}">${n}</option>`).join('');
      listEl.innerHTML = `
        <div class="dlv-card">
          <div class="dlv-section-title">Car Shop • Only 1 Money Car</div>
          <div class="ledger-item-meta">Visit the <b>Car Shop near the Entry Gate</b> or buy here! Once purchased, this single Money Car automatically collects cash from every unlocked counter, drives to you on the zoo roads, and honks so you can collect it directly from the car.</div>
          <div class="dlv-grid">
            <div class="dlv-stat">Car Price<b class="gold">${formatINR(DELIVERY_MAN_COST)}</b></div>
            <div class="dlv-stat">Driver Salary<b>${formatINR(DELIVERY_MAN_SALARY)}/day</b></div>
            <div class="dlv-stat">Vehicle<b>${DEFAULT_DELIVERY_VAN}</b></div>
            <div class="dlv-stat">Your Balance<b class="${canAfford ? 'green' : ''}">${formatINR(this.worldState.cash)}</b></div>
          </div>
          <div class="dlv-row">
            <select id="dlv-hire-select" class="dlv-select">${rosterOpts}</select>
            <button id="dlv-btn-hire" class="dlv-btn gold" ${canAfford ? '' : 'disabled'}>Buy Car (${formatINR(DELIVERY_MAN_COST)})</button>
          </div>
          ${canAfford ? '' : `<div class="ledger-item-meta" style="color:#fca5a5;">Insufficient balance: need ${formatINR(DELIVERY_MAN_COST - this.worldState.cash)} more.</div>`}
        </div>
      `;
      const hireBtn = listEl.querySelector('#dlv-btn-hire');
      if (hireBtn) {
        hireBtn.addEventListener('click', () => {
          const picked = listEl.querySelector('#dlv-hire-select')?.value || DELIVERY_STAFF_ROSTER[0];
          this.openHireDeliveryModal(picked);
        });
      }
      return;
    }

    const busy = snap.rawState !== 'idle_parked' && snap.rawState !== 'resting' && snap.rawState !== 'waiting_at_organizer';
    const eligible = snap.eligibleCounters || [];
    const singleOpts = eligible.length > 0
      ? eligible.map((c) => `<option value="${c.key}">${c.label} (${formatINR(c.cash)})</option>`).join('')
      : `<option value="">No counters with cash</option>`;
    const multiHtml = eligible.length > 0
      ? eligible.map((c) => `<label class="dlv-check-item"><span><input type="checkbox" class="dlv-multi-cb" value="${c.key}" checked /> ${c.label}</span><b style="color:#34d399;">${formatINR(c.cash)}</b></label>`).join('')
      : `<div class="ledger-item-meta">All unlocked counters currently have ₹0 waiting.</div>`;
    const replaceOpts = DELIVERY_STAFF_ROSTER
      .filter((n) => n !== snap.workerName)
      .map((n) => `<option value="${n}">${n}</option>`).join('');
    const histHtml = snap.history.length > 0
      ? snap.history.slice(0, 12).map((h) => `<div class="ledger-item">
          <div>
            <div class="ledger-item-title">${h.countersLabel}</div>
            <div class="ledger-item-meta">${h.workerName} • Day ${h.day} • ${h.txId}</div>
          </div>
          <span class="ledger-badge open">+${formatINR(h.amount)}</span>
        </div>`).join('')
      : `<div class="ledger-item-meta">No completed deliveries yet. Dispatch the van above!</div>`;

    // Vehicle Dashboard & "MONEY COLLECTOR FULL!" stats
    const maxCap = snap.maxCapacity || 200000;
    const inCar = Math.round(snap.inTransitCash || 0);
    const pct = Math.min(100, Math.round((inCar / maxCap) * 100));

    listEl.innerHTML = `
      <div class="dlv-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <div>
            <div class="ledger-item-title">🚚 ${snap.workerName}</div>
            <div class="ledger-item-meta">${snap.assignedVan}</div>
          </div>
          <span class="ledger-badge ${busy ? 'lock' : 'open'}">${snap.status}</span>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;">
            <span>Cargo Load</span>
            <b style="color:${snap.carFull ? '#fbbf24' : '#34d399'};">${formatINR(inCar)} / ${formatINR(maxCap)} (${pct}%)</b>
          </div>
          <div class="dlv-progress-track"><div class="dlv-progress-fill" style="width:${pct}%"></div></div>
        </div>
        <div class="dlv-grid">
          <div class="dlv-stat">Current Location<b>${snap.location}</b></div>
          <div class="dlv-stat">Current Counter<b>${snap.currentCounter || 'None'}</b></div>
          <div class="dlv-stat">Counters Visited<b>${snap.countersVisited || 0}</b></div>
          <div class="dlv-stat">Total Collected<b class="gold">${formatINR(snap.totalCollected || 0)}</b></div>
          <div class="dlv-stat">Delivered to Storage<b class="green">${formatINR(snap.storedDeliveredCash || 0)}</b></div>
          <div class="dlv-stat">Completed Trips<b>${snap.completedDeliveries}</b></div>
        </div>
        <div class="ledger-item-meta">Task: <b>${snap.task}</b>${snap.blockedByPedestrian ? ' • ⚠️ Waiting for visitors (horn)' : ''}</div>
      </div>

      <div class="dlv-card">
        <div class="dlv-section-title">Assign Vehicle Task</div>
        <div class="dlv-row">
          <select id="dlv-single-select" class="dlv-select">${singleOpts}</select>
          <button id="dlv-btn-single" class="dlv-btn" ${busy || snap.carFull || eligible.length === 0 ? 'disabled' : ''}>Collect One</button>
        </div>
        <div class="dlv-check-list">${multiHtml}</div>
        <div class="dlv-row">
          <button id="dlv-btn-multi" class="dlv-btn" ${busy || snap.carFull || eligible.length === 0 ? 'disabled' : ''}>Collect Selected</button>
          <button id="dlv-btn-all" class="dlv-btn gold" ${busy || snap.carFull || eligible.length === 0 ? 'disabled' : ''}>Collect All Eligible</button>
          <button id="dlv-btn-return" class="dlv-btn ${snap.carFull ? 'gold' : ''}" ${inCar <= 0 ? 'disabled' : ''}>CALL VEHICLE</button>
        </div>
      </div>

      <div class="dlv-card">
        <div class="dlv-section-title">Staff Management</div>
        <div class="dlv-row">
          <select id="dlv-replace-select" class="dlv-select">${replaceOpts}</select>
          <button id="dlv-btn-replace" class="dlv-btn">Replace Staff</button>
          <button id="dlv-btn-fire" class="dlv-btn danger">Fire</button>
        </div>
      </div>

      <div class="dlv-card">
        <div class="dlv-section-title">Delivery History</div>
        ${histHtml}
      </div>
    `;

    listEl.querySelector('#dlv-btn-single')?.addEventListener('click', () => {
      const key = listEl.querySelector('#dlv-single-select')?.value;
      const res = this.deliverySystem.assignSingleCounter(key);
      if (!res.ok) this.showToast('⚠️ Counter has ₹0 or van is busy.');
      this.renderLedger();
    });
    listEl.querySelector('#dlv-btn-multi')?.addEventListener('click', () => {
      const keys = Array.from(listEl.querySelectorAll('.dlv-multi-cb:checked')).map((el) => el.value);
      const res = this.deliverySystem.assignMultipleCounters(keys);
      if (!res.ok) this.showToast('⚠️ Select at least one counter with cash.');
      this.renderLedger();
    });
    listEl.querySelector('#dlv-btn-all')?.addEventListener('click', () => {
      const res = this.deliverySystem.assignAllEligibleCounters();
      if (!res.ok) this.showToast('⚠️ No unlocked counters have waiting cash right now.');
      this.renderLedger();
    });
    listEl.querySelector('#dlv-btn-return')?.addEventListener('click', () => {
      this.deliverySystem.returnToStorage();
      this.renderLedger();
    });
    listEl.querySelector('#dlv-btn-replace')?.addEventListener('click', () => {
      const next = listEl.querySelector('#dlv-replace-select')?.value;
      const res = this.worldState.replaceDeliveryMan(next);
      if (res.ok) this.showToast(`🔄 Replaced delivery worker with ${res.workerName}.`);
      this.renderLedger();
    });
    listEl.querySelector('#dlv-btn-fire')?.addEventListener('click', () => {
      this.openFireDeliveryModal();
    });
  }

  openHireDeliveryModal(workerName) {
    const bal = this.worldState.cash;
    const canAfford = bal >= DELIVERY_MAN_COST;
    this.openConfirmModal({
      title: `Buy Money Car (${workerName})?`,
      rows: [
        { label: 'Car Shop Limit', value: 'Only 1 Car in the Zoo' },
        { label: 'Vehicle', value: DEFAULT_DELIVERY_VAN },
        { label: 'Price (One-Time)', value: formatINR(DELIVERY_MAN_COST), cls: 'gold' },
        { label: 'How It Works', value: 'Collects all counters → drives to you → honks' },
        { label: 'Available Balance', value: formatINR(bal) },
        { label: 'Balance After Purchase', value: canAfford ? formatINR(bal - DELIVERY_MAN_COST) : 'Insufficient Funds', cls: canAfford ? 'green' : 'red' }
      ],
      warning: canAfford
        ? 'Once bought, the Money Car stays permanently yours (never charged again on reload). Collect cash directly from the car when it honks near you!'
        : `Need ${formatINR(DELIVERY_MAN_COST - bal)} more in Available Balance.`,
      okLabel: canAfford ? `Confirm Buy (${formatINR(DELIVERY_MAN_COST)})` : 'Insufficient Balance',
      disabled: !canAfford,
      onConfirm: () => {
        const res = this.worldState.hireDeliveryMan(workerName, DELIVERY_MAN_COST);
        if (!res.ok) {
          this.showToast(`⚠️ Could not buy Money Car: need ${formatINR(DELIVERY_MAN_COST)} balance.`);
          return;
        }
        this.deliverySystem.syncVisibility();
        this.audio.playActionChime('unlock');
        this.audio.playOrganizerHorn?.(5);
        this.showToast(`🚗 Bought Money Car! ${res.workerName} will collect from all counters & honk near you.`);
        if (this._ledgerOpen) this.renderLedger();
      }
    });
  }

  openFireDeliveryModal() {
    const dv = this.worldState.delivery;
    this.openConfirmModal({
      title: `Fire ${dv.workerName}?`,
      rows: [
        { label: 'Assigned Van', value: dv.assignedVan },
        { label: 'In-Transit Cash', value: formatINR(dv.inTransitCash), cls: dv.inTransitCash > 0 ? 'gold' : 'green' }
      ],
      warning: dv.inTransitCash > 0
        ? `Any cash currently in transit (${formatINR(dv.inTransitCash)}) will be safely returned to your balance & Money Storage.`
        : 'Re-hiring later will cost ₹5,00,000.',
      okLabel: 'Confirm Dismiss',
      onConfirm: () => {
        const res = this.worldState.fireDeliveryMan();
        if (res.ok) {
          this.deliverySystem.state = 'idle_parked';
          this.deliverySystem.pendingStops = [];
          this.deliverySystem.activeStop = null;
          this.deliverySystem.syncVisibility();
          this.deliverySystem.updateStoragePileVisual();
          this.showToast(res.recovered > 0
            ? `Dismissed ${res.workerName}. Safely recovered ${formatINR(res.recovered)}!`
            : `Dismissed ${res.workerName}.`);
          if (this._ledgerOpen) this.renderLedger();
        }
      }
    });
  }

  openResetConfirmation() {
    this.openConfirmModal({
      title: 'Start a New Zoo?',
      rows: [
        { label: 'Reset Enclosures', value: 'Only Rabbit unlocked' },
        { label: 'Reset Shops', value: 'Only Gift Shop unlocked' },
        { label: 'Starting Balance', value: formatINR(STARTING_BALANCE), cls: 'gold' }
      ],
      warning: 'This permanently clears your saved progress and reloads the game.',
      okLabel: 'Reset & Restart',
      okClass: '',
      onConfirm: () => {
        this.worldState.resetSave();
        window.location.reload();
      }
    });
  }

  evaluateProximityInteraction() {
    const mx = this.manager.x;
    const mz = this.manager.z;
    const rabbitSpec = ENCLOSURE_SPECS.find((e) => e.id === 'rabbit');
    const rabbitCount = this.animalSystem.getRabbits().length;
    const care = this.worldState.rabbitCare;

    // 0A. Collect Money physically directly from the Money Collector Vehicle!
    if (this.deliverySystem?.canOrganizerCollectFromCar(mx, mz)) {
      const carCash = Math.round(this.worldState.delivery.inTransitCash || 0);
      return {
        key: `car_collect_${carCash}`,
        meta: `<b>COLLECT MONEY FROM VEHICLE</b> • ${formatINR(carCash)} / ₹2,00,000`,
        buttons: [
          {
            label: `COLLECT MONEY FROM VEHICLE (${formatINR(carCash)})`,
            key: 'E',
            cls: '',
            fn: () => {
              const r = this.deliverySystem.collectCashFromCar(this.audio);
              if (r?.ok) {
                this.manager.triggerAction('collect', this.deliverySystem.vanX, this.deliverySystem.vanZ);
                this.lastPromptKey = '';
                if (this._ledgerOpen) this.renderLedger();
              }
            }
          }
        ],
        primaryAction: () => {
          const r = this.deliverySystem.collectCashFromCar(this.audio);
          if (r?.ok) {
            this.manager.triggerAction('collect', this.deliverySystem.vanX, this.deliverySystem.vanZ);
            this.lastPromptKey = '';
            if (this._ledgerOpen) this.renderLedger();
          }
        }
      };
    }

    // 0B. Car Shop near Entry Gate (ONLY 1 Money Car in the whole game — ₹5,00,000!)
    if (this.deliverySystem && !this.worldState.isDeliveryManHired() && this.deliverySystem.isManagerNearCarShop(mx, mz, 6.2)) {
      const canAfford = this.worldState.cash >= DELIVERY_MAN_COST;
      return {
        key: `car_shop_buy_${canAfford ? 1 : 0}_${this.worldState.cash}`,
        meta: `<b>Car Shop</b> • Only 1 Money Car • <b>${formatINR(DELIVERY_MAN_COST)}</b>`,
        buttons: [
          {
            label: `Buy Money Car (${formatINR(DELIVERY_MAN_COST)})`,
            key: 'E',
            cls: canAfford ? '' : 'locked-btn',
            fn: () => this.openHireDeliveryModal(DELIVERY_STAFF_ROSTER[0])
          }
        ],
        primaryAction: () => this.openHireDeliveryModal(DELIVERY_STAFF_ROSTER[0])
      };
    }

    // 0. Locked Expansion Boundary Gates (unlock land zone -> gate slides open + smooth color sweep!)
    const nearGate = this.expansionBounds?.findNearbyLockedGate(mx, mz, 4.6);
    if (nearGate) {
      const zPrice = getZoneUnlockPrice(nearGate.zoneId);
      const canAfford = this.worldState.cash >= zPrice;
      return {
        key: `lock_zone_${nearGate.zoneId}_${canAfford ? 1 : 0}_${this.worldState.cash}`,
        meta: `<b>${nearGate.label}</b> • EXPANSION AREA LOCKED • <b>${formatINR(zPrice)}</b>`,
        buttons: [
          {
            label: `Expand Area (${formatINR(zPrice)})`,
            key: 'E',
            cls: canAfford ? '' : 'locked-btn',
            fn: () => this.openUnlockZoneModal(nearGate)
          }
        ],
        primaryAction: () => this.openUnlockZoneModal(nearGate)
      };
    }

    // 1. Main Entrance Entry Counter (RIGHT side open; Collect Money + Hire Counter Man ₹40k inside!)
    if (this.archSystem.entryMeta) {
      const em = this.archSystem.entryMeta;
      const insideEntry = isPointInsideLocalBooth(mx, mz, em.x, em.z, 0, em.hw, em.hd);
      if (insideEntry) {
        const waiting = this.worldState.ticketCounterCash;
        const hired = this.worldState.hasCounterMan('main_entry');
        const buttons = [];
        if (waiting > 0) {
          buttons.push({ label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectTicketCash() });
        }
        if (!hired) {
          buttons.push({
            label: `Hire Counter Man (${formatINR(COUNTER_MAN_COST)})`,
            key: waiting > 0 ? 'H' : 'E',
            cls: this.worldState.cash >= COUNTER_MAN_COST ? 'teal' : 'locked-btn',
            fn: () => this.doHireCounterMan('main_entry', 'Main Entry Counter')
          });
        }
        if (buttons.length > 0) {
          return {
            key: `entry_${waiting}_${hired ? 1 : 0}_${this.worldState.cash >= COUNTER_MAN_COST ? 1 : 0}`,
            meta: '',
            buttons,
            primaryAction: waiting > 0 ? () => this.collectTicketCash() : () => this.doHireCounterMan('main_entry', 'Main Entry Counter'),
            hireAction: !hired ? () => this.doHireCounterMan('main_entry', 'Main Entry Counter') : null
          };
        }
      }
    }

    // 1B. Individual Animal Viewing Counters (LOCKED = Unlock, UNLOCKED = RIGHT side open + Collect/Hire inside!)
    for (const enc of ENCLOSURE_SPECS) {
      if (!enc.viewingCounter) continue;
      const vc = enc.viewingCounter;
      const cState = this.worldState.enclosureCounters[enc.id];
      if (!cState) continue;
      const nearCollect = Math.hypot(mx - vc.managerCollectPos.x, mz - vc.managerCollectPos.z) < 3.6;
      const nearBooth = Math.hypot(mx - vc.boothPos.x, mz - vc.boothPos.z) < 3.8;
      const dk = vc.viewingDeck;
      const nearDeck = dk && Math.abs(mx - dk.x) < dk.w * 0.5 + 1.8 && Math.abs(mz - dk.z) < dk.d * 0.5 + 1.8;
      const insideHere = isPointInsideLocalBooth(mx, mz, vc.boothPos.x, vc.boothPos.z, vc.boothYaw || 0, vc.boothHalfW ?? 1.0, vc.boothHalfD ?? 0.8);
      if (!nearCollect && !nearBooth && !nearDeck && !insideHere) continue;

      const unlocked = this.worldState.isEnclosureUnlocked(enc.id);
      if (!unlocked) {
        const uPrice = getEnclosureUnlockPrice(enc.id);
        const vPrice = getEnclosureViewingPrice(enc.id);
        const canAfford = this.worldState.cash >= uPrice;
        return {
          key: `lock_enc_${enc.id}_${canAfford ? 1 : 0}_${this.worldState.cash}`,
          meta: `<b>${enc.name}</b> • LOCKED • Unlock <b>${formatINR(uPrice)}</b> • Viewing Fee ${formatINR(vPrice)}`,
          buttons: [
            {
              label: `Unlock ${cState.animalName} (${formatINR(uPrice)})`,
              key: 'E',
              cls: canAfford ? '' : 'locked-btn',
              fn: () => this.openUnlockEnclosureModal(enc)
            }
          ],
          primaryAction: () => this.openUnlockEnclosureModal(enc)
        };
      }

      if (insideHere) {
        const waiting = cState.cash;
        const staffId = vc.staffId || `vc_${enc.id}`;
        const hired = this.worldState.hasCounterMan(staffId);
        const buttons = [];
        if (waiting > 0) {
          buttons.push({ label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectEnclosureCash(enc.id) });
        }
        if (!hired) {
          buttons.push({
            label: `Hire Counter Man (${formatINR(COUNTER_MAN_COST)})`,
            key: waiting > 0 ? 'H' : 'E',
            cls: this.worldState.cash >= COUNTER_MAN_COST ? 'teal' : 'locked-btn',
            fn: () => this.doHireCounterMan(staffId, cState.counterName)
          });
        }
        if (buttons.length > 0) {
          return {
            key: `vc_${enc.id}_${waiting}_${hired ? 1 : 0}_${this.worldState.cash >= COUNTER_MAN_COST ? 1 : 0}`,
            meta: '',
            buttons,
            primaryAction: waiting > 0 ? () => this.collectEnclosureCash(enc.id) : () => this.doHireCounterMan(staffId, cState.counterName),
            hireAction: !hired ? () => this.doHireCounterMan(staffId, cState.counterName) : null
          };
        }
      }
    }

    // 1C. Individual Shop Cash Registers (LOCKED = Unlock, UNLOCKED = RIGHT side open + Collect/Hire inside!)
    for (const shop of this.shopSystem.shops) {
      const sState = this.worldState.shopCounters[shop.spec.id];
      if (!sState) continue;
      const nearCollect = Math.hypot(mx - shop.collectSpot.x, mz - shop.collectSpot.z) < 3.6;
      const nearService = Math.hypot(mx - shop.serviceSpot.x, mz - shop.serviceSpot.z) < 3.8;
      const insideHere = isPointInsideLocalBooth(mx, mz, shop.spec.center.x, shop.spec.center.z, shop.spec.rotY || 0, shop.spec.w * 0.5, shop.spec.d * 0.5);
      if (!nearCollect && !nearService && !insideHere) continue;

      const unlocked = this.worldState.isShopUnlocked(shop.spec.id);
      if (!unlocked) {
        const uPrice = getShopUnlockPrice(shop.spec.id);
        const canAfford = this.worldState.cash >= uPrice;
        return {
          key: `lock_shop_${shop.spec.id}_${canAfford ? 1 : 0}_${this.worldState.cash}`,
          meta: `<b>${shop.spec.name}</b> (${shop.spec.type}) • LOCKED • Unlock <b>${formatINR(uPrice)}</b>`,
          buttons: [
            {
              label: `Unlock ${shop.spec.type} (${formatINR(uPrice)})`,
              key: 'E',
              cls: canAfford ? '' : 'locked-btn',
              fn: () => this.openUnlockShopModal(shop)
            }
          ],
          primaryAction: () => this.openUnlockShopModal(shop)
        };
      }

      if (insideHere) {
        const waiting = sState.cash;
        const staffId = shop.staffId || `shop_${shop.spec.id}`;
        const hired = this.worldState.hasCounterMan(staffId);
        const buttons = [];
        if (waiting > 0) {
          buttons.push({ label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectShopCash(shop) });
        }
        if (!hired) {
          buttons.push({
            label: `Hire Counter Man (${formatINR(COUNTER_MAN_COST)})`,
            key: waiting > 0 ? 'H' : 'E',
            cls: this.worldState.cash >= COUNTER_MAN_COST ? 'teal' : 'locked-btn',
            fn: () => this.doHireCounterMan(staffId, sState.name)
          });
        }
        if (buttons.length > 0) {
          return {
            key: `shop_${shop.spec.id}_${waiting}_${hired ? 1 : 0}_${this.worldState.cash >= COUNTER_MAN_COST ? 1 : 0}`,
            meta: '',
            buttons,
            primaryAction: waiting > 0 ? () => this.collectShopCash(shop) : () => this.doHireCounterMan(staffId, sState.name),
            hireAction: !hired ? () => this.doHireCounterMan(staffId, sState.name) : null
          };
        }
      }
    }

    // 1D. Separate Safari Train Station Ticket Counters (LOCKED = Unlock, UNLOCKED = RIGHT side open + Collect/Hire inside!)
    for (const st of this.trainSystem.stations) {
      const tState = this.worldState.trainCounters[st.id];
      if (!tState) continue;
      const nearCollect = Math.hypot(mx - st.managerCollectPos.x, mz - st.managerCollectPos.z) < 3.8;
      const nearBooth = Math.hypot(mx - st.boothPos.x, mz - st.boothPos.z) < 3.8;
      const insideHere = isPointInsideLocalBooth(mx, mz, st.boothPos.x, st.boothPos.z, st.boothYaw || 0, st.boothHalfW ?? 1.0, st.boothHalfD ?? 0.75);
      if (!nearCollect && !nearBooth && !insideHere) continue;

      const trainId = st.id === 'east_station' ? 'train_2' : 'train_1';
      if (!this.worldState.isTrainUnlocked(trainId)) {
        const uPrice = getTrainUnlockPrice(trainId);
        const canAfford = this.worldState.cash >= uPrice;
        const tLabel = TRAIN_PROGRESSION[trainId]?.name || trainId;
        return {
          key: `lock_train_${trainId}_${canAfford ? 1 : 0}_${this.worldState.cash}`,
          meta: `<b>${tLabel}</b> • LOCKED • Unlock <b>${formatINR(uPrice)}</b> • Ticket ₹60`,
          buttons: [
            {
              label: `Unlock ${tLabel} (${formatINR(uPrice)})`,
              key: 'E',
              cls: canAfford ? '' : 'locked-btn',
              fn: () => this.openUnlockTrainModal(trainId, st)
            }
          ],
          primaryAction: () => this.openUnlockTrainModal(trainId, st)
        };
      }

      if (insideHere) {
        const waiting = tState.cash;
        const staffId = st.staffId || `train_${st.id}`;
        const hired = this.worldState.hasCounterMan(staffId);
        const buttons = [];
        if (waiting > 0) {
          buttons.push({ label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectTrainCash(st) });
        }
        if (!hired) {
          buttons.push({
            label: `Hire Counter Man (${formatINR(COUNTER_MAN_COST)})`,
            key: waiting > 0 ? 'H' : 'E',
            cls: this.worldState.cash >= COUNTER_MAN_COST ? 'teal' : 'locked-btn',
            fn: () => this.doHireCounterMan(staffId, st.name)
          });
        }
        if (buttons.length > 0) {
          return {
            key: `train_${st.id}_${waiting}_${hired ? 1 : 0}_${this.worldState.cash >= COUNTER_MAN_COST ? 1 : 0}`,
            meta: '',
            buttons,
            primaryAction: waiting > 0 ? () => this.collectTrainCash(st) : () => this.doHireCounterMan(staffId, st.name),
            hireAction: !hired ? () => this.doHireCounterMan(staffId, st.name) : null
          };
        }
      }
    }

    // 2. Rabbit Water Bowl (inside Fluffy Rabbit Meadow)
    if (Math.hypot(mx - 28.2, mz - (-60.4)) < 3.4) {
      return {
        key: `water_${Math.round(care.waterLevel)}`,
        meta: `Rabbit Water Bowl: <b>${Math.round(care.waterLevel)}%</b>`,
        buttons: [
          { label: 'Refill Water', key: 'E', cls: 'teal', fn: () => this.doRefillWater() },
          { label: 'Add Rabbit (₹350)', key: 'B', cls: 'secondary', fn: () => this.doBuyRabbit(rabbitSpec) }
        ],
        primaryAction: () => this.doRefillWater(),
        secondaryAction: () => this.doBuyRabbit(rabbitSpec)
      };
    }

    // 3. Rabbit Feeding Tray (inside Fluffy Rabbit Meadow)
    if (Math.hypot(mx - 24.6, mz - (-59.8)) < 3.5) {
      return {
        key: `feed_${Math.round(care.foodLevel)}_${rabbitCount}`,
        meta: `Feeding Tray: <b>${Math.round(care.foodLevel)}%</b> • Rabbits: <b>${rabbitCount}</b>`,
        buttons: [
          { label: 'Feed Rabbits', key: 'E', cls: '', fn: () => this.doFeedRabbits() },
          { label: 'Add Rabbit (₹350)', key: 'B', cls: 'secondary', fn: () => this.doBuyRabbit(rabbitSpec) }
        ],
        primaryAction: () => this.doFeedRabbits(),
        secondaryAction: () => this.doBuyRabbit(rabbitSpec)
      };
    }

    // 4. Inside Rabbit Enclosure -> Clean Enclosure + Add Rabbit
    const insideRabbitDist = Math.hypot((mx - 26) / 12.5, (mz - (-63)) / 10.0);
    if (insideRabbitDist < 0.95) {
      return {
        key: `clean_${Math.round(care.cleanliness)}_${rabbitCount}`,
        meta: `Fluffy Rabbit Meadow • Cleanliness: <b>${Math.round(care.cleanliness)}%</b> • Rabbits: <b>${rabbitCount}</b>`,
        buttons: [
          { label: 'Clean Enclosure', key: 'E', cls: 'teal', fn: () => this.doCleanEnclosure() },
          { label: 'Add Rabbit (₹350)', key: 'B', cls: 'secondary', fn: () => this.doBuyRabbit(rabbitSpec) }
        ],
        primaryAction: () => this.doCleanEnclosure(),
        secondaryAction: () => this.doBuyRabbit(rabbitSpec)
      };
    }

    // 5. Outside Rabbit Meadow Gate / Fence -> Check Rabbits / Add Rabbit
    if (Math.hypot(mx - 26.5, mz - (-52.2)) < 4.5) {
      return {
        key: `gate_${Math.round(care.foodLevel)}_${Math.round(care.waterLevel)}_${rabbitCount}`,
        meta: `Fluffy Rabbit Meadow (<b>${rabbitCount}</b> Rabbits) • Food <b>${Math.round(care.foodLevel)}%</b> • Water <b>${Math.round(care.waterLevel)}%</b>`,
        buttons: [
          { label: 'Add Rabbit (₹350)', key: 'E', cls: '', fn: () => this.doBuyRabbit(rabbitSpec) }
        ],
        primaryAction: () => this.doBuyRabbit(rabbitSpec)
      };
    }

    return null;
  }

  openUnlockEnclosureModal(enc) {
    if (this.worldState.isEnclosureUnlocked(enc.id)) return;
    if (!this.worldState.isTier1Complete() && !isPointNorthOfTier1Fence(enc.center.x, enc.center.z)) {
      const p = this.worldState.getTier1Progress();
      this.showToast(`🚧 Locked behind Section 1 fence! Unlock North Section first (${p.unlocked}/${p.total}).`);
      return;
    }
    const price = getEnclosureUnlockPrice(enc.id);
    const vPrice = getEnclosureViewingPrice(enc.id);
    const bal = this.worldState.cash;
    const canAfford = bal >= price;
    if (!canAfford) {
      this.telemetry.trackProgressionFailed('unlock_insufficient_funds', this.worldState.getUnlockedEnclosureCount(), 'enclosure', enc.id);
    }
    this.openConfirmModal({
      title: `Unlock ${enc.name}?`,
      rows: [
        { label: 'Unlocking Fee', value: formatINR(price), cls: 'gold' },
        { label: 'Customer Viewing Ticket', value: `${formatINR(vPrice)} / guest`, cls: 'green' },
        { label: 'Available Balance', value: formatINR(bal) },
        { label: 'Balance After Purchase', value: canAfford ? formatINR(bal - price) : 'Insufficient Funds', cls: canAfford ? 'green' : 'red' }
      ],
      warning: canAfford ? '' : `Need ${formatINR(price - bal)} more! Earn & collect waiting counter cash first (uncollected cash cannot be spent).`,
      okLabel: canAfford ? `Confirm Unlock (${formatINR(price)})` : 'Insufficient Balance',
      disabled: !canAfford,
      onConfirm: () => {
        const wasTier1Done = this.worldState.isTier1Complete();
        const res = this.worldState.unlockEnclosure(enc.id, enc.name);
        if (!res.ok) {
          this.showToast(res.reason === 'insufficient_funds' ? `⚠️ Need ${formatINR(res.shortfall)} more to unlock ${enc.name}!` : '⚠️ Enclosure already unlocked.');
          return;
        }
        enc.active = true;
        const spec = ANIMAL_SPECS.find((s) => s.enclosureId === enc.id);
        if (spec?.aquatic) {
          this.aquariumSystem.setAquariumLocked(spec.id, false);
        } else {
          this.enclosureSystem.setEnclosureLocked(enc.id, false);
        }
        this.viewingCounters.refreshCounterSign(enc.id);
        const ring = this.encRings.get(enc.id);
        if (ring) ring.material = this.ringMatGold;
        if (spec) this.spawnSpeciesPopulation(spec, enc);
        this.manager.triggerAction('collect', enc.viewingCounter?.boothPos.x ?? this.manager.x, enc.viewingCounter?.boothPos.z ?? this.manager.z);
        this.audio.playActionChime('unlock');
        this.juice?.spawnBurst(enc.center.x, 0.8, enc.center.z, 26);
        this.juice?.spawnFloatingText(enc.center.x, 3.2, enc.center.z, `UNLOCKED: ${enc.shortName || enc.name}!`, 'milestone');
        this.expansionBounds?.syncZoneStates();
        this.visitorSystem.refreshTargetPopulation();
        this.lastPromptKey = '';
        if (this._ledgerOpen) this.renderLedger();
        if (!wasTier1Done && this.worldState.isTier1Complete()) {
          this.telemetry.trackProgressionCompleted('section_1', 15, 'zoo');
          this.telemetry.trackProgressionStarted('south_zoo', 16, 'zoo');
          this.showToast(`🎉 Section 1 Complete (15/15)! The red-line fence is OPEN — South Zoo unlocked!`);
        } else {
          this.showToast(`🎉 Unlocked ${enc.name}! Animals added & Viewing Counter open (${formatINR(vPrice)}/guest). Balance: ${formatINR(this.worldState.cash)}`);
        }
        this.telemetry.trackProgressionCompleted('enclosure_unlock', this.worldState.getUnlockedEnclosureCount(), 'enclosure', enc.id);
        platformSDK.requestCommercialBreak('enclosure_unlocked');
      }
    });
  }

  openUnlockZoneModal(gateDef) {
    const zInfo = ZONE_PROGRESSION[gateDef.zoneId];
    if (!zInfo || this.worldState.isZoneUnlocked(gateDef.zoneId)) return;
    const price = zInfo.unlockPrice;
    const bal = this.worldState.cash;
    const canAfford = bal >= price;
    this.openConfirmModal({
      title: `Expand: ${zInfo.name}?`,
      rows: [
        { label: 'Area Included', value: zInfo.desc || gateDef.label },
        { label: 'Expansion Fee', value: formatINR(price), cls: 'gold' },
        { label: 'Available Balance', value: formatINR(bal) },
        { label: 'Balance After Purchase', value: canAfford ? formatINR(bal - price) : 'Insufficient Funds', cls: canAfford ? 'green' : 'red' }
      ],
      warning: canAfford
        ? 'Unlocks the land, paths, trees & ponds (individual enclosures & shops inside remain locked until bought separately).'
        : `Need ${formatINR(price - bal)} more! Collect cash from unlocked counters first.`,
      okLabel: canAfford ? `Confirm Expansion (${formatINR(price)})` : 'Insufficient Balance',
      disabled: !canAfford,
      onConfirm: () => {
        const res = this.worldState.unlockZone(gateDef.zoneId, zInfo.name);
        if (!res.ok) return;
        this.expansionBounds.syncZoneStates(false);
        this.visitorSystem.refreshTargetPopulation();
        this.audio.playActionChime('unlock');
        this.lastPromptKey = '';
        if (this._ledgerOpen) this.renderLedger();
        this.showToast(`🗺️ ${zInfo.name} opened! Gate sliding open & colors restoring...`);
        this.telemetry.trackProgressionCompleted('zone_unlock', this.worldState.unlockedZones.size, 'zone', gateDef.zoneId);
        platformSDK.requestCommercialBreak('zone_unlocked');
      }
    });
  }

  openUnlockTrainModal(trainId, station) {
    const tInfo = TRAIN_PROGRESSION[trainId];
    if (!tInfo || this.worldState.isTrainUnlocked(trainId)) return;
    const price = tInfo.unlockPrice;
    const bal = this.worldState.cash;
    const canAfford = bal >= price;
    this.openConfirmModal({
      title: `Unlock ${tInfo.name}?`,
      rows: [
        { label: 'Train Service', value: `${station.name} • Ticket ₹60/guest` },
        { label: 'Unlocking Fee', value: formatINR(price), cls: 'gold' },
        { label: 'Available Balance', value: formatINR(bal) },
        { label: 'Balance After Purchase', value: canAfford ? formatINR(bal - price) : 'Insufficient Funds', cls: canAfford ? 'green' : 'red' }
      ],
      warning: canAfford
        ? `Only ${tInfo.name} will be unlocked; the other train stays locked until purchased separately.`
        : `Need ${formatINR(price - bal)} more! Collect cash from counters first.`,
      okLabel: canAfford ? `Confirm Unlock (${formatINR(price)})` : 'Insufficient Balance',
      disabled: !canAfford,
      onConfirm: () => {
        const res = this.worldState.unlockTrain(trainId, tInfo.name);
        if (!res.ok) return;
        this.trainSystem.syncTrainLockStates();
        const tRing = this.trainRings.get(trainId);
        if (tRing) tRing.material = this.ringMatGold;
        this.visitorSystem.refreshTargetPopulation();
        this.audio.playActionChime('unlock');
        this.lastPromptKey = '';
        if (this._ledgerOpen) this.renderLedger();
        this.showToast(`🚂 ${tInfo.name} is now running & accepting ₹60 tickets!`);
        this.telemetry.trackProgressionCompleted('train_unlock', this.worldState.unlockedTrains.size, 'train', trainId);
        platformSDK.requestCommercialBreak('train_unlocked');
      }
    });
  }

  openUnlockShopModal(shop) {
    if (this.worldState.isShopUnlocked(shop.spec.id)) return;
    if (!this.worldState.isTier1Complete() && !isPointNorthOfTier1Fence(shop.spec.center.x, shop.spec.center.z)) {
      const p = this.worldState.getTier1Progress();
      this.showToast(`🚧 Locked behind Section 1 fence! Unlock North Section first (${p.unlocked}/${p.total}).`);
      return;
    }
    const price = getShopUnlockPrice(shop.spec.id);
    const bal = this.worldState.cash;
    const canAfford = bal >= price;
    this.openConfirmModal({
      title: `Unlock ${shop.spec.name}?`,
      rows: [
        { label: 'Shop Type', value: shop.spec.type },
        { label: 'Unlocking Fee', value: formatINR(price), cls: 'gold' },
        { label: 'Item Price', value: `${shop.spec.itemLabel} • ${formatINR(shop.spec.itemPrice)}`, cls: 'green' },
        { label: 'Available Balance', value: formatINR(bal) },
        { label: 'Balance After Purchase', value: canAfford ? formatINR(bal - price) : 'Insufficient Funds', cls: canAfford ? 'green' : 'red' }
      ],
      warning: canAfford ? '' : `Need ${formatINR(price - bal)} more! Collect cash from unlocked counters & vehicle first (uncollected cash cannot be spent).`,
      okLabel: canAfford ? `Confirm Unlock (${formatINR(price)})` : 'Insufficient Balance',
      disabled: !canAfford,
      onConfirm: () => {
        const wasTier1Done = this.worldState.isTier1Complete();
        const res = this.worldState.unlockShop(shop.spec.id, shop.spec.name);
        if (!res.ok) {
          this.showToast('⚠️ Cannot unlock shop right now.');
          return;
        }
        this.shopSystem.setShopLocked(shop.spec.id, false);
        const ring = this.shopRings.get(shop.spec.id);
        if (ring) ring.material = this.ringMatGold;
        this.manager.triggerAction('collect', shop.serviceSpot.x, shop.serviceSpot.z);
        this.audio.playActionChime('unlock');
        this.juice?.spawnBurst(shop.spec.center.x, 0.8, shop.spec.center.z, 24);
        this.juice?.spawnFloatingText(shop.spec.center.x, 3.2, shop.spec.center.z, `OPENED: ${shop.spec.name}!`, 'milestone');
        this.expansionBounds?.syncZoneStates();
        this.visitorSystem.refreshTargetPopulation();
        this.lastPromptKey = '';
        if (this._ledgerOpen) this.renderLedger();
        if (!wasTier1Done && this.worldState.isTier1Complete()) {
          this.telemetry.trackProgressionCompleted('section_1', 15, 'zoo');
          this.telemetry.trackProgressionStarted('south_zoo', 16, 'zoo');
          this.showToast(`🎉 Section 1 Complete (15/15)! The red-line fence is OPEN — South Zoo unlocked!`);
        } else {
          const nextS = this.expansionBounds?.getNextLockedShop();
          this.showToast(`🏪 Unlocked ${shop.spec.name}!${nextS ? ` Next cordon moved to ${nextS.name}.` : ''} Balance: ${formatINR(this.worldState.cash)}`);
        }
        this.telemetry.trackProgressionCompleted('shop_unlock', this.worldState.getUnlockedShopCount(), 'shop', shop.spec.id);
        platformSDK.requestCommercialBreak('shop_unlocked');
      }
    });
  }

  doHireCounterMan(staffId, label) {
    const res = this.worldState.hireCounterMan(staffId, label, COUNTER_MAN_COST);
    if (!res.ok) {
      if (res.reason === 'insufficient_funds') {
        this.showToast(`⚠️ Need ${formatINR(res.shortfall)} more to hire Counter Man (${formatINR(COUNTER_MAN_COST)}).`);
      }
      return;
    }
    this.audio.playActionChime('unlock');
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`🧑‍💼 Hired Counter Man for ${label}! He serves guests automatically — money stays at the counter until you collect it.`);
  }

  // STRICT RULE: Money ONLY stays stored at each counter!
  // Never auto-transfer money into Available Balance without the Organizer collecting it.
  autoCollectHiredCounters() {
    return 0;
  }

  // ONE-click instant cash collection (NO confirmation modal!) — atomic guard preserved.
  collectTicketCash() {
    const amt = this.worldState.collectTicketCounter();
    if (amt <= 0) return;
    this.manager.triggerAction('collect', 1.5, -77.7);
    this.audio.playCashCollect();
    this.juice?.spawnFloatingText(1.5, 2.3, -77.7, `+${formatINR(amt)}`, 'cash');
    this.telemetry.trackFirstCollection();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`Collected ${formatINR(amt)} in Zoo Entry Fees.`);
  }

  collectEnclosureCash(enclosureId) {
    const cState = this.worldState.enclosureCounters[enclosureId];
    const amt = this.worldState.collectEnclosureCounter(enclosureId);
    if (amt <= 0) return;
    const vis = this.viewingCounters.counters.get(enclosureId);
    const bx = vis?.vc.boothPos.x ?? this.manager.x;
    const bz = vis?.vc.boothPos.z ?? this.manager.z;
    this.manager.triggerAction('collect', bx, bz);
    this.audio.playCashCollect();
    this.juice?.spawnFloatingText(bx, 2.3, bz, `+${formatINR(amt)}`, 'cash');
    this.telemetry.trackFirstCollection();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`💵 Collected ${formatINR(amt)} from ${cState?.counterName || 'Counter'}!`);
  }

  doFeedRabbits() {
    this.worldState.feedRabbits();
    this.manager.triggerAction('feed', 24.6, -59.8);
    this.audio.playActionChime('feed');
    this.showToast('🥕 Fresh carrots & hay served to the rabbits!');
  }

  doRefillWater() {
    this.worldState.refillRabbitWater();
    this.manager.triggerAction('water', 28.2, -60.4);
    this.audio.playActionChime('water');
    this.showToast('💧 Rabbit water bowl refilled to 100%!');
  }

  doCleanEnclosure() {
    this.worldState.cleanRabbitEnclosure();
    this.manager.triggerAction('clean', this.manager.x + Math.sin(this.manager.yaw), this.manager.z + Math.cos(this.manager.yaw));
    this.audio.playActionChime('clean');
    this.showToast('🧹 Fluffy Rabbit Meadow cleaned and tidied!');
  }

  doCareEnclosure(enc, type) {
    if (!enc) return;
    if (type === 'feed') {
      this.worldState.feedEnclosure(enc.id);
      this.worldState.refillEnclosureWater(enc.id);
      this.manager.triggerAction('feed', enc.center.x, enc.center.z);
      this.audio.playActionChime('feed');
      this.showToast(`🥗 Fed & watered ${enc.shortName || enc.name} habitat to 100%!`);
    } else {
      this.worldState.cleanEnclosure(enc.id);
      this.manager.triggerAction('clean', enc.center.x, enc.center.z);
      this.audio.playActionChime('clean');
      this.showToast(`🧹 Cleaned ${enc.name} habitat to 100%!`);
    }
  }

  doGreetVisitor(visitor) {
    this.visitorSystem.greetVisitor(visitor, this.manager.x, this.manager.z);
    this.manager.triggerAction('greet', visitor.x, visitor.z);
    this.audio.playActionChime('feed');
    this.showToast(`😊 ${visitor.name} is delighted to meet the Zoo Manager!`);
  }

  collectShopCash(shop) {
    const sState = this.worldState.shopCounters[shop.spec.id];
    const amt = this.worldState.collectShopCounter(shop.spec.id);
    if (amt <= 0) return;
    this.manager.triggerAction('collect', shop.serviceSpot.x, shop.serviceSpot.z);
    this.audio.playCashCollect();
    this.juice?.spawnFloatingText(shop.serviceSpot.x, 2.3, shop.serviceSpot.z, `+${formatINR(amt)}`, 'cash');
    this.telemetry.trackFirstCollection();
    this.worldState.save();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`Collected ${formatINR(amt)} from ${sState?.name || 'Shop'}.`);
  }

  collectTrainCash(station) {
    const tState = this.worldState.trainCounters[station.id];
    const amt = this.worldState.collectTrainCounter(station.id);
    if (amt <= 0) return;
    this.manager.triggerAction('collect', station.boothPos.x, station.boothPos.z);
    this.audio.playCashCollect();
    this.juice?.spawnFloatingText(station.boothPos.x, 2.3, station.boothPos.z, `+${formatINR(amt)}`, 'cash');
    this.telemetry.trackFirstCollection();
    this.worldState.save();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`Collected ${formatINR(amt)} from ${tState?.name || 'Station'}.`);
  }

  doBuyRabbit(rabbitSpec) {
    if (!rabbitSpec) return;
    const gCounts = this.animalSystem.getGenderCountsBySpecies('rabbit');
    const nextGender = gCounts.M <= gCounts.F ? 'M' : 'F';
    const currentCount = gCounts.M + gCounts.F;
    if (currentCount >= 12) {
      this.showToast(`⚠️ Fluffy Rabbit Meadow is full (${currentCount}/12 Rabbits)!`);
      return;
    }
    const cost = rabbitSpec.cost || 350;
    if (!this.worldState.spendCash(cost)) {
      this.showToast(`⚠️ Need ₹${cost} to add another Rabbit.`);
      return;
    }
    const spawnX = THREE.MathUtils.clamp(this.manager.x + (Math.random() - 0.5) * 2, 16, 35);
    const spawnZ = THREE.MathUtils.clamp(this.manager.z - 2, -70, -56);
    const rabbit = this.animalSystem.spawnSingleAnimal(rabbitSpec, null, spawnX, spawnZ, 'rabbit', nextGender);
    const updated = this.animalSystem.getGenderCountsBySpecies('rabbit');
    rabbitSpec.animalCount = updated.M + updated.F;
    this.worldState.setSpeciesGenderCounts('rabbit', updated.M, updated.F);
    this.manager.triggerAction('feed', spawnX, spawnZ);
    this.audio.playActionChime('feed');
    this.showToast(`🐰 Added ${rabbit?.name || 'Rabbit'} to Fluffy Rabbit Meadow! (${updated.M}M / ${updated.F}F)`);
  }

  updateInteractionPromptUI() {
    const promptEl = document.getElementById('interact-prompt');
    const metaEl = document.getElementById('interact-context-meta');
    const btnsEl = document.getElementById('interact-buttons');

    const zone = this.evaluateProximityInteraction();
    this.activeZone = zone;

    if (!zone) {
      if (this.lastPromptKey !== '') {
        this.lastPromptKey = '';
        promptEl.classList.add('hidden');
      }
      return;
    }

    promptEl.classList.remove('hidden');
    if (this.lastPromptKey === zone.key) return;
    this.lastPromptKey = zone.key;

    metaEl.innerHTML = zone.meta || '';
    metaEl.style.display = zone.meta ? '' : 'none';
    btnsEl.innerHTML = '';
    for (const b of zone.buttons) {
      const btn = document.createElement('button');
      btn.className = `act-btn ${b.cls}`;
      btn.innerHTML = `<span class="key-badge">${b.key}</span> ${b.label}`;
      btn.addEventListener('click', b.fn);
      btnsEl.appendChild(btn);
    }
  }

  showToast(msg) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = stripLeadingEmoji(msg);
    container.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  updateHUD() {
    const c = this._hudCache;
    const cashStr = formatINR(this.worldState.cash);
    if (c.cash !== cashStr) {
      c.cash = cashStr;
      document.getElementById('ui-cash').textContent = cashStr;
    }

    const entryCash = this.worldState.ticketCounterCash;
    const viewCash = this.worldState.getTotalViewingCash();
    const shopCash = this.worldState.getTotalShopCash();
    const trainCash = this.worldState.getTotalTrainCash();
    const counterCash = entryCash + viewCash + shopCash + trainCash;
    const uncollectedHtml = `${formatINR(counterCash)} <small>(E ${formatINR(entryCash)} • V ${formatINR(viewCash)} • S ${formatINR(shopCash)} • T ${formatINR(trainCash)})</small>`;
    if (c.uncollected !== uncollectedHtml) {
      c.uncollected = uncollectedHtml;
      document.getElementById('ui-uncollected').innerHTML = uncollectedHtml;
      document.getElementById('pill-uncollected').classList.toggle('has-cash', counterCash > 0);
    }

    const cs = this.visitorSystem.getCustomerStats();
    const visHtml = `${cs.inside}/${cs.target} <small>(${cs.queuing} q • ${cs.viewing}v ${cs.shopping}s ${cs.ridingTrain}t)</small>`;
    if (c.visitors !== visHtml) {
      c.visitors = visHtml;
      document.getElementById('ui-visitors').innerHTML = visHtml;
    }

    const totalAnimals = this.animalSystem.animals.length + this.aquariumSystem.getTotalCount();
    const carBanner = document.getElementById('car-full-banner');
    const carBannerText = document.getElementById('car-full-text');
    const carBannerSub = document.getElementById('car-full-sub');
    const carBannerBtn = document.getElementById('btn-car-full-collect');
    if (carBanner && carBannerText && carBannerSub && carBannerBtn && this.deliverySystem) {
      const dvState = this.deliverySystem.state;
      const inCar = Math.round(this.worldState.delivery?.inTransitCash || 0);
      const totCol = Math.round(this.worldState.delivery?.totalCollected || inCar);
      const loc = this.deliverySystem.currentLocation || 'Car Shop Bay';
      const bKey = `${dvState}_${inCar}_${loc}`;
      if (c.carBanner !== bKey) {
        c.carBanner = bKey;
        if (dvState === 'car_full_waiting' && inCar > 0) {
          carBanner.classList.remove('hidden');
          carBannerBtn.classList.remove('hidden');
          carBannerText.textContent = `MONEY COLLECTOR FULL! (${formatINR(inCar)} / ₹2,00,000)`;
          carBannerSub.textContent = `Collected ${formatINR(totCol)} • Location: ${loc}`;
        } else if (dvState === 'driving_to_organizer' && inCar > 0) {
          carBanner.classList.remove('hidden');
          carBannerBtn.classList.add('hidden');
          carBannerText.textContent = `Returning to Organizer (${formatINR(inCar)} / ₹2,00,000)`;
          carBannerSub.textContent = `Location: ${loc}`;
        } else if (dvState === 'waiting_at_organizer' && inCar > 0) {
          carBanner.classList.remove('hidden');
          carBannerBtn.classList.add('hidden');
          carBannerText.textContent = `COLLECT MONEY FROM VEHICLE (${formatINR(inCar)})`;
          carBannerSub.textContent = `Walk near the vehicle & press E to transfer to Money Storage`;
        } else {
          carBanner.classList.add('hidden');
        }
      }
    }

    const animalsStr = `${totalAnimals}`;
    if (c.animals !== animalsStr) {
      c.animals = animalsStr;
      document.getElementById('ui-animals').textContent = animalsStr;
    }
  }

  _syncRewardedAdButton() {
    const btn = document.getElementById('btn-rewarded-ad');
    if (!btn) return;
    btn.classList.toggle('hidden', !platformSDK.isRewardedReady());
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    if (this._pageHidden || this._contextLost || this._adPaused) return; // Pause simulation & rendering while backgrounded, ad-paused, or WebGL context paused

    const unclampedDt = this.clock.getDelta();
    if (!this._inTitleScreen) {
      this.telemetry.recordFrame(unclampedDt);
    }
    const rawDt = Math.min(0.05, unclampedDt);
    this._rewardCheckTimer += rawDt;
    if (this._rewardCheckTimer >= 2.5) {
      this._rewardCheckTimer = 0;
      this._syncRewardedAdButton();
    }
    this._objRefreshTimer += rawDt;
    if (this._objRefreshTimer >= 0.45) {
      this._objRefreshTimer = 0;
      this._updateObjectiveGuide();
    }
    const simDt = rawDt * this.worldState.simSpeed;
    const rabbitCount = this.animalSystem.getRabbits().length;

    this.worldState.advanceTime(rawDt, rabbitCount);
    this.envSystem.update(rawDt, this.worldState.timeOfDay);
    this.atmosphere?.update(rawDt, this.deliverySystem);
    this.vegSystem.update(rawDt);
    this.wildBirdSystem?.update(rawDt, this.manager, this.audio);
    updateZoneColorTransitions(rawDt, this.worldState, false);
    this.expansionBounds?.update(rawDt);

    // Spatial audio context (nearby crowd, excited kids, rabbit meadow, aquarium, tiger, lion, elephant & giraffe cage proximity)
    let nearbyVisitors = 0;
    let happyChildNear = false;
    let tigerVisitorNear = false;
    let lionVisitorNear = false;
    let elephantVisitorNear = false;
    let giraffeVisitorNear = false;
    const tigerUnlocked = this.worldState.isEnclosureUnlocked('tiger');
    const lionUnlocked = this.worldState.isEnclosureUnlocked('lion');
    const elephantUnlocked = this.worldState.isEnclosureUnlocked('elephant');
    const giraffeUnlocked = this.worldState.isEnclosureUnlocked('giraffe');
    for (let i = 0; i < this.visitorSystem.visitors.length; i++) {
      const v = this.visitorSystem.visitors[i];
      const d = Math.hypot(v.x - this.manager.x, v.z - this.manager.z);
      if (d < 16) {
        nearbyVisitors++;
        if (v.isChild && (v.mode === 'happy_child' || v.mode === 'viewing')) {
          happyChildNear = true;
        }
      }
      if (tigerUnlocked && !tigerVisitorNear && v.mode !== 'train_riding') {
        if (Math.hypot(v.x - 64, v.z - (-42)) < 28) {
          tigerVisitorNear = true;
        }
      }
      if (lionUnlocked && !lionVisitorNear && v.mode !== 'train_riding') {
        if (Math.hypot(v.x - 9.5, v.z - (-28)) < 27) {
          lionVisitorNear = true;
        }
      }
      if (elephantUnlocked && !elephantVisitorNear && v.mode !== 'train_riding') {
        if (Math.hypot(v.x - 0, v.z - 58) < 34) {
          elephantVisitorNear = true;
        }
      }
      if (giraffeUnlocked && !giraffeVisitorNear && v.mode !== 'train_riding') {
        if (Math.hypot(v.x - 57, v.z - 16) < 26) {
          giraffeVisitorNear = true;
        }
      }
    }
    const rabbitDist = Math.hypot(this.manager.x - 26, this.manager.z - (-63));
    const aquariumDist = Math.hypot(this.manager.x - 97, this.manager.z - 48);
    const tigerDist = Math.hypot(this.manager.x - 64, this.manager.z - (-42));
    const lionDist = Math.hypot(this.manager.x - 9.5, this.manager.z - (-28));
    const elephantDist = Math.hypot(this.manager.x - 0, this.manager.z - 58);
    const giraffeDist = Math.hypot(this.manager.x - 57, this.manager.z - 16);
    this.audio.update(rawDt, {
      nearbyVisitors,
      happyChildNear,
      rabbitDist,
      aquariumDist,
      tigerUnlocked,
      tigerDist,
      tigerVisitorNear,
      lionUnlocked,
      lionDist,
      lionVisitorNear,
      elephantUnlocked,
      elephantDist,
      elephantVisitorNear,
      giraffeUnlocked,
      giraffeDist,
      giraffeVisitorNear
    });

    if (simDt > 0) {
      this.animalSystem.update(simDt, this.worldState.timeOfDay, this.manager);
      this.aquariumSystem.update(simDt);
      this.trainSystem.update(simDt, this.manager, this.audio);
      this.visitorSystem.update(simDt, this.manager);
      this.deliverySystem?.update(simDt, this.manager, this.visitorSystem, this.trainSystem, this.audio);
    }

    // Refresh Delivery Dashboard live while drawer tab is open
    if (this._ledgerOpen && this._ledgerTab === 'delivery') {
      this._deliveryRefreshTimer += rawDt;
      if (this._deliveryRefreshTimer >= 1.2) {
        this._deliveryRefreshTimer = 0;
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'SELECT' && activeTag !== 'INPUT') {
          this.renderLedger();
        }
      }
    }

    // Update playable Manager character & third-person camera (freeze movement while on Title Screen)
    if (!this._inTitleScreen) {
      this.manager.update(rawDt, this.camCtrl.yaw);
    }
    this.camCtrl.update(rawDt);
    this.juice?.update(rawDt, this._inTitleScreen);

    // Counter Men (₹40k each) serve guests automatically, while money ALWAYS stays at counters until collected!

    // Sync world-space visuals (throttle expensive cash/HUD text sync cleanly to every 2nd frame)
    this._frameCount = (this._frameCount + 1) | 0;
    if ((this._frameCount & 1) === 0) {
      this.archSystem.updateCashVisuals();
      this.viewingCounters.updateVisuals();
      this.enclosureSystem.updateRabbitCareVisuals(this.worldState.rabbitCare);
      this.updateInteractionPromptUI();
      this.updateHUD();
    }
    this.shopSystem.updateVisuals(rawDt);

    const pulse = 0.4 + 0.25 * Math.sin(performance.now() * 0.004);
    this.ringMatGold.opacity = pulse;
    this.ringMatGreen.opacity = pulse;
    this.ringMatGray.opacity = 0.35 + 0.15 * Math.sin(performance.now() * 0.003);

    // Periodic silent autosave every 4 seconds (unlocks & collections also save immediately!)
    this._autoSaveTimer += rawDt;
    if (this._autoSaveTimer >= 4.0) {
      this._autoSaveTimer = 0;
    this._staffCollectTimer = 0;
      this.worldState.save();
    }

    // Smooth shadow-map refresh every Nth frame + adaptive DPR via GraphicsQualityManager
    if (this._frameCount % this._shadowInterval === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.qualityMgr.tick(rawDt, this.renderer)) {
      this._dpr = this.qualityMgr.dpr;
      const w = Math.max(1, window.visualViewport?.width || window.innerWidth);
      const h = Math.max(1, window.visualViewport?.height || window.innerHeight);
      this.postFX?.setSize(w, h, this._dpr);
    }

    if (this.postFX) {
      this.postFX.render(rawDt, this._inTitleScreen);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}

// Mandatory Playgama Plain JS startup order: initialize Bridge & preload Bridge Storage FIRST
// before creating ZooTycoonApp (WorldState, renderer, assets, or loading screen).
(async () => {
  await platformSDK.init();
  new ZooTycoonApp();
})();
