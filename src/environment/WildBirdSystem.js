import * as THREE from 'three';
import {
  OAK_TREE_SPOTS,
  PINE_GARDEN_SPOTS,
  getTerrainHeight
} from '../zoo/ZooLayout.js';

// Authentic Common Wild Bird Species (realistic natural sizes, plumage, flight & call profiles)
export const WILD_BIRD_SPECIES = {
  sparrow: {
    name: 'House Sparrow',
    scale: 0.86,
    bodyColor: '#8d735b',
    bellyColor: '#d5c7b2',
    wingColor: '#5c432e',
    wingTipColor: '#3a2b1f',
    headColor: '#6f4e37',
    tailColor: '#4d3a2c',
    beakColor: '#38302a',
    legColor: '#9c7863',
    wingLen: 0.34,
    tailLen: 0.16,
    tailWidth: 0.08,
    speed: 7.4,
    flapFreq: 13.5,
    glideChance: 0.18,
    flockRadius: 7.5
  },
  pigeon: {
    name: 'Rock Pigeon',
    scale: 1.38,
    bodyColor: '#7a838e',
    bellyColor: '#949ca5',
    wingColor: '#68717c',
    wingTipColor: '#31373f',
    headColor: '#4a5562',
    collarColor: '#346657',
    tailColor: '#3a4048',
    beakColor: '#2c2f33',
    legColor: '#b95b5d',
    wingLen: 0.44,
    tailLen: 0.19,
    tailWidth: 0.13,
    speed: 9.2,
    flapFreq: 9.4,
    glideChance: 0.36,
    flockRadius: 9.5
  },
  parakeet: {
    name: 'Rose-Ringed Parakeet',
    scale: 1.24,
    bodyColor: '#4f9a44',
    bellyColor: '#70b857',
    wingColor: '#3e8438',
    wingTipColor: '#27592c',
    headColor: '#5ca949',
    collarColor: '#a8363c',
    tailColor: '#3b8058',
    beakColor: '#bd332b',
    legColor: '#6b6458',
    wingLen: 0.39,
    tailLen: 0.36,
    tailWidth: 0.06,
    speed: 10.6,
    flapFreq: 11.8,
    glideChance: 0.25,
    flockRadius: 8.5
  },
  crow: {
    name: 'House Crow',
    scale: 1.66,
    bodyColor: '#23262c',
    bellyColor: '#1b1d22',
    wingColor: '#1c1f24',
    wingTipColor: '#111317',
    headColor: '#181a1f',
    collarColor: '#424852',
    tailColor: '#16181c',
    beakColor: '#27292e',
    legColor: '#1c1e21',
    wingLen: 0.5,
    tailLen: 0.22,
    tailWidth: 0.14,
    speed: 8.8,
    flapFreq: 6.4,
    glideChance: 0.52,
    flockRadius: 11.0
  },
  myna: {
    name: 'Common Myna',
    scale: 1.18,
    bodyColor: '#734e38',
    bellyColor: '#9c785c',
    wingColor: '#593b29',
    wingTipColor: '#e8e4da',
    headColor: '#23201e',
    collarColor: '#23201e',
    tailColor: '#3b2b20',
    beakColor: '#d9a42a',
    legColor: '#c99728',
    wingLen: 0.38,
    tailLen: 0.18,
    tailWidth: 0.1,
    speed: 8.6,
    flapFreq: 10.6,
    glideChance: 0.28,
    flockRadius: 8.0
  },
  dove: {
    name: 'Spotted Dove',
    scale: 1.28,
    bodyColor: '#cdc4b8',
    bellyColor: '#e2dbd0',
    wingColor: '#b5aa9d',
    wingTipColor: '#6f655a',
    headColor: '#d6cec3',
    tailColor: '#968b7e',
    beakColor: '#4a403a',
    legColor: '#b56c69',
    wingLen: 0.41,
    tailLen: 0.22,
    tailWidth: 0.12,
    speed: 8.2,
    flapFreq: 8.8,
    glideChance: 0.44,
    flockRadius: 9.0
  },
  songbird: {
    name: 'Garden Songbird',
    scale: 0.8,
    bodyColor: '#637846',
    bellyColor: '#c9b45b',
    wingColor: '#495a36',
    wingTipColor: '#2d3722',
    headColor: '#36442c',
    tailColor: '#3c4a2e',
    beakColor: '#2a2826',
    legColor: '#756658',
    wingLen: 0.32,
    tailLen: 0.15,
    tailWidth: 0.07,
    speed: 7.2,
    flapFreq: 14.2,
    glideChance: 0.16,
    flockRadius: 7.0
  }
};

const SPECIES_KEYS = Object.keys(WILD_BIRD_SPECIES);

function makeBirdBodyGeo() {
  const pts = [
    new THREE.Vector2(0.001, -0.17),
    new THREE.Vector2(0.042, -0.11),
    new THREE.Vector2(0.078, -0.02),
    new THREE.Vector2(0.088, 0.06),
    new THREE.Vector2(0.07, 0.13),
    new THREE.Vector2(0.044, 0.17),
    new THREE.Vector2(0.001, 0.18)
  ];
  const g = new THREE.LatheGeometry(pts, 10);
  g.rotateX(Math.PI / 2); // Align head forward along +Z!
  g.scale(0.88, 0.84, 1.0);
  g.computeVertexNormals();
  return g;
}

function makeWingSegmentGeo(len, chordRoot, chordTip, sweepBack, side) {
  const g = new THREE.PlaneGeometry(len, 1.0, 2, 1);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); // -len/2 .. +len/2
    const z = p.getZ(i); // -0.5 .. +0.5
    const t = (x + len * 0.5) / len; // 0 = root, 1 = tip
    const chord = THREE.MathUtils.lerp(chordRoot, chordTip, t);
    const sx = t * len * side;
    const sz = z * chord - t * sweepBack;
    const sy = Math.sin(t * Math.PI) * 0.016; // Subtle natural airfoil camber
    p.setXYZ(i, sx, sy, sz);
  }
  g.computeVertexNormals();
  return g;
}

function buildTreePerches() {
  const perches = [];
  // Build real elevated branch perches on existing Oak shade trees (clear of trunk & roads!)
  for (let i = 0; i < OAK_TREE_SPOTS.length; i++) {
    const t = OAK_TREE_SPOTS[i];
    const baseY = getTerrainHeight(t.x, t.z);
    const s = t.s || 1.0;
    const branchCount = 4;
    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + i * 0.72;
      const dist = (1.35 + (b % 2) * 0.45) * s;
      const h = (4.65 + (b % 2) * 0.65) * s;
      perches.push({
        treeId: `oak_${i}`,
        x: t.x + Math.cos(ang) * dist,
        y: baseY + h,
        z: t.z + Math.sin(ang) * dist,
        yaw: ang + Math.PI * 0.5,
        occupant: null
      });
    }
  }
  // Upper outer boughs on existing scenic Pine trees (outside animal cages!)
  for (let i = 0; i < PINE_GARDEN_SPOTS.length; i++) {
    const [gx, gz] = PINE_GARDEN_SPOTS[i];
    const baseY = getTerrainHeight(gx, gz);
    for (let b = 0; b < 2; b++) {
      const ang = i * 1.4 + b * Math.PI;
      perches.push({
        treeId: `pine_${i}`,
        x: gx + Math.cos(ang) * (1.25 + b * 0.25),
        y: baseY + 6.9 + b * 1.45,
        z: gz + Math.sin(ang) * (1.25 + b * 0.25),
        yaw: ang,
        occupant: null
      });
    }
  }
  return perches;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class WildBirdSystem {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.isLowEnd = Boolean(options.isLowEnd);
    this.maxBirds = options.count || (this.isLowEnd ? 24 : 42);
    this.birds = [];
    this.perches = buildTreePerches();
    this.callCooldown = 2.6;
    this.simTime = 0;

    this.root = new THREE.Group();
    this.root.name = 'wild_birds_root';
    this.scene.add(this.root);

    this.sharedGeos = {
      body: makeBirdBodyGeo(),
      head: new THREE.SphereGeometry(0.056, 8, 7),
      beak: new THREE.ConeGeometry(0.015, 0.068, 5),
      eye: new THREE.SphereGeometry(0.01, 5, 4),
      leg: new THREE.CylinderGeometry(0.005, 0.004, 0.085, 4),
      foot: new THREE.BoxGeometry(0.022, 0.008, 0.036),
      collar: new THREE.TorusGeometry(0.052, 0.009, 4, 8)
    };
    this.sharedGeos.beak.rotateX(Math.PI / 2);
    this.sharedGeos.collar.rotateX(Math.PI / 2);
    this.matCache = new Map();
    this.eyeMat = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.12 });

    this.spawnInitialFlock();
  }

  _getMat(hex, roughness = 0.78, doubleSide = false) {
    const key = `${hex}_${roughness}_${doubleSide ? 1 : 0}`;
    if (!this.matCache.has(key)) {
      this.matCache.set(
        key,
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness,
          metalness: 0.02,
          side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
        })
      );
    }
    return this.matCache.get(key);
  }

  _createBirdMesh(spec, seed) {
    const grp = new THREE.Group();
    grp.userData.dynamic = true;
    grp.userData.noGrayscale = true;

    // Slight natural plumage brightness variation so no two birds look identical
    const tint = 0.9 + ((seed * 37) % 21) * 0.01;
    const vary = (hex) => {
      const c = new THREE.Color(hex).multiplyScalar(tint);
      return `#${c.getHexString()}`;
    };

    const body = new THREE.Mesh(this.sharedGeos.body, this._getMat(vary(spec.bodyColor), 0.82));
    body.castShadow = false; // Tiny airborne birds don't waste shadowmap fill on mobile
    grp.add(body);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.055, 0.145);
    const head = new THREE.Mesh(this.sharedGeos.head, this._getMat(vary(spec.headColor), 0.78));
    headPivot.add(head);
    const beak = new THREE.Mesh(this.sharedGeos.beak, this._getMat(spec.beakColor, 0.45));
    beak.position.set(0, -0.008, 0.072);
    headPivot.add(beak);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(this.sharedGeos.eye, this.eyeMat);
      eye.position.set(s * 0.038, 0.014, 0.032);
      headPivot.add(eye);
    }
    if (spec.collarColor) {
      const collar = new THREE.Mesh(this.sharedGeos.collar, this._getMat(spec.collarColor, 0.52));
      collar.position.set(0, -0.025, -0.012);
      headPivot.add(collar);
    }
    grp.add(headPivot);

    // Sculpted 2-segment articulating wings (inner broad wing + outer tapered wingtip!)
    const buildWing = (side) => {
      const innerPivot = new THREE.Group();
      innerPivot.position.set(side * 0.068, 0.028, 0.04);
      const innerLen = spec.wingLen * 0.52;
      const innerGeo = makeWingSegmentGeo(innerLen, 0.15, 0.13, 0.03, side);
      const innerMesh = new THREE.Mesh(innerGeo, this._getMat(vary(spec.wingColor), 0.8, true));
      innerPivot.add(innerMesh);

      const outerPivot = new THREE.Group();
      outerPivot.position.set(side * innerLen, 0, -0.025);
      const outerLen = spec.wingLen * 0.54;
      const outerGeo = makeWingSegmentGeo(outerLen, 0.125, 0.03, 0.085, side);
      const outerMesh = new THREE.Mesh(outerGeo, this._getMat(vary(spec.wingTipColor), 0.78, true));
      outerPivot.add(outerMesh);
      innerPivot.add(outerPivot);

      return { innerPivot, outerPivot };
    };
    const wingL = buildWing(-1);
    const wingR = buildWing(1);
    grp.add(wingL.innerPivot, wingR.innerPivot);

    // Articulated fanned tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.015, -0.15);
    const tailGeo = new THREE.PlaneGeometry(spec.tailWidth, spec.tailLen);
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.translate(0, 0, -spec.tailLen * 0.5);
    const tail = new THREE.Mesh(tailGeo, this._getMat(vary(spec.tailColor), 0.82, true));
    tailPivot.add(tail);
    grp.add(tailPivot);

    // Slender legs & perching feet (extended on branches, tucked smoothly in flight)
    const legsGrp = new THREE.Group();
    legsGrp.position.set(0, -0.055, -0.02);
    const legMat = this._getMat(spec.legColor, 0.72);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(this.sharedGeos.leg, legMat);
      leg.position.set(s * 0.026, -0.038, 0);
      legsGrp.add(leg);
      const foot = new THREE.Mesh(this.sharedGeos.foot, legMat);
      foot.position.set(s * 0.026, -0.082, 0.012);
      legsGrp.add(foot);
    }
    grp.add(legsGrp);

    const sc = spec.scale * (0.9 + ((seed * 19) % 15) * 0.014);
    grp.scale.setScalar(sc);
    this.root.add(grp);

    return { grp, headPivot, wingL, wingR, tailPivot, legsGrp, scale: sc };
  }

  _pickSkyTarget(bird) {
    // Roam naturally across the entire zoo sky (clear of buildings & ground!)
    const ang = Math.random() * Math.PI * 2;
    const rad = 28 + Math.random() * 115;
    return {
      x: Math.cos(ang) * rad,
      y: 11.5 + Math.random() * 16.0,
      z: -35 + Math.sin(ang) * rad
    };
  }

  _findFreePerch(nearX = null, nearZ = null, maxDist = 999) {
    const candidates = [];
    for (let i = 0; i < this.perches.length; i++) {
      const p = this.perches[i];
      if (p.occupant) continue;
      if (nearX !== null && Math.hypot(p.x - nearX, p.z - nearZ) > maxDist) continue;
      candidates.push(p);
    }
    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  spawnInitialFlock() {
    for (let i = 0; i < this.maxBirds; i++) {
      const speciesKey = SPECIES_KEYS[i % SPECIES_KEYS.length];
      const spec = WILD_BIRD_SPECIES[speciesKey];
      const rig = this._createBirdMesh(spec, i + 1);

      // ~42% begin naturally perched on existing zoo trees; ~58% begin soaring across the sky!
      const startPerch = i % 5 < 2 ? this._findFreePerch() : null;
      const startX = startPerch ? startPerch.x : (Math.random() - 0.5) * 150;
      const startY = startPerch ? startPerch.y + 0.12 * rig.scale : 13 + Math.random() * 14;
      const startZ = startPerch ? startPerch.z : -45 + Math.random() * 135;

      const bird = {
        id: `bird_${i}`,
        species: speciesKey,
        spec,
        rig,
        x: startX,
        y: startY,
        z: startZ,
        vx: 0,
        vy: 0,
        vz: spec.speed,
        yaw: startPerch ? startPerch.yaw : Math.random() * Math.PI * 2,
        pitch: 0,
        roll: 0,
        state: startPerch ? 'perched' : 'flying', // 'flying'|'descending'|'perched'|'hopping'|'taking_off'
        perch: startPerch,
        hopStart: null,
        hopEnd: null,
        hopT: 0,
        target: null,
        stateTimer: startPerch ? 4.0 + Math.random() * 10.0 : 8.0 + Math.random() * 14.0,
        flapPhase: Math.random() * Math.PI * 2,
        glideTimer: 0,
        isGliding: false,
        idlePhase: Math.random() * Math.PI * 2,
        lookYaw: 0,
        lookPitch: 0,
        lookTimer: 1.2 + Math.random() * 2.5,
        preenTimer: 0
      };
      if (startPerch) startPerch.occupant = bird;
      bird.target = this._pickSkyTarget(bird);
      rig.grp.position.set(bird.x, bird.y, bird.z);
      rig.grp.rotation.set(0, bird.yaw, 0);
      this.birds.push(bird);
    }
  }

  _setPose(bird, dt, mode) {
    const { wingL, wingR, tailPivot, headPivot, legsGrp } = bird.rig;
    const flapSpeed = bird.spec.flapFreq;

    if (mode === 'perched') {
      // Fold wings neatly against flanks, feet gripping branch!
      wingL.innerPivot.rotation.set(-0.18, 0.92, -0.45);
      wingR.innerPivot.rotation.set(-0.18, -0.92, 0.45);
      wingL.outerPivot.rotation.set(0, 0.65, -0.35);
      wingR.outerPivot.rotation.set(0, -0.65, 0.35);
      legsGrp.rotation.x = 0.0;
      legsGrp.visible = true;

      // Subtle tail flicking & natural head turning / occasional preening dip!
      tailPivot.rotation.x = -0.14 + Math.sin(this.simTime * 2.3 + bird.idlePhase) * 0.1;
      bird.lookTimer -= dt;
      if (bird.lookTimer <= 0) {
        bird.lookTimer = 1.4 + Math.random() * 3.0;
        if (Math.random() < 0.22) {
          bird.preenTimer = 1.3;
          bird.lookYaw = Math.random() > 0.5 ? 0.95 : -0.95;
          bird.lookPitch = 0.72;
        } else {
          bird.lookYaw = (Math.random() - 0.5) * 1.15;
          bird.lookPitch = (Math.random() - 0.5) * 0.36;
        }
      }
      if (bird.preenTimer > 0) {
        bird.preenTimer -= dt;
        const bob = Math.sin(this.simTime * 11.0 + bird.idlePhase) * 0.12;
        headPivot.rotation.x = bird.lookPitch + bob;
        headPivot.rotation.y = bird.lookYaw;
      } else {
        headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, bird.lookYaw, Math.min(1, dt * 6));
        headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, bird.lookPitch, Math.min(1, dt * 6));
      }
      return;
    }

    // In-flight / takeoff / landing wing kinematics
    legsGrp.rotation.x = mode === 'descending' ? -0.35 : -1.25;
    legsGrp.visible = true;
    headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, 0, Math.min(1, dt * 5));
    headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, 0, Math.min(1, dt * 5));

    if (bird.isGliding && mode === 'flying') {
      const subtle = Math.sin(this.simTime * 1.9 + bird.idlePhase) * 0.05;
      wingL.innerPivot.rotation.set(0, 0, -0.08 + subtle);
      wingR.innerPivot.rotation.set(0, 0, 0.08 - subtle);
      wingL.outerPivot.rotation.set(0, 0, -0.14);
      wingR.outerPivot.rotation.set(0, 0, 0.14);
      tailPivot.rotation.x = 0.06;
    } else {
      const amp = mode === 'taking_off' ? 1.05 : mode === 'descending' ? 0.85 : 0.72;
      const mult = mode === 'taking_off' ? 1.28 : 1.0;
      bird.flapPhase += dt * flapSpeed * mult;
      const s = Math.sin(bird.flapPhase);
      const outer = Math.sin(bird.flapPhase - 0.65);
      wingL.innerPivot.rotation.set(0, 0, -s * amp);
      wingR.innerPivot.rotation.set(0, 0, s * amp);
      wingL.outerPivot.rotation.set(0, 0, -outer * amp * 0.55);
      wingR.outerPivot.rotation.set(0, 0, outer * amp * 0.55);
      tailPivot.rotation.x = mode === 'descending' ? 0.28 : -0.05 + s * 0.08;
    }
  }

  _releasePerch(bird) {
    if (bird.perch && bird.perch.occupant === bird) {
      bird.perch.occupant = null;
    }
    bird.perch = null;
  }

  update(dt, manager = null, audio = null) {
    this.simTime += dt;
    const mx = manager ? manager.x : 0;
    const mz = manager ? manager.z : -60;

    // Gentle distance-based procedural wild bird calls (peaceful & rare!)
    if (audio && manager) {
      this.callCooldown -= dt;
      if (this.callCooldown <= 0) {
        let bestBird = null;
        let bestD = 72;
        for (let i = 0; i < this.birds.length; i++) {
          const b = this.birds[i];
          const d = Math.hypot(b.x - mx, b.z - mz);
          if (d < bestD && Math.random() < 0.32) {
            bestD = d;
            bestBird = b;
          }
        }
        if (bestBird) {
          audio.playWildBirdCall?.(bestBird.species, bestD);
        }
        this.callCooldown = 2.8 + Math.random() * 3.8;
      }
    }

    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.stateTimer -= dt;

      if (b.state === 'perched') {
        // React naturally if the Manager walks close beneath this tree!
        const dMgr = manager ? Math.hypot(b.x - mx, b.z - mz) : 999;
        if (dMgr < 6.2 && b.y < 7.6) {
          this._releasePerch(b);
          b.state = 'taking_off';
          b.stateTimer = 1.4;
          b.target = this._pickSkyTarget(b);
        } else if (b.stateTimer <= 0) {
          // Sometimes hop playfully to a nearby perch on the same tree; otherwise fly away!
          const hopPerch = b.perch && Math.random() < 0.38
            ? this.perches.find((p) => p !== b.perch && !p.occupant && p.treeId === b.perch.treeId)
            : null;
          if (hopPerch) {
            b.hopStart = { x: b.x, y: b.y, z: b.z };
            this._releasePerch(b);
            hopPerch.occupant = b;
            b.perch = hopPerch;
            b.hopEnd = { x: hopPerch.x, y: hopPerch.y + 0.12 * b.rig.scale, z: hopPerch.z };
            b.hopT = 0;
            b.state = 'hopping';
          } else {
            this._releasePerch(b);
            b.state = 'taking_off';
            b.stateTimer = 1.3;
            b.target = this._pickSkyTarget(b);
          }
        }
        this._setPose(b, dt, 'perched');
        b.rig.grp.position.set(b.x, b.y, b.z);
        b.rig.grp.rotation.set(0, b.yaw, 0);
        continue;
      }

      if (b.state === 'hopping') {
        b.hopT += dt * 2.1;
        const t = Math.min(1, b.hopT);
        b.x = THREE.MathUtils.lerp(b.hopStart.x, b.hopEnd.x, t);
        b.z = THREE.MathUtils.lerp(b.hopStart.z, b.hopEnd.z, t);
        b.y = THREE.MathUtils.lerp(b.hopStart.y, b.hopEnd.y, t) + Math.sin(t * Math.PI) * 0.45;
        b.yaw = Math.atan2(b.hopEnd.x - b.hopStart.x, b.hopEnd.z - b.hopStart.z);
        b.isGliding = false;
        this._setPose(b, dt, 'taking_off');
        b.rig.grp.position.set(b.x, b.y, b.z);
        b.rig.grp.rotation.set(0, b.yaw, 0);
        if (t >= 1) {
          b.state = 'perched';
          b.stateTimer = 4.5 + Math.random() * 8.0;
        }
        continue;
      }

      if (b.state === 'taking_off') {
        b.isGliding = false;
        const spd = b.spec.speed * 0.72;
        const dx = b.target.x - b.x;
        const dz = b.target.z - b.z;
        const aimYaw = Math.atan2(dx, dz);
        b.yaw += normalizeAngle(aimYaw - b.yaw) * Math.min(1, dt * 3.5);
        b.x += Math.sin(b.yaw) * spd * dt;
        b.z += Math.cos(b.yaw) * spd * dt;
        b.y += 4.2 * dt;
        b.pitch = THREE.MathUtils.lerp(b.pitch, -0.35, Math.min(1, dt * 5));
        this._setPose(b, dt, 'taking_off');
        b.rig.grp.position.set(b.x, b.y, b.z);
        b.rig.grp.rotation.set(b.pitch, b.yaw, 0);
        if (b.stateTimer <= 0 || b.y >= 11.5) {
          b.state = 'flying';
          b.stateTimer = 9.0 + Math.random() * 14.0;
        }
        continue;
      }

      if (b.state === 'descending') {
        if (!b.perch) {
          b.state = 'flying';
          b.target = this._pickSkyTarget(b);
          continue;
        }
        const tx = b.perch.x;
        const ty = b.perch.y + 0.12 * b.rig.scale;
        const tz = b.perch.z;
        const dx = tx - b.x;
        const dy = ty - b.y;
        const dz = tz - b.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < 0.35) {
          b.x = tx; b.y = ty; b.z = tz;
          b.yaw = b.perch.yaw;
          b.pitch = 0; b.roll = 0;
          b.state = 'perched';
          b.stateTimer = 5.0 + Math.random() * 11.0;
        } else {
          const spd = Math.min(b.spec.speed * 0.85, Math.max(2.4, d * 1.15));
          b.x += (dx / d) * spd * dt;
          b.y += (dy / d) * spd * dt;
          b.z += (dz / d) * spd * dt;
          const aimYaw = Math.atan2(dx, dz);
          b.yaw += normalizeAngle(aimYaw - b.yaw) * Math.min(1, dt * 4.5);
          b.pitch = THREE.MathUtils.clamp(-dy / Math.max(1, Math.hypot(dx, dz)) * 0.45, -0.35, 0.38);
          b.isGliding = d > 3.2;
          this._setPose(b, dt, 'descending');
        }
        b.rig.grp.position.set(b.x, b.y, b.z);
        b.rig.grp.rotation.set(b.pitch, b.yaw, 0);
        continue;
      }

      // 'flying': natural sky cruising with glides, climbs, gentle flock cohesion & separation!
      if (b.glideTimer > 0) {
        b.glideTimer -= dt;
        b.isGliding = true;
      } else {
        b.isGliding = false;
        if (Math.random() < b.spec.glideChance * dt * 0.9) {
          b.glideTimer = 1.2 + Math.random() * 2.2;
          b.isGliding = true;
        }
      }

      if (b.stateTimer <= 0) {
        const free = this._findFreePerch();
        if (free && Math.random() < 0.65) {
          free.occupant = b;
          b.perch = free;
          b.state = 'descending';
          continue;
        }
        b.target = this._pickSkyTarget(b);
        b.stateTimer = 8.0 + Math.random() * 12.0;
      }

      const toTargetX = b.target.x - b.x;
      const toTargetY = b.target.y - b.y;
      const toTargetZ = b.target.z - b.z;
      const tDist = Math.hypot(toTargetX, toTargetZ) || 1;
      if (tDist < 9.0) {
        b.target = this._pickSkyTarget(b);
      }

      // Lightweight boids separation + mild same-species cohesion so birds fly in small natural groups!
      let sepX = 0, sepZ = 0, cohX = 0, cohZ = 0, cohN = 0;
      for (let j = 0; j < this.birds.length; j++) {
        if (i === j) continue;
        const o = this.birds[j];
        if (o.state !== 'flying') continue;
        const ox = b.x - o.x;
        const oz = b.z - o.z;
        const d2 = ox * ox + oz * oz;
        if (d2 > 0.01 && d2 < 9.0) {
          const d = Math.sqrt(d2);
          const f = (3.0 - d) / 3.0;
          sepX += (ox / d) * f * 2.2;
          sepZ += (oz / d) * f * 2.2;
        } else if (o.species === b.species && d2 < b.spec.flockRadius * b.spec.flockRadius) {
          cohX += o.x;
          cohZ += o.z;
          cohN++;
        }
      }
      let steerX = toTargetX / tDist + sepX;
      let steerZ = toTargetZ / tDist + sepZ;
      if (cohN > 0) {
        steerX += ((cohX / cohN) - b.x) * 0.04;
        steerZ += ((cohZ / cohN) - b.z) * 0.04;
      }

      const desiredYaw = Math.atan2(steerX, steerZ);
      const yawDiff = normalizeAngle(desiredYaw - b.yaw);
      b.yaw = normalizeAngle(b.yaw + yawDiff * Math.min(1, dt * 1.9));
      // Natural banking roll into turns
      b.roll = THREE.MathUtils.lerp(b.roll, THREE.MathUtils.clamp(-yawDiff * 0.55, -0.52, 0.52), Math.min(1, dt * 4));

      const spd = b.spec.speed * (b.isGliding ? 0.94 : 1.0);
      b.x += Math.sin(b.yaw) * spd * dt;
      b.z += Math.cos(b.yaw) * spd * dt;
      const climb = THREE.MathUtils.clamp(toTargetY * 0.35 + (b.isGliding ? -0.45 : 0.25), -2.2, 2.2);
      b.y = Math.max(9.2, Math.min(31.0, b.y + climb * dt));
      b.pitch = THREE.MathUtils.lerp(b.pitch, -climb * 0.08, Math.min(1, dt * 4));

      // Keep sky flock comfortably inside the scenic valley perimeter
      if (Math.hypot(b.x, b.z + 25) > 165) {
        b.target = this._pickSkyTarget(b);
      }

      // Skip detailed wing joint updates far away (>95m) to save CPU on mobile!
      if (Math.hypot(b.x - mx, b.z - mz) < 95 || (i & 1) === 0) {
        this._setPose(b, dt, 'flying');
      }
      b.rig.grp.position.set(b.x, b.y, b.z);
      b.rig.grp.rotation.set(b.pitch, b.yaw, b.roll);
    }
  }
}
