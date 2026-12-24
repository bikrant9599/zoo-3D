import * as THREE from 'three';

import { WorldState } from './core/WorldState.js';
import { AudioSystem } from './core/AudioSystem.js';
import { CollisionWorld } from './core/CollisionWorld.js';
import { createTextureLibrary } from './core/Textures.js';
import { EnvironmentSystem } from './environment/TerrainAndSky.js';
import { VegetationSystem } from './environment/Vegetation.js';
import { ZooArchitecture } from './zoo/ZooArchitecture.js';
import { EnclosureSystem } from './zoo/Enclosures.js';
import { ViewingCounterSystem } from './zoo/ViewingCounters.js';
import { AquariumSystem } from './zoo/AquariumSystem.js';
import { ShopSystem } from './zoo/ShopSystem.js';
import { SafariTrainSystem } from './zoo/SafariTrainSystem.js';
import { MoneyStorageSystem, MONEY_STORAGE_POS } from './zoo/MoneyStorageSystem.js';
import { AnimalSystem } from './entities/AnimalAI.js';
import { VisitorSystem } from './entities/VisitorSystem.js';
import { ManagerCharacter } from './entities/ManagerCharacter.js';
import { ManagementCamera } from './camera/ManagementCamera.js';
import { TouchControls, detectMobileProfile } from './core/TouchControls.js';
import { ANIMAL_SPECS } from './data/AnimalCatalog.js';
import { ENCLOSURE_SPECS } from './zoo/ZooLayout.js';
import { ExpansionBoundarySystem, EXPANSION_GATES } from './zoo/ExpansionBoundarySystem.js';
import { updateZoneColorTransitions } from './core/WorldZoneShader.js';
import {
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
    this.worldState = new WorldState();
    this.audio = new AudioSystem();
    this.collisionWorld = new CollisionWorld();
    this.clock = new THREE.Clock();

    this.activeZone = null;
    this.lastPromptKey = '';
    this.markerRings = [];
    this.encRings = new Map();
    this.shopRings = new Map();
    this._hudCache = {};
    this._frameCount = 0;
    this.deviceProfile = detectMobileProfile();
    this._isMobile = this.deviceProfile.isMobile;
    const nativeDpr = window.devicePixelRatio || 1;
    // Render crisp Retina resolution on phones (iPhone DPR=3 -> 2.0 MSAA instead of blurry 0.75!)
    this._maxDpr = this._isMobile
      ? Math.min(nativeDpr, this.deviceProfile.isLowEnd ? 1.25 : 2.0)
      : Math.min(nativeDpr, 1.75);
    this._minDpr = this._isMobile
      ? Math.min(this._maxDpr, this.deviceProfile.isLowEnd ? 1.0 : 1.35)
      : Math.min(this._maxDpr, 1.0);
    this._dpr = this._maxDpr;
    this._shadowInterval = this._isMobile ? 4 : 3;
    this._pageHidden = false;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._autoSaveTimer = 0;
    this._confirmAction = null;
    this._ledgerTab = 'zones';
    this._ledgerOpen = false;

    this.initRendererAndScene();
    this.buildWorld();
    this.bindUI();
    window.addEventListener('beforeunload', () => this.worldState.save());
    window.addEventListener('pagehide', () => this.worldState.save());
    document.addEventListener('visibilitychange', () => {
      this._pageHidden = Boolean(document.hidden);
      if (this._pageHidden) {
        this.worldState.save();
      } else {
        this.clock.getDelta(); // Drop background elapsed delta so sim never jumps on mobile resume
      }
    });
    if (this.worldState.hasSavedProgress) {
      this.showToast(`💾 Loaded saved zoo! ${this.worldState.getUnlockedEnclosureCount()}/45 Enclosures • ${this.worldState.getUnlockedShopCount()}/10 Shops unlocked.`);
    } else {
      this.showToast('🐰 Start small: Rabbit Meadow (₹300/guest) & Gift Shop are open! Collect cash to unlock more enclosures & shops.');
    }
    this.animate();
  }

  initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true, // Always enable MSAA so thin rails, limbs & signs stay razor-sharp on iPhone/Android/PC!
      powerPreference: 'high-performance'
    });
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    this.renderer.setSize(vw, vh);
    this.renderer.setPixelRatio(this._dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // Update smoothly every 3-4 frames for huge GPU win!
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, vw / vh, 0.65, 900);
  }

  buildWorld() {
    this.textures = createTextureLibrary();
    this.envSystem = new EnvironmentSystem(this.scene, this.textures, {
      shadowSize: this.deviceProfile.isLowEnd ? 1024 : 1536
    });
    this.archSystem = new ZooArchitecture(this.scene, this.textures, this.envSystem, this.worldState);
    this.enclosureSystem = new EnclosureSystem(this.scene, this.textures);
    this.viewingCounters = new ViewingCounterSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.aquariumSystem = new AquariumSystem(this.scene, this.textures, this.collisionWorld);
    this.shopSystem = new ShopSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.trainSystem = new SafariTrainSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.archSystem.attachEntryDoor(this.collisionWorld);
    this.moneyStorage = new MoneyStorageSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.vegSystem = new VegetationSystem(this.scene, this.textures);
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
    this.camCtrl = new ManagementCamera(this.camera, this.canvas, this.manager);
    this.touchControls = new TouchControls(this.manager, this.camCtrl, this.audio);
    this.applySharpAnisotropy();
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
    addRing(MONEY_STORAGE_POS.x, MONEY_STORAGE_POS.z + 2.4, this.ringMatGreen); // Dedicated MONEY STORAGE vault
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
      addRing(st.managerCollectPos.x, st.managerCollectPos.z, this.ringMatGold);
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
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 160));
    window.visualViewport?.addEventListener('resize', handleResize);

    // Camera view toggle (Third-Person <-> Aerial)
    document.getElementById('btn-view-toggle').addEventListener('click', () => {
      const mode = this.camCtrl.toggleAerialView();
      this.showToast(mode === 'aerial' ? '🎥 Aerial Zoo Overview (Walk or press V to return)' : '🚶 Third-Person Manager View');
    });

    // Audio mute toggle
    const audioBtn = document.getElementById('btn-audio-toggle');
    audioBtn.addEventListener('click', () => {
      this.audio.resume();
      const muted = this.audio.toggleMute();
      audioBtn.textContent = muted ? '🔇' : '🔊';
    });

    // Business Ledger Drawer toggle (L)
    document.getElementById('btn-ledger-toggle').addEventListener('click', () => this.toggleLedger());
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

    // Keyboard interaction shortcuts: E = primary, B = secondary, L = ledger, Enter = confirm, Escape = close
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (this._confirmAction !== null || !backdrop.classList.contains('hidden')) {
        if (k === 'escape') this.closeConfirmModal();
        else if (k === 'enter' && !document.getElementById('confirm-ok').disabled) {
          const fn = this._confirmAction;
          this.closeConfirmModal();
          if (fn) fn();
        }
        return;
      }
      if (k === 'l') {
        this.toggleLedger();
      } else if (k === 'escape') {
        this.toggleLedger();
      } else if (k === 'e' && this.activeZone?.primaryAction) {
        this.activeZone.primaryAction();
      } else if (k === 'b' && this.activeZone?.secondaryAction) {
        this.activeZone.secondaryAction();
      } else if (k === 'c' && this.activeZone?.closeAction) {
        this.activeZone.closeAction();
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
    const ms = this.worldState.getMoneyStorageSummary();
    const cs = this.visitorSystem.getCustomerStats();
    sumEl.innerHTML = `
      <div class="ledger-stat">Money Storage (Vault)<b class="gold">${formatINR(ms.totalStored)}</b></div>
      <div class="ledger-stat">Available / Uncollected<b class="green">${formatINR(ms.availableBalance)} <small style="color:#f5b942">(${formatINR(ms.totalUncollected)})</small></b></div>
      <div class="ledger-stat">Collected / Spent<b class="green">${formatINR(ms.totalCollected)} <small style="color:#cbd5e1">/ ${formatINR(ms.totalSpent)}</small></b></div>
      <div class="ledger-stat">Lifetime Earnings<b class="gold">${formatINR(ms.lifetimeEarnings)}</b></div>
      <div class="ledger-stat">Inside / Target<b class="gold">${cs.inside} / ${cs.target}</b></div>
      <div class="ledger-stat">Viewing / Shopping / Trains<b>${cs.viewing} / ${cs.shopping} / ${this.worldState.getUnlockedTrainCount()}/2</b></div>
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
        const hint = this.directionHint(nextShop.collectSpot?.x ?? nextShop.center.x, nextShop.collectSpot?.z ?? nextShop.center.z);
        nextItems.push(`<div class="ledger-item locked">
          <div>
            <div class="ledger-item-title">⭐ Next Shop: ${nextShop.name}</div>
            <div class="ledger-item-meta">${nextShop.type} • Unlock ${formatINR(uPrice)} • ${hint}</div>
          </div>
          <span class="ledger-badge lock">NEXT</span>
        </div>`);
      }
      const trainItems = Object.values(TRAIN_PROGRESSION).map((t) => {
        const unlocked = this.worldState.isTrainUnlocked(t.id);
        const st = this.trainSystem.stations.find((s) => s.id === t.stationId);
        const cash = this.worldState.trainCounters[t.stationId]?.cash || 0;
        const hint = st ? this.directionHint(st.boothPos.x, st.boothPos.z) : '';
        return `<div class="ledger-item ${unlocked ? '' : 'locked'}">
          <div>
            <div class="ledger-item-title">🚂 ${t.name}</div>
            <div class="ledger-item-meta">${unlocked
              ? `Active • Ticket ₹60 • Cash ${formatINR(cash)} • ${hint}`
              : `Unlock ${formatINR(t.unlockPrice)} • Station ${hint}`}</div>
          </div>
          <span class="ledger-badge ${unlocked ? 'open' : 'lock'}">${unlocked ? 'RUNNING' : 'LOCKED'}</span>
        </div>`;
      });
      listEl.innerHTML = [...nextItems, ...trainItems].join('');
    } else if (this._ledgerTab === 'enclosures') {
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
        const hint = enc.viewingCounter ? this.directionHint(enc.viewingCounter.managerCollectPos.x, enc.viewingCounter.managerCollectPos.z) : '';
        return `<div class="ledger-item ${unlocked ? '' : 'locked'}">
          <div>
            <div class="ledger-item-title">${enc.shortName || enc.name}</div>
            <div class="ledger-item-meta">${unlocked
              ? `Ticket ${formatINR(vPrice)} • Cash ${formatINR(waiting)} • ${hint}`
              : `Unlock ${formatINR(uPrice)} • Ticket ${formatINR(vPrice)} • ${hint}`}</div>
          </div>
          <span class="ledger-badge ${unlocked ? 'open' : 'lock'}">${unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
        </div>`;
      }).join('');
    } else if (this._ledgerTab === 'shops') {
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
        const hint = this.directionHint(shop.collectSpot.x, shop.collectSpot.z);
        return `<div class="ledger-item ${unlocked ? '' : 'locked'}">
          <div>
            <div class="ledger-item-title">${shop.spec.name}</div>
            <div class="ledger-item-meta">${unlocked
              ? `${shop.spec.type} • ${formatINR(shop.spec.itemPrice)} • Cash ${formatINR(waiting)} • ${hint}`
              : `Unlock ${formatINR(uPrice)} • ${shop.spec.type} • ${hint}`}</div>
          </div>
          <span class="ledger-badge ${unlocked ? 'open' : 'lock'}">${unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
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
  }

  openResetConfirmation() {
    this.openConfirmModal({
      title: 'Start a New Zoo?',
      rows: [
        { label: 'Reset Enclosures', value: 'Only Rabbit unlocked' },
        { label: 'Reset Shops', value: 'Only Gift Shop unlocked' },
        { label: 'Starting Balance', value: formatINR(5000), cls: 'gold' }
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

    // 0B. Dedicated Physical MONEY STORAGE Vault (synchronized live totals, NO capacity limit!)
    if (this.moneyStorage && this.moneyStorage.isManagerNear(mx, mz)) {
      const ms = this.worldState.getMoneyStorageSummary();
      return {
        key: `vault_${ms.totalStored}_${ms.totalUncollected}_${ms.availableBalance}`,
        meta: `<b>MONEY STORAGE</b> • Stored: <b>${formatINR(ms.totalStored)}</b> (No Limit)`,
        buttons: [
          { label: 'Inspect Money Storage', key: 'E', cls: '', fn: () => this.openMoneyStorageModal() }
        ],
        primaryAction: () => this.openMoneyStorageModal()
      };
    }

    // 1. Main Entrance Entry Counter (RIGHT-side door open/close + single "Collect Money" inside!)
    const entryDoor = this.archSystem.entryDoor;
    if (entryDoor) {
      const insideEntry = entryDoor.isManagerInside(mx, mz);
      const atEntryRight = entryDoor.isManagerAtRightDoor(mx, mz);
      if (insideEntry || atEntryRight) {
        const waiting = this.worldState.ticketCounterCash;
        if (!entryDoor.isOpen() && !entryDoor.isBusy()) {
          return {
            key: `entry_closed_${atEntryRight ? 1 : 0}`,
            meta: '',
            buttons: [{ label: 'Open Counter', key: 'E', cls: 'teal', fn: () => this.toggleCounterDoor(entryDoor, true, 'Main Entry Counter') }],
            primaryAction: () => this.toggleCounterDoor(entryDoor, true, 'Main Entry Counter')
          };
        }
        if (entryDoor.isOpen() && waiting > 0) {
          return {
            key: `ticket_${waiting}`,
            meta: '',
            buttons: [
              { label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectTicketCash() },
              { label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(entryDoor, false, 'Main Entry Counter') }
            ],
            primaryAction: () => this.collectTicketCash(),
            closeAction: () => this.toggleCounterDoor(entryDoor, false, 'Main Entry Counter')
          };
        }
        if (entryDoor.isOpen() && !entryDoor.isBusy()) {
          return {
            key: 'entry_open_empty',
            meta: '',
            buttons: [{ label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(entryDoor, false, 'Main Entry Counter') }],
            primaryAction: () => this.toggleCounterDoor(entryDoor, false, 'Main Entry Counter'),
            closeAction: () => this.toggleCounterDoor(entryDoor, false, 'Main Entry Counter')
          };
        }
      }
    }

    // 1B. Individual Animal Viewing Counters (LOCKED = Unlock, UNLOCKED = RIGHT-side open/close + Collect Money!)
    for (const enc of ENCLOSURE_SPECS) {
      if (!enc.viewingCounter) continue;
      const vc = enc.viewingCounter;
      const cState = this.worldState.enclosureCounters[enc.id];
      if (!cState) continue;
      const door = vc.door;
      const nearCollect = Math.hypot(mx - vc.managerCollectPos.x, mz - vc.managerCollectPos.z) < 3.6;
      const nearBooth = Math.hypot(mx - vc.boothPos.x, mz - vc.boothPos.z) < 3.8;
      const dk = vc.viewingDeck;
      const nearDeck = dk && Math.abs(mx - dk.x) < dk.w * 0.5 + 1.8 && Math.abs(mz - dk.z) < dk.d * 0.5 + 1.8;
      const insideHere = door ? door.isManagerInside(mx, mz) : this.visitorSystem.isManagerAtCounter(this.manager, vc);
      const atRightDoor = door ? door.isManagerAtRightDoor(mx, mz) : false;
      if (!nearCollect && !nearBooth && !nearDeck && !insideHere && !atRightDoor) continue;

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

      if (door && !door.isOpen() && !door.isBusy() && atRightDoor) {
        return {
          key: `vc_closed_${enc.id}`,
          meta: '',
          buttons: [{ label: 'Open Counter', key: 'E', cls: 'teal', fn: () => this.toggleCounterDoor(door, true, cState.counterName) }],
          primaryAction: () => this.toggleCounterDoor(door, true, cState.counterName)
        };
      }

      const waiting = cState.cash;
      if (insideHere && waiting > 0 && (!door || door.isOpen())) {
        return {
          key: `vc_${enc.id}_${waiting}`,
          meta: '',
          buttons: [
            { label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectEnclosureCash(enc.id) },
            ...(door ? [{ label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(door, false, cState.counterName) }] : [])
          ],
          primaryAction: () => this.collectEnclosureCash(enc.id),
          closeAction: door ? () => this.toggleCounterDoor(door, false, cState.counterName) : null
        };
      }

      if (door && door.isOpen() && !door.isBusy() && (insideHere || atRightDoor)) {
        return {
          key: `vc_open_empty_${enc.id}`,
          meta: '',
          buttons: [{ label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(door, false, cState.counterName) }],
          primaryAction: () => this.toggleCounterDoor(door, false, cState.counterName),
          closeAction: () => this.toggleCounterDoor(door, false, cState.counterName)
        };
      }
    }

    // 1C. Individual Shop Cash Registers (LOCKED = Unlock, UNLOCKED = RIGHT-side sliding door + Collect Money!)
    for (const shop of this.shopSystem.shops) {
      const sState = this.worldState.shopCounters[shop.spec.id];
      if (!sState) continue;
      const door = shop.door;
      const nearCollect = Math.hypot(mx - shop.collectSpot.x, mz - shop.collectSpot.z) < 3.6;
      const nearService = Math.hypot(mx - shop.serviceSpot.x, mz - shop.serviceSpot.z) < 3.8;
      const insideHere = door ? door.isManagerInside(mx, mz) : this.visitorSystem.isManagerAtShop(this.manager, shop);
      const atRightDoor = door ? door.isManagerAtRightDoor(mx, mz) : false;
      if (!nearCollect && !nearService && !insideHere && !atRightDoor) continue;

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

      if (door && !door.isOpen() && !door.isBusy() && atRightDoor) {
        return {
          key: `shop_closed_${shop.spec.id}`,
          meta: '',
          buttons: [{ label: 'Open Counter', key: 'E', cls: 'teal', fn: () => this.toggleCounterDoor(door, true, sState.name) }],
          primaryAction: () => this.toggleCounterDoor(door, true, sState.name)
        };
      }

      const waiting = sState.cash;
      if (insideHere && waiting > 0 && (!door || door.isOpen())) {
        return {
          key: `shop_${shop.spec.id}_${waiting}`,
          meta: '',
          buttons: [
            { label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectShopCash(shop) },
            ...(door ? [{ label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(door, false, sState.name) }] : [])
          ],
          primaryAction: () => this.collectShopCash(shop),
          closeAction: door ? () => this.toggleCounterDoor(door, false, sState.name) : null
        };
      }

      if (door && door.isOpen() && !door.isBusy() && (insideHere || atRightDoor)) {
        return {
          key: `shop_open_empty_${shop.spec.id}`,
          meta: '',
          buttons: [{ label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(door, false, sState.name) }],
          primaryAction: () => this.toggleCounterDoor(door, false, sState.name),
          closeAction: () => this.toggleCounterDoor(door, false, sState.name)
        };
      }
    }

    // 1D. Separate Safari Train Station Ticket Counters (LOCKED = Unlock, UNLOCKED = RIGHT-side door + Collect Money!)
    for (const st of this.trainSystem.stations) {
      const tState = this.worldState.trainCounters[st.id];
      if (!tState) continue;
      const door = st.door;
      const nearCollect = Math.hypot(mx - st.managerCollectPos.x, mz - st.managerCollectPos.z) < 3.8;
      const nearBooth = Math.hypot(mx - st.boothPos.x, mz - st.boothPos.z) < 3.8;
      const insideHere = door ? door.isManagerInside(mx, mz) : false;
      const atRightDoor = door ? door.isManagerAtRightDoor(mx, mz) : false;
      if (!nearCollect && !nearBooth && !insideHere && !atRightDoor) continue;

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

      if (door && !door.isOpen() && !door.isBusy() && atRightDoor) {
        return {
          key: `train_closed_${st.id}`,
          meta: '',
          buttons: [{ label: 'Open Counter', key: 'E', cls: 'teal', fn: () => this.toggleCounterDoor(door, true, st.name) }],
          primaryAction: () => this.toggleCounterDoor(door, true, st.name)
        };
      }

      const waiting = tState.cash;
      if (insideHere && waiting > 0 && (!door || door.isOpen())) {
        return {
          key: `train_${st.id}_${waiting}`,
          meta: '',
          buttons: [
            { label: `Collect Money (${formatINR(waiting)})`, key: 'E', cls: '', fn: () => this.collectTrainCash(st) },
            ...(door ? [{ label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(door, false, st.name) }] : [])
          ],
          primaryAction: () => this.collectTrainCash(st),
          closeAction: door ? () => this.toggleCounterDoor(door, false, st.name) : null
        };
      }

      if (door && door.isOpen() && !door.isBusy() && (insideHere || atRightDoor)) {
        return {
          key: `train_open_empty_${st.id}`,
          meta: '',
          buttons: [{ label: 'Close Counter', key: 'C', cls: 'secondary', fn: () => this.toggleCounterDoor(door, false, st.name) }],
          primaryAction: () => this.toggleCounterDoor(door, false, st.name),
          closeAction: () => this.toggleCounterDoor(door, false, st.name)
        };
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
        this.expansionBounds?.syncZoneStates();
        this.visitorSystem.refreshTargetPopulation();
        this.lastPromptKey = '';
        if (this._ledgerOpen) this.renderLedger();
        if (!wasTier1Done && this.worldState.isTier1Complete()) {
          this.showToast(`🎉 Section 1 Complete (15/15)! The red-line fence is OPEN — South Zoo unlocked!`);
        } else {
          this.showToast(`🎉 Unlocked ${enc.name}! Animals added & Viewing Counter open (${formatINR(vPrice)}/guest). Balance: ${formatINR(this.worldState.cash)}`);
        }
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
        this.visitorSystem.refreshTargetPopulation();
        this.audio.playActionChime('unlock');
        this.lastPromptKey = '';
        if (this._ledgerOpen) this.renderLedger();
        this.showToast(`🚂 ${tInfo.name} is now running & accepting ₹60 tickets!`);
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
      warning: canAfford ? '' : `Need ${formatINR(price - bal)} more! Collect cash from unlocked counters first.`,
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
        this.expansionBounds?.syncZoneStates();
        this.visitorSystem.refreshTargetPopulation();
        this.lastPromptKey = '';
        if (this._ledgerOpen) this.renderLedger();
        if (!wasTier1Done && this.worldState.isTier1Complete()) {
          this.showToast(`🎉 Section 1 Complete (15/15)! The red-line fence is OPEN — South Zoo unlocked!`);
        } else {
          const nextS = this.expansionBounds?.getNextLockedShop();
          this.showToast(`🏪 Unlocked ${shop.spec.name}!${nextS ? ` Next cordon moved to ${nextS.name}.` : ''} Balance: ${formatINR(this.worldState.cash)}`);
        }
      }
    });
  }

  toggleCounterDoor(door, openFlag, label = 'Counter') {
    if (!door || door.isBusy()) return;
    const changed = openFlag ? door.open() : door.close();
    if (!changed) return;
    this.worldState.setCounterDoorState(door.id, openFlag);
    this.worldState.save();
    this.audio.playActionChime('clean');
    this.lastPromptKey = '';
    this.showToast(openFlag ? `🚪 Opened ${label} (right side)` : `🔒 Closed ${label}`);
  }

  openMoneyStorageModal() {
    const ms = this.worldState.getMoneyStorageSummary();
    this.openConfirmModal({
      title: 'MONEY STORAGE — Unlimited Vault',
      rows: [
        { label: 'Total Money Stored', value: formatINR(ms.totalStored), cls: 'gold' },
        { label: 'Total Collected Money', value: formatINR(ms.totalCollected), cls: 'green' },
        { label: 'Uncollected Counter Earnings', value: formatINR(ms.totalUncollected) },
        { label: 'Total Lifetime Earnings', value: formatINR(ms.lifetimeEarnings), cls: 'gold' },
        { label: 'Total Spent on Unlocks', value: formatINR(ms.totalSpent), cls: 'red' },
        { label: 'Available Spending Balance', value: formatINR(ms.availableBalance), cls: 'green' }
      ],
      okLabel: 'Close',
      onConfirm: () => {}
    });
  }

  // ONE-click instant cash collection (NO confirmation modal!) — atomic transfer straight to MONEY STORAGE!
  collectTicketCash() {
    const amt = this.worldState.collectTicketCounter();
    if (amt <= 0) return;
    this.manager.triggerAction('collect', 1.5, -77.7);
    this.audio.playCashCollect();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`💵 Transferred ${formatINR(amt)} to Money Storage!`);
  }

  collectEnclosureCash(enclosureId) {
    const cState = this.worldState.enclosureCounters[enclosureId];
    const amt = this.worldState.collectEnclosureCounter(enclosureId);
    if (amt <= 0) return;
    const vis = this.viewingCounters.counters.get(enclosureId);
    this.manager.triggerAction('collect', vis?.vc.boothPos.x ?? this.manager.x, vis?.vc.boothPos.z ?? this.manager.z);
    this.audio.playCashCollect();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`💵 Transferred ${formatINR(amt)} from ${cState?.counterName || 'Counter'} to Money Storage!`);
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
    this.worldState.save();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`🏪 Transferred ${formatINR(amt)} from ${sState?.name || 'Shop'} to Money Storage!`);
  }

  collectTrainCash(station) {
    const tState = this.worldState.trainCounters[station.id];
    const amt = this.worldState.collectTrainCounter(station.id);
    if (amt <= 0) return;
    this.manager.triggerAction('collect', station.boothPos.x, station.boothPos.z);
    this.audio.playCashCollect();
    this.worldState.save();
    this.lastPromptKey = '';
    if (this._ledgerOpen) this.renderLedger();
    this.showToast(`🚂 Transferred ${formatINR(amt)} from ${tState?.name || 'Station'} to Money Storage!`);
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
    el.textContent = msg;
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

    const statsHtml = `${formatINR(this.worldState.totalEarned)} <small>/ ${formatINR(this.worldState.totalSpent)}</small>`;
    if (c.stats !== statsHtml) {
      c.stats = statsHtml;
      document.getElementById('ui-stats').innerHTML = statsHtml;
    }

    const p1 = this.worldState.getTier1Progress();
    const unlockedHtml = `${p1.complete ? 'Sec2 OPEN' : `N ${p1.unlocked}/${p1.total}`} • E ${this.worldState.getUnlockedEnclosureCount()}/${ANIMAL_SPECS.length} • S ${this.worldState.getUnlockedShopCount()}/${this.shopSystem.shops.length} • T ${this.worldState.getUnlockedTrainCount()}/2`;
    if (c.unlocked !== unlockedHtml) {
      c.unlocked = unlockedHtml;
      document.getElementById('ui-unlocked').innerHTML = unlockedHtml;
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
    const animalsStr = `${totalAnimals}`;
    if (c.animals !== animalsStr) {
      c.animals = animalsStr;
      document.getElementById('ui-animals').textContent = animalsStr;
    }

    const t = this.worldState.timeOfDay;
    const h24 = Math.floor(t) % 24;
    const mins = Math.floor((t - Math.floor(t)) * 60);
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const pad = mins < 10 ? `0${mins}` : mins;
    const timeStr = `${h12}:${pad} ${ampm}`;
    if (c.time !== timeStr) {
      c.time = timeStr;
      document.getElementById('ui-time-label').textContent = timeStr;
    }
    const dayStr = `Day ${this.worldState.day}`;
    if (c.day !== dayStr) {
      c.day = dayStr;
      document.getElementById('ui-day-label').textContent = dayStr;
      document.getElementById('ui-time-icon').textContent = '☀️';
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    if (this._pageHidden) return; // Pause simulation & rendering while backgrounded to save mobile battery & heat

    const rawDt = Math.min(0.05, this.clock.getDelta());
    const simDt = rawDt * this.worldState.simSpeed;
    const rabbitCount = this.animalSystem.getRabbits().length;

    this.worldState.advanceTime(rawDt, rabbitCount);
    this.envSystem.update(rawDt, this.worldState.timeOfDay);
    this.vegSystem.update(rawDt);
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
    }

    // Update playable Manager character & third-person camera
    this.manager.update(rawDt, this.camCtrl.yaw);
    this.camCtrl.update(rawDt);

    // Smooth per-frame right-side door animations + Money Storage stacking animation!
    this.archSystem.updateCashVisuals(rawDt);
    this.viewingCounters.updateVisuals(rawDt);
    this.shopSystem.updateVisuals(rawDt);
    for (let i = 0; i < this.trainSystem.stations.length; i++) {
      this.trainSystem.stations[i].door?.update(rawDt);
    }
    this.moneyStorage?.update(rawDt);

    // Sync world-space visuals (throttle expensive cash/HUD text sync cleanly to every 2nd frame)
    this._frameCount = (this._frameCount + 1) | 0;
    if ((this._frameCount & 1) === 0) {
      this.enclosureSystem.updateRabbitCareVisuals(this.worldState.rabbitCare);
      this.updateInteractionPromptUI();
      this.updateHUD();
    }

    const pulse = 0.4 + 0.25 * Math.sin(performance.now() * 0.004);
    this.ringMatGold.opacity = pulse;
    this.ringMatGreen.opacity = pulse;
    this.ringMatGray.opacity = 0.35 + 0.15 * Math.sin(performance.now() * 0.003);

    // Periodic silent autosave every 4 seconds (unlocks & collections also save immediately!)
    this._autoSaveTimer += rawDt;
    if (this._autoSaveTimer >= 4.0) {
      this._autoSaveTimer = 0;
      this.worldState.save();
    }

    // Smooth shadow-map refresh every 3rd frame (4th on mobile) + adaptive DPR for rock-solid smooth frame pacing
    if (this._frameCount % this._shadowInterval === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this._fpsAccum += rawDt;
    this._fpsFrames++;
    if (this._fpsFrames >= 45) {
      const avgMs = (this._fpsAccum / this._fpsFrames) * 1000;
      this._fpsAccum = 0;
      this._fpsFrames = 0;
      if (avgMs > 34 && this._dpr > this._minDpr) {
        this._dpr = Math.max(this._minDpr, +(this._dpr - 0.15).toFixed(2));
        this.renderer.setPixelRatio(this._dpr);
      } else if (avgMs < 19 && this._dpr < this._maxDpr) {
        this._dpr = Math.min(this._maxDpr, +(this._dpr + 0.1).toFixed(2));
        this.renderer.setPixelRatio(this._dpr);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new ZooTycoonApp();
