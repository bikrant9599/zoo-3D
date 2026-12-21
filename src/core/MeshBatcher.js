import * as THREE from 'three';

// Lightweight Static Mesh Batcher:
// Merges thousands of non-dynamic meshes sharing the same material + shadow flags into single draw calls!
// Preserves exact world transforms, materials, textures, transparency, alphaTest, and shadow settings.

function hasDynamicAncestorOrFlag(obj, root, dynamicSet) {
  let curr = obj;
  while (curr && curr !== root) {
    if (curr.userData?.dynamic) return true;
    if (dynamicSet && dynamicSet.has(curr)) return true;
    curr = curr.parent;
  }
  return false;
}

function mergeNormalizedGeos(entries) {
  // Check whether all entries share UVs
  const useUV = entries.every((e) => Boolean(e.geo.attributes.uv));
  let totalVerts = 0;
  for (let i = 0; i < entries.length; i++) {
    totalVerts += entries[i].geo.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = useUV ? new Float32Array(totalVerts * 2) : null;

  let offset = 0;
  for (let i = 0; i < entries.length; i++) {
    const g = entries[i].geo;
    const pArr = g.attributes.position.array;
    const nArr = g.attributes.normal.array;
    const count = g.attributes.position.count;
    pos.set(pArr, offset * 3);
    norm.set(nArr, offset * 3);
    if (useUV && uv) {
      uv.set(g.attributes.uv.array, offset * 2);
    }
    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  if (useUV && uv) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  return merged;
}

export function batchStaticMeshes(root, { dynamicSet = null, minGroupSize = 2 } = {}) {
  if (!root) return { mergedFrom: 0, mergedInto: 0 };
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const buckets = new Map(); // key -> { mat, castShadow, receiveShadow, items: [] }

  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
    if (Array.isArray(obj.material)) return;
    if (!obj.geometry || !obj.geometry.attributes?.position) return;
    if (!obj.visible) return;
    if (hasDynamicAncestorOrFlag(obj, root, dynamicSet)) return;
    if (obj.userData?.clickType) return;

    const mat = obj.material;
    const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        mat,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        items: []
      };
      buckets.set(key, bucket);
    }
    bucket.items.push(obj);
  });

  let mergedFrom = 0;
  let mergedInto = 0;
  const batchedGroup = new THREE.Group();
  batchedGroup.name = `${root.name || 'static'}_batched`;

  for (const bucket of buckets.values()) {
    if (bucket.items.length < minGroupSize) continue;

    const entries = [];
    for (let i = 0; i < bucket.items.length; i++) {
      const m = bucket.items[i];
      const baseGeo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      relMat.multiplyMatrices(rootInv, m.matrixWorld);
      baseGeo.applyMatrix4(relMat);
      if (!baseGeo.attributes.normal) {
        baseGeo.computeVertexNormals();
      }
      entries.push({ geo: baseGeo, mesh: m });
    }

    const mergedGeo = mergeNormalizedGeos(entries);
    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.mat);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    batchedGroup.add(mergedMesh);

    // Detach original tiny meshes from their parents cleanly
    for (let i = 0; i < bucket.items.length; i++) {
      const m = bucket.items[i];
      if (m.parent) m.parent.remove(m);
    }

    mergedFrom += bucket.items.length;
    mergedInto += 1;
  }

  if (batchedGroup.children.length > 0) {
    root.add(batchedGroup);
  }
  return { mergedFrom, mergedInto };
}
