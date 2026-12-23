import * as THREE from 'three';

// Shared high-craft 3D Money Section / Cash Storage Tray for ALL Shop & Cage Viewing Counters!
// Visually grows in brick count, layer height, coin stacks & mound volume every time money accumulates,
// and resets cleanly to an empty tray the moment the Manager collects the cash.

let _sharedMats = null;
let _sharedGeos = null;

function getSharedAssets() {
  if (_sharedMats && _sharedGeos) return { mats: _sharedMats, geos: _sharedGeos };

  // Cash label strip canvas
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#143326';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CASH BOX', 128, 44);
  const labelTex = new THREE.CanvasTexture(c);
  labelTex.colorSpace = THREE.SRGBColorSpace;

  _sharedMats = {
    trayWood: new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.72, metalness: 0.1 }),
    trayTrim: new THREE.MeshStandardMaterial({ color: '#d4a23e', roughness: 0.3, metalness: 0.75 }),
    billGreen: new THREE.MeshStandardMaterial({ color: '#2f9e44', roughness: 0.62 }),
    billDark: new THREE.MeshStandardMaterial({ color: '#237032', roughness: 0.65 }),
    bandGold: new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.45 }),
    coinGold: new THREE.MeshStandardMaterial({ color: '#f5c542', roughness: 0.25, metalness: 0.88 }),
    label: new THREE.MeshBasicMaterial({ map: labelTex })
  };

  _sharedGeos = {
    bill: new THREE.BoxGeometry(0.19, 0.068, 0.115),
    band: new THREE.BoxGeometry(0.042, 0.072, 0.12),
    coin: new THREE.CylinderGeometry(0.048, 0.048, 0.05, 10)
  };
  return { mats: _sharedMats, geos: _sharedGeos };
}

export function createMoneyTray({ width = 1.0, depth = 0.52 } = {}) {
  const { mats, geos } = getSharedAssets();
  const root = new THREE.Group();
  root.userData.dynamic = true;
  root.userData.noGrayscale = true;

  // Recessed dark timber tray with brass rim & crisp front "CASH BOX" label plate
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.036, depth), mats.trayWood);
  floor.position.y = 0.018;
  root.add(floor);

  const rimH = 0.095;
  const rimT = 0.032;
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

  const label = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.68, width * 0.72), 0.12), mats.label);
  label.position.set(0, 0.06, depth * 0.5 + 0.008);
  root.add(label);

  // Dynamic rising cash mound group (scales smoothly in volume & reveals up to 24 banded bill bricks + 8 coin stacks!)
  const pileGroup = new THREE.Group();
  pileGroup.position.set(0, 0.038, 0);
  root.add(pileGroup);

  const bricks = [];
  const cols = 4;
  const rows = 2;
  const layers = 3;
  const usableW = Math.max(0.4, width - 0.14);
  const usableD = Math.max(0.24, depth - 0.14);

  for (let ly = 0; ly < layers; ly++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Pyramid taper on upper layers so big cash piles look natural and overflowing!
        const g = new THREE.Group();
        const billMesh = new THREE.Mesh(geos.bill, (c + r + ly) % 2 === 0 ? mats.billGreen : mats.billDark);
        g.add(billMesh);
        const bandMesh = new THREE.Mesh(geos.band, mats.bandGold);
        g.add(bandMesh);

        const fx = cols > 1 ? c / (cols - 1) - 0.5 : 0;
        const fz = rows > 1 ? r / (rows - 1) - 0.5 : 0;
        const taper = 1.0 - ly * 0.12;
        g.position.set(
          fx * usableW * 0.78 * taper,
          0.034 + ly * 0.072,
          fz * usableD * 0.68 * taper
        );
        g.rotation.y = ((c * 17 + r * 31 + ly * 23) % 11 - 5) * 0.045;
        g.visible = false;
        pileGroup.add(g);
        bricks.push(g);
      }
    }
  }

  // 8 shining gold coin stacks nestled along the front edge of the cash tray
  const coins = [];
  for (let i = 0; i < 8; i++) {
    const cm = new THREE.Mesh(geos.coin, mats.coinGold);
    const fx = (i / 7) - 0.5;
    cm.position.set(fx * usableW * 0.86, 0.03, usableD * 0.42);
    cm.visible = false;
    pileGroup.add(cm);
    coins.push(cm);
  }

  return {
    root,
    pileGroup,
    bricks,
    coins,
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
    for (let i = 0; i < tray.coins.length; i++) tray.coins[i].visible = false;
    tray.pileGroup.scale.set(1, 1, 1);
    return;
  }

  tray.pileGroup.visible = true;
  // Volume increases visibly with EVERY single payment (smoothly from 1 brick up to towering overflowing mound!)
  const unit = Math.max(50, unitPrice);
  const brickCount = Math.min(tray.bricks.length, Math.max(1, Math.ceil(cleanAmt / Math.max(60, unit * 0.9))));
  const coinCount = Math.min(tray.coins.length, Math.max(1, Math.ceil(cleanAmt / Math.max(90, unit * 1.1))));

  for (let i = 0; i < tray.bricks.length; i++) {
    tray.bricks[i].visible = i < brickCount;
  }
  for (let i = 0; i < tray.coins.length; i++) {
    const cm = tray.coins[i];
    cm.visible = i < coinCount;
    if (cm.visible) {
      const stackH = 1.0 + Math.min(4.8, (cleanAmt / (unit * 2.2)) * (0.55 + (i % 3) * 0.25));
      cm.scale.set(1, stackH, 1);
      cm.position.y = 0.025 * stackH;
    }
  }

  // Smooth continuous volume growth as money keeps storing again and again (capped so it stays grounded & neat!)
  const growth = Math.min(2.35, 0.92 + Math.log10(1 + cleanAmt / 280) * 0.95);
  const xzScale = Math.min(1.18, 0.95 + Math.log10(1 + cleanAmt / 900) * 0.14);
  tray.pileGroup.scale.set(xzScale, growth, xzScale);
}
