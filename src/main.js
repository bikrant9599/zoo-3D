import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { WorldState } from './core/WorldState.js';
import { AudioSystem } from './core/AudioSystem.js';
import { createTextureLibrary } from './core/Textures.js';
import { EnvironmentSystem } from './environment/TerrainAndSky.js';
import { VegetationSystem } from './environment/Vegetation.js';
import { ZooArchitecture } from './zoo/ZooArchitecture.js';
import { EnclosureSystem } from './zoo/Enclosures.js';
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

    this.setLoadingProgress(88, 'Creating Rabbit Meadow & animated rabbits...');
    this.enclosureSystem = new EnclosureSystem(this.scene, this.textures);
    this.animalSystem = new AnimalSystem(this.scene, this.textures, this.enclosureSystem);

    this.setLoadingProgress(94, 'Spawning visitors & your Zoo Manager character...');
    this.visitorSystem = new VisitorSystem(this.scene, this.worldState);
    this.manager = new ManagerCharacter(this.scene, this.visitorSystem.factory, this.audio);
    this.camCtrl = new ManagementCamera(this.camera, this.canvas, this.manager);

    this.buildWorldInteractionRings();
  }

  buildWorldInteractionRings() {
    const spots = [
      { x: 1.8, z: -76.4, color: '#f5b942' },  // Ticket Counter collection spot
      { x: 42, z: 56.8, color: '#f5b942' },    // Food Court collection spot
      { x: 26.5, z: -53.0, color: '#34d399' }, // Rabbit Enclosure keeper gate
      { x: 68, z: 62.2, color: '#38bdf8' }     // Washrooms inspection spot
    ];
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

    // Speed buttons
    document.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.worldState.setSimSpeed(Number(btn.dataset.speed));
      });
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

    // 1. Ticket Counter (accessible from zoo side or front)
    if (Math.hypot(mx - 1.8, mz - (-76.8)) < 4.5 || Math.hypot(mx - 1.8, mz - (-79.2)) < 4.2) {
      const waiting = this.worldState.ticketCounterCash;
      return {
        key: `ticket_${waiting}`,
        meta: waiting > 0
          ? `Ticket Counter: <b>₹${waiting.toLocaleString()}</b> waiting`
          : `Ticket Counter: <b>₹0</b> waiting (guests pay as they enter)`,
        buttons: waiting > 0
          ? [{ label: `Collect Money (₹${waiting.toLocaleString()})`, key: 'E', cls: '', fn: () => this.collectTicketCash() }]
          : [],
        primaryAction: waiting > 0 ? () => this.collectTicketCash() : null
      };
    }

    // 2. Food Court & Drink Kiosk
    if (Math.hypot(mx - 42, mz - 56.5) < 5.0 || Math.hypot(mx - 53, mz - 55) < 4.5) {
      const waiting = this.worldState.foodCourtCash;
      return {
        key: `food_${waiting}`,
        meta: waiting > 0
          ? `Food & Drink Shops: <b>₹${waiting.toLocaleString()}</b> waiting`
          : `Food & Drink Shops: <b>₹0</b> waiting`,
        buttons: waiting > 0
          ? [{ label: `Collect Shop Cash (₹${waiting.toLocaleString()})`, key: 'E', cls: '', fn: () => this.collectFoodCash() }]
          : [],
        primaryAction: waiting > 0 ? () => this.collectFoodCash() : null
      };
    }

    // 3. Rabbit Water Bowl (inside Fluffy Rabbit Meadow)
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

    // 4. Rabbit Feeding Tray (inside Fluffy Rabbit Meadow)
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

    // 5. Inside Rabbit Enclosure -> Clean Enclosure + Add Rabbit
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

    // 6. Outside Rabbit Meadow Gate / Fence -> Check Rabbits / Add Rabbit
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

    // 7. Washrooms Facility Inspection
    if (Math.hypot(mx - 68, mz - 62) < 4.5) {
      return {
        key: `wc_${Math.round(this.worldState.washroomClean)}`,
        meta: `Zoo Washrooms • Hygiene: <b>${Math.round(this.worldState.washroomClean)}%</b>`,
        buttons: [
          { label: 'Inspect Facility', key: 'E', cls: 'teal', fn: () => this.doInspectWashrooms() }
        ],
        primaryAction: () => this.doInspectWashrooms()
      };
    }

    // 8. Greet Nearby Visitor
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
    this.manager.triggerAction('collect', 1.8, -77.7);
    this.audio.playCashCollect();
    this.showToast(`💵 Collected ₹${amt.toLocaleString()} from Ticket Counter!`);
  }

  collectFoodCash() {
    const amt = this.worldState.collectFoodCourt();
    if (amt <= 0) return;
    this.manager.triggerAction('collect', 42, 55.6);
    this.audio.playCashCollect();
    this.showToast(`🍔 Collected ₹${amt.toLocaleString()} from Food & Drink Shops!`);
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

  doInspectWashrooms() {
    this.worldState.inspectWashrooms();
    this.manager.triggerAction('collect', 68, 59);
    this.audio.playActionChime('clean');
    this.showToast('✨ Washrooms inspected — guests appreciate spotless facilities!');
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

    const uncollected = this.worldState.getUncollectedCash();
    document.getElementById('ui-uncollected').textContent = `₹${uncollected.toLocaleString()}`;
    document.getElementById('pill-uncollected').classList.toggle('has-cash', uncollected > 0);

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
      this.visitorSystem.update(simDt);
    }

    // Update playable Manager character & third-person camera
    this.manager.update(rawDt, this.camCtrl.yaw);
    this.camCtrl.update(rawDt);

    // Sync world-space visuals (cash stacks, water/food/cleanliness levels, ground rings)
    this.archSystem.updateCashVisuals();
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
