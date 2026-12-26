import * as THREE from 'three';
import { ENCLOSURE_SPECS, ZOO_WALL_BOUNDS } from '../zoo/ZooLayout.js';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';
import { TRAIN_STATIONS } from '../zoo/TrainLayout.js';
import { TIER_1_FENCE_Z } from '../data/ProgressionConfig.js';

// Per-Attraction Tight Color Halos + Paired North-Bay Section Reveals!
// - Individual unlocked shop/enclosure smoothly blooms color around itself & its viewing counter/queue.
// - Once ALL enclosures/shops inside a North Tier bay are unlocked (e.g. BOTH Kangaroo + Fox!),
//   their ENTIRE section bay (grass corners, trees, railway curve, viewing avenue, wall edge)
//   smoothly washes into full vibrant realistic color, stopping crisp at the straight fence & locked neighbors!

export const MAX_REVEAL_DISCS = 60;

// 7 Clean North-Tier Section Bays (west -> east, all strictly north of TIER_1_FENCE_Z = -7.6!)
export const NORTH_SECTION_BAYS = [
  { id: 'bay_far_west', minX: -176.5, maxX: -124.0, requires: { enc: ['kangaroo', 'fox'], shop: [] } },
  { id: 'bay_mid_west', minX: -124.0, maxX: -84.0, requires: { enc: ['gorilla', 'hippo'], shop: [] } },
  { id: 'bay_inner_west', minX: -84.0, maxX: -22.0, requires: { enc: ['zebra', 'monkey'], shop: [] } },
  { id: 'bay_center', minX: -22.0, maxX: 43.0, requires: { enc: ['rabbit', 'lion'], shop: ['gift_shop', 'coffee_shop'] } },
  { id: 'bay_mid_east', minX: 43.0, maxX: 92.0, requires: { enc: ['tiger'], shop: [] } },
  { id: 'bay_far_east_in', minX: 92.0, maxX: 130.0, requires: { enc: ['crocodile', 'alligator'], shop: [] } },
  { id: 'bay_far_east_out', minX: 130.0, maxX: 176.5, requires: { enc: ['tortoise', 'iguana'], shop: [] } }
];

// Ordered list of all 45 enclosures + 10 shops + 2 train stations = 57 reveal discs
export const REVEAL_ENTRIES = [];
for (const enc of ENCLOSURE_SPECS) {
  // Nudge center gently toward the viewing counter booth so booth + queue + deck are always colored too!
  let cx = enc.center.x;
  let cz = enc.center.z;
  if (enc.viewingCounter?.boothPos) {
    const dx = enc.viewingCounter.boothPos.x - cx;
    const dz = enc.viewingCounter.boothPos.z - cz;
    const dl = Math.hypot(dx, dz) || 1;
    const shift = Math.min(3.5, dl * 0.25);
    cx += (dx / dl) * shift;
    cz += (dz / dl) * shift;
  }
  REVEAL_ENTRIES.push({
    key: `enc:${enc.id}`,
    kind: 'enclosure',
    id: enc.id,
    x: cx,
    z: cz,
    radius: Math.max(enc.rx, enc.rz) + 10.5
  });
}
for (const shop of SHOP_SPECS) {
  REVEAL_ENTRIES.push({
    key: `shop:${shop.id}`,
    kind: 'shop',
    id: shop.id,
    x: shop.center.x,
    z: shop.center.z,
    radius: Math.max(shop.w, shop.d) * 0.5 + 10.5
  });
}
for (const st of TRAIN_STATIONS) {
  REVEAL_ENTRIES.push({
    key: `train:${st.id === 'east_station' ? 'train_2' : 'train_1'}`,
    kind: 'train',
    id: st.id === 'east_station' ? 'train_2' : 'train_1',
    x: st.platformCenter.x,
    z: st.platformCenter.z,
    radius: 14.5
  });
}

const _discArray = [];
for (let i = 0; i < MAX_REVEAL_DISCS; i++) {
  const e = REVEAL_ENTRIES[i];
  _discArray.push(e ? new THREE.Vector4(e.x, e.z, e.radius, 0.0) : new THREE.Vector4(0, 0, 1, 0));
}

const _bayArray = NORTH_SECTION_BAYS.map((b) => new THREE.Vector4(b.minX, b.maxX, -76.5, 0.0));

export const ZONE_UNIFORMS = {
  uRevealDiscs: { value: _discArray },
  uNorthBays: { value: _bayArray },
  uTier1Done: { value: 0.0 },
  uRevealCount: { value: Math.min(REVEAL_ENTRIES.length, MAX_REVEAL_DISCS) },
  uZoneWest: { value: 0.0 },
  uZoneCentral: { value: 0.0 },
  uZoneEast: { value: 0.0 },
  uZoneSouth: { value: 0.0 }
};

export function isPointInStarterZone(x, z) {
  if (x >= -34.0 && x <= 34.0 && z >= -142.0 && z <= -70.0) return true;
  if (x >= 38.0 && x <= 53.5 && z >= -96.0 && z <= -70.0) return true;
  if (x >= -4.5 && x <= 48.0 && z >= -74.0 && z <= -50.0) return true;
  return false;
}

export function getZoneIdForPoint(x, z) {
  if (isPointInStarterZone(x, z)) return 'starter_zone';
  if (x > 89.0) return 'east_expansion';
  if (z >= 100.8) return 'south_expansion';
  if (x < -12.5) return 'west_expansion';
  return 'central_expansion';
}

const ZONE_GLSL_VERT_DECL = `
varying vec3 vZooWorldPos;
`;

const ZONE_GLSL_VERT_BODY = `
{
  vec4 _zwPos = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    _zwPos = instanceMatrix * _zwPos;
  #endif
  _zwPos = modelMatrix * _zwPos;
  vZooWorldPos = _zwPos.xyz;
}
`;

export const REVEAL_GLSL_FUNC = `
uniform vec4 uRevealDiscs[${MAX_REVEAL_DISCS}];
uniform vec4 uNorthBays[${NORTH_SECTION_BAYS.length}];
uniform float uTier1Done;
float _zooColorFactor(vec2 _zp) {
  // 1. Everything OUTSIDE the 4-sided zoo perimeter wall (parking, entrance/exit, outer grass, trees, hills & mountains)
  //    renders in FULL natural color — stopping crisp at the wall exterior with ZERO leak inside the locked zoo!
  float _outNorth = 1.0 - smoothstep(${(ZOO_WALL_BOUNDS.minZ - 1.2).toFixed(2)}, ${(ZOO_WALL_BOUNDS.minZ - 0.1).toFixed(2)}, _zp.y);
  float _outWest  = 1.0 - smoothstep(${(ZOO_WALL_BOUNDS.minX - 1.2).toFixed(2)}, ${(ZOO_WALL_BOUNDS.minX - 0.1).toFixed(2)}, _zp.x);
  float _outEast  = smoothstep(${(ZOO_WALL_BOUNDS.maxX + 0.1).toFixed(2)}, ${(ZOO_WALL_BOUNDS.maxX + 1.2).toFixed(2)}, _zp.x);
  float _outSouth = smoothstep(${(ZOO_WALL_BOUNDS.maxZ + 0.1).toFixed(2)}, ${(ZOO_WALL_BOUNDS.maxZ + 1.2).toFixed(2)}, _zp.y);
  float _outsideZoo = max(max(_outNorth, _outWest), max(_outEast, _outSouth));

  // 1B. Tight Starter Core inside the gate: Entrance + Exit + connecting Rabbit/Gift Shop strip
  float _inEntry = smoothstep(-35.0, -31.0, _zp.x) * (1.0 - smoothstep(31.0, 35.0, _zp.x)) * (1.0 - smoothstep(-71.5, -67.5, _zp.y));
  float _inExit = smoothstep(36.5, 39.5, _zp.x) * (1.0 - smoothstep(52.0, 55.0, _zp.x)) * smoothstep(-97.0, -94.0, _zp.y) * (1.0 - smoothstep(-71.5, -68.5, _zp.y));
  float _inStrip = smoothstep(-5.5, -2.5, _zp.x) * (1.0 - smoothstep(46.0, 49.0, _zp.x)) * smoothstep(-74.0, -71.0, _zp.y) * (1.0 - smoothstep(-51.5, -48.5, _zp.y));
  float _cf = max(max(_outsideZoo, _inEntry), max(_inExit, _inStrip));

  // 2. Full North-Tier Section Bays — when ALL enclosures/shops in a bay are unlocked (e.g. Kangaroo + Fox!),
  //    the ENTIRE bay (corners, trees, wall edge, tracks, avenue) turns full realistic color!
  float _northMask = 1.0 - smoothstep(${(TIER_1_FENCE_Z - 1.2).toFixed(2)}, ${(TIER_1_FENCE_Z + 0.6).toFixed(2)}, _zp.y);
  for (int b = 0; b < ${NORTH_SECTION_BAYS.length}; b++) {
    vec4 _by = uNorthBays[b];
    if (_by.w < 0.002) continue;
    float _bx = smoothstep(_by.x - 1.5, _by.x + 1.5, _zp.x) * (1.0 - smoothstep(_by.y - 1.5, _by.y + 1.5, _zp.x));
    float _bz = smoothstep(_by.z - 1.5, _by.z + 1.5, _zp.y) * _northMask;
    _cf = max(_cf, _bx * _bz * _by.w);
  }

  // 3. Per-attraction tight circular halos for individual unlocks!
  float _discAllow = mix(_northMask, 1.0, uTier1Done);
  for (int i = 0; i < ${MAX_REVEAL_DISCS}; i++) {
    vec4 _d = uRevealDiscs[i];
    if (_d.w < 0.002) continue;
    float _dist = length(_zp - _d.xy);
    float _m = smoothstep(_d.z, max(0.5, _d.z - 2.8), _dist) * _d.w;
    if (_d.y < ${TIER_1_FENCE_Z.toFixed(2)}) _m *= _discAllow;
    _cf = max(_cf, _m);
  }
  return clamp(_cf, 0.0, 1.0);
}
`;

export function applyWorldZoneGrayscale(mat, cacheTag = 'zbay_v3') {
  if (!mat || typeof mat.onBeforeCompile !== 'function') return mat;
  if (mat.userData && mat.userData._zooZoneShaderApplied) return mat;
  if (mat.userData) mat.userData._zooZoneShaderApplied = true;
  const prevCompile = mat.onBeforeCompile;
  const prevKeyFn = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => `${prevKeyFn ? prevKeyFn() : ''}|zoo_${cacheTag}_${mat.type}`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uRevealDiscs = ZONE_UNIFORMS.uRevealDiscs;
    shader.uniforms.uNorthBays = ZONE_UNIFORMS.uNorthBays;
    shader.uniforms.uTier1Done = ZONE_UNIFORMS.uTier1Done;

    if (!shader.vertexShader.includes('vZooWorldPos')) {
      shader.vertexShader = ZONE_GLSL_VERT_DECL + shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\n${ZONE_GLSL_VERT_BODY}`
      );
    }
    if (!shader.fragmentShader.includes('uRevealDiscs')) {
      shader.fragmentShader = `varying vec3 vZooWorldPos;\n${REVEAL_GLSL_FUNC}\n` + shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>\n{
          vec3 _raw = gl_FragColor.rgb;
          float _cf = _zooColorFactor(vZooWorldPos.xz);
          float _zLum = dot(_raw, vec3(0.299, 0.587, 0.114));
          gl_FragColor.rgb = mix(vec3(mix(0.06, 0.84, _zLum)), _raw, _cf);
        }`
      );
    }
  };
  mat.needsUpdate = true;
  return mat;
}

export function isNorthBayComplete(bay, worldState) {
  for (const id of bay.requires.enc) {
    if (!worldState.isEnclosureUnlocked(id)) return false;
  }
  for (const id of bay.requires.shop) {
    if (!worldState.isShopUnlocked(id)) return false;
  }
  return true;
}

// Smoothly animates each unlocked shop/enclosure halo AND completed North-Tier section bay!
export function updateZoneColorTransitions(dt, worldState, instant = false) {
  const rate = instant ? 100 : dt * 0.9;
  const discs = ZONE_UNIFORMS.uRevealDiscs.value;
  for (let i = 0; i < REVEAL_ENTRIES.length && i < MAX_REVEAL_DISCS; i++) {
    const e = REVEAL_ENTRIES[i];
    let target = 0;
    if (e.kind === 'enclosure') target = worldState.isEnclosureUnlocked(e.id) ? 1 : 0;
    else if (e.kind === 'shop') target = worldState.isShopUnlocked(e.id) ? 1 : 0;
    else if (e.kind === 'train') target = worldState.isTrainUnlocked(e.id) ? 1 : 0;

    const d = discs[i];
    if (instant) d.w = target;
    else if (d.w < target) d.w = Math.min(target, d.w + rate);
    else if (d.w > target) d.w = Math.max(target, d.w - rate);
  }

  const bays = ZONE_UNIFORMS.uNorthBays.value;
  for (let b = 0; b < NORTH_SECTION_BAYS.length; b++) {
    const target = isNorthBayComplete(NORTH_SECTION_BAYS[b], worldState) ? 1 : 0;
    const v = bays[b];
    if (instant) v.w = target;
    else if (v.w < target) v.w = Math.min(target, v.w + rate);
    else if (v.w > target) v.w = Math.max(target, v.w - rate);
  }

  const t1Target = worldState.isTier1Complete() ? 1 : 0;
  if (instant) ZONE_UNIFORMS.uTier1Done.value = t1Target;
  else if (ZONE_UNIFORMS.uTier1Done.value < t1Target) ZONE_UNIFORMS.uTier1Done.value = Math.min(t1Target, ZONE_UNIFORMS.uTier1Done.value + rate);
  else ZONE_UNIFORMS.uTier1Done.value = t1Target;
}
