import * as THREE from 'three';

// Shared GPU-Instanced UNLIMITED Money Pile for ALL Counters (Shops, Viewing Counters, Train & Entry Booths)!
// - Stored physically right at/near each counter
// - Displays ONLY crisp green Indian ₹500 paper banknote bundles (ZERO coins!)
// - NO volume limit: uses a single InstancedMesh draw call (up to 480 bundles) + continuous vertical/outward
//   mound expansion so ₹1,000, ₹50,000, ₹10,00,000, and ₹1,00,00,000+ visibly keep growing without ever capping!

let _sharedMats = null;
let _sharedGeos = null;
const MAX_BUNDLES = 480;
const _dummy = new THREE.Object3D();

function getSharedAssets() {
  if (_sharedMats && _sharedGeos) return { mats: _sharedMats, geos: _sharedGeos };

  // Crisp emerald "CASH BOX" label plate
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f2d1f';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#dcfce7';
  ctx.font = 'bold 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CASH BOX', 128, 44);
  const labelTex = new THREE.CanvasTexture(c);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = 8;

  // Printed green Indian ₹500 banknote bundle face texture (crisp paper strap band!)
  const nc = document.createElement('canvas');
  nc.width = 128;
  nc.height = 64;
  const nctx = nc.getContext('2d');
  nctx.fillStyle = '#2b9348';
  nctx.fillRect(0, 0, 128, 64);
  nctx.strokeStyle = '#bbf7d0';
  nctx.lineWidth = 4;
  nctx.strokeRect(4, 4, 120, 56);
  nctx.fillStyle = '#1b5e2e';
  nctx.beginPath();
  nctx.ellipse(38, 32, 18, 14, 0, 0, Math.PI * 2);
  nctx.fill();
  nctx.fillStyle = '#ecfdf5';
  nctx.font = 'bold 20px Outfit, sans-serif';
  nctx.textAlign = 'center';
  nctx.fillText('₹', 38, 39);
  nctx.font = 'bold 14px Outfit, sans-serif';
  nctx.fillText('₹500', 98, 40);
  // Crisp white RBI-style middle strap band
  nctx.fillStyle = '#fef9e7';
  nctx.fillRect(54, 0, 20, 64);
  const noteFaceTex = new THREE.CanvasTexture(nc);
  noteFaceTex.colorSpace = THREE.SRGBColorSpace;
  noteFaceTex.anisotropy = 8;

  _sharedMats = {
    trayWood: new THREE.MeshStandardMaterial({ color: '#1b2e24', roughness: 0.74, metalness: 0.08 }),
    trayTrim: new THREE.MeshStandardMaterial({ color: '#2ea062', roughness: 0.38, metalness: 0.32 }),
    billSide: new THREE.MeshStandardMaterial({ color: '#228b3b', roughness: 0.66 }),
    billTop: new THREE.MeshStandardMaterial({ map: noteFaceTex, roughness: 0.6 }),
    label: new THREE.MeshBasicMaterial({ map: labelTex })
  };

  _sharedGeos = {
    bill: new THREE.BoxGeometry(0.19, 0.056, 0.105)
  };
  return { mats: _sharedMats, geos: _sharedGeos };
}

function buildLocalSlots(usableW, usableD) {
  const slots = [];
  const cols = 4;
  const rows = 2;
  const maxLayers = 60; // 4 * 2 * 60 = 480 bundles!
  for (let ly = 0; ly < maxLayers; ly++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (slots.length >= MAX_BUNDLES) return slots;
        const fx = cols > 1 ? c / (cols - 1) - 0.5 : 0;
        const fz = rows > 1 ? r / (rows - 1) - 0.5 : 0;
        const spread = 1.0 + Math.min(0.65, ly * 0.008);
        slots.push({
          x: fx * usableW * 0.78 * spread,
          y: 0.028 + ly * 0.056,
          z: fz * usableD * 0.66 * spread,
          ry: ((c * 17 + r * 31 + ly * 23) % 11 - 5) * 0.035
        });
      }
    }
  }
  return slots;
}

function buildCargoSlots(usableW, usableD, maxHeight = 0.72) {
  const slots = [];
  const cols = Math.max(2, Math.min(5, Math.floor(usableW / 0.23)));
  const rows = Math.max(2, Math.min(10, Math.floor(usableD / 0.17)));
  const stepY = 0.058;
  const maxLayers = Math.max(1, Math.min(10, Math.floor((maxHeight - 0.06) / stepY)));
  const spanX = Math.max(0.0, usableW - 0.24);
  const spanZ = Math.max(0.0, usableD - 0.16);
  for (let ly = 0; ly < maxLayers; ly++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (slots.length >= MAX_BUNDLES) return slots;
        const fx = cols > 1 ? c / (cols - 1) - 0.5 : 0;
        const fz = rows > 1 ? r / (rows - 1) - 0.5 : 0;
        // Pack from the front bulkhead (+Z) neatly back toward rear doors (-Z), bottom layer up
        slots.push({
          x: fx * spanX,
          y: 0.028 + ly * stepY,
          z: -fz * spanZ,
          ry: ((c * 17 + r * 31 + ly * 23) % 7 - 3) * 0.025
        });
      }
    }
  }
  return slots;
}

// Unlimited monotonic bundle count (NO ceiling on real amount or volume!)
export function computeCounterBundleCount(amount = 0, unitPrice = 100) {
  const cleanAmt = Math.max(0, Math.round(amount || 0));
  if (cleanAmt <= 0) return 0;
  const unit = Math.max(50, unitPrice);
  const base = Math.ceil(cleanAmt / Math.max(55, unit * 0.65));
  const large = Math.round(Math.log10(1 + cleanAmt / 1200) * 65);
  return Math.min(MAX_BUNDLES, Math.max(1, Math.min(base, 40) + Math.max(0, large - 10) + Math.floor(Math.sqrt(cleanAmt / 180))));
}

export function createMoneyTray({ width = 1.0, depth = 0.52, enclosed = null } = {}) {
  const { mats, geos } = getSharedAssets();
  const root = new THREE.Group();
  root.userData.dynamic = true;
  root.userData.noGrayscale = true;

  // Recessed dark-green bank tray with emerald rim & front "CASH BOX" plate
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.036, depth), mats.trayWood);
  floor.position.y = 0.018;
  root.add(floor);

  const rimH = 0.088;
  const rimT = 0.03;
  for (const sz of [-depth * 0.5 + rimT * 0.5, depth * 0.5 - rimT * 0.5]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, rimH, rimT), mats.trayTrim);
    wall.position.set(0, rimH * 0.5, sz);
    root.add(wall);
  }
  for (const sx of [-width * 0.5 + rimT * 0.5, width * 0.5 - rimT * 0.5]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, depth), mats.trayTrim);
    wall.position.set(sx, rimH * 0.5, 0);
    root.add(wall);
  }

  const label = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.68, width * 0.72), 0.115), mats.label);
  label.position.set(0, 0.058, depth * 0.5 + 0.008);
  root.add(label);

  // Single GPU-instanced green Indian ₹500 note pile (zero coins!)
  // Open-air counters grow without limit; enclosed vehicle cargo bay stays strictly inside the roof/walls.
  const usableW = Math.max(0.48, width - 0.12);
  const usableD = Math.max(0.28, depth - 0.12);
  const slots = enclosed
    ? buildCargoSlots(usableW, usableD, enclosed.maxHeight || 0.72)
    : buildLocalSlots(usableW, usableD);

  const instancedMesh = new THREE.InstancedMesh(
    geos.bill,
    [mats.billSide, mats.billSide, mats.billTop, mats.billSide, mats.billSide, mats.billSide],
    MAX_BUNDLES
  );
  instancedMesh.position.set(0, 0.038, 0);
  instancedMesh.count = 0;
  instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  instancedMesh.userData.dynamic = true;
  instancedMesh.userData.noGrayscale = true;
  root.add(instancedMesh);

  return {
    root,
    pileGroup: instancedMesh,
    instancedMesh,
    slots,
    enclosed,
    lastAmount: -1
  };
}

export function updateMoneyTray(tray, amount = 0, unitPrice = 100) {
  if (!tray) return;
  const cleanAmt = Math.max(0, Math.round(amount || 0));
  if (tray.lastAmount === cleanAmt) return;
  tray.lastAmount = cleanAmt;

  const mesh = tray.instancedMesh;
  if (cleanAmt <= 0) {
    mesh.visible = false;
    mesh.count = 0;
    mesh.scale.set(1, 1, 1);
    return;
  }

  mesh.visible = true;
  const count = tray.enclosed
    ? Math.min(
        tray.slots.length,
        Math.max(
          1,
          Math.ceil((Math.min(cleanAmt, tray.enclosed.capacity || 200000) / (tray.enclosed.capacity || 200000)) * tray.slots.length)
        )
      )
    : computeCounterBundleCount(cleanAmt, unitPrice);
  for (let i = 0; i < count; i++) {
    const sl = tray.slots[i];
    _dummy.position.set(sl.x, sl.y, sl.z);
    _dummy.rotation.set(0, sl.ry, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;

  if (tray.enclosed) {
    // Keep strictly within vehicle cargo vault — never poke through roof or walls!
    mesh.scale.set(1, 1, 1);
    return;
  }

  // UNLIMITED continuous volume scaling as money increases (never capped — ₹1L, ₹10L, ₹1Cr+ keep growing!)
  const extraOrder = Math.max(0, Math.log10(1 + cleanAmt / 15000));
  const yScale = 1.0 + extraOrder * 0.42;
  const xzScale = 1.0 + extraOrder * 0.16;
  mesh.scale.set(xzScale, yScale, xzScale);
}
