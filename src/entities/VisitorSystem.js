import * as THREE from 'three';
import {
  BENCH_SPOTS,
  ENCLOSURE_SPECS,
  PLAZA_SPOTS,
  QUEUE_SLOTS,
  WATER_BODIES,
  buildNavGraph,
  distToPavedWalkways,
  ellipseDist,
  getRoadLaneInfo,
  getTerrainHeight,
  nearestRoadPoint
} from '../zoo/ZooLayout.js';
import { VisitorFactory } from './VisitorFactory.js';
import { findNearestVisibleEnclosure } from '../zoo/SafariTrainSystem.js';
import { getTrainStationSurfaceY } from '../zoo/TrainLayout.js';
import { getZoneIdForPoint, isPointInStarterZone } from '../core/WorldZoneShader.js';
import { TIER_1_FENCE_Z, getTargetCustomerCount, isPointNorthOfTier1Fence } from '../data/ProgressionConfig.js';

const MALE_NAMES = ['Liam', 'Noah', 'Ethan', 'Lucas', 'Marcus', 'Oliver', 'Daniel', 'Arjun', 'Leo', 'Sam'];
const FEMALE_NAMES = ['Maya', 'Sophia', 'Chloe', 'Priya', 'Elena', 'Ava', 'Hannah', 'Nora', 'Zoe', 'claire'];
const CHILD_NAMES = ['Timmy', 'Lily', 'Max', 'Mia', 'Leo Jr.', 'Ruby', 'Benny', 'Ella'];

// Dedicated outer exit route from the separate Exit Gate (45.5, -75.5) -> Exit Courtyard -> East Parking aisle
const EXIT_WAYPOINTS = [
  { x: 45.5, z: -76.5 },
  { x: 45.5, z: -84.0 },
  { x: 45.5, z: -92.0 },
  { x: 39.5, z: -104.0 },
  { x: 30.5, z: -112.0 }
];

// Solid architectural building footprints so visitors steer cleanly around them
const BUILDING_OBSTACLES = [
  { x: -8.2, z: -75.5, rx: 5.2, rz: 4.5 }, // Lodge West Wing
  { x: 8.2, z: -75.5, rx: 5.2, rz: 4.5 },  // Lodge East Wing
  { x: 1.8, z: -79.2, rx: 1.8, rz: 1.6 },  // Ticket Booth
  { x: 63.5, z: 51.5, rx: 4.0, rz: 2.8 }   // Washrooms & Baby Care
];

function bfsPath(nodes, startIdx, goalIdx, blockedNodeIdx = -1, allowFn = null) {
  if (startIdx === goalIdx) return [goalIdx];
  if (startIdx < 0 || goalIdx < 0 || startIdx >= nodes.length || goalIdx >= nodes.length) return [];
  const visited = new Uint8Array(nodes.length);
  const parent = new Int16Array(nodes.length).fill(-1);
  const queue = [startIdx];
  visited[startIdx] = 1;
  if (blockedNodeIdx >= 0 && blockedNodeIdx !== startIdx && blockedNodeIdx !== goalIdx) {
    visited[blockedNodeIdx] = 1;
  }

  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === goalIdx) break;
    const edges = nodes[curr].edges;
    for (let i = 0; i < edges.length; i++) {
      const next = edges[i];
      if (!visited[next]) {
        if (allowFn && next !== goalIdx && !allowFn(nodes[next])) continue;
        visited[next] = 1;
        parent[next] = curr;
        queue.push(next);
      }
    }
  }

  const path = [];
  let cur = goalIdx;
  while (cur !== -1) {
    path.push(cur);
    if (cur === startIdx) break;
    cur = parent[cur];
  }
  path.reverse();
  if (path.length > 0 && path[0] === startIdx) return path;
  // Retry ignoring single blocked node, still strictly respecting locked-zone allowFn!
  if (blockedNodeIdx >= 0) return bfsPath(nodes, startIdx, goalIdx, -1, allowFn);
  // NEVER return unreachable [goalIdx] — that forces straight-line walking across grass/walls!
  return [];
}

function damp(curr, target, lambda, dt) {
  return THREE.MathUtils.lerp(curr, target, 1 - Math.exp(-lambda * dt));
}

export class VisitorSystem {
  constructor(scene, worldState, collisionWorld, shopSystem = null, trainSystem = null, expansionBounds = null) {
    this.scene = scene;
    this.worldState = worldState;
    this.collisionWorld = collisionWorld;
    this.shopSystem = shopSystem;
    this.trainSystem = trainSystem;
    this.expansionBounds = expansionBounds;
    this.nav = buildNavGraph();
    this.factory = new VisitorFactory();
    this.visitors = [];
    this.pickables = [];
    this.occupiedBenches = new Set();
    this.spawnTimer = 1.2;
    this.maxVisitors = getTargetCustomerCount(
      this.worldState.getUnlockedEnclosureCount(),
      this.worldState.getUnlockedShopCount(),
      this.worldState.getUnlockedTrainCount()
    );
    this.nextSeed = 1;
    this._seatPosTmp = new THREE.Vector3();
    this._parkingList = [];
    this._parkingRankMap = new Map();
    this._crowdActors = [];
    this._frameTick = 0;

    // Organizer-presence payment & queue patience rules (applied to ALL 10 shops & ALL 45 cage counters!)
    this.organizerShopRadius = 5.2;
    this.organizerCounterRadius = 5.4;
    this.queuePatienceLimit = 18.0; // Seconds waiting without Organizer before turning ANGRY
    this.angryLeaveLimit = 10.0;    // Seconds after becoming angry before customer leaves without paying!
    this.angryToastCooldown = 0;
    this.onAngryEvent = null;       // Optional callback({ type: 'angry'|'left', visitor, counterName })
    this._angryMats = null;
    this._waitMat = null;
    this.vanObstacle = null; // Updated each frame by Money Car so walking visitors steer smoothly around stationary/moving vehicle!

    this.seedInitialVisitors();
  }

  getAngrySpriteMat(secsLeft) {
    if (!this._angryMats) {
      this._angryMats = [];
      for (let s = 0; s <= 10; s++) {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 96;
        const ctx = c.getContext('2d');
        ctx.fillStyle = 'rgba(185, 28, 28, 0.94)';
        ctx.beginPath();
        ctx.roundRect(6, 6, 116, 72, 20);
        ctx.fill();
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 34px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`😡 ${s}s`, 64, 54);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        this._angryMats.push(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      }
    }
    const idx = Math.max(0, Math.min(10, Math.ceil(secsLeft)));
    return this._angryMats[idx];
  }

  ensureAngrySprite(v) {
    if (!v.angrySprite) {
      const sp = new THREE.Sprite(this.getAngrySpriteMat(10));
      sp.scale.set(1.05, 0.78, 1);
      sp.position.set(0, v.rig.isChild ? 1.85 : 2.28, 0);
      sp.visible = false;
      v.rig.root.add(sp);
      v.angrySprite = sp;
    }
    return v.angrySprite;
  }

  calmVisitor(v) {
    v.queueWaitTime = 0;
    v.isAngry = false;
    v.angryTimer = 0;
    if (v.angrySprite) v.angrySprite.visible = false;
  }

  // Organizer physically INSIDE shop (via open RIGHT +X side) OR Counter Man hired (₹40,000)!
  isManagerAtShop(manager, shop) {
    if (!shop) return false;
    if (this.worldState?.hasCounterMan?.(`shop_${shop.spec.id}`)) return true;
    if (!manager) return false;
    const dx = manager.x - shop.spec.center.x;
    const dz = manager.z - shop.spec.center.z;
    const c = Math.cos(shop.spec.rotY || 0);
    const s = Math.sin(shop.spec.rotY || 0);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    return (
      lx >= -shop.spec.w * 0.5 + 0.05 &&
      lx <= shop.spec.w * 0.5 + 0.22 &&
      lz >= -shop.spec.d * 0.5 + 0.05 &&
      lz <= shop.spec.d * 0.5 - 0.20
    );
  }

  // Organizer physically INSIDE viewing booth (via open RIGHT +X side) OR Counter Man hired (₹40,000)!
  isManagerAtCounter(manager, vc) {
    if (!vc) return false;
    if (vc.staffId && this.worldState?.hasCounterMan?.(vc.staffId)) return true;
    if (!manager) return false;
    const dx = manager.x - vc.boothPos.x;
    const dz = manager.z - vc.boothPos.z;
    const c = Math.cos(vc.boothYaw || 0);
    const s = Math.sin(vc.boothYaw || 0);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const hw = vc.boothHalfW ?? 1.0;
    const hd = vc.boothHalfD ?? 0.8;
    return lx >= -hw + 0.04 && lx <= hw + 0.18 && lz >= -hd + 0.04 && lz <= hd - 0.04;
  }

  // Shared patience -> angry -> leave-after-10s state machine for every Shop & Cage Counter!
  // Returns true if the visitor stayed in queue, false if they gave up and left angry.
  tickQueuePatience(v, dt, isBeingServed, counterName) {
    if (isBeingServed) {
      this.calmVisitor(v);
      return true;
    }

    if (!v.isAngry) {
      v.queueWaitTime += dt;
      if (v.queueWaitTime >= this.queuePatienceLimit) {
        v.isAngry = true;
        v.angryTimer = this.angryLeaveLimit;
        v.happiness = Math.max(15, v.happiness - 18);
        const sp = this.ensureAngrySprite(v);
        sp.material = this.getAngrySpriteMat(v.angryTimer);
        sp.visible = true;
        if (this.onAngryEvent && this.angryToastCooldown <= 0) {
          this.angryToastCooldown = 6.0;
          this.onAngryEvent({ type: 'angry', visitor: v, counterName });
        }
      }
      return true;
    }

    // Angry countdown -> after 10 seconds, leave the counter without paying!
    v.angryTimer -= dt;
    const sp = this.ensureAngrySprite(v);
    sp.material = this.getAngrySpriteMat(v.angryTimer);
    sp.visible = true;

    if (v.angryTimer <= 0) {
      this.calmVisitor(v);
      v.happiness = Math.max(10, v.happiness - 12);
      if (this.onAngryEvent && this.angryToastCooldown <= 0) {
        this.angryToastCooldown = 5.0;
        this.onAngryEvent({ type: 'left', visitor: v, counterName });
      }
      return false;
    }
    return true;
  }

  countQueuedAtShop(shopId) {
    let n = 0;
    for (let i = 0; i < this.visitors.length; i++) {
      const v = this.visitors[i];
      if ((v.mode === 'shop_queue' || v.mode === 'shop_paying') && v.targetShop?.spec?.id === shopId) n++;
    }
    return n;
  }

  countShopDemand(shopId) {
    let n = 0;
    for (let i = 0; i < this.visitors.length; i++) {
      const v = this.visitors[i];
      if ((v.mode === 'shop_walk' || v.mode === 'shop_queue' || v.mode === 'shop_paying') && v.targetShop?.spec?.id === shopId) n++;
    }
    return n;
  }

  countEnclosureDemand(encId) {
    let n = 0;
    for (let i = 0; i < this.visitors.length; i++) {
      const v = this.visitors[i];
      if ((v.mode === 'explore' || v.mode === 'vc_queue' || v.mode === 'vc_paying') && v.targetEnclosure?.id === encId) n++;
    }
    return n;
  }

  countQueuedAtEnclosure(encId) {
    let n = 0;
    for (let i = 0; i < this.visitors.length; i++) {
      const v = this.visitors[i];
      if ((v.mode === 'vc_queue' || v.mode === 'vc_paying') && v.targetEnclosure?.id === encId) n++;
    }
    return n;
  }

  // Pedestrian Safety, Horn Yield & Stationary-Vehicle Gap Crossing:
  // Works BOTH while moving AND when stopped so pedestrians never deadlock or walk through the vehicle!
  detectAndReactToVan(vanX, vanZ, vanYaw, vanSpeed, honkActive, dt = 0.016, isActive = true) {
    this.vanObstacle = isActive ? { x: vanX, z: vanZ, yaw: vanYaw, speed: vanSpeed } : null;
    const fx = Math.sin(vanYaw);
    const fz = Math.cos(vanYaw);
    const rx = Math.cos(vanYaw);
    const rz = -Math.sin(vanYaw);

    let blocked = false;
    let caution = false;
    let pedestrianCount = 0;
    let closestFwd = Infinity;
    let closestBlockingFwd = Infinity;

    const sideSpeed = Math.min(2.6, 1.9 + (honkActive ? 0.55 : 0));

    // Helper: pick whichever side gap is wider, on-road, and prefers Customer Walkway side (-norm) away from fences!
    const vanLane = getRoadLaneInfo(vanX, vanZ);
    const pickSafeSideStep = (v, stepAmt, preferDir) => {
      const candidates = [];
      for (const dir of [preferDir, -preferDir]) {
        const nx = v.x + rx * dir * stepAmt;
        const nz = v.z + rz * dir * stepAmt;
        const grassOut = distToPavedWalkways(nx, nz);
        const res = this.collisionWorld
          ? this.collisionWorld.resolveStatic(nx, nz, v.colliderRadius || 0.36, { skipQueueBars: true })
          : { x: nx, z: nz };
        const wallBlocked = Math.hypot(res.x - nx, res.z - nz) > stepAmt * 0.45;
        // Prefer stepping into the Customer Walkway side of the yellow divider line when possible!
        let lanePenalty = 0;
        if (vanLane) {
          const laneAfter = getRoadLaneInfo(nx, nz);
          if (laneAfter && laneAfter.inCarLane) lanePenalty = 2.5;
        }
        candidates.push({ dir, x: res.x, z: res.z, grassOut, wallBlocked, score: (wallBlocked ? 100 : 0) + Math.max(0, grassOut) * 20 + lanePenalty });
      }
      candidates.sort((a, b) => a.score - b.score);
      return candidates[0];
    };

    for (let i = 0; i < this.visitors.length; i++) {
      const v = this.visitors[i];
      if (v.mode === 'train_riding' || v.mode === 'exiting_walk') continue;

      const dx = v.x - vanX;
      const dz = v.z - vanZ;
      if (dx * dx + dz * dz > 169) continue;

      const fwd = dx * fx + dz * fz;
      const lat = dx * rx + dz * rz;
      const absLat = Math.abs(lat);

      // 1. Hard physical envelope separation around vehicle body so customers NEVER walk through/clip the vehicle!
      if (fwd > -2.55 && fwd < 2.75 && absLat < 1.38) {
        const preferDir = lat >= 0 ? 1 : -1;
        // Try open side gap without pushing into fence; if tight sideways, route slightly past front/rear bumper cleanly!
        const needed = Math.max(0.25, 1.54 - absLat);
        const best = pickSafeSideStep(v, needed, preferDir);
        if (!best.wallBlocked && best.grassOut <= 0.12) {
          v.x = best.x;
          v.z = best.z;
          v.yaw = Math.atan2(rx * best.dir, rz * best.dir);
        } else {
          const endDir = fwd >= 0 ? 1 : -1;
          const nx = v.x + fx * endDir * 0.42;
          const nz = v.z + fz * endDir * 0.42;
          const res = this.collisionWorld
            ? this.collisionWorld.resolveStatic(nx, nz, v.colliderRadius || 0.36, { skipQueueBars: true })
            : { x: nx, z: nz };
          v.x = res.x;
          v.z = res.z;
        }
        blocked = true;
        caution = true;
        pedestrianCount++;
        if (fwd > 0 && fwd < closestFwd) closestFwd = fwd;
        if (fwd > 0 && fwd < closestBlockingFwd) closestBlockingFwd = fwd;
        continue;
      }

      // 2. Realistic low-speed park safety & yield corridor (prevents freezing on distant plaza walkers!)
      if (fwd >= 1.8 && fwd <= 9.5 && absLat < 1.95) {
        caution = true;
        if (fwd < closestFwd) closestFwd = fwd;

        if (fwd <= 4.6 && absLat < 1.35) {
          blocked = true;
          pedestrianCount++;
          if (fwd < closestBlockingFwd) closestBlockingFwd = fwd;
        }

        if ((honkActive || fwd < 6.4 || Math.abs(vanSpeed) < 0.25) && absLat < 1.9) {
          const preferDir = lat >= 0 ? 1 : -1;
          const step = Math.min((sideSpeed + (honkActive ? 0.5 : 0)) * dt, Math.max(0.0, 2.15 - absLat));
          if (step > 0.001) {
            const best = pickSafeSideStep(v, step, preferDir);
            if (!best.wallBlocked && best.grassOut <= 0.1) {
              v.x = best.x;
              v.z = best.z;
              v.lookYaw = -best.dir * 0.55;
              v.lookTimer = 0.65;
              // Gently break up idle chatting/phone stops in front of a honking car!
              if (honkActive && (v.mode === 'talking' || v.mode === 'phone' || v.mode === 'viewing') && !v.targetEnclosure) {
                v.waitTimer = Math.min(v.waitTimer || 0, 0.2);
                v.talkPartner = null;
              }
            }
          }
        }
      }
    }

    return {
      blocked,
      caution,
      pedestrianCount,
      closestFwd: Number.isFinite(closestFwd) ? closestFwd : 999,
      closestBlockingFwd: Number.isFinite(closestBlockingFwd) ? closestBlockingFwd : 999
    };
  }

  refreshTargetPopulation() {
    this.maxVisitors = getTargetCustomerCount(
      this.worldState.getUnlockedEnclosureCount(),
      this.worldState.getUnlockedShopCount(),
      this.worldState.getUnlockedTrainCount()
    );
    return this.maxVisitors;
  }

  isNodeAccessible(node) {
    if (!node) return false;
    if (!this.worldState.isTier1Complete() && node.z > TIER_1_FENCE_Z - 0.65) {
      return false;
    }
    return true;
  }

  safePath(startIdx, goalIdx, blockedNodeIdx = -1) {
    const allow = (n) => this.isNodeAccessible(n);
    const p = bfsPath(this.nav.nodes, startIdx, goalIdx, blockedNodeIdx, allow);
    if (p.length > 1) {
      const first = this.nav.nodes[p[0]];
      if (first && p[0] === startIdx) return p;
    }
    return p;
  }

  seedInitialVisitors() {
    this.refreshTargetPopulation();
    const qSeed = Math.min(4, Math.max(2, Math.floor(this.maxVisitors * 0.25)));
    // 1. Place initial visitors neatly spaced in the serpentine waiting queue (front guest pays immediately!)
    for (let q = 0; q < qSeed; q++) {
      const slotIdx = QUEUE_SLOTS.length - 1 - q * 2;
      if (slotIdx < 0) break;
      const slot = QUEUE_SLOTS[slotIdx];
      const v = this.spawnVisitor('queue', slot.x, slot.z, slotIdx);
      if (q === 0) {
        v.mode = 'paying';
        v.payTimer = 0.35;
      }
    }

    // 2. Place 2 new arrivals walking up the center parking entrance walkway
    const parkSeed = this.maxVisitors <= 20 ? 2 : 5;
    for (let k = 0; k < parkSeed; k++) {
      const px = k % 2 === 0 ? -0.65 : 0.65;
      const pz = -100.5 - k * 1.45;
      this.spawnVisitor('parking', px, pz, 0);
    }

    // 2B. ONLY seed train passengers & station queues if that train is UNLOCKED!
    if (this.trainSystem && this.trainSystem.trains.length > 0) {
      for (let ti = 0; ti < this.trainSystem.trains.length; ti++) {
        const tr = this.trainSystem.trains[ti];
        if (!this.worldState.isTrainUnlocked(tr.id)) continue;
        const st = this.trainSystem.stations[ti] || this.trainSystem.stations[0];
        for (let p = 0; p < 4; p++) {
          const v = this.spawnVisitor('train_riding', st.platformCenter.x, st.platformCenter.z, 0);
          const seatRef = this.trainSystem.claimEmptySeat(tr, v);
          if (seatRef) {
            v.trainRef = tr;
            v.trainSeatRef = seatRef;
            v.trainBoardedStationId = st.id;
            v.hasPaidTrainTicket = true;
            v.trainRideMode = 'calm';
            v.trainReactTimer = 1.2 + Math.random() * 2.5;
            v.targetStation = st;
            v.skipDynamicCollision = true;
          }
        }
      }
    }

    // 2C. Seed 1 visitor exiting only if zoo has larger crowd; keep starter small (10–20)!
    if (this.maxVisitors >= 30) {
      const v = this.spawnVisitor('leaving', 45.0, -61.5, 0);
      v.route = [this.nav.pois.exitGate];
      v.exitStep = 0;
      v.visitsDone = 7;
      v.hasPaidEntry = true;
    }

    // 3. Populate remaining visitors strictly inside UNLOCKED zones (starter_zone on new game!)
    const accessibleNodes = this.nav.nodes.filter((n) => n.z > -72 && this.isNodeAccessible(n));
    const starterNodes = accessibleNodes.filter((n) => isPointInStarterZone(n.x, n.z));
    const poolBase = starterNodes.length > 0 && this.worldState.getUnlockedZoneCount() === 1
      ? starterNodes
      : accessibleNodes;
    const remaining = Math.max(0, this.maxVisitors - this.visitors.length);
    for (let i = 0; i < remaining && poolBase.length > 0; i++) {
      const node = poolBase[i % poolBase.length];
      const ang = ((i * 137.5) % 360) * (Math.PI / 180);
      const jitterR = 0.35 + (i % 3) * 0.32;
      const rawX = node.x + Math.cos(ang) * jitterR;
      const rawZ = node.z + Math.sin(ang) * jitterR;
      const safe = this.collisionWorld.resolveStatic(rawX, rawZ, 0.36);
      const fx = isPointInStarterZone(safe.x, safe.z) || this.worldState.isZoneUnlocked(getZoneIdForPoint(safe.x, safe.z)) ? safe.x : node.x;
      const fz = isPointInStarterZone(safe.x, safe.z) || this.worldState.isZoneUnlocked(getZoneIdForPoint(safe.x, safe.z)) ? safe.z : node.z;
      const v = this.spawnVisitor('explore', fx, fz, 0);
      v.currNode = node.id;
      v.visitsDone = i % 3;
      v.hasPaidEntry = true;
      this.assignNextZooDestination(v);
    }
  }

  spawnVisitor(mode = 'parking', x = 0, z = -114, queueSlotIdx = 0) {
    const seed = this.nextSeed++;
    const rig = this.factory.createHuman(seed);
    rig.root.position.set(x, 0.05, z);
    this.scene.add(rig.root);

    const nameList = rig.isChild ? CHILD_NAMES : rig.gender === 'female' ? FEMALE_NAMES : MALE_NAMES;
    // Brisk, lively, natural human walking speeds (m/s)
    const baseSpeed = rig.isChild ? 2.35 + Math.random() * 0.3 : 2.55 + Math.random() * 0.4;

    const personalities = ['curious', 'photographer', 'relaxed', 'energetic'];
    const personality = personalities[seed % personalities.length];

    const visitor = {
      id: `guest_${seed}`,
      name: nameList[seed % nameList.length],
      colliderRadius: rig.isChild ? 0.32 : 0.37,
      skipDynamicCollision: false,
      gender: rig.gender,
      isChild: rig.isChild,
      personality,
      rig,
      x,
      z,
      yaw: 0,
      baseSpeed,
      currentSpeed: 0,
      walkLaneFrac: 0.24 + ((seed * 0.6180339) % 1) * 0.56, // Persistent varied position across Customer Walkway (eliminates conga lines!)
      skipKey: null,
      skipTimer: 0,
      isRunning: false,
      mode, // 'parking','queue','paying','explore','vc_queue','vc_paying','vc_walk_in','vc_exit','explore_food','explore_poi','explore_bench','viewing','pointing','photo','happy_child','phone','talking','sitting','leaving'
      queueSlotIdx,
      vcSlotIdx: -1,
      vcViewSlotIdx: -1,
      vcViewSpot: null,
      hasPaidEntry: mode !== 'parking' && mode !== 'queue' && mode !== 'paying',
      _insideZoo: mode !== 'parking' && mode !== 'queue' && mode !== 'paying',
      _passedExitGate: false,
      paidEnclosures: new Set(),
      payTimer: 0,
      queueWaitTime: 0,
      isAngry: false,
      angryTimer: 0,
      angrySprite: null,
      currNode: this.nav.pois.gateExit,
      route: [],
      targetEnclosure: null,
      targetShop: null,
      shopSlotIdx: -1,
      targetStation: null,
      trainSlotIdx: -1,
      trainWaitIdx: -1,
      trainWaitSpot: null,
      trainRef: null,
      trainSeatRef: null,
      trainBoardedStationId: null,
      trainRideMode: 'calm',
      trainReactTimer: 2.0,
      trainWantsExit: false,
      rideY: 0.76,
      hasPaidTrainTicket: false,
      carriedProp: null,
      benchIdx: -1,
      talkPartner: null,
      waitTimer: 0,
      stuckTimer: 0,
      vcStuckTimer: 0,
      visitsDone: 0,
      walkPhase: Math.random() * Math.PI * 2,
      idlePhase: Math.random() * Math.PI * 2,
      blinkTimer: 1.5 + Math.random() * 4.0,
      blinkDur: 0,
      lookYaw: 0,
      lookPitch: 0,
      turnLead: 0,
      lookTimer: 1 + Math.random() * 3,
      // Smooth animation blend weights (0..1)
      moveBlend: 0,
      runBlend: 0,
      sitBlend: 0,
      phoneBlend: 0,
      photoBlend: 0,
      pointBlend: 0,
      talkBlend: 0,
      happyBlend: 0,
      happiness: 86 + (seed % 13),
      photosTaken: 0
    };

    if (rig.torsoMesh && rig.headMesh) {
      for (const m of [rig.torsoMesh, rig.headMesh]) {
        m.userData.clickType = 'visitor';
        m.userData.visitorRef = visitor;
        this.pickables.push(m);
      }
    }

    this.visitors.push(visitor);
    return visitor;
  }

  assignNextZooDestination(v) {
    v.visitsDone += 1;
    v.talkPartner = null;

    // After 6+ activities, some visitors depart naturally via the SEPARATE Exit Gate (45.5, -75.5)!
    if (v._insideZoo && v.visitsDone > 6 && Math.random() < 0.35) {
      const exitRoute = this.safePath(v.currNode, this.nav.pois.exitGate);
      if (exitRoute.length > 0) {
        v.targetEnclosure = null;
        v.targetShop = null;
        v.targetStation = null;
        v.route = exitRoute;
        v.exitStep = 0;
        v.mode = 'leaving';
        v.isRunning = false;
        return;
      }
    }

    const tier1Done = this.worldState.isTier1Complete();
    const skipKey = v.skipKey && v.skipTimer > 0 ? v.skipKey : null;
    const unvisitedEnclosures = ENCLOSURE_SPECS.filter(
      (e) =>
        e.active !== false &&
        this.worldState.isEnclosureUnlocked(e.id) &&
        (tier1Done || isPointNorthOfTier1Fence(e.center.x, e.center.z)) &&
        !v.paidEnclosures.has(e.id) &&
        skipKey !== `enc:${e.id}` &&
        this.countEnclosureDemand(e.id) < ((e.viewingCounter?.queueSlots?.length || 4) + 1)
    );
    const shops = this.shopSystem
      ? this.shopSystem.shops.filter(
          (s) =>
            this.worldState.isShopUnlocked(s.spec.id) &&
            (tier1Done || isPointNorthOfTier1Fence(s.spec.center.x, s.spec.center.z)) &&
            skipKey !== `shop:${s.spec.id}` &&
            this.countShopDemand(s.spec.id) < ((s.queueSlots?.length || 3) + 1)
        )
      : [];
    const trimStart = (route) => {
      if (route.length > 1) {
        const first = this.nav.nodes[route[0]];
        if (first && Math.hypot(first.x - v.x, first.z - v.z) < 2.8) route.shift();
      }
      return route;
    };
    const unlockedStations = this.trainSystem
      ? this.trainSystem.stations.filter((st) => {
          const tId = st.id === 'east_station' ? 'train_2' : 'train_1';
          return this.worldState.isTrainUnlocked(tId) && (tier1Done || isPointNorthOfTier1Fence(st.platformCenter.x, st.platformCenter.z));
        })
      : [];
    const r = Math.random();

    // ~20% ride unlocked Safari Express train, ~42% unlocked enclosure, ~18% unlocked shop, ~10% bench, ~10% stroll unlocked hub
    if (r < 0.20 && unlockedStations.length > 0 && !v.hasPaidTrainTicket) {
      let bestSt = unlockedStations[0];
      let bestD = Infinity;
      for (const st of unlockedStations) {
        const d = Math.hypot(st.platformCenter.x - v.x, st.platformCenter.z - v.z);
        if (d < bestD) {
          bestD = d;
          bestSt = st;
        }
      }
      const nearNode = this.findNearestNavNode(bestSt.entryNodeHint.x, bestSt.entryNodeHint.z);
      const stRoute = this.safePath(v.currNode, nearNode);
      if (stRoute.length > 0) {
        v.targetEnclosure = null;
        v.targetShop = null;
        v.targetStation = bestSt;
        v.route = trimStart(stRoute);
        v.mode = 'train_walk';
        v.isRunning = false;
        return;
      }
    }

    if (r < 0.62 && unvisitedEnclosures.length > 0) {
      const enc = unvisitedEnclosures[Math.floor(Math.random() * unvisitedEnclosures.length)];
      const destNode = enc.navNodes[Math.floor(Math.random() * enc.navNodes.length)];
      const encRoute = this.safePath(v.currNode, destNode);
      if (encRoute.length > 0) {
        v.targetEnclosure = enc;
        v.targetShop = null;
        v.route = trimStart(encRoute);
        v.mode = 'explore';
        v.isRunning = v.isChild && Math.random() < 0.35;
        return;
      }
    }
    if (r < 0.80 && shops.length > 0) {
      const shop = shops[Math.floor(Math.random() * shops.length)];
      const nearNode = this.findNearestNavNode(shop.queueSlots[0].x, shop.queueSlots[0].z);
      const shRoute = this.safePath(v.currNode, nearNode);
      if (shRoute.length > 0) {
        v.targetEnclosure = null;
        v.targetShop = shop;
        v.route = trimStart(shRoute);
        v.mode = 'shop_walk';
        v.isRunning = false;
        return;
      }
    }
    if (r < 0.90) {
      // Only pick benches inside Starter Core or right beside an unlocked shop/enclosure!
      const freeBenchIndices = [];
      for (let bi = 0; bi < BENCH_SPOTS.length; bi++) {
        if (this.occupiedBenches.has(bi)) continue;
        const bx = BENCH_SPOTS[bi].x;
        const bz = BENCH_SPOTS[bi].z;
        if (!tier1Done && bz > TIER_1_FENCE_Z - 0.65) continue;
        let nearUnlocked = isPointInStarterZone(bx, bz);
        if (!nearUnlocked) {
          for (const enc of ENCLOSURE_SPECS) {
            if (this.worldState.isEnclosureUnlocked(enc.id) && Math.hypot(bx - enc.center.x, bz - enc.center.z) < Math.max(enc.rx, enc.rz) + 8) {
              nearUnlocked = true;
              break;
            }
          }
        }
        if (!nearUnlocked && this.shopSystem) {
          for (const sh of this.shopSystem.shops) {
            if (this.worldState.isShopUnlocked(sh.spec.id) && Math.hypot(bx - sh.spec.center.x, bz - sh.spec.center.z) < 12) {
              nearUnlocked = true;
              break;
            }
          }
        }
        if (nearUnlocked) freeBenchIndices.push(bi);
      }
      if (freeBenchIndices.length > 0) {
        const idx = freeBenchIndices[Math.floor(Math.random() * freeBenchIndices.length)];
        const b = BENCH_SPOTS[idx];
        const nearNode = this.findNearestNavNode(b.x, b.z);
        const bRoute = this.safePath(v.currNode, nearNode);
        if (bRoute.length > 0) {
          v.benchIdx = idx;
          this.occupiedBenches.add(idx);
          v.targetEnclosure = null;
          v.route = trimStart(bRoute);
          v.mode = 'explore_bench';
          v.isRunning = false;
          return;
        }
      }
    }

    // Universal accessible stroll fallback across ALL reachable unlocked road/plaza nodes (no dead ends, no single-node magnets!)
    const accessibleStroll = this.nav.nodes.filter(
      (n) => n.z > -72 && this.isNodeAccessible(n) &&
        (this.worldState.getUnlockedEnclosureCount() >= 4 || isPointInStarterZone(n.x, n.z) ||
          (this.worldState.isEnclosureUnlocked('monkey') && n.x < -10 && n.z < -40))
    );
    const safePoi = accessibleStroll.length > 0
      ? accessibleStroll[Math.floor(Math.random() * accessibleStroll.length)].id
      : this.findNearestNavNode(0, -60);
    v.targetEnclosure = null;
    v.targetShop = null;
    v.route = trimStart(this.safePath(v.currNode, safePoi));
    v.mode = 'explore_poi';
    v.isRunning = false;
  }

  findNearestNavNode(x, z, requireAccessible = true) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.nav.nodes.length; i++) {
      const n = this.nav.nodes[i];
      if (requireAccessible && !this.isNodeAccessible(n)) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) return best;
    return requireAccessible ? this.findNearestNavNode(x, z, false) : 0;
  }

  getQueueCount() {
    let c = 0;
    for (const v of this.visitors) {
      if (v.mode === 'queue' || v.mode === 'paying' || v.mode === 'parking') c++;
    }
    return c;
  }

  getInsideCount() {
    return this.visitors.length - this.getQueueCount();
  }

  getCustomerStats() {
    let viewing = 0;
    let shopping = 0;
    let ridingTrain = 0;
    let queuing = 0;
    for (const v of this.visitors) {
      const m = v.mode;
      if (m === 'queue' || m === 'paying' || m === 'parking') queuing++;
      else if (m === 'vc_queue' || m === 'vc_paying' || m === 'vc_walk_in' || m === 'viewing' || m === 'photo' || m === 'pointing' || m === 'happy_child') viewing++;
      else if (m === 'shop_walk' || m === 'shop_queue' || m === 'shop_paying') shopping++;
      else if (m === 'train_riding') ridingTrain++;
    }
    return {
      inside: this.visitors.length - queuing,
      queuing,
      enteredToday: this.worldState.enteredToday,
      exitedToday: this.worldState.exitedToday,
      viewing,
      shopping,
      ridingTrain,
      target: this.maxVisitors
    };
  }

  despawnVisitor(v) {
    if (v.benchIdx >= 0) this.occupiedBenches.delete(v.benchIdx);
    if (v.trainSeatRef && this.trainSystem) this.trainSystem.releaseSeat(v.trainSeatRef);
    this.worldState.recordCustomerExit();
    this.scene.remove(v.rig.root);
    const idx = this.visitors.indexOf(v);
    if (idx >= 0) this.visitors.splice(idx, 1);
    this.pickables = this.pickables.filter((m) => m.userData.visitorRef !== v);
  }

  assignViewingSpot(v, enc, vcViewOccupied) {
    const vc = enc?.viewingCounter;
    if (!vc) return false;
    const spots = vc.viewingSpots && vc.viewingSpots.length > 0
      ? vc.viewingSpots
      : (enc.viewPoints || [{ x: vc.viewingDeck.x, z: vc.viewingDeck.z }]);
    const vOcc = vcViewOccupied[enc.id] || (vcViewOccupied[enc.id] = new Set());
    const order = v.isChild
      ? spots.map((_, i) => i)
      : [...spots.map((_, i) => i)].reverse();
    let chosenIdx = order.find((i) => !vOcc.has(i));
    if (chosenIdx === undefined) chosenIdx = Math.floor(Math.random() * spots.length);
    vOcc.add(chosenIdx);
    v.vcViewSlotIdx = chosenIdx;
    const chosen = spots[chosenIdx];
    v.vcViewSpot = { x: chosen.x, z: chosen.z };
    v.vcStuckTimer = 0;
    v.mode = 'vc_walk_in';
    return true;
  }

  faceEnclosure(v, dt) {
    if (!v.targetEnclosure) return;
    const faceYaw = Math.atan2(v.targetEnclosure.center.x - v.x, v.targetEnclosure.center.z - v.z);
    const diff = Math.atan2(Math.sin(faceYaw - v.yaw), Math.cos(faceYaw - v.yaw));
    v.yaw += diff * Math.min(1, dt * 6);
  }

  update(dt, manager = null) {
    // Count current parking-approach guests so entrance stays orderly and never jams
    let parkingCount = 0;
    for (const v of this.visitors) {
      if (v.mode === 'parking') parkingCount++;
    }

    // Continuous crowd inflow from parking lot along central walkway
    if (this.angryToastCooldown > 0) this.angryToastCooldown -= dt;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.visitors.length < this.maxVisitors && parkingCount < 6) {
      const startX = (Math.random() - 0.5) * 2.8;
      const startZ = -113 - Math.random() * 4;
      this.spawnVisitor('parking', startX, startZ, 0);
      this.spawnTimer = 0.7 + Math.random() * 0.6;
    }
    const frameNow = performance.now();
    this._frameTick = (this._frameTick + 1) | 0;
    const focusX = manager ? manager.x : 0;
    const focusZ = manager ? manager.z : 0;

    // Rank parking guests front-to-back without temporary array allocations
    const parkingList = this._parkingList;
    parkingList.length = 0;
    for (let i = 0; i < this.visitors.length; i++) {
      if (this.visitors[i].mode === 'parking') parkingList.push(this.visitors[i]);
    }
    parkingList.sort((a, b) => b.z - a.z);
    const parkingRankMap = this._parkingRankMap;
    parkingRankMap.clear();
    for (let i = 0; i < parkingList.length; i++) parkingRankMap.set(parkingList[i], i);

    // Track occupied slots at Main Entrance Queue, Enclosure Viewing Queues, Viewing Area Spots & Shop Queues
    const occupiedSlots = new Set();
    const vcOccupied = {};
    const vcViewOccupied = {};
    const shopOccupied = {};
    const trainQueueOcc = {};
    const trainWaitOcc = {};
    for (const v of this.visitors) {
      if (v.mode === 'queue' || v.mode === 'paying') {
        occupiedSlots.add(v.queueSlotIdx);
      } else if ((v.mode === 'vc_queue' || v.mode === 'vc_paying') && v.targetEnclosure) {
        const eid = v.targetEnclosure.id;
        if (!vcOccupied[eid]) vcOccupied[eid] = new Set();
        vcOccupied[eid].add(v.vcSlotIdx);
      } else if ((v.mode === 'vc_walk_in' || v.mode === 'viewing' || v.mode === 'photo' || v.mode === 'pointing' || v.mode === 'happy_child') && v.targetEnclosure && v.vcViewSlotIdx >= 0) {
        const eid = v.targetEnclosure.id;
        if (!vcViewOccupied[eid]) vcViewOccupied[eid] = new Set();
        vcViewOccupied[eid].add(v.vcViewSlotIdx);
      } else if ((v.mode === 'shop_queue' || v.mode === 'shop_paying') && v.targetShop) {
        const sid = v.targetShop.spec.id;
        if (!shopOccupied[sid]) shopOccupied[sid] = new Set();
        shopOccupied[sid].add(v.shopSlotIdx);
      } else if ((v.mode === 'train_queue' || v.mode === 'train_paying') && v.targetStation) {
        const tid = v.targetStation.id;
        if (!trainQueueOcc[tid]) trainQueueOcc[tid] = new Set();
        trainQueueOcc[tid].add(v.trainSlotIdx);
      } else if (v.mode === 'train_wait_platform' && v.targetStation && v.trainWaitIdx >= 0) {
        const tid = v.targetStation.id;
        if (!trainWaitOcc[tid]) trainWaitOcc[tid] = new Set();
        trainWaitOcc[tid].add(v.trainWaitIdx);
      }
    }

    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];
      if (v.skipTimer > 0) v.skipTimer -= dt;
      v._targetMoveSpeed = 0;
      v._prevTickX = v.x;
      v._prevTickZ = v.z;
      let targetMoveSpeed = 0;
      v._didSteer = false;
      v.skipDynamicCollision =
        v.mode === 'sitting' ||
        v.mode === 'train_riding' ||
        v.mode === 'train_boarding' ||
        v.mode === 'train_exiting';

      if (v.mode === 'parking') {
        const rank = parkingRankMap.get(v) ?? 0;
        const entry = QUEUE_SLOTS[0]; // (0, -97.6) just inside open 4.2m entrance gate!
        if (rank === 0 && !occupiedSlots.has(0)) {
          // Walk straight through the open center entrance gate (x: -2.1..+2.1, z: -98.5)
          const distToGate = Math.hypot(entry.x - v.x, entry.z - v.z);
          if (distToGate < 1.15) {
            v.mode = 'queue';
            v.queueSlotIdx = 0;
            occupiedSlots.add(0);
          } else {
            // Aim through gate center (0, -98.8) first if still outside z = -99.2 so nobody clips wings
            const aimX = v.z < -99.2 ? 0 : entry.x;
            const aimZ = v.z < -99.2 ? -98.6 : entry.z;
            targetMoveSpeed = v.baseSpeed;
            this.steerMove(v, aimX, aimZ, targetMoveSpeed, dt, true);
          }
        } else {
          // Wait neatly spaced along the parking walkway behind the open gate
          const waitX = rank === 0 ? 0 : (rank % 2 === 0 ? -0.55 : 0.55);
          const waitZ = -100.0 - rank * 1.45;
          const dist = Math.hypot(waitX - v.x, waitZ - v.z);
          if (dist > 0.35) {
            targetMoveSpeed = v.baseSpeed;
            this.steerMove(v, waitX, waitZ, targetMoveSpeed, dt, true);
          } else {
            const desiredYaw = Math.atan2(0 - v.x, -98.5 - v.z);
            const diff = Math.atan2(Math.sin(desiredYaw - v.yaw), Math.cos(desiredYaw - v.yaw));
            v.yaw += diff * Math.min(1, dt * 6);
          }
        }
      } else if (v.mode === 'queue') {
        const targetSlot = QUEUE_SLOTS[v.queueSlotIdx];
        const dist = Math.hypot(targetSlot.x - v.x, targetSlot.z - v.z);

        if (dist > 0.28) {
          // Faster responsive queue step-up when slot ahead frees up!
          targetMoveSpeed = v.baseSpeed * 1.25;
          this.steerMove(v, targetSlot.x, targetSlot.z, targetMoveSpeed, dt, false);
        } else {
          if (v.queueSlotIdx < QUEUE_SLOTS.length - 1) {
            if (!occupiedSlots.has(v.queueSlotIdx + 1)) {
              occupiedSlots.delete(v.queueSlotIdx);
              v.queueSlotIdx += 1;
              occupiedSlots.add(v.queueSlotIdx);
            } else {
              const nextS = QUEUE_SLOTS[v.queueSlotIdx + 1];
              const desiredYaw = Math.atan2(nextS.x - v.x, nextS.z - v.z);
              const diff = Math.atan2(Math.sin(desiredYaw - v.yaw), Math.cos(desiredYaw - v.yaw));
              v.yaw += diff * Math.min(1, dt * 7);
              if (!v.isChild && Math.sin(v.idlePhase + performance.now() * 0.0005) > 0.72) {
                v.phoneBlend = damp(v.phoneBlend, 1, 5, dt);
              } else {
                v.phoneBlend = damp(v.phoneBlend, 0, 5, dt);
              }
            }
          } else {
            v.mode = 'paying';
            v.payTimer = 0.28;
            v.phoneBlend = 0;
          }
        }
      } else if (v.mode === 'paying') {
        const desiredYaw = Math.PI / 2;
        const diff = Math.atan2(Math.sin(desiredYaw - v.yaw), Math.cos(desiredYaw - v.yaw));
        v.yaw += diff * Math.min(1, dt * 8);
        v.payTimer -= dt;
        if (v.payTimer <= 0) {
          // Entry fee ONLY paid once at Main Entrance Counter (never includes animal viewing fees!)
          if (!v.hasPaidEntry) {
            this.worldState.recordEntryPayment(this.worldState.ticketPrice);
            v.hasPaidEntry = true;
          }
          occupiedSlots.delete(v.queueSlotIdx);

          v.currNode = this.nav.pois.gateExit;
          this.assignNextZooDestination(v);
          v.route.unshift(this.nav.pois.gateExit);
        }
      } else if (v.mode === 'train_walk') {
        const st = v.targetStation;
        if (!st || !this.trainSystem) {
          this.assignNextZooDestination(v);
        } else if (v.route.length > 0) {
          targetMoveSpeed = v.baseSpeed;
          this.followNavRoute(v, targetMoveSpeed, dt);
        } else {
          const entry = st.queueSlots[0];
          const dist = Math.hypot(entry.x - v.x, entry.z - v.z);
          if (dist > 0.85) {
            targetMoveSpeed = v.baseSpeed;
            this.steerMove(v, entry.x, entry.z, targetMoveSpeed, dt, true);
          } else {
            const occ = trainQueueOcc[st.id] || (trainQueueOcc[st.id] = new Set());
            if (!occ.has(0)) {
              v.mode = 'train_queue';
              v.trainSlotIdx = 0;
              occ.add(0);
            } else {
              this.assignNextZooDestination(v);
            }
          }
        }
      } else if (v.mode === 'train_queue') {
        const st = v.targetStation;
        if (!st) {
          this.assignNextZooDestination(v);
        } else {
          const slot = st.queueSlots[Math.min(st.queueSlots.length - 1, Math.max(0, v.trainSlotIdx))];
          const dist = Math.hypot(slot.x - v.x, slot.z - v.z);
          if (dist > 0.3) {
            targetMoveSpeed = v.baseSpeed * 1.15;
            this.steerMove(v, slot.x, slot.z, targetMoveSpeed, dt, false);
          } else {
            const occ = trainQueueOcc[st.id] || (trainQueueOcc[st.id] = new Set());
            if (v.trainSlotIdx < st.queueSlots.length - 1) {
              if (!occ.has(v.trainSlotIdx + 1)) {
                occ.delete(v.trainSlotIdx);
                v.trainSlotIdx += 1;
                occ.add(v.trainSlotIdx);
              }
            } else {
              v.mode = 'train_paying';
              v.payTimer = 0.55;
            }
          }
        }
      } else if (v.mode === 'train_paying') {
        const st = v.targetStation;
        if (!st) {
          this.assignNextZooDestination(v);
        } else {
          const faceBooth = Math.atan2(st.boothPos.x - v.x, st.boothPos.z - v.z);
          const diff = Math.atan2(Math.sin(faceBooth - v.yaw), Math.cos(faceBooth - v.yaw));
          v.yaw += diff * Math.min(1, dt * 8);
          v.payTimer -= dt;
          if (v.payTimer <= 0) {
            // Separate Train Ticket Counter cash ONLY (never mixed with Entry/Viewing/Shop!)
            this.worldState.recordTrainTicketPayment(st.id);
            v.hasPaidTrainTicket = true;
            if (trainQueueOcc[st.id]) trainQueueOcc[st.id].delete(v.trainSlotIdx);
            v.trainSlotIdx = -1;

            const wOcc = trainWaitOcc[st.id] || (trainWaitOcc[st.id] = new Set());
            let wIdx = st.waitSpots.findIndex((_, idx) => !wOcc.has(idx));
            if (wIdx < 0) wIdx = Math.floor(Math.random() * st.waitSpots.length);
            wOcc.add(wIdx);
            v.trainWaitIdx = wIdx;
            v.trainWaitSpot = st.waitSpots[wIdx];
            v.trainWaitPhase = 'to_foot';
            v.mode = 'train_wait_platform';
          }
        }
      } else if (v.mode === 'train_wait_platform') {
        const st = v.targetStation;
        if (!st || !this.trainSystem) {
          this.assignNextZooDestination(v);
        } else if (v.trainWaitPhase === 'to_foot' && st.leftRampFoot) {
          const rf = st.leftRampFoot;
          const dist = Math.hypot(rf.x - v.x, rf.z - v.z);
          if (dist < 0.6) {
            v.trainWaitPhase = 'to_top';
          } else {
            targetMoveSpeed = v.baseSpeed;
            this.steerMove(v, rf.x, rf.z, targetMoveSpeed, dt, false);
          }
        } else if (v.trainWaitPhase === 'to_top' && st.leftRampTop) {
          const rt = st.leftRampTop;
          const dist = Math.hypot(rt.x - v.x, rt.z - v.z);
          if (dist < 0.55) {
            v.trainWaitPhase = 'on_platform';
          } else {
            targetMoveSpeed = v.baseSpeed;
            this.steerMove(v, rt.x, rt.z, targetMoveSpeed, dt, false);
          }
        } else {
          const wp = v.trainWaitSpot || st.platformCenter;
          const dist = Math.hypot(wp.x - v.x, wp.z - v.z);
          if (dist > 0.35) {
            targetMoveSpeed = v.baseSpeed;
            this.steerMove(v, wp.x, wp.z, targetMoveSpeed, dt, false);
          } else {
            // Face the railway track waiting calmly for train arrival
            const faceTrack = Math.atan2(st.trackPos.x - v.x, st.trackPos.z - v.z);
            const diff = Math.atan2(Math.sin(faceTrack - v.yaw), Math.cos(faceTrack - v.yaw));
            v.yaw += diff * Math.min(1, dt * 6);

            // Board ONLY when a train is completely stopped at THIS station with doors open & seats free!
            const train = this.trainSystem.getBoardingTrainAtStation(st.id);
            if (train) {
              const seatRef = this.trainSystem.claimEmptySeat(train, v);
              if (seatRef) {
                if (trainWaitOcc[st.id] && v.trainWaitIdx >= 0) trainWaitOcc[st.id].delete(v.trainWaitIdx);
                v.trainWaitIdx = -1;
                v.trainRef = train;
                v.trainSeatRef = seatRef;
                v.trainBoardedStationId = st.id;
                v.trainWantsExit = false;
                v.mode = 'train_boarding';
              }
            }
          }
        }
      } else if (v.mode === 'train_boarding') {
        const st = v.targetStation;
        const train = v.trainRef;
        if (!st || !train || !v.trainSeatRef || train.state !== 'boarding') {
          // Never enter a moving train! Step back safely onto platform and keep waiting.
          if (v.trainSeatRef && this.trainSystem) this.trainSystem.releaseSeat(v.trainSeatRef);
          v.trainSeatRef = null;
          v.trainRef = null;
          v.trainWaitPhase = 'on_platform';
          v.mode = 'train_wait_platform';
        } else {
          const door = this.trainSystem.getDoorWorldPos(train, v.trainSeatRef.coachIdx, st);
          const dist = Math.hypot(door.x - v.x, door.z - v.z);
          if (dist < 0.72) {
            v.mode = 'train_riding';
            v.trainRideMode = 'calm';
            v.trainReactTimer = 1.0 + Math.random() * 2.0;
            v.happiness = Math.min(100, v.happiness + 8);
          } else {
            targetMoveSpeed = v.baseSpeed * 1.1;
            const dx = door.x - v.x;
            const dz = door.z - v.z;
            const dl = Math.hypot(dx, dz) || 1;
            v.yaw = Math.atan2(dx, dz);
            v.x += (dx / dl) * Math.min(dist, targetMoveSpeed * dt);
            v.z += (dz / dl) * Math.min(dist, targetMoveSpeed * dt);
          }
        }
      } else if (v.mode === 'train_riding') {
        const train = v.trainRef;
        const seatRef = v.trainSeatRef;
        if (!train || !seatRef || !this.trainSystem) {
          v.mode = 'explore_poi';
          this.assignNextZooDestination(v);
        } else {
          const stTransform = this.trainSystem.getSeatWorldTransform(seatRef, this._seatPosTmp);
          v.x = stTransform.x;
          v.rideY = stTransform.y;
          v.z = stTransform.z;

          // Exit naturally when train stops at a different station with doors open!
          if (
            train.state === 'boarding' &&
            train.doorOpen > 0.72 &&
            train.currentStation &&
            train.currentStation.id !== v.trainBoardedStationId
          ) {
            const exitSt = train.currentStation;
            const door = this.trainSystem.getDoorWorldPos(train, seatRef.coachIdx, exitSt);
            this.trainSystem.releaseSeat(seatRef);
            v.trainSeatRef = null;
            v.trainRef = null;
            v.targetStation = exitSt;
            v.x = door.x;
            v.z = door.z;
            v.rideY = 0.42;
            v.trainExitPhase = 'to_top';
            v.mode = 'train_exiting';
            continue;
          }

          // Look toward the closest visible animal enclosure (refreshed on react timer for O(1) smoothness!)
          const nearEnc = v.trainNearEnc;
          let desiredYaw = stTransform.coachYaw + (stTransform.side > 0 ? Math.PI * 0.48 : -Math.PI * 0.48);
          if (nearEnc) {
            desiredYaw = Math.atan2(nearEnc.center.x - v.x, nearEnc.center.z - v.z);
          }
          const dy = Math.atan2(Math.sin(desiredYaw - v.yaw), Math.cos(desiredYaw - v.yaw));
          v.yaw += dy * Math.min(1, dt * 4.5);

          v.trainReactTimer -= dt;
          if (v.trainReactTimer <= 0) {
            const foundEnc = findNearestVisibleEnclosure(v.x, v.z, 54);
            v.trainNearEnc = foundEnc;
            if (foundEnc) {
              const rr = Math.random();
              if (v.isChild && rr < 0.55) v.trainRideMode = 'happy_child';
              else if (!v.isChild && rr < 0.34) {
                v.trainRideMode = 'photo';
                v.photosTaken += 1;
                v.rig.flashMat.opacity = 1.0;
              } else if (rr < 0.62) v.trainRideMode = 'pointing';
              else if (rr < 0.8) v.trainRideMode = 'talking';
              else v.trainRideMode = 'calm';
            } else {
              v.trainRideMode = Math.random() < 0.35 ? 'talking' : 'calm';
            }
            v.trainReactTimer = 1.8 + Math.random() * 2.2;
          }
          v.rig.flashMat.opacity = Math.max(0, v.rig.flashMat.opacity - dt * 4.0);
        }
      } else if (v.mode === 'train_exiting') {
        const st = v.targetStation;
        if (!st) {
          this.assignNextZooDestination(v);
        } else if (v.trainExitPhase === 'to_top' && st.rightRampTop) {
          const rt = st.rightRampTop;
          const dist = Math.hypot(rt.x - v.x, rt.z - v.z);
          if (dist < 0.65) {
            v.trainExitPhase = 'to_exit';
          } else {
            targetMoveSpeed = v.baseSpeed;
            const dx = rt.x - v.x;
            const dz = rt.z - v.z;
            const dl = Math.hypot(dx, dz) || 1;
            v.yaw = Math.atan2(dx, dz);
            v.x += (dx / dl) * Math.min(dist, targetMoveSpeed * dt);
            v.z += (dz / dl) * Math.min(dist, targetMoveSpeed * dt);
          }
        } else {
          const dist = Math.hypot(st.exitSpot.x - v.x, st.exitSpot.z - v.z);
          if (dist < 1.1) {
            v.currNode = this.findNearestNavNode(st.entryNodeHint.x, st.entryNodeHint.z);
            v.targetStation = null;
            v.trainExitPhase = null;
            this.assignNextZooDestination(v);
          } else {
            targetMoveSpeed = v.baseSpeed;
            const dx = st.exitSpot.x - v.x;
            const dz = st.exitSpot.z - v.z;
            const dl = Math.hypot(dx, dz) || 1;
            v.yaw = Math.atan2(dx, dz);
            v.x += (dx / dl) * Math.min(dist, targetMoveSpeed * dt);
            v.z += (dz / dl) * Math.min(dist, targetMoveSpeed * dt);
          }
        }
      } else if (v.mode === 'shop_walk') {
        const shop = v.targetShop;
        if (!shop || !this.worldState.isShopUnlocked(shop.spec.id)) {
          v.targetShop = null;
          this.assignNextZooDestination(v);
        } else if (v.route.length > 0) {
          targetMoveSpeed = v.baseSpeed;
          this.followNavRoute(v, targetMoveSpeed, dt);
        } else {
          const occ = shopOccupied[shop.spec.id] || (shopOccupied[shop.spec.id] = new Set());
          const entry = shop.queueSlots[0];
          const dist = Math.hypot(entry.x - v.x, entry.z - v.z);
          // Turn away gracefully if queue is already full once nearby (eliminates shop doorway mobs!)
          if (dist < 2.8 && occ.has(0)) {
            v.skipKey = `shop:${shop.spec.id}`;
            v.skipTimer = 14;
            v.targetShop = null;
            this.assignNextZooDestination(v);
          } else if (dist > 0.85) {
            targetMoveSpeed = v.baseSpeed;
            const moved = this.steerMove(v, entry.x, entry.z, targetMoveSpeed, dt, true);
            if (moved < targetMoveSpeed * dt * 0.2 && !v._waitingAtCrossing) {
              v.stuckTimer += dt;
              if (v.stuckTimer > 1.8) {
                v.stuckTimer = 0;
                v.skipKey = `shop:${shop.spec.id}`;
                v.skipTimer = 14;
                v.targetShop = null;
                v.currNode = this.findNearestNavNode(v.x, v.z);
                this.assignNextZooDestination(v);
              }
            } else {
              v.stuckTimer = 0;
            }
          } else {
            if (!occ.has(0)) {
              v.mode = 'shop_queue';
              v.shopSlotIdx = 0;
              occ.add(0);
            } else {
              // Shop queue busy -> browse onward
              v.skipKey = `shop:${shop.spec.id}`;
              v.skipTimer = 14;
              v.targetShop = null;
              this.assignNextZooDestination(v);
            }
          }
        }
      } else if (v.mode === 'shop_queue') {
        const shop = v.targetShop;
        if (!shop || !this.worldState.isShopUnlocked(shop.spec.id)) {
          if (shop && shopOccupied[shop.spec.id]) shopOccupied[shop.spec.id].delete(v.shopSlotIdx);
          this.calmVisitor(v);
          v.shopSlotIdx = -1;
          v.targetShop = null;
          this.assignNextZooDestination(v);
        } else {
          const slot = shop.queueSlots[v.shopSlotIdx];
          const dist = Math.hypot(slot.x - v.x, slot.z - v.z);
          const managerHere = this.isManagerAtShop(manager, shop);
          if (dist > 0.28) {
            targetMoveSpeed = v.baseSpeed * 1.15;
            this.steerMove(v, slot.x, slot.z, targetMoveSpeed, dt, false);
          } else {
            const occ = shopOccupied[shop.spec.id] || (shopOccupied[shop.spec.id] = new Set());
            if (v.shopSlotIdx < shop.queueSlots.length - 1) {
              if (!occ.has(v.shopSlotIdx + 1)) {
                occ.delete(v.shopSlotIdx);
                v.shopSlotIdx += 1;
                occ.add(v.shopSlotIdx);
              } else if (!this.tickQueuePatience(v, dt, false, shop.spec.name)) {
                occ.delete(v.shopSlotIdx);
                v.shopSlotIdx = -1;
                v.targetShop = null;
                this.assignNextZooDestination(v);
              }
            } else {
              v.mode = 'shop_paying';
              v.payTimer = 0.55;
            }
          }
          // Even front-row moving/waiting guests turn angry if Organizer stays away too long!
          if (dist <= 0.28 && v.mode === 'shop_queue' && v.shopSlotIdx === shop.queueSlots.length - 1) {
            if (!this.tickQueuePatience(v, dt, managerHere, shop.spec.name)) {
              if (shopOccupied[shop.spec.id]) shopOccupied[shop.spec.id].delete(v.shopSlotIdx);
              v.shopSlotIdx = -1;
              v.targetShop = null;
              this.assignNextZooDestination(v);
            }
          }
        }
      } else if (v.mode === 'shop_paying') {
        const shop = v.targetShop;
        if (!shop || !this.worldState.isShopUnlocked(shop.spec.id)) {
          if (shop && shopOccupied[shop.spec.id]) shopOccupied[shop.spec.id].delete(v.shopSlotIdx);
          this.calmVisitor(v);
          v.shopSlotIdx = -1;
          v.targetShop = null;
          this.assignNextZooDestination(v);
        } else {
          const faceShop = Math.atan2(shop.spec.center.x - v.x, shop.spec.center.z - v.z);
          const diff = Math.atan2(Math.sin(faceShop - v.yaw), Math.cos(faceShop - v.yaw));
          v.yaw += diff * Math.min(1, dt * 8);

          // STRICT RULE: Customer ONLY pays when the Organizer (Manager) is physically at this shop counter!
          const managerHere = this.isManagerAtShop(manager, shop);
          if (!this.tickQueuePatience(v, dt, managerHere, shop.spec.name)) {
            if (shopOccupied[shop.spec.id]) shopOccupied[shop.spec.id].delete(v.shopSlotIdx);
            v.shopSlotIdx = -1;
            v.targetShop = null;
            this.assignNextZooDestination(v);
          } else if (managerHere) {
            v.payTimer -= dt;
            if (v.payTimer <= 0) {
              // Shop purchase money goes strictly into THAT shop's growing 3D cash pile until collected!
              this.worldState.recordShopPurchase(shop.spec.id);
              if (shopOccupied[shop.spec.id]) shopOccupied[shop.spec.id].delete(v.shopSlotIdx);
              this.calmVisitor(v);
              v.shopSlotIdx = -1;
              v.carriedProp = shop.spec.propType;
              v.happiness = Math.min(100, v.happiness + 5);
              v.targetShop = null;
              this.assignNextZooDestination(v);
            }
          }
        }
      } else if (v.mode === 'vc_queue') {
        const enc = v.targetEnclosure;
        const vc = enc?.viewingCounter;
        if (!vc || !this.worldState.isEnclosureUnlocked(enc.id)) {
          if (enc && vcOccupied[enc.id]) vcOccupied[enc.id].delete(v.vcSlotIdx);
          this.calmVisitor(v);
          v.vcSlotIdx = -1;
          this.assignNextZooDestination(v);
        } else {
          const slot = vc.queueSlots[v.vcSlotIdx];
          const dist = Math.hypot(slot.x - v.x, slot.z - v.z);
          if (dist > 0.28) {
            targetMoveSpeed = v.baseSpeed * 1.25;
            this.steerMove(v, slot.x, slot.z, targetMoveSpeed, dt, false);
          } else {
            const occ = vcOccupied[enc.id] || (vcOccupied[enc.id] = new Set());
            if (v.vcSlotIdx < vc.queueSlots.length - 1) {
              if (!occ.has(v.vcSlotIdx + 1)) {
                occ.delete(v.vcSlotIdx);
                v.vcSlotIdx += 1;
                occ.add(v.vcSlotIdx);
              } else {
                const nextS = vc.queueSlots[v.vcSlotIdx + 1];
                const desiredYaw = Math.atan2(nextS.x - v.x, nextS.z - v.z);
                const diff = Math.atan2(Math.sin(desiredYaw - v.yaw), Math.cos(desiredYaw - v.yaw));
                v.yaw += diff * Math.min(1, dt * 7);
                if (!this.tickQueuePatience(v, dt, false, `${enc.shortName || enc.name} Counter`)) {
                  occ.delete(v.vcSlotIdx);
                  v.vcSlotIdx = -1;
                  v.targetEnclosure = null;
                  this.assignNextZooDestination(v);
                }
              }
            } else {
              v.mode = 'vc_paying';
              v.payTimer = 0.45;
            }
          }
        }
      } else if (v.mode === 'vc_paying') {
        const enc = v.targetEnclosure;
        const vc = enc?.viewingCounter;
        if (!vc || !this.worldState.isEnclosureUnlocked(enc.id)) {
          if (enc && vcOccupied[enc.id]) vcOccupied[enc.id].delete(v.vcSlotIdx);
          this.calmVisitor(v);
          v.vcSlotIdx = -1;
          this.assignNextZooDestination(v);
        } else {
          // Face the viewing counter booth
          const faceBooth = Math.atan2(vc.boothPos.x - v.x, vc.boothPos.z - v.z);
          const diff = Math.atan2(Math.sin(faceBooth - v.yaw), Math.cos(faceBooth - v.yaw));
          v.yaw += diff * Math.min(1, dt * 8);

          // STRICT RULE: Customer ONLY pays when the Organizer (Manager) is physically at this cage counter!
          const managerHere = this.isManagerAtCounter(manager, vc);
          if (!this.tickQueuePatience(v, dt, managerHere, `${enc.shortName || enc.name} Counter`)) {
            if (vcOccupied[enc.id]) vcOccupied[enc.id].delete(v.vcSlotIdx);
            v.vcSlotIdx = -1;
            v.targetEnclosure = null;
            this.assignNextZooDestination(v);
          } else if (managerHere) {
            v.payTimer -= dt;
            if (v.payTimer <= 0) {
              // Animal Viewing Fee ONLY paid here, once per animal enclosure, stored in growing 3D cash box!
              if (!v.paidEnclosures.has(enc.id)) {
                this.worldState.recordViewingPayment(enc.id);
                v.paidEnclosures.add(enc.id);
              }
              if (vcOccupied[enc.id]) vcOccupied[enc.id].delete(v.vcSlotIdx);
              this.calmVisitor(v);
              v.vcSlotIdx = -1;

              // Step into a dedicated unoccupied standing spot in the designated viewing area (kids prefer front row!)
              if (!this.assignViewingSpot(v, enc, vcViewOccupied)) {
                this.assignNextZooDestination(v);
              }
            }
          }
        }
      } else if (v.mode === 'vc_walk_in') {
        if (!v.vcViewSpot) {
          this.assignNextZooDestination(v);
        } else {
          const dist = Math.hypot(v.vcViewSpot.x - v.x, v.vcViewSpot.z - v.z);
          if (dist < 0.38 || v.vcStuckTimer > 2.6) {
            v.vcStuckTimer = 0;
            v.mode = 'viewing';
            v.waitTimer = 4.2 + Math.random() * 3.8;
          } else {
            targetMoveSpeed = v.baseSpeed;
            const moved = this.steerMove(v, v.vcViewSpot.x, v.vcViewSpot.z, targetMoveSpeed, dt, true);
            if (moved < targetMoveSpeed * dt * 0.2) v.vcStuckTimer += dt;
            else v.vcStuckTimer = 0;
          }
        }
      } else if (v.mode === 'vc_exit') {
        const enc = v.targetEnclosure;
        const vc = enc?.viewingCounter;
        if (!vc) {
          this.assignNextZooDestination(v);
        } else {
          const dist = Math.hypot(vc.exitGate.x - v.x, vc.exitGate.z - v.z);
          if (dist < 0.85 || v.vcStuckTimer > 2.8) {
            if (vcViewOccupied[enc.id] && v.vcViewSlotIdx >= 0) {
              vcViewOccupied[enc.id].delete(v.vcViewSlotIdx);
            }
            v.vcStuckTimer = 0;
            v.currNode = vc.exitNodeIdx;
            v.vcViewSlotIdx = -1;
            v.vcViewSpot = null;
            this.assignNextZooDestination(v);
          } else {
            targetMoveSpeed = v.baseSpeed;
            const moved = this.steerMove(v, vc.exitGate.x, vc.exitGate.z, targetMoveSpeed, dt, true);
            if (moved < targetMoveSpeed * dt * 0.2) v.vcStuckTimer += dt;
            else v.vcStuckTimer = 0;
          }
        }
      } else if (v.mode === 'leaving') {
        if (v.route.length === 0) {
          // Cross through the dedicated Exit Gate -> Exit Waiting Courtyard -> East Parking aisle
          if (v.exitStep === undefined) v.exitStep = 0;
          if (v.exitStep >= EXIT_WAYPOINTS.length) {
            this.despawnVisitor(v);
            continue;
          }
          const wp = EXIT_WAYPOINTS[v.exitStep];
          const dist = Math.hypot(wp.x - v.x, wp.z - v.z);
          if (v.x >= 42.6 && v.x <= 48.4 && v.z < -75.8) {
            v._passedExitGate = true;
          }
          if (v.exitStep === 0 && !v._passedExitGate) {
            // Walk straight through the dedicated Exit Gate portal (45.5, -75.5 -> 45.5, -76.5) before advancing!
            targetMoveSpeed = v.baseSpeed * 0.9;
            this.steerMove(v, wp.x, wp.z, targetMoveSpeed, dt, true);
          } else if (dist < 1.15) {
            v.exitStep += 1;
            // Some guests pause briefly in the outer courtyard looking around before heading to parking
            if (v.exitStep === 2 && !v.exitPaused && Math.random() < 0.28) {
              v.exitPaused = true;
              v.waitTimer = 1.6 + Math.random() * 1.4;
            }
          } else if (v.waitTimer > 0 && v.exitStep === 2) {
            v.waitTimer -= dt;
            v.lookYaw = Math.sin(frameNow * 0.002 + v.idlePhase) * 0.55;
          } else {
            targetMoveSpeed = v.exitStep === 1 ? v.baseSpeed * 0.88 : v.baseSpeed;
            this.steerMove(v, wp.x, wp.z, targetMoveSpeed, dt, true);
          }
        } else {
          targetMoveSpeed = v.baseSpeed;
          this.followNavRoute(v, targetMoveSpeed, dt);
        }
      } else if (
        v.mode === 'explore' ||
        v.mode === 'explore_food' ||
        v.mode === 'explore_poi' ||
        v.mode === 'explore_bench'
      ) {
        if (v.route.length === 0) {
          if (v.mode === 'explore_bench' && v.benchIdx >= 0) {
            const bench = BENCH_SPOTS[v.benchIdx];
            const dist = Math.hypot(bench.x - v.x, bench.z - v.z);
            if (dist > 0.38) {
              targetMoveSpeed = v.baseSpeed * 0.8;
              const moved = this.steerMove(v, bench.x, bench.z, targetMoveSpeed, dt, false);
              if (moved < targetMoveSpeed * dt * 0.2) {
                v.stuckTimer += dt;
                if (v.stuckTimer > 1.8) {
                  this.occupiedBenches.delete(v.benchIdx);
                  v.benchIdx = -1;
                  v.stuckTimer = 0;
                  v.currNode = this.findNearestNavNode(v.x, v.z);
                  this.assignNextZooDestination(v);
                }
              } else {
                v.stuckTimer = 0;
              }
            } else {
              v.stuckTimer = 0;
              v.mode = 'sitting';
              v.waitTimer = 6.5 + Math.random() * 6.5;
              v.x = bench.x;
              v.z = bench.z;
              v.yaw = bench.ry;
            }
          } else if (v.mode === 'explore' && v.targetEnclosure) {
            v.isRunning = false;
            const enc = v.targetEnclosure;
            const vc = enc.viewingCounter;
            if (vc && !v.paidEnclosures.has(enc.id)) {
              const occ = vcOccupied[enc.id] || (vcOccupied[enc.id] = new Set());
              if (!occ.has(0)) {
                v.mode = 'vc_queue';
                v.vcSlotIdx = 0;
                occ.add(0);
              } else {
                // Queue entry busy -> skip watching this animal and continue exploring zoo
                v.skipKey = `enc:${enc.id}`;
                v.skipTimer = 14;
                v.targetEnclosure = null;
                this.assignNextZooDestination(v);
              }
            } else if (!this.assignViewingSpot(v, enc, vcViewOccupied)) {
              this.assignNextZooDestination(v);
            }
          } else if (v.mode === 'explore_food') {
            // Visitors relax at the Food Court picnic area; no money generated outside Ticket Counter!
            v.mode = 'viewing';
            v.waitTimer = 4.5 + Math.random() * 3.0;
          } else {
            // Only pause briefly on the road if NOT in a car lane AND not already crowded with idle guests!
            const stopLane = getRoadLaneInfo(v.x, v.z);
            if ((stopLane && stopLane.isVehicleRoad && stopLane.inCarLane) || this.countNearbyIdleVisitors(v, 3.2) >= 2) {
              this.assignNextZooDestination(v);
              continue;
            }
            // Check if another visitor is nearby to chat with, or check phone
            const partner = this.findNearbyIdlePartner(v);
            if (partner) {
              v.mode = 'talking';
              v.talkPartner = partner;
              v.waitTimer = 2.6 + Math.random() * 2.0;
              partner.mode = 'talking';
              partner.talkPartner = v;
              partner.waitTimer = v.waitTimer;
            } else if (!v.isChild && Math.random() < 0.25) {
              v.mode = 'phone';
              v.waitTimer = 2.4 + Math.random() * 2.2;
            } else {
              v.mode = 'viewing';
              v.waitTimer = 2.0 + Math.random() * 2.0;
            }
          }
        } else {
          targetMoveSpeed = v.isRunning ? v.baseSpeed * 1.65 : v.baseSpeed;
          this.followNavRoute(v, targetMoveSpeed, dt);
        }
      } else if (v.mode === 'viewing') {
        this.faceEnclosure(v, dt);
        v.waitTimer -= dt;

        // Rich Rabbit Enclosure & Parent-Child Reactions!
        if (v.targetEnclosure) {
          if (v.isChild && v.waitTimer < 4.4 && Math.random() < 0.16) {
            // Check if a nearby adult is watching so child can excitedly point/interact with parent!
            const nearbyAdult = this.findNearbyParent(v);
            if (nearbyAdult && Math.random() < 0.5) {
              v.mode = 'talking';
              v.talkPartner = nearbyAdult;
              v.waitTimer = 2.6;
              nearbyAdult.mode = 'talking';
              nearbyAdult.talkPartner = v;
              nearbyAdult.waitTimer = 2.6;
            } else {
              v.mode = 'happy_child';
              v.waitTimer = 2.6;
            }
            v.happiness = Math.min(100, v.happiness + 4);
          } else if (!v.isChild && v.waitTimer < 3.8 && v.waitTimer > 2.4 && Math.random() < 0.08) {
            v.mode = 'pointing';
            v.waitTimer = 2.0;
          } else if (!v.isChild && v.waitTimer < 2.4 && v.waitTimer > 1.2 && Math.random() < (v.personality === 'photographer' ? 0.24 : 0.12)) {
            v.mode = 'photo';
            v.waitTimer = 1.4;
            v.photosTaken += 1;
            v.rig.flashMat.opacity = 1.0;
          }
        }

        if (v.waitTimer <= 0) {
          this.finishPostViewing(v);
        }
      } else if (v.mode === 'pointing') {
        this.faceEnclosure(v, dt);
        v.waitTimer -= dt;
        if (v.waitTimer <= 0) {
          if (Math.random() < 0.5) {
            v.mode = 'photo';
            v.waitTimer = 1.3;
            v.photosTaken += 1;
            v.rig.flashMat.opacity = 1.0;
          } else {
            this.finishPostViewing(v);
          }
        }
      } else if (v.mode === 'photo') {
        this.faceEnclosure(v, dt);
        v.waitTimer -= dt;
        v.rig.flashMat.opacity = Math.max(0, v.rig.flashMat.opacity - dt * 4.5);
        if (v.waitTimer <= 0) {
          v.rig.flashMat.opacity = 0;
          this.finishPostViewing(v);
        }
      } else if (v.mode === 'happy_child') {
        this.faceEnclosure(v, dt);
        v.waitTimer -= dt;
        if (v.waitTimer <= 0) {
          this.finishPostViewing(v);
        }
      } else if (v.mode === 'phone') {
        v.waitTimer -= dt;
        if (v.waitTimer <= 0) {
          this.assignNextZooDestination(v);
        }
      } else if (v.mode === 'talking') {
        if (v.talkPartner) {
          const faceYaw = Math.atan2(v.talkPartner.x - v.x, v.talkPartner.z - v.z);
          const diff = Math.atan2(Math.sin(faceYaw - v.yaw), Math.cos(faceYaw - v.yaw));
          v.yaw += diff * Math.min(1, dt * 6);
        }
        v.waitTimer -= dt;
        if (v.waitTimer <= 0) {
          v.talkPartner = null;
          this.finishPostViewing(v);
        }
      } else if (v.mode === 'sitting') {
        v.waitTimer -= dt;
        if (v.waitTimer <= 0) {
          if (v.benchIdx >= 0) {
            this.occupiedBenches.delete(v.benchIdx);
            v.benchIdx = -1;
          }
          // Step slightly forward off bench before walking
          v.x += Math.sin(v.yaw) * 0.65;
          v.z += Math.cos(v.yaw) * 0.65;
          this.assignNextZooDestination(v);
        }
      }

      // Record intended move speed; actual animated speed & stuckTimer are computed AFTER crowd separation + clamps!
      v._targetMoveSpeed = targetMoveSpeed;
    }

    // O(N) Spatial Hash Hard Separation (reuses array buffer to avoid GC stutter!)
    const crowdActors = this._crowdActors;
    crowdActors.length = 0;
    if (manager) crowdActors.push(manager);
    for (let i = 0; i < this.visitors.length; i++) crowdActors.push(this.visitors[i]);
    this.collisionWorld.resolveDynamicCrowd(crowdActors, 0.36);

    // HARD containment clamp AFTER crowd separation so NO customer ever steps onto grass/flowers, Car Shop ramp,
    // Car Road Space (outside destination approach), or south past the locked fence!
    const enforceMaxZ = !this.worldState.isTier1Complete();
    const maxNorthZ = TIER_1_FENCE_Z - 0.58;
    for (let i = 0; i < this.visitors.length; i++) {
      const v = this.visitors[i];
      // Track exact moment a newly paid customer enters the zoo south of the Entrance Lodge
      if (!v._insideZoo && v.mode !== 'parking' && v.mode !== 'queue' && v.mode !== 'paying' && v.z >= -73.8) {
        v._insideZoo = true;
      }
      // STRICT ONE-WAY GATE RULE: Customers inside the zoo can ONLY exit through the dedicated Exit Gate (x: 42.6..48.4, z: -75.5)!
      if (v._insideZoo && v.mode !== 'train_riding' && !v._passedExitGate) {
        const inExitPortal = v.x >= 42.6 && v.x <= 48.4;
        if (v.mode !== 'leaving' && v.z < -74.6) {
          v.z = -74.6;
        } else if (v.mode === 'leaving' && !inExitPortal && v.z < -74.6) {
          v.z = -74.6;
          if (!v.route || v.route.length === 0) {
            v.currNode = this.findNearestNavNode(v.x, v.z);
            v.route = this.safePath(v.currNode, this.nav.pois.exitGate);
          }
        } else if (v.mode === 'leaving' && inExitPortal && v.z < -75.8) {
          v._passedExitGate = true;
        }
      }
      if (enforceMaxZ && v.mode !== 'train_riding' && v.mode !== 'leaving' && v.z > maxNorthZ) {
        v.z = maxNorthZ;
        if (v.mode === 'explore_poi' || v.mode === 'explore') {
          v.route = [];
          this.assignNextZooDestination(v);
        }
      }

      const skipPaved =
        v.mode === 'train_riding' ||
        v.mode === 'train_boarding' ||
        v.mode === 'train_exiting' ||
        v.mode === 'train_wait_platform' ||
        v.mode === 'sitting' ||
        (v.mode === 'explore_bench' && v.route.length === 0) ||
        v.mode === 'parking' ||
        v.mode === 'queue' ||
        v.mode === 'paying' ||
        v.mode === 'vc_queue' ||
        v.mode === 'vc_paying' ||
        v.mode === 'shop_queue' ||
        v.mode === 'shop_paying' ||
        v.mode === 'viewing' ||
        v.mode === 'photo' ||
        v.mode === 'pointing' ||
        v.mode === 'happy_child';
      if (skipPaved) continue;

      if (v.x < -2.6 && v.x > -12.8 && v.z > -70.6 && v.z < -62.2) {
        v.x = -2.6;
      }

      const grassOut = distToPavedWalkways(v.x, v.z);
      if (grassOut > 0.02) {
        const rp = nearestRoadPoint(v.x, v.z);
        if (rp && rp.dist > 0.01) {
          const safeHalf = Math.max(0.5, rp.hw - 0.35);
          const clampDist = Math.min(rp.dist, safeHalf);
          v.x = rp.x + ((v.x - rp.x) / rp.dist) * clampDist;
          v.z = rp.z + ((v.z - rp.z) / rp.dist) * clampDist;
        }
      }

      if (v.mode === 'walking' || v.mode === 'idle' || v.mode === 'explore' || v.mode === 'explore_poi' || v.mode === 'leaving') {
        let inPlaza = false;
        for (let p = 0; p < PLAZA_SPOTS.length; p++) {
          const pl = PLAZA_SPOTS[p];
          if (Math.hypot(v.x - pl.x, v.z - pl.z) < pl.r + 0.5) {
            inPlaza = true;
            break;
          }
        }
        // Never snap a yielding pedestrian straight back in front of the Money Car bumper!
        const nearVan = this.vanObstacle && Math.hypot(v.x - this.vanObstacle.x, v.z - this.vanObstacle.z) < 5.5;
        if (!inPlaza && !nearVan) {
          const lane = getRoadLaneInfo(v.x, v.z);
          if (lane && lane.isVehicleRoad && lane.signedLat > lane.dividerOffset - 0.25) {
            const outerWalk = -(lane.hw - 0.42);
            const innerWalk = lane.dividerOffset - 0.38;
            const frac = v.walkLaneFrac ?? 0.5;
            const targetLat = outerWalk + (innerWalk - outerWalk) * frac;
            const shift = lane.signedLat - targetLat;
            const nx = v.x - lane.nx * shift;
            const nz = v.z - lane.nz * shift;
            if (distToPavedWalkways(nx, nz) <= 0.04) {
              v.x = nx;
              v.z = nz;
            }
          }
        }
      }
    }
    if (enforceMaxZ && manager && manager.z > maxNorthZ) {
      manager.z = maxNorthZ;
    }

    // Distance-LOD skeletal animation: moving roots update EVERY frame (butter smooth!),
    // distant joint posing updates every 2nd/4th frame to slash CPU from 11ms -> ~2ms!
    for (let i = 0; i < this.visitors.length; i++) {
      const v = this.visitors[i];
      const onTrainFlow =
        v.mode === 'train_riding' ||
        v.mode === 'train_boarding' ||
        v.mode === 'train_exiting' ||
        v.mode === 'train_wait_platform' ||
        v.mode === 'train_queue' ||
        v.mode === 'train_paying';
      if (v.mode !== 'sitting' && !onTrainFlow && v._targetMoveSpeed > 0.05 && !v._didSteer) {
        const res = this.collisionWorld.resolveStatic(v.x, v.z, v.colliderRadius, {
          ignoreQueueRails: v.mode === 'vc_queue' || v.mode === 'vc_paying',
          ignoreBenchIdx: v.mode === 'explore_bench' ? v.benchIdx : undefined
        });
        v.x = res.x;
        v.z = res.z;
      }

      // Compute TRUE net displacement AFTER steerMove + resolveDynamicCrowd + post-clamp + resolveStatic!
      // Mathematically guarantees ZERO visitors can ever walk in place (treadmill) or miss stuck recovery!
      const _tSpeed = v._targetMoveSpeed || 0;
      const _netMoved = Math.hypot(v.x - (v._prevTickX ?? v.x), v.z - (v._prevTickZ ?? v.z));
      const _trueDispSpeed = v._didSteer ? Math.min(_tSpeed, _netMoved / Math.max(dt, 0.001)) : _tSpeed;
      v.currentSpeed = damp(v.currentSpeed, _trueDispSpeed, 12.5, dt);

      // True net-progress anchor check AFTER crowd separation + clamps:
      // Catches BOTH dead-stop blocks AND tight 0.5m circular orbits around junction nodes!
      if (v._didSteer && _tSpeed > 0.5 && !v._waitingAtCrossing && v.mode !== 'queue' && v.mode !== 'paying' && v.mode !== 'vc_queue' && v.mode !== 'vc_paying' && v.mode !== 'shop_queue' && v.mode !== 'shop_paying') {
        if (v._progX === undefined) {
          v._progX = v.x;
          v._progZ = v.z;
          v._progSecs = 0;
        }
        if (Math.hypot(v.x - v._progX, v.z - v._progZ) > 0.85) {
          v._progX = v.x;
          v._progZ = v.z;
          v._progSecs = 0;
        } else {
          v._progSecs = (v._progSecs || 0) + dt;
          if (v._progSecs > 2.0) {
            v._progX = v.x;
            v._progZ = v.z;
            v._progSecs = 0;
            v.stuckTimer = 0;
            if (v.mode === 'leaving') {
              // Never cancel a departing customer's exit — keep routing cleanly to the Exit Gate!
              if (v._passedExitGate) {
                v.exitStep = Math.min(EXIT_WAYPOINTS.length, (v.exitStep || 0) + 1);
              } else {
                v.currNode = this.findNearestNavNode(v.x, v.z);
                v.route = this.safePath(v.currNode, this.nav.pois.exitGate);
                v.exitStep = 0;
              }
            } else if (v.route && v.route.length > 0) {
              const skippedNode = v.route.shift();
              v.currNode = skippedNode;
              // If still left with no route on a bench/shop approach, calmly pick a fresh destination
              if (v.route.length === 0 && (v.mode === 'explore_bench' || v.mode === 'explore_poi')) {
                if (v.benchIdx >= 0) {
                  this.occupiedBenches.delete(v.benchIdx);
                  v.benchIdx = -1;
                }
                v.currNode = this.findNearestNavNode(v.x, v.z);
                this.assignNextZooDestination(v);
              }
            } else {
              if (v.benchIdx >= 0) {
                this.occupiedBenches.delete(v.benchIdx);
                v.benchIdx = -1;
              }
              if (v.targetShop) {
                v.skipKey = `shop:${v.targetShop.spec.id}`;
                v.skipTimer = 14;
                v.targetShop = null;
              }
              v.currNode = this.findNearestNavNode(v.x, v.z);
              this.assignNextZooDestination(v);
            }
          }
        }
      } else {
        v._progX = v.x;
        v._progZ = v.z;
        v._progSecs = 0;
      }

      const d2 = (v.x - focusX) * (v.x - focusX) + (v.z - focusZ) * (v.z - focusZ);
      const isRiding = v.mode === 'train_riding';
      if (!isRiding && d2 > 7225 && ((this._frameTick + i) & 3) !== 0) {
        // >85m away: update world root position smoothly every frame, skip heavy 30-joint trig
        const surfY = getTrainStationSurfaceY(v.x, v.z);
        v.rig.root.position.set(v.x, surfY !== null ? surfY : Math.max(0.05, getTerrainHeight(v.x, v.z)), v.z);
        v.rig.root.rotation.y = v.yaw;
      } else if (!isRiding && d2 > 1764 && ((this._frameTick + i) & 1) !== 0) {
        // 42m–85m away: update root every frame, animate joints at 30 Hz
        const surfY = getTrainStationSurfaceY(v.x, v.z);
        v.rig.root.position.set(v.x, surfY !== null ? surfY : Math.max(0.05, getTerrainHeight(v.x, v.z)), v.z);
        v.rig.root.rotation.y = v.yaw;
      } else {
        this.animateHuman(v, dt, frameNow);
      }
    }
  }

  finishPostViewing(v) {
    if (v.targetEnclosure?.viewingCounter && v.vcViewSpot) {
      v.vcStuckTimer = 0;
      v.mode = 'vc_exit';
    } else {
      this.assignNextZooDestination(v);
    }
  }

  countNearbyIdleVisitors(v, radius = 3.2) {
    let n = 0;
    const cs = this.collisionWorld.cellSize;
    const cx = Math.floor(v.x / cs);
    const cz = Math.floor(v.z / cs);
    const r2 = radius * radius;
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = -1; gz <= 1; gz++) {
        const bucket = this.collisionWorld.grid.get(((cx + gx + 512) << 12) | (cz + gz + 512));
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const other = bucket[k];
          if (other === v) continue;
          if (other.mode !== 'talking' && other.mode !== 'phone' && other.mode !== 'viewing') continue;
          const dx = other.x - v.x;
          const dz = other.z - v.z;
          if (dx * dx + dz * dz < r2) n++;
        }
      }
    }
    return n;
  }

  findNearbyIdlePartner(v) {
    const cs = this.collisionWorld.cellSize;
    const cx = Math.floor(v.x / cs);
    const cz = Math.floor(v.z / cs);
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = -1; gz <= 1; gz++) {
        const bucket = this.collisionWorld.grid.get(((cx + gx + 512) << 12) | (cz + gz + 512));
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const other = bucket[k];
          if (other === v || other.mode !== 'viewing') continue;
          const d = Math.hypot(other.x - v.x, other.z - v.z);
          if (d > 0.7 && d < 2.2) return other;
        }
      }
    }
    return null;
  }

  findNearbyParent(child) {
    const cs = this.collisionWorld.cellSize;
    const cx = Math.floor(child.x / cs);
    const cz = Math.floor(child.z / cs);
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = -1; gz <= 1; gz++) {
        const bucket = this.collisionWorld.grid.get(((cx + gx + 512) << 12) | (cz + gz + 512));
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const other = bucket[k];
          if (other === child || other.isChild || other.mode !== 'viewing') continue;
          const d = Math.hypot(other.x - child.x, other.z - child.z);
          if (d > 0.5 && d < 2.8) return other;
        }
      }
    }
    return null;
  }

  findNearestVisitor(x, z, maxDist = 2.8) {
    let best = null;
    let bestD = maxDist;
    for (const v of this.visitors) {
      if (v.mode === 'queue' || v.mode === 'paying' || v.mode === 'sitting') continue;
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  greetVisitor(v, managerX, managerZ) {
    if (!v) return;
    v.yaw = Math.atan2(managerX - v.x, managerZ - v.z);
    v.mode = v.isChild ? 'happy_child' : 'talking';
    v.talkPartner = { x: managerX, z: managerZ };
    v.waitTimer = 2.4;
    v.happiness = Math.min(100, v.happiness + 6);
  }

  followNavRoute(v, speed, dt) {
    const nextNodeIdx = v.route[0];
    const node = this.nav.nodes[nextNodeIdx];
    let tgtX = node.x;
    let tgtZ = node.z;
    const nLane = getRoadLaneInfo(node.x, node.z);
    const nearExitGate = v.mode === 'leaving' && Math.hypot(node.x - 45.5, node.z - (-75.5)) < 14;
    if (nLane && nLane.isVehicleRoad && v.route.length > 1 && !nearExitGate) {
      const outerWalk = -(nLane.hw - 0.46);
      const innerWalk = nLane.dividerOffset - 0.42;
      const frac = v.walkLaneFrac ?? 0.5;
      const targetLat = outerWalk + (innerWalk - outerWalk) * frac;
      const candX = nLane.cx + nLane.nx * targetLat;
      const candZ = nLane.cz + nLane.nz * targetLat;
      if (distToPavedWalkways(candX, candZ) <= 0.05) {
        tgtX = candX;
        tgtZ = candZ;
      }
    }
    // Smooth corner-cutting arrival radius prevents orbiting around shifted junction nodes!
    const dist = Math.hypot(tgtX - v.x, tgtZ - v.z);
    const arriveR = v.route.length > 1 ? 1.85 : 1.25;
    if (dist < arriveR) {
      v.currNode = nextNodeIdx;
      v.route.shift();
      v.stuckTimer = 0;
    } else {
      const moved = this.steerMove(v, tgtX, tgtZ, speed, dt, true);
      if (v._waitingAtCrossing) {
        // Patiently waiting at a closed railroad crossing gate — never reroute or count as stuck!
        v.stuckTimer = 0;
        return;
      }
      if (moved < speed * dt * 0.25) {
        v.stuckTimer += dt;
        if (v.stuckTimer > 1.05) {
          if (v.route.length === 1 && dist < 3.4) {
            // Reached vicinity of final node — complete segment cleanly instead of walking in place!
            v.currNode = nextNodeIdx;
            v.route.shift();
            v.stuckTimer = 0;
          } else if (v.route.length > 1 && v.stuckTimer < 2.1) {
            // Automatically reroute around blocked/congested corridor!
            const goalIdx = v.route[v.route.length - 1];
            const alt = this.safePath(v.currNode, goalIdx, nextNodeIdx);
            if (alt.length > 0 && alt[0] !== nextNodeIdx) {
              v.route = alt;
            } else {
              v.currNode = nextNodeIdx;
              v.route.shift();
            }
          } else {
            // Hard recovery: resnap to closest paved road node & pick a fresh destination so nobody ever stalls!
            if (v.benchIdx >= 0) {
              this.occupiedBenches.delete(v.benchIdx);
              v.benchIdx = -1;
            }
            v.currNode = this.findNearestNavNode(v.x, v.z);
            v.stuckTimer = 0;
            if (v.mode === 'leaving') {
              v.route = this.safePath(v.currNode, this.nav.pois.exitGate);
              v.exitStep = 0;
            } else {
              v.route = [];
              this.assignNextZooDestination(v);
            }
          }
        }
      } else {
        v.stuckTimer = 0;
      }
    }
  }

  steerMove(v, tx, tz, speed, dt, avoidObstacles = true) {
    v._didSteer = true;
    v._waitingAtCrossing = false;
    const dx = tx - v.x;
    const dz = tz - v.z;
    const dist = Math.hypot(dx, dz) || 1;
    let vx = (dx / dist) * speed;
    let vz = (dz / dist) * speed;

    if (avoidObstacles) {
      // Fast spatial-hash neighbor avoidance (O(1) local cells instead of O(N^2))
      const cs = this.collisionWorld.cellSize;
      const cx = Math.floor(v.x / cs);
      const cz = Math.floor(v.z / cs);
      for (let gx = -1; gx <= 1; gx++) {
        for (let gz = -1; gz <= 1; gz++) {
          const bucket = this.collisionWorld.grid.get(((cx + gx + 512) << 12) | (cz + gz + 512));
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const other = bucket[k];
            if (other === v) continue;
            const ox = v.x - other.x;
            const oz = v.z - other.z;
            const d2 = ox * ox + oz * oz;
            const minSep = 0.96;
            if (d2 > 0.0001 && d2 < minSep * minSep) {
              const d = Math.sqrt(d2);
              // Soft lateral separation + keep-right passing bias for head-on walkers (prevents nose-to-nose standoffs!)
              const push = ((minSep - d) / minSep) * 1.15;
              vx += (ox / d) * push;
              vz += (oz / d) * push;
              const invDist = 1 / dist;
              const gdx = dx * invDist;
              const gdz = dz * invDist;
              const ahead = (-ox * gdx + -oz * gdz) / d;
              if (ahead > 0.45) {
                const pass = ((minSep - d) / minSep) * 1.35;
                vx += -gdz * pass;
                vz += gdx * pass;
              }
            }
          }
        }
      }
      // Guarantee goal direction stays forward-positive even in busy junctions!
      const goalDirX = dx / dist;
      const goalDirZ = dz / dist;
      const fwdProj = vx * goalDirX + vz * goalDirZ;
      if (fwdProj < speed * 0.35) {
        const boost = speed * 0.35 - fwdProj;
        vx += goalDirX * boost;
        vz += goalDirZ * boost;
      }
      // Proactive natural steering around the Money Collector Vehicle (uses open gaps behind/front/sides!)
      if (this.vanObstacle) {
        const vo = this.vanObstacle;
        const vdx = v.x - vo.x;
        const vdz = v.z - vo.z;
        if (vdx * vdx + vdz * vdz < 56) {
          const fx = Math.sin(vo.yaw), fz = Math.cos(vo.yaw);
          const rx = Math.cos(vo.yaw), rz = -Math.sin(vo.yaw);
          const fwd = vdx * fx + vdz * fz;
          const lat = vdx * rx + vdz * rz;
          if (fwd > -3.4 && fwd < 6.4 && Math.abs(lat) < 2.25) {
            const sideDir = lat >= 0 ? 1 : -1;
            const push = (2.25 - Math.abs(lat)) * 2.1;
            vx += rx * sideDir * push;
            vz += rz * sideDir * push;
          }
        }
      }
      // Keep walking visitors in their dedicated Customer Walking Space (-norm side of yellow road divider line!)
      if (dist > 3.5 && v.mode !== 'vc_queue' && v.mode !== 'shop_queue' && v.mode !== 'explore_bench' && v.mode !== 'sitting') {
        const lane = getRoadLaneInfo(v.x, v.z);
        if (lane && lane.isVehicleRoad && lane.signedLat > lane.dividerOffset - 0.28) {
          const outerWalk = -(lane.hw - 0.45);
          const innerWalk = lane.dividerOffset - 0.42;
          const frac = v.walkLaneFrac ?? 0.5;
          const walkTargetLat = outerWalk + (innerWalk - outerWalk) * frac;
          const errLat = lane.signedLat - walkTargetLat;
          const push = Math.min(2.2, errLat * 1.45);
          const testX = v.x - lane.nx * Math.min(0.45, push * dt);
          const testZ = v.z - lane.nz * Math.min(0.45, push * dt);
          if (distToPavedWalkways(testX, testZ) <= 0.06) {
            vx -= lane.nx * push;
            vz -= lane.nz * push;
          }
        }
      }
    }

    const desiredYaw = Math.atan2(vx, vz);
    const diff = Math.atan2(Math.sin(desiredYaw - v.yaw), Math.cos(desiredYaw - v.yaw));
    // Natural head-leads-body turn anticipation
    v.turnLead = THREE.MathUtils.clamp(diff * 0.45, -0.35, 0.35);
    v.yaw += diff * Math.min(1, dt * (v.isChild ? 9.4 : 8.2));

    const actualSpeed = Math.min(speed * 1.12, Math.hypot(vx, vz));
    const prevX = v.x;
    const prevZ = v.z;
    let nextX = v.x + Math.sin(v.yaw) * actualSpeed * dt;
    let nextZ = v.z + Math.cos(v.yaw) * actualSpeed * dt;

    // Prevent stepping off paved roads/aprons onto grass lawns or the Car Shop tarmac ramp while walking
    // (final 2.5m approach to a bench lets the visitor step cleanly onto the bench plinth!)
    const isFinalBenchApproach = v.mode === 'explore_bench' && v.route.length === 0;
    if (!isFinalBenchApproach && v.mode !== 'sitting') {
      if (nextX < -2.6 && nextX > -12.8 && nextZ > -70.6 && nextZ < -62.2) {
        nextX = -2.6;
      }
      const grassOut = distToPavedWalkways(nextX, nextZ);
      if (grassOut > 0.03) {
        const rp = nearestRoadPoint(nextX, nextZ);
        if (rp && rp.dist > 0.01) {
          const safeHalf = Math.max(0.5, rp.hw - 0.32);
          const clampDist = Math.min(rp.dist, safeHalf);
          nextX = rp.x + ((nextX - rp.x) / rp.dist) * clampDist;
          nextZ = rp.z + ((nextZ - rp.z) / rp.dist) * clampDist;
        }
      }
    }

    const resolved = this.collisionWorld.resolveStatic(nextX, nextZ, v.colliderRadius, {
      ignoreQueueRails: v.mode === 'vc_queue' || v.mode === 'vc_paying',
      ignoreBenchIdx: v.mode === 'explore_bench' ? v.benchIdx : undefined
    });

    // Respect closed railroad crossing boom gates!
    if (this.trainSystem) {
      const gateBlock = this.trainSystem.checkCrossingBlock(v.x, v.z, resolved.x, resolved.z, v.colliderRadius);
      if (gateBlock) {
        v._waitingAtCrossing = true;
        v.currentSpeed = 0;
        const lookYaw = Math.atan2(gateBlock.lookX - v.x, gateBlock.lookZ - v.z);
        const lDiff = Math.atan2(Math.sin(lookYaw - v.yaw), Math.cos(lookYaw - v.yaw));
        v.yaw += lDiff * Math.min(1, dt * 6);
        return 0;
      }
    }

    // Hard boundary containment: customers NEVER enter locked expansion zones!
    if (this.expansionBounds && v.mode !== 'leaving' && this.expansionBounds.isBlockedTransition(v.x, v.z, resolved.x, resolved.z)) {
      v.currentSpeed = 0;
      v.route = [];
      if (v.mode !== 'train_riding' && v.mode !== 'queue' && v.mode !== 'paying') {
        this.assignNextZooDestination(v);
      }
      return 0;
    }

    // Strict one-way north gate containment: customers can ONLY exit via the dedicated Exit Gate (x: 42.6..48.4, z: -75.5)!
    if (v._insideZoo && v.mode !== 'train_riding' && !v._passedExitGate && resolved.z < -74.6) {
      const inExitPortal = v.mode === 'leaving' && resolved.x >= 42.6 && resolved.x <= 48.4;
      if (!inExitPortal) {
        resolved.z = -74.6;
      } else if (resolved.z < -75.8) {
        v._passedExitGate = true;
      }
    }

    v.x = resolved.x;
    v.z = resolved.z;
    return Math.hypot(v.x - prevX, v.z - prevZ);
  }

  animateHuman(v, dt, now = performance.now()) {
    const r = v.rig;

    // Update smooth pose blend weights (zero abrupt snaps!)
    const isRiding = v.mode === 'train_riding';
    const isMoving = !isRiding && v.currentSpeed > 0.12;
    v.moveBlend = damp(v.moveBlend, isMoving ? Math.min(1, v.currentSpeed / v.baseSpeed) : 0, 10, dt);
    v.runBlend = damp(v.runBlend, isMoving && v.isRunning ? 1 : 0, 8, dt);
    v.sitBlend = damp(v.sitBlend, v.mode === 'sitting' || isRiding ? 1 : 0, isRiding ? 14 : 6, dt);
    v.phoneBlend = damp(v.phoneBlend, v.mode === 'phone' || (v.mode === 'queue' && v.phoneBlend > 0.2) ? 1 : 0, 6, dt);
    v.photoBlend = damp(v.photoBlend, v.mode === 'photo' || (isRiding && v.trainRideMode === 'photo') ? 1 : 0, 9, dt);
    v.pointBlend = damp(v.pointBlend, v.mode === 'pointing' || (isRiding && v.trainRideMode === 'pointing') ? 1 : 0, 8, dt);
    v.talkBlend = damp(v.talkBlend, v.mode === 'talking' || (isRiding && v.trainRideMode === 'talking') ? 1 : 0, 7, dt);
    v.happyBlend = damp(v.happyBlend, v.mode === 'happy_child' || (isRiding && v.trainRideMode === 'happy_child') ? 1 : 0, 9, dt);

    // Handheld & Purchased Shop Props Visibility
    r.phone.visible = v.phoneBlend > 0.25;
    r.camGrp.visible = v.photoBlend > 0.25;
    const hideProp = v.photoBlend > 0.25 || v.pointBlend > 0.25;
    r.carryBag.visible = !hideProp && v.carriedProp === 'bag';
    r.carryCup.visible = !hideProp && v.carriedProp === 'cup';
    r.carryCone.visible = !hideProp && v.carriedProp === 'icecream';
    r.carrySnack.visible = !hideProp && v.carriedProp === 'snack';

    // Ground height calibration (station decks/ramps/plazas exact, stone walkways +0.05, train seats match coach!)
    const surfY = isRiding ? null : getTrainStationSurfaceY(v.x, v.z);
    const groundY = isRiding
      ? v.rideY
      : surfY !== null
        ? surfY
        : Math.max(0.05, getTerrainHeight(v.x, v.z));
    r.root.position.set(v.x, groundY, v.z);
    r.root.rotation.y = v.yaw;

    // Synchronize stride phase directly to actual ground speed -> zero foot sliding!
    // Children take slightly quicker, livelier steps than adults.
    if (isMoving) {
      const childCadence = v.isChild ? 1.14 : 1.0;
      v.walkPhase += dt * (v.currentSpeed / r.heightScale) * 4.55 * childCadence;
    }

    // Natural smooth blinking (randomized intervals, zero robotic unison!)
    if (r.eyelids && r.eyelids.length === 2) {
      if (v.blinkDur > 0) {
        v.blinkDur -= dt;
        const closed = v.blinkDur > 0.03 ? 0.18 : -Math.PI * 0.48;
        r.eyelids[0].rotation.x = closed;
        r.eyelids[1].rotation.x = closed;
      } else {
        v.blinkTimer -= dt;
        if (v.blinkTimer <= 0) {
          v.blinkDur = 0.14;
          v.blinkTimer = 2.6 + Math.random() * 3.8;
        }
      }
    }

    // Natural head look-around timer when standing/walking/sitting
    v.lookTimer -= dt;
    if (v.lookTimer <= 0) {
      v.lookTimer = 1.6 + Math.random() * 2.8;
      v.lookYaw = (Math.random() - 0.5) * 0.65;
      v.lookPitch = (Math.random() - 0.5) * 0.14;
    }

    // Base gait joint angles (2-segment hip + knee + ankle)
    const sinP = Math.sin(v.walkPhase);
    const cosP = Math.cos(v.walkPhase);
    const strideAmp = (0.42 + v.runBlend * 0.32) * v.moveBlend;

    let hipLX = sinP * strideAmp;
    let hipRX = -sinP * strideAmp;
    let kneeLX = Math.max(0, -cosP) * (0.52 + v.runBlend * 0.44) * v.moveBlend;
    let kneeRX = Math.max(0, cosP) * (0.52 + v.runBlend * 0.44) * v.moveBlend;
    let ankleLX = -hipLX * 0.35 - kneeLX * 0.35;
    let ankleRX = -hipRX * 0.35 - kneeRX * 0.35;

    let armLX = -sinP * strideAmp * 0.72;
    let armRX = sinP * strideAmp * 0.72;
    let elbowLX = -0.18 - v.runBlend * 0.85 - Math.max(0, -sinP) * 0.25 * v.moveBlend;
    let elbowRX = -0.18 - v.runBlend * 0.85 - Math.max(0, sinP) * 0.25 * v.moveBlend;

    // Ground-locked vertical pelvis bounce + natural lateral weight shift
    let pelvisY = r.hipHeight - Math.abs(sinP) * 0.022 * v.moveBlend;
    let pelvisX = Math.cos(v.walkPhase) * 0.018 * v.moveBlend;
    let pelvisRoll = Math.sin(v.walkPhase) * 0.025 * v.moveBlend;
    let spineX = v.runBlend * 0.16;
    let spineY = -sinP * 0.075 * v.moveBlend;

    // Idle subtle breathing & weight shift from foot to foot
    const idleBreath = Math.sin(now * 0.0024 + v.idlePhase);
    const idleShift = Math.sin(now * 0.0011 + v.idlePhase);
    const idleWeight = (1 - v.moveBlend) * (1 - v.sitBlend);
    spineX += idleBreath * 0.015 * idleWeight;
    pelvisX += idleShift * 0.016 * idleWeight;
    pelvisRoll += idleShift * 0.018 * idleWeight;

    // Sitting on park bench pose blend (legs bend -90 deg forward at hip, +88 deg at knee, pelvis drops to seat height!)
    if (v.sitBlend > 0.01) {
      const seatPelvisY = 0.49 / r.heightScale;
      pelvisY = THREE.MathUtils.lerp(pelvisY, seatPelvisY, v.sitBlend);
      hipLX = THREE.MathUtils.lerp(hipLX, -1.52, v.sitBlend);
      hipRX = THREE.MathUtils.lerp(hipRX, -1.52, v.sitBlend);
      kneeLX = THREE.MathUtils.lerp(kneeLX, 1.48, v.sitBlend);
      kneeRX = THREE.MathUtils.lerp(kneeRX, 1.48, v.sitBlend);
      ankleLX = THREE.MathUtils.lerp(ankleLX, 0.04, v.sitBlend);
      ankleRX = THREE.MathUtils.lerp(ankleRX, 0.04, v.sitBlend);
      armLX = THREE.MathUtils.lerp(armLX, -0.35, v.sitBlend);
      armRX = THREE.MathUtils.lerp(armRX, -0.35, v.sitBlend);
      elbowLX = THREE.MathUtils.lerp(elbowLX, -0.75, v.sitBlend);
      elbowRX = THREE.MathUtils.lerp(elbowRX, -0.75, v.sitBlend);
    }

    // Using mobile phone pose blend (left hand raises phone, head looks down slightly)
    if (v.phoneBlend > 0.01) {
      armLX = THREE.MathUtils.lerp(armLX, -0.68, v.phoneBlend);
      elbowLX = THREE.MathUtils.lerp(elbowLX, -1.25, v.phoneBlend);
    }

    // Taking photographs pose blend (right hand raises camera to eye level)
    if (v.photoBlend > 0.01) {
      armRX = THREE.MathUtils.lerp(armRX, -1.38, v.photoBlend);
      elbowRX = THREE.MathUtils.lerp(elbowRX, -0.95, v.photoBlend);
      armLX = THREE.MathUtils.lerp(armLX, -1.15, v.photoBlend);
      elbowLX = THREE.MathUtils.lerp(elbowLX, -1.1, v.photoBlend);
    }

    // Pointing toward rabbits pose blend
    if (v.pointBlend > 0.01) {
      armRX = THREE.MathUtils.lerp(armRX, -1.45, v.pointBlend);
      elbowRX = THREE.MathUtils.lerp(elbowRX, -0.08, v.pointBlend);
      spineX = THREE.MathUtils.lerp(spineX, 0.12, v.pointBlend);
    }

    // Talking with other visitors (conversational hand gestures & gentle nodding)
    if (v.talkBlend > 0.01) {
      const g = Math.sin(now * 0.0055 + v.idlePhase);
      armLX = THREE.MathUtils.lerp(armLX, -0.45 + g * 0.18, v.talkBlend);
      armRX = THREE.MathUtils.lerp(armRX, -0.52 - g * 0.22, v.talkBlend);
      elbowLX = THREE.MathUtils.lerp(elbowLX, -1.05 + g * 0.2, v.talkBlend);
      elbowRX = THREE.MathUtils.lerp(elbowRX, -1.12 - g * 0.25, v.talkBlend);
      spineY = THREE.MathUtils.lerp(spineY, g * 0.06, v.talkBlend);
    }

    // Children jumping & showing excitement (stays cleanly seated inside moving train coaches!)
    if (v.happyBlend > 0.01) {
      const jt = now * 0.009 + v.idlePhase;
      const jumpArc = Math.abs(Math.sin(jt));
      if (!isRiding) {
        pelvisY += jumpArc * 0.22 * v.happyBlend;
        const kneeCrouch = (1 - jumpArc) * 0.45;
        hipLX = THREE.MathUtils.lerp(hipLX, -kneeCrouch, v.happyBlend);
        hipRX = THREE.MathUtils.lerp(hipRX, -kneeCrouch, v.happyBlend);
        kneeLX = THREE.MathUtils.lerp(kneeLX, kneeCrouch * 1.6, v.happyBlend);
        kneeRX = THREE.MathUtils.lerp(kneeRX, kneeCrouch * 1.6, v.happyBlend);
      } else {
        pelvisY += jumpArc * 0.05 * v.happyBlend;
      }
      armLX = THREE.MathUtils.lerp(armLX, -2.35 + Math.sin(jt * 1.4) * 0.35, v.happyBlend);
      armRX = THREE.MathUtils.lerp(armRX, -2.35 - Math.sin(jt * 1.4) * 0.35, v.happyBlend);
      elbowLX = THREE.MathUtils.lerp(elbowLX, -0.35, v.happyBlend);
      elbowRX = THREE.MathUtils.lerp(elbowRX, -0.35, v.happyBlend);
    }

    // Natural sipping / eating / carrying arm pose when visitor holds a purchased item
    if (v.carriedProp && v.photoBlend < 0.2 && v.pointBlend < 0.2 && v.happyBlend < 0.2) {
      if (v.carriedProp === 'bag') {
        elbowRX = THREE.MathUtils.lerp(elbowRX, -0.25, 0.7);
      } else {
        const sip = Math.max(0, Math.sin(now * 0.0014 + v.idlePhase));
        const holdAmt = 0.45 + sip * 0.55;
        armRX = THREE.MathUtils.lerp(armRX, -0.58 - sip * 0.45, holdAmt);
        elbowRX = THREE.MathUtils.lerp(elbowRX, -1.05 - sip * 0.55, holdAmt);
      }
    }

    // Annoyed waiting pose when angry (impatient head shake + subtle foot tap & arms out!)
    if (v.isAngry) {
      const angT = now * 0.011 + v.idlePhase;
      armLX = THREE.MathUtils.lerp(armLX, -0.35 + Math.sin(angT) * 0.14, 0.85);
      armRX = THREE.MathUtils.lerp(armRX, -0.35 - Math.sin(angT) * 0.14, 0.85);
      elbowLX = THREE.MathUtils.lerp(elbowLX, -1.2, 0.85);
      elbowRX = THREE.MathUtils.lerp(elbowRX, -1.2, 0.85);
      pelvisY += Math.abs(Math.sin(angT * 0.7)) * 0.025;
      spineY = THREE.MathUtils.lerp(spineY, Math.sin(angT * 1.4) * 0.12, 0.7);
      if (v.angrySprite) {
        v.angrySprite.position.y = (v.rig.isChild ? 1.85 : 2.28) + Math.sin(angT) * 0.05;
      }
    }

    // Apply all joint transforms smoothly
    r.pelvisPivot.position.y = pelvisY;
    r.pelvisPivot.position.x = pelvisX;
    r.pelvisPivot.rotation.z = pelvisRoll;
    r.spinePivot.rotation.x = spineX;
    r.spinePivot.rotation.y = spineY;

    r.legL.hipPivot.rotation.x = hipLX;
    r.legR.hipPivot.rotation.x = hipRX;
    r.legL.kneePivot.rotation.x = kneeLX;
    r.legR.kneePivot.rotation.x = kneeRX;
    r.legL.anklePivot.rotation.x = ankleLX;
    r.legR.anklePivot.rotation.x = ankleRX;

    r.armL.shoulderPivot.rotation.x = armLX;
    r.armR.shoulderPivot.rotation.x = armRX;
    r.armL.elbowPivot.rotation.x = elbowLX;
    r.armR.elbowPivot.rotation.x = elbowRX;

    // Smooth head turning (with subtle turn anticipation when changing direction) & nodding
    const lead = isMoving ? (v.turnLead || 0) : 0;
    v.turnLead = damp(v.turnLead || 0, 0, 6.0, dt);
    let targetHeadYaw = (v.lookYaw + lead) * (1 - v.photoBlend) * (1 - v.phoneBlend);
    let targetHeadPitch = v.lookPitch + v.phoneBlend * 0.42 + (v.mode === 'viewing' && v.targetEnclosure ? 0.16 : 0);
    if (v.talkBlend > 0.2) {
      targetHeadYaw = Math.sin(now * 0.002 + v.idlePhase) * 0.14;
      targetHeadPitch = Math.sin(now * 0.005 + v.idlePhase) * 0.1;
    }
    r.headPivot.rotation.y = damp(r.headPivot.rotation.y, targetHeadYaw, 5.2, dt);
    r.headPivot.rotation.x = damp(r.headPivot.rotation.x, targetHeadPitch, 4.5, dt);

    // Subtle facial expressions (smile/open mouth while talking or happy; raised eyebrows)
    if (r.mouth) {
      const smile = Math.max(v.happyBlend, v.pointBlend * 0.6, v.talkBlend * (0.4 + 0.4 * Math.abs(Math.sin(now * 0.01))));
      r.mouth.scale.set(1 + smile * 0.35, 1 + smile * 1.4, 1);
    }
    if (r.brows && r.brows.length === 2) {
      const lift = (v.happyBlend + v.pointBlend) * 0.008;
      r.brows[0].position.y = 0.118 + lift;
      r.brows[1].position.y = 0.118 + lift;
    }
  }
}
