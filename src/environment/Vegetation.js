import * as THREE from 'three';
import {
  BENCH_SPOTS,
  ENCLOSURE_SPECS,
  OAK_TREE_SPOTS,
  PATH_ROUTES,
  PINE_GARDEN_SPOTS,
  STREETLIGHT_SPOTS,
  WATER_BODIES,
  ZOO_WALL_BOUNDS,
  distToCurvedRoads,
  distToPavedWalkways,
  ellipseDist,
  getTerrainHeight
} from '../zoo/ZooLayout.js';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';
import { distToTrainTrack, isNearTrainStation } from '../zoo/TrainLayout.js';
import { applyWorldZoneGrayscale } from '../core/WorldZoneShader.js';

// Exact clearance helper across all curved roads, plazas & paved shop/counter aprons
function distToPath(x, z) {
  return Math.min(distToCurvedRoads(x, z), distToPavedWalkways(x, z));
}

function isInsideZooClearZone(x, z) {
  // Keep dedicated Sightseeing Railway tracks & Safari Train Stations 100% clear of vegetation!
  if (distToTrainTrack(x, z) < 2.6 || isNearTrainStation(x, z, 0.5)) return true;
  // Parking lot asphalt zone
  if (Math.abs(x) < 36 && z > -145 && z < -104) return true;
  // Entrance paved forecourt, queue, lodge wings & exit walkway
  if (Math.abs(x) < 13.8 && z >= -104 && z < -69) return true;
  // Separate Dedicated Exit Gate lodge wings, portal & outer waiting courtyard
  if (x > 36.8 && x < 54.2 && z > -94.8 && z < -70.0) return true;
  // North perimeter wall corridor outside lodge
  if (z > -76.8 && z < -74.2 && Math.abs(x) >= 13.0) return true;
  // Keep 4-sided perimeter wall edges clear
  if (x < ZOO_WALL_BOUNDS.minX + 2.2 || x > ZOO_WALL_BOUNDS.maxX - 2.2 || z > ZOO_WALL_BOUNDS.maxZ - 2.2) return true;
  // Washrooms & Baby Care building + paved entrance apron
  if (Math.hypot(x - 63.5, z - 51.5) < 5.0 || Math.hypot(x - 64.8, z - 57.6) < 4.5) return true;
  // Central lake boardwalk deck
  if (Math.hypot(x - (-4), z - 5) < 5.6) return true;
  // Food court & washroom plaza
  if (x > 34 && x < 74 && z > 49 && z < 75) return true;
  // Aquarium Oceanarium Pavilion pads (9 individual aquariums)
  for (const enc of ENCLOSURE_SPECS) {
    if (enc.fenceStyle === 'aquarium' && Math.abs(x - enc.center.x) < 10.2 && Math.abs(z - enc.center.z) < 8.6) {
      return true;
    }
  }
  // All 10 Shop footprints + customer service patios
  for (const s of SHOP_SPECS) {
    if (Math.hypot(x - s.center.x, z - s.center.z) < Math.max(s.w, s.d) * 0.72 + 1.2) return true;
  }
  // All Viewing Counter booths, queues & viewing decks
  for (const enc of ENCLOSURE_SPECS) {
    const vc = enc.viewingCounter;
    if (!vc) continue;
    if (Math.hypot(x - vc.boothPos.x, z - vc.boothPos.z) < 2.2) return true;
    if (vc.viewingDeck && Math.abs(x - vc.viewingDeck.x) < vc.viewingDeck.w * 0.55 + 1.4 && Math.abs(z - vc.viewingDeck.z) < vc.viewingDeck.d * 0.55 + 1.4) {
      return true;
    }
    // Keep clear animal viewing sightline between viewing deck and fence!
    if (vc.viewingDeck) {
      const midX = (vc.viewingDeck.x + enc.center.x) * 0.5;
      const midZ = (vc.viewingDeck.z + enc.center.z) * 0.5;
      if (Math.hypot(x - vc.viewingDeck.x, z - vc.viewingDeck.z) < 4.5 && Math.hypot(x - midX, z - midZ) < Math.hypot(vc.viewingDeck.x - midX, vc.viewingDeck.z - midZ) + 1.5) {
        return true;
      }
    }
    for (const sl of vc.queueSlots) {
      if (Math.hypot(x - sl.x, z - sl.z) < 1.35) return true;
    }
  }
  // Water bodies
  for (const w of WATER_BODIES) {
    if (ellipseDist(x, z, w.x, w.z, w.rx * 1.12, w.rz * 1.12) < 1) return true;
  }
  return false;
}

function isInsideAnyEnclosure(x, z, margin = 0.05) {
  for (const enc of ENCLOSURE_SPECS) {
    if (ellipseDist(x, z, enc.center.x, enc.center.z, enc.rx + margin, enc.rz + margin) < 1) {
      return enc;
    }
  }
  return null;
}

const LANDSCAPE_AVOID_POINTS = (() => {
  const pts = [
    ...BENCH_SPOTS.map((b) => [b.x, b.z]),
    ...BENCH_SPOTS.map((b) => [b.x + b.binOffsetX, b.z + b.binOffsetZ]),
    ...STREETLIGHT_SPOTS.map((l) => [l.x, l.z]),
    [20.2, -52.2],
    ...OAK_TREE_SPOTS.map((t) => [t.x, t.z]),
    [18, 14]
  ];
  for (const enc of ENCLOSURE_SPECS) {
    if (enc.fenceStyle === 'wooden') continue;
    const toCenterAngle = Math.atan2(-enc.center.z, -enc.center.x);
    const pa = toCenterAngle + 0.34;
    pts.push([
      enc.center.x + Math.cos(pa) * (enc.rx + 1.05),
      enc.center.z + Math.sin(pa) * (enc.rz + 1.05)
    ]);
  }
  return pts;
})();

function isClearForLandscaping(x, z, radius = 0.7, roadMargin = 0.92) {
  if (Math.abs(x) > 172 || z < -114 || z > 196) return false;
  if (distToTrainTrack(x, z) < radius + 2.5 || isNearTrainStation(x, z, 1.0)) return false;
  if (distToPath(x, z) < radius + roadMargin) return false;
  if (isInsideZooClearZone(x, z)) return false;
  if (isInsideAnyEnclosure(x, z, radius + 0.8)) return false;
  for (const [ax, az] of LANDSCAPE_AVOID_POINTS) {
    if (Math.hypot(x - ax, z - az) < radius + 1.45) return false;
  }
  const y = getTerrainHeight(x, z);
  if (y < 0.0 || y > 5.0) return false;
  return true;
}

function createBarkTextures(variant = 'oak') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 512;
  const bctx = bc.getContext('2d');

  const palettes = {
    oak: { base: '#574333', dark: '#2b1f16', light: '#7d6550', moss: '#4f6435' },
    pine: { base: '#5b3c2b', dark: '#2d1c13', light: '#835a42', moss: '#4a5a32' },
    acacia: { base: '#6b5c49', dark: '#393026', light: '#968670', moss: '#5d6140' }
  };
  const pal = palettes[variant] || palettes.oak;

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 256, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 512);

  // Deterministic pseudo-random helper so bark stays identical across reloads
  let seed = variant === 'pine' ? 17 : variant === 'acacia' ? 53 : 11;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Vertical bark plates & deep organic fissures
  const ridgeCount = variant === 'pine' ? 280 : 340;
  for (let i = 0; i < ridgeCount; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const w = variant === 'pine' ? 4 + rand() * 11 : 2.5 + rand() * 6.5;
    const h = 28 + rand() * 96;
    const sway = (rand() - 0.5) * 6;
    const isLight = rand() > 0.45;
    ctx.fillStyle = isLight ? pal.light : pal.dark;
    ctx.globalAlpha = isLight ? 0.24 + rand() * 0.22 : 0.32 + rand() * 0.28;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway, y + h * 0.5, x + sway * 0.4, y + h);
    ctx.lineTo(x + w + sway * 0.4, y + h);
    ctx.quadraticCurveTo(x + w + sway, y + h * 0.5, x + w, y);
    ctx.closePath();
    ctx.fill();

    bctx.fillStyle = isLight ? '#c4c4c4' : '#303030';
    bctx.globalAlpha = 0.42;
    bctx.fillRect(x, y, w * 0.85, h);
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  // Fine dark horizontal cracks & bark knots
  for (let i = 0; i < 65; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    ctx.strokeStyle = pal.dark;
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 8 + rand() * 18, y + (rand() - 0.5) * 8);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Subtle natural moss patches along lower trunk base
  for (let i = 0; i < 38; i++) {
    const mx = rand() * 256;
    const my = 360 + rand() * 150;
    const mr = 6 + rand() * 14;
    ctx.fillStyle = pal.moss;
    ctx.globalAlpha = 0.16 + rand() * 0.14;
    ctx.beginPath();
    ctx.ellipse(mx, my, mr, mr * 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createPineBoughTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  let seed = 313;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Central woody evergreen branch & lateral shoots radiating outward
  const shoots = [
    { x0: 128, y0: 250, x1: 128, y1: 18, w: 6 },
    { x0: 128, y0: 205, x1: 42, y1: 112, w: 4 },
    { x0: 128, y0: 205, x1: 214, y1: 112, w: 4 },
    { x0: 128, y0: 158, x1: 52, y1: 68, w: 3.5 },
    { x0: 128, y0: 158, x1: 204, y1: 68, w: 3.5 },
    { x0: 128, y0: 112, x1: 72, y1: 36, w: 3 },
    { x0: 128, y0: 112, x1: 184, y1: 36, w: 3 },
    { x0: 128, y0: 228, x1: 58, y1: 174, w: 3.5 },
    { x0: 128, y0: 228, x1: 198, y1: 174, w: 3.5 }
  ];

  // Draw dense feathery pine needles along every shoot
  for (let si = 0; si < shoots.length; si++) {
    const sh = shoots[si];
    const ang = Math.atan2(sh.y1 - sh.y0, sh.x1 - sh.x0);
    const len = Math.hypot(sh.x1 - sh.x0, sh.y1 - sh.y0);
    const steps = Math.floor(len / 3.4);

    // Subtle dark woody twig
    ctx.strokeStyle = '#3c2a1e';
    ctx.lineWidth = sh.w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sh.x0, sh.y0);
    ctx.lineTo(sh.x1, sh.y1);
    ctx.stroke();

    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const px = sh.x0 + (sh.x1 - sh.x0) * t;
      const py = sh.y0 + (sh.y1 - sh.y0) * t;
      for (const side of [-1, 1]) {
        const spread = (0.58 + rand() * 0.42) * side;
        const nLen = (15 + (1 - t * 0.55) * 18) * (0.78 + rand() * 0.35);
        const na = ang + spread;
        // Richer shaded blue-green near twig base, brighter warm emerald on outer tips
        const hue = 104 + rand() * 24;
        const sat = 36 + rand() * 16;
        const lit = 18 + t * 18 + rand() * 9;
        ctx.strokeStyle = `hsl(${hue}, ${sat}%, ${lit}%)`;
        ctx.lineWidth = 2.6 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(na) * nLen, py + Math.sin(na) * nLen);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createOakLeafClusterTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  let seed = 907 + variant * 131;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Fine forked twigs radiating inside the leaf cluster
  ctx.strokeStyle = '#3f2e1f';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 242);
  ctx.quadraticCurveTo(124, 160, 128, 52);
  ctx.moveTo(126, 192);
  ctx.quadraticCurveTo(82, 142, 44, 86);
  ctx.moveTo(128, 178);
  ctx.quadraticCurveTo(174, 134, 214, 82);
  ctx.moveTo(128, 128);
  ctx.quadraticCurveTo(92, 92, 74, 48);
  ctx.moveTo(128, 124);
  ctx.quadraticCurveTo(164, 88, 188, 44);
  ctx.stroke();

  const drawOakLeaf = (lx, ly, ang, len, wid, hue, sat, lit) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    const grad = ctx.createLinearGradient(0, 0, 0, -len);
    grad.addColorStop(0, `hsl(${hue - 4}, ${sat}%, ${Math.max(12, lit - 10)}%)`);
    grad.addColorStop(0.55, `hsl(${hue}, ${sat + 4}%, ${lit}%)`);
    grad.addColorStop(1, `hsl(${hue + 7}, ${sat + 8}%, ${Math.min(68, lit + 12)}%)`);
    ctx.fillStyle = grad;

    // Lobed realistic broadleaf/oak silhouette
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid * 0.65, -len * 0.14, -wid * 0.52, -len * 0.28, -wid * 0.92, -len * 0.36);
    ctx.bezierCurveTo(-wid * 0.64, -len * 0.48, -wid * 1.05, -len * 0.62, -wid * 0.72, -len * 0.78);
    ctx.bezierCurveTo(-wid * 0.48, -len * 0.88, -wid * 0.25, -len * 0.95, 0, -len);
    ctx.bezierCurveTo(wid * 0.25, -len * 0.95, wid * 0.48, -len * 0.88, wid * 0.72, -len * 0.78);
    ctx.bezierCurveTo(wid * 1.05, -len * 0.62, wid * 0.64, -len * 0.48, wid * 0.92, -len * 0.36);
    ctx.bezierCurveTo(wid * 0.52, -len * 0.28, wid * 0.65, -len * 0.14, 0, 0);
    ctx.fill();

    ctx.strokeStyle = `hsla(${hue + 8}, 52%, ${Math.min(78, lit + 20)}%, 0.42)`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(0, -len * 0.86);
    ctx.stroke();
    ctx.restore();
  };

  // Back shadowed foliage layer (gives lush deep interior volume!)
  const baseHue = variant === 0 ? 96 : variant === 1 ? 88 : 108;
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 82;
    const cx = 128 + Math.cos(a) * rad;
    const cy = 128 + Math.sin(a) * rad * 0.92;
    const ang = a + Math.PI * 0.5 + (rand() - 0.5) * 0.8;
    drawOakLeaf(cx, cy, ang, 38 + rand() * 20, 17 + rand() * 9, baseHue + rand() * 14, 38, 22 + rand() * 10);
  }
  // Mid sunlit canopy leaves
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 90;
    const cx = 128 + Math.cos(a) * rad;
    const cy = 122 + Math.sin(a) * rad * 0.88;
    const ang = a + Math.PI * 0.5 + (rand() - 0.5) * 1.1;
    drawOakLeaf(cx, cy, ang, 34 + rand() * 20, 15 + rand() * 8, baseHue + rand() * 16, 46, 33 + rand() * 14);
  }
  // Outer bright sunlit tip leaves
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.35;
    const rad = 54 + rand() * 44;
    const cx = 128 + Math.cos(a) * rad;
    const cy = 120 + Math.sin(a) * rad * 0.86;
    drawOakLeaf(cx, cy, a + Math.PI * 0.5, 28 + rand() * 14, 13 + rand() * 6, baseHue + 4 + rand() * 14, 52, 42 + rand() * 10);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createAcaciaSprayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  let seed = 421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Airy horizontal radiating twigs
  for (let b = 0; b < 9; b++) {
    const ang = (b / 9) * Math.PI * 2 + rand() * 0.25;
    const len = 76 + rand() * 42;
    const ex = 128 + Math.cos(ang) * len;
    const ey = 128 + Math.sin(ang) * len;
    ctx.strokeStyle = '#564736';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.quadraticCurveTo(128 + Math.cos(ang + 0.14) * len * 0.5, 128 + Math.sin(ang + 0.14) * len * 0.5, ex, ey);
    ctx.stroke();

    // Fine bipinnate savannah leaflets flanking each twig (lets dappled daylight filter through!)
    const segs = 12;
    for (let s = 2; s <= segs; s++) {
      const t = s / segs;
      const px = 128 + Math.cos(ang) * len * t;
      const py = 128 + Math.sin(ang) * len * t;
      for (const side of [-1, 1]) {
        const la = ang + side * (1.05 + rand() * 0.3);
        const ll = 12 + rand() * 14;
        ctx.fillStyle = `hsl(${80 + rand() * 20}, ${38 + rand() * 18}%, ${26 + t * 14 + rand() * 12}%)`;
        ctx.beginPath();
        ctx.ellipse(px + Math.cos(la) * ll * 0.5, py + Math.sin(la) * ll * 0.5, ll * 0.55, 3.6 + rand() * 2.0, la, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Scattered airy leaflet clusters near center
  for (let i = 0; i < 45; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 78;
    ctx.fillStyle = `hsl(${82 + rand() * 18}, ${40 + rand() * 14}%, ${28 + rand() * 18}%)`;
    ctx.beginPath();
    ctx.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 8 + rand() * 6, 4 + rand() * 2.5, a, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Helper: add flared root buttresses & vertex-color base AO darkening to any tapered tree trunk
function makeOrganicTrunkGeo(topR, botR, height, radialSegs = 9, curveX = 0, curveZ = 0, rootCount = 5) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(topR, botR * 1.18, height, radialSegs, 3);
  trunk.translate(0, height * 0.5, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i);
    const y = tp.getY(i);
    const z = tp.getZ(i);
    const t = Math.max(0, Math.min(1, y / height));
    // Natural root flare near ground + subtle organic S-bend + slight vertical flute ridges
    const flare = t < 0.22 ? 1.0 + Math.pow(1 - t / 0.22, 2.1) * 0.42 : 1.0;
    const flute = 1.0 + 0.06 * Math.sin(Math.atan2(z, x) * rootCount) * (1 - t * 0.7);
    const bendX = Math.sin(t * Math.PI * 0.92) * curveX;
    const bendZ = Math.sin(t * Math.PI * 1.15) * curveZ;
    tp.setXYZ(i, x * flare * flute + bendX, y - 0.12, z * flare * flute + bendZ);
  }
  trunk.computeVertexNormals();
  parts.push(trunk);

  // Flared visible surface roots anchoring trunk cleanly into grass & soil
  for (let r = 0; r < rootCount; r++) {
    const ang = (r / rootCount) * Math.PI * 2 + (r % 2) * 0.19;
    const rootLen = botR * (2.6 + (r % 3) * 0.55);
    const root = new THREE.CylinderGeometry(botR * 0.14, botR * 0.34, rootLen, 5, 2);
    root.translate(0, rootLen * 0.5, 0);
    root.rotateZ(1.18 + (r % 2) * 0.08);
    root.rotateY(-ang);
    root.translate(Math.cos(ang) * botR * 0.52, 0.36, Math.sin(ang) * botR * 0.52);
    root.computeVertexNormals();
    parts.push(root);
  }
  return mergeGeometriesSimple(parts);
}

// Helper: create a gently arched 3D foliage card (curves naturally instead of looking flat!)
function makeCurvedFoliageCard(w, h, arch = 0.22, droop = 0.14) {
  const g = new THREE.PlaneGeometry(w, h, 2, 2);
  g.translate(0, h * 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const nx = x / (w * 0.5);
    const ny = y / h;
    // Cup across width + gentle gravity droop toward outer tip
    p.setZ(i, -nx * nx * arch * w * 0.35 - ny * ny * droop * h);
  }
  g.computeVertexNormals();
  return g;
}

function createGrassBladeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 128);

  // Tapered soft organic blade silhouette with deep damp root base -> sunlit golden-green tip
  const grad = ctx.createLinearGradient(32, 128, 32, 0);
  grad.addColorStop(0.0, '#2a3d1f');
  grad.addColorStop(0.28, '#4a6f30');
  grad.addColorStop(0.72, '#79a148');
  grad.addColorStop(1.0, '#a8c264');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(8, 128);
  ctx.quadraticCurveTo(10, 64, 32, 2);
  ctx.quadraticCurveTo(54, 64, 56, 128);
  ctx.closePath();
  ctx.fill();

  // Subtle central blade rib highlight
  ctx.strokeStyle = 'rgba(218, 236, 168, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 126);
  ctx.lineTo(32, 10);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSoilMulchTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bctx = bc.getContext('2d');

  ctx.fillStyle = '#3c2c1f';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 256, 256);

  let seed = 811;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Damp compost & dark humus patches
  for (let i = 0; i < 90; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 10 + rand() * 22;
    const rg = ctx.createRadialGradient(x, y, 1, x, y, r);
    rg.addColorStop(0, rand() > 0.5 ? 'rgba(30,20,13,0.4)' : 'rgba(92,66,42,0.28)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scattered shredded bark mulch chips & tiny garden pebbles
  for (let i = 0; i < 720; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 4 + rand() * 10;
    const h = 2 + rand() * 3.5;
    const ang = rand() * Math.PI;
    const roll = rand();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = roll < 0.45 ? '#593e28' : roll < 0.8 ? '#2c1f14' : '#7a5d42';
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();

    bctx.save();
    bctx.translate(x, y);
    bctx.rotate(ang);
    bctx.fillStyle = roll < 0.5 ? '#c6c6c6' : '#3a3a3a';
    bctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    bctx.restore();
  }

  for (let i = 0; i < 95; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130,122,110,0.45)' : 'rgba(72,66,58,0.45)';
    ctx.beginPath();
    ctx.arc(px, py, 1.4 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = 4;
  return { map, bumpMap };
}

function createLeafSprayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Branch twigs
  ctx.strokeStyle = '#3b2e1e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 250);
  ctx.quadraticCurveTo(126, 160, 128, 62);
  ctx.moveTo(128, 190);
  ctx.quadraticCurveTo(85, 145, 52, 92);
  ctx.moveTo(128, 175);
  ctx.quadraticCurveTo(170, 135, 204, 82);
  ctx.stroke();

  // Draw 34 realistic overlapping leaves with midribs & lighting gradients
  const drawLeaf = (lx, ly, ang, len, wid, hue, lit) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    const grad = ctx.createLinearGradient(0, 0, 0, -len);
    grad.addColorStop(0, `hsl(${hue}, 44%, ${lit - 8}%)`);
    grad.addColorStop(0.6, `hsl(${hue}, 48%, ${lit}%)`);
    grad.addColorStop(1, `hsl(${hue + 6}, 52%, ${lit + 10}%)`);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.9, -len * 0.78, 0, -len);
    ctx.bezierCurveTo(wid * 0.9, -len * 0.78, wid, -len * 0.28, 0, 0);
    ctx.fill();

    // Central leaf vein
    ctx.strokeStyle = `hsla(${hue + 8}, 55%, ${lit + 18}%, 0.55)`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -len * 0.88);
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < 38; i++) {
    const row = Math.floor(i / 7);
    const t = row / 5;
    const cx = 128 + (Math.sin(i * 2.17) * (1.0 - t * 0.45)) * 78;
    const cy = 225 - t * 155 + Math.cos(i * 1.73) * 14;
    const ang = (cx - 128) * 0.012 + Math.sin(i * 3.1) * 0.55;
    const len = 34 + (i % 4) * 7;
    const wid = 15 + (i % 3) * 3;
    drawLeaf(cx, cy, ang, len, wid, 102 + (i % 5) * 4, 34 + (i % 4) * 5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHerbLeafTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const grad = ctx.createLinearGradient(64, 128, 64, 4);
  grad.addColorStop(0, '#3a662b');
  grad.addColorStop(0.5, '#588c3b');
  grad.addColorStop(1, '#79ab4d');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(64, 126);
  ctx.bezierCurveTo(22, 92, 24, 38, 64, 4);
  ctx.bezierCurveTo(104, 38, 106, 92, 64, 126);
  ctx.fill();

  ctx.strokeStyle = 'rgba(220, 245, 195, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 124);
  ctx.lineTo(64, 12);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class VegetationSystem {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.windUniforms = { uTime: { value: 0 } };
    const startChildCount = this.scene.children.length;

    this.buildInstancedGrass();
    this.buildForestAndParkTrees();
    this.buildRocksAndBoulders();

    // Apply world-position grayscale shader to ALL trees, shrubs, flowers, grass tufts, reeds & rocks!
    const seenVegMats = new Set();
    let tagIdx = 0;
    for (let i = startChildCount; i < this.scene.children.length; i++) {
      this.scene.children[i].traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!seenVegMats.has(m)) {
            seenVegMats.add(m);
            applyWorldZoneGrayscale(m, `veg_${tagIdx++}`);
          }
        }
      });
    }
  }

  injectWindShader(material, heightScale = 1.0, strength = 0.25, opts = {}) {
    const {
      flutter = strength * 0.32,
      speed = 1.0,
      translucent = false,
      cacheTag = 'base'
    } = opts;
    const prevKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey() : '';
    material.customProgramCacheKey = () => `${prevKey}|wind_${cacheTag}_${heightScale.toFixed(1)}_${strength.toFixed(3)}_${translucent ? 1 : 0}`;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniforms.uTime;
      shader.vertexShader =
        `uniform float uWindTime;\nvarying float vLeafSun;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float _wH = clamp((position.y - 0.18) / max(0.35, ${heightScale.toFixed(2)}), 0.0, 1.0);
          vec4 _wOrig = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            _wOrig = instanceMatrix * _wOrig;
          #else
            _wOrig = modelMatrix * _wOrig;
          #endif
          // Slow rolling natural breeze wave + varied per-tree phase (zero robotic unison!)
          float _gustEnv = 0.52 + 0.48 * sin(uWindTime * 0.26 + _wOrig.x * 0.028 - _wOrig.z * 0.023);
          float _ph = _wOrig.x * 0.09 + _wOrig.z * 0.07;
          float _sway = sin(uWindTime * ${(0.88 * speed).toFixed(2)} + _ph)
                      + 0.38 * cos(uWindTime * ${(1.42 * speed).toFixed(2)} + _ph * 1.6);
          float _rad = length(position.xz);
          float _tipMask = clamp(_rad * 0.38 + _wH * 0.55, 0.0, 1.0);
          float _flutter = sin(uWindTime * ${(2.85 * speed).toFixed(2)} + position.x * 1.7 + position.z * 1.4 + _ph * 2.1) * _tipMask * _gustEnv;
          transformed.x += (_sway * _gustEnv * _wH * _wH * ${strength.toFixed(3)}) + _flutter * ${flutter.toFixed(3)};
          transformed.z += (_sway * 0.52 * _gustEnv * _wH * _wH * ${strength.toFixed(3)}) + cos(uWindTime * ${(2.4 * speed).toFixed(2)} + position.z * 1.8 + _ph) * _tipMask * _gustEnv * ${(flutter * 0.72).toFixed(3)};
          transformed.y += _flutter * ${(flutter * 0.35).toFixed(3)};
          vLeafSun = clamp(0.25 + _wH * 0.75 + _rad * 0.08, 0.0, 1.0);
          `
        );
      if (translucent) {
        shader.fragmentShader =
          `varying float vLeafSun;\n` +
          shader.fragmentShader.replace(
            '#include <dithering_fragment>',
            `
            // Subtle warm daylight leaf translucency (applied BEFORE grayscale zone mask!)
            gl_FragColor.rgb += vec3(0.055, 0.078, 0.015) * vLeafSun;
            #include <dithering_fragment>
            `
          );
      }
    };
  }

  createWindDepthMaterial(map, alphaTest, heightScale, strength, opts = {}) {
    const dm = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map,
      alphaTest
    });
    this.injectWindShader(dm, heightScale, strength, { ...opts, translucent: false, cacheTag: `${opts.cacheTag || 'd'}_dp` });
    return dm;
  }

  buildInstancedGrass() {
    // Realistic 6-blade arched meadow tuft with textured root-to-tip shading (tall inner + shorter outer!)
    const bladeTex = createGrassBladeTexture();
    const blades = [];
    const bladeDefs = [
      { ang: 0.15, h: 0.42, w: 0.1, arch: 0.1, tilt: 0.1 },
      { ang: 1.25, h: 0.36, w: 0.095, arch: 0.12, tilt: 0.18 },
      { ang: 2.38, h: 0.44, w: 0.105, arch: 0.11, tilt: 0.14 },
      { ang: 3.45, h: 0.31, w: 0.09, arch: 0.13, tilt: 0.24 },
      { ang: 4.52, h: 0.39, w: 0.1, arch: 0.1, tilt: 0.16 },
      { ang: 5.45, h: 0.29, w: 0.088, arch: 0.11, tilt: 0.26 }
    ];
    for (let b = 0; b < bladeDefs.length; b++) {
      const d = bladeDefs[b];
      const g = new THREE.PlaneGeometry(d.w, d.h, 1, 2);
      g.translate(0, d.h * 0.5, 0);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const t = p.getY(v) / d.h;
        p.setZ(v, t * t * d.arch);
      }
      g.rotateX(d.tilt);
      g.rotateY(d.ang);
      g.translate(Math.cos(d.ang) * 0.035, 0, Math.sin(d.ang) * 0.035);
      g.computeVertexNormals();
      blades.push(g);
    }
    const tuftGeo = mergeGeometriesSimple(blades);

    const grassMat = new THREE.MeshStandardMaterial({
      map: bladeTex,
      alphaTest: 0.28,
      color: '#dce8c6',
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    this.injectWindShader(grassMat, 0.45, 0.095, {
      flutter: 0.048,
      speed: 1.06,
      translucent: true,
      cacheTag: 'grass'
    });

    const maxCount = 9200;
    const inst = new THREE.InstancedMesh(tuftGeo, grassMat, maxCount);
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0;

    // Deterministic LCG so natural lawn patches stay clean & consistent
    let seed = 4099;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 28000 && placed < maxCount; i++) {
      const x = (rand() - 0.5) * 280;
      const z = -155 + rand() * 320;

      // Keep ALL curved roads, curbs, plazas, stations & tracks completely clear!
      if (distToPath(x, z) < 1.65) continue;
      if (isInsideZooClearZone(x, z)) continue;
      if (x > 9 && x < 25 && z > -57 && z < -50) continue;

      const enc = isInsideAnyEnclosure(x, z);
      if (enc && enc.waterHole && ellipseDist(x, z, enc.waterHole.x, enc.waterHole.z, enc.waterHole.rx * 1.2, enc.waterHole.rz * 1.2) < 1) {
        continue;
      }

      const y = getTerrainHeight(x, z);
      if (y < -0.1) continue;

      // Smooth spatial patch noise: shorter manicured lawns vs taller wild meadow patches!
      const patch = Math.sin(x * 0.075 + 0.4) * Math.cos(z * 0.068 - 0.2) * 0.5 + 0.5;
      const micro = Math.sin(x * 0.24 - z * 0.19) * 0.5 + 0.5;
      // Gently thin a few bare-mown spots for natural patchiness
      if (patch < 0.14 && micro < 0.35 && rand() < 0.65) continue;

      dummy.position.set(x, y - 0.018, z);
      dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
      const baseS = 0.72 + rand() * 0.48;
      const heightMult = 0.58 + patch * 0.62 + micro * 0.22;
      dummy.scale.set(baseS, baseS * heightMult, baseS);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);

      // Rich natural multi-shade greens (no neon plastic, subtle warm savannah & damp shore shades!)
      if (enc && (enc.id === 'lion' || enc.id === 'zebra' || enc.id === 'giraffe' || enc.id === 'cheetah' || enc.id === 'camel')) {
        col.setHSL(0.14 + rand() * 0.055, 0.34 + patch * 0.12, 0.62 + rand() * 0.22);
      } else {
        const hue = 0.21 + patch * 0.045 + micro * 0.025 + (rand() - 0.5) * 0.03;
        const sat = 0.32 + rand() * 0.16;
        const lit = 0.56 + patch * 0.18 + (rand() - 0.5) * 0.16;
        col.setHSL(hue, sat, lit);
      }
      inst.setColorAt(placed, col);
      placed++;
    }

    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);
  }

  buildForestAndParkTrees() {
    // Shared furrowed bark textures with bump maps (Oak, Pine & Acacia species differentiation!)
    this.barkOak = createBarkTextures('oak');
    this.barkPine = createBarkTextures('pine');
    this.barkAcacia = createBarkTextures('acacia');

    // 1. Realistic Layered Evergreen Pine & Spruce Trees (feathery alpha-cutout boughs + flared roots!)
    const trunkGeo = makeOrganicTrunkGeo(0.14, 0.42, 10.6, 7, 0.16, 0.08, 4);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: this.barkPine.map,
      bumpMap: this.barkPine.bumpMap,
      bumpScale: 0.09,
      color: '#6d4b37',
      roughness: 0.94
    });

    const pineBoughTex = createPineBoughTexture();
    const boughParts = [];
    // 7 staggered whorls of drooping feathery needle boughs from lower skirt up to pointed apex!
    const whorls = [
      { y: 2.8, r: 2.55, h: 2.45, n: 7, tilt: 1.08, droop: 0.22 },
      { y: 4.1, r: 2.28, h: 2.25, n: 7, tilt: 1.02, droop: 0.2 },
      { y: 5.35, r: 1.98, h: 2.05, n: 6, tilt: 0.96, droop: 0.18 },
      { y: 6.55, r: 1.65, h: 1.85, n: 6, tilt: 0.9, droop: 0.16 },
      { y: 7.7, r: 1.32, h: 1.62, n: 5, tilt: 0.84, droop: 0.14 },
      { y: 8.85, r: 0.98, h: 1.4, n: 5, tilt: 0.72, droop: 0.12 },
      { y: 9.85, r: 0.62, h: 1.25, n: 4, tilt: 0.56, droop: 0.08 }
    ];
    for (let wi = 0; wi < whorls.length; wi++) {
      const wh = whorls[wi];
      for (let i = 0; i < wh.n; i++) {
        const ang = (i / wh.n) * Math.PI * 2 + wi * 0.52;
        const card = makeCurvedFoliageCard(wh.r * 1.15, wh.h, 0.3, wh.droop);
        card.rotateX(wh.tilt + ((i + wi) % 3 - 1) * 0.06);
        card.rotateY(ang);
        card.translate(Math.sin(ang) * 0.18, wh.y, Math.cos(ang) * 0.18);
        card.computeVertexNormals();
        boughParts.push(card);
      }
    }
    // Crossed pointed leader tip
    for (let k = 0; k < 2; k++) {
      const tip = makeCurvedFoliageCard(1.05, 1.85, 0.15, 0.04);
      tip.rotateY(k * Math.PI * 0.5 + 0.3);
      tip.translate(0, 10.2, 0);
      tip.computeVertexNormals();
      boughParts.push(tip);
    }
    const pineCrownGeo = mergeGeometriesSimple(boughParts);

    const pineMat = new THREE.MeshStandardMaterial({
      map: pineBoughTex,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      color: '#dce8cf',
      roughness: 0.86,
      metalness: 0.02
    });
    this.injectWindShader(pineMat, 12.0, 0.16, { flutter: 0.055, speed: 0.92, translucent: true, cacheTag: 'pine' });
    const pineDepthMat = this.createWindDepthMaterial(pineBoughTex, 0.36, 12.0, 0.16, { flutter: 0.055, speed: 0.92, cacheTag: 'pine' });

    const pineMatrices = [];
    const pineColors = [];
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();

    // Dense perimeter pine forest (exact same distribution zone, richer species & size variety!)
    for (let i = 0; i < 280; i++) {
      const x = (Math.random() - 0.5) * 420;
      const z = -220 + Math.random() * 355;

      const inCore = Math.abs(x) < 118 && z > -145 && z < 105;
      if (inCore) continue;
      if (Math.abs(x) < 55 && z > 95 && z < 145) continue;

      const y = getTerrainHeight(x, z);
      if (y > 26) continue;

      const s = 0.82 + Math.random() * 0.72;
      dummy.position.set(x, y - 0.12, z);
      dummy.rotation.set((Math.random() - 0.5) * 0.04, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.04);
      dummy.scale.set(s * (0.9 + Math.random() * 0.2), s * (0.9 + Math.random() * 0.38), s * (0.9 + Math.random() * 0.2));
      dummy.updateMatrix();
      pineMatrices.push(dummy.matrix.clone());

      // Natural conifer palette: deep spruce, alpine pine, sunlit cedar-green
      const isSpruce = i % 3 === 0;
      c.setHSL((isSpruce ? 0.29 : 0.24) + Math.random() * 0.04, isSpruce ? 0.32 : 0.38, 0.72 + Math.random() * 0.22);
      pineColors.push(c.clone());
    }

    // Scenic garden pines (exact ZooLayout.PINE_GARDEN_SPOTS preserved!)
    for (let pi = 0; pi < PINE_GARDEN_SPOTS.length; pi++) {
      const [gx, gz] = PINE_GARDEN_SPOTS[pi];
      if (distToTrainTrack(gx, gz) < 3.0 || isNearTrainStation(gx, gz, 0.8)) continue;
      const y = getTerrainHeight(gx, gz);
      const s = 0.85 + ((pi * 37) % 10) * 0.035;
      dummy.position.set(gx, y - 0.08, gz);
      dummy.rotation.set(0, pi * 1.37, 0);
      dummy.scale.set(s, s * (0.95 + (pi % 3) * 0.08), s);
      dummy.updateMatrix();
      pineMatrices.push(dummy.matrix.clone());
      c.setHSL(pi % 2 === 0 ? 0.26 : 0.29, 0.34, 0.78 + (pi % 3) * 0.06);
      pineColors.push(c.clone());
    }

    const pineTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineMatrices.length);
    const pineCrowns = new THREE.InstancedMesh(pineCrownGeo, pineMat, pineMatrices.length);
    pineTrunks.castShadow = true;
    pineTrunks.receiveShadow = true;
    pineCrowns.castShadow = true;
    pineCrowns.receiveShadow = true;
    pineCrowns.customDepthMaterial = pineDepthMat;

    pineMatrices.forEach((m, i) => {
      pineTrunks.setMatrixAt(i, m);
      pineCrowns.setMatrixAt(i, m);
      pineCrowns.setColorAt(i, pineColors[i]);
    });
    pineTrunks.instanceMatrix.needsUpdate = true;
    pineCrowns.instanceMatrix.needsUpdate = true;
    if (pineCrowns.instanceColor) pineCrowns.instanceColor.needsUpdate = true;
    this.scene.add(pineTrunks, pineCrowns);

    // 2. Natural Broadleaf Oak & Park Shade Trees (multi-branch woody frame + layered real-leaf canopy!)
    this.buildBroadleafParkTrees();

    // 3. Savannah Acacia Trees (curved woody frame + airy feathery umbrella spray canopy!)
    this.buildAcaciaTrees();

    // 4. Realistic Landscaping: Leafy Shrubs, Roses, Marigolds, Tulips, Herbs & Lakeside Reeds
    this.buildLandscaping();
    this.buildLakesideReeds();
  }

  buildBroadleafParkTrees() {
    const oakSpots = OAK_TREE_SPOTS;

    const barkMat = new THREE.MeshStandardMaterial({
      map: this.barkOak.map,
      bumpMap: this.barkOak.bumpMap,
      bumpScale: 0.095,
      color: '#6b5340',
      roughness: 0.94
    });

    const oakLeafTextures = [
      createOakLeafClusterTexture(0),
      createOakLeafClusterTexture(1),
      createOakLeafClusterTexture(2)
    ];
    const oakLeafMats = oakLeafTextures.map((tex, ti) => {
      const m = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.34,
        side: THREE.DoubleSide,
        color: ti === 0 ? '#eef5dc' : ti === 1 ? '#e8f0d0' : '#dfeccf',
        roughness: 0.84,
        metalness: 0.01
      });
      this.injectWindShader(m, 6.2, 0.14, {
        flutter: 0.068,
        speed: 0.95 + ti * 0.08,
        translucent: true,
        cacheTag: `oak_${ti}`
      });
      return m;
    });
    const oakDepthMats = oakLeafTextures.map((tex, ti) =>
      this.createWindDepthMaterial(tex, 0.34, 6.2, 0.14, {
        flutter: 0.068,
        speed: 0.95 + ti * 0.08,
        cacheTag: `oak_${ti}`
      })
    );

    // Pre-build 4 distinct organic oak species templates (trunk + boughs + twigs, and layered leaf sprays!)
    const buildOakTemplate = (variantIdx) => {
      const woodParts = [];
      const leafParts = [];
      const leanX = ((variantIdx % 3) - 1) * 0.22;
      const leanZ = ((variantIdx % 2) * 2 - 1) * 0.12;
      const trunkH = 3.25 + (variantIdx % 3) * 0.32;
      woodParts.push(makeOrganicTrunkGeo(0.22, 0.44, trunkH, 9, leanX, leanZ, 5));

      const boughCount = 4 + (variantIdx % 2);
      for (let b = 0; b < boughCount; b++) {
        const ang = (b / boughCount) * Math.PI * 2 + variantIdx * 0.72;
        const bLen = 2.05 + ((b + variantIdx) % 3) * 0.28;
        const tilt = 0.62 + (b % 2) * 0.16;

        // Primary spreading bough
        const bough = new THREE.CylinderGeometry(0.095, 0.17, bLen, 6);
        bough.translate(0, bLen * 0.5, 0);
        bough.rotateZ(-Math.cos(ang) * tilt);
        bough.rotateX(Math.sin(ang) * tilt);
        bough.translate(leanX * 0.85, trunkH - 0.35, leanZ * 0.85);
        bough.computeVertexNormals();
        woodParts.push(bough);

        const tipX = leanX * 0.85 + Math.cos(ang) * Math.sin(tilt) * bLen;
        const tipZ = leanZ * 0.85 + Math.sin(ang) * Math.sin(tilt) * bLen;
        const tipY = trunkH - 0.35 + Math.cos(tilt) * bLen;

        // 2 secondary forked twigs per bough for realistic interior branching silhouette!
        for (const fk of [-0.52, 0.52]) {
          const fa = ang + fk;
          const twig = new THREE.CylinderGeometry(0.042, 0.08, 1.15, 5);
          twig.translate(0, 0.575, 0);
          twig.rotateZ(-Math.cos(fa) * 0.78);
          twig.rotateX(Math.sin(fa) * 0.78);
          twig.translate(tipX * 0.78, tipY - 0.28, tipZ * 0.78);
          twig.computeVertexNormals();
          woodParts.push(twig);
        }

        // Crossed curved broadleaf canopy spray clusters around each bough tip (6 cards per bough!)
        for (let k = 0; k < 6; k++) {
          const ca = ang + (k / 6) * Math.PI * 2 + variantIdx * 0.3;
          const cardW = 1.95 + (k % 3) * 0.32;
          const cardH = 1.85 + (k % 2) * 0.35;
          const card = makeCurvedFoliageCard(cardW, cardH, 0.28, 0.14);
          card.rotateX(0.45 + (k % 3) * 0.26);
          card.rotateY(ca);
          const offR = k < 2 ? 0.12 : 0.62;
          card.translate(
            tipX + Math.cos(ca) * offR,
            tipY - 0.52 + (k % 2) * 0.42,
            tipZ + Math.sin(ca) * offR
          );
          card.computeVertexNormals();
          leafParts.push(card);
        }
      }

      // Lush irregular central upper crown dome (8 angled overlapping spray cards!)
      for (let t = 0; t < 8; t++) {
        const ta = (t / 8) * Math.PI * 2 + variantIdx * 0.4;
        const card = makeCurvedFoliageCard(2.35 + (t % 2) * 0.35, 2.25, 0.3, 0.12);
        card.rotateX(0.28 + (t % 3) * 0.24);
        card.rotateY(ta);
        card.translate(Math.cos(ta) * 0.48 + leanX * 0.5, trunkH + 1.05 + (t % 2) * 0.48, Math.sin(ta) * 0.48 + leanZ * 0.5);
        card.computeVertexNormals();
        leafParts.push(card);
      }

      return {
        wood: mergeGeometriesSimple(woodParts),
        leaves: mergeGeometriesSimple(leafParts)
      };
    };

    const templates = [0, 1, 2, 3].map(buildOakTemplate);

    oakSpots.forEach((t, idx) => {
      const tmpl = templates[idx % templates.length];
      const matIdx = idx % oakLeafMats.length;
      const grp = new THREE.Group();

      const woodMesh = new THREE.Mesh(tmpl.wood, barkMat);
      woodMesh.castShadow = true;
      woodMesh.receiveShadow = true;
      grp.add(woodMesh);

      const leafMesh = new THREE.Mesh(tmpl.leaves, oakLeafMats[matIdx]);
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;
      leafMesh.customDepthMaterial = oakDepthMats[matIdx];
      grp.add(leafMesh);

      grp.position.set(t.x, getTerrainHeight(t.x, t.z) - 0.06, t.z);
      grp.rotation.y = (idx * 2.39996) % (Math.PI * 2);
      grp.scale.set(t.s * (0.94 + (idx % 3) * 0.06), t.s * (0.95 + ((idx + 1) % 3) * 0.08), t.s * (0.94 + (idx % 3) * 0.06));
      this.scene.add(grp);
    });
  }

  buildLakesideReeds() {
    const reedGeo = new THREE.CylinderGeometry(0.02, 0.04, 1.35, 5);
    reedGeo.translate(0, 0.68, 0);
    const reedMat = new THREE.MeshStandardMaterial({ color: '#4d7f36', roughness: 0.85 });
    this.injectWindShader(reedMat, 1.35, 0.22);

    const reedPts = [];
    for (const w of WATER_BODIES) {
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + 0.15;
        const rx = w.x + Math.cos(a) * (w.rx * 0.97);
        const rz = w.z + Math.sin(a) * (w.rz * 0.97);
        // Leave wooden boardwalk approach clear on Central Lake east-south-east
        if (w.id === 'central_lake' && rx > -8 && rx < 2 && rz > 0 && rz < 12) continue;
        reedPts.push({ x: rx, z: rz });
      }
    }

    const inst = new THREE.InstancedMesh(reedGeo, reedMat, reedPts.length * 3);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const pt of reedPts) {
      for (let k = 0; k < 3; k++) {
        const px = pt.x + (Math.random() - 0.5) * 0.55;
        const pz = pt.z + (Math.random() - 0.5) * 0.55;
        if (distToPath(px, pz) < 0.85) continue;
        dummy.position.set(px, -0.25, pz);
        dummy.rotation.set((Math.random() - 0.5) * 0.12, Math.random() * Math.PI, (Math.random() - 0.5) * 0.12);
        dummy.scale.setScalar(0.75 + Math.random() * 0.55);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
  }

  buildAcaciaTrees() {
    const acaciaCoords = [
      { x: 64, z: 4, s: 1.25 },   // Giraffe tall browse
      { x: 46, z: 26, s: 1.15 },  // Giraffe
      { x: -66, z: -24, s: 1.05 }, // Zebra
      { x: -48, z: -48, s: 1.1 },  // Zebra
      { x: -2, z: -38, s: 1.1 },   // Lion
      { x: 20, z: 66, s: 1.2 },    // Elephant
      { x: -22, z: 66, s: 1.1 },   // Elephant
      { x: 18, z: 14, s: 0.95 }    // Central plaza shade
    ];

    const barkMat = new THREE.MeshStandardMaterial({
      map: this.barkAcacia.map,
      bumpMap: this.barkAcacia.bumpMap,
      bumpScale: 0.085,
      color: '#766450',
      roughness: 0.93
    });
    const acaciaTex = createAcaciaSprayTexture();
    const leafMat = new THREE.MeshStandardMaterial({
      map: acaciaTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      color: '#dce8c5',
      roughness: 0.85
    });
    this.injectWindShader(leafMat, 7.6, 0.16, { flutter: 0.072, speed: 0.86, translucent: true, cacheTag: 'acacia' });
    const acaciaDepthMat = this.createWindDepthMaterial(acaciaTex, 0.34, 7.6, 0.16, { flutter: 0.072, speed: 0.86, cacheTag: 'acacia' });

    for (let ai = 0; ai < acaciaCoords.length; ai++) {
      const a = acaciaCoords[ai];
      const leanX = ((ai % 3) - 1) * 0.42;
      const leanZ = ((ai % 2) * 2 - 1) * 0.24;
      const woodParts = [makeOrganicTrunkGeo(0.22, 0.46, 5.2, 8, leanX, leanZ, 5)];
      const leafParts = [];

      // Wide sweeping umbrella branches + airy forked twigs
      for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2 + ai * 0.55;
        const bLen = 2.95 + (b % 2) * 0.4;
        const tilt = 0.88 + (b % 2) * 0.12;
        const br = new THREE.CylinderGeometry(0.08, 0.17, bLen, 6);
        br.translate(0, bLen * 0.5, 0);
        br.rotateZ(-Math.cos(ang) * tilt);
        br.rotateX(Math.sin(ang) * tilt);
        br.translate(leanX * 0.72, 4.75, leanZ * 0.72);
        br.computeVertexNormals();
        woodParts.push(br);

        const ex = leanX * 0.72 + Math.cos(ang) * Math.sin(tilt) * bLen;
        const ez = leanZ * 0.72 + Math.sin(ang) * Math.sin(tilt) * bLen;
        const ey = 4.75 + Math.cos(tilt) * bLen;

        // Airy horizontal layered umbrella canopy cards at each bough tip
        for (let k = 0; k < 5; k++) {
          const ka = ang + (k / 5) * Math.PI * 2;
          const card = new THREE.PlaneGeometry(3.2 + (k % 2) * 0.7, 3.2 + (k % 2) * 0.7, 2, 2);
          card.rotateX(-Math.PI / 2 + ((k % 3) - 1) * 0.16);
          card.rotateZ(((k % 2) * 2 - 1) * 0.12);
          card.rotateY(ka);
          card.translate(
            ex + Math.cos(ka) * (k === 0 ? 0 : 0.72),
            ey + 0.1 + (k % 3) * 0.22,
            ez + Math.sin(ka) * (k === 0 ? 0 : 0.72)
          );
          card.computeVertexNormals();
          leafParts.push(card);
        }
      }

      // Broad crowning sunlit savannah umbrella layer
      for (let t = 0; t < 6; t++) {
        const ta = (t / 6) * Math.PI * 2 + ai * 0.35;
        const topCard = new THREE.PlaneGeometry(4.2, 4.2, 2, 2);
        topCard.rotateX(-Math.PI / 2 + (t % 2 === 0 ? 0.1 : -0.09));
        topCard.rotateY(ta);
        topCard.translate(Math.cos(ta) * 0.95 + leanX * 0.4, 7.05 + (t % 3) * 0.24, Math.sin(ta) * 0.95 + leanZ * 0.4);
        topCard.computeVertexNormals();
        leafParts.push(topCard);
      }

      const grp = new THREE.Group();
      const woodMesh = new THREE.Mesh(mergeGeometriesSimple(woodParts), barkMat);
      woodMesh.castShadow = true;
      woodMesh.receiveShadow = true;
      grp.add(woodMesh);

      const leafMesh = new THREE.Mesh(mergeGeometriesSimple(leafParts), leafMat);
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;
      leafMesh.customDepthMaterial = acaciaDepthMat;
      grp.add(leafMesh);

      grp.position.set(a.x, getTerrainHeight(a.x, a.z) - 0.06, a.z);
      grp.scale.setScalar(a.s);
      this.scene.add(grp);
    }
  }

  buildLandscaping() {
    const leafTex = createLeafSprayTexture();
    const herbTex = createHerbLeafTexture();

    // --- A. Organic Multi-Tiered Leafy Shrubs (NO faceted polygon blobs!) ---
    const makeBushGeo = (width, height, cards) => {
      const geos = [];
      for (let i = 0; i < cards; i++) {
        const ang = (i / cards) * Math.PI * 2 + (i % 2) * 0.35;
        const g = new THREE.PlaneGeometry(width, height, 2, 2);
        g.translate(0, height * 0.45, 0);
        const pos = g.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          const px = pos.getX(v);
          const py = pos.getY(v);
          // Cup card slightly outward like real layered foliage sprays
          const rNorm = Math.abs(px) / (width * 0.5);
          const hNorm = py / height;
          pos.setZ(v, (rNorm * 0.16 + hNorm * 0.14) * width);
        }
        g.rotateX(0.22 + (i % 2) * 0.18);
        g.rotateY(ang);
        g.translate(Math.sin(ang) * width * 0.16, (i % 3) * height * 0.06, Math.cos(ang) * width * 0.16);
        g.computeVertexNormals();
        geos.push(g);
      }
      // Subtle top horizontal crown spray
      const top = new THREE.PlaneGeometry(width * 0.92, width * 0.92, 1, 1);
      top.rotateX(-Math.PI / 2 + 0.12);
      top.translate(0, height * 0.68, 0);
      top.computeVertexNormals();
      geos.push(top);
      return mergeGeometriesSimple(geos);
    };

    const mediumShrubGeo = makeBushGeo(1.05, 0.92, 8);
    const lowShrubGeo = makeBushGeo(0.76, 0.58, 6);

    const shrubMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02
    });
    this.injectWindShader(shrubMat, 0.95, 0.06);

    // --- B. Realistic 3D Flower Geometries (Paired Stem+Leaf + Multi-Petal Bloom Head) ---
    // 1. Rose Stem+Leaf & Layered Multi-Petal Rose Blossom
    const makeRoseGeos = () => {
      const foliage = [];
      const stem = new THREE.CylinderGeometry(0.012, 0.016, 0.44, 5);
      stem.translate(0, 0.22, 0);
      foliage.push(stem);
      for (let l = 0; l < 3; l++) {
        const lf = new THREE.PlaneGeometry(0.11, 0.16, 1, 1);
        lf.translate(0, 0.08, 0);
        lf.rotateX(0.85);
        lf.rotateY((l / 3) * Math.PI * 2 + 0.4);
        lf.translate(0, 0.12 + l * 0.06, 0);
        foliage.push(lf);
      }

      const petals = [];
      // Inner tight bud
      const bud = new THREE.ConeGeometry(0.036, 0.075, 7);
      bud.rotateX(Math.PI);
      bud.translate(0, 0.46, 0);
      petals.push(bud);
      // Inner whorl (4 cupped petals)
      for (let p = 0; p < 4; p++) {
        const pt = new THREE.SphereGeometry(0.044, 3, 2, 0, Math.PI * 0.72, 0.2, Math.PI * 0.65);
        pt.scale(1.0, 1.25, 0.65);
        pt.rotateX(-0.32);
        pt.rotateY((p / 4) * Math.PI * 2);
        pt.translate(Math.sin((p / 4) * Math.PI * 2) * 0.025, 0.46, Math.cos((p / 4) * Math.PI * 2) * 0.025);
        petals.push(pt);
      }
      // Outer whorl (5 open petals)
      for (let p = 0; p < 5; p++) {
        const ang = (p / 5) * Math.PI * 2 + 0.3;
        const pt = new THREE.SphereGeometry(0.056, 3, 2, 0, Math.PI * 0.8, 0.2, Math.PI * 0.68);
        pt.scale(1.05, 1.15, 0.6);
        pt.rotateX(-0.62);
        pt.rotateY(ang);
        pt.translate(Math.sin(ang) * 0.042, 0.455, Math.cos(ang) * 0.042);
        petals.push(pt);
      }
      return {
        foliage: mergeGeometriesSimple(foliage),
        bloom: mergeGeometriesSimple(petals)
      };
    };

    // 2. Marigold Bushy Foliage & Ruffled Pom-Pom Head
    const makeMarigoldGeos = () => {
      const foliage = [];
      for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2;
        const lf = new THREE.PlaneGeometry(0.09, 0.24, 1, 2);
        lf.translate(0, 0.12, 0);
        lf.rotateX(0.48);
        lf.rotateY(ang);
        foliage.push(lf);
      }
      const stem = new THREE.CylinderGeometry(0.012, 0.018, 0.32, 5);
      stem.translate(0, 0.16, 0);
      foliage.push(stem);

      const petals = [];
      // 2 concentric ruffled rings (lightweight & vibrant!)
      const rings = [
        { count: 5, r: 0.048, y: 0.325, tilt: 0.85, s: 0.042 },
        { count: 3, r: 0.022, y: 0.352, tilt: 0.35, s: 0.036 }
      ];
      for (const ring of rings) {
        for (let i = 0; i < ring.count; i++) {
          const ang = (i / ring.count) * Math.PI * 2 + ring.r * 9;
          const pt = new THREE.SphereGeometry(ring.s, 3, 2);
          pt.scale(1.15, 0.72, 0.85);
          pt.rotateX(ring.tilt);
          pt.rotateY(ang);
          pt.translate(Math.sin(ang) * ring.r, ring.y, Math.cos(ang) * ring.r);
          petals.push(pt);
        }
      }
      return {
        foliage: mergeGeometriesSimple(foliage),
        bloom: mergeGeometriesSimple(petals)
      };
    };

    // 3. Tulip Upright Leaves & 6-Petal Goblet Cup
    const makeTulipGeos = () => {
      const foliage = [];
      const stem = new THREE.CylinderGeometry(0.01, 0.013, 0.46, 5);
      stem.translate(0, 0.23, 0);
      foliage.push(stem);
      for (let l = 0; l < 2; l++) {
        const lf = new THREE.PlaneGeometry(0.085, 0.32, 1, 2);
        lf.translate(0, 0.16, 0);
        lf.rotateX(0.24);
        lf.rotateY(l * Math.PI + 0.5);
        foliage.push(lf);
      }

      const petals = [];
      for (let p = 0; p < 5; p++) {
        const ang = (p / 5) * Math.PI * 2;
        const r = p % 2 === 0 ? 0.026 : 0.032;
        const pt = new THREE.SphereGeometry(0.048, 3, 2, 0, Math.PI * 0.78, 0.15, Math.PI * 0.75);
        pt.scale(0.85, 1.45, 0.55);
        pt.rotateX(-0.22);
        pt.rotateY(ang);
        pt.translate(Math.sin(ang) * r, 0.47, Math.cos(ang) * r);
        petals.push(pt);
      }
      return {
        foliage: mergeGeometriesSimple(foliage),
        bloom: mergeGeometriesSimple(petals)
      };
    };

    // --- C. Arching Garden Ferns & Aromatic Lavender Herbs ---
    const makeFernGeo = () => {
      const blades = [];
      const count = 9;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (i % 2) * 0.18;
        const tier = i % 2;
        const len = tier === 0 ? 0.58 : 0.44;
        const g = new THREE.PlaneGeometry(0.20, len, 1, 4);
        g.translate(0, len * 0.5, 0);
        const p = g.attributes.position;
        for (let v = 0; v < p.count; v++) {
          const t = p.getY(v) / len;
          p.setX(v, p.getX(v) * (1.0 - t * 0.45));
          // Natural graceful parabolic arch outward
          p.setZ(v, t * t * (tier === 0 ? 0.28 : 0.18));
        }
        g.rotateX(tier === 0 ? 0.48 : 0.26);
        g.rotateY(ang);
        g.computeVertexNormals();
        blades.push(g);
      }
      return mergeGeometriesSimple(blades);
    };

    const makeLavenderGeos = () => {
      const foliage = [];
      const spikes = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const tilt = 0.15 + (i % 3) * 0.12;
        const h = 0.44 + (i % 2) * 0.08;
        const stalk = new THREE.CylinderGeometry(0.009, 0.012, h, 3);
        stalk.translate(0, h * 0.5, 0);
        stalk.rotateX(tilt);
        stalk.rotateY(ang);
        foliage.push(stalk);

        // Flower spike tip (lightweight octahedron cone spire)
        const tip = new THREE.ConeGeometry(0.032, 0.16, 4);
        tip.translate(0, h + 0.05, 0);
        tip.rotateX(tilt);
        tip.rotateY(ang);
        spikes.push(tip);
      }
      return {
        foliage: mergeGeometriesSimple(foliage),
        bloom: mergeGeometriesSimple(spikes)
      };
    };

    // 4. Daisy Rosette Leaves, White Radial Petals & Golden Pollen Center
    const makeDaisyGeos = () => {
      const foliage = [];
      const stem = new THREE.CylinderGeometry(0.009, 0.012, 0.36, 4);
      stem.translate(0, 0.18, 0);
      foliage.push(stem);
      for (let l = 0; l < 4; l++) {
        const lf = new THREE.PlaneGeometry(0.085, 0.17, 1, 1);
        lf.translate(0, 0.085, 0);
        lf.rotateX(1.02);
        lf.rotateY((l / 4) * Math.PI * 2 + 0.3);
        lf.translate(0, 0.04, 0);
        foliage.push(lf);
      }

      const petals = [];
      const pCount = 10;
      for (let p = 0; p < pCount; p++) {
        const ang = (p / pCount) * Math.PI * 2;
        const pt = new THREE.PlaneGeometry(0.032, 0.095, 1, 1);
        pt.translate(0, 0.052, 0);
        pt.rotateX(-1.38 + (p % 2) * 0.08);
        pt.rotateY(ang);
        pt.translate(0, 0.365, 0);
        petals.push(pt);
      }
      const center = new THREE.SphereGeometry(0.032, 7, 5);
      center.scale(1.0, 0.55, 1.0);
      center.translate(0, 0.37, 0);

      return {
        foliage: mergeGeometriesSimple(foliage),
        bloom: mergeGeometriesSimple(petals),
        center
      };
    };

    // 5. Lily Tall Lance Foliage, Swept-Back 6-Petal Trumpet Bloom & Golden Stamen Tips
    const makeLilyGeos = () => {
      const foliage = [];
      const stem = new THREE.CylinderGeometry(0.012, 0.017, 0.56, 5);
      stem.translate(0, 0.28, 0);
      foliage.push(stem);
      for (let l = 0; l < 4; l++) {
        const lf = new THREE.PlaneGeometry(0.09, 0.28, 1, 2);
        lf.translate(0, 0.14, 0);
        lf.rotateX(0.45 + (l % 2) * 0.22);
        lf.rotateY((l / 4) * Math.PI * 2 + 0.4);
        lf.translate(0, 0.09 + l * 0.075, 0);
        foliage.push(lf);
      }

      const petals = [];
      for (let p = 0; p < 6; p++) {
        const ang = (p / 6) * Math.PI * 2;
        const pt = new THREE.PlaneGeometry(0.068, 0.165, 1, 2);
        pt.translate(0, 0.08, 0);
        const pos = pt.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          const t = pos.getY(v) / 0.165;
          // Graceful swept-back lily trumpet curve!
          pos.setZ(v, t * t * 0.078);
        }
        pt.rotateX(-0.56 - (p % 2) * 0.16);
        pt.rotateY(ang);
        pt.translate(0, 0.54, 0);
        pt.computeVertexNormals();
        petals.push(pt);
      }
      const center = new THREE.ConeGeometry(0.022, 0.075, 5);
      center.rotateX(Math.PI);
      center.translate(0, 0.585, 0);

      return {
        foliage: mergeGeometriesSimple(foliage),
        bloom: mergeGeometriesSimple(petals),
        center
      };
    };

    const rose = makeRoseGeos();
    const marigold = makeMarigoldGeos();
    const tulip = makeTulipGeos();
    const daisy = makeDaisyGeos();
    const lily = makeLilyGeos();
    const fernGeo = makeFernGeo();
    const lavender = makeLavenderGeos();

    const makeFlowerWindMat = (roughness, speed, strength, tag, translucent = false) => {
      const m = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness,
        metalness: 0.01,
        side: THREE.DoubleSide
      });
      this.injectWindShader(m, 0.54, strength, { flutter: strength * 0.42, speed, translucent, cacheTag: tag });
      return m;
    };

    const foliageMats = [
      makeFlowerWindMat(0.84, 0.96, 0.068, 'fl_f0'),
      makeFlowerWindMat(0.84, 1.12, 0.078, 'fl_f1'),
      makeFlowerWindMat(0.84, 0.88, 0.062, 'fl_f2')
    ];
    const bloomMats = [
      makeFlowerWindMat(0.56, 0.96, 0.068, 'fl_b0', true),
      makeFlowerWindMat(0.54, 1.12, 0.078, 'fl_b1', true),
      makeFlowerWindMat(0.58, 0.88, 0.062, 'fl_b2', true)
    ];
    const centerMat = makeFlowerWindMat(0.72, 1.12, 0.078, 'fl_ctr', false);

    const fernMat = new THREE.MeshStandardMaterial({
      map: herbTex,
      alphaTest: 0.38,
      color: '#ffffff',
      roughness: 0.82,
      side: THREE.DoubleSide
    });
    this.injectWindShader(fernMat, 0.58, 0.088, { flutter: 0.036, speed: 0.94, translucent: true, cacheTag: 'fern' });

    const soilTex = createSoilMulchTexture();
    const mulchGeo = new THREE.CylinderGeometry(1, 1.12, 0.062, 18);
    const mulchMat = new THREE.MeshStandardMaterial({
      map: soilTex.map,
      bumpMap: soilTex.bumpMap,
      bumpScale: 0.065,
      color: '#6b5340',
      roughness: 0.96
    });
    const borderGeo = new THREE.TorusGeometry(1.06, 0.055, 6, 20);
    borderGeo.rotateX(Math.PI / 2);
    const borderMat = new THREE.MeshStandardMaterial({ color: '#7e786d', roughness: 0.92, metalness: 0.04 });

    // Curated Landscaped Zones (positioned cleanly outside paths, enclosures, queues, decks & plaques!)
    const flowerBedAnchors = [
      // Entrance Wing Lawns (outside Lodge Wings, clear of x: -14..+14)
      { x: -16.5, z: -76.5, r: 1.5, type: 'rose' },
      { x: 16.5, z: -76.5, r: 1.5, type: 'lily' },
      { x: -18.5, z: -64.0, r: 1.6, type: 'tulip' },
      // Rabbit Meadow Outer Garden Borders (clear of deck & queue)
      { x: 11.2, z: -58.5, r: 1.3, type: 'daisy' },
      { x: 32.5, z: -53.0, r: 1.4, type: 'marigold' },
      { x: 39.5, z: -56.5, r: 1.5, type: 'rose' },
      // Dedicated Exit Gate Outer & Inner Garden Beds (flanking walkway, zero obstruction!)
      { x: 35.0, z: -79.2, r: 1.5, type: 'tulip' },
      { x: 56.2, z: -79.2, r: 1.5, type: 'rose' },
      { x: 50.8, z: -67.8, r: 1.4, type: 'lavender' },
      { x: 40.2, z: -67.8, r: 1.4, type: 'daisy' },
      // North Plaza & Lion Walkway Verges
      { x: -20.5, z: -42.5, r: 1.5, type: 'tulip' },
      { x: -9.0, z: -38.5, r: 1.3, type: 'marigold' },
      { x: -9.0, z: -18.5, r: 1.4, type: 'lily' },
      // West Loop (Deer & Zebra borders)
      { x: -35.5, z: -22.0, r: 1.5, type: 'lavender' },
      { x: -34.8, z: 6.0, r: 1.5, type: 'daisy' },
      { x: -35.0, z: 25.0, r: 1.5, type: 'marigold' },
      // Central Lake Shore & Promenade Gardens
      { x: 1.5, z: -1.5, r: 1.4, type: 'lily' },
      { x: 9.5, z: 4.5, r: 1.5, type: 'lavender' },
      { x: 20.5, z: 21.0, r: 1.5, type: 'tulip' },
      { x: -6.5, z: 27.5, r: 1.4, type: 'daisy' },
      // East Loop (Tiger, Giraffe, Food Court & Pond)
      { x: 39.5, z: -22.0, r: 1.5, type: 'rose' },
      { x: 33.5, z: 4.0, r: 1.5, type: 'marigold' },
      { x: 33.5, z: 24.5, r: 1.5, type: 'lavender' },
      { x: 46.5, z: 44.5, r: 1.5, type: 'lily' },
      { x: 60.5, z: 75.5, r: 1.6, type: 'rose' },
      // South Promenade (Elephant front & South Lawns)
      { x: -29.0, z: 77.5, r: 1.6, type: 'daisy' },
      { x: -8.0, z: 83.0, r: 1.6, type: 'rose' },
      { x: 10.0, z: 83.0, r: 1.6, type: 'marigold' },
      { x: 31.0, z: 77.5, r: 1.5, type: 'lavender' }
    ];

    const mulchTransforms = [];
    const medShrubs = [];
    const lowShrubs = [];
    const roseList = [];
    const marigoldList = [];
    const tulipList = [];
    const daisyList = [];
    const lilyList = [];
    const fernList = [];
    const lavenderList = [];

    // Helper: push position only if verified completely clear of all roads, plaques, benches & fences
    const tryAdd = (arr, x, z, radius, extra = {}, roadMargin = 0.92) => {
      if (!isClearForLandscaping(x, z, radius, roadMargin)) return false;
      arr.push({ x, z, y: getTerrainHeight(x, z), ...extra });
      return true;
    };

    // 1. Populate Curated Flower Beds + Border Shrubs
    for (let bIdx = 0; bIdx < flowerBedAnchors.length; bIdx++) {
      const bed = flowerBedAnchors[bIdx];
      // Nudge slightly if anchor sits near a curve until clear
      let bx = bed.x;
      let bz = bed.z;
      if (!isClearForLandscaping(bx, bz, 0.9)) {
        let found = false;
        for (let rStep = 0.8; rStep <= 3.6 && !found; rStep += 0.7) {
          for (let a = 0; a < 8 && !found; a++) {
            const ang = (a / 8) * Math.PI * 2;
            const tx = bed.x + Math.cos(ang) * rStep;
            const tz = bed.z + Math.sin(ang) * rStep;
            if (isClearForLandscaping(tx, tz, 0.9)) {
              bx = tx;
              bz = tz;
              found = true;
            }
          }
        }
        if (!found) continue;
      }

      mulchTransforms.push({ x: bx, y: getTerrainHeight(bx, bz) + 0.015, z: bz, r: bed.r });

      // Flowers neatly arranged inside each soil bed
      const flowerCount = 12;
      for (let f = 0; f < flowerCount; f++) {
        const ang = f * 2.39996 + bIdx;
        const rad = Math.sqrt((f + 0.5) / flowerCount) * (bed.r * 0.82);
        const fx = bx + Math.cos(ang) * rad;
        const fz = bz + Math.sin(ang) * rad;
        const sc = 0.86 + ((f * 7 + bIdx) % 5) * 0.085;
        const target =
          bed.type === 'rose'
            ? roseList
            : bed.type === 'marigold'
              ? marigoldList
              : bed.type === 'tulip'
                ? tulipList
                : bed.type === 'daisy'
                  ? daisyList
                  : bed.type === 'lily'
                    ? lilyList
                    : lavenderList;
        tryAdd(target, fx, fz, 0.2, { sc, rot: ang, ci: bIdx * 3 + f });
      }

      // Frame garden bed back/corners with 2–3 low bushes & ferns
      for (let k = 0; k < 3; k++) {
        const ang = bIdx * 1.1 + (k / 3) * Math.PI * 2;
        const sx = bx + Math.cos(ang) * (bed.r + 0.55);
        const sz = bz + Math.sin(ang) * (bed.r + 0.55);
        if (k === 0) {
          tryAdd(lowShrubs, sx, sz, 0.52, { sc: 0.85 + (k % 2) * 0.2, rot: ang, ci: bIdx + k });
        } else {
          tryAdd(fernList, sx, sz, 0.42, { sc: 0.85 + (k % 3) * 0.16, rot: ang, ci: bIdx + k });
        }
      }
    }

    // 2. Natural Park Shrubs, Ferns & Herbs along Fence Perimeters, Tree Bases & Open Lawns
    const lawnBands = [
      // Around Rabbit Meadow exterior & North lawns
      { cx: 26, cz: -63, rx: 14.3, rz: 11.8, count: 15 },
      // Around Central Lake lush shoreline (clear of boardwalk)
      { cx: -14, cz: 12, rx: 16.5, rz: 12.2, count: 16 },
      // Around SE Pond lush shoreline
      { cx: 74, cz: 82, rx: 18.0, rz: 14.0, count: 15 },
      // Around Lion, Deer, Zebra, Giraffe, Tiger, Elephant outer verges
      { cx: 10, cz: -28, rx: 22.8, rz: 17.8, count: 15 },
      { cx: -56, cz: 20, rx: 23.2, rz: 21.2, count: 15 },
      { cx: -58, cz: -36, rx: 23.2, rz: 20.6, count: 15 },
      { cx: 56, cz: 16, rx: 22.5, rz: 21.2, count: 15 },
      { cx: 60, cz: -42, rx: 22.5, rz: 20.2, count: 14 },
      { cx: 0, cz: 58, rx: 31.8, rz: 22.8, count: 18 }
    ];

    for (let b = 0; b < lawnBands.length; b++) {
      const band = lawnBands[b];
      for (let i = 0; i < band.count; i++) {
        const a = (i / band.count) * Math.PI * 2 + b * 0.4;
        const jx = Math.sin(i * 5.7 + b) * 0.9;
        const jz = Math.cos(i * 4.3 + b) * 0.9;
        const px = band.cx + Math.cos(a) * band.rx + jx;
        const pz = band.cz + Math.sin(a) * band.rz + jz;

        const kind = (i + b) % 5;
        if (kind === 0) {
          tryAdd(medShrubs, px, pz, 0.72, { sc: 0.78 + (i % 4) * 0.14, rot: a, ci: i + b });
        } else if (kind === 1) {
          tryAdd(lowShrubs, px, pz, 0.55, { sc: 0.8 + (i % 3) * 0.16, rot: a, ci: i + b });
        } else if (kind === 2) {
          tryAdd(fernList, px, pz, 0.44, { sc: 0.85 + (i % 4) * 0.14, rot: a, ci: i + b });
        } else if (kind === 3) {
          tryAdd(lavenderList, px, pz, 0.35, { sc: 0.9 + (i % 3) * 0.15, rot: a, ci: i + b });
        } else {
          // Small natural wildflower cluster
          const bandPalette = [roseList, marigoldList, tulipList, daisyList, lilyList];
          const flTarget = bandPalette[(i + b) % bandPalette.length];
          for (let sub = 0; sub < 3; sub++) {
            tryAdd(flTarget, px + Math.cos(sub * 2.1) * 0.32, pz + Math.sin(sub * 2.1) * 0.32, 0.22, {
              sc: 0.88 + sub * 0.12,
              rot: a + sub,
              ci: i + b + sub
            });
          }
        }
      }
    }

    // 2B. Lush Continuous Double-Row Roadside Flowers, Herbs & Bushes on BOTH Sides of EVERY Road across the ENTIRE Zoo!
    let roadFlowerIdx = 0;
    const flowerArrays = [roseList, marigoldList, tulipList, lavenderList, daisyList, lilyList];
    for (const route of PATH_ROUTES) {
      if (route.id === 'parking_walk') continue;
      const vecs = route.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
      const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
      const len = curve.getLength();
      const samples = Math.max(5, Math.floor(len / 2.2));
      const shoulder1 = route.width * 0.5 + 0.86; // Vibrant front flower border safely off curb!
      const shoulder2 = route.width * 0.5 + 1.44; // Second layered flower/fern/shrub border!

      for (let s = 0; s <= samples; s++) {
        const t = s / samples;
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t).normalize();
        const nx = -tan.z;
        const nz = tan.x;

        for (const side of [-1, 1]) {
          roadFlowerIdx++;
          const rx = pt.x + nx * side * shoulder1;
          const rz = pt.z + nz * side * shoulder1;

          // Front lush cluster of colorful natural blooms (roses, marigolds, tulips, lavender, daisies, lilies)
          const targetArr = flowerArrays[roadFlowerIdx % flowerArrays.length];
          for (let sub = 0; sub < 3; sub++) {
            const ang = sub * 2.09 + roadFlowerIdx * 0.7;
            const fx = rx + Math.cos(ang) * 0.24;
            const fz = rz + Math.sin(ang) * 0.24;
            tryAdd(
              sub === 2 ? flowerArrays[(roadFlowerIdx + 1) % flowerArrays.length] : targetArr,
              fx,
              fz,
              0.2,
              { sc: 0.92 + (sub % 3) * 0.13, rot: ang, ci: roadFlowerIdx + sub },
              0.46
            );
          }

          // Second layered border: alternating dense blooms, ferns & low shrubs
          const bx = pt.x + nx * side * shoulder2;
          const bz = pt.z + nz * side * shoulder2;
          if (roadFlowerIdx % 4 === 0) {
            tryAdd(lowShrubs, bx, bz, 0.48, { sc: 0.84, rot: roadFlowerIdx, ci: roadFlowerIdx }, 0.62);
          } else if (roadFlowerIdx % 4 === 2) {
            tryAdd(fernList, bx, bz, 0.38, { sc: 0.92, rot: roadFlowerIdx, ci: roadFlowerIdx }, 0.56);
          } else {
            const arr2 = flowerArrays[(roadFlowerIdx + 3) % flowerArrays.length];
            for (let sub = 0; sub < 2; sub++) {
              const ang = sub * Math.PI + roadFlowerIdx * 0.5;
              tryAdd(
                arr2,
                bx + Math.cos(ang) * 0.22,
                bz + Math.sin(ang) * 0.22,
                0.2,
                { sc: 0.96 + sub * 0.12, rot: ang, ci: roadFlowerIdx + sub + 1 },
                0.56
              );
            }
          }
        }
      }
    }

    // 3. Emit InstancedMeshes cleanly
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();

    if (mulchTransforms.length > 0) {
      const mInst = new THREE.InstancedMesh(mulchGeo, mulchMat, mulchTransforms.length);
      const bInst = new THREE.InstancedMesh(borderGeo, borderMat, mulchTransforms.length);
      mInst.receiveShadow = true;
      bInst.receiveShadow = true;
      mulchTransforms.forEach((m, idx) => {
        dummy.position.set(m.x, m.y, m.z);
        dummy.rotation.set(0, idx * 0.6, 0);
        dummy.scale.set(m.r, 1, m.r * 0.86);
        dummy.updateMatrix();
        mInst.setMatrixAt(idx, dummy.matrix);
        bInst.setMatrixAt(idx, dummy.matrix);
      });
      mInst.instanceMatrix.needsUpdate = true;
      bInst.instanceMatrix.needsUpdate = true;
      this.scene.add(mInst, bInst);
    }

    const shrubDepthMat = this.createWindDepthMaterial(leafTex, 0.42, 0.95, 0.06, { flutter: 0.032, cacheTag: 'shrub' });
    const fernDepthMat = this.createWindDepthMaterial(herbTex, 0.38, 0.58, 0.088, { flutter: 0.036, speed: 0.94, cacheTag: 'fern' });

    const emitShrubs = (geo, items, hues) => {
      if (items.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, shrubMat, items.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.customDepthMaterial = shrubDepthMat;
      items.forEach((it, idx) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.rot, 0);
        dummy.scale.set(it.sc, it.sc * (0.9 + (idx % 3) * 0.08), it.sc);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        c.set(hues[it.ci % hues.length]);
        inst.setColorAt(idx, c);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.scene.add(inst);
    };

    emitShrubs(mediumShrubGeo, medShrubs, ['#3d6e2d', '#4b8236', '#59903c', '#336226']);
    emitShrubs(lowShrubGeo, lowShrubs, ['#487e33', '#5a943d', '#3e712d', '#67a146']);

    const emitPairedFlowers = (geos, items, bloomPalette, foliagePalette, windSlot = 0, centerPalette = null) => {
      if (items.length === 0) return;
      const fInst = new THREE.InstancedMesh(geos.foliage, foliageMats[windSlot], items.length);
      const bInst = new THREE.InstancedMesh(geos.bloom, bloomMats[windSlot], items.length);
      const cInst = geos.center && centerPalette
        ? new THREE.InstancedMesh(geos.center, centerMat, items.length)
        : null;
      fInst.castShadow = false;
      bInst.castShadow = false;
      items.forEach((it, idx) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.rot, 0);
        dummy.scale.setScalar(it.sc);
        dummy.updateMatrix();
        fInst.setMatrixAt(idx, dummy.matrix);
        bInst.setMatrixAt(idx, dummy.matrix);

        c.set(foliagePalette[it.ci % foliagePalette.length]);
        fInst.setColorAt(idx, c);
        c.set(bloomPalette[it.ci % bloomPalette.length]);
        bInst.setColorAt(idx, c);

        if (cInst) {
          cInst.setMatrixAt(idx, dummy.matrix);
          c.set(centerPalette[it.ci % centerPalette.length]);
          cInst.setColorAt(idx, c);
        }
      });
      fInst.instanceMatrix.needsUpdate = true;
      bInst.instanceMatrix.needsUpdate = true;
      if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
      if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
      if (cInst) {
        cInst.instanceMatrix.needsUpdate = true;
        if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
        this.scene.add(fInst, bInst, cInst);
      } else {
        this.scene.add(fInst, bInst);
      }
    };

    // Refined natural horticultural palettes (zero plastic neon!)
    emitPairedFlowers(rose, roseList, ['#a62639', '#cc6b7c', '#d8826b', '#eee8dc', '#b84a5e'], ['#305926', '#3d6b2e'], 0);
    emitPairedFlowers(marigold, marigoldList, ['#d98e1e', '#cc5f1c', '#e0a932', '#c44d19'], ['#3a612c', '#477035'], 1);
    emitPairedFlowers(tulip, tulipList, ['#b8333a', '#e0bb46', '#7d4d9c', '#d97e3b', '#cf6e8a'], ['#3e6e31', '#4c7d3b'], 2);
    emitPairedFlowers(lavender, lavenderList, ['#7a68a6', '#8d7db8', '#685994', '#9789bf'], ['#5a7051', '#667d5c'], 1);
    emitPairedFlowers(daisy, daisyList, ['#f4f1ea', '#ede6d8', '#f5e6e8', '#ebe9e1'], ['#3d6b2c', '#497837'], 1, ['#d99f1e', '#c88d16']);
    emitPairedFlowers(lily, lilyList, ['#f2ede4', '#e8c2c7', '#edd5b8', '#e6d88a'], ['#335d28', '#406b32'], 2, ['#c97b1c', '#b56c18']);

    if (fernList.length > 0) {
      const fInst = new THREE.InstancedMesh(fernGeo, fernMat, fernList.length);
      fInst.castShadow = true;
      fInst.receiveShadow = true;
      fInst.customDepthMaterial = fernDepthMat;
      const fernPalette = ['#427d32', '#55913e', '#69a34c', '#376c2a'];
      fernList.forEach((it, idx) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.rot, 0);
        dummy.scale.setScalar(it.sc);
        dummy.updateMatrix();
        fInst.setMatrixAt(idx, dummy.matrix);
        c.set(fernPalette[it.ci % fernPalette.length]);
        fInst.setColorAt(idx, c);
      });
      fInst.instanceMatrix.needsUpdate = true;
      if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
      this.scene.add(fInst);
    }
  }

  buildRocksAndBoulders() {
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    // Slightly flatten & crag vertices deterministically
    const pos = rockGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = 0.82 + 0.25 * Math.sin(vx * 3.1 + vy * 2.7 + vz * 4.3);
      pos.setXYZ(i, vx * n, vy * 0.72 * n, vz * n);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: '#7e786e',
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true
    });

    const rockPlacements = [
      // Lion Pride Rock Formation!
      { x: 6, z: -34, sx: 5.5, sy: 3.8, sz: 4.2, ry: 0.3 },
      { x: 11, z: -35, sx: 4.2, sy: 2.6, sz: 3.4, ry: 1.1 },
      { x: 2, z: -32, sx: 3.0, sy: 2.0, sz: 2.8, ry: 2.0 },
      // Elephant boulders
      { x: 14, z: 54, sx: 2.6, sy: 1.7, sz: 2.2, ry: 0.5 },
      { x: -18, z: 50, sx: 2.2, sy: 1.4, sz: 2.0, ry: 1.4 },
      // Tiger waterfall / rocky outcrop
      { x: 71, z: -48, sx: 3.6, sy: 3.0, sz: 3.2, ry: 0.8 },
      { x: 66, z: -51, sx: 2.4, sy: 2.0, sz: 2.2, ry: 2.2 },
      // Lake shoreline boulders
      { x: -25, z: 12, sx: 1.9, sy: 1.1, sz: 1.6, ry: 0.4 },
      { x: -18, z: 21, sx: 1.5, sy: 0.9, sz: 1.4, ry: 1.7 },
      { x: 61, z: 84, sx: 2.2, sy: 1.2, sz: 1.8, ry: 0.9 },
      { x: 84, z: 76, sx: 2.4, sy: 1.4, sz: 2.0, ry: 1.3 },
      // Zebra & Deer natural rocks
      { x: -58, z: -44, sx: 2.3, sy: 1.4, sz: 1.9, ry: 0.6 },
      { x: -50, z: 28, sx: 1.8, sy: 1.1, sz: 1.6, ry: 1.8 }
    ];

    const inst = new THREE.InstancedMesh(rockGeo, rockMat, rockPlacements.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    rockPlacements.forEach((r, idx) => {
      const y = getTerrainHeight(r.x, r.z);
      dummy.position.set(r.x, y + r.sy * 0.35, r.z);
      dummy.rotation.set(0, r.ry, 0);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
  }

  update(dt) {
    this.windUniforms.uTime.value += Math.min(dt, 0.05);
  }
}

// Helper to merge simple non-indexed or indexed geometries cleanly (preserving position, normal, uv)
function mergeGeometriesSimple(geos) {
  let totalVerts = 0;
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    positions.set(p, offset * 3);
    normals.set(n, offset * 3);
    if (g.attributes.uv) {
      uvs.set(g.attributes.uv.array, offset * 2);
    }
    offset += g.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}
