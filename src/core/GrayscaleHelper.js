// True per-entity 3D Grayscale (Black & White) Material Swapper
// Converts only locked enclosures, viewing booths, aquariums & shops into crisp grayscale
// without any screen overlay, preserving textures, alphaTest, bump maps, transparency & shadows.

const _grayCache = new WeakMap();

function toLuminanceColor(color) {
  if (!color) return;
  const lum = 0.299 * color.r + 0.587 * color.g + 0.114 * color.b;
  // Slightly soften midtones so locked structures read distinctly as black & white stone/film
  const tone = Math.min(1, lum * 0.88 + 0.04);
  color.setRGB(tone, tone, tone);
}

export function getGrayscaleMaterial(origMat) {
  if (!origMat || typeof origMat.clone !== 'function') return origMat;
  if (_grayCache.has(origMat)) return _grayCache.get(origMat);

  const g = origMat.clone();
  toLuminanceColor(g.color);
  if (g.emissive) {
    const elum = (0.299 * g.emissive.r + 0.587 * g.emissive.g + 0.114 * g.emissive.b) * 0.4;
    g.emissive.setRGB(elum, elum, elum);
  }
  if (typeof g.roughness === 'number') {
    g.roughness = Math.max(g.roughness, 0.72);
  }

  if (g.map && typeof g.onBeforeCompile === 'function') {
    g.customProgramCacheKey = () => 'zoo_gray_lum_v1';
    g.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float _zGray = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = vec3(mix(0.08, 0.88, _zGray));`
      );
    };
  }

  g.needsUpdate = true;
  _grayCache.set(origMat, g);
  return g;
}

export function setGroupGrayscale(group, locked) {
  if (!group) return;
  group.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.userData?.noGrayscale) return;

    if (locked) {
      if (!obj.userData._origMat) {
        obj.userData._origMat = obj.material;
      }
      if (Array.isArray(obj.userData._origMat)) {
        obj.material = obj.userData._origMat.map((m) => getGrayscaleMaterial(m));
      } else {
        obj.material = getGrayscaleMaterial(obj.userData._origMat);
      }
    } else if (obj.userData._origMat) {
      obj.material = obj.userData._origMat;
    }
  });
}
