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
import { AnimalSystem } from './entities/AnimalAI.js';
import { VisitorSystem } from './entities/VisitorSystem.js';
import { ManagerCharacter } from './entities/ManagerCharacter.js';
import { ManagementCamera } from './camera/ManagementCamera.js';
import { ANIMAL_SPECS } from './data/AnimalCatalog.js';
import { ENCLOSURE_SPECS } from './zoo/ZooLayout.js';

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
    this._hudCache = {};
    this._frameCount = 0;
    this._dpr = Math.min(window.devicePixelRatio, 1.25);
    this._maxDpr = this._dpr;
    this._fpsAccum = 0;
    this._fpsFrames = 0;

    this.initRendererAndScene();
    this.buildWorld();
    this.bindUI();
    this.showToast('🚂 Welcome! All 45 species & 2 Safari Express sightseeing trains are live — walk with WASD (V for Aerial View)!');
    this.animate();
  }

  initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this._dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // Update smoothly every 3rd frame for huge GPU win!
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.65, 900);
  }

  buildWorld() {
    this.textures = createTextureLibrary();
    this.envSystem = new EnvironmentSystem(this.scene, this.textures);
    this.archSystem = new ZooArchitecture(this.scene, this.textures, this.envSystem, this.worldState);
    this.enclosureSystem = new EnclosureSystem(this.scene, this.textures);
    this.viewingCounters = new ViewingCounterSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.aquariumSystem = new AquariumSystem(this.scene, this.textures, this.collisionWorld);
    this.shopSystem = new ShopSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.trainSystem = new SafariTrainSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.vegSystem = new VegetationSystem(this.scene, this.textures);
    this.animalSystem = new AnimalSystem(this.scene, this.textures, this.enclosureSystem, this.collisionWorld);
    this.populateAllZooHabitats();
    this.visitorSystem = new VisitorSystem(this.scene, this.worldState, this.collisionWorld, this.shopSystem, this.trainSystem);
    this.manager = new ManagerCharacter(this.scene, this.visitorSystem.factory, this.audio, this.collisionWorld);
    this.manager.trainSystem = this.trainSystem;
    this.camCtrl = new ManagementCamera(this.camera, this.canvas, this.manager);

    this.buildWorldInteractionRings();
  }

  populateAllZooHabitats() {
    for (const spec of ANIMAL_SPECS) {
      const enc = ENCLOSURE_SPECS.find((e) => e.id === spec.enclosureId);
      if (!enc) continue;
      enc.active = true;
      this.worldState.unlockSpecies(spec.id);

      // Balanced natural population of Males + Females inside each species' dedicated habitat
      const gendersToSpawn = spec.id === 'rabbit'
        ? [] // Rabbit already starts with 2 Males + 2 Females
        : spec.aquatic
          ? (spec.maxCapacity >= 10 ? ['M', 'F', 'M', 'F'] : ['M', 'F', 'F'])
          : spec.category === 'Birds'
            ? ['M', 'F', 'M', 'F']
            : (spec.maxCapacity <= 5 ? ['M', 'F'] : ['M', 'F', 'F']);

      for (const g of gendersToSpawn) {
        if (spec.aquatic) {
          this.aquariumSystem.spawnAquaticAnimal(spec.id, g);
        } else {
          this.animalSystem.spawnSingleAnimal(enc, null, null, null, spec.id, g);
        }
      }

      const gCounts = spec.aquatic
        ? this.aquariumSystem.getGenderCountsBySpecies(spec.id)
        : this.animalSystem.getGenderCountsBySpecies(spec.id);
      enc.animalCount = gCounts.M + gCounts.F;
      this.worldState.setSpeciesGenderCounts(spec.id, gCounts.M, gCounts.F);
      this.viewingCounters.refreshCounterSign(enc.id);
    }
  }

  buildWorldInteractionRings() {
    const spots = [
      { x: 1.5, z: -76.4, color: '#f5b942' }, // Main Entrance Entry Counter
      { x: 26.5, z: -53.0, color: '#34d399' } // Rabbit Enclosure keeper gate
    ];
    for (const enc of ENCLOSURE_SPECS) {
      if (enc.viewingCounter) {
        spots.push({
          x: enc.viewingCounter.managerCollectPos.x,
          z: enc.viewingCounter.managerCollectPos.z,
          color: '#f5b942'
        });
      }
    }
    for (const shop of this.shopSystem.shops) {
      spots.push({
        x: shop.collectSpot.x,
        z: shop.collectSpot.z,
        color: '#f5b942'
      });
    }
    for (const st of this.trainSystem.stations) {
      spots.push({
        x: st.managerCollectPos.x,
        z: st.managerCollectPos.z,
        color: '#f5b942'
      });
    }
    // Share 1 RingGeometry + 2 materials across all 60 interaction rings (cuts 58 draw state objects!)
    const ringGeo = new THREE.RingGeometry(0.85, 1.05, 20);
    this.ringMatGold = new THREE.MeshBasicMaterial({ color: '#f5b942', side: THREE.DoubleSide, transparent: true, opacity: 0.55 });
    this.ringMatGreen = new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide, transparent: true, opacity: 0.55 });
    for (const s of spots) {
      const ring = new THREE.Mesh(ringGeo, s.color === '#34d399' ? this.ringMatGreen : this.ringMatGold);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(s.x, 0.08, s.z);
      this.scene.add(ring);
      this.markerRings.push(ring);
    }
  }

  bindUI() {
    // Unlock environmental Web Audio on first user input
    const unlockAudio = () => {
      this.audio.resume();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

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

    // Keyboard interaction shortcuts: E = primary action, B = secondary action
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'e' && this.activeZone?.primaryAction) {
        this.activeZone.primaryAction();
      } else if (k === 'b' && this.activeZone?.secondaryAction) {
        this.activeZone.secondaryAction();
      }
    });
  }

  evaluateProximityInteraction() {
    const mx = this.manager.x;
    const mz = this.manager.z;
    const rabbitSpec = ENCLOSURE_SPECS.find((e) => e.id === 'rabbit');
    const rabbitCount = this.animalSystem.getRabbits().length;
    const care = this.worldState.rabbitCare;

    // 1. Main Entrance Entry Counter (Entry Fees ONLY)
    if (Math.hypot(mx - 1.5, mz - (-76.8)) < 4.5 || Math.hypot(mx - 1.5, mz - (-79.2)) < 4.2) {
      const waiting = this.worldState.ticketCounterCash;
      return {
        key: `ticket_${waiting}`,
        meta: waiting > 0
          ? `Main Entry Counter (₹100/guest): <b>₹${waiting.toLocaleString()}</b> waiting`
          : `Main Entry Counter (₹100/guest): <b>₹0</b> waiting`,
        buttons: waiting > 0
          ? [{ label: `Collect Entry Fees (₹${waiting.toLocaleString()})`, key: 'E', cls: '', fn: () => this.collectTicketCash() }]
          : [],
        primaryAction: waiting > 0 ? () => this.collectTicketCash() : null
      };
    }

    // 1B. Individual Animal Viewing Counters (all 15 habitats + Aquarium)
    for (const enc of ENCLOSURE_SPECS) {
      if (!enc.viewingCounter) continue;
      const vc = enc.viewingCounter;
      const cState = this.worldState.enclosureCounters[enc.id];
      if (!cState) continue;
      const nearCollect = Math.hypot(mx - vc.managerCollectPos.x, mz - vc.managerCollectPos.z) < 3.4;
      const nearBooth = Math.hypot(mx - vc.boothPos.x, mz - vc.boothPos.z) < 3.6;
      const dk = vc.viewingDeck;
      const nearDeck = dk && Math.abs(mx - dk.x) < dk.w * 0.5 + 1.8 && Math.abs(mz - dk.z) < dk.d * 0.5 + 1.8;
      if (nearCollect || nearBooth || nearDeck) {
        const waiting = cState.cash;
        const eCare = this.worldState.getEnclosureCare(enc.id);
        const gCounts = enc.fenceStyle === 'aquarium'
          ? this.aquariumSystem.getGenderCountsBySpecies(enc.id)
          : this.animalSystem.getGenderCountsBySpecies(enc.id);
        if (nearCollect || nearBooth || waiting > 0) {
          return {
            key: `vc_${enc.id}_${waiting}_${Math.round(eCare.foodLevel)}_${Math.round(eCare.cleanliness)}`,
            meta: `${cState.counterName} (${gCounts.M}♂/${gCounts.F}♀ • Fee ₹${cState.viewingFee}): <b>₹${waiting.toLocaleString()}</b> waiting`,
            buttons: waiting > 0
              ? [{ label: `Collect ${cState.animalName} Cash (₹${waiting.toLocaleString()})`, key: 'E', cls: '', fn: () => this.collectEnclosureCash(enc.id) }]
              : [
                  { label: `Feed ${cState.animalName} (${Math.round(eCare.foodLevel)}%)`, key: 'E', cls: '', fn: () => this.doCareEnclosure(enc, 'feed') },
                  { label: `Clean Habitat (${Math.round(eCare.cleanliness)}%)`, key: 'B', cls: 'teal', fn: () => this.doCareEnclosure(enc, 'clean') }
                ],
            primaryAction: waiting > 0
              ? () => this.collectEnclosureCash(enc.id)
              : () => this.doCareEnclosure(enc, 'feed'),
            secondaryAction: waiting === 0 ? () => this.doCareEnclosure(enc, 'clean') : null
          };
        }
      }
    }

    // 1C. Individual Shop Cash Registers (all 10 Shops!)
    for (const shop of this.shopSystem.shops) {
      const sState = this.worldState.shopCounters[shop.spec.id];
      if (!sState) continue;
      const nearCollect = Math.hypot(mx - shop.collectSpot.x, mz - shop.collectSpot.z) < 3.6;
      const nearService = Math.hypot(mx - shop.serviceSpot.x, mz - shop.serviceSpot.z) < 3.8;
      if (nearCollect || nearService) {
        const waiting = sState.cash;
        return {
          key: `shop_${shop.spec.id}_${waiting}`,
          meta: `${sState.name} (${sState.type} • ${sState.salesCount} sold): <b>₹${waiting.toLocaleString()}</b> waiting`,
          buttons: waiting > 0
            ? [{ label: `Collect Shop Cash (₹${waiting.toLocaleString()})`, key: 'E', cls: '', fn: () => this.collectShopCash(shop) }]
            : [],
          primaryAction: waiting > 0 ? () => this.collectShopCash(shop) : null
        };
      }
    }

    // 1D. Separate Safari Train Station Ticket Counters (both stations!)
    for (const st of this.trainSystem.stations) {
      const tState = this.worldState.trainCounters[st.id];
      if (!tState) continue;
      const nearCollect = Math.hypot(mx - st.managerCollectPos.x, mz - st.managerCollectPos.z) < 3.8;
      const nearBooth = Math.hypot(mx - st.boothPos.x, mz - st.boothPos.z) < 3.8;
      if (nearCollect || nearBooth) {
        const waiting = tState.cash;
        const riders = this.trainSystem.getPassengerCount();
        return {
          key: `train_${st.id}_${waiting}_${riders}`,
          meta: `${st.name} (Ticket ₹${tState.ticketPrice} • ${tState.ticketsSold} sold • ${riders}/36 riding): <b>₹${waiting.toLocaleString()}</b> waiting`,
          buttons: waiting > 0
            ? [{ label: `Collect Train Cash (₹${waiting.toLocaleString()})`, key: 'E', cls: '', fn: () => this.collectTrainCash(st) }]
            : [],
          primaryAction: waiting > 0 ? () => this.collectTrainCash(st) : null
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

    // 6. Greet Nearby Visitor
    const nearGuest = this.visitorSystem.findNearestVisitor(mx, mz, 2.5);
    if (nearGuest) {
      return {
        key: `guest_${nearGuest.id}`,
        meta: `Visitor <b>${nearGuest.name}</b> • Happiness <b>${nearGuest.happiness}%</b>`,
        buttons: [
          { label: `Greet ${nearGuest.name}`, key: 'E', cls: 'teal', fn: () => this.doGreetVisitor(nearGuest) }
        ],
        primaryAction: () => this.doGreetVisitor(nearGuest)
      };
    }

    return null;
  }

  collectTicketCash() {
    const amt = this.worldState.collectTicketCounter();
    if (amt <= 0) return;
    this.manager.triggerAction('collect', 1.5, -77.7);
    this.audio.playCashCollect();
    this.showToast(`💵 Collected ₹${amt.toLocaleString()} in Zoo Entry Fees!`);
  }

  collectEnclosureCash(enclosureId) {
    const cState = this.worldState.enclosureCounters[enclosureId];
    const amt = this.worldState.collectEnclosureCounter(enclosureId);
    if (amt <= 0 || !cState) return;
    const vis = this.viewingCounters.counters.get(enclosureId);
    this.manager.triggerAction('collect', vis?.vc.boothPos.x ?? this.manager.x, vis?.vc.boothPos.z ?? this.manager.z);
    this.audio.playCashCollect();
    this.showToast(`🐰 Collected ₹${amt.toLocaleString()} from ${cState.counterName}!`);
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
    if (amt <= 0 || !sState) return;
    this.manager.triggerAction('collect', shop.serviceSpot.x, shop.serviceSpot.z);
    this.audio.playCashCollect();
    this.showToast(`🏪 Collected ₹${amt.toLocaleString()} from ${sState.name}!`);
  }

  collectTrainCash(station) {
    const tState = this.worldState.trainCounters[station.id];
    const amt = this.worldState.collectTrainCounter(station.id);
    if (amt <= 0 || !tState) return;
    this.manager.triggerAction('collect', station.boothPos.x, station.boothPos.z);
    this.audio.playCashCollect();
    this.showToast(`🚂 Collected ₹${amt.toLocaleString()} in Train Tickets from ${tState.name}!`);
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

    metaEl.innerHTML = zone.meta;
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
    const cashStr = `₹${this.worldState.cash.toLocaleString()}`;
    if (c.cash !== cashStr) {
      c.cash = cashStr;
      document.getElementById('ui-cash').textContent = cashStr;
    }

    const entryCash = this.worldState.ticketCounterCash;
    const viewCash = this.worldState.getTotalViewingCash();
    const shopCash = this.worldState.getTotalShopCash();
    const trainCash = this.worldState.getTotalTrainCash();
    const counterCash = entryCash + viewCash + shopCash + trainCash;
    const uncollectedHtml = `₹${counterCash.toLocaleString()} <small>(Entry ₹${entryCash.toLocaleString()} • View ₹${viewCash.toLocaleString()} • Shop ₹${shopCash.toLocaleString()} • Train ₹${trainCash.toLocaleString()})</small>`;
    if (c.uncollected !== uncollectedHtml) {
      c.uncollected = uncollectedHtml;
      document.getElementById('ui-uncollected').innerHTML = uncollectedHtml;
      document.getElementById('pill-uncollected').classList.toggle('has-cash', counterCash > 0);
    }

    const inside = this.visitorSystem.getInsideCount();
    const q = this.visitorSystem.getQueueCount();
    const visHtml = `${inside} <small>(${q} queue)</small>`;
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

    const rawDt = Math.min(0.05, this.clock.getDelta());
    const simDt = rawDt * this.worldState.simSpeed;
    const rabbitCount = this.animalSystem.getRabbits().length;

    this.worldState.advanceTime(rawDt, rabbitCount);
    this.envSystem.update(rawDt, this.worldState.timeOfDay);
    this.vegSystem.update(rawDt);

    // Spatial audio context (nearby crowd, excited kids, rabbit meadow proximity)
    let nearbyVisitors = 0;
    let happyChildNear = false;
    for (let i = 0; i < this.visitorSystem.visitors.length; i++) {
      const v = this.visitorSystem.visitors[i];
      const d = Math.hypot(v.x - this.manager.x, v.z - this.manager.z);
      if (d < 16) {
        nearbyVisitors++;
        if (v.isChild && (v.mode === 'happy_child' || v.mode === 'viewing')) {
          happyChildNear = true;
        }
      }
    }
    const rabbitDist = Math.hypot(this.manager.x - 26, this.manager.z - (-63));
    const aquariumDist = Math.hypot(this.manager.x - 97, this.manager.z - 48);
    this.audio.update(rawDt, { nearbyVisitors, happyChildNear, rabbitDist, aquariumDist });

    if (simDt > 0) {
      this.animalSystem.update(simDt, this.worldState.timeOfDay, this.manager);
      this.aquariumSystem.update(simDt);
      this.trainSystem.update(simDt, this.manager, this.audio);
      this.visitorSystem.update(simDt, this.manager);
    }

    // Update playable Manager character & third-person camera
    this.manager.update(rawDt, this.camCtrl.yaw);
    this.camCtrl.update(rawDt);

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

    // Smooth shadow-map refresh every 3rd frame + adaptive DPR for rock-solid smooth frame pacing
    if (this._frameCount % 3 === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this._fpsAccum += rawDt;
    this._fpsFrames++;
    if (this._fpsFrames >= 45) {
      const avgMs = (this._fpsAccum / this._fpsFrames) * 1000;
      this._fpsAccum = 0;
      this._fpsFrames = 0;
      if (avgMs > 22 && this._dpr > 0.85) {
        this._dpr = Math.max(0.85, +(this._dpr - 0.15).toFixed(2));
        this.renderer.setPixelRatio(this._dpr);
      } else if (avgMs < 15.5 && this._dpr < this._maxDpr) {
        this._dpr = Math.min(this._maxDpr, +(this._dpr + 0.1).toFixed(2));
        this.renderer.setPixelRatio(this._dpr);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new ZooTycoonApp();
