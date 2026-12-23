import * as THREE from 'three';

// Shared high-craft 3D Money Section / Cash Storage Tray for ALL Shop & Cage Viewing Counters!
// Displays ONLY crisp green paper banknote stacks (ZERO coins!), growing smoothly in stack count
// and mound height every time a customer pays, and emptying immediately on 1-click collection.

let _sharedMats = null;
let _sharedGeos = null;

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

  // Printed green banknote face texture (crisp paper bill detail, unmistakably green notes!)
  const nc = document.createElement('canvas');
  nc.width = 128;
  nc.height = 64;
  const nctx = nc.getContext('2d');
  nctx.fillStyle = '#2b9348';
  nctx.fillRect(0, 0, 128, 64);
  nctx.strokeStyle = '#a7f3d0';
  nctx.lineWidth = 4;
  nctx.strokeRect(4, 4, 120, 56);
  nctx.fillStyle = '#1b5e2e';
  nctx.beginPath();
  nctx.ellipse(64, 32, 22, 16, 0, 0, Math.PI * 2);
  nctx.fill();
  nctx.fillStyle = '#d1fae5';
  nctx.font = 'bold 20px Outfit, sans-serif';
  nctx.textAlign = 'center';
  nctx.fillText('₹', 64, 39);
  nctx.font = 'bold 12px Outfit, sans-serif';
  nctx.fillText('500', 22, 20);
  nctx.fillText('500', 106, 52);
  const noteFaceTex = new THREE.CanvasTexture(nc);
  noteFaceTex.colorSpace = THREE.SRGBColorSpace;

  _sharedMats = {
    trayWood: new THREE.MeshStandardMaterial({ color: '#1b2e24', roughness: 0.74, metalness: 0.08 }),
    trayTrim: new THREE.MeshStandardMaterial({ color: '#2ea062', roughness: 0.38, metalness: 0.32 }),
    billGreen: new THREE.MeshStandardMaterial({ color: '#2f9e44', roughness: 0.65 }),
    billMid: new THREE.MeshStandardMaterial({ color: '#228b3b', roughness: 0.68 }),
    billDark: new THREE.MeshStandardMaterial({ color: '#1a6e30', roughness: 0.7 }),
    billTop: new THREE.MeshStandardMaterial({ map: noteFaceTex, roughness: 0.62 }),
    bandPaper: new THREE.MeshStandardMaterial({ color: '#ecfdf5', roughness: 0.72 }),
    label: new THREE.MeshBasicMaterial({ map: labelTex })
  };

  _sharedGeos = {
    bill: new THREE.BoxGeometry(0.20, 0.058, 0.11),
    band: new THREE.BoxGeometry(0.036, 0.062, 0.116)
  };
  return { mats: _sharedMats, geos: _sharedGeos };
}

export function createMoneyTray({ width = 1.0, depth = 0.52 } = {}) {
  const { mats, geos } = getSharedAssets();
  const root = new THREE.Group();
  root.userData.dynamic = true;
  root.userData.noGrayscale = true;

  // Recessed dark-green bank tray with crisp emerald rim & front "CASH BOX" label plate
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

  // Dynamic rising green-note mound ONLY (36 banded paper note bundles across 3x3x4 layers — ZERO coins!)
  const pileGroup = new THREE.Group();
  pileGroup.position.set(0, 0.038, 0);
  root.add(pileGroup);

  const bricks = [];
  const cols = 3;
  const rows = 3;
  const layers = 4;
  const usableW = Math.max(0.42, width - 0.14);
  const usableD = Math.max(0.24, depth - 0.12);
  const sideShades = [mats.billGreen, mats.billMid, mats.billDark];

  for (let ly = 0; ly < layers; ly++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const g = new THREE.Group();
        const sideMat = sideShades[(c + r + ly) % sideShades.length];
        const billMesh = new THREE.Mesh(geos.bill, [
          sideMat, sideMat, mats.billTop, sideMat, sideMat, sideMat
        ]);
        g.add(billMesh);
        const bandMesh = new THREE.Mesh(geos.band, mats.bandPaper);
        g.add(bandMesh);

        const fx = cols > 1 ? c / (cols - 1) - 0.5 : 0;
        const fz = rows > 1 ? r / (rows - 1) - 0.5 : 0;
        const taper = 1.0 - ly * 0.09;
        g.position.set(
          fx * usableW * 0.74 * taper,
          0.029 + ly * 0.061,
          fz * usableD * 0.66 * taper
        );
        g.rotation.y = ((c * 17 + r * 31 + ly * 23) % 11 - 5) * 0.04;
        g.visible = false;
        pileGroup.add(g);
        bricks.push(g);
      }
    }
  }

  return {
    root,
    pileGroup,
    bricks,
    lastAmount: -1
  };
}

export function updateMoneyTray(tray, amount = 0, unitPrice = 100) {
  if (!tray) return;
  const cleanAmt = Math.max(0, Math.round(amount || 0));
  if (tray.lastAmount === cleanAmt) return;
  tray.lastAmount = cleanAmt;

  if (cleanAmt <= 0) {
    tray.pileGroup.visible = false;
    for (let i = 0; i < tray.bricks.length; i++) tray.bricks[i].visible = false;
    tray.pileGroup.scale.set(1, 1, 1);
    return;
  }

  tray.pileGroup.visible = true;
  // Volume increases visibly with EVERY payment using stacked green paper banknote bundles ONLY
  const unit = Math.max(50, unitPrice);
  const brickCount = Math.min(tray.bricks.length, Math.max(1, Math.ceil(cleanAmt / Math.max(55, unit * 0.72))));

  for (let i = 0; i < tray.bricks.length; i++) {
    tray.bricks[i].visible = i < brickCount;
  }

  // Smooth continuous mound growth as more green note bundles stack up
  const growth = Math.min(2.3, 0.94 + Math.log10(1 + cleanAmt / 260) * 0.9);
  const xzScale = Math.min(1.16, 0.96 + Math.log10(1 + cleanAmt / 900) * 0.13);
  tray.pileGroup.scale.set(xzScale, growth, xzScale);
}
