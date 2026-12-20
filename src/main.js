import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { WorldState } from './core/WorldState.js';
import { AudioSystem } from './core/AudioSystem.js';
import { CollisionWorld } from './core/CollisionWorld.js';
import { createTextureLibrary } from './core/Textures.js';
import { EnvironmentSystem } from './environment/TerrainAndSky.js';
import { VegetationSystem } from './environment/Vegetation.js';
import { ZooArchitecture } from './zoo/ZooArchitecture.js';
import { EnclosureSystem } from './zoo/Enclosures.js';
import { ViewingCounterSystem } from './zoo/ViewingCounters.js';
import { AnimalSystem } from './entities/AnimalAI.js';
import { VisitorSystem } from './entities/VisitorSystem.js';
import { ManagerCharacter } from './entities/ManagerCharacter.js';
import { ManagementCamera } from './camera/ManagementCamera.js';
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

    this.initRendererAndScene();
    this.buildWorld();
    this.initPostProcessing();
    this.bindUI();
    this.finishLoading();
    this.animate();
  }

  setLoadingProgress(pct, text) {
    const fill = document.getElementById('loading-bar-fill');
    const status = document.getElementById('loading-status');
    if (fill) fill.style.width = `${pct}%`;
    if (status) status.textContent = text;
  }

  initRendererAndScene() {
    this.setLoadingProgress(18, 'Initializing 3D PBR renderer...');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.4, 900);
  }

  buildWorld() {
    this.setLoadingProgress(35, 'Generating realistic materials & coats...');
    this.textures = createTextureLibrary();

    this.setLoadingProgress(52, 'Building terrain, lakes, sky & natural lighting...');
    this.envSystem = new EnvironmentSystem(this.scene, this.textures);

    this.setLoadingProgress(66, 'Planting trees, grass & landscape details...');
    this.vegSystem = new VegetationSystem(this.scene, this.textures);

    this.setLoadingProgress(78, 'Constructing zoo entrance, ticket counter & shops...');
    this.archSystem = new ZooArchitecture(this.scene, this.textures, this.envSystem, this.worldState);

    this.setLoadingProgress(88, 'Creating Rabbit Meadow, viewing counter & rabbits...');
    this.enclosureSystem = new EnclosureSystem(this.scene, this.textures);
    this.viewingCounters = new ViewingCounterSystem(this.scene, this.textures, this.worldState, this.collisionWorld);
    this.animalSystem = new AnimalSystem(this.scene, this.textures, this.enclosureSystem, this.collisionWorld);

    this.setLoadingProgress(94, 'Spawning visitors & your Zoo Manager character...');
    this.visitorSystem = new VisitorSystem(this.scene, this.worldState, this.collisionWorld);
    this.manager = new ManagerCharacter(this.scene, this.visitorSystem.factory, this.audio, this.collisionWorld);
    this.camCtrl = new ManagementCamera(this.camera, this.canvas, this.manager);

    this.buildWorldInteractionRings();
  }

  buildWorldInteractionRings() {
    const spots = [
      { x: 1.5, z: -76.4, color: '#f5b942' }, // Main Entrance Entry Counter
      { x: 26.5, z: -53.0, color: '#34d399' } // Rabbit Enclosure keeper gate
    ];
    for (const enc of ENCLOSURE_SPECS) {
      if (enc.active !== false && enc.viewingCounter) {
        spots.push({
          x: enc.viewingCounter.managerCollectPos.x,
          z: enc.viewingCounter.managerCollectPos.z,
          color: '#f5b942'
        });
      }
    }
    for (const s of spots) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.05, 28),
        new THREE.MeshBasicMaterial({
          color: s.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(s.x, 0.08, s.z);
      this.scene.add(ring);
      this.markerRings.push(ring);
    }
  }

  initPostProcessing() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.aoPass = new GTAOPass(this.scene, this.camera, w, h);
    this.aoPass.output = GTAOPass.OUTPUT.Default;
    this.aoPass.blendIntensity = 0.5;
    this.aoPass.updateGtaoMaterial({ radius: 0.45, samples: 12, distanceFallOff: 1.0, scale: 1.0 });
    this.composer.addPass(this.aoPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.55, 0.9);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  finishLoading() {
    this.setLoadingProgress(100, 'Welcome to your zoo!');
    setTimeout(() => {
      const scr = document.getElementById('loading-screen');
      if (scr) scr.classList.add('fade-out');
      this.showToast('👋 Walk with WASD, collect cash at the Ticket Counter & care for your Rabbits!');
    }, 300);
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
      this.composer.setSize(w, h);
      if (this.aoPass) this.aoPass.setSize(w, h);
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

    // Keyboard interaction shortcuts: E = primary action, B = add rabbit at habitat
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

    // 1B. Individual Animal Viewing Counters (generic for Rabbit & any future animals!)
    for (const enc of ENCLOSURE_SPECS) {
      if (enc.active === false || !enc.viewingCounter) continue;
      const vc = enc.viewingCounter;
      const cState = this.worldState.enclosureCounters[enc.id];
      if (!cState) continue;
      const nearCollect = Math.hypot(mx - vc.managerCollectPos.x, mz - vc.managerCollectPos.z) < 3.4;
      const nearBooth = Math.hypot(mx - vc.boothPos.x, mz - vc.boothPos.z) < 3.6;
      if (nearCollect || nearBooth) {
        const waiting = cState.cash;
        return {
          key: `vc_${enc.id}_${waiting}`,
          meta: `${cState.counterName} (Fee: ₹${cState.viewingFee}): <b>₹${waiting.toLocaleString()}</b> waiting`,
          buttons: waiting > 0
            ? [{ label: `Collect ${cState.animalName} Cash (₹${waiting.toLocaleString()})`, key: 'E', cls: '', fn: () => this.collectEnclosureCash(enc.id) }]
            : [],
          primaryAction: waiting > 0 ? () => this.collectEnclosureCash(enc.id) : null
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

  doGreetVisitor(visitor) {
    this.visitorSystem.greetVisitor(visitor, this.manager.x, this.manager.z);
    this.manager.triggerAction('greet', visitor.x, visitor.z);
    this.audio.playActionChime('feed');
    this.showToast(`😊 ${visitor.name} is delighted to meet the Zoo Manager!`);
  }

  doBuyRabbit(rabbitSpec) {
    if (!rabbitSpec) return;
    const cost = rabbitSpec.cost || 350;
    if (!this.worldState.spendCash(cost)) {
      this.showToast(`⚠️ Need ₹${cost} to add another Rabbit.`);
      return;
    }
    const spawnX = THREE.MathUtils.clamp(this.manager.x + (Math.random() - 0.5) * 2, 16, 35);
    const spawnZ = THREE.MathUtils.clamp(this.manager.z - 2, -70, -56);
    const rabbit = this.animalSystem.spawnSingleAnimal(rabbitSpec, null, spawnX, spawnZ);
    rabbitSpec.animalCount = this.animalSystem.getRabbits().length;
    this.manager.triggerAction('feed', spawnX, spawnZ);
    this.audio.playActionChime('feed');
    this.showToast(`🐰 Added ${rabbit.name} to Fluffy Rabbit Meadow! (${rabbitSpec.animalCount} Rabbits)`);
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
    document.getElementById('ui-cash').textContent = `₹${this.worldState.cash.toLocaleString()}`;

    const entryCash = this.worldState.ticketCounterCash;
    const viewCash = this.worldState.getTotalViewingCash();
    const counterCash = entryCash + viewCash;
    document.getElementById('ui-uncollected').innerHTML = `₹${counterCash.toLocaleString()} <small>(Entry ₹${entryCash.toLocaleString()} • View ₹${viewCash.toLocaleString()})</small>`;
    document.getElementById('pill-uncollected').classList.toggle('has-cash', counterCash > 0);

    const inside = this.visitorSystem.getInsideCount();
    const q = this.visitorSystem.getQueueCount();
    document.getElementById('ui-visitors').innerHTML = `${inside} <small>(${q} queue)</small>`;
    document.getElementById('ui-animals').textContent = `${this.animalSystem.animals.length}`;

    const t = this.worldState.timeOfDay;
    const h24 = Math.floor(t) % 24;
    const mins = Math.floor((t - Math.floor(t)) * 60);
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const pad = mins < 10 ? `0${mins}` : mins;
    document.getElementById('ui-time-label').textContent = `${h12}:${pad} ${ampm}`;
    document.getElementById('ui-time-icon').textContent = h24 >= 6 && h24 < 17 ? '☀️' : h24 >= 17 && h24 < 20 ? '🌅' : '🌙';
    document.getElementById('ui-day-label').textContent = `Day ${this.worldState.day}`;
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const rawDt = Math.min(0.05, this.clock.getDelta());
    const simDt = rawDt * this.worldState.simSpeed;
    const rabbitCount = this.animalSystem.getRabbits().length;

    this.worldState.advanceTime(rawDt, rabbitCount);
    this.envSystem.update(rawDt, this.worldState.timeOfDay);
    this.vegSystem.update(rawDt);
    this.audio.update(rawDt, this.worldState.timeOfDay);

    if (simDt > 0) {
      this.animalSystem.update(simDt, this.worldState.timeOfDay);
      this.visitorSystem.update(simDt, this.manager);
    }

    // Update playable Manager character & third-person camera
    this.manager.update(rawDt, this.camCtrl.yaw);
    this.camCtrl.update(rawDt);

    // Sync world-space visuals (cash stacks, viewing counters, water/food/cleanliness levels, ground rings)
    this.archSystem.updateCashVisuals();
    this.viewingCounters.updateVisuals();
    this.enclosureSystem.updateRabbitCareVisuals(this.worldState.rabbitCare);

    const pulse = 0.4 + 0.25 * Math.sin(performance.now() * 0.004);
    for (const ring of this.markerRings) {
      ring.material.opacity = pulse;
    }

    this.updateInteractionPromptUI();
    this.updateHUD();
    this.composer.render();
  }
}

new ZooTycoonApp();
