import * as THREE from 'three';
import {
  ENCLOSURE_SPECS,
  buildNavGraph,
  getTerrainHeight
} from './ZooLayout.js';
import { isPointNorthOfTier1Fence } from '../data/ProgressionConfig.js';
import { createMoneyTray, updateMoneyTray } from './MoneyPileHelper.js';
import { DELIVERY_MAN_COST, DELIVERY_MAN_SALARY } from '../core/WorldState.js';

// Verified road-clear starter zone parking bay & compact Money Storage Drop-Off Pad
export const DELIVERY_DEPOT = {
  bayX: -9.5,
  bayZ: -66.8,
  bayYaw: 0.0, // Parked facing +Z toward central concourse road
  padX: -9.5,
  padZ: -70.6, // Compact Money Storage unloading pallet just behind the bay
  workerStandX: -7.5,
  workerStandZ: -66.8
};

const STATUS_LABELS = {
  idle_parked: 'Available',
  resting: 'Resting',
  entering_van: 'Driving to counter',
  driving_to_counter: 'Driving to counter',
  parking_at_counter: 'Driving to counter',
  exiting_van: 'Collecting money',
  walking_to_counter: 'Collecting money',
  collecting_money: 'Collecting money',
  walking_to_van_load: 'Loading money',
  loading_van: 'Loading money',
  returning_to_van_after_load: 'Loading money',
  driving_to_storage: 'Returning to storage',
  parking_at_storage: 'Returning to storage',
  unloading_van: 'Unloading money',
  returning_driver: 'Available'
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
  ctx.fillText(title, w / 2, subtitle ? h * 0.46 : h * 0.6);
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

function makeVanLiveryTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3f6f8';
  ctx.fillRect(0, 0, 512, 192);
  // Crisp emerald lower stripe
  ctx.fillStyle = '#0d5e45';
  ctx.fillRect(0, 128, 512, 64);
  ctx.fillStyle = '#f5b942';
  ctx.fillRect(0, 118, 512, 10);
  // Shield logo
  ctx.fillStyle = '#0d5e45';
  ctx.beginPath();
  ctx.moveTo(64, 30);
  ctx.lineTo(104, 44);
  ctx.lineTo(100, 86);
  ctx.lineTo(64, 108);
  ctx.lineTo(28, 86);
  ctx.lineTo(24, 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5b942';
  ctx.font = 'bold 42px Outfit, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('₹', 64, 82);
  // Clear MONEY DELIVERY text
  ctx.fillStyle = '#0f2d1f';
  ctx.textAlign = 'left';
  ctx.font = 'bold 42px Outfit, Arial, sans-serif';
  ctx.fillText('MONEY DELIVERY', 124, 72);
  ctx.fillStyle = '#475569';
  ctx.font = '600 20px Inter, Arial, sans-serif';
  ctx.fillText('WILDPARK SECURED CASH TRANSIT', 126, 102);
  ctx.fillStyle = '#dcfce7';
  ctx.font = 'bold 20px Outfit, Arial, sans-serif';
  ctx.fillText('DL-01-ZD-500  •  ARMORED COURIER', 126, 166);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBayStencilTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 768;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#31373d';
  ctx.fillRect(0, 0, 512, 768);
  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 18;
  ctx.strokeRect(20, 20, 472, 728);
  ctx.save();
  ctx.translate(256, 390);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px Outfit, Arial, sans-serif';
  ctx.fillText('MONEY', 0, -28);
  ctx.fillText('DELIVERY', 0, 26);
  ctx.fillStyle = 'rgba(245, 185, 66, 0.85)';
  ctx.font = 'bold 30px Outfit, Arial, sans-serif';
  ctx.fillText('VAN BAY #1', 0, 78);
  ctx.restore();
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

function bfsRoadPath(nodes, startIdx, goalIdx, allowFn) {
  if (startIdx === goalIdx) return [goalIdx];
  const visited = new Uint8Array(nodes.length);
  const parent = new Int16Array(nodes.length).fill(-1);
  const q = [startIdx];
  visited[startIdx] = 1;
  while (q.length > 0) {
    const cur = q.shift();
    if (cur === goalIdx) break;
    const edges = nodes[cur].edges;
    for (let i = 0; i < edges.length; i++) {
      const nxt = edges[i];
      if (!visited[nxt] && (!allowFn || nxt === goalIdx || allowFn(nodes[nxt]))) {
        visited[nxt] = 1;
        parent[nxt] = cur;
        q.push(nxt);
      }
    }
  }
  const path = [];
  let c = goalIdx;
  while (c !== -1) {
    path.push(c);
    if (c === startIdx) break;
    c = parent[c];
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

    this.nav = buildNavGraph();
    this.state = 'idle_parked';
    this.stateTimer = 0;
    this.currentLocation = 'Money Storage Depot';
    this.currentTaskLabel = 'Standing by';

    // Van kinematics
    this.vanX = DELIVERY_DEPOT.bayX;
    this.vanZ = DELIVERY_DEPOT.bayZ;
    this.vanYaw = DELIVERY_DEPOT.bayYaw;
    this.speed = 0;
    this.targetSpeed = 0;
    this.reversing = false;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.doorOpenAmt = 0; // 0 = closed, 1 = open
    this.brakeGlow = 0;
    this.turnDir = 0; // -1 left, 0 none, +1 right
    this.blinkPhase = 0;
    this.suspPitch = 0;
    this.suspRoll = 0;
    this.hornTimer = 0;
    this.hornActive = false;
    this.isBlockedByPedestrian = false;
    this.isBlockedByCrossing = false;
    this.engineRunning = false;
    this.wasBraking = false;

    // Worker kinematics
    this.workerX = DELIVERY_DEPOT.workerStandX;
    this.workerZ = DELIVERY_DEPOT.workerStandZ;
    this.workerYaw = 0;
    this.workerWalkPhase = 0;
    this.workerCarryingBag = false;
    this.workerVisible = true;
    this.workerWorkAnim = 0;

    // Active route & multi-counter delivery queue
    this.pendingStops = []; // [{ key, label, standPos, parkPos, nodeIdx }]
    this.activeStop = null;
    this.waypoints = [];
    this.waypointIdx = 0;
    this.tripTxId = null;

    this.onNotify = null; // Optional callback(msg)

    // Only create 3D meshes when running inside browser/WebGL scene
    if (this.scene) {
      this.buildDepotAndStoragePad();
      this.buildVanMesh();
      this.buildWorkerMesh();
      this.syncVisibility();
      this.updateStoragePileVisual();
    }

    // Safe reload recovery: if player closed game mid-delivery with money in transit, immediately return & unload!
    if (this.worldState.isDeliveryManHired() && this.worldState.delivery.inTransitCash > 0) {
      this.tripTxId = this.worldState.delivery.activeTask?.txId || this.worldState.generateDeliveryTxId('rec');
      this.workerVisible = false;
      this.workerCarryingBag = true;
      this.engineRunning = true;
      this.currentLocation = 'En route (Recovered)';
      this.currentTaskLabel = 'Returning recovered cash to Money Storage';
      // Start near the bay entrance so van cleanly parks & unloads right away without ever losing cash
      this.vanX = DELIVERY_DEPOT.bayX;
      this.vanZ = DELIVERY_DEPOT.bayZ + 5.5;
      this.vanYaw = Math.PI;
      this.waypoints = [{ x: DELIVERY_DEPOT.bayX, z: DELIVERY_DEPOT.bayZ, yaw: DELIVERY_DEPOT.bayYaw }];
      this.waypointIdx = 0;
      this.state = 'driving_to_storage';
    }
  }

  buildDepotAndStoragePad() {
    const grp = new THREE.Group();
    grp.userData.noGrayscale = true;
    const baseY = Math.max(0.05, getTerrainHeight(DELIVERY_DEPOT.bayX, DELIVERY_DEPOT.bayZ));

    // Asphalt/Concrete Van Parking Bay with crisp ground markings
    const bayTex = makeBayStencilTexture();
    const bayMat = new THREE.MeshStandardMaterial({
      map: bayTex,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const baySlab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 6.2), bayMat);
    baySlab.position.set(DELIVERY_DEPOT.bayX, baseY - 0.01, DELIVERY_DEPOT.bayZ);
    baySlab.receiveShadow = true;
    grp.add(baySlab);

    // Compact Money Storage Unloading Pad behind the bay (NO bulky obstructing room!)
    const padMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#0d5e45', roughness: 0.5, metalness: 0.25 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.35, metalness: 0.72 });

    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 2.2), padMat);
    pad.position.set(DELIVERY_DEPOT.padX, baseY + 0.05, DELIVERY_DEPOT.padZ);
    pad.receiveShadow = true;
    grp.add(pad);

    // Slim emerald canopy frame + MONEY STORAGE sign overhead (clear sightlines!)
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#0f2d1f', roughness: 0.55, metalness: 0.2 });
    for (const px of [-2.05, 2.05]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.35, 8), trimMat);
      post.position.set(DELIVERY_DEPOT.padX + px, baseY + 1.2, DELIVERY_DEPOT.padZ - 0.9);
      post.castShadow = true;
      grp.add(post);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.16, 0.2), canopyMat);
    headerBar.position.set(DELIVERY_DEPOT.padX, baseY + 2.38, DELIVERY_DEPOT.padZ - 0.9);
    grp.add(headerBar);

    const storageSignTex = makeSignTexture('MONEY STORAGE', 'SECURED DELIVERY DROP-OFF • UNLIMITED', '#0d261b', '#ecfdf5', '#34d399', 512, 128);
    if (storageSignTex) {
      const signMat = new THREE.MeshBasicMaterial({ map: storageSignTex, side: THREE.DoubleSide });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), signMat);
      sign.position.set(DELIVERY_DEPOT.padX, baseY + 2.72, DELIVERY_DEPOT.padZ - 0.86);
      grp.add(sign);
    }

    // Yellow corner safety bollards guarding the storage pad
    const bollardGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.65, 8);
    for (const [bx, bz] of [[-2.05, 0.98], [2.05, 0.98]]) {
      const b = new THREE.Mesh(bollardGeo, brassMat);
      b.position.set(DELIVERY_DEPOT.padX + bx, baseY + 0.34, DELIVERY_DEPOT.padZ + bz);
      b.castShadow = true;
      grp.add(b);
    }

    // Unlimited GPU-instanced green Indian ₹500 cash stack!
    this.storageTray = createMoneyTray({ width: 3.1, depth: 1.3 });
    this.storageTray.root.position.set(DELIVERY_DEPOT.padX, baseY + 0.12, DELIVERY_DEPOT.padZ);
    grp.add(this.storageTray.root);

    this.depotGroup = grp;
    this.scene.add(grp);
  }

  buildVanMesh() {
    const van = new THREE.Group();
    van.userData.dynamic = true;
    van.userData.noGrayscale = true;

    const bodyPivot = new THREE.Group(); // Suspended chassis group (pitch/roll/heave)
    bodyPivot.position.y = 0.0;
    van.add(bodyPivot);
    this.vanBodyPivot = bodyPivot;

    const whitePaint = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.34, metalness: 0.25 });
    const emeraldTrim = new THREE.MeshStandardMaterial({ color: '#0d5e45', roughness: 0.38, metalness: 0.28 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72, metalness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#0f1e2e', roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.84 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.88 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.92, metalness: 0.05 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: '#fff8db', emissive: '#fef3c7', emissiveIntensity: 0.7, roughness: 0.2 });
    this.brakeLightMat = new THREE.MeshStandardMaterial({ color: '#991b1b', emissive: '#ef4444', emissiveIntensity: 0.25, roughness: 0.25 });
    this.leftIndMat = new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 0.0, roughness: 0.3 });
    this.rightIndMat = new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 0.0, roughness: 0.3 });

    // Lower heavy-duty chassis frame
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.26, 4.5), darkTrim);
    chassis.position.set(0, 0.46, 0);
    chassis.castShadow = true;
    bodyPivot.add(chassis);

    // Main Cargo Box (rear z: -2.26 .. +0.62)
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1.56, 2.86), whitePaint);
    cargo.position.set(0, 1.38, -0.82);
    cargo.castShadow = true;
    cargo.receiveShadow = true;
    bodyPivot.add(cargo);

    // Emerald roof fairing / cab spoiler & side accent stripe
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 2.94), emeraldTrim);
    roofCap.position.set(0, 2.22, -0.78);
    roofCap.castShadow = true;
    bodyPivot.add(roofCap);

    // High-contrast "MONEY DELIVERY" livery panels on left & right sides
    const liveryTex = makeVanLiveryTexture();
    if (liveryTex) {
      const livMat = new THREE.MeshBasicMaterial({ map: liveryTex });
      const leftPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 1.04), livMat);
      leftPanel.rotation.y = -Math.PI / 2;
      leftPanel.position.set(-1.005, 1.38, -0.82);
      bodyPivot.add(leftPanel);

      const rightPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 1.04), livMat);
      rightPanel.rotation.y = Math.PI / 2;
      rightPanel.position.set(1.005, 1.38, -0.82);
      bodyPivot.add(rightPanel);
    }

    // Rear recessed dark interior visible when cargo doors swing open!
    const cargoInterior = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.32, 0.18), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 }));
    cargoInterior.position.set(0, 1.32, -2.2);
    bodyPivot.add(cargoInterior);

    // Hinged Rear Cargo Doors (swing smoothly outward during load/unload!)
    const rearSignTex = makeSignTexture('MONEY DELIVERY', 'KEEP CLEAR', '#0d5e45', '#f8fafc', '#f5b942', 256, 256);
    const doorMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, metalness: 0.25 });
    const rearPanelMat = rearSignTex ? new THREE.MeshBasicMaterial({ map: rearSignTex }) : doorMat;

    this.leftDoorPivot = new THREE.Group();
    this.leftDoorPivot.position.set(-0.88, 1.34, -2.26);
    const lDoor = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.36, 0.08), doorMat);
    lDoor.position.set(0.43, 0, -0.02);
    lDoor.castShadow = true;
    this.leftDoorPivot.add(lDoor);
    const lSign = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), rearPanelMat);
    lSign.rotation.y = Math.PI;
    lSign.position.set(0.43, 0.08, -0.065);
    this.leftDoorPivot.add(lSign);
    bodyPivot.add(this.leftDoorPivot);

    this.rightDoorPivot = new THREE.Group();
    this.rightDoorPivot.position.set(0.88, 1.34, -2.26);
    const rDoor = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.36, 0.08), doorMat);
    rDoor.position.set(-0.43, 0, -0.02);
    rDoor.castShadow = true;
    this.rightDoorPivot.add(rDoor);
    const rHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.05), chromeMat);
    rHandle.position.set(-0.74, -0.05, -0.08);
    this.rightDoorPivot.add(rHandle);
    bodyPivot.add(this.rightDoorPivot);

    // Front Driver Cab (z: +0.62 .. +1.68)
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.44, 1.12), whitePaint);
    cab.position.set(0, 1.32, 1.15);
    cab.castShadow = true;
    bodyPivot.add(cab);

    const cabEmeraldBand = new THREE.Mesh(new THREE.BoxGeometry(1.97, 0.22, 1.14), emeraldTrim);
    cabEmeraldBand.position.set(0, 0.72, 1.15);
    bodyPivot.add(cabEmeraldBand);

    // Sloped Engine Hood (z: +1.66 .. +2.28)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 0.68), whitePaint);
    hood.position.set(0, 0.94, 1.98);
    hood.rotation.x = 0.14;
    hood.castShadow = true;
    bodyPivot.add(hood);

    // Windshield (angled tinted glass)
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.66), glassMat);
    windshield.position.set(0, 1.62, 1.72);
    windshield.rotation.x = -0.24;
    bodyPivot.add(windshield);

    // Side Cab Windows + Wing Mirrors
    for (const sx of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.56), glassMat);
      win.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      win.position.set(sx * 0.98, 1.56, 1.16);
      bodyPivot.add(win);

      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), darkTrim);
      mirrorArm.position.set(sx * 1.06, 1.42, 1.48);
      bodyPivot.add(mirrorArm);
      const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.12), darkTrim);
      mirrorHousing.position.set(sx * 1.15, 1.44, 1.48);
      bodyPivot.add(mirrorHousing);
    }

    // Front Bumper, Grille & Chrome Emblem
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 0.18), darkTrim);
    bumperF.position.set(0, 0.48, 2.34);
    bodyPivot.add(bumperF);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.08), darkTrim);
    grille.position.set(0, 0.86, 2.32);
    bodyPivot.add(grille);
    for (let s = -1; s <= 1; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.1), chromeMat);
      slat.position.set(0, 0.86 + s * 0.1, 2.34);
      bodyPivot.add(slat);
    }

    // Rear Bumper + Step
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.18, 0.2), darkTrim);
    bumperR.position.set(0, 0.44, -2.32);
    bodyPivot.add(bumperR);

    // Headlights & Front Turn Indicators
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headlightMat);
      hl.position.set(sx * 0.68, 0.86, 2.33);
      bodyPivot.add(hl);

      const indF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.09), sx < 0 ? this.leftIndMat : this.rightIndMat);
      indF.position.set(sx * 0.89, 0.86, 2.32);
      bodyPivot.add(indF);

      // Rear brake lights + turn indicators
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.06), this.brakeLightMat);
      brk.position.set(sx * 0.92, 0.94, -2.28);
      bodyPivot.add(brk);

      const indR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), sx < 0 ? this.leftIndMat : this.rightIndMat);
      indR.position.set(sx * 0.92, 1.18, -2.28);
      bodyPivot.add(indR);
    }

    // Amber Roof Safety Beacon Strip
    const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.22), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.45, roughness: 0.25 }));
    beaconBar.position.set(0, 2.32, 1.05);
    bodyPivot.add(beaconBar);

    // 4 Realistic Rotating Wheels (front pair has steering pivots!)
    const wheelR = 0.36;
    const tyreGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.24, 18);
    const rimGeo = new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.26, 12);
    const hubGeo = new THREE.BoxGeometry(0.28, wheelR * 0.9, 0.08);

    this.wheelSpinGroups = [];
    this.frontSteerPivots = [];
    const wheelCoords = [
      { x: -0.94, z: 1.48, front: true },
      { x: 0.94, z: 1.48, front: true },
      { x: -0.94, z: -1.36, front: false },
      { x: 0.94, z: -1.36, front: false }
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
      const spoke = new THREE.Mesh(hubGeo, darkTrim);
      spinGrp.add(spoke);
      steerPivot.add(spinGrp);
      van.add(steerPivot);
      this.wheelSpinGroups.push(spinGrp);
      if (wc.front) this.frontSteerPivots.push(steerPivot);
    }

    this.vanGroup = van;
    this.vanGroup.position.set(this.vanX, Math.max(0.05, getTerrainHeight(this.vanX, this.vanZ)), this.vanZ);
    this.vanGroup.rotation.y = this.vanYaw;
    this.scene.add(van);
  }

  buildWorkerMesh() {
    const root = new THREE.Group();
    root.userData.dynamic = true;
    root.userData.noGrayscale = true;

    const uniformMat = new THREE.MeshStandardMaterial({ color: '#0f3f3a', roughness: 0.68 });
    const vestMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.45, emissive: '#a16207', emissiveIntensity: 0.12 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#c88b64', roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1f1814', roughness: 0.85 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#0b2f2b', roughness: 0.65 });
    const bagMat = new THREE.MeshStandardMaterial({ color: '#3b6f47', roughness: 0.75 });
    const strapMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.4 });

    this.wLegL = new THREE.Group();
    this.wLegL.position.set(-0.095, 0.82, 0);
    const lL = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.74, 10), pantsMat);
    lL.position.y = -0.37;
    lL.castShadow = true;
    this.wLegL.add(lL);
    const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.22), bootMat);
    bootL.position.set(0, -0.77, 0.04);
    this.wLegL.add(bootL);
    root.add(this.wLegL);

    this.wLegR = new THREE.Group();
    this.wLegR.position.set(0.095, 0.82, 0);
    const lR = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.74, 10), pantsMat);
    lR.position.y = -0.37;
    lR.castShadow = true;
    this.wLegR.add(lR);
    const bootR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.22), bootMat);
    bootR.position.set(0, -0.77, 0.04);
    this.wLegR.add(bootR);
    root.add(this.wLegR);

    this.wTorso = new THREE.Group();
    this.wTorso.position.y = 0.82;
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.168, 0.56, 12), uniformMat);
    chest.position.y = 0.28;
    chest.castShadow = true;
    this.wTorso.add(chest);
    // Hi-vis logistics vest band
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.207, 0.184, 0.14, 12), vestMat);
    stripe.position.y = 0.26;
    this.wTorso.add(stripe);

    // Articulated arms
    this.wArmL = new THREE.Group();
    this.wArmL.position.set(-0.24, 0.52, 0);
    const aL = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.48, 8), uniformMat);
    aL.position.y = -0.22;
    aL.castShadow = true;
    this.wArmL.add(aL);
    const hL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hL.position.y = -0.47;
    this.wArmL.add(hL);
    this.wTorso.add(this.wArmL);

    this.wArmR = new THREE.Group();
    this.wArmR.position.set(0.24, 0.52, 0);
    const aR = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.48, 8), uniformMat);
    aR.position.y = -0.22;
    aR.castShadow = true;
    this.wArmR.add(aR);
    const hR = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hR.position.y = -0.47;
    this.wArmR.add(hR);

    // Secure canvas money bag prop carried in right hand!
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

    // Neck + Head + Hair + Delivery Cap
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.09, 8), skinMat);
    neck.position.y = 0.6;
    this.wTorso.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10), skinMat);
    head.position.y = 0.74;
    head.castShadow = true;
    this.wTorso.add(head);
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
    const hired = this.worldState.isDeliveryManHired();
    if (this.vanGroup) this.vanGroup.visible = hired;
    if (this.workerGroup) this.workerGroup.visible = hired && this.workerVisible;
  }

  updateStoragePileVisual() {
    if (!this.storageTray) return;
    updateMoneyTray(this.storageTray, this.worldState.delivery?.storedDeliveredCash || 0, 500);
  }

  _nearestRoadNode(x, z, allowFn) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.nav.nodes.length; i++) {
      const n = this.nav.nodes[i];
      if (allowFn && !allowFn(n)) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  _isNodeAllowed(node) {
    if (!node) return false;
    if (!this.worldState.isTier1Complete() && !isPointNorthOfTier1Fence(node.x, node.z)) {
      return false;
    }
    return true;
  }

  // Enumerate ALL unlocked counters with their exact cash, parking node & open RIGHT (+X) stand spot
  getAllCounters(onlyWithCash = false) {
    const out = [];
    const allow = (n) => this._isNodeAllowed(n);

    // 1. Main Entry Counter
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

    // 2. Unlocked Enclosure Viewing Counters
    for (const enc of ENCLOSURE_SPECS) {
      if (!this.worldState.isEnclosureUnlocked(enc.id) || !enc.viewingCounter) continue;
      const cState = this.worldState.enclosureCounters[enc.id];
      const cash = Math.round(cState?.cash || 0);
      if (onlyWithCash && cash <= 0) continue;
      const vc = enc.viewingCounter;
      const yaw = vc.boothYaw || 0;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const standDist = (vc.boothHalfW ?? 1.0) + 0.55;
      const nIdx = this._nearestRoadNode(vc.boothPos.x, vc.boothPos.z, allow);
      out.push({
        key: `vc_${enc.id}`,
        label: cState?.counterName || `${enc.shortName} Counter`,
        cash,
        standPos: { x: vc.boothPos.x + rightX * standDist, z: vc.boothPos.z + rightZ * standDist },
        parkNodeIdx: nIdx,
        parkPos: { x: this.nav.nodes[nIdx].x, z: this.nav.nodes[nIdx].z }
      });
    }

    // 3. Unlocked Shop Counters
    for (const shop of this.shopSystem?.shops || []) {
      if (!this.worldState.isShopUnlocked(shop.spec.id)) continue;
      const sState = this.worldState.shopCounters[shop.spec.id];
      const cash = Math.round(sState?.cash || 0);
      if (onlyWithCash && cash <= 0) continue;
      const yaw = shop.spec.rotY || 0;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const standDist = shop.spec.w * 0.5 + 0.65;
      const nIdx = this._nearestRoadNode(shop.spec.center.x, shop.spec.center.z, allow);
      out.push({
        key: `shop_${shop.spec.id}`,
        label: shop.spec.name,
        cash,
        standPos: { x: shop.spec.center.x + rightX * standDist, z: shop.spec.center.z + rightZ * standDist },
        parkNodeIdx: nIdx,
        parkPos: { x: this.nav.nodes[nIdx].x, z: this.nav.nodes[nIdx].z }
      });
    }

    // 4. Unlocked Train Station Counters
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
    const nodeIds = bfsRoadPath(this.nav.nodes, startIdx, targetNodeIdx, allow);
    return nodeIds.map((idx) => ({
      x: this.nav.nodes[idx].x,
      z: this.nav.nodes[idx].z
    }));
  }

  _dispatchStops(stops, mode = 'single') {
    if (!this.worldState.isDeliveryManHired()) {
      return { ok: false, reason: 'not_hired' };
    }
    if (this.state !== 'idle_parked' && this.state !== 'resting') {
      return { ok: false, reason: 'busy' };
    }
    // Strictly skip empty counters!
    const valid = stops.filter((s) => this.worldState.getCounterCashByKey(s.key) > 0);
    if (valid.length === 0) {
      return { ok: false, reason: 'no_cash' };
    }

    this.tripTxId = this.worldState.generateDeliveryTxId('trip');
    this.worldState.delivery.activeTask = {
      txId: this.tripTxId,
      mode,
      items: [],
      startedDay: this.worldState.day,
      startedTime: this.worldState.timeOfDay
    };
    this.pendingStops = valid;
    this.activeStop = valid.shift();
    this.currentTaskLabel = valid.length > 0
      ? `Collect ${this.activeStop.label} (+${valid.length} more)`
      : `Collect ${this.activeStop.label}`;
    this.currentLocation = 'Money Storage Depot';
    this.state = 'entering_van';
    this.stateTimer = 0.7;
    this.syncVisibility();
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
    const chosen = this.getEligibleCounters().filter((c) => set.has(c.key));
    return this._dispatchStops(chosen, 'multiple');
  }

  assignAllEligibleCounters() {
    const all = this.getEligibleCounters();
    return this._dispatchStops(all, 'all');
  }

  returnToStorage() {
    if (!this.worldState.isDeliveryManHired()) return { ok: false, reason: 'not_hired' };
    this.pendingStops = [];
    this.activeStop = null;
    if (this.state === 'idle_parked' || this.state === 'resting') {
      if (this.worldState.delivery.inTransitCash > 0) {
        this.state = 'unloading_van';
        this.stateTimer = 1.4;
        return { ok: true };
      }
      return { ok: false, reason: 'already_parked' };
    }
    this._startReturnToStorage();
    return { ok: true };
  }

  _startReturnToStorage() {
    const allow = (n) => this._isNodeAllowed(n);
    const homeIdx = this._nearestRoadNode(DELIVERY_DEPOT.bayX, -58, allow);
    const wps = this._buildWaypointsToNode(homeIdx);
    wps.push({ x: DELIVERY_DEPOT.bayX, z: DELIVERY_DEPOT.bayZ, yaw: DELIVERY_DEPOT.bayYaw });
    this.waypoints = wps;
    this.waypointIdx = 0;
    this.workerVisible = false;
    this.engineRunning = true;
    this.currentTaskLabel = 'Returning cash to Money Storage';
    this.state = 'driving_to_storage';
  }

  _notify(msg) {
    if (typeof this.onNotify === 'function') this.onNotify(msg);
  }

  // Main per-frame update: kinematics, pedestrian horn/brake yield, crossing safety, worker animation & accounting
  update(dt, manager = null, visitorSystem = null, trainSystem = null, audio = null) {
    this.syncVisibility();
    this.updateStoragePileVisual();

    if (!this.worldState.isDeliveryManHired()) {
      audio?.updateVanEngineAudio?.(dt, { active: false });
      return;
    }

    const mgrDist = manager ? Math.hypot(manager.x - this.vanX, manager.z - this.vanZ) : 999;
    this.blinkPhase += dt * 5.2;

    // 1. State Machine
    switch (this.state) {
      case 'idle_parked':
      case 'resting': {
        this.speed = 0;
        this.engineRunning = false;
        this.reversing = false;
        this.doorOpenAmt = THREE.MathUtils.lerp(this.doorOpenAmt, 0, Math.min(1, dt * 4));
        this.workerVisible = true;
        this.workerCarryingBag = false;
        this.workerX = DELIVERY_DEPOT.workerStandX;
        this.workerZ = DELIVERY_DEPOT.workerStandZ;
        this.workerYaw = 0;
        this.currentLocation = 'Money Storage Depot';
        this.currentTaskLabel = this.worldState.delivery.inTransitCash > 0 ? 'Unloading pending cash' : 'Standing by';
        if (this.worldState.delivery.inTransitCash > 0) {
          this.state = 'unloading_van';
          this.stateTimer = 1.6;
        }
        break;
      }

      case 'entering_van': {
        this.workerVisible = true;
        const targetX = this.vanX + Math.cos(this.vanYaw) * 1.15;
        const targetZ = this.vanZ - Math.sin(this.vanYaw) * 1.15;
        this._moveWorkerToward(targetX, targetZ, 2.3, dt);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 || Math.hypot(this.workerX - targetX, this.workerZ - targetZ) < 0.25) {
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
          this.stateTimer = 0.5;
        }
        break;
      }

      case 'exiting_van': {
        this.workerVisible = true;
        this.workerX = this.vanX + Math.cos(this.vanYaw) * 1.3;
        this.workerZ = this.vanZ - Math.sin(this.vanYaw) * 1.3;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'walking_to_counter';
        }
        break;
      }

      case 'walking_to_counter': {
        const st = this.activeStop.standPos;
        const arrived = this._moveWorkerToward(st.x, st.z, 2.5, dt);
        if (arrived) {
          this.state = 'collecting_money';
          this.stateTimer = 1.1;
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
            this.worldState.generateDeliveryTxId(`pk_${this.activeStop.key}`)
          );
          if (res.ok) {
            this.workerCarryingBag = true;
            audio?.playMoneyBag?.(mgrDist);
            this._notify(`💼 Picked up ₹${res.amount.toLocaleString('en-IN')} from ${this.activeStop.label} (in transit).`);
          }
          this.state = 'walking_to_van_load';
        }
        break;
      }

      case 'walking_to_van_load': {
        const rearX = this.vanX - Math.sin(this.vanYaw) * 3.0;
        const rearZ = this.vanZ - Math.cos(this.vanYaw) * 3.0;
        const arrived = this._moveWorkerToward(rearX, rearZ, 2.35, dt);
        if (arrived) {
          this.state = 'loading_van';
          this.stateTimer = 1.35;
          audio?.playVanDoor?.(mgrDist, true);
        }
        break;
      }

      case 'loading_van': {
        this.doorOpenAmt = THREE.MathUtils.lerp(this.doorOpenAmt, 1, Math.min(1, dt * 4.5));
        this.stateTimer -= dt;
        if (this.stateTimer <= 0.45 && this.workerCarryingBag) {
          this.workerCarryingBag = false;
          audio?.playMoneyBag?.(mgrDist);
        }
        if (this.stateTimer <= 0) {
          audio?.playVanDoor?.(mgrDist, false);
          this.doorOpenAmt = 0.05;
          // Next stop in multi/all task OR head back to Money Storage!
          while (this.pendingStops.length > 0) {
            const nxt = this.pendingStops.shift();
            if (this.worldState.getCounterCashByKey(nxt.key) > 0) {
              this.activeStop = nxt;
              this.waypoints = this._buildWaypointsToNode(nxt.parkNodeIdx);
              this.waypointIdx = 0;
              this.workerVisible = false;
              this.currentTaskLabel = this.pendingStops.length > 0
                ? `Collect ${nxt.label} (+${this.pendingStops.length} more)`
                : `Collect ${nxt.label}`;
              this.state = 'driving_to_counter';
              break;
            }
          }
          if (this.state === 'loading_van') {
            this.activeStop = null;
            this._startReturnToStorage();
          }
        }
        break;
      }

      case 'driving_to_storage': {
        const done = this._driveAlongWaypoints(dt, visitorSystem, trainSystem, audio, mgrDist);
        if (done) {
          this.speed = 0;
          this.reversing = false;
          this.vanYaw = dampAngle(this.vanYaw, DELIVERY_DEPOT.bayYaw, 6, dt);
          this.currentLocation = 'Money Storage Depot';
          this.state = 'unloading_van';
          this.stateTimer = 1.8;
          this.workerVisible = true;
          this.workerX = this.vanX - Math.sin(this.vanYaw) * 2.9;
          this.workerZ = this.vanZ - Math.cos(this.vanYaw) * 2.9;
          this.workerCarryingBag = this.worldState.delivery.inTransitCash > 0;
          audio?.playVanDoor?.(mgrDist, true);
        }
        break;
      }

      case 'unloading_van': {
        this.doorOpenAmt = THREE.MathUtils.lerp(this.doorOpenAmt, 1, Math.min(1, dt * 4.5));
        this.stateTimer -= dt;
        const padTgtZ = DELIVERY_DEPOT.padZ + 0.9;
        if (this.stateTimer > 0.7) {
          this._moveWorkerToward(DELIVERY_DEPOT.padX, padTgtZ, 2.0, dt);
        } else if (this.workerCarryingBag) {
          this.workerCarryingBag = false;
          const res = this.worldState.completeDeliveryUnload(this.tripTxId);
          this.tripTxId = null;
          if (res.ok) {
            audio?.playMoneyBag?.(mgrDist);
            audio?.playCashCollect?.();
            this.updateStoragePileVisual();
            this._notify(`✅ Delivered ₹${res.amount.toLocaleString('en-IN')} to Money Storage! Stack updated.`);
          }
        }
        if (this.stateTimer <= 0) {
          audio?.playVanDoor?.(mgrDist, false);
          this.state = 'idle_parked';
          this.currentTaskLabel = 'Standing by';
          this.engineRunning = false;
        }
        break;
      }
    }

    // 2. Smooth 3D visual sync
    this._syncVanVisuals(dt);
    this._syncWorkerVisuals(dt);
    audio?.updateVanEngineAudio?.(dt, {
      dist: mgrDist,
      speed: this.speed,
      reversing: this.reversing,
      active: this.engineRunning
    });
  }

  _moveWorkerToward(tx, tz, speed, dt) {
    const dx = tx - this.workerX;
    const dz = tz - this.workerZ;
    const d = Math.hypot(dx, dz);
    if (d < 0.12) return true;
    const step = Math.min(d, speed * dt);
    this.workerX += (dx / d) * step;
    this.workerZ += (dz / d) * step;
    this.workerYaw = dampAngle(this.workerYaw, Math.atan2(dx, dz), 9, dt);
    this.workerWalkPhase += step * 5.4;
    return d - step < 0.12;
  }

  // Realistic vehicle road following, braking BEFORE horn, pedestrian yield & crossing gate stop!
  _driveAlongWaypoints(dt, visitorSystem, trainSystem, audio, mgrDist) {
    if (this.waypointIdx >= this.waypoints.length) return true;
    const wp = this.waypoints[this.waypointIdx];
    const dx = wp.x - this.vanX;
    const dz = wp.z - this.vanZ;
    const dist = Math.hypot(dx, dz);

    if (dist < 1.15) {
      this.waypointIdx++;
      if (this.waypointIdx >= this.waypoints.length) {
        if (typeof wp.yaw === 'number') this.vanYaw = dampAngle(this.vanYaw, wp.yaw, 10, dt);
        return true;
      }
      return false;
    }

    const targetYaw = Math.atan2(dx, dz);
    const yawErr = normalizeAngle(targetYaw - this.vanYaw);
    this.turnDir = yawErr > 0.22 ? 1 : yawErr < -0.22 ? -1 : 0;

    // 1. Detect pedestrians FIRST & nudge them aside cleanly when close/honking
    const ped = visitorSystem?.detectAndReactToVan
      ? visitorSystem.detectAndReactToVan(this.vanX, this.vanZ, this.vanYaw, this.speed, this.hornActive, dt)
      : { blocked: false, caution: false, pedestrianCount: 0, closestFwd: 999 };
    this.isBlockedByPedestrian = ped.blocked;

    // 2. Check railroad crossing boom gates so van never crosses in front of moving Safari Trains!
    const fwdX = this.vanX + Math.sin(this.vanYaw) * 2.8;
    const fwdZ = this.vanZ + Math.cos(this.vanYaw) * 2.8;
    this.isBlockedByCrossing = Boolean(trainSystem?.checkCrossingBlock?.(this.vanX, this.vanZ, fwdX, fwdZ, 1.35));

    // 3. Brake FIRST before honking!
    const maxCruise = Math.abs(yawErr) > 0.55 ? 2.6 : 6.0;
    let desiredSpeed = maxCruise;
    if (this.isBlockedByCrossing) {
      desiredSpeed = 0;
    } else if (ped.blocked) {
      desiredSpeed = 0;
    } else if (ped.caution) {
      desiredSpeed = Math.min(desiredSpeed, 2.2);
    }
    if (this.waypointIdx === this.waypoints.length - 1 && dist < 5.0) {
      desiredSpeed = Math.min(desiredSpeed, Math.max(1.2, dist * 0.85));
    }

    // 4. Realistic SHORT Horn ONLY when actually blocked by customers (never continuous!)
    if (this.hornTimer > 0) this.hornTimer = Math.max(0, this.hornTimer - dt);
    if (ped.blocked && !this.isBlockedByCrossing) {
      this.hornActive = true;
      if (this.hornTimer <= 0) {
        const played = audio?.playVanHorn?.(mgrDist);
        if (played !== false) {
          this.hornTimer = 3.2;
        }
      }
    } else {
      this.hornActive = false;
    }

    // 5. Realistic acceleration / gradual braking & suspension pitch
    const prevSpeed = this.speed;
    const accel = desiredSpeed > this.speed ? 3.4 : 6.8;
    if (this.speed < desiredSpeed) {
      this.speed = Math.min(desiredSpeed, this.speed + accel * dt);
    } else {
      this.speed = Math.max(desiredSpeed, this.speed - accel * dt);
    }

    const braking = this.speed < prevSpeed - 0.04 || desiredSpeed === 0 && prevSpeed > 0.25;
    this.brakeGlow = THREE.MathUtils.lerp(this.brakeGlow, braking ? 1 : 0, Math.min(1, dt * 10));
    if (braking && !this.wasBraking && prevSpeed > 2.4) {
      audio?.playVanBrake?.(mgrDist);
    }
    this.wasBraking = braking;

    // 6. Smooth steering & wheel rotation matched strictly to ground distance traveled
    const turnRate = (this.speed > 0.25 ? 2.45 : 1.1) * Math.min(1, this.speed / 1.4 + 0.35);
    this.vanYaw = dampAngle(this.vanYaw, targetYaw, turnRate, dt);
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, THREE.MathUtils.clamp(yawErr, -0.52, 0.52), Math.min(1, dt * 8));

    const moveDist = this.speed * dt;
    this.vanX += Math.sin(this.vanYaw) * moveDist;
    this.vanZ += Math.cos(this.vanYaw) * moveDist;
    this.wheelSpin += moveDist / 0.36;

    // Subtle realistic chassis suspension pitch & roll
    const targetPitch = braking ? 0.022 : this.speed > prevSpeed + 0.02 ? -0.016 : 0;
    const targetRoll = THREE.MathUtils.clamp(-yawErr * 0.045 * Math.min(1, this.speed / 4), -0.032, 0.032);
    this.suspPitch = THREE.MathUtils.lerp(this.suspPitch, targetPitch, Math.min(1, dt * 6));
    this.suspRoll = THREE.MathUtils.lerp(this.suspRoll, targetRoll, Math.min(1, dt * 6));

    return false;
  }

  _syncVanVisuals(dt) {
    if (!this.vanGroup) return;
    const gy = Math.max(0.05, getTerrainHeight(this.vanX, this.vanZ));
    this.vanGroup.position.set(this.vanX, gy, this.vanZ);
    this.vanGroup.rotation.y = this.vanYaw;

    if (this.vanBodyPivot) {
      const roadVib = this.engineRunning ? Math.sin(performance.now() * 0.028) * 0.004 : 0;
      this.vanBodyPivot.position.y = roadVib;
      this.vanBodyPivot.rotation.x = this.suspPitch;
      this.vanBodyPivot.rotation.z = this.suspRoll;
    }

    if (this.wheelSpinGroups) {
      for (const wg of this.wheelSpinGroups) {
        wg.rotation.x = this.wheelSpin;
      }
    }
    if (this.frontSteerPivots) {
      for (const sp of this.frontSteerPivots) {
        sp.rotation.y = this.steerAngle;
      }
    }
    if (this.leftDoorPivot && this.rightDoorPivot) {
      const swing = this.doorOpenAmt * 1.85;
      this.leftDoorPivot.rotation.y = -swing;
      this.rightDoorPivot.rotation.y = swing;
    }
    if (this.brakeLightMat) {
      this.brakeLightMat.emissiveIntensity = 0.2 + this.brakeGlow * 1.65;
    }
    const blinkOn = Math.sin(this.blinkPhase) > 0;
    if (this.leftIndMat) this.leftIndMat.emissiveIntensity = this.turnDir < 0 && blinkOn ? 1.5 : 0;
    if (this.rightIndMat) this.rightIndMat.emissiveIntensity = this.turnDir > 0 && blinkOn ? 1.5 : 0;
    if (dt > 0) this.doorOpenAmt = THREE.MathUtils.clamp(this.doorOpenAmt, 0, 1);
  }

  _syncWorkerVisuals() {
    if (!this.workerGroup) return;
    const gy = Math.max(0.05, getTerrainHeight(this.workerX, this.workerZ));
    this.workerGroup.position.set(this.workerX, gy, this.workerZ);
    this.workerGroup.rotation.y = this.workerYaw;

    const moving = this.state === 'walking_to_counter' || this.state === 'walking_to_van_load' || this.state === 'entering_van' || this.state === 'unloading_van';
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
      status: STATUS_LABELS[this.state] || 'Available',
      rawState: this.state,
      location: this.currentLocation,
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
