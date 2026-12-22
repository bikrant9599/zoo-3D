// World-Position GPU Grayscale Mask & Smooth Zone Color Transition System
// Turns every locked expansion area (grass, ground, roads, trees, plants, flowers, ponds,
// benches, streetlights, tracks & buildings) crisp black-and-white with ZERO extra draw calls.
// When unlocked, smoothly sweeps 0.0 -> 1.0 over ~1.25s to restore full realistic colors!

export const ZONE_UNIFORMS = {
  uZoneWest: { value: 0.0 },
  uZoneCentral: { value: 0.0 },
  uZoneEast: { value: 0.0 },
  uZoneSouth: { value: 0.0 },
  uTrainTrackColor: { value: 0.0 } // 0 = locked grayscale railway, 1 = colored when Train 1 or 2 unlocked
};

// Pure JS match of the exact GLSL starter polygon & zone regions (zero mismatch between visuals & collision!)
export function isPointInStarterZone(x, z) {
  // Outer north parking, entrance forecourt, exit courtyard & entrance/exit roads
  if (z <= -75.5 && x >= -34.0 && x <= 58.0) return true;
  if (x < -12.5 || z > -45.5) return false;
  if (x <= 43.5) return true;
  // Tapered East boundary clear of Tiger fence (z=-50 -> 43.5, z=-62 -> 51.8, z=-75.5 -> 51.8)
  if (z <= -62.0) return x <= 51.8;
  if (z <= -50.0) {
    const maxAllowed = 43.5 + ((-50.0 - z) / 12.0) * (51.8 - 43.5);
    return x <= maxAllowed;
  }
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

const ZONE_GLSL_FRAG_DECL = `
varying vec3 vZooWorldPos;
uniform float uZoneWest;
uniform float uZoneCentral;
uniform float uZoneEast;
uniform float uZoneSouth;
`;

const ZONE_GLSL_FRAG_BODY = `
{
  vec2 _zp = vZooWorldPos.xz;
  float _cf = 0.0;

  // 1. Starter Zone (Entrance, Exit, Parking, Rabbit Meadow & Gift Shop — ALWAYS full color!)
  float _eastEdge = (_zp.y <= -62.0) ? 51.8 : ((_zp.y <= -50.0) ? (43.5 + ((-50.0 - _zp.y) / 12.0) * 8.3) : 43.5);
  float _inStarterMain = smoothstep(-14.2, -12.2, _zp.x) * (1.0 - smoothstep(_eastEdge - 0.5, _eastEdge + 1.5, _zp.x)) * (1.0 - smoothstep(-46.5, -44.2, _zp.y));
  float _inNorthApron = (1.0 - smoothstep(-76.2, -74.5, _zp.y)) * smoothstep(-36.0, -32.0, _zp.x) * (1.0 - smoothstep(56.0, 60.0, _zp.x));
  _cf = max(_inStarterMain, _inNorthApron);

  // 2. Expansion Zones with soft 2m feather so transitions look cinematic!
  float _isEast = smoothstep(87.5, 90.5, _zp.x);
  float _isSouth = (1.0 - _isEast) * smoothstep(99.2, 102.2, _zp.y);
  float _isWest = (1.0 - _isEast) * (1.0 - _isSouth) * (1.0 - smoothstep(-14.0, -11.0, _zp.x));
  float _isCentral = (1.0 - _isEast) * (1.0 - _isSouth) * (1.0 - _isWest);

  float _zoneVal = _isWest * uZoneWest + _isCentral * uZoneCentral + _isEast * uZoneEast + _isSouth * uZoneSouth;
  _cf = clamp(max(_cf, _zoneVal), 0.0, 1.0);

  float _zLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(vec3(mix(0.08, 0.86, _zLum)), diffuseColor.rgb, _cf);
}
`;

// Injects world-position zone grayscale into Three.js MeshStandardMaterial / MeshBasicMaterial
// Safely chains any existing onBeforeCompile (e.g., wind sway shaders) and customProgramCacheKey!
export function applyWorldZoneGrayscale(mat, cacheTag = 'zmask_v1') {
  if (!mat || typeof mat.onBeforeCompile !== 'function') return mat;
  if (mat.userData && mat.userData._zooZoneShaderApplied) return mat;
  if (mat.userData) mat.userData._zooZoneShaderApplied = true;
  const prevCompile = mat.onBeforeCompile;
  const prevKeyFn = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => `${prevKeyFn ? prevKeyFn() : ''}|zoo_${cacheTag}_${mat.type}`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uZoneWest = ZONE_UNIFORMS.uZoneWest;
    shader.uniforms.uZoneCentral = ZONE_UNIFORMS.uZoneCentral;
    shader.uniforms.uZoneEast = ZONE_UNIFORMS.uZoneEast;
    shader.uniforms.uZoneSouth = ZONE_UNIFORMS.uZoneSouth;

    if (!shader.vertexShader.includes('vZooWorldPos')) {
      shader.vertexShader = ZONE_GLSL_VERT_DECL + shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\n${ZONE_GLSL_VERT_BODY}`
      );
    }
    if (!shader.fragmentShader.includes('uZoneWest')) {
      shader.fragmentShader = ZONE_GLSL_FRAG_DECL + shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>\n{
          vec3 _raw = gl_FragColor.rgb;
          vec2 _zp = vZooWorldPos.xz;
          float _eastEdge = (_zp.y <= -62.0) ? 51.8 : ((_zp.y <= -50.0) ? (43.5 + ((-50.0 - _zp.y) / 12.0) * 8.3) : 43.5);
          float _inStarterMain = smoothstep(-14.2, -12.2, _zp.x) * (1.0 - smoothstep(_eastEdge - 0.5, _eastEdge + 1.5, _zp.x)) * (1.0 - smoothstep(-46.5, -44.2, _zp.y));
          float _inNorthApron = (1.0 - smoothstep(-76.2, -74.5, _zp.y)) * smoothstep(-36.0, -32.0, _zp.x) * (1.0 - smoothstep(56.0, 60.0, _zp.x));
          float _isEast = smoothstep(87.5, 90.5, _zp.x);
          float _isSouth = (1.0 - _isEast) * smoothstep(99.2, 102.2, _zp.y);
          float _isWest = (1.0 - _isEast) * (1.0 - _isSouth) * (1.0 - smoothstep(-14.0, -11.0, _zp.x));
          float _isCentral = (1.0 - _isEast) * (1.0 - _isSouth) * (1.0 - _isWest);
          float _zoneVal = _isWest * uZoneWest + _isCentral * uZoneCentral + _isEast * uZoneEast + _isSouth * uZoneSouth;
          float _cf = clamp(max(max(_inStarterMain, _inNorthApron), _zoneVal), 0.0, 1.0);
          float _zLum = dot(_raw, vec3(0.299, 0.587, 0.114));
          gl_FragColor.rgb = mix(vec3(mix(0.06, 0.84, _zLum)), _raw, _cf);
        }`
      );
    }
  };
  mat.needsUpdate = true;
  return mat;
}

// Smoothly animates zone grayscale -> full color transitions (1.25s easing!)
export function updateZoneColorTransitions(dt, worldState, instant = false) {
  const rate = instant ? 100 : dt * 0.85;
  const targets = [
    ['uZoneWest', worldState.isZoneUnlocked('west_expansion') ? 1 : 0],
    ['uZoneCentral', worldState.isZoneUnlocked('central_expansion') ? 1 : 0],
    ['uZoneEast', worldState.isZoneUnlocked('east_expansion') ? 1 : 0],
    ['uZoneSouth', worldState.isZoneUnlocked('south_expansion') ? 1 : 0],
    ['uTrainTrackColor', (worldState.isTrainUnlocked('train_1') || worldState.isTrainUnlocked('train_2')) ? 1 : 0]
  ];
  for (const [key, tgt] of targets) {
    const u = ZONE_UNIFORMS[key];
    if (instant) {
      u.value = tgt;
    } else if (u.value < tgt) {
      u.value = Math.min(tgt, u.value + rate);
    } else if (u.value > tgt) {
      u.value = Math.max(tgt, u.value - rate);
    }
  }
}

// Keep unused constant clean for optional future direct diffuse patching
export { ZONE_GLSL_FRAG_BODY };
