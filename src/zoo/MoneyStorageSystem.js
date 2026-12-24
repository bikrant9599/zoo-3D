import * as THREE from 'three';
import { getTerrainHeight, nearestRoadPoint, registerPavedApron } from './ZooLayout.js';
import { addStaticWallOBB } from './CounterDoorHelper.js';
import { formatINR } from '../data/ProgressionConfig.js';

// Dedicated Physical MONEY STORAGE Vault — Starter Zone (clear of all roads, shops & enclosures!)
// - Zero capacity limit: exact integer balance lives in WorldState.moneyStorageCash
// - Optimized single GPU-instanced draw call (up to 1,800 Indian ₹500 currency bundles!)
// - Smooth arrival pop/stack animation when money arrives from any counter
// - Auto-expanding floor pallet wings reveal cleanly as collected totals hit ₹10L / ₹1Cr+

export const MONEY_STORAGE_POS = { x: -9.5, z: -67.0 };
const MAX_BUNDLES = 1800;

function makeRupeeBundleTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Authentic RBI ₹500 stone-green note styling
  ctx.fillStyle = '#3b8c52';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#2c6f3f';
  ctx.fillRect(6, 6, 244, 116);
  ctx.strokeStyle = '#c8f0d4';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 112);

  // Subtle geometric guilloche rosette
  ctx.fillStyle = '#20552f';
  ctx.beginPath();
  ctx.ellipse(76, 64, 34, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e6f9ec';
  ctx.font = 'bold 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('₹', 76, 76);

  ctx.font = 'bold 28px Outfit, sans-serif';
  ctx.fillStyle = '#dcfce7';
  ctx.fillText('500', 194, 48);
  ctx.fillText('₹500', 194, 102);

  // Crisp paper strap band around the middle of every bundle
  ctx.fillStyle = '#fef9e7';
  ctx.fillRect(108, 0, 40, 128);
  ctx.fillStyle = '#14532d';
  ctx.font = 'bold 14px Inter, sans-serif';
  ctx.fillText('RBI', 128, 56);
  ctx.fillText('100N', 128, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeVaultSignTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 176;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e281d';
  ctx.fillRect(0, 0, 640, 176);
  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 620, 156);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 54px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MONEY STORAGE', 320, 82);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 28px Inter, sans-serif';
  ctx.fillText('₹500 RUPEE VAULT • UNLIMITED', 320, 134);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Compute exact deterministic bundle slot positions (never deletes older bundles!)
// Tier 1 (0..299): Core floor pallet 1 (left + center)
// Tier 2 (300..749): Core floor pallet 2 (right + elevated back row)
// Tier 3 (750..1249): Steel shelving rack levels 1 & 2
// Tier 4 (1250..1799): Auto-expanding side/outer overflow pallets for ₹10L–₹1Cr+!
function buildBundleSlots() {
  const slots = [];
  const bw = 0.34;
  const bd = 0.19;
  const bh = 0.105;

  // Floor pallets (rows x cols x height layers)
  const addStackBlock = (ox, oy, oz, cols, rows, layers) => {
    for (let ly = 0; ly < layers; ly++) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (slots.length >= MAX_BUNDLES) return;
          const jitter = ((c * 13 + r * 29 + ly * 7) % 11 - 5) * 0.015;
          slots.push({
            x: ox + (c - (cols - 1) * 0.5) * (bw + 0.03),
            y: oy + bh * 0.5 + ly * bh,
            z: oz + (r - (rows - 1) * 0.5) * (bd + 0.03),
            ry: jitter
          });
        }
      }
    }
  };

  // Tier 1: Front-center floor pallet (visible immediately at ₹1,000 -> ₹50,000)
  addStackBlock(0, 0.22, 0.55, 6, 4, 12); // 288 bundles

  // Tier 2: Left & Right floor pallets (₹50k -> ₹5L)
  addStackBlock(-1.65, 0.22, 0.55, 4, 4, 12); // +192 -> 480
  addStackBlock(1.65, 0.22, 0.55, 4, 4, 12);  // +192 -> 672

  // Tier 3: Heavy steel rear shelving racks (Level 1 + Level 2)
  addStackBlock(0, 0.22, -0.95, 11, 3, 6);   // +198 -> 870
  addStackBlock(0, 1.15, -0.95, 11, 3, 6);   // +198 -> 1068
  addStackBlock(0, 2.08, -0.95, 11, 3, 6);   // +198 -> 1266

  // Tier 4: Auto-expanding outer overflow pallets (₹10L -> ₹1Cr+ — never drops old bundles!)
  addStackBlock(-3.25, 0.16, 0.25, 4, 5, 13); // +260 -> 1526
  addStackBlock(3.25, 0.16, 0.25, 4, 5, 14);  // +274 -> 1800

  return slots;
}

// Smooth monotonic mapping from unlimited ₹ stored -> visible instanced bundle count (NO cap on real balance!)
export function computeVisibleBundleCount(totalStored) {
  const amt = Math.max(0, Number(totalStored) || 0);
  if (amt <= 0) return 0;
  // Crisp readable progression:
  // ₹1k -> ~10 | ₹10k -> ~48 | ₹50k -> ~125 | ₹1L -> ~210 | ₹10L -> ~680 | ₹1Cr -> ~1,380 | ₹10Cr+ -> 1,800
  if (amt < 5000) return Math.max(1, Math.round(amt / 160));
  const count = Math.round(30 + Math.pow(amt / 500, 0.56) * 6.8 + Math.log10(1 + amt / 100000) * 185);
  return Math.min(MAX_BUNDLES, Math.max(1, count));
}

export class MoneyStorageSystem {
  constructor(scene, textures, worldState, collisionWorld) {
    this.scene = scene;
    this.textures = textures;
    this.worldState = worldState;
    this.collisionWorld = collisionWorld;
    this.pos = { x: MONEY_STORAGE_POS.x, z: MONEY_STORAGE_POS.z };
    this.rotY = 0; // Front (+Z) faces South directly toward the Entrance Plaza & Manager spawn!
    this.w = 6.0;
    this.d = 4.2;

    this.root = new THREE.Group();
    this.root.name = 'money_storage_vault';
    this.root.userData.noGrayscale = true;
    const baseY = getTerrainHeight(this.pos.x, this.pos.z);
    this.root.position.set(this.pos.x, baseY, this.pos.z);
    this.scene.add(this.root);

    this.slots = buildBundleSlots();
    this.currentShown = 0;
    this.targetShown = 0;
    this.animTimer = 0;
    this.lastLabelVal = -1;
    this.flyingNotes = [];
    this._dummy = new THREE.Object3D();

    this.buildVaultStructure();
    this.buildInstancedCurrency();
    this.syncAmount(this.worldState.moneyStorageCash, true);

    // Listen to live counter collections for satisfying stacking animation!
    this.worldState.onChange((ev, payload) => {
      if (ev === 'storageDeposit' && payload?.amount > 0) {
        this.onDeposit(payload.totalStored);
      }
    });
  }

  buildVaultStructure() {
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: '#606c66', roughness: 0.86 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#13261e', roughness: 0.58, metalness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.32, metalness: 0.72 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#a7f3d0',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      depthWrite: false
    });
    const palletMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#7a5436', roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.72 });

    // Concrete foundation plinth
    const floor = new THREE.Mesh(new THREE.BoxGeometry(this.w + 0.6, 0.2, this.d + 0.8), stoneMat);
    floor.position.set(0, 0.1, 0.1);
    floor.receiveShadow = true;
    this.root.add(floor);

    // Core floor pallets inside vault
    for (const px of [-1.65, 0, 1.65]) {
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 1.05), palletMat);
      pallet.position.set(px, 0.20, 0.55);
      pallet.receiveShadow = true;
      this.root.add(pallet);
    }

    // Rear heavy-duty steel vault shelving rack (levels 1–3)
    const rackW = 4.2;
    for (const sy of [0.18, 1.11, 2.04]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.07, 0.92), steelMat);
      shelf.position.set(0, sy, -0.95);
      shelf.receiveShadow = true;
      this.root.add(shelf);
    }
    for (const sx of [-rackW * 0.5, 0, rackW * 0.5]) {
      for (const sz of [-1.35, -0.55]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.75, 0.08), steelMat);
        post.position.set(sx, 1.48, sz);
        this.root.add(post);
      }
    }

    // Auto-expanding outer overflow wings (revealed smoothly at ₹10L+ / ₹1Cr+ — zero deleted stacks!)
    this.overflowWingL = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.6), stoneMat);
    this.overflowWingL.position.set(-3.25, 0.08, 0.25);
    this.overflowWingL.visible = false;
    this.root.add(this.overflowWingL);

    this.overflowWingR = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.6), stoneMat);
    this.overflowWingR.position.set(3.25, 0.08, 0.25);
    this.overflowWingR.visible = false;
    this.root.add(this.overflowWingR);

    // Back wall + left/right glass display sides (front has wide clear glass gallery!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(this.w, 3.1, 0.24), darkMat);
    backWall.position.set(0, 1.65, -this.d * 0.5 + 0.12);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.root.add(backWall);

    for (const sx of [-1, 1]) {
      const low = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, this.d), darkMat);
      low.position.set(sx * (this.w * 0.5 - 0.09), 0.55, 0);
      this.root.add(low);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, this.d - 0.35), glassMat);
      gl.position.set(sx * (this.w * 0.5 - 0.09), 2.05, 0);
      this.root.add(gl);
    }

    // Corner columns + vault canopy roof + gold fascia trim
    for (const sx of [-this.w * 0.5 + 0.12, this.w * 0.5 - 0.12]) {
      for (const sz of [-this.d * 0.5 + 0.12, this.d * 0.5 - 0.12]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.15, 0.24), darkMat);
        col.position.set(sx, 1.68, sz);
        col.castShadow = true;
        this.root.add(col);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(this.w + 0.55, 0.28, this.d + 0.55), darkMat);
    roof.position.set(0, 3.32, 0);
    roof.castShadow = true;
    this.root.add(roof);

    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(this.w + 0.62, 0.08, this.d + 0.62), trimMat);
    roofTrim.position.set(0, 3.16, 0);
    this.root.add(roofTrim);

    // Clear "MONEY STORAGE" signboard mounted cleanly on front fascia
    const signMat = new THREE.MeshBasicMaterial({ map: makeVaultSignTexture() });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.12, 0.14), [
      darkMat, darkMat, darkMat, darkMat, signMat, signMat
    ]);
    sign.position.set(0, 4.02, this.d * 0.5 + 0.12);
    this.root.add(sign);

    // Live floating stored ₹ sprite
    this.badgeCanvas = document.createElement('canvas');
    this.badgeCanvas.width = 320;
    this.badgeCanvas.height = 96;
    this.badgeCtx = this.badgeCanvas.getContext('2d');
    this.badgeTex = new THREE.CanvasTexture(this.badgeCanvas);
    this.badgeTex.colorSpace = THREE.SRGBColorSpace;
    this.badgeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.badgeTex, transparent: true, depthTest: false }));
    this.badgeSprite.scale.set(3.2, 0.96, 1);
    this.badgeSprite.position.set(0, 5.18, this.d * 0.5 + 0.12);
    this.root.add(this.badgeSprite);

    // Paved stone apron connecting vault directly to entrance plaza road
    const apronMat = new THREE.MeshStandardMaterial({ map: this.textures.pathColor, roughness: 0.88 });
    const roadPt = nearestRoadPoint(this.pos.x, this.pos.z + 2.2);
    const connLen = Math.max(1.2, Math.hypot(roadPt.x - this.pos.x, roadPt.z - (this.pos.z + 2.2)));
    const connYaw = Math.atan2(roadPt.x - this.pos.x, roadPt.z - (this.pos.z + 2.2));
    const conn = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.07, connLen + 1.4), apronMat);
    conn.position.set((roadPt.x - this.pos.x) * 0.5, 0.04, 2.2 + (roadPt.z - (this.pos.z + 2.2)) * 0.5);
    conn.rotation.y = connYaw;
    conn.receiveShadow = true;
    this.root.add(conn);
    registerPavedApron(this.pos.x, this.pos.z + 2.4, 3.2, 1.8, 0);

    // Keep player/visitors cleanly outside solid vault back/side walls
    addStaticWallOBB(this.collisionWorld, 'money_vault_back', this.pos.x, this.pos.z, 0, 0, -this.d * 0.5 + 0.12, this.w * 0.5, 0.18);
    addStaticWallOBB(this.collisionWorld, 'money_vault_left', this.pos.x, this.pos.z, 0, -this.w * 0.5 + 0.12, 0, 0.16, this.d * 0.5);
    addStaticWallOBB(this.collisionWorld, 'money_vault_right', this.pos.x, this.pos.z, 0, this.w * 0.5 - 0.12, 0, 0.16, this.d * 0.5);
  }

  buildInstancedCurrency() {
    this.noteTex = makeRupeeBundleTexture();
    const sideMat = new THREE.MeshStandardMaterial({ color: '#2b7a44', roughness: 0.65 });
    const topMat = new THREE.MeshStandardMaterial({ map: this.noteTex, roughness: 0.58 });
    this.bundleGeo = new THREE.BoxGeometry(0.32, 0.095, 0.18);
    this.bundleMesh = new THREE.InstancedMesh(
      this.bundleGeo,
      [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
      MAX_BUNDLES
    );
    this.bundleMesh.count = 0;
    this.bundleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bundleMesh.castShadow = false;
    this.bundleMesh.receiveShadow = true;
    this.root.add(this.bundleMesh);

    // Reusable pool for smooth arrival stacking bounce notes (max 12 flying bundles)
    this.flyingGroup = new THREE.Group();
    this.root.add(this.flyingGroup);
    this.flyingMat = topMat;
  }

  onDeposit(newTotal) {
    this.syncAmount(newTotal, false);
    // Spawn crisp arrival drop-in stacking animation inside the vault!
    const count = Math.min(8, Math.max(2, this.targetShown - this.currentShown));
    const startIdx = Math.max(0, this.targetShown - count);
    for (let i = 0; i < count; i++) {
      const slot = this.slots[(startIdx + i) % this.slots.length];
      const m = new THREE.Mesh(this.bundleGeo, this.flyingMat);
      m.position.set(slot.x, slot.y + 1.8 + i * 0.18, slot.z + 1.4);
      this.flyingGroup.add(m);
      this.flyingNotes.push({
        mesh: m,
        tx: slot.x,
        ty: slot.y,
        tz: slot.z,
        t: 0,
        dur: 0.45 + i * 0.06
      });
    }
  }

  syncAmount(totalStored, instant = false) {
    const clean = Math.max(0, Number(totalStored) || 0);
    this.targetShown = computeVisibleBundleCount(clean);
    if (instant) {
      this.currentShown = this.targetShown;
      this.rebuildInstances(this.currentShown);
    }
    this.overflowWingL.visible = this.targetShown > 1266;
    this.overflowWingR.visible = this.targetShown > 1526;
    this.updateBadge(clean);
  }

  rebuildInstances(count) {
    const clamped = Math.min(MAX_BUNDLES, Math.max(0, count));
    const d = this._dummy;
    for (let i = 0; i < clamped; i++) {
      const sl = this.slots[i];
      d.position.set(sl.x, sl.y, sl.z);
      d.rotation.set(0, sl.ry, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.bundleMesh.setMatrixAt(i, d.matrix);
    }
    this.bundleMesh.count = clamped;
    this.bundleMesh.instanceMatrix.needsUpdate = true;
  }

  updateBadge(amount) {
    const rounded = Math.round(amount);
    if (this.lastLabelVal === rounded) return;
    this.lastLabelVal = rounded;
    const ctx = this.badgeCtx;
    ctx.clearRect(0, 0, 320, 96);
    ctx.fillStyle = 'rgba(11, 23, 18, 0.92)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 304, 80, 16);
    ctx.fill();
    ctx.strokeStyle = '#f5b942';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 16px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STORED IN VAULT', 160, 34);
    ctx.fillStyle = '#f5b942';
    ctx.font = 'bold 28px Outfit, sans-serif';
    ctx.fillText(formatINR(rounded), 160, 70);
    this.badgeTex.needsUpdate = true;
  }

  isManagerNear(mx, mz, reach = 4.8) {
    return Math.hypot(mx - this.pos.x, mz - (this.pos.z + 2.3)) < reach ||
           (Math.abs(mx - this.pos.x) < this.w * 0.5 + 1.8 && Math.abs(mz - this.pos.z) < this.d * 0.5 + 2.1);
  }

  update(dt) {
    // Sync live in case another flow updated moneyStorageCash directly
    const expected = computeVisibleBundleCount(this.worldState.moneyStorageCash);
    if (expected !== this.targetShown) {
      this.syncAmount(this.worldState.moneyStorageCash, false);
    }

    if (this.currentShown !== this.targetShown) {
      this.animTimer += dt;
      if (this.animTimer >= 0.03) {
        this.animTimer = 0;
        const step = Math.max(1, Math.ceil(Math.abs(this.targetShown - this.currentShown) * 0.25));
        this.currentShown = this.currentShown < this.targetShown
          ? Math.min(this.targetShown, this.currentShown + step)
          : Math.max(this.targetShown, this.currentShown - step);
        this.rebuildInstances(this.currentShown);
      }
    }

    for (let i = this.flyingNotes.length - 1; i >= 0; i--) {
      const f = this.flyingNotes[i];
      f.t += dt;
      const p = Math.min(1, f.t / f.dur);
      const ease = 1 - Math.pow(1 - p, 3);
      f.mesh.position.set(
        THREE.MathUtils.lerp(f.mesh.position.x, f.tx, ease),
        THREE.MathUtils.lerp(f.mesh.position.y, f.ty, ease) + Math.sin(p * Math.PI) * 0.35,
        THREE.MathUtils.lerp(f.mesh.position.z, f.tz, ease)
      );
      if (p >= 1) {
        this.flyingGroup.remove(f.mesh);
        this.flyingNotes.splice(i, 1);
      }
    }
  }
}
