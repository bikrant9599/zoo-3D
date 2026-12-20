import * as THREE from 'three';
import { ENCLOSURE_SPECS, WATER_BODIES, ZOO_BOUNDS, ZOO_WALL_BOUNDS, ellipseDist } from '../zoo/ZooLayout.js';

export const STATIC_AABBS = [
  // Entrance Lodge Wings (central 8.6m portal x: -4.3 .. +4.3 is completely open!)
  { id: 'lodge_west', cx: -8.6, cz: -75.5, hw: 4.4, hd: 4.2 },
  { id: 'lodge_east', cx: 8.6, cz: -75.5, hw: 4.4, hd: 4.2 },
  // Zoo Perimeter North Boundary Wings connecting Lodge Wings to West/East Perimeter Walls
  { id: 'wall_n_west', cx: -62.5, cz: -75.5, hw: 49.5, hd: 0.45 },
  { id: 'wall_n_east', cx: 62.5, cz: -75.5, hw: 49.5, hd: 0.45 },
  // Ticket Booth
  { id: 'ticket_booth', cx: 1.5, cz: -79.2, hw: 1.25, hd: 1.15 },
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
  // Park Benches (matched to ZooArchitecture.js)
  { id: 'bench_0', x: -16.5, z: -53.8, r: 1.1, benchIdx: 0 },
  { id: 'bench_1', x: 14.2, z: -47.2, r: 1.1, benchIdx: 1 },
  { id: 'bench_2', x: 22.0, z: -46.8, r: 1.1, benchIdx: 2 },
  { id: 'bench_3', x: -27.8, z: -20, r: 1.1, benchIdx: 3 },
  { id: 'bench_4', x: -25.8, z: 20, r: 1.1, benchIdx: 4 },
  { id: 'bench_5', x: 24.5, z: 16, r: 1.1, benchIdx: 5 },
  { id: 'bench_6', x: -10, z: 28.5, r: 1.1, benchIdx: 6 },
  { id: 'bench_7', x: 12, z: 28.5, r: 1.1, benchIdx: 7 },
  { id: 'bench_8', x: -22, z: 80.5, r: 1.1, benchIdx: 8 },
  { id: 'bench_9', x: 22, z: 80.5, r: 1.1, benchIdx: 9 },
  { id: 'bench_10', x: 31.2, z: -22, r: 1.1, benchIdx: 10 },
  // Garden Pine Trees & Acacia Trunks inside playable zoo
  { id: 'tree_1', x: -52, z: -74, r: 0.65 },
  { id: 'tree_2', x: -38, z: -74, r: 0.65 },
  { id: 'tree_3', x: 38, z: -74, r: 0.65 },
  { id: 'tree_4', x: 54, z: -74, r: 0.65 },
  { id: 'tree_5', x: 46, z: 94, r: 0.65 },
  { id: 'tree_6', x: -52, z: 88, r: 0.65 },
  { id: 'acacia_plaza', x: 18, z: 14, r: 0.6 },
  // Natural Broadleaf Park Oak Trunks
  { id: 'oak_1', x: -16, z: -66, r: 0.55 },
  { id: 'oak_2', x: 11, z: -66, r: 0.55 },
  { id: 'oak_3', x: 40, z: -66, r: 0.55 },
  { id: 'oak_4', x: 11.2, z: -61.5, r: 0.55 },
  { id: 'oak_5', x: -24, z: -58, r: 0.55 },
  { id: 'oak_6', x: 4, z: 22, r: 0.55 },
  { id: 'oak_7', x: -36, z: -6, r: 0.55 },
  { id: 'oak_8', x: 42, z: 41, r: 0.55 },
  { id: 'oak_9', x: 58, z: 72, r: 0.55 },
  { id: 'oak_10', x: -28, z: -102, r: 0.55 },
  { id: 'oak_11', x: 28, z: -102, r: 0.55 },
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

export class CollisionWorld {
  constructor() {
    this.cellSize = 2.4;
    this.grid = new Map();
    this.extraAABBs = []; // Populated dynamically by ViewingCounterSystem
    this._tmpPos = { x: 0, z: 0 };
  }

  // Hard collision resolution for Manager or Visitor against all static world geometry & 4-sided perimeter walls
  resolveStatic(x, z, radius, options = {}) {
    const pos = this._tmpPos;
    pos.x = THREE.MathUtils.clamp(x, ZOO_WALL_BOUNDS.minX + 0.8 + radius, ZOO_WALL_BOUNDS.maxX - 0.8 - radius);
    pos.z = THREE.MathUtils.clamp(z, ZOO_BOUNDS.minZ + 4, ZOO_WALL_BOUNDS.maxZ - 0.8 - radius);

    for (const box of STATIC_AABBS) {
      resolveAABB(pos, radius, box);
    }
    for (const box of this.extraAABBs) {
      resolveAABB(pos, radius, box);
    }

    if (!options.ignoreQueueRails) {
      for (const rail of QUEUE_RAIL_AABBS) {
        resolveAABB(pos, radius, rail);
      }
    }

    for (const c of STATIC_CIRCLES) {
      if (options.ignoreBenchIdx !== undefined && c.benchIdx === options.ignoreBenchIdx) {
        continue;
      }
      resolveCircle(pos, radius, c);
    }

    // Water bodies
    for (const w of WATER_BODIES) {
      const rx = w.rx * 0.96 + radius;
      const rz = w.rz * 0.96 + radius;
      const d = ellipseDist(pos.x, pos.z, w.x, w.z, rx, rz);
      if (d < 1.0 && d > 0.0001) {
        pos.x = w.x + ((pos.x - w.x) / d) * 1.005;
        pos.z = w.z + ((pos.z - w.z) / d) * 1.005;
      }
    }

    // Enclosures
    for (const enc of ENCLOSURE_SPECS) {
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
      const key = `${cx},${cz}`;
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
          const bucket = this.grid.get(`${cx + ox},${cz + oz}`);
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
