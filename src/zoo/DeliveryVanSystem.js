import * as THREE from 'three';
import {
  ENCLOSURE_SPECS,
  PATH_ROUTES,
  PEDESTRIAN_ONLY_ROUTES,
  ROAD_DIVIDER_OFFSET,
  getTerrainHeight,
  getWalkableSurfaceY
} from './ZooLayout.js';
import { isPointNorthOfTier1Fence } from '../data/ProgressionConfig.js';
import { createMoneyTray, updateMoneyTray } from './MoneyPileHelper.js';
import { DELIVERY_MAN_COST, DELIVERY_MAN_SALARY, CAR_MAX_CAPACITY } from '../core/WorldState.js';

export { CAR_MAX_CAPACITY }; // ₹2,00,000 (2 Lakh) capacity -> triggers "MONEY COLLECTOR FULL!"

// Verified road-clear Car Shop spot immediately inside the Entry Gate (facing East onto gate_concourse!)
export const DELIVERY_DEPOT = {
  bayX: -9.5,
  bayZ: -66.8,
  bayYaw: Math.PI * 0.44, // Angled cleanly facing East-South-East straight onto main entry road
  padX: -10.8,
  padZ: -68.9,
  drivewayExitX: 0.0,
  drivewayExitZ: -64.0,
  standeeX: -5.4,
  standeeZ: -69.2,
  workerStandX: -7.8,
  workerStandZ: -69.0
};

const STATUS_LABELS = {
  showroom_display: 'For Sale (₹5,00,000)',
  idle_parked: 'Waiting',
  resting: 'Waiting',
  entering_van: 'Driving to counter',
  driving_to_counter: 'Driving to counter',
  parking_at_counter: 'Parking',
  exiting_van: 'Collecting money',
  walking_to_counter: 'Collecting money',
  collecting_money: 'Collecting money',
  walking_to_van_load: 'Loading money',
  loading_van: 'Loading money',
  driving_to_organizer: 'Returning to organizer',
  waiting_at_organizer: 'Waiting for organizer',
  car_full_waiting: 'Vehicle full',
  driving_to_shop: 'Money collection completed',
  returning_driver: 'Waiting'
};

function makeSignTexture(title, subtitle = '', bg = '#0f2d1f', fg = '#ecfdf5', accent = '#34d399', w = 512, h = 160) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = `bold ${Math.round(h * 0.34)}px Outfit, Arial, sans-serif`;
  ctx.fillText(title, w / 2, subtitle ? h * 0.45 : h * 0.6);
  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = `600 ${Math.round(h * 0.2)}px Inter, Arial, sans-serif`;
    ctx.fillText(subtitle, w / 2, h * 0.78);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeCarLiveryTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 126, 512, 66);
  ctx.fillStyle = '#f5b942';
  ctx.fillRect(0, 114, 512, 12);
  // Shield badge
  ctx.fillStyle = '#065f46';
  ctx.beginPath();
  ctx.moveTo(64, 24);
  ctx.lineTo(106, 40);
  ctx.lineTo(102, 86);
  ctx.lineTo(64, 108);
  ctx.lineTo(26, 86);
  ctx.lineTo(22, 40);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#f5b942';
  ctx.font = 'bold 44px Outfit, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('₹', 64, 80);
  // Clean bold signage
  ctx.fillStyle = '#0f2d1f';
  ctx.textAlign = 'left';
  ctx.font = 'bold 44px Outfit, Arial, sans-serif';
  ctx.fillText('MONEY CAR', 124, 68);
  ctx.fillStyle = '#475569';
  ctx.font = '600 19px Inter, Arial, sans-serif';
  ctx.fillText('WILDPARK CASH COLLECTION', 126, 98);
  ctx.fillStyle = '#dcfce7';
  ctx.font = 'bold 20px Outfit, Arial, sans-serif';
  ctx.fillText('DL-01-ZD-500  •  AUTO TRANSIT', 126, 166);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBayFloorTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 768;
  const ctx = c.getContext('2d');
  // Polished showroom concrete tile grid
  ctx.fillStyle = '#2c343d';
  ctx.fillRect(0, 0, 512, 768);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 768); ctx.stroke();
  }
  for (let y = 0; y <= 768; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }
  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 14;
  ctx.strokeRect(22, 22, 468, 724);
  ctx.fillStyle = 'rgba(245, 185, 66, 0.12)';
  ctx.fillRect(42, 42, 428, 684);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Outfit, Arial, sans-serif';
  ctx.fillText('CAR SHOP', 256, 360);
  ctx.fillStyle = 'rgba(52, 211, 153, 0.85)';
  ctx.font = 'bold 28px Outfit, Arial, sans-serif';
  ctx.fillText('MONEY CAR #1', 256, 412);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dampAngle(curr, target, rate, dt) {
  const diff = normalizeAngle(target - curr);
  return curr + diff * (1 - Math.exp(-rate * dt));
}

// Build a dense curved road-spline navigation graph using the EXACT CatmullRomCurve3 (tension 0.35)
// used to render the visible stone roads in the game -> car hugs exact paved road curves!
export function buildCurvedRoadGraph() {
  const nodes = [];
  const MERGE_SQ = 1.65 * 1.65;

  const link = (a, b) => {
    if (a === b) return;
    const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    if (!nodes[a].edges.some((e) => e.id === b)) nodes[a].edges.push({ id: b, d });
    if (!nodes[b].edges.some((e) => e.id === a)) nodes[b].edges.push({ id: a, d });
  };

  const addOrMerge = (x, z, routeId) => {
    for (let i = 0; i < nodes.length; i++) {
      const dx = nodes[i].x - x;
      const dz = nodes[i].z - z;
      if (dx * dx + dz * dz < MERGE_SQ) return i;
    }
    const id = nodes.length;
    nodes.push({ id, x, z, routeId, edges: [] });
    return id;
  };

  for (const r of PATH_ROUTES) {
    if (PEDESTRIAN_ONLY_ROUTES.has(r.id)) continue;
    const vecs = r.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
    const len = curve.getLength();
    const steps = Math.max(4, Math.ceil(len / 2.6));
    const hw = r.width * 0.5;
    // Drive centered cleanly inside the dedicated Car Lane (+norm half from yellow divider line to outer curb!)
    const carLaneCenterOffset = (ROAD_DIVIDER_OFFSET + hw) * 0.5 + 0.08;
    let prev = null;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const nx = -tan.z;
      const nz = tan.x;
      const id = addOrMerge(pt.x + nx * carLaneCenterOffset, pt.z + nz * carLaneCenterOffset, r.id);
      if (prev !== null && prev !== id) link(prev, id);
      prev = id;
    }
  }

  // Link road junction crossings cleanly where different routes' car lanes meet across intersections
  const LINK_SQ = 5.4 * 5.4;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (nodes[i].routeId === nodes[j].routeId) continue;
      const dx = nodes[i].x - nodes[j].x;
      const dz = nodes[i].z - nodes[j].z;
      if (dx * dx + dz * dz <= LINK_SQ) {
        link(i, j);
      }
    }
  }

  // Connect any isolated component to nearest node so every road segment stays reachable
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].edges.length > 0) continue;
    let best = 0;
    let bestD = Infinity;
    for (let j = 0; j < nodes.length; j++) {
      if (i === j || nodes[j].edges.length === 0) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
      if (d < bestD) { bestD = d; best = j; }
    }
    link(i, best);
  }

  return { nodes };
}

// Shortest-distance Dijkstra strictly along the curved stone road graph
function shortestRoadPath(nodes, startIdx, goalIdx, allowFn) {
  if (startIdx === goalIdx) return [goalIdx];
  const n = nodes.length;
  const dist = new Float32Array(n).fill(Infinity);
  const prev = new Int16Array(n).fill(-1);
  const visited = new Uint8Array(n);
  dist[startIdx] = 0;

  for (let step = 0; step < n; step++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === goalIdx) break;
    visited[u] = 1;
    const edges = nodes[u].edges;
    for (let e = 0; e < edges.length; e++) {
      const { id: v, d } = edges[e];
      if (visited[v]) continue;
      if (allowFn && v !== goalIdx && !allowFn(nodes[v])) continue;
      const nd = dist[u] + d;
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }

  const path = [];
  let cur = goalIdx;
  while (cur !== -1) {
    path.push(cur);
    if (cur === startIdx) break;
    cur = prev[cur];
  }
  path.reverse();
  return path.length > 0 && path[0] === startIdx ? path : [goalIdx];
}

export class DeliveryVanSystem {
  constructor(scene, worldState, archSystem, viewingCounters, shopSystem, trainSystem, collisionWorld = null) {
    this.scene = scene;
    this.worldState = worldState;
    this.archSystem = archSystem;
    this.viewingCounters = viewingCounters;
    this.shopSystem = shopSystem;
    this.trainSystem = trainSystem;
    this.collisionWorld = collisionWorld;

    this.nav = buildCurvedRoadGraph();
    this.owned = this.worldState.isDeliveryManHired();
    this.state = this.owned ? 'idle_parked' : 'showroom_display';
    this.stateTimer = 0;
    this.autoDispatchTimer = 1.4;
    this.currentLocation = this.owned ? 'Car Shop Bay' : 'Car Shop Showroom';
    this.currentTaskLabel = this.owned ? 'Watching unlocked counters' : 'Available to buy (₹5,00,000)';

    // Car kinematics
    this.vanX = DELIVERY_DEPOT.bayX;
    this.vanZ = DELIVERY_DEPOT.bayZ;
    this.vanYaw = DELIVERY_DEPOT.bayYaw;
    this.speed = 0;
    this.reversing = false;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.doorOpenAmt = 0;
    this.brakeGlow = 0;
    this.turnDir = 0;
    this.hazardLights = false;
    this.blinkPhase = 0;
    this.simTime = 0;
    this.suspPitch = 0;
    this.suspRoll = 0;
    this.hornTimer = 0;
    this.orgHornTimer = 0;
    this.hornActive = false;
    this.isBlockedByPedestrian = false;
    this.isBlockedByCrossing = false;
    this.pedWaitSecs = 0;
    this.engineRunning = false;
    this.wasBraking = false;

    // Driver kinematics
    this.workerX = DELIVERY_DEPOT.workerStandX;
    this.workerZ = DELIVERY_DEPOT.workerStandZ;
    this.workerYaw = DELIVERY_DEPOT.bayYaw;
    this.workerWalkPhase = 0;
    this.workerCarryingBag = false;
    this.workerVisible = this.owned;
    this.workerWorkAnim = 0;

    // Route & Organizer tracking
    this.pendingStops = [];
    this.activeStop = null;
    this.waypoints = [];
    this.waypointIdx = 0;
    this.tripTxId = null;
    this.lastOrgGoal = null;
    this.orgRerouteTimer = 0;
    this.onNotify = null;

    if (this.scene) {
      this.buildCarShopShowroom();
      this.buildMoneyCarMesh();
      this.buildDriverMesh();
      this.syncVisibility();
      this.updateCashVisuals();
    }

    // Restore exact saved vehicle location, balance & delivery state on restart (zero teleport, zero loss!)
    if (this.owned) {
      const pose = this.worldState.delivery.vehiclePose;
      if (pose && Number.isFinite(pose.x) && Number.isFinite(pose.z)) {
        this.vanX = pose.x;
        this.vanZ = pose.z;
        this.vanYaw = Number.isFinite(pose.yaw) ? pose.yaw : DELIVERY_DEPOT.bayYaw;
        if (pose.currentLocation) this.currentLocation = pose.currentLocation;
      }
      const inCar = this.worldState.delivery.inTransitCash || 0;
      if (inCar > 0) {
        this.tripTxId = this.worldState.delivery.activeTask?.txId || this.worldState.generateDeliveryTxId('rec');
      }
      if (inCar >= CAR_MAX_CAPACITY) {
        this.workerVisible = true;
        this.engineRunning = false;
        this.hazardLights = true;
        if (pose?.state === 'driving_to_organizer' || pose?.state === 'waiting_at_organizer') {
          this.state = pose.state === 'waiting_at_organizer' ? 'waiting_at_organizer' : 'driving_to_organizer';
          this.workerVisible = false;
          this.engineRunning = this.state === 'driving_to_organizer';
        } else {
          this.state = 'car_full_waiting';
          this.currentTaskLabel = `MONEY COLLECTOR FULL (₹${inCar.toLocaleString('en-IN')})`;
        }
      } else if (pose?.state === 'driving_to_organizer' || pose?.state === 'waiting_at_organizer') {
        this.state = inCar > 0 ? pose.state : 'idle_parked';
        this.workerVisible = this.state !== 'driving_to_organizer';
        this.engineRunning = this.state === 'driving_to_organizer';
      } else {
        this.state = 'idle_parked';
        this.workerVisible = Math.hypot(this.vanX - DELIVERY_DEPOT.bayX, this.vanZ - DELIVERY_DEPOT.bayZ) < 3.5;
        this.engineRunning = false;
        this.currentTaskLabel = 'Resuming counter patrol';
      }
      if (this.scene) this._syncVanVisuals(0);
    }
  }

  // Realistic glass-and-timber Car Shop showroom immediately beside the Entry Gate!
  buildCarShopShowroom() {
    const grp = new THREE.Group();
    grp.userData.noGrayscale = true;
    const baseY = Math.max(0.05, getTerrainHeight(DELIVERY_DEPOT.bayX, DELIVERY_DEPOT.bayZ));

    const showroom = new THREE.Group();
    showroom.position.set(DELIVERY_DEPOT.bayX, baseY, DELIVERY_DEPOT.bayZ);
    showroom.rotation.y = DELIVERY_DEPOT.bayYaw;

    // Polished tile showroom floor plinth
    const floorTex = makeBayFloorTexture();
    const floorMat = floorTex
      ? new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.14 })
      : new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.12 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 6.8), floorMat);
    plinth.position.y = 0.04;
    plinth.receiveShadow = true;
    showroom.add(plinth);

    // Flush tarmac exit ramp pointing straight onto the main stone entry concourse!
    const rampMat = new THREE.MeshStandardMaterial({ color: '#3a4046', roughness: 0.88, metalness: 0.04 });
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 5.4), rampMat);
    ramp.position.set(0, 0.0, 5.8);
    ramp.receiveShadow = true;
    showroom.add(ramp);

    // Modern architectural dark-steel canopy frame + warm timber soffit
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1b242c', roughness: 0.32, metalness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6b472d', roughness: 0.72, metalness: 0.05 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#a5d8e6', roughness: 0.1, metalness: 0.25, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
    const ledMat = new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#fde68a', emissiveIntensity: 0.85, roughness: 0.2 });

    for (const [px, pz] of [[-2.15, -3.15], [2.15, -3.15], [-2.15, 2.95], [2.15, 2.95]]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.25, 0.18), steelMat);
      col.position.set(px, 1.66, pz);
      col.castShadow = true;
      showroom.add(col);
    }

    // Back wall + partial side glass walls (front +Z facing main concourse stays wide OPEN!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.45, 3.1, 0.14), steelMat);
    backWall.position.set(0, 1.6, -3.18);
    backWall.castShadow = true;
    showroom.add(backWall);

    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.2), glassMat);
    backGlass.position.set(0, 1.7, -3.09);
    showroom.add(backGlass);

    for (const sx of [-2.15, 2.15]) {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.3), glassMat);
      sideGlass.rotation.y = Math.PI / 2;
      sideGlass.position.set(sx, 1.65, -0.1);
      showroom.add(sideGlass);
    }

    // Canopy roof & timber soffit + recessed daylight strip
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.28, 7.2), steelMat);
    roof.position.set(0, 3.36, -0.05);
    roof.castShadow = true;
    showroom.add(roof);
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.06, 6.7), woodMat);
    soffit.position.set(0, 3.2, -0.05);
    showroom.add(soffit);
    for (const lz of [-1.6, 0.6]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.04, 0.14), ledMat);
      strip.position.set(0, 3.16, lz);
      showroom.add(strip);
    }

    // High-contrast fascia sign facing the entry road (+Z)
    this.shopSignTexAvailable = makeSignTexture('CAR SHOP', 'ONLY 1 CAR • ₹5,00,000', '#064e3b', '#ecfdf5', '#f5b942', 512, 128);
    this.shopSignTexSold = makeSignTexture('CAR SHOP', 'MONEY CAR ACTIVE • OWNED', '#1e293b', '#d1fae5', '#34d399', 512, 128);
    if (this.shopSignTexAvailable) {
      this.shopSignMat = new THREE.MeshBasicMaterial({
        map: this.owned ? this.shopSignTexSold : this.shopSignTexAvailable
      });
      const signFront = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.0), this.shopSignMat);
      signFront.position.set(0, 3.88, 3.56);
      showroom.add(signFront);
      const signBack = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.0), this.shopSignMat);
      signBack.rotation.y = Math.PI;
      signBack.position.set(0, 3.88, -3.56);
      showroom.add(signBack);
    }

    // Velvet barrier & price standee (hidden automatically after purchase so car exits freely!)
    const preBuy = new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.25, metalness: 0.85 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.72 });
    for (const bx of [-1.65, 0, 1.65]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.82, 10), brassMat);
      post.position.set(bx, 0.48, 3.32);
      post.castShadow = true;
      preBuy.add(post);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.05, 12), brassMat);
      base.position.set(bx, 0.1, 3.32);
      preBuy.add(base);
    }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.3, 8), ropeMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.set(0, 0.72, 3.32);
    preBuy.add(rope);

    // Price plaque beside entrance ramp
    const standTex = makeSignTexture('₹5,00,000', 'AUTO MONEY CAR', '#0f2d1f', '#fef3c7', '#34d399', 256, 128);
    if (standTex) {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.62, 0.06),
        new THREE.MeshBasicMaterial({ map: standTex })
      );
      board.position.set(2.35, 1.05, 3.35);
      board.rotation.y = -0.3;
      preBuy.add(board);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.05, 8), steelMat);
      pole.position.set(2.35, 0.52, 3.35);
      preBuy.add(pole);
    }
    this.preBuyBarrier = preBuy;
    showroom.add(preBuy);

    // Compact Money Storage vault rack tucked neatly along showroom rear-left (zero road/driveway obstruction!)
    this.storageTray = createMoneyTray({ width: 1.45, depth: 0.72 });
    this.storageTray.root.position.set(-1.35, 0.11, -2.35);
    showroom.add(this.storageTray.root);

    this.showroomGroup = showroom;
    grp.add(showroom);
    this.depotGroup = grp;
    this.scene.add(grp);
  }

  // Ultra-detailed clearcoat metallic armored Cash Delivery Car / SUV-Van!
  buildMoneyCarMesh() {
    const car = new THREE.Group();
    car.userData.dynamic = true;
    car.userData.noGrayscale = true;

    const bodyPivot = new THREE.Group();
    car.add(bodyPivot);
    this.vanBodyPivot = bodyPivot;

    // Physically based automotive clear-coat paint & glass (reflects HDRI daylight sky naturally!)
    const pearlWhite = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.24, metalness: 0.06, clearcoat: 0.9, clearcoatRoughness: 0.1, envMapIntensity: 1.15 });
    const emeraldBody = new THREE.MeshPhysicalMaterial({ color: '#0a6e4e', roughness: 0.26, metalness: 0.1, clearcoat: 0.95, clearcoatRoughness: 0.1, envMapIntensity: 1.2 });
    const goldAccent = new THREE.MeshPhysicalMaterial({ color: '#f5b942', roughness: 0.22, metalness: 0.35, clearcoat: 0.85, clearcoatRoughness: 0.12, envMapIntensity: 1.25 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: '#1b222a', roughness: 0.76, metalness: 0.05 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#18334c', roughness: 0.06, metalness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.04, reflectivity: 0.92, envMapIntensity: 1.45, transparent: true, opacity: 0.76 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.24, metalness: 0.22 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#181b1f', roughness: 0.92, metalness: 0.02 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: '#fffef5', emissive: '#fef3c7', emissiveIntensity: 0.95, roughness: 0.12 });
    this.brakeLightMat = new THREE.MeshStandardMaterial({ color: '#991b1b', emissive: '#ef4444', emissiveIntensity: 0.25, roughness: 0.2 });
    this.leftIndMat = new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 0.0, roughness: 0.25 });
    this.rightIndMat = new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 0.0, roughness: 0.25 });

    // Scale sleeker so car fits zoo pedestrian roads with generous walking room on BOTH sides!
    bodyPivot.scale.set(0.88, 0.88, 0.92);

    // Lower armored chassis & rocker skirts
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 4.46), darkTrim);
    chassis.position.set(0, 0.44, 0.02);
    chassis.castShadow = true;
    bodyPivot.add(chassis);

    // Lower emerald cladding beltline
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.46, 4.42), emeraldBody);
    lowerHull.position.set(0, 0.74, 0.0);
    lowerHull.castShadow = true;
    bodyPivot.add(lowerHull);

    // Crisp gold pinstripe accent wrapping sides
    const goldStrip = new THREE.Mesh(new THREE.BoxGeometry(2.03, 0.065, 4.34), goldAccent);
    goldStrip.position.set(0, 0.98, -0.02);
    bodyPivot.add(goldStrip);

    // Hollow armored cargo vault shell (rear z: -2.20 .. +0.70, interior y: 1.05 .. 2.04, x: -0.88 .. +0.88)
    const vaultLinerMat = new THREE.MeshStandardMaterial({ color: '#1f2933', roughness: 0.88, metalness: 0.1 });
    const cargoFloor = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 2.78), vaultLinerMat);
    cargoFloor.position.set(0, 1.01, -0.81);
    cargoFloor.receiveShadow = true;
    bodyPivot.add(cargoFloor);

    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.08, 2.9), pearlWhite);
      sideWall.position.set(sx * 0.93, 1.52, -0.75);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      bodyPivot.add(sideWall);
      const innerPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 0.96), vaultLinerMat);
      innerPanel.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      innerPanel.position.set(sx * 0.875, 1.54, -0.8);
      bodyPivot.add(innerPanel);
    }

    const frontBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.08, 0.12), pearlWhite);
    frontBulkhead.position.set(0, 1.52, 0.64);
    frontBulkhead.castShadow = true;
    bodyPivot.add(frontBulkhead);
    const bulkheadLiner = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.96), vaultLinerMat);
    bulkheadLiner.rotation.y = Math.PI;
    bulkheadLiner.position.set(0, 1.54, 0.575);
    bodyPivot.add(bulkheadLiner);

    // Subtle warm dome LED strip on the cargo ceiling so stacked cash is clearly visible when doors open
    const domeLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.03, 0.9),
      new THREE.MeshStandardMaterial({ color: '#fef9e7', emissive: '#fde68a', emissiveIntensity: 0.75, roughness: 0.2 })
    );
    domeLight.position.set(0, 2.01, -0.95);
    bodyPivot.add(domeLight);

    // Crowned pearl-white roof + aerodynamic emerald windshield brow + roof rails
    const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 3.76), pearlWhite);
    roofCrown.position.set(0, 2.11, -0.32);
    roofCrown.castShadow = true;
    bodyPivot.add(roofCrown);
    const roofBrow = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 0.42), emeraldBody);
    roofBrow.position.set(0, 2.08, 1.5);
    roofBrow.rotation.x = 0.24;
    bodyPivot.add(roofBrow);
    for (const rx of [-0.75, 0.75]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 3.04), chromeMat);
      rail.position.set(rx, 2.22, -0.58);
      bodyPivot.add(rail);
    }
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.08, 0.2),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.7, roughness: 0.2 })
    );
    beacon.position.set(0, 2.24, 0.9);
    bodyPivot.add(beacon);

    // Interior dashboard & steering wheel visible behind tinted windshield
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.26, 0.44), darkTrim);
    dash.position.set(0, 1.18, 1.48);
    bodyPivot.add(dash);
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 12), darkTrim);
    steerWheel.position.set(0.42, 1.38, 1.32);
    steerWheel.rotation.x = -0.55;
    bodyPivot.add(steerWheel);

    // Flared sculpted wheel arch fenders over all 4 wheels
    const archGeo = new THREE.BoxGeometry(0.18, 0.22, 0.92);
    for (const [fx, fz] of [[-1.0, 1.44], [1.0, 1.44], [-1.0, -1.34], [1.0, -1.34]]) {
      const arch = new THREE.Mesh(archGeo, darkTrim);
      arch.position.set(fx, 0.74, fz);
      bodyPivot.add(arch);
    }

    // Printed MONEY CAR livery panels on both sides
    const liveryTex = makeCarLiveryTexture();
    if (liveryTex) {
      const livMat = new THREE.MeshBasicMaterial({ map: liveryTex });
      for (const sx of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 0.98), livMat);
        panel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        panel.position.set(sx * 1.005, 1.56, -0.78);
        bodyPivot.add(panel);
      }
    }

    // Interior cargo bay green ₹500 cash tray strictly bounded INSIDE the vault floor & below the roof!
    this.carCashTray = createMoneyTray({
      width: 1.48,
      depth: 2.08,
      enclosed: { maxHeight: 0.72, capacity: CAR_MAX_CAPACITY }
    });
    this.carCashTray.root.position.set(0, 1.05, -0.82);
    bodyPivot.add(this.carCashTray.root);

    // Side running-board step bars & windshield wipers for grounded armored-van realism
    for (const sx of [-1.01, 1.01]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 2.2), darkTrim);
      step.position.set(sx, 0.36, 0.28);
      bodyPivot.add(step);
    }
    for (const wx of [-0.42, 0.38]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.025), darkTrim);
      wiper.position.set(wx, 1.38, 1.81);
      wiper.rotation.z = 0.14;
      bodyPivot.add(wiper);
    }

    // Secure canvas cash duffel bags neatly strapped inside front-left & front-right corners of vault
    const bagMat = new THREE.MeshStandardMaterial({ color: '#1b5e38', roughness: 0.78 });
    const strapMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.38 });
    this.cargoBags = [];
    for (const [bx, bz] of [[-0.58, 0.36], [0.58, 0.36]]) {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.26), bagMat);
      body.position.y = 0.12;
      dg.add(body);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.28), strapMat);
      band.position.y = 0.18;
      dg.add(band);
      dg.position.set(bx, 1.05, bz);
      dg.visible = false;
      bodyPivot.add(dg);
      this.cargoBags.push(dg);
    }

    // Hinged Rear Cargo Doors
    const rearSignTex = makeSignTexture('MONEY CAR', 'KEEP CLEAR', '#064e3b', '#f8fafc', '#f5b942', 256, 256);
    const rearPanelMat = rearSignTex ? new THREE.MeshBasicMaterial({ map: rearSignTex }) : pearlWhite;

    this.leftDoorPivot = new THREE.Group();
    this.leftDoorPivot.position.set(-0.89, 1.52, -2.23);
    const lDoor = new THREE.Mesh(new THREE.BoxGeometry(0.87, 1.22, 0.08), pearlWhite);
    lDoor.position.set(0.435, 0, -0.02);
    lDoor.castShadow = true;
    this.leftDoorPivot.add(lDoor);
    const lSign = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), rearPanelMat);
    lSign.rotation.y = Math.PI;
    lSign.position.set(0.435, 0.04, -0.065);
    this.leftDoorPivot.add(lSign);
    bodyPivot.add(this.leftDoorPivot);

    this.rightDoorPivot = new THREE.Group();
    this.rightDoorPivot.position.set(0.89, 1.52, -2.23);
    const rDoor = new THREE.Mesh(new THREE.BoxGeometry(0.87, 1.22, 0.08), pearlWhite);
    rDoor.position.set(-0.435, 0, -0.02);
    rDoor.castShadow = true;
    this.rightDoorPivot.add(rDoor);
    const rHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.05), chromeMat);
    rHandle.position.set(-0.75, -0.04, -0.08);
    this.rightDoorPivot.add(rHandle);
    bodyPivot.add(this.rightDoorPivot);

    // Front cab & contoured SUV hood
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.12, 1.06), pearlWhite);
    cab.position.set(0, 1.54, 1.15);
    cab.castShadow = true;
    bodyPivot.add(cab);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.42, 0.78), pearlWhite);
    hood.position.set(0, 1.06, 1.94);
    hood.rotation.x = 0.14;
    hood.castShadow = true;
    bodyPivot.add(hood);

    // Wraparound tinted windshield + side cab windows + door handles + wing mirrors
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.68), glassMat);
    windshield.position.set(0, 1.66, 1.7);
    windshield.rotation.x = -0.32;
    bodyPivot.add(windshield);

    for (const sx of [-1, 1]) {
      const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.56), glassMat);
      sideWin.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      sideWin.position.set(sx * 0.975, 1.62, 1.15);
      bodyPivot.add(sideWin);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.22), chromeMat);
      handle.position.set(sx * 1.01, 1.08, 0.88);
      bodyPivot.add(handle);

      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.045), darkTrim);
      mArm.position.set(sx * 1.04, 1.42, 1.48);
      bodyPivot.add(mArm);
      const mCap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.14), emeraldBody);
      mCap.position.set(sx * 1.16, 1.44, 1.48);
      bodyPivot.add(mCap);
    }

    // Front Bumper, Silver Skid Plate, Chrome Grille & Gold Emblem
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 0.22), darkTrim);
    bumperF.position.set(0, 0.46, 2.34);
    bodyPivot.add(bumperF);
    const skidF = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.24), chromeMat);
    skidF.position.set(0, 0.36, 2.35);
    bodyPivot.add(skidF);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.36, 0.08), darkTrim);
    grille.position.set(0, 0.84, 2.33);
    bodyPivot.add(grille);
    for (let s = -1; s <= 1; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.1), chromeMat);
      slat.position.set(0, 0.84 + s * 0.11, 2.35);
      bodyPivot.add(slat);
    }
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), goldAccent);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.84, 2.38);
    bodyPivot.add(badge);

    // Rear Bumper + Step
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.2, 0.2), darkTrim);
    bumperR.position.set(0, 0.44, -2.31);
    bodyPivot.add(bumperR);

    // License plate front & rear
    const plateTex = makeSignTexture('DL-01-ZD-500', '', '#f8fafc', '#0f172a', '#0f172a', 256, 64);
    if (plateTex) {
      const pm = new THREE.MeshBasicMaterial({ map: plateTex });
      const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), pm);
      pf.position.set(0, 0.5, 2.46);
      bodyPivot.add(pf);
      const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), pm);
      pr.rotation.y = Math.PI;
      pr.position.set(0, 0.48, -2.42);
      bodyPivot.add(pr);
    }

    // LED Headlights + DRL Bars + Front/Rear Indicators + Brake Lights
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.09), headlightMat);
      hl.position.set(sx * 0.68, 0.86, 2.33);
      bodyPivot.add(hl);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.09), headlightMat);
      drl.position.set(sx * 0.68, 0.74, 2.34);
      bodyPivot.add(drl);

      const indF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.09), sx < 0 ? this.leftIndMat : this.rightIndMat);
      indF.position.set(sx * 0.9, 0.85, 2.32);
      bodyPivot.add(indF);

      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.07), this.brakeLightMat);
      brk.position.set(sx * 0.9, 0.96, -2.26);
      bodyPivot.add(brk);
      const indR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.07), sx < 0 ? this.leftIndMat : this.rightIndMat);
      indR.position.set(sx * 0.9, 1.22, -2.26);
      bodyPivot.add(indR);
    }

    // 4 Detailed Multi-Spoke Alloy Wheels + Brake Discs (front wheels steer!)
    const wheelR = 0.37;
    const tyreGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.26, 22);
    const rimGeo = new THREE.CylinderGeometry(wheelR * 0.66, wheelR * 0.66, 0.275, 16);
    const discGeo = new THREE.CylinderGeometry(wheelR * 0.44, wheelR * 0.44, 0.285, 12);
    const spokeGeo = new THREE.BoxGeometry(0.29, wheelR * 1.15, 0.065);

    this.wheelSpinGroups = [];
    this.frontSteerPivots = [];
    const wheelCoords = [
      { x: -0.84, z: 1.32, front: true },
      { x: 0.84, z: 1.32, front: true },
      { x: -0.84, z: -1.24, front: false },
      { x: 0.84, z: -1.24, front: false }
    ];
    for (const wc of wheelCoords) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wc.x, wheelR, wc.z);
      const spinGrp = new THREE.Group();
      const tyre = new THREE.Mesh(tyreGeo, rubberMat);
      tyre.rotation.z = Math.PI / 2;
      tyre.castShadow = true;
      spinGrp.add(tyre);
      const rim = new THREE.Mesh(rimGeo, chromeMat);
      rim.rotation.z = Math.PI / 2;
      spinGrp.add(rim);
      const disc = new THREE.Mesh(discGeo, darkTrim);
      disc.rotation.z = Math.PI / 2;
      spinGrp.add(disc);
      for (let k = 0; k < 3; k++) {
        const sp = new THREE.Mesh(spokeGeo, chromeMat);
        sp.rotation.x = (k * Math.PI) / 3;
        spinGrp.add(sp);
      }
      steerPivot.add(spinGrp);
      car.add(steerPivot);
      this.wheelSpinGroups.push(spinGrp);
      if (wc.front) this.frontSteerPivots.push(steerPivot);
    }

    this.vanGroup = car;
    this.vanGroup.position.set(this.vanX, Math.max(0.05, getTerrainHeight(this.vanX, this.vanZ)), this.vanZ);
    this.vanGroup.rotation.y = this.vanYaw;
    this.scene.add(car);
  }

  buildDriverMesh() {
    const root = new THREE.Group();
    root.userData.dynamic = true;
    root.userData.noGrayscale = true;

    const uniformMat = new THREE.MeshStandardMaterial({ color: '#064e3b', roughness: 0.65 });
    const vestMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.45, emissive: '#92400e', emissiveIntensity: 0.1 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.88 });
    const beltMat = new THREE.MeshStandardMaterial({ color: '#241a14', roughness: 0.52, metalness: 0.08 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: '#cfd5dc', roughness: 0.25, metalness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#c88b64', roughness: 0.58 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1f1814', roughness: 0.85 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#063d2e', roughness: 0.62 });
    const bagMat = new THREE.MeshStandardMaterial({ color: '#2b7a4b', roughness: 0.72 });
    const strapMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.35 });

    this.wLegL = new THREE.Group();
    this.wLegL.position.set(-0.095, 0.82, 0);
    const lL = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.74, 10), pantsMat);
    lL.position.y = -0.37;
    lL.castShadow = true;
    this.wLegL.add(lL);
    const bL = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.072, 0.21), bootMat);
    bL.position.set(0, -0.764, 0.04);
    this.wLegL.add(bL);
    const sL = new THREE.Mesh(new THREE.BoxGeometry(0.109, 0.02, 0.216), soleMat);
    sL.position.set(0, -0.81, 0.04);
    this.wLegL.add(sL);
    root.add(this.wLegL);

    this.wLegR = new THREE.Group();
    this.wLegR.position.set(0.095, 0.82, 0);
    const lR = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.74, 10), pantsMat);
    lR.position.y = -0.37;
    lR.castShadow = true;
    this.wLegR.add(lR);
    const bR = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.072, 0.21), bootMat);
    bR.position.set(0, -0.764, 0.04);
    this.wLegR.add(bR);
    const sR = new THREE.Mesh(new THREE.BoxGeometry(0.109, 0.02, 0.216), soleMat);
    sR.position.set(0, -0.81, 0.04);
    this.wLegR.add(sR);
    root.add(this.wLegR);

    this.wTorso = new THREE.Group();
    this.wTorso.position.y = 0.82;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.018, 5, 14), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.015;
    this.wTorso.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.032, 0.016), buckleMat);
    buckle.position.set(0, 0.015, 0.178);
    this.wTorso.add(buckle);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.168, 0.56, 12), uniformMat);
    chest.position.y = 0.28;
    chest.castShadow = true;
    this.wTorso.add(chest);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.207, 0.184, 0.14, 12), vestMat);
    stripe.position.y = 0.26;
    this.wTorso.add(stripe);

    this.wArmL = new THREE.Group();
    this.wArmL.position.set(-0.24, 0.52, 0);
    const aL = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.48, 8), uniformMat);
    aL.position.y = -0.22;
    this.wArmL.add(aL);
    const hL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hL.position.y = -0.47;
    this.wArmL.add(hL);
    this.wTorso.add(this.wArmL);

    this.wArmR = new THREE.Group();
    this.wArmR.position.set(0.24, 0.52, 0);
    const aR = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.48, 8), uniformMat);
    aR.position.y = -0.22;
    this.wArmR.add(aR);
    const hR = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hR.position.y = -0.47;
    this.wArmR.add(hR);

    const bag = new THREE.Group();
    const sack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.2), bagMat);
    sack.position.y = -0.6;
    sack.castShadow = true;
    bag.add(sack);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.22), strapMat);
    clasp.position.y = -0.52;
    bag.add(clasp);
    bag.visible = false;
    this.wMoneyBag = bag;
    this.wArmR.add(bag);
    this.wTorso.add(this.wArmR);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.09, 8), skinMat);
    neck.position.y = 0.6;
    this.wTorso.add(neck);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 5, 10), uniformMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.56;
    this.wTorso.add(collar);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.018), strapMat);
    badge.position.set(0.09, 0.39, 0.19);
    this.wTorso.add(badge);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10), skinMat);
    head.scale.set(0.88, 1.05, 0.96);
    head.position.y = 0.74;
    head.castShadow = true;
    this.wTorso.add(head);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.04, 4), skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.73, 0.128);
    this.wTorso.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.01, 0.012), new THREE.MeshStandardMaterial({ color: '#9c524b', roughness: 0.6 }));
    mouth.position.set(0, 0.692, 0.122);
    this.wTorso.add(mouth);
    const scleraMat = new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.2 });
    const irisMat = new THREE.MeshStandardMaterial({ color: '#241a14', roughness: 0.15 });
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), skinMat);
      ear.position.set(s * 0.12, 0.738, -0.004);
      this.wTorso.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), scleraMat);
      eye.position.set(s * 0.042, 0.758, 0.114);
      this.wTorso.add(eye);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 5, 4), irisMat);
      iris.position.set(s * 0.042, 0.758, 0.123);
      this.wTorso.add(iris);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.01), hairMat);
      brow.position.set(s * 0.042, 0.782, 0.12);
      this.wTorso.add(brow);
    }
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.141, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 0.76, -0.02);
    this.wTorso.add(hair);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
    cap.position.y = 0.78;
    this.wTorso.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.024, 0.12), capMat);
    brim.position.set(0, 0.78, 0.13);
    this.wTorso.add(brim);

    root.add(this.wTorso);
    this.workerGroup = root;
    this.scene.add(root);
  }

  syncVisibility() {
    this.owned = this.worldState.isDeliveryManHired();
    // Car is ALWAYS visible (on display in Car Shop before purchase, active on roads after purchase!)
    if (this.vanGroup) this.vanGroup.visible = true;
    if (this.workerGroup) this.workerGroup.visible = this.owned && this.workerVisible;
    if (this.preBuyBarrier) this.preBuyBarrier.visible = !this.owned;
    if (this.shopSignMat && this.shopSignTexAvailable && this.shopSignTexSold) {
      this.shopSignMat.map = this.owned ? this.shopSignTexSold : this.shopSignTexAvailable;
      this.shopSignMat.needsUpdate = true;
    }
    if (!this.owned && this.state !== 'showroom_display') {
      this.state = 'showroom_display';
      this.vanX = DELIVERY_DEPOT.bayX;
      this.vanZ = DELIVERY_DEPOT.bayZ;
      this.vanYaw = DELIVERY_DEPOT.bayYaw;
      this.speed = 0;
      this.hazardLights = false;
      this.engineRunning = false;
    } else if (this.owned && this.state === 'showroom_display') {
      this.state = 'idle_parked';
      this.currentLocation = 'Car Shop Bay';
      this.currentTaskLabel = 'Starting cash patrol';
      this.autoDispatchTimer = 0.5;
    }
  }

  updateCashVisuals() {
    const inCar = this.worldState.delivery?.inTransitCash || 0;
    if (this.carCashTray) {
      updateMoneyTray(this.carCashTray, inCar, 500);
    }
    if (this.cargoBags) {
      if (this.cargoBags[0]) this.cargoBags[0].visible = inCar >= 15000;
      if (this.cargoBags[1]) this.cargoBags[1].visible = inCar >= 85000;
    }
    if (this.storageTray) {
      updateMoneyTray(this.storageTray, this.worldState.delivery?.storedDeliveredCash || 0, 500);
    }
  }

  updateStoragePileVisual() {
    this.updateCashVisuals();
  }

  // Distance helpers for contextual prompts
  isManagerNearCarShop(mx, mz, radius = 6.2) {
    return Math.hypot(mx - DELIVERY_DEPOT.bayX, mz - DELIVERY_DEPOT.bayZ) <= radius;
  }

  isManagerNearCar(mx, mz, radius = 6.0) {
    return Math.hypot(mx - this.vanX, mz - this.vanZ) <= radius;
  }

  canOrganizerCollectFromCar(mx, mz) {
    return this.owned && (this.worldState.delivery?.inTransitCash || 0) > 0 && this.isManagerNearCar(mx, mz, 6.2);
  }

  isCarFull() {
    return this.owned && (this.worldState.delivery?.inTransitCash || 0) >= CAR_MAX_CAPACITY;
  }

  // Called when Organizer presses "Collect" on the "CAR FULL — Collect Money" top-up banner!
  summonFullCarToOrganizer(audio = null) {
    if (!this.owned || (this.worldState.delivery?.inTransitCash || 0) <= 0) {
      return { ok: false, reason: 'empty' };
    }
    this.pendingStops = [];
    this.activeStop = null;
    this.workerVisible = false;
    this.engineRunning = true;
    this.hazardLights = false;
    this.waypoints = [];
    this.waypointIdx = 0;
    this.lastOrgGoal = null;
    this.state = 'driving_to_organizer';
    this.currentTaskLabel = 'Coming to Organizer with cash';
    audio?.playVanEngineStart?.(12);
    return { ok: true, amount: this.worldState.delivery.inTransitCash };
  }

  // Organizer physically collects money directly from the car!
  collectCashFromCar(audio = null) {
    if (!this.owned) return { ok: false, reason: 'not_owned', amount: 0 };
    const amt = Math.max(0, Math.round(this.worldState.delivery?.inTransitCash || 0));
    if (amt <= 0) return { ok: false, reason: 'empty', amount: 0 };
    const res = this.worldState.completeDeliveryUnload(this.tripTxId);
    if (!res.ok) return res;
    this.tripTxId = null;
    this.hazardLights = false;
    this.updateCashVisuals();
    audio?.playCashCollect?.();
    this._notify(`💵 Collected ₹${res.amount.toLocaleString('en-IN')} to Money Storage! Vehicle reset to ₹0 / ₹2,00,000.`);

    // Resume automatic counter collection duties cleanly!
    const more = this.getEligibleCounters();
    if (more.length > 0) {
      this._dispatchStops(more, 'all');
    } else {
      const distShop = Math.hypot(this.vanX - DELIVERY_DEPOT.bayX, this.vanZ - DELIVERY_DEPOT.bayZ);
      if (distShop > 6.5) {
        this._startReturnToCarShop();
      } else {
        this.state = 'idle_parked';
        this.autoDispatchTimer = 2.0;
      }
    }
    return res;
  }

  _isNodeAllowed(node) {
    if (!node) return false;
    if (!this.worldState.isTier1Complete() && !isPointNorthOfTier1Fence(node.x, node.z)) {
      return false;
    }
    return true;
  }

  _nearestRoadNode(x, z, allowFn) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.nav.nodes.length; i++) {
      const n = this.nav.nodes[i];
      if (allowFn && !allowFn(n)) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  getAllCounters(onlyWithCash = false) {
    const out = [];
    const allow = (n) => this._isNodeAllowed(n);

    const entryCash = Math.round(this.worldState.ticketCounterCash || 0);
    if (!onlyWithCash || entryCash > 0) {
      const ex = this.archSystem?.entryMeta?.x ?? 1.8;
      const ez = this.archSystem?.entryMeta?.z ?? -79.2;
      const nIdx = this._nearestRoadNode(ex, -73, allow);
      out.push({
        key: 'main_entry',
        label: 'Main Entry Counter',
        cash: entryCash,
        standPos: { x: ex + 1.4, z: ez },
        parkNodeIdx: nIdx,
        parkPos: { x: this.nav.nodes[nIdx].x, z: this.nav.nodes[nIdx].z }
      });
    }

    // Find nearest road node that stays CLEAR of the counter's queue slots (never park on top of a shop queue!)
    const findClearRoadNode = (cx, cz, queueSlots = [], minQueueDist = 5.6) => {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < this.nav.nodes.length; i++) {
        const n = this.nav.nodes[i];
        if (!allow(n)) continue;
        let qOk = true;
        for (let q = 0; q < queueSlots.length; q++) {
          if (Math.hypot(n.x - queueSlots[q].x, n.z - queueSlots[q].z) < minQueueDist) {
            qOk = false;
            break;
          }
        }
        if (!qOk) continue;
        const d = Math.hypot(n.x - cx, n.z - cz);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best >= 0 ? best : this._nearestRoadNode(cx, cz, allow);
    };

    for (const enc of ENCLOSURE_SPECS) {
      if (!this.worldState.isEnclosureUnlocked(enc.id) || !enc.viewingCounter) continue;
      const cState = this.worldState.enclosureCounters[enc.id];
      const cash = Math.round(cState?.cash || 0);
      if (onlyWithCash && cash <= 0) continue;
      const vc = enc.viewingCounter;
      const yaw = vc.boothYaw || 0;
      const standDist = (vc.boothHalfW ?? 1.0) + 0.45;
      const nIdx = findClearRoadNode(vc.boothPos.x, vc.boothPos.z, vc.queueSlots || [], 4.8);
      out.push({
        key: `vc_${enc.id}`,
        label: cState?.counterName || `${enc.shortName} Counter`,
        cash,
        standPos: { x: vc.boothPos.x + Math.cos(yaw) * standDist, z: vc.boothPos.z - Math.sin(yaw) * standDist },
        parkNodeIdx: nIdx,
        parkPos: { x: this.nav.nodes[nIdx].x, z: this.nav.nodes[nIdx].z }
      });
    }

    for (const shop of this.shopSystem?.shops || []) {
      if (!this.worldState.isShopUnlocked(shop.spec.id)) continue;
      const sState = this.worldState.shopCounters[shop.spec.id];
      const cash = Math.round(sState?.cash || 0);
      if (onlyWithCash && cash <= 0) continue;
      const yaw = shop.spec.rotY || 0;
      const lx = shop.spec.w * 0.5 + 0.35;
      const lz = 0.25; // Front half of open right (+X) doorway, clear of back wall shelves!
      const nIdx = shop.spec.id === 'gift_shop'
        ? findClearRoadNode(-2.0, -55.0, shop.queueSlots || [], 7.5)
        : findClearRoadNode(shop.spec.center.x, shop.spec.center.z, shop.queueSlots || [], 5.6);
      out.push({
        key: `shop_${shop.spec.id}`,
        label: shop.spec.name,
        cash,
        standPos: {
          x: shop.spec.center.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
          z: shop.spec.center.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)
        },
        parkNodeIdx: nIdx,
        parkPos: { x: this.nav.nodes[nIdx].x, z: this.nav.nodes[nIdx].z }
      });
    }

    for (const st of this.trainSystem?.stations || []) {
      const trainId = st.id === 'east_station' ? 'train_2' : 'train_1';
      if (!this.worldState.isTrainUnlocked(trainId) && !this.worldState.isTrainUnlocked('train_1') && !this.worldState.isTrainUnlocked('train_2')) {
        continue;
      }
      const tc = this.worldState.trainCounters[st.id];
      const cash = Math.round(tc?.cash || 0);
      if (onlyWithCash && cash <= 0) continue;
      const nIdx = this._nearestRoadNode(st.boothPos.x, st.boothPos.z, allow);
      out.push({
        key: `train_${st.id}`,
        label: st.name,
        cash,
        standPos: { x: st.boothPos.x + 1.5, z: st.boothPos.z },
        parkNodeIdx: nIdx,
        parkPos: { x: this.nav.nodes[nIdx].x, z: this.nav.nodes[nIdx].z }
      });
    }

    return out;
  }

  getEligibleCounters() {
    return this.getAllCounters(true);
  }

  _buildWaypointsToNode(targetNodeIdx) {
    const allow = (n) => this._isNodeAllowed(n);
    const startIdx = this._nearestRoadNode(this.vanX, this.vanZ, allow);
    const nodeIds = shortestRoadPath(this.nav.nodes, startIdx, targetNodeIdx, allow);
    const wps = nodeIds.map((idx) => ({ x: this.nav.nodes[idx].x, z: this.nav.nodes[idx].z }));
    // If leaving the Car Shop bay, smoothly guide down the paved driveway apron first!
    if (Math.hypot(this.vanX - DELIVERY_DEPOT.bayX, this.vanZ - DELIVERY_DEPOT.bayZ) < 3.2) {
      wps.unshift({ x: DELIVERY_DEPOT.drivewayExitX, z: DELIVERY_DEPOT.drivewayExitZ });
    }
    return wps;
  }

  _dispatchStops(stops, mode = 'all') {
    if (!this.worldState.isDeliveryManHired()) return { ok: false, reason: 'not_owned' };
    if (this.state !== 'idle_parked' && this.state !== 'resting' && this.state !== 'waiting_at_organizer') {
      return { ok: false, reason: 'busy' };
    }
    const valid = stops.filter((s) => this.worldState.getCounterCashByKey(s.key) > 0);
    if (valid.length === 0) return { ok: false, reason: 'no_cash' };
    if ((this.worldState.delivery?.inTransitCash || 0) >= CAR_MAX_CAPACITY) {
      this.state = 'car_full_waiting';
      return { ok: false, reason: 'car_full' };
    }

    if (!this.tripTxId) {
      this.tripTxId = this.worldState.generateDeliveryTxId('trip');
      this.worldState.delivery.activeTask = {
        txId: this.tripTxId,
        mode,
        items: [],
        startedDay: this.worldState.day,
        startedTime: this.worldState.timeOfDay
      };
    }
    this.pendingStops = valid;
    this.activeStop = valid.shift();
    this.hazardLights = false;
    this.currentTaskLabel = valid.length > 0
      ? `Collecting ${this.activeStop.label} (+${valid.length} more)`
      : `Collecting ${this.activeStop.label}`;
    this.state = 'entering_van';
    this.stateTimer = 0.45;
    this.worldState.save();
    return { ok: true, count: valid.length + 1, txId: this.tripTxId };
  }

  assignSingleCounter(key) {
    const found = this.getEligibleCounters().find((c) => c.key === key);
    if (!found) return { ok: false, reason: 'no_cash' };
    return this._dispatchStops([found], 'single');
  }

  assignMultipleCounters(keys) {
    const set = new Set(keys || []);
    return this._dispatchStops(this.getEligibleCounters().filter((c) => set.has(c.key)), 'multiple');
  }

  assignAllEligibleCounters() {
    return this._dispatchStops(this.getEligibleCounters(), 'all');
  }

  // Bring collected cash directly to the Organizer (manager) and honk!
  returnToStorage() {
    if (!this.worldState.isDeliveryManHired()) return { ok: false, reason: 'not_owned' };
    if ((this.worldState.delivery?.inTransitCash || 0) <= 0) {
      this._startReturnToCarShop();
      return { ok: true };
    }
    this.pendingStops = [];
    this.activeStop = null;
    this.state = 'driving_to_organizer';
    this.waypoints = [];
    this.waypointIdx = 0;
    this.lastOrgGoal = null;
    this.workerVisible = false;
    this.engineRunning = true;
    this.currentTaskLabel = 'Driving to Organizer with cash';
    return { ok: true };
  }

  _startReturnToCarShop() {
    const allow = (n) => this._isNodeAllowed(n);
    const gateNode = this._nearestRoadNode(DELIVERY_DEPOT.drivewayExitX, DELIVERY_DEPOT.drivewayExitZ, allow);
    const wps = this._buildWaypointsToNode(gateNode);
    wps.push({ x: DELIVERY_DEPOT.bayX, z: DELIVERY_DEPOT.bayZ, yaw: DELIVERY_DEPOT.bayYaw });
    this.waypoints = wps;
    this.waypointIdx = 0;
    this.workerVisible = false;
    this.hazardLights = false;
    this.engineRunning = true;
    this.currentTaskLabel = 'Returning to Car Shop';
    this.state = 'driving_to_shop';
  }

  _notify(msg) {
    if (typeof this.onNotify === 'function') this.onNotify(msg);
  }

  update(dt, manager = null, visitorSystem = null, trainSystem = null, audio = null) {
    this.syncVisibility();
    this.updateCashVisuals();
    this.simTime += dt;
    this.blinkPhase += dt * 5.2;

    if (!this.owned) {
      // Showroom display gleam!
      this.doorOpenAmt = 0;
      this.hazardLights = false;
      this.brakeGlow = 0;
      this.turnDir = 0;
      this._syncVanVisuals(dt);
      audio?.updateVanEngineAudio?.(dt, { active: false });
      return;
    }

    const mgrDist = manager ? Math.hypot(manager.x - this.vanX, manager.z - this.vanZ) : 999;

    // Keep passing visitors steering cleanly around the stationary vehicle using available gaps!
    if (visitorSystem?.detectAndReactToVan && this.state !== 'showroom_display' && this.state !== 'driving_to_counter' && this.state !== 'driving_to_organizer' && this.state !== 'driving_to_shop') {
      visitorSystem.detectAndReactToVan(this.vanX, this.vanZ, this.vanYaw, 0, false, dt, true);
    }

    switch (this.state) {
      case 'idle_parked':
      case 'resting': {
        this.speed = 0;
        this.engineRunning = false;
        this.hazardLights = false;
        this.doorOpenAmt = THREE.MathUtils.lerp(this.doorOpenAmt, 0, Math.min(1, dt * 5));
        this.workerVisible = true;
        this.workerCarryingBag = false;
        this.workerX = DELIVERY_DEPOT.workerStandX;
        this.workerZ = DELIVERY_DEPOT.workerStandZ;
        this.workerYaw = DELIVERY_DEPOT.bayYaw;
        this.currentLocation = 'Car Shop Bay';

        if ((this.worldState.delivery.inTransitCash || 0) >= CAR_MAX_CAPACITY) {
          this.hazardLights = true;
          this.state = 'car_full_waiting';
          this.currentTaskLabel = `CAR FULL (₹${this.worldState.delivery.inTransitCash.toLocaleString('en-IN')}) — Press Collect!`;
          break;
        }

        // AUTO-SWEEP all unlocked counters that have cash waiting until car reaches capacity!
        this.autoDispatchTimer -= dt;
        if (this.autoDispatchTimer <= 0) {
          this.autoDispatchTimer = 1.6;
          const eligible = this.getEligibleCounters();
          if (eligible.length > 0) {
            this._dispatchStops(eligible, 'all');
          } else {
            this.currentTaskLabel = 'Waiting for counters to earn cash';
          }
        }
        break;
      }

      case 'car_full_waiting': {
        this.speed = 0;
        this.engineRunning = false;
        this.hazardLights = true;
        this.brakeGlow = 0.4;
        this.doorOpenAmt = THREE.MathUtils.lerp(this.doorOpenAmt, 0, Math.min(1, dt * 4));
        this.currentTaskLabel = `CAR FULL (₹${(this.worldState.delivery.inTransitCash || 0).toLocaleString('en-IN')}) — Press Collect!`;
        break;
      }

      case 'entering_van': {
        this.workerVisible = true;
        const tx = this.vanX + Math.cos(this.vanYaw) * 1.15;
        const tz = this.vanZ - Math.sin(this.vanYaw) * 1.15;
        this._moveWorkerToward(tx, tz, 2.5, dt);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 || Math.hypot(this.workerX - tx, this.workerZ - tz) < 0.3) {
          this.workerVisible = false;
          this.engineRunning = true;
          audio?.playVanEngineStart?.(mgrDist);
          this.waypoints = this._buildWaypointsToNode(this.activeStop.parkNodeIdx);
          this.waypointIdx = 0;
          this.state = 'driving_to_counter';
          this.currentLocation = `En route to ${this.activeStop.label}`;
        }
        break;
      }

      case 'driving_to_counter': {
        const done = this._driveAlongWaypoints(dt, visitorSystem, trainSystem, audio, mgrDist);
        if (done) {
          this.speed = 0;
          this.reversing = false;
          this.currentLocation = this.activeStop.label;
          this.state = 'exiting_van';
          this.stateTimer = 0.4;
        }
        break;
      }

      case 'exiting_van': {
        this.workerVisible = true;
        const sideX = this.vanX + Math.cos(this.vanYaw) * 1.25;
        const sideZ = this.vanZ - Math.sin(this.vanYaw) * 1.25;
        this.workerX = sideX;
        this.workerZ = sideZ;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this.state = 'walking_to_counter';
        break;
      }

      case 'walking_to_counter': {
        if (this._moveWorkerToward(this.activeStop.standPos.x, this.activeStop.standPos.z, 2.8, dt)) {
          this.state = 'collecting_money';
          this.stateTimer = 0.9;
          this.workerWorkAnim = 1;
        }
        break;
      }

      case 'collecting_money': {
        this.workerWorkAnim = 1;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.workerWorkAnim = 0;
          const res = this.worldState.pickupCounterCashForDelivery(
            this.activeStop.key,
            this.activeStop.label,
            this.worldState.generateDeliveryTxId(`pk_${this.activeStop.key}`),
            CAR_MAX_CAPACITY
          );
          if (res.ok) {
            this.workerCarryingBag = true;
            audio?.playMoneyBag?.(mgrDist);
            this.updateCashVisuals();
          }
          this.state = 'walking_to_van_load';
        }
        break;
      }

      case 'walking_to_van_load': {
        const rearX = this.vanX - Math.sin(this.vanYaw) * 2.95;
        const rearZ = this.vanZ - Math.cos(this.vanYaw) * 2.95;
        if (this._moveWorkerToward(rearX, rearZ, 2.6, dt)) {
          this.state = 'loading_van';
          this.stateTimer = 1.05;
          audio?.playVanDoor?.(mgrDist, true);
        }
        break;
      }

      case 'loading_van': {
        this.doorOpenAmt = THREE.MathUtils.lerp(this.doorOpenAmt, 1, Math.min(1, dt * 5));
        this.stateTimer -= dt;
        if (this.stateTimer <= 0.35 && this.workerCarryingBag) {
          this.workerCarryingBag = false;
          audio?.playMoneyBag?.(mgrDist);
        }
        if (this.stateTimer <= 0) {
          audio?.playVanDoor?.(mgrDist, false);
          this.doorOpenAmt = 0.05;
          const inCar = this.worldState.delivery.inTransitCash || 0;

          // When car reaches FULL capacity (≥ CAR_MAX_CAPACITY), stop picking up & pop up "CAR FULL — Collect Money"!
          if (inCar >= CAR_MAX_CAPACITY) {
            this.pendingStops = [];
            this.activeStop = null;
            this.workerVisible = false;
            this.engineRunning = false;
            this.hazardLights = true;
            this.state = 'car_full_waiting';
            this.currentLocation = 'Ready with Full Cash';
            this.currentTaskLabel = `CAR FULL (₹${inCar.toLocaleString('en-IN')}) — Press Collect!`;
            audio?.playOrganizerHorn?.(mgrDist);
            this._notify(`🚗💰 Money Car Full (₹${inCar.toLocaleString('en-IN')})! Press Collect to call it.`);
            break;
          }

          // Pick next stop in queue while still under capacity!
          while (this.pendingStops.length > 0) {
            const nxt = this.pendingStops.shift();
            if (this.worldState.getCounterCashByKey(nxt.key) > 0) {
              this.activeStop = nxt;
              this.waypoints = this._buildWaypointsToNode(nxt.parkNodeIdx);
              this.waypointIdx = 0;
              this.workerVisible = false;
              this.currentTaskLabel = this.pendingStops.length > 0
                ? `Collecting ${nxt.label} (+${this.pendingStops.length} more)`
                : `Collecting ${nxt.label}`;
              this.state = 'driving_to_counter';
              break;
            }
          }
          if (this.state === 'loading_van') {
            this.activeStop = null;
            this.workerVisible = false;
            this._startReturnToCarShop();
          }
        }
        break;
      }

      case 'driving_to_organizer': {
        const ox = manager ? manager.x : 0;
        const oz = manager ? manager.z : -60;
        const allow = (n) => this._isNodeAllowed(n);
        const orgNodeIdx = this._nearestRoadNode(ox, oz, allow);
        const goalPos = this.nav.nodes[orgNodeIdx];

        // Route strictly along the curved stone road graph; dynamically update if Organizer walks away!
        this.orgRerouteTimer -= dt;
        if (
          this.waypoints.length === 0 ||
          this.orgRerouteTimer <= 0 && (!this.lastOrgGoal || Math.hypot(goalPos.x - this.lastOrgGoal.x, goalPos.z - this.lastOrgGoal.z) > 6.5)
        ) {
          this.orgRerouteTimer = 1.6;
          this.lastOrgGoal = { x: goalPos.x, z: goalPos.z };
          this.waypoints = this._buildWaypointsToNode(orgNodeIdx);
          this.waypointIdx = 0;
        }

        this.currentLocation = 'Driving to Organizer';
        const distToOrg = Math.hypot(this.vanX - ox, this.vanZ - oz);
        const reached = distToOrg <= 5.2 || this._driveAlongWaypoints(dt, visitorSystem, trainSystem, audio, mgrDist);
        if (reached) {
          this.speed = 0;
          this.reversing = false;
          this.engineRunning = false;
          this.brakeGlow = 1;
          this.hazardLights = true;
          this.orgHornTimer = 6.2;
          this.currentLocation = 'Near Organizer';
          this.currentTaskLabel = `Honking • Press E to collect ₹${(this.worldState.delivery.inTransitCash || 0).toLocaleString('en-IN')}`;
          this.state = 'waiting_at_organizer';
          audio?.playOrganizerHorn?.(mgrDist);
          this._notify(`🚗📯 Money Car arrived near you! Press E to collect ₹${(this.worldState.delivery.inTransitCash || 0).toLocaleString('en-IN')}.`);
        }
        break;
      }

      case 'waiting_at_organizer': {
        this.speed = 0;
        this.reversing = false;
        this.engineRunning = false; // Stop engine while waiting for Organizer interaction!
        this.brakeGlow = 0.45;
        this.hazardLights = true;
        this.doorOpenAmt = THREE.MathUtils.lerp(this.doorOpenAmt, 0.35, Math.min(1, dt * 3));
        this.orgHornTimer -= dt;
        if (this.orgHornTimer <= 0) {
          this.orgHornTimer = 7.0;
          audio?.playOrganizerHorn?.(mgrDist);
        }
        if (manager && mgrDist > 16.0) {
          this.hazardLights = false;
          this.engineRunning = true;
          this.state = 'driving_to_organizer';
          this.waypoints = [];
          this.lastOrgGoal = null;
        }
        break;
      }

      case 'driving_to_shop': {
        const done = this._driveAlongWaypoints(dt, visitorSystem, trainSystem, audio, mgrDist);
        if (done) {
          this.speed = 0;
          this.reversing = false;
          this.vanYaw = dampAngle(this.vanYaw, DELIVERY_DEPOT.bayYaw, 8, dt);
          this.engineRunning = false;
          this.state = 'idle_parked';
          this.autoDispatchTimer = 2.0;
        }
        break;
      }
    }

    // Persist live vehicle location & state so restarts never lose pose or money
    this.worldState.delivery.vehiclePose = {
      x: +this.vanX.toFixed(2),
      z: +this.vanZ.toFixed(2),
      yaw: +this.vanYaw.toFixed(3),
      state: this.state,
      currentLocation: this.currentLocation
    };

    this._syncVanVisuals(dt);
    this._syncWorkerVisuals();
    audio?.updateVanEngineAudio?.(dt, {
      dist: mgrDist,
      speed: Math.abs(this.speed),
      reversing: this.reversing,
      active: this.engineRunning
    });
  }

  _moveWorkerToward(tx, tz, speed, dt) {
    const dx = tx - this.workerX;
    const dz = tz - this.workerZ;
    const d = Math.hypot(dx, dz);
    if (d < 0.14) return true;
    const step = Math.min(d, speed * dt);
    this.workerX += (dx / d) * step;
    this.workerZ += (dz / d) * step;
    this.workerYaw = dampAngle(this.workerYaw, Math.atan2(dx, dz), 9, dt);
    this.workerWalkPhase += step * 5.6;
    return d - step < 0.14;
  }

  _driveAlongWaypoints(dt, visitorSystem, trainSystem, audio, mgrDist) {
    if (this.waypointIdx >= this.waypoints.length) return true;

    // 1. Advance past any intermediate waypoints already reached or passed behind rear axle (prevents Dubins orbits!)
    while (this.waypointIdx < this.waypoints.length - 1) {
      const wCur = this.waypoints[this.waypointIdx];
      const dxC = wCur.x - this.vanX;
      const dzC = wCur.z - this.vanZ;
      const dC = Math.hypot(dxC, dzC);
      const fwdDot = dxC * Math.sin(this.vanYaw) + dzC * Math.cos(this.vanYaw);
      if (dC < 1.85 || (fwdDot < -0.35 && dC < 3.6)) {
        this.waypointIdx++;
      } else {
        break;
      }
    }

    const wp = this.waypoints[this.waypointIdx];
    const dxEnd = wp.x - this.vanX;
    const dzEnd = wp.z - this.vanZ;
    const distEnd = Math.hypot(dxEnd, dzEnd);
    if (this.waypointIdx === this.waypoints.length - 1 && distEnd < 1.15) {
      if (typeof wp.yaw === 'number') this.vanYaw = dampAngle(this.vanYaw, wp.yaw, 10, dt);
      this.reversing = false;
      this.speed = 0;
      return true;
    }

    // 2. Smooth pure-pursuit lookahead ~2.6m down the curved road spline for silky cornering!
    let aimX = wp.x;
    let aimZ = wp.z;
    if (this.waypointIdx < this.waypoints.length - 1 && distEnd < 2.6) {
      const wpNext = this.waypoints[this.waypointIdx + 1];
      const blend = 1 - Math.min(1, distEnd / 2.6);
      aimX = THREE.MathUtils.lerp(wp.x, wpNext.x, blend * 0.75);
      aimZ = THREE.MathUtils.lerp(wp.z, wpNext.z, blend * 0.75);
    }

    const dx = aimX - this.vanX;
    const dz = aimZ - this.vanZ;
    const targetYaw = Math.atan2(dx, dz);
    const yawErr = normalizeAngle(targetYaw - this.vanYaw);

    // 3. Three-point smooth reversing maneuver if target is sharply behind the car (|yawErr| > 110 deg)
    const shouldReverse = Math.abs(yawErr) > 1.92 && distEnd < 7.0;
    this.turnDir = yawErr > 0.18 ? 1 : yawErr < -0.18 ? -1 : 0;

    // 4. Detect pedestrians ahead FIRST -> slow/brake -> short horn -> pedestrians step aside & cross safely!
    const ped = visitorSystem?.detectAndReactToVan
      ? visitorSystem.detectAndReactToVan(this.vanX, this.vanZ, this.vanYaw, this.speed, this.hornActive || this.pedWaitSecs > 1.2, dt, true)
      : { blocked: false, caution: false, pedestrianCount: 0, closestFwd: 999 };
    this.isBlockedByPedestrian = !shouldReverse && ped.blocked;
    if (this.isBlockedByPedestrian) this.pedWaitSecs += dt;
    else this.pedWaitSecs = 0;

    // 5. Respect closed railroad crossing boom gates
    const lookSign = shouldReverse ? -1 : 1;
    const fwdX = this.vanX + Math.sin(this.vanYaw) * 2.8 * lookSign;
    const fwdZ = this.vanZ + Math.cos(this.vanYaw) * 2.8 * lookSign;
    this.isBlockedByCrossing = Boolean(trainSystem?.checkCrossingBlock?.(this.vanX, this.vanZ, fwdX, fwdZ, 1.35));

    // 6. Compute realistic target velocity (anti-deadlock slow creep if blocking peds linger > 3.6s well clear of bumper!)
    const blkFwd = ped.closestBlockingFwd ?? ped.closestFwd;
    const canCreepPast = this.pedWaitSecs > 3.6 && blkFwd > 2.95;
    let desiredSpeed = shouldReverse ? -1.85 : (Math.abs(yawErr) > 0.6 ? 2.8 : 6.0);
    if (this.isBlockedByCrossing || (!shouldReverse && ped.blocked && !canCreepPast)) {
      desiredSpeed = 0;
    } else if (!shouldReverse && (ped.caution || canCreepPast)) {
      desiredSpeed = Math.min(desiredSpeed, canCreepPast ? 1.45 : 2.2);
    }
    if (!shouldReverse && this.waypointIdx === this.waypoints.length - 1 && distEnd < 4.5) {
      desiredSpeed = Math.min(desiredSpeed, Math.max(1.1, distEnd * 0.85));
    }

    // 7. Realistic SHORT dual-tone horn ONLY when blocked by pedestrians
    if (this.hornTimer > 0) this.hornTimer = Math.max(0, this.hornTimer - dt);
    if (this.isBlockedByPedestrian && !this.isBlockedByCrossing) {
      this.hornActive = true;
      if (this.hornTimer <= 0) {
        const played = audio?.playVanHorn?.(mgrDist);
        if (played !== false) this.hornTimer = 3.0;
      }
    } else {
      this.hornActive = false;
    }

    // 8. Smooth acceleration / gradual braking & chassis suspension dive/squat
    const prevSpeed = this.speed;
    const rate = Math.abs(desiredSpeed) < Math.abs(this.speed) ? 6.8 : 3.4;
    if (this.speed < desiredSpeed) this.speed = Math.min(desiredSpeed, this.speed + rate * dt);
    else this.speed = Math.max(desiredSpeed, this.speed - rate * dt);
    this.reversing = this.speed < -0.15;

    const braking = (desiredSpeed === 0 && Math.abs(prevSpeed) > 0.25) || (Math.abs(this.speed) < Math.abs(prevSpeed) - 0.04);
    this.brakeGlow = THREE.MathUtils.lerp(this.brakeGlow, braking ? 1 : 0, Math.min(1, dt * 10));
    if (braking && !this.wasBraking && Math.abs(prevSpeed) > 2.2) audio?.playVanBrake?.(mgrDist);
    this.wasBraking = braking;

    // 9. Realistic steering kinematics (accurate rear steering during 3-point reverse maneuvers!)
    if (Math.abs(this.speed) > 0.08) {
      const steerTargetErr = this.reversing ? normalizeAngle(targetYaw + Math.PI - this.vanYaw) : yawErr;
      const steerMag = Math.min(1, Math.abs(steerTargetErr) / 0.85);
      const turnRate = (this.reversing ? 2.6 : 3.6) * (0.45 + 0.55 * Math.min(1, Math.abs(this.speed) / 2.2));
      if (this.reversing) {
        const revSign = steerTargetErr >= 0 ? 1 : -1;
        this.vanYaw = normalizeAngle(this.vanYaw + revSign * steerMag * turnRate * dt);
      } else {
        this.vanYaw = dampAngle(this.vanYaw, targetYaw, turnRate, dt);
      }
      this.steerAngle = THREE.MathUtils.lerp(
        this.steerAngle,
        THREE.MathUtils.clamp(steerTargetErr, -0.58, 0.58),
        Math.min(1, dt * 8)
      );
    } else {
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, Math.min(1, dt * 6));
    }

    const moveDist = this.speed * dt;
    let nx = this.vanX + Math.sin(this.vanYaw) * moveDist;
    let nz = this.vanZ + Math.cos(this.vanYaw) * moveDist;
    if (this.collisionWorld) {
      const safe = this.collisionWorld.resolveStatic(nx, nz, 0.95, { skipQueueBars: true, ignoreQueueRails: true });
      nx = safe.x;
      nz = safe.z;
    }
    this.vanX = nx;
    this.vanZ = nz;
    this.wheelSpin += moveDist / 0.37;

    const targetPitch = braking ? 0.022 : this.speed > prevSpeed + 0.02 ? -0.015 : 0;
    const targetRoll = THREE.MathUtils.clamp(-yawErr * 0.044 * Math.min(1, Math.abs(this.speed) / 4), -0.032, 0.032);
    this.suspPitch = THREE.MathUtils.lerp(this.suspPitch, targetPitch, Math.min(1, dt * 6));
    this.suspRoll = THREE.MathUtils.lerp(this.suspRoll, targetRoll, Math.min(1, dt * 6));
    return false;
  }

  _syncVanVisuals(dt) {
    if (!this.vanGroup) return;
    const gy = getWalkableSurfaceY(this.vanX, this.vanZ);
    this.vanGroup.position.set(this.vanX, gy, this.vanZ);
    this.vanGroup.rotation.y = this.vanYaw;

    if (this.vanBodyPivot) {
      const roadVib = this.engineRunning ? Math.sin(this.simTime * 34.0) * 0.004 : 0;
      this.vanBodyPivot.position.y = roadVib;
      this.vanBodyPivot.rotation.x = this.suspPitch;
      this.vanBodyPivot.rotation.z = this.suspRoll;
    }
    if (this.wheelSpinGroups) {
      for (const wg of this.wheelSpinGroups) wg.rotation.x = this.wheelSpin;
    }
    if (this.frontSteerPivots) {
      for (const sp of this.frontSteerPivots) sp.rotation.y = this.steerAngle;
    }
    if (this.leftDoorPivot && this.rightDoorPivot) {
      const swing = this.doorOpenAmt * 1.85;
      this.leftDoorPivot.rotation.y = -swing;
      this.rightDoorPivot.rotation.y = swing;
    }
    if (this.brakeLightMat) {
      this.brakeLightMat.emissiveIntensity = 0.2 + this.brakeGlow * 1.85;
    }
    const blinkOn = Math.sin(this.blinkPhase) > 0;
    const leftOn = (this.hazardLights || this.turnDir < 0) && blinkOn;
    const rightOn = (this.hazardLights || this.turnDir > 0) && blinkOn;
    if (this.leftIndMat) this.leftIndMat.emissiveIntensity = leftOn ? 1.75 : 0;
    if (this.rightIndMat) this.rightIndMat.emissiveIntensity = rightOn ? 1.75 : 0;
    if (dt > 0) this.doorOpenAmt = THREE.MathUtils.clamp(this.doorOpenAmt, 0, 1);
  }

  _syncWorkerVisuals() {
    if (!this.workerGroup) return;
    const gy = getWalkableSurfaceY(this.workerX, this.workerZ);
    this.workerGroup.position.set(this.workerX, gy, this.workerZ);
    this.workerGroup.rotation.y = this.workerYaw;

    const moving = this.state === 'walking_to_counter' || this.state === 'walking_to_van_load' || this.state === 'entering_van';
    const swing = moving ? Math.sin(this.workerWalkPhase) * 0.45 : 0;
    this.wLegL.rotation.x = swing;
    this.wLegR.rotation.x = -swing;
    this.wArmL.rotation.x = -swing * 0.65;
    this.wArmR.rotation.x = this.workerCarryingBag ? -0.25 : this.workerWorkAnim ? -0.85 : swing * 0.65;
    if (this.wMoneyBag) this.wMoneyBag.visible = this.workerCarryingBag;
  }

  getStatusSnapshot() {
    const dv = this.worldState.delivery;
    return {
      hired: Boolean(dv.hired),
      workerName: dv.workerName,
      assignedVan: dv.assignedVan,
      hireCost: DELIVERY_MAN_COST,
      salary: DELIVERY_MAN_SALARY,
      status: STATUS_LABELS[this.state] || 'Waiting',
      rawState: this.state,
      carFull: (dv.inTransitCash || 0) >= CAR_MAX_CAPACITY,
      maxCapacity: CAR_MAX_CAPACITY,
      location: this.currentLocation,
      currentCounter: this.activeStop?.label || 'None',
      countersVisited: dv.countersVisited || 0,
      totalCollected: dv.totalCollected || 0,
      task: this.currentTaskLabel,
      inTransitCash: dv.inTransitCash,
      storedDeliveredCash: dv.storedDeliveredCash,
      completedDeliveries: dv.completedDeliveries,
      totalDelivered: dv.totalDelivered,
      blockedByPedestrian: this.isBlockedByPedestrian,
      history: dv.history || [],
      eligibleCounters: this.getEligibleCounters()
    };
  }
}
