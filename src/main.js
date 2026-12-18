import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { WorldState } from './core/WorldState.js';
import { createTextureLibrary } from './core/Textures.js';
import { EnvironmentSystem } from './environment/TerrainAndSky.js';
import { VegetationSystem } from './environment/Vegetation.js';
import { ZooArchitecture } from './zoo/ZooArchitecture.js';
import { EnclosureSystem } from './zoo/Enclosures.js';
import { AnimalSystem } from './entities/AnimalAI.js';
import { VisitorSystem } from './entities/VisitorSystem.js';
import { ManagementCamera } from './camera/ManagementCamera.js';
import { CAMERA_PRESETS, ENCLOSURE_SPECS } from './zoo/ZooLayout.js';

class ZooTycoonApp {
  constructor() {
    this.canvas = document.getElementById('zoo-canvas');
    this.worldState = new WorldState();
    this.clock = new THREE.Clock();
    this.selected = null;
    this.placingRabbit = false;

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
    this.setLoadingProgress(18, 'Initializing WebGL2 PBR renderer...');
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

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.8, 900);
    this.camCtrl = new ManagementCamera(this.camera, this.canvas);

    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = { x: 0, y: 0 };
  }

  buildWorld() {
    this.setLoadingProgress(35, 'Generating high-res PBR textures & animal coats...');
    this.textures = createTextureLibrary();

    this.setLoadingProgress(52, 'Sculpting terrain, lakes, sky dome & sunlight...');
    this.envSystem = new EnvironmentSystem(this.scene, this.textures);

    this.setLoadingProgress(66, 'Planting forest, acacia trees & wind-swept grass...');
    this.vegSystem = new VegetationSystem(this.scene, this.textures);

    this.setLoadingProgress(78, 'Constructing zoo lodge, queue, shops & parking...');
    this.archSystem = new ZooArchitecture(this.scene, this.textures, this.envSystem, this.worldState);

    this.setLoadingProgress(88, 'Building habitats & spawning animated wildlife...');
    this.enclosureSystem = new EnclosureSystem(this.scene, this.textures);
    this.animalSystem = new AnimalSystem(this.scene, this.textures, this.enclosureSystem);

    this.setLoadingProgress(95, 'Opening zoo gates for visitors...');
    this.visitorSystem = new VisitorSystem(this.scene, this.worldState);
  }

  initPostProcessing() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.composer = new EffectComposer(this.renderer);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // Ground-Truth Ambient Occlusion (denoised) for realistic contact shadows & depth
    this.aoPass = new GTAOPass(this.scene, this.camera, w, h);
    this.aoPass.output = GTAOPass.OUTPUT.Default;
    this.aoPass.blendIntensity = 0.52;
    this.aoPass.updateGtaoMaterial({ radius: 0.45, samples: 12, distanceFallOff: 1.0, scale: 1.0 });
    this.composer.addPass(this.aoPass);

    // Subtle cinematic bloom for sunlit highlights, water sparkle, and night lamps
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.18, 0.55, 0.9);
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  finishLoading() {
    this.setLoadingProgress(100, 'Welcome to WildHorizon Sanctuary!');
    setTimeout(() => {
      const scr = document.getElementById('loading-screen');
      if (scr) scr.classList.add('fade-out');
      this.showToast('🦁 Welcome! Drag to pan, Right-drag to rotate, Scroll to zoom.');
    }, 320);
  }

  bindUI() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      if (this.aoPass) this.aoPass.setSize(w, h);
    });

    // Click to inspect animals, visitors, or expansion zones
    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('pointerup', (e) => {
      const move = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (move > 6 || e.button !== 0) return;

      const ndc = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);

      const candidates = [
        ...this.enclosureSystem.pickables,
        ...this.archSystem.interactables,
        ...this.animalSystem.pickables,
        ...this.visitorSystem.pickables
      ];
      const hits = this.raycaster.intersectObjects(candidates, false);
      if (hits.length > 0) {
        this.handleSelection(hits[0].object.userData, hits[0].point);
      }
    });

    // Top HUD controls
    document.getElementById('btn-ticket-minus').addEventListener('click', () => {
      this.worldState.setTicketPrice(-5);
    });
    document.getElementById('btn-ticket-plus').addEventListener('click', () => {
      this.worldState.setTicketPrice(5);
    });

    const timeSlider = document.getElementById('time-slider');
    timeSlider.addEventListener('input', (e) => {
      this.worldState.timeOfDay = parseFloat(e.target.value);
      this.updateTimeHUD();
    });

    document.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.worldState.setSimSpeed(Number(btn.dataset.speed));
      });
    });

    // Bottom dock camera buttons
    document.getElementById('btn-reset-cam').addEventListener('click', () => {
      document.querySelectorAll('.focus-btn').forEach((b) => b.classList.remove('active'));
      document.getElementById('btn-cinematic-orbit').classList.remove('active');
      this.camCtrl.resetOverview();
    });

    const tourBtn = document.getElementById('btn-cinematic-orbit');
    tourBtn.addEventListener('click', () => {
      this.camCtrl.tourActive = !this.camCtrl.tourActive;
      this.camCtrl.followEntity = null;
      tourBtn.classList.toggle('active', this.camCtrl.tourActive);
    });

    document.querySelectorAll('.focus-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.target;
        const preset = CAMERA_PRESETS[key];
        if (!preset) return;
        document.querySelectorAll('.focus-btn').forEach((b) => b.classList.remove('active'));
        tourBtn.classList.remove('active');
        btn.classList.add('active');
        this.camCtrl.flyToPreset(preset);
      });
    });

    document.getElementById('insp-close').addEventListener('click', () => {
      this.closeInspector();
    });

    // Animal Management Panel Controls
    const mgrPanel = document.getElementById('animal-manager-panel');
    document.getElementById('btn-animal-mgr').addEventListener('click', () => {
      mgrPanel.classList.toggle('hidden');
      this.updateAnimalManagerUI();
    });
    document.getElementById('mgr-close').addEventListener('click', () => {
      mgrPanel.classList.add('hidden');
      this.setPlaceMode(false);
    });
    document.getElementById('btn-buy-rabbit').addEventListener('click', () => {
      this.buyAndPlaceRabbit();
    });
    document.getElementById('btn-place-rabbit').addEventListener('click', () => {
      this.setPlaceMode(!this.placingRabbit);
      if (this.placingRabbit) {
        this.camCtrl.flyToPreset(CAMERA_PRESETS.rabbit);
      }
    });
    document.getElementById('btn-cancel-place').addEventListener('click', () => {
      this.setPlaceMode(false);
    });
  }

  setPlaceMode(active) {
    this.placingRabbit = active;
    const banner = document.getElementById('place-mode-banner');
    if (banner) banner.classList.toggle('hidden', !active);
    this.canvas.style.cursor = active ? 'crosshair' : 'grab';
  }

  buyAndPlaceRabbit(x = null, z = null) {
    const rabbitSpec = ENCLOSURE_SPECS.find((e) => e.id === 'rabbit');
    if (!rabbitSpec) return;
    const cost = rabbitSpec.cost || 350;
    if (!this.worldState.spendCash(cost)) {
      this.showToast(`⚠️ Need $${cost} to purchase a European Rabbit.`);
      this.setPlaceMode(false);
      return;
    }
    const rabbit = this.animalSystem.spawnSingleAnimal(rabbitSpec, null, x, z);
    rabbitSpec.animalCount = this.animalSystem.getRabbits().length;
    this.showToast(`🐰 Welcome ${rabbit.name}! (${rabbitSpec.animalCount} Rabbits in Fluffy Rabbit Meadow)`);
    this.updateAnimalManagerUI();
  }

  handleSelection(data, point = null) {
    if (!data) return;
    if (data.clickType === 'rabbit_ground') {
      if (this.placingRabbit && point) {
        this.buyAndPlaceRabbit(point.x, point.z);
        this.setPlaceMode(false);
      } else {
        document.getElementById('animal-manager-panel').classList.remove('hidden');
        this.updateAnimalManagerUI();
      }
      return;
    }
    if (data.clickType === 'animal') {
      this.openAnimalInspector(data.animalRef);
    } else if (data.clickType === 'visitor') {
      this.openVisitorInspector(data.visitorRef);
    } else if (data.clickType === 'expansion') {
      this.openExpansionInspector(data.expansionId);
    }
  }

  openAnimalInspector(animal) {
    this.selected = { type: 'animal', ref: animal };
    const panel = document.getElementById('inspector-panel');
    panel.classList.remove('hidden');
    document.getElementById('insp-badge').textContent = animal.enclosure.badge;
    document.getElementById('insp-title').textContent = `${animal.name} — ${animal.species}`;

    const stateLabel = {
      walking: 'Walking Meadow',
      hopping: 'Hopping & Bounding 🐇',
      sitting: 'Sitting & Looking Around',
      moving_to_eat: 'Heading to Carrots & Hay',
      eating: 'Nibbling Food & Grass',
      moving_to_drink: 'Heading to Water Bowl',
      drinking: 'Drinking Water',
      sleeping: 'Curled Up Sleeping 💤',
      idle_look: 'Observing Guests'
    }[animal.state] || animal.state;

    document.getElementById('insp-body').innerHTML = `
      <div class="insp-row"><span>Habitat</span><span>${animal.enclosure.name}</span></div>
      <div class="insp-row"><span>Activity</span><span>${stateLabel}</span></div>
      <div class="insp-row"><span>Energy</span><span>${Math.round(animal.energy)}%</span></div>
      <div class="insp-row"><span>Nutrition</span><span>${Math.round(animal.hunger)}%</span></div>
    `;

    document.getElementById('insp-actions').innerHTML = `
      <button class="insp-btn" id="btn-follow-sel">🎥 Follow Close-Up</button>
      <button class="insp-btn secondary" id="btn-reset-sel">Overview</button>
    `;
    document.getElementById('btn-follow-sel').onclick = () => this.camCtrl.follow(animal);
    document.getElementById('btn-reset-sel').onclick = () => this.camCtrl.resetOverview();
  }

  openVisitorInspector(visitor) {
    this.selected = { type: 'visitor', ref: visitor };
    const panel = document.getElementById('inspector-panel');
    panel.classList.remove('hidden');
    const badgeText = visitor.isChild
      ? 'CHILD VISITOR'
      : visitor.gender === 'female'
        ? 'FEMALE VISITOR'
        : 'MALE VISITOR';
    document.getElementById('insp-badge').textContent = badgeText;
    document.getElementById('insp-title').textContent = `Guest: ${visitor.name}`;

    const modeLabel = {
      parking: 'Arriving from Parking',
      queue: 'Waiting in Ticket Queue',
      paying: 'Paying Entry Ticket',
      explore: visitor.isRunning
        ? `Jogging excitedly to ${visitor.targetEnclosure?.name || 'Habitat'}`
        : `Walking to ${visitor.targetEnclosure?.name || 'Zoo'}`,
      explore_food: 'Heading to Food Court',
      explore_poi: 'Strolling Scenic Paths',
      explore_bench: 'Heading to Park Bench',
      viewing: visitor.targetEnclosure ? `Watching ${visitor.targetEnclosure.species}` : 'Looking Around',
      pointing: 'Pointing at Rabbits! 👉',
      happy_child: 'Jumping with Excitement! 🎉',
      photo: 'Taking Wildlife Photos 📸',
      phone: 'Checking Mobile Phone 📱',
      talking: visitor.talkPartner ? `Chatting with ${visitor.talkPartner.name} 💬` : 'Talking with Guests',
      sitting: 'Resting on Park Bench 🪑',
      leaving: 'Heading Back to Exit'
    }[visitor.mode] || visitor.mode;

    document.getElementById('insp-body').innerHTML = `
      <div class="insp-row"><span>Status</span><span>${modeLabel}</span></div>
      <div class="insp-row"><span>Happiness</span><span>${visitor.happiness}% 😊</span></div>
      <div class="insp-row"><span>Photos Taken</span><span>${visitor.photosTaken}</span></div>
    `;

    document.getElementById('insp-actions').innerHTML = `
      <button class="insp-btn" id="btn-follow-sel">🎥 Follow Guest</button>
      <button class="insp-btn secondary" id="btn-reset-sel">Overview</button>
    `;
    document.getElementById('btn-follow-sel').onclick = () => this.camCtrl.follow(visitor);
    document.getElementById('btn-reset-sel').onclick = () => this.camCtrl.resetOverview();
  }

  openExpansionInspector(expId) {
    const exp = this.worldState.expansions[expId];
    if (!exp) return;
    this.selected = { type: 'expansion', ref: exp };
    const panel = document.getElementById('inspector-panel');
    panel.classList.remove('hidden');
    document.getElementById('insp-badge').textContent = 'EXPANSION ZONE';
    document.getElementById('insp-title').textContent = exp.name;

    document.getElementById('insp-body').innerHTML = `
      <div class="insp-row"><span>Planned Species</span><span>${exp.species}</span></div>
      <div class="insp-row"><span>Status</span><span>${exp.unlocked ? 'Unlocked & Active' : 'Locked Construction Zone'}</span></div>
      <div class="insp-row"><span>Expansion Cost</span><span>$${exp.cost.toLocaleString()}</span></div>
    `;

    document.getElementById('insp-actions').innerHTML = exp.unlocked
      ? `<button class="insp-btn secondary" id="btn-reset-sel">Overview</button>`
      : `<button class="insp-btn gold" id="btn-unlock-exp">Unlock Habitat ($${exp.cost.toLocaleString()})</button>`;

    if (!exp.unlocked) {
      document.getElementById('btn-unlock-exp').onclick = () => this.unlockExpansion(expId);
    }
  }

  unlockExpansion(expId) {
    const exp = this.worldState.expansions[expId];
    if (!exp || exp.unlocked) return;
    if (!this.worldState.spendCash(exp.cost)) {
      this.showToast(`⚠️ Need $${exp.cost.toLocaleString()} to unlock ${exp.name}.`);
      return;
    }

    exp.unlocked = true;
    // Remove construction barricade
    const grp = this.archSystem.expansionGroups[expId];
    if (grp) {
      this.scene.remove(grp);
    }

    // Prepare unlocked plot without spawning non-rabbit species yet
    const newSpec = {
      id: expId === 'west' ? 'reserved_west' : 'reserved_east',
      name: exp.name,
      species: exp.species,
      badge: 'RESERVED EXPANSION',
      center: exp.center,
      rx: exp.rx - 1,
      rz: exp.rz - 1,
      animalCount: 0,
      active: false,
      viewPoints: [
        { x: expId === 'west' ? -78 : 82, z: expId === 'west' ? 56 : -10 }
      ]
    };

    ENCLOSURE_SPECS.push(newSpec);
    this.enclosureSystem.buildEnclosure(newSpec);
    this.showToast(`🛠️ Cleared ${exp.name} for future animal expansion!`);
    this.closeInspector();
  }

  closeInspector() {
    this.selected = null;
    document.getElementById('inspector-panel').classList.add('hidden');
  }

  showToast(msg) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  updateTimeHUD() {
    const t = this.worldState.timeOfDay;
    const h24 = Math.floor(t) % 24;
    const mins = Math.floor((t - Math.floor(t)) * 60);
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const pad = mins < 10 ? `0${mins}` : mins;

    document.getElementById('ui-time-label').textContent = `${h12}:${pad} ${ampm}`;
    const icon = h24 >= 6 && h24 < 17 ? '☀️' : h24 >= 17 && h24 < 20 ? '🌅' : '🌙';
    const skyText = h24 >= 6 && h24 < 17 ? 'Clear Sky' : h24 >= 17 && h24 < 20 ? 'Golden Hour' : 'Starlit Night';
    document.getElementById('ui-time-icon').textContent = icon;
    document.getElementById('ui-day-label').textContent = `Day ${this.worldState.day} • ${skyText}`;
    document.getElementById('time-slider').value = t.toFixed(2);
  }

  updateHUD() {
    document.getElementById('ui-cash').textContent = `$${this.worldState.cash.toLocaleString()}`;
    document.getElementById('ui-ticket').textContent = `$${this.worldState.ticketPrice}`;
    document.getElementById('ui-rating').textContent = `${this.worldState.rating.toFixed(1)} ★`;
    document.getElementById('ui-animals').textContent = `${this.animalSystem.animals.length}`;

    const inside = this.visitorSystem.getInsideCount();
    const q = this.visitorSystem.getQueueCount();
    document.getElementById('ui-visitors').innerHTML = `${inside} <small>(${q} queue)</small>`;

    this.updateTimeHUD();
    if (!document.getElementById('animal-manager-panel').classList.contains('hidden')) {
      this.updateAnimalManagerUI();
    }
  }

  updateAnimalManagerUI() {
    const rabbits = this.animalSystem.getRabbits();
    const qtyEl = document.getElementById('mgr-rabbit-qty');
    const statusEl = document.getElementById('mgr-rabbit-status');
    const behavEl = document.getElementById('mgr-rabbit-behav');
    if (qtyEl) qtyEl.textContent = `${rabbits.length}`;
    if (statusEl) statusEl.textContent = rabbits.length > 0 ? 'Healthy • Thriving' : 'Empty Habitat';
    if (behavEl) {
      const states = [...new Set(rabbits.map((r) => ({
        hopping: 'Hopping',
        walking: 'Walking',
        eating: 'Eating',
        moving_to_eat: 'Foraging',
        drinking: 'Drinking',
        moving_to_drink: 'Thirsty',
        sitting: 'Sitting',
        sleeping: 'Sleeping'
      }[r.state] || r.state)))];
      behavEl.textContent = states.slice(0, 3).join(', ') || 'Resting';
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const rawDt = Math.min(0.05, this.clock.getDelta());
    const simDt = rawDt * this.worldState.simSpeed;

    this.worldState.advanceTime(rawDt);
    this.envSystem.update(rawDt, this.worldState.timeOfDay);
    this.vegSystem.update(rawDt);

    if (simDt > 0) {
      this.animalSystem.update(simDt, this.worldState.timeOfDay);
      this.visitorSystem.update(simDt);
    }

    this.camCtrl.update(rawDt);
    this.updateHUD();

    // Refresh inspector if following an entity
    if (this.selected && !document.getElementById('inspector-panel').classList.contains('hidden')) {
      if (this.selected.type === 'animal' && Math.random() < 0.08) {
        this.openAnimalInspector(this.selected.ref);
      } else if (this.selected.type === 'visitor' && Math.random() < 0.08) {
        this.openVisitorInspector(this.selected.ref);
      }
    }

    this.composer.render();
  }
}

new ZooTycoonApp();
