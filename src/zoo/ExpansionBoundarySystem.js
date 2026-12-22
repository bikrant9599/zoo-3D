import * as THREE from 'three';
import { ENCLOSURE_SPECS, getTerrainHeight } from './ZooLayout.js';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';
import { TIER_1_FENCE_POINTS, getTier1FenceZAtX } from '../data/ProgressionConfig.js';
import { distToTrainTrack } from '../zoo/TrainLayout.js';

// Ordered Progression Sequence for Shops (when player unlocks one shop, the active
// "NEXT SHOP" cordon & highlight seamlessly advance to the next locked shop in line!)
export const SHOP_UNLOCK_ORDER = [
  'gift_shop',      // Starter (FREE)
  'coffee_shop',    // Next shop (Section 1 — North Tier!)
  'juice_shop',     // Section 2 (opens after Section 1 is unlocked!)
  'ice_cream_shop',
  'food_shop',
  'snack_shop',
  'toy_shop',
  'merch_shop',
  'souvenir_shop',
  'restaurant'
];

export const EXPANSION_FENCE_SEGMENTS = [];
export const EXPANSION_GATES = [];

function makeFenceProgressTexture(unlocked, total) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.fillStyle = '#fef2f2';
  ctx.font = 'bold 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SECTION 2 LOCKED', 256, 62);
  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 26px Inter, sans-serif';
  ctx.fillText(`UNLOCK NORTH SECTION: ${unlocked} / ${total}`, 256, 110);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Section 1 Red-Line Boundary Fence + Per-Shop & Per-Enclosure Lock Cordons
// - Builds one continuous sleek boundary fence from West wall (-176) to East wall (+176)
//   directly along TIER_1_FENCE_POINTS (matching the user's red lines!).
// - NO giant overhead black arch gates!
// - Blocks both Manager & Customers from entering Section 2 (below the line) until every
//   North Tier enclosure & shop (15 / 15) is unlocked. Once complete, the fence opens automatically!
export class ExpansionBoundarySystem {
  constructor(scene, worldState) {
    this.scene = scene;
    this.worldState = worldState;
    this.shopCordons = new Map();
    this.enclosureCordons = new Map();
    this.tier1Signs = [];
    this.lastTier1Key = '';
    this.nextShopId = null;
    this.gates = [];

    this.root = new THREE.Group();
    this.root.name = 'lock_cordons_root';
    this.scene.add(this.root);

    this.mats = {
      post: new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.48, metalness: 0.68 }),
      railDark: new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.45, metalness: 0.5 }),
      railRed: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45, metalness: 0.18 }),
      railYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 }),
      railNext: new THREE.MeshStandardMaterial({ color: '#f5b942', emissive: '#f59e0b', emissiveIntensity: 0.45, roughness: 0.35 }),
      curb: new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.9 })
    };

    this.tier1FenceGroup = new THREE.Group();
    this.tier1FenceGroup.name = 'tier1_red_line_fence';
    this.root.add(this.tier1FenceGroup);

    this.buildTier1RedLineFence();
    this.buildShopCordons();
    this.buildEnclosureCordons();
    this.buildNextShopBeacon();
    this.syncZoneStates(true);
  }

  buildTier1RedLineFence() {
    const pts = TIER_1_FENCE_POINTS;
    for (let s = 0; s < pts.length - 1; s++) {
      const [x1, z1] = pts[s];
      const [x2, z2] = pts[s + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const yaw = -Math.atan2(dz, dx);
      const step = 4.2;
      const count = Math.max(1, Math.round(len / step));

      for (let i = 0; i < count; i++) {
        const t0 = i / count;
        const t1 = (i + 1) / count;
        const mx = x1 + dx * ((t0 + t1) * 0.5);
        const mz = z1 + dz * ((t0 + t1) * 0.5);
        // Leave narrow clean clearance where north-south railway cuts directly through x=-168.5 / x=168.5
        const isRailEdge = distToTrainTrack(mx, mz) < 1.8 && (mx < -160 || mx > 160);
        const segLen = Math.hypot(dx / count, dz / count);
        const y0 = getTerrainHeight(mx, mz);

        // Posts
        const px = x1 + dx * t0;
        const pz = z1 + dz * t0;
        const py = getTerrainHeight(px, pz);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 0.18), this.mats.post);
        post.position.set(px, py + 0.775, pz);
        post.castShadow = true;
        this.tier1FenceGroup.add(post);

        if (isRailEdge) continue;

        // Low concrete curb
        const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.2, 0.24), this.mats.curb);
        curb.position.set(mx, y0 + 0.1, mz);
        curb.rotation.y = yaw;
        curb.receiveShadow = true;
        this.tier1FenceGroup.add(curb);

        // Lower dark steel bar
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.08, 0.07), this.mats.railDark);
        midRail.position.set(mx, y0 + 0.78, mz);
        midRail.rotation.y = yaw;
        this.tier1FenceGroup.add(midRail);

        // Crisp red top barrier rail matching the user's red fence lines!
        const redRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.11, 0.09), this.mats.railRed);
        redRail.position.set(mx, y0 + 1.38, mz);
        redRail.rotation.y = yaw;
        this.tier1FenceGroup.add(redRail);
      }

      // End post
      const endPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 0.18), this.mats.post);
      endPost.position.set(x2, getTerrainHeight(x2, z2) + 0.775, z2);
      this.tier1FenceGroup.add(endPost);
    }

    // 4 clean low progress placards right on the fence at the 4 main north-south road crossings (no archways!)
    const signXs = [-126.0, -31.5, 33.5, 128.0];
    const prog = this.worldState.getTier1Progress();
    const initTex = makeFenceProgressTexture(prog.unlocked, prog.total);
    const signMat = new THREE.MeshBasicMaterial({ map: initTex });
    this.tier1SignMat = signMat;

    for (const sx of signXs) {
      const sz = getTier1FenceZAtX(sx);
      const sy = getTerrainHeight(sx, sz);
      const placard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.88, 0.12), [
        this.mats.post, this.mats.post, this.mats.post, this.mats.post, signMat, signMat
      ]);
      placard.position.set(sx, sy + 1.98, sz);
      this.tier1FenceGroup.add(placard);
      for (const ox of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.75, 0.1), this.mats.post);
        leg.position.set(sx + ox, sy + 1.55, sz);
        this.tier1FenceGroup.add(leg);
      }
      this.tier1Signs.push({ x: sx, z: sz, mesh: placard });
    }
    this.lastTier1Key = `${prog.unlocked}/${prog.total}`;
  }

  buildShopCordons() {
    for (const spec of SHOP_SPECS) {
      const grp = new THREE.Group();
      grp.position.set(spec.center.x, getTerrainHeight(spec.center.x, spec.center.z), spec.center.z);
      grp.rotation.y = spec.rotY;

      const spanW = spec.w + 0.5;
      const frontZ = spec.d * 0.5 + 0.92;
      const halfW = spanW * 0.5;

      for (const px of [-halfW, 0, halfW]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.96, 0.11), this.mats.post);
        post.position.set(px, 0.48, frontZ);
        post.castShadow = true;
        grp.add(post);
      }
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.08, 0.07), this.mats.railYellow);
      railTop.position.set(0, 0.86, frontZ);
      railTop.userData.isBarrierTop = true;
      grp.add(railTop);

      const railLow = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.06, 0.06), this.mats.railDark);
      railLow.position.set(0, 0.44, frontZ);
      grp.add(railLow);

      for (const sx of [-halfW, halfW]) {
        const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.05), this.mats.railDark);
        sideRail.position.set(sx, 0.86, frontZ - 0.52);
        grp.add(sideRail);
      }

      this.root.add(grp);
      this.shopCordons.set(spec.id, grp);
    }
  }

  buildEnclosureCordons() {
    for (const enc of ENCLOSURE_SPECS) {
      if (enc.id === 'rabbit' || !enc.viewingCounter?.viewingDeck) continue;
      const dk = enc.viewingCounter.viewingDeck;
      const grp = new THREE.Group();
      const isHorizontal = dk.w >= dk.d;
      const span = (isHorizontal ? dk.w : dk.d) - 0.2;
      const awayX = dk.x - enc.center.x;
      const awayZ = dk.z - enc.center.z;
      const cx = isHorizontal ? dk.x : dk.x + Math.sign(awayX || 1) * (dk.w * 0.5 + 0.18);
      const cz = isHorizontal ? dk.z + Math.sign(awayZ || 1) * (dk.d * 0.5 + 0.18) : dk.z;
      const y0 = getTerrainHeight(cx, cz);

      grp.position.set(cx, y0, cz);
      if (!isHorizontal) grp.rotation.y = Math.PI / 2;

      for (const px of [-span * 0.5, span * 0.5]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), this.mats.post);
        post.position.set(px, 0.45, 0);
        grp.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.08, 0.06), this.mats.railYellow);
      rail.position.set(0, 0.82, 0);
      grp.add(rail);

      this.root.add(grp);
      this.enclosureCordons.set(enc.id, grp);
    }
  }

  buildNextShopBeacon() {
    const geo = new THREE.RingGeometry(1.15, 1.48, 28);
    this.nextRingMat = new THREE.MeshBasicMaterial({
      color: '#f5b942',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72
    });
    this.nextShopRing = new THREE.Mesh(geo, this.nextRingMat);
    this.nextShopRing.rotation.x = -Math.PI / 2;
    this.nextShopRing.visible = false;
    this.root.add(this.nextShopRing);
  }

  getNextLockedShop() {
    const tier1Done = this.worldState.isTier1Complete();
    for (const id of SHOP_UNLOCK_ORDER) {
      if (this.worldState.isShopUnlocked(id)) continue;
      const sp = SHOP_SPECS.find((s) => s.id === id);
      if (!sp) continue;
      if (!tier1Done && sp.center.z > getTier1FenceZAtX(sp.center.x)) continue;
      return sp;
    }
    return null;
  }

  syncZoneStates() {
    const prog = this.worldState.getTier1Progress();
    // Show continuous red-line boundary fence until ALL 15 Section 1 (North Tier) items are unlocked!
    this.tier1FenceGroup.visible = !prog.complete;

    const pKey = `${prog.unlocked}/${prog.total}`;
    if (this.lastTier1Key !== pKey && this.tier1SignMat) {
      this.lastTier1Key = pKey;
      this.tier1SignMat.map = makeFenceProgressTexture(prog.unlocked, prog.total);
      this.tier1SignMat.needsUpdate = true;
    }

    const nextShop = this.getNextLockedShop();
    this.nextShopId = nextShop ? nextShop.id : null;

    for (const [id, grp] of this.shopCordons.entries()) {
      const locked = !this.worldState.isShopUnlocked(id);
      grp.visible = locked;
      if (locked) {
        const isNext = id === this.nextShopId;
        grp.traverse((ch) => {
          if (ch.userData?.isBarrierTop) {
            ch.material = isNext ? this.mats.railNext : this.mats.railYellow;
          }
        });
      }
    }

    if (nextShop) {
      const cos = Math.cos(nextShop.rotY);
      const sin = Math.sin(nextShop.rotY);
      const fx = nextShop.center.x + (nextShop.d * 0.5 + 1.95) * sin;
      const fz = nextShop.center.z + (nextShop.d * 0.5 + 1.95) * cos;
      this.nextShopRing.position.set(fx, 0.09, fz);
      this.nextShopRing.visible = true;
    } else {
      this.nextShopRing.visible = false;
    }

    for (const [id, grp] of this.enclosureCordons.entries()) {
      grp.visible = !this.worldState.isEnclosureUnlocked(id);
    }
  }

  update() {
    if (this.nextShopRing?.visible) {
      const t = performance.now() * 0.004;
      this.nextRingMat.opacity = 0.45 + 0.35 * Math.sin(t);
      const sc = 0.96 + 0.08 * Math.sin(t);
      this.nextShopRing.scale.setScalar(sc);
    }
  }

  // Hard physical fence enforcement! Blocks crossing south past the red-line fence until Section 1 is 15/15 unlocked!
  isBlockedTransition(currX, currZ, nextX, nextZ) {
    if (this.worldState.isTier1Complete()) return false;
    const fenceZ = getTier1FenceZAtX(nextX);
    if (nextZ > fenceZ - 0.55) {
      // Allow walking north if somehow south of fence, never deeper south!
      const currFenceZ = getTier1FenceZAtX(currX);
      if (currZ > currFenceZ - 0.55 && nextZ < currZ) return false;
      return true;
    }
    return false;
  }

  findNearbyLockedGate() {
    return null;
  }
}
