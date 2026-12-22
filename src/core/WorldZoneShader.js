import * as THREE from 'three';
import { ENCLOSURE_SPECS } from '../zoo/ZooLayout.js';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';
import { TRAIN_STATIONS } from '../zoo/TrainLayout.js';

// Per-Attraction Tight Color Halo Shader System!
// - NO big colored zone rectangles washing color across all the grass.
// - ONLY Entrance/Exit/Rabbit/Gift Shop start colored in a tight perimeter.
// - When the player unlocks a shop or enclosure, ONLY that exact shop/cage and a tight
//   halo around it smoothly fade from black-and-white -> full realistic color!

export const MAX_REVEAL_DISCS = 60;

// Ordered list of all 45 enclosures + 10 shops + 2 train stations = 57 reveal discs
export const REVEAL_ENTRIES = [];
for (const enc of ENCLOSURE_SPECS) {
  REVEAL_ENTRIES.push({
    key: `enc:${enc.id}`,
    kind: 'enclosure',
    id: enc.id,
    x: enc.center.x,
    z: enc.center.z,
    radius: Math.max(enc.rx, enc.rz) + 7.5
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
    radius: 13.5
  });
}

const _discArray = [];
for (let i = 0; i < MAX_REVEAL_DISCS; i++) {
  const e = REVEAL_ENTRIES[i];
  _discArray.push(e ? new THREE.Vector4(e.x, e.z, e.radius, 0.0) : new THREE.Vector4(0, 0, 1, 0));
}

export const ZONE_UNIFORMS = {
  uRevealDiscs: { value: _discArray },
  uRevealCount: { value: Math.min(REVEAL_ENTRIES.length, MAX_REVEAL_DISCS) },
  // Legacy compat refs kept harmlessly in case any module inspects them
  uZoneWest: { value: 0.0 },
  uZoneCentral: { value: 0.0 },
  uZoneEast: { value: 0.0 },
  uZoneSouth: { value: 0.0 }
};

// Pure JS match of the tight starter core (Main Entrance + Parking + Exit Courtyard + Gift Shop/Rabbit walkway)
export function isPointInStarterZone(x, z) {
  // Entrance lodge, queue, parking & immediate forecourt
  if (x >= -34.0 && x <= 34.0 && z >= -142.0 && z <= -70.0) return true;
  // Separate Exit Gate courtyard & walkway
  if (x >= 38.0 && x <= 53.5 && z >= -96.0 && z <= -70.0) return true;
  // Tight concourse linking Entrance -> Gift Shop -> Rabbit -> Exit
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
float _zooColorFactor(vec2 _zp) {
  // 1. Tight Starter Core: Entrance + Parking + Exit Gate + connecting plaza strip (NOT the whole map!)
  float _inEntry = smoothstep(-35.0, -31.0, _zp.x) * (1.0 - smoothstep(31.0, 35.0, _zp.x)) * (1.0 - smoothstep(-71.5, -67.5, _zp.y));
  float _inExit = smoothstep(36.5, 39.5, _zp.x) * (1.0 - smoothstep(52.0, 55.0, _zp.x)) * smoothstep(-97.0, -94.0, _zp.y) * (1.0 - smoothstep(-71.5, -68.5, _zp.y));
  float _inStrip = smoothstep(-5.5, -2.5, _zp.x) * (1.0 - smoothstep(46.0, 49.0, _zp.x)) * smoothstep(-74.0, -71.0, _zp.y) * (1.0 - smoothstep(-51.5, -48.5, _zp.y));
  float _cf = max(max(_inEntry, _inExit), _inStrip);

  // 2. Per-attraction tight circular halos — ONLY unlocked shops, enclosures & stations bloom color!
  for (int i = 0; i < ${MAX_REVEAL_DISCS}; i++) {
    vec4 _d = uRevealDiscs[i];
    if (_d.w < 0.002) continue;
    float _dist = length(_zp - _d.xy);
    float _m = smoothstep(_d.z, max(0.5, _d.z - 2.8), _dist) * _d.w;
    _cf = max(_cf, _m);
  }
  return clamp(_cf, 0.0, 1.0);
}
`;

// Injects per-attraction tight grayscale halo shader into MeshStandardMaterial / MeshBasicMaterial
// Safely chains any existing onBeforeCompile (e.g., wind sway shaders) and customProgramCacheKey!
export function applyWorldZoneGrayscale(mat, cacheTag = 'zdisc_v2') {
  if (!mat || typeof mat.onBeforeCompile !== 'function') return mat;
  if (mat.userData && mat.userData._zooZoneShaderApplied) return mat;
  if (mat.userData) mat.userData._zooZoneShaderApplied = true;
  const prevCompile = mat.onBeforeCompile;
  const prevKeyFn = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => `${prevKeyFn ? prevKeyFn() : ''}|zoo_${cacheTag}_${mat.type}`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uRevealDiscs = ZONE_UNIFORMS.uRevealDiscs;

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

// Smoothly animates each unlocked shop / enclosure / station halo independently (0.0 -> 1.0 over ~1.15s)!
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
    if (instant) {
      d.w = target;
    } else if (d.w < target) {
      d.w = Math.min(target, d.w + rate);
    } else if (d.w > target) {
      d.w = Math.max(target, d.w - rate);
    }
  }
}
