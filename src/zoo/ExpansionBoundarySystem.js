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
    const zLine = pts[0][1]; // Dead-straight constant Z (-7.6m) across entire zoo!
    const xStart = pts[0][0];
    const xEnd = pts[pts.length - 1][0];
    const totalLen = xEnd - xStart;
    const step = 4.0;
    const count = Math.round(totalLen / step);

    // One dead-straight steel-post fence from West wall (-176) to East wall (+176) — ZERO zig-zags!
    for (let i = 0; i < count; i++) {
      const px = xStart + (i / count) * totalLen;
      const mx = px + (step * 0.5);
      const py = getTerrainHeight(px, zLine);
      const my = getTerrainHeight(mx, zLine);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.16), this.mats.post);
      post.position.set(px, py + 0.775, zLine);
      post.castShadow = true;
      this.tier1FenceGroup.add(post);

      // Leave only narrow physical cutout where outer N-S rails pass at x=-168.5 / x=+168.5
      if (distToTrainTrack(mx, zLine) < 1.25 && (mx < -160 || mx > 160)) continue;

      const curb = new THREE.Mesh(new THREE.BoxGeometry(step, 0.2, 0.22), this.mats.curb);
      curb.position.set(mx, my + 0.1, zLine);
      curb.receiveShadow = true;
      this.tier1FenceGroup.add(curb);

      const midRail = new THREE.Mesh(new THREE.BoxGeometry(step, 0.08, 0.07), this.mats.railDark);
      midRail.position.set(mx, my + 0.78, zLine);
      this.tier1FenceGroup.add(midRail);

      const redRail = new THREE.Mesh(new THREE.BoxGeometry(step, 0.11, 0.09), this.mats.railRed);
      redRail.position.set(mx, my + 1.38, zLine);
      this.tier1FenceGroup.add(redRail);
    }

    const endPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.16), this.mats.post);
    endPost.position.set(xEnd, getTerrainHeight(xEnd, zLine) + 0.775, zLine);
    this.tier1FenceGroup.add(endPost);

    // 4 clean low progress placards placed well clear of ALL railway crossings & crossbuck signs!
    const signXs = [-126.0, -16.0, 56.0, 128.0];
    const prog = this.worldState.getTier1Progress();
    const initTex = makeFenceProgressTexture(prog.unlocked, prog.total);
    const signMat = new THREE.MeshBasicMaterial({ map: initTex });
    this.tier1SignMat = signMat;

    for (const sx of signXs) {
      const sy = getTerrainHeight(sx, zLine);
      const placard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.88, 0.12), [
        this.mats.post, this.mats.post, this.mats.post, this.mats.post, signMat, signMat
      ]);
      placard.position.set(sx, sy + 2.02, zLine);
      this.tier1FenceGroup.add(placard);
      for (const ox of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.75, 0.1), this.mats.post);
        leg.position.set(sx + ox, sy + 1.55, zLine);
        this.tier1FenceGroup.add(leg);
      }
      this.tier1Signs.push({ x: sx, z: zLine, mesh: placard });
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

  // Hard physical fence enforcement! Blocks crossing south past the red-line fence until Section 1 is 15/15 unlocked,
  // AND keeps locked shop interiors cordoned off while leaving every unlocked shop/enclosure 100% open!
  isBlockedTransition(currX, currZ, nextX, nextZ) {
    if (!this.worldState.isTier1Complete()) {
      const fenceZ = getTier1FenceZAtX(nextX);
      if (nextZ > fenceZ - 0.55) {
        // Allow walking north if somehow south of fence, never deeper south!
        const currFenceZ = getTier1FenceZAtX(currX);
        if (!(currZ > currFenceZ - 0.55 && nextZ < currZ)) return true;
      }
    }

    // Block stepping INSIDE locked shops across their yellow cordon rail (unlock prompt remains reachable outside!)
    for (let i = 0; i < SHOP_SPECS.length; i++) {
      const sp = SHOP_SPECS[i];
      if (this.worldState.isShopUnlocked(sp.id)) continue;
      const dx = nextX - sp.center.x;
      const dz = nextZ - sp.center.z;
      const maxSpan = Math.max(sp.w, sp.d) + 2.5;
      if (Math.abs(dx) > maxSpan || Math.abs(dz) > maxSpan) continue;
      const cos = Math.cos(sp.rotY || 0);
      const sin = Math.sin(sp.rotY || 0);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const hw = sp.w * 0.5 + 0.3;
      const hd = sp.d * 0.5;
      if (Math.abs(lx) < hw && lz > -hd && lz < hd + 0.92) {
        const cdx = currX - sp.center.x;
        const cdz = currZ - sp.center.z;
        const clz = cdx * sin + cdz * cos;
        // Allow backing out if already inside
        if (clz < hd + 0.92 && lz > clz) continue;
        return true;
      }
    }
    return false;
  }

  findNearbyLockedGate() {
    return null;
  }
}
