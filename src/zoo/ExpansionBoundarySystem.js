import * as THREE from 'three';
import { getTerrainHeight } from './ZooLayout.js';
import { getZoneIdForPoint, isPointInStarterZone } from '../core/WorldZoneShader.js';
import { formatINR, getZoneUnlockPrice } from '../data/ProgressionConfig.js';
import { distToTrainTrack } from './TrainLayout.js';

function makeGateSign(title, subtitle, unlocked = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d');
  ctx.fillStyle = unlocked ? '#153a2a' : '#1b1d22';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = unlocked ? '#34d399' : '#f3f4f6';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  let fs = 32;
  ctx.font = `bold ${fs}px Outfit, sans-serif`;
  while (ctx.measureText(title).width > 460 && fs > 20) {
    fs -= 2;
    ctx.font = `bold ${fs}px Outfit, sans-serif`;
  }
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = unlocked ? '#34d399' : '#e5e7eb';
  ctx.font = 'bold 26px Inter, sans-serif';
  ctx.fillText(subtitle, 256, 110);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Clean continuous boundary fencing & sliding gates dividing Starter Zoo <-> Locked Expansion Zones!
// Strictly placed clear of Rabbit Meadow, Gift Shop, Entrance, Exit, Tiger, Lion, Coffee Shop & Railway!
export const EXPANSION_FENCE_SEGMENTS = [
  // West edge of Starter Zoo (x = -12.5, separating Starter from west_expansion)
  { x1: -12.5, z1: -75.5, x2: -12.5, z2: -55.4, zone: 'west_expansion' },
  // Gate opening for West Wing: x = -12.5, z = -55.4 .. -48.6 (width 6.8m across gate_concourse/west_loop!)
  { x1: -12.5, z1: -48.6, x2: -12.5, z2: -45.5, zone: 'west_expansion' },

  // South edge of Starter Zoo (z = -45.5, separating Starter from central_expansion)
  { x1: -12.5, z1: -45.5, x2: 31.0, z2: -45.5, zone: 'central_expansion' },
  // Gate opening for Central Park: z = -45.5, x = 31.0 .. 37.6 (width 6.6m across east_loop!)
  { x1: 37.6, z1: -45.5, x2: 43.5, z2: -45.5, zone: 'central_expansion' },

  // East edge of Starter Zoo (tapered clear of Tiger fence -> joins EXIT_GATE East Wing at 51.8, -75.5!)
  { x1: 43.5, z1: -45.5, x2: 43.5, z2: -50.0, zone: 'central_expansion' },
  { x1: 43.5, z1: -50.0, x2: 51.8, z2: -62.0, zone: 'central_expansion' },
  { x1: 51.8, z1: -62.0, x2: 51.8, z2: -75.5, zone: 'central_expansion' },

  // East Expansion Zone separator (x = 89.0, clears Tiger maxX=84 & Croc/Alligator minX=95.5!)
  { x1: 89.0, z1: -75.5, x2: 89.0, z2: -15.5, zone: 'east_expansion' },
  // Gate opening across east_reptile_connect (z = -12.0, width 7.0m -> leaves rail clean!)
  { x1: 89.0, z1: -8.5, x2: 89.0, z2: 52.5, zone: 'east_expansion' },
  // Gate opening across east_aquarium_connect (z = 56.0, width 7.0m)
  { x1: 89.0, z1: 59.5, x2: 89.0, z2: 100.8, zone: 'east_expansion' },

  // South Bird Gardens separator (z = 100.8, clears railway z=97.8 & Bird enclosures z=102.2!)
  { x1: -11.0, z1: 100.8, x2: 82.0, z2: 100.8, zone: 'south_expansion' },
  // Gate opening across bird_boulevard_connector (x = -14.0, width 6.0m)
  { x1: -45.0, z1: 100.8, x2: -17.0, z2: 100.8, zone: 'south_expansion' }
];

export const EXPANSION_GATES = [
  {
    id: 'gate_west',
    zoneId: 'west_expansion',
    label: 'WEST MAMMALS & COFFEE WING',
    x: -12.5,
    z: -52.0,
    width: 6.8,
    yaw: Math.PI / 2, // Facing +X into Starter Zoo so sign reads clearly!
    interactPos: { x: -10.5, z: -52.0 }
  },
  {
    id: 'gate_central',
    zoneId: 'central_expansion',
    label: 'CENTRAL LAKE & BIG CATS',
    x: 34.3,
    z: -45.5,
    width: 6.6,
    yaw: Math.PI, // Facing -Z into Starter Zoo!
    interactPos: { x: 34.3, z: -47.6 }
  },
  {
    id: 'gate_east_reptile',
    zoneId: 'east_expansion',
    label: 'EAST REPTILES & AQUARIUMS',
    x: 89.0,
    z: -12.0,
    width: 7.0,
    yaw: -Math.PI / 2, // Facing -X into Central Zoo!
    interactPos: { x: 86.2, z: -12.0 }
  },
  {
    id: 'gate_east_aquarium',
    zoneId: 'east_expansion',
    label: 'OCEANARIUM AQUARIUMS',
    x: 89.0,
    z: 56.0,
    width: 7.0,
    yaw: -Math.PI / 2,
    interactPos: { x: 86.2, z: 56.0 }
  },
  {
    id: 'gate_south_birds',
    zoneId: 'south_expansion',
    label: 'SOUTH BIRD GARDENS',
    x: -14.0,
    z: 100.8,
    width: 6.0,
    yaw: Math.PI,
    interactPos: { x: -14.0, z: 98.4 }
  }
];

export class ExpansionBoundarySystem {
  constructor(scene, worldState) {
    this.scene = scene;
    this.worldState = worldState;
    this.gates = [];
    this.zoneFenceGroups = new Map(); // zoneId -> THREE.Group (hidden smoothly when unlocked!)
    this.root = new THREE.Group();
    this.root.name = 'expansion_boundaries_root';
    this.scene.add(this.root);

    this.mats = {
      post: new THREE.MeshStandardMaterial({ color: '#2b313a', roughness: 0.45, metalness: 0.65 }),
      rail: new THREE.MeshStandardMaterial({ color: '#3b424c', roughness: 0.5, metalness: 0.55 }),
      bar: new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.42, metalness: 0.72 }),
      warn: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.52 })
    };

    this.buildFences();
    this.buildGates();
    this.syncZoneStates(true);
  }

  buildFences() {
    for (const seg of EXPANSION_FENCE_SEGMENTS) {
      let grp = this.zoneFenceGroups.get(seg.zone);
      if (!grp) {
        grp = new THREE.Group();
        this.zoneFenceGroups.set(seg.zone, grp);
        this.root.add(grp);
      }
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const len = Math.hypot(dx, dz);
      const yaw = -Math.atan2(dz, dx);
      const step = 3.2;
      const count = Math.max(1, Math.round(len / step));

      for (let i = 0; i < count; i++) {
        const t0 = i / count;
        const t1 = (i + 1) / count;
        const mx = seg.x1 + dx * ((t0 + t1) * 0.5);
        const mz = seg.z1 + dz * ((t0 + t1) * 0.5);
        // Never drop fence across active railway tracks!
        if (distToTrainTrack(mx, mz) < 2.2) continue;

        const segLen = Math.hypot(dx / count, dz / count);
        const y0 = getTerrainHeight(mx, mz);

        // Clean low curb + top & bottom horizontal steel rails + vertical pickets
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.08, 0.08), this.mats.rail);
        topRail.position.set(mx, y0 + 1.55, mz);
        topRail.rotation.y = yaw;
        grp.add(topRail);

        const midRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.06, 0.06), this.mats.rail);
        midRail.position.set(mx, y0 + 0.85, mz);
        midRail.rotation.y = yaw;
        grp.add(midRail);

        const px = seg.x1 + dx * t0;
        const pz = seg.z1 + dz * t0;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.18), this.mats.post);
        post.position.set(px, y0 + 0.9, pz);
        post.castShadow = true;
        grp.add(post);
      }
      const endPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.18), this.mats.post);
      endPost.position.set(seg.x2, getTerrainHeight(seg.x2, seg.z2) + 0.9, seg.z2);
      grp.add(endPost);
    }
  }

  buildGates() {
    for (const gDef of EXPANSION_GATES) {
      const grp = new THREE.Group();
      grp.position.set(gDef.x, getTerrainHeight(gDef.x, gDef.z), gDef.z);
      grp.rotation.y = gDef.yaw;

      const hw = gDef.width * 0.5;
      // Overhead steel arch portal frame
      for (const sx of [-hw, hw]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.8, 0.38), this.mats.post);
        pillar.position.set(sx, 1.9, 0);
        pillar.castShadow = true;
        grp.add(pillar);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(gDef.width + 0.6, 0.36, 0.36), this.mats.post);
      lintel.position.set(0, 3.7, 0);
      grp.add(lintel);

      // Signboard readable from the unlocked side!
      const signMat = new THREE.MeshBasicMaterial({
        map: makeGateSign(gDef.label, `LOCKED • ${formatINR(getZoneUnlockPrice(gDef.zoneId))}`, false)
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(gDef.width - 0.3, 5.2), 1.0, 0.14), signMat);
      sign.position.set(0, 4.35, 0);
      grp.add(sign);

      // Sliding double steel gate doors (slide apart smoothly to sides when unlocked!)
      const leafW = hw - 0.08;
      const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, 1.9, 0.1), this.mats.bar);
      leftLeaf.position.set(-leafW * 0.5, 0.95, 0);
      leftLeaf.castShadow = true;
      grp.add(leftLeaf);

      const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, 1.9, 0.1), this.mats.bar);
      rightLeaf.position.set(leafW * 0.5, 0.95, 0);
      rightLeaf.castShadow = true;
      grp.add(rightLeaf);

      // Yellow safety lock stripe across each closed leaf
      for (const leaf of [leftLeaf, rightLeaf]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.88, 0.16, 0.12), this.mats.warn);
        stripe.position.set(0, 0.15, 0);
        leaf.add(stripe);
      }

      this.root.add(grp);
      this.gates.push({
        def: gDef,
        group: grp,
        leftLeaf,
        rightLeaf,
        leafW,
        signMat,
        openProgress: 0,
        lastUnlocked: false
      });
    }
  }

  syncZoneStates(instant = false) {
    for (const [zoneId, grp] of this.zoneFenceGroups.entries()) {
      const unlocked = this.worldState.isZoneUnlocked(zoneId);
      // Hide perimeter divider fence cleanly once the zone behind it opens!
      grp.visible = !unlocked;
    }
    for (const g of this.gates) {
      const unlocked = this.worldState.isZoneUnlocked(g.def.zoneId);
      if (instant) {
        g.openProgress = unlocked ? 1 : 0;
        const slide = g.openProgress * (g.leafW + 0.15);
        g.leftLeaf.position.x = -g.leafW * 0.5 - slide;
        g.rightLeaf.position.x = g.leafW * 0.5 + slide;
        g.leftLeaf.visible = !unlocked;
        g.rightLeaf.visible = !unlocked;
      }
      if (g.lastUnlocked !== unlocked) {
        g.lastUnlocked = unlocked;
        g.signMat.map = unlocked
          ? makeGateSign(g.def.label, 'OPEN • WELCOME', true)
          : makeGateSign(g.def.label, `LOCKED • ${formatINR(getZoneUnlockPrice(g.def.zoneId))}`, false);
        g.signMat.needsUpdate = true;
      }
    }
  }

  update(dt) {
    for (const g of this.gates) {
      const unlocked = this.worldState.isZoneUnlocked(g.def.zoneId);
      const target = unlocked ? 1 : 0;
      if (Math.abs(g.openProgress - target) > 0.002) {
        g.openProgress = THREE.MathUtils.lerp(g.openProgress, target, 1 - Math.exp(-3.5 * dt));
        const slide = g.openProgress * (g.leafW + 0.15);
        g.leftLeaf.position.x = -g.leafW * 0.5 - slide;
        g.rightLeaf.position.x = g.leafW * 0.5 + slide;
      }
      g.leftLeaf.visible = g.openProgress < 0.96;
      g.rightLeaf.visible = g.openProgress < 0.96;
    }
  }

  // Hard containment check: keeps Manager & Customers from stepping into ANY locked expansion zone!
  isBlockedTransition(currX, currZ, nextX, nextZ) {
    const nextZone = getZoneIdForPoint(nextX, nextZ);
    if (this.worldState.isZoneUnlocked(nextZone)) return false;
    // Allow actors who are somehow already inside a locked zone to walk back out toward starter_zone!
    const currZone = getZoneIdForPoint(currX, currZ);
    if (!this.worldState.isZoneUnlocked(currZone)) {
      if (isPointInStarterZone(nextX, nextZ)) return false;
      const currDistStarter = Math.hypot(currX - 15, currZ - (-58));
      const nextDistStarter = Math.hypot(nextX - 15, nextZ - (-58));
      return nextDistStarter >= currDistStarter;
    }
    return true;
  }

  findNearbyLockedGate(x, z, maxDist = 4.5) {
    for (const g of this.gates) {
      if (this.worldState.isZoneUnlocked(g.def.zoneId)) continue;
      if (
        Math.hypot(x - g.def.x, z - g.def.z) < maxDist ||
        Math.hypot(x - g.def.interactPos.x, z - g.def.interactPos.z) < maxDist
      ) {
        return g.def;
      }
    }
    return null;
  }
}
