import * as THREE from 'three';
import { ENCLOSURE_SPECS, getTerrainHeight } from './ZooLayout.js';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';

// Ordered Progression Sequence for Shops (when player unlocks one shop, the active
// "NEXT SHOP" cordon & highlight seamlessly advance to the next locked shop in line!)
export const SHOP_UNLOCK_ORDER = [
  'gift_shop',      // Starter (FREE)
  'coffee_shop',    // Next shop near entrance
  'juice_shop',
  'ice_cream_shop',
  'food_shop',
  'snack_shop',
  'toy_shop',
  'merch_shop',
  'souvenir_shop',
  'restaurant'
];

// Clean Per-Shop & Per-Enclosure Lock Cordon System (NO big dark overhead arch gates across roads!)
// - Walking paths stay 100% open so players can walk freely to inspect & unlock the next shop or cage.
// - Every LOCKED shop gets a sleek low black-and-yellow striped barrier cordon tightly across its
//   front service counter (leaving the signboard completely readable above!).
// - Every LOCKED enclosure gets a sleek low barrier rail across its viewing deck entrance.
// - When a shop is unlocked, its cordon vanishes and the active "NEXT SHOP" marker shifts automatically
//   to the next locked shop in progression order!
export const EXPANSION_FENCE_SEGMENTS = [];
export const EXPANSION_GATES = [];

export class ExpansionBoundarySystem {
  constructor(scene, worldState) {
    this.scene = scene;
    this.worldState = worldState;
    this.shopCordons = new Map();       // shopId -> THREE.Group
    this.enclosureCordons = new Map();  // encId -> THREE.Group
    this.nextShopId = null;
    this.gates = [];
    this.root = new THREE.Group();
    this.root.name = 'lock_cordons_root';
    this.scene.add(this.root);

    this.mats = {
      post: new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.48, metalness: 0.68 }),
      railDark: new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.45, metalness: 0.5 }),
      railYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 }),
      railNext: new THREE.MeshStandardMaterial({ color: '#f5b942', emissive: '#f59e0b', emissiveIntensity: 0.45, roughness: 0.35 })
    };

    this.buildShopCordons();
    this.buildEnclosureCordons();
    this.buildNextShopBeacon();
    this.syncZoneStates(true);
  }

  buildShopCordons() {
    for (const spec of SHOP_SPECS) {
      const grp = new THREE.Group();
      grp.position.set(spec.center.x, getTerrainHeight(spec.center.x, spec.center.z), spec.center.z);
      grp.rotation.y = spec.rotY;

      const spanW = spec.w + 0.5;
      const frontZ = spec.d * 0.5 + 0.92;
      const halfW = spanW * 0.5;

      // Low waist-high sleek cordon posts + twin horizontal barrier rails in front of locked shop counter
      // (Never blocks the signboard mounted high at y = 3.60m!)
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

      // Side returns back to shop corners so the locked storefront is clearly framed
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
    // Sleek glowing golden ground ring guiding the player directly to the NEXT locked shop!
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
    for (const id of SHOP_UNLOCK_ORDER) {
      if (!this.worldState.isShopUnlocked(id)) {
        return SHOP_SPECS.find((s) => s.id === id) || null;
      }
    }
    return null;
  }

  syncZoneStates() {
    const nextShop = this.getNextLockedShop();
    this.nextShopId = nextShop ? nextShop.id : null;

    // Show cordon strictly on LOCKED shops; highlight the NEXT locked shop in bright gold!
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

    // Move guiding ground ring right onto the NEXT locked shop!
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

    // Show cordon strictly on LOCKED enclosures!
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

  // No giant road-blocking zone walls anymore! Roads stay freely walkable so player & customers
  // can reach every unlocked shop/enclosure and walk straight to the next locked shop/cage counter.
  isBlockedTransition() {
    return false;
  }

  findNearbyLockedGate() {
    return null;
  }
}
