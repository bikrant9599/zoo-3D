import * as THREE from 'three';

// Dedicated 1.34 km Closed Sightseeing Railway Loop inside WildHorizon Zoo
// Non-self-intersecting, smooth centripetal Catmull-Rom curve passing near all 45 habitats
// Zero overlaps with enclosures, viewing booths, viewing decks, shops, water bodies, or walls!

export const TRAIN_GAUGE = 1.45;
export const TRAIN_TICKET_PRICE = 60; // Separate from zoo entry, animal viewing & shops!
export const TRAIN_CAR_HALF_WIDTH = 1.08;
export const TRAIN_RAIL_TOP_Y = 0.24;

export const TRAIN_TRACK_POINTS = [
  // South-Central straightaway — Station 1: Central Safari Station sits at (-26, 97.4)
  [-36, 97.8], [-10, 97.8], [18, 97.8], [46, 97.8], [75, 98.4],
  // South-East Aquarium & Bird Avenue corridor (between Ostrich/Toucan and Goldfish..Angelfish)
  [84.5, 110], [84.5, 140], [84.5, 168],
  // Sweep south around Angelfish & Shark Oceanarium
  [98, 174], [120, 174], [127, 194], [150, 195.2], [166, 192],
  // East Outer Coast (Shark, Stingray, Jellyfish, Seahorse, Blue Tang, Cobra, Python, Iguana, Tortoise)
  [168.5, 160], [168.5, 100], [168.5, 56], [168.5, 0], [168.5, -52], [166, -67],
  // North-East Crown (Tortoise, Crocodile)
  [148, -70.4], [122, -70.4], [95, -70.2], [89.5, -62],
  // East Reptile Strait (Crocodile, Alligator vs Tiger)
  [89.5, -36], [89.5, -14.5],
  // Grand Central Trans-Zoo Express — Station 2: East Wildlands Station sits at (65, -10.5)
  // Passes Tiger, Giraffe, Lion, Rabbit/Monkey vista, Central Lake, Deer, Zebra!
  [81, -10.5], [68, -10.5], [52, -10.5], [32, -6.8], [16, -4.6], [0, -4.6], [-13, -4.6],
  [-17.5, -8.5], [-26, -10.6], [-42, -10.6], [-62, -10.6], [-82, -14],
  // West Mammal Strait (Gorilla, Hippo vs Zebra, Monkey)
  [-86.5, -28], [-86.5, -62],
  // North-West Crown (Gorilla, Kangaroo)
  [-95, -70.2], [-126, -70.4], [-156, -70.4], [-166, -66],
  // West Outer Coast (Kangaroo, Fox, Wolf, Camel, Horse, Cheetah)
  [-168.5, -36], [-168.5, 24], [-168.5, 84], [-168.5, 128],
  // South Bird Gardens Boulevard (north of Eagle/Owl booths, south of road curb)
  [-158, 136.2], [-120, 136.2], [-82, 136.2], [-55, 135.2], [-47.2, 120], [-47.2, 102]
];

const _vecs = TRAIN_TRACK_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
export const TRAIN_CURVE = new THREE.CatmullRomCurve3(_vecs, true, 'centripetal', 0.5);
export const TRAIN_LENGTH = TRAIN_CURVE.getLength();

// Pre-computed arc-length uniform lookup table (2000 samples -> ~0.67m step for buttery curves!)
const LUT_N = 2000;
const _lut = new Float32Array(LUT_N * 4); // x, z, tx, tz
const _curv = new Float32Array(LUT_N);

// Spatial grid for O(1) track distance queries (Vegetation, ZooLayout props, Audio)
const GRID_CELL = 16;
const _trackGrid = new Map();
function _cellKey(gx, gz) {
  return ((gx + 512) << 12) | (gz + 512);
}

for (let i = 0; i < LUT_N; i++) {
  const u = i / LUT_N;
  const p = TRAIN_CURVE.getPointAt(u);
  const t = TRAIN_CURVE.getTangentAt(u);
  const tl = Math.hypot(t.x, t.z) || 1;
  const tx = t.x / tl;
  const tz = t.z / tl;
  _lut[i * 4] = p.x;
  _lut[i * 4 + 1] = p.z;
  _lut[i * 4 + 2] = tx;
  _lut[i * 4 + 3] = tz;

  const gx = Math.floor(p.x / GRID_CELL);
  const gz = Math.floor(p.z / GRID_CELL);
  const k = _cellKey(gx, gz);
  let arr = _trackGrid.get(k);
  if (!arr) {
    arr = [];
    _trackGrid.set(k, arr);
  }
  arr.push(i);
}

// Compute signed horizontal curvature (for realistic subtle train body roll on curves!)
const stepLen = TRAIN_LENGTH / LUT_N;
for (let i = 0; i < LUT_N; i++) {
  const i0 = (i - 3 + LUT_N) % LUT_N;
  const i1 = (i + 3) % LUT_N;
  const yaw0 = Math.atan2(_lut[i0 * 4 + 2], _lut[i0 * 4 + 3]);
  const yaw1 = Math.atan2(_lut[i1 * 4 + 2], _lut[i1 * 4 + 3]);
  let dy = yaw1 - yaw0;
  if (dy > Math.PI) dy -= Math.PI * 2;
  if (dy < -Math.PI) dy += Math.PI * 2;
  _curv[i] = dy / (stepLen * 6);
}

export function wrapTrackS(s) {
  let r = s % TRAIN_LENGTH;
  if (r < 0) r += TRAIN_LENGTH;
  return r;
}

// Exact arc-length parameterized sample along closed track
export function sampleTrackAtDist(s, out = {}) {
  const sw = wrapTrackS(s);
  const fIdx = (sw / TRAIN_LENGTH) * LUT_N;
  const i0 = Math.floor(fIdx) % LUT_N;
  const i1 = (i0 + 1) % LUT_N;
  const frac = fIdx - Math.floor(fIdx);

  const b0 = i0 * 4;
  const b1 = i1 * 4;
  const x = _lut[b0] + (_lut[b1] - _lut[b0]) * frac;
  const z = _lut[b0 + 1] + (_lut[b1 + 1] - _lut[b0 + 1]) * frac;
  let tx = _lut[b0 + 2] + (_lut[b1 + 2] - _lut[b0 + 2]) * frac;
  let tz = _lut[b0 + 3] + (_lut[b1 + 3] - _lut[b0 + 3]) * frac;
  const tl = Math.hypot(tx, tz) || 1;
  tx /= tl;
  tz /= tl;

  out.x = x;
  out.z = z;
  out.tx = tx;
  out.tz = tz;
  // Normal pointing to the RIGHT of forward direction (clockwise 90°)
  out.nx = -tz;
  out.nz = tx;
  out.yaw = Math.atan2(tx, tz);
  out.curvature = _curv[i0] + (_curv[i1] - _curv[i0]) * frac;
  return out;
}

// Fast O(1) distance from (x, z) to nearest track centerline
export function distToTrainTrack(x, z) {
  const gx = Math.floor(x / GRID_CELL);
  const gz = Math.floor(z / GRID_CELL);
  let minD2 = Infinity;
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const arr = _trackGrid.get(_cellKey(gx + ox, gz + oz));
      if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const b = arr[k] * 4;
        const dx = x - _lut[b];
        const dz = z - _lut[b + 1];
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) minD2 = d2;
      }
    }
  }
  return minD2 < Infinity ? Math.sqrt(minD2) : 999;
}

export function findNearestTrackS(x, z) {
  let bestI = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < LUT_N; i++) {
    const b = i * 4;
    const dx = x - _lut[b];
    const dz = z - _lut[b + 1];
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestI = i;
    }
  }
  return (bestI / LUT_N) * TRAIN_LENGTH;
}

// Two Safari Stations placed approximately half a route (~50%) apart!
// Station 1: Central Safari Station (near Elephant, Penguin, Toy Shop & Bird Gardens)
// Station 2: East Wildlands Station (near Tiger, Giraffe, Crocodile, Alligator & East Wing)
function buildStationDef(cfg) {
  const stopS = findNearestTrackS(cfg.targetX, cfg.targetZ);
  const samp = sampleTrackAtDist(stopS);
  // Platform sits on `platformSide` (-1 = left of tangent, +1 = right of tangent)
  // Note: left normal is (tz, -tx) -> for (+1, 0) tangent, left is (0, -1) = NORTH (-Z)!
  const lx = samp.tz * (-cfg.platformSide);
  const lz = -samp.tx * (-cfg.platformSide);
  const platDist = cfg.platformOffset;
  const platCenter = { x: samp.x + lx * platDist, z: samp.z + lz * platDist };
  const trackYaw = Math.atan2(samp.tx, samp.tz);

  // Local-to-world helper along station tangent & outward from track
  const toWorld = (along, out) => ({
    x: samp.x + samp.tx * along + lx * out,
    z: samp.z + samp.tz * along + lz * out
  });

  // Back edge of platform sits at out = platDist + platformWidth * 0.5 = 5.9
  // Two symmetric wooden access ramps run out = 5.9 -> 8.1 at along = ±5.88 (clear of pillars ±2.94 / ±8.82!)
  const backEdgeOut = platDist + 2.2;
  const rampOutEnd = backEdgeOut + 2.2;
  const leftRampAlong = -5.88;
  const rightRampAlong = 5.88;

  // Separate Train Ticket Booth centered cleanly on the stone plaza between both ramps (zero overlap!)
  const boothPos = toWorld(0, backEdgeOut + 1.6); // out = 7.5 (back edge 6.82 clear of platform 5.9!)
  const managerCollectPos = toWorld(0, backEdgeOut + 3.9); // out = 9.8
  const queueSlots = [
    toWorld(-4.5, backEdgeOut + 3.25),
    toWorld(-3.0, backEdgeOut + 3.25),
    toWorld(-1.5, backEdgeOut + 3.25),
    toWorld(0.0, backEdgeOut + 3.25)
  ];

  const leftRampFoot = toWorld(leftRampAlong, rampOutEnd + 0.5);
  const leftRampTop = toWorld(leftRampAlong, backEdgeOut - 0.5);
  const rightRampTop = toWorld(rightRampAlong, backEdgeOut - 0.5);
  const rightRampFoot = toWorld(rightRampAlong, rampOutEnd + 0.5);

  // Platform waiting spots (2 neat rows clear of yellow stripe, canopy pillars AND back benches!)
  const waitSpots = [];
  for (let i = 0; i < 12; i++) {
    const col = (i % 6) - 2.5;
    const row = Math.floor(i / 6);
    waitSpots.push(toWorld(col * 1.9, platDist - 0.65 + row * 1.2));
  }

  // Exit step-off point directly beyond the right access ramp on the stone plaza
  const exitSpot = toWorld(rightRampAlong, rampOutEnd + 1.25);

  return {
    id: cfg.id,
    name: cfg.name,
    shortName: cfg.shortName,
    ticketPrice: TRAIN_TICKET_PRICE,
    stopS,
    trackPos: { x: samp.x, z: samp.z },
    trackTan: { x: samp.tx, z: samp.tz },
    platformNormal: { x: lx, z: lz }, // Points from track -> platform
    platformSide: cfg.platformSide,   // -1 = LEFT of travel, +1 = RIGHT of travel
    platformCenter: platCenter,
    platformLength: 21.0,
    platformWidth: 4.4,
    platformTopY: 0.42,
    apronTopY: 0.06,
    backEdgeOut,
    rampOutEnd,
    leftRampAlong,
    rightRampAlong,
    rampWidth: 3.4,
    leftRampFoot,
    leftRampTop,
    rightRampTop,
    rightRampFoot,
    rotY: trackYaw,
    boothPos,
    managerCollectPos,
    queueSlots,
    waitSpots,
    exitSpot,
    entryNodeHint: cfg.entryNodeHint
  };
}

export const TRAIN_STATIONS = [
  buildStationDef({
    id: 'central_station',
    name: 'Central Safari Station',
    shortName: 'Central Station',
    targetX: -26,
    targetZ: 97.6,
    platformSide: -1, // Left of +X travel => NORTH (-Z), wide open meadow south of Elephant!
    platformOffset: 3.7,
    entryNodeHint: { x: -32, z: 77.5 }
  }),
  buildStationDef({
    id: 'east_station',
    name: 'East Wildlands Station',
    shortName: 'Wildlands Station',
    targetX: 66,
    targetZ: -10.5,
    platformSide: 1, // Right of -X travel => NORTH (-Z), wide clear plaza between Tiger & Giraffe!
    platformOffset: 3.7,
    entryNodeHint: { x: 77.5, z: -12 }
  })
];

export function isNearTrainStation(x, z, pad = 2.5) {
  for (let i = 0; i < TRAIN_STATIONS.length; i++) {
    const st = TRAIN_STATIONS[i];
    const dx = x - st.platformCenter.x;
    const dz = z - st.platformCenter.z;
    if (Math.hypot(dx, dz) < 13.5 + pad) return true;
  }
  return false;
}

// Exact walkable surface elevation for elevated station decks, sloped wooden ramps & back stone plaza
// Returns null when (x, z) is outside every train station footprint so terrain height is used untouched!
export function getTrainStationSurfaceY(x, z) {
  for (let i = 0; i < TRAIN_STATIONS.length; i++) {
    const st = TRAIN_STATIONS[i];
    const dx = x - st.trackPos.x;
    const dz = z - st.trackPos.z;
    // Fast coarse reject
    if (dx > 16 || dx < -16 || dz > 16 || dz < -16) continue;

    const along = dx * st.trackTan.x + dz * st.trackTan.z;
    const out = dx * st.platformNormal.x + dz * st.platformNormal.z;

    // 1. Main elevated concrete boarding platform deck (y = 0.42 m)
    if (Math.abs(along) <= st.platformLength * 0.5 + 0.14 && out >= 1.38 && out <= st.backEdgeOut + 0.05) {
      return st.platformTopY;
    }

    // 2. Smoothly sloped solid wooden back access ramps (y = 0.42 -> 0.06 m)
    const halfRampW = st.rampWidth * 0.5 + 0.08;
    if (
      out > st.backEdgeOut + 0.05 &&
      out <= st.rampOutEnd + 0.05 &&
      (Math.abs(along - st.leftRampAlong) <= halfRampW || Math.abs(along - st.rightRampAlong) <= halfRampW)
    ) {
      const t = (out - st.backEdgeOut) / (st.rampOutEnd - st.backEdgeOut);
      return st.platformTopY + (st.apronTopY - st.platformTopY) * Math.min(1, Math.max(0, t));
    }

    // 3. Flush stone station plaza behind platform (y = 0.06 m)
    if (Math.abs(along) <= 9.65 && out > st.backEdgeOut + 0.05 && out <= st.backEdgeOut + 4.75) {
      return st.apronTopY;
    }
  }
  return null;
}

// Automatically compute every crossing where the railway crosses a pedestrian PATH_ROUTES curve
export function findTrackRoadCrossings(pathRoutes) {
  const crossings = [];
  for (const r of pathRoutes) {
    if (r.id === 'parking_walk' || r.id === 'exit_walk') continue;
    const vecs = r.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
    const n = Math.max(24, Math.ceil(curve.getLength() * 0.9));
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n);
      const d = distToTrainTrack(p.x, p.z);
      if (d < 0.72) {
        if (!crossings.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 6.0)) {
          const s = findNearestTrackS(p.x, p.z);
          const samp = sampleTrackAtDist(s);
          crossings.push({
            x: samp.x,
            z: samp.z,
            s,
            width: Math.max(4.6, r.width + 0.8),
            yaw: samp.yaw,
            nx: samp.nx,
            nz: samp.nz,
            tx: samp.tx,
            tz: samp.tz
          });
        }
      }
    }
  }
  return crossings;
}
