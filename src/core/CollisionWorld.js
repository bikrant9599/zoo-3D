import * as THREE from 'three';
import {
  BENCH_SPOTS,
  ENCLOSURE_SPECS,
  OAK_TREE_SPOTS,
  STREETLIGHT_SPOTS,
  WATER_BODIES,
  ZOO_BOUNDS,
  ZOO_WALL_BOUNDS,
  ellipseDist
} from '../zoo/ZooLayout.js';

export const STATIC_AABBS = [
  // Entrance Lodge Wings (central 8.6m portal x: -4.3 .. +4.3 is completely open!)
  { id: 'lodge_west', cx: -8.6, cz: -75.5, hw: 4.4, hd: 4.2 },
  { id: 'lodge_east', cx: 8.6, cz: -75.5, hw: 4.4, hd: 4.2 },
  // Zoo Perimeter North Boundary Wings (with separate openings for Entrance Lodge x: -13..+13 AND Exit Gate x: 39.2..51.8!)
  { id: 'wall_n_west', cx: (ZOO_WALL_BOUNDS.minX + -13.0) * 0.5, cz: -75.5, hw: (-13.0 - ZOO_WALL_BOUNDS.minX) * 0.5, hd: 0.45 },
  { id: 'wall_n_east_a', cx: (13.0 + 39.2) * 0.5, cz: -75.5, hw: (39.2 - 13.0) * 0.5, hd: 0.45 },
  { id: 'wall_n_east_b', cx: (51.8 + ZOO_WALL_BOUNDS.maxX) * 0.5, cz: -75.5, hw: (ZOO_WALL_BOUNDS.maxX - 51.8) * 0.5, hd: 0.45 },
  // Dedicated Exit Gate Lodge Wings (central 6.1m portal x: 42.45 .. 48.55 is completely open!)
  { id: 'exit_wing_west', cx: 40.8, cz: -75.5, hw: 1.65, hd: 3.3 },
  { id: 'exit_wing_east', cx: 50.2, cz: -75.5, hw: 1.65, hd: 3.3 },
  // Exit Courtyard outer railing boundaries
  { id: 'exit_rail_e', cx: 53.4, cz: -86.2, hw: 0.16, hd: 7.2 },
  { id: 'exit_rail_w', cx: 37.6, cz: -82.9, hw: 0.16, hd: 3.9 },
  { id: 'exit_rail_n', cx: 50.75, cz: -93.3, hw: 2.75, hd: 0.16 },
  // Washrooms & Baby Care (cleanly off the east road, facing south toward plaza 66,62)
  { id: 'washrooms', cx: 63.5, cz: 51.5, hw: 3.6, hd: 2.4 },
  // Parking Tour Buses
  { id: 'bus_w', cx: -18, cz: -132, hw: 4.9, hd: 1.55 },
  { id: 'bus_e', cx: 18, cz: -132, hw: 4.9, hd: 1.55 },
  // Parked Cars
  { id: 'car_1', cx: -24, cz: -112, hw: 1.15, hd: 2.2 },
  { id: 'car_2', cx: -15, cz: -112, hw: 1.15, hd: 2.2 },
  { id: 'car_3', cx: -10.5, cz: -112, hw: 1.15, hd: 2.2 },
  { id: 'car_4', cx: 10.5, cz: -112, hw: 1.15, hd: 2.2 },
  { id: 'car_5', cx: 15, cz: -112, hw: 1.15, hd: 2.2 },
  { id: 'car_6', cx: 24, cz: -112, hw: 1.15, hd: 2.2 },
  { id: 'car_7', cx: -25, cz: -132, hw: 1.15, hd: 2.2 }
];

// Queue stanchion rails (Manager & visitors cannot walk through barriers; central opening x: -2.1..+2.1 is open!)
export const QUEUE_RAIL_AABBS = [
  // Front entrance boundary wings (central x: -2.1 .. +2.1 completely open!)
  { cx: -4.65, cz: -98.5, hw: 2.55, hd: 0.16 },
  { cx: 4.65, cz: -98.5, hw: 2.55, hd: 0.16 },
  // Right-side entry chute guide rail
  { cx: 2.1, cz: -96.5, hw: 0.16, hd: 2.0 },
  // Serpentine interior rails
  { cx: 1.4, cz: -94.5, hw: 5.8, hd: 0.16 },
  { cx: -1.4, cz: -90.5, hw: 5.8, hd: 0.16 },
  { cx: 1.4, cz: -86.5, hw: 5.8, hd: 0.16 },
  // Ticket exit boundary (opening x: -3.2 .. +0.4 completely open!)
  { cx: -5.2, cz: -82.5, hw: 2.0, hd: 0.16 },
  { cx: 3.8, cz: -82.5, hw: 3.4, hd: 0.16 },
  // Outer left/right fence walls
  { cx: -7.2, cz: -90.5, hw: 0.16, hd: 8.05 },
  { cx: 7.2, cz: -90.5, hw: 0.16, hd: 8.05 },
  // Outer pergola corner posts
  { cx: -7.8, cz: -98.8, hw: 0.2, hd: 0.2 },
  { cx: 7.8, cz: -98.8, hw: 0.2, hd: 0.2 },
  { cx: -7.8, cz: -82.2, hw: 0.2, hd: 0.2 },
  { cx: 7.8, cz: -82.2, hw: 0.2, hd: 0.2 }
];

export const STATIC_CIRCLES = [
  // Food Court Picnic Tables
  { id: 'table_1', x: 38, z: 63, r: 1.15 },
  { id: 'table_2', x: 45, z: 65, r: 1.15 },
  { id: 'table_3', x: 51, z: 63, r: 1.15 },
  { id: 'table_4', x: 42, z: 70, r: 1.15 },
  { id: 'table_5', x: 49, z: 70, r: 1.15 },
  // Park Benches & Curb Trash Bins (synced to ZooLayout.BENCH_SPOTS!)
  ...BENCH_SPOTS.map((b, idx) => ({ id: `bench_${idx}`, x: b.x, z: b.z, r: 1.05, benchIdx: idx })),
  ...BENCH_SPOTS.map((b, idx) => ({ id: `bin_${idx}`, x: b.x + b.binOffsetX, z: b.z + b.binOffsetZ, r: 0.35 })),
  // Curb-Aligned Streetlight Poles (synced to ZooLayout.STREETLIGHT_SPOTS!)
  ...STREETLIGHT_SPOTS.map((l, idx) => ({ id: `lamp_${idx}`, x: l.x, z: l.z, r: 0.32 })),
  // Garden Pine Trees & Acacia Trunks inside playable zoo
  { id: 'tree_1', x: -52, z: -74, r: 0.65 },
  { id: 'tree_2', x: -38, z: -74, r: 0.65 },
  { id: 'tree_3', x: 58.5, z: -73.5, r: 0.65 },
  { id: 'tree_4', x: 66.0, z: -73.5, r: 0.65 },
  { id: 'tree_6', x: -52, z: 88, r: 0.65 },
  // Exit Courtyard waiting benches, info board & trash bin
  { id: 'exit_bench_1', x: 51.9, z: -82.7, r: 0.95 },
  { id: 'exit_bench_2', x: 51.9, z: -88.5, r: 0.95 },
  { id: 'exit_bench_3', x: 39.1, z: -82.7, r: 0.95 },
  { id: 'exit_info', x: 50.6, z: -85.6, r: 0.7 },
  { id: 'exit_dir_sign', x: 41.2, z: -46.8, r: 0.35 },
  { id: 'acacia_plaza', x: 18, z: 14, r: 0.6 },
  // Natural Broadleaf Park Oak Trunks (synced to ZooLayout.OAK_TREE_SPOTS!)
  ...OAK_TREE_SPOTS.map((t, idx) => ({ id: `oak_${idx + 1}`, x: t.x, z: t.z, r: 0.55 })),
  // Rabbit Meadow Interior Props (avoided by Manager & Rabbits)
  { id: 'rabbit_hutch', x: 21.8, z: -66.6, r: 2.0 },
  { id: 'rabbit_rocks', x: 30.8, z: -66.2, r: 1.65 },
  { id: 'rabbit_bowl', x: 28.2, z: -60.4, r: 0.9 },
  { id: 'rabbit_tray', x: 24.6, z: -59.8, r: 1.05 }
];

function resolveAABB(pos, radius, box) {
  const minX = box.cx - box.hw - radius;
  const maxX = box.cx + box.hw + radius;
  const minZ = box.cz - box.hd - radius;
  const maxZ = box.cz + box.hd + radius;

  if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
    const dl = pos.x - minX;
    const dr = maxX - pos.x;
    const dt = pos.z - minZ;
    const db = maxZ - pos.z;
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) pos.x = minX;
    else if (m === dr) pos.x = maxX;
    else if (m === dt) pos.z = minZ;
    else pos.z = maxZ;
  }
}

function resolveOBB(pos, radius, seg) {
  const dx = pos.x - seg.cx;
  const dz = pos.z - seg.cz;
  const c = seg.cos;
  const s = seg.sin;
  let lx = dx * c - dz * s;
  let lz = dx * s + dz * c;
  const minX = -seg.hw - radius;
  const maxX = seg.hw + radius;
  const minZ = -seg.hd - radius;
  const maxZ = seg.hd + radius;

  if (lx > minX && lx < maxX && lz > minZ && lz < maxZ) {
    const dl = lx - minX;
    const dr = maxX - lx;
    const dt = lz - minZ;
    const db = maxZ - lz;
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) lx = minX;
    else if (m === dr) lx = maxX;
    else if (m === dt) lz = minZ;
    else lz = maxZ;
    pos.x = seg.cx + lx * c + lz * s;
    pos.z = seg.cz - lx * s + lz * c;
  }
}

function resolveCircle(pos, radius, c) {
  const dx = pos.x - c.x;
  const dz = pos.z - c.z;
  const minDist = radius + c.r;
  const d2 = dx * dx + dz * dz;
  if (d2 < minDist * minDist) {
    const d = Math.sqrt(d2) || 0.0001;
    pos.x = c.x + (dx / d) * minDist;
    pos.z = c.z + (dz / d) * minDist;
  }
}

export function addStaticWallOBB(collisionWorld, id, worldX, worldZ, yaw, lx, lz, hw, hd) {
  if (!collisionWorld?.extraOBBs) return null;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const seg = {
    id,
    cx: worldX + lx * cosY + lz * sinY,
    cz: worldZ - lx * sinY + lz * cosY,
    hw,
    hd,
    cos: cosY,
    sin: sinY,
    boundR: Math.hypot(hw, hd),
    enabled: true
  };
  collisionWorld.extraOBBs.push(seg);
  return seg;
}

export function isPointInsideLocalBooth(wx, wz, cx, cz, yaw, halfW, halfD) {
  const dx = wx - cx;
  const dz = wz - cz;
  const c = Math.cos(yaw || 0);
  const s = Math.sin(yaw || 0);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return lx >= -halfW + 0.04 && lx <= halfW + 0.18 && lz >= -halfD + 0.04 && lz <= halfD - 0.04;
}

export class CollisionWorld {
  constructor() {
    this.cellSize = 2.4;
    this.grid = new Map();
    this.extraAABBs = []; // Populated dynamically by ViewingCounterSystem / ShopSystem
    this.extraOBBs = [];  // Thin oriented wall segments (allows open left walk-in booths & shops!)
    this._tmpPos = { x: 0, z: 0 };

    // Pre-bin static circles into an 8m spatial grid for O(1) lookups at 500+ visitors!
    this.circleCellSize = 8;
    this.circleGrid = new Map();
    for (let i = 0; i < STATIC_CIRCLES.length; i++) {
      const c = STATIC_CIRCLES[i];
      const pad = c.r + 1.0;
      const gx0 = Math.floor((c.x - pad) / this.circleCellSize);
      const gx1 = Math.floor((c.x + pad) / this.circleCellSize);
      const gz0 = Math.floor((c.z - pad) / this.circleCellSize);
      const gz1 = Math.floor((c.z + pad) / this.circleCellSize);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = ((gx + 512) << 12) | (gz + 512);
          let arr = this.circleGrid.get(k);
          if (!arr) {
            arr = [];
            this.circleGrid.set(k, arr);
          }
          arr.push(c);
        }
      }
    }
  }

  // Hard collision resolution for Manager or Visitor against all static world geometry & 4-sided perimeter walls
  resolveStatic(x, z, radius, options = {}) {
    const pos = this._tmpPos;
    pos.x = THREE.MathUtils.clamp(x, ZOO_WALL_BOUNDS.minX + 0.8 + radius, ZOO_WALL_BOUNDS.maxX - 0.8 - radius);
    pos.z = THREE.MathUtils.clamp(z, ZOO_BOUNDS.minZ + 4, ZOO_WALL_BOUNDS.maxZ - 0.8 - radius);

    // Quick entrance/parking static AABB gate
    if (pos.z < -70 || (pos.z > 46 && pos.z < 57 && pos.x > 58 && pos.x < 70)) {
      for (let i = 0; i < STATIC_AABBS.length; i++) {
        resolveAABB(pos, radius, STATIC_AABBS[i]);
      }
    }
    for (let i = 0; i < this.extraAABBs.length; i++) {
      const box = this.extraAABBs[i];
      if (Math.abs(pos.x - box.cx) < box.hw + radius && Math.abs(pos.z - box.cz) < box.hd + radius) {
        resolveAABB(pos, radius, box);
      }
    }
    for (let i = 0; i < this.extraOBBs.length; i++) {
      const seg = this.extraOBBs[i];
      if (seg.enabled === false) continue;
      const maxSpan = seg.boundR + radius;
      if (Math.abs(pos.x - seg.cx) < maxSpan && Math.abs(pos.z - seg.cz) < maxSpan) {
        resolveOBB(pos, radius, seg);
      }
    }

    if (!options.ignoreQueueRails && pos.z < -80 && pos.z > -101 && Math.abs(pos.x) < 10) {
      for (let i = 0; i < QUEUE_RAIL_AABBS.length; i++) {
        resolveAABB(pos, radius, QUEUE_RAIL_AABBS[i]);
      }
    }

    const nearbyCircles = this.circleGrid.get(((Math.floor(pos.x / this.circleCellSize) + 512) << 12) | (Math.floor(pos.z / this.circleCellSize) + 512));
    if (nearbyCircles) {
      for (let i = 0; i < nearbyCircles.length; i++) {
        const c = nearbyCircles[i];
        if (options.ignoreBenchIdx !== undefined && c.benchIdx === options.ignoreBenchIdx) {
          continue;
        }
        resolveCircle(pos, radius, c);
      }
    }

    // Water bodies (with cheap AABB reject)
    for (let i = 0; i < WATER_BODIES.length; i++) {
      const w = WATER_BODIES[i];
      const rx = w.rx * 0.96 + radius;
      const rz = w.rz * 0.96 + radius;
      if (Math.abs(pos.x - w.x) >= rx || Math.abs(pos.z - w.z) >= rz) continue;
      const d = ellipseDist(pos.x, pos.z, w.x, w.z, rx, rz);
      if (d < 1.0 && d > 0.0001) {
        pos.x = w.x + ((pos.x - w.x) / d) * 1.005;
        pos.z = w.z + ((pos.z - w.z) / d) * 1.005;
      }
    }

    // Enclosures (with cheap AABB reject)
    for (let i = 0; i < ENCLOSURE_SPECS.length; i++) {
      const enc = ENCLOSURE_SPECS[i];
      if (enc.id === 'rabbit' && options.allowRabbitGate) {
        const d = ellipseDist(pos.x, pos.z, enc.center.x, enc.center.z, enc.rx, enc.rz);
        const nearGate = pos.x > 24.4 && pos.x < 28.6 && pos.z < -51.0 && pos.z > -56.2;
        if (!nearGate) {
          const prevD = options.prevX !== undefined
            ? ellipseDist(options.prevX, options.prevZ, enc.center.x, enc.center.z, enc.rx, enc.rz)
            : 1.5;
          if (prevD >= 1.0 && d < 1.0 + radius / enc.rx) {
            const scale = 1.0 + (radius + 0.08) / Math.min(enc.rx, enc.rz);
            if (d > 0.0001) {
              pos.x = enc.center.x + ((pos.x - enc.center.x) / d) * scale;
              pos.z = enc.center.z + ((pos.z - enc.center.z) / d) * scale;
            }
          } else if (prevD < 1.0 && d > 0.91) {
            if (d > 0.0001) {
              pos.x = enc.center.x + ((pos.x - enc.center.x) / d) * 0.9;
              pos.z = enc.center.z + ((pos.z - enc.center.z) / d) * 0.9;
            }
          }
        }
        continue;
      }

      const rx = enc.rx + radius + 0.25;
      const rz = enc.rz + radius + 0.25;
      if (Math.abs(pos.x - enc.center.x) >= rx || Math.abs(pos.z - enc.center.z) >= rz) continue;
      const d = ellipseDist(pos.x, pos.z, enc.center.x, enc.center.z, rx, rz);
      if (d < 1.0 && d > 0.0001) {
        pos.x = enc.center.x + ((pos.x - enc.center.x) / d) * 1.005;
        pos.z = enc.center.z + ((pos.z - enc.center.z) / d) * 1.005;
      }
    }

    return { x: pos.x, z: pos.z };
  }

  // Keep animal strictly inside its enclosure and outside interior solid props
  resolveAnimal(x, z, radius, enc, allowBowlApproach = false) {
    const pos = this._tmpPos;
    pos.x = x;
    pos.z = z;

    const innerRx = Math.max(2.0, enc.rx * 0.87 - radius);
    const innerRz = Math.max(2.0, enc.rz * 0.87 - radius);
    const d = ellipseDist(pos.x, pos.z, enc.center.x, enc.center.z, innerRx, innerRz);
    if (d > 1.0 && d > 0.0001) {
      pos.x = enc.center.x + (pos.x - enc.center.x) / d;
      pos.z = enc.center.z + (pos.z - enc.center.z) / d;
    }

    if (enc.id === 'rabbit') {
      resolveCircle(pos, radius, { x: 21.8, z: -66.6, r: 2.0 }); // Hutch
      resolveCircle(pos, radius, { x: 30.8, z: -66.2, r: 1.65 }); // Rocks
      if (!allowBowlApproach) {
        resolveCircle(pos, radius, { x: 28.2, z: -60.4, r: 0.9 }); // Water bowl
      }
    }
    return { x: pos.x, z: pos.z };
  }

  // O(N) Spatial Hash Grid for hard non-overlapping separation between humans (or animals)
  resolveDynamicCrowd(actors, defaultRadius = 0.42) {
    this.grid.clear();
    const cs = this.cellSize;

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.skipDynamicCollision) continue;
      const cx = Math.floor(a.x / cs);
      const cz = Math.floor(a.z / cs);
      const key = ((cx + 512) << 12) | (cz + 512);
      let bucket = this.grid.get(key);
      if (!bucket) {
        bucket = [];
        this.grid.set(key, bucket);
      }
      bucket.push(a);
    }

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.skipDynamicCollision) continue;
      const rA = a.colliderRadius ?? defaultRadius;
      const cx = Math.floor(a.x / cs);
      const cz = Math.floor(a.z / cs);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const bucket = this.grid.get(((cx + ox + 512) << 12) | (cz + oz + 512));
          if (!bucket) continue;

          for (let k = 0; k < bucket.length; k++) {
            const b = bucket[k];
            if (b === a || b.skipDynamicCollision) continue;
            // Enforce deterministic ordering so each pair resolves once
            if (a.id > b.id) continue;

            const rB = b.colliderRadius ?? defaultRadius;
            const minD = rA + rB;
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const d2 = dx * dx + dz * dz;

            if (d2 < minD * minD) {
              const d = Math.sqrt(d2) || 0.001;
              const overlap = minD - d;
              const nx = dx / d;
              const nz = dz / d;

              const wA = a.isKinematicStatic ? 0 : b.isKinematicStatic ? 1 : 0.5;
              const wB = b.isKinematicStatic ? 0 : a.isKinematicStatic ? 1 : 0.5;

              a.x -= nx * overlap * wA;
              a.z -= nz * overlap * wA;
              b.x += nx * overlap * wB;
              b.z += nz * overlap * wB;
            }
          }
        }
      }
    }
  }
}
