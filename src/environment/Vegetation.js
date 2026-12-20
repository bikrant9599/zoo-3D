import * as THREE from 'three';
import {
  ENCLOSURE_SPECS,
  PATH_ROUTES,
  WATER_BODIES,
  ellipseDist,
  getTerrainHeight
} from '../zoo/ZooLayout.js';

// Point-to-segment distance helper to avoid placing trees/grass on paved walkways
function distToPath(x, z) {
  let minD = Infinity;
  for (const r of PATH_ROUTES) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const [ax, az] = r.points[i];
      const [bx, bz] = r.points[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
      const px = ax + dx * t;
      const pz = az + dz * t;
      const d = Math.hypot(x - px, z - pz) - r.width * 0.5;
      if (d < minD) minD = d;
    }
  }
  return minD;
}

function isInsideZooClearZone(x, z) {
  // Parking lot + entrance queue zone
  if (Math.abs(x) < 36 && z > -145 && z < -68) return true;
  // Food court & washroom plaza
  if (x > 30 && x < 76 && z > 48 && z < 75) return true;
  // Expansion sites
  if (Math.hypot(x - (-102), z - 54) < 24) return true;
  if (Math.hypot(x - 104, z - (-8)) < 24) return true;
  // Water bodies
  for (const w of WATER_BODIES) {
    if (ellipseDist(x, z, w.x, w.z, w.rx * 1.15, w.rz * 1.15) < 1) return true;
  }
  return false;
}

function isInsideAnyEnclosure(x, z) {
  for (const enc of ENCLOSURE_SPECS) {
    if (ellipseDist(x, z, enc.center.x, enc.center.z, enc.rx * 1.05, enc.rz * 1.05) < 1) {
      return enc;
    }
  }
  return null;
}

export class VegetationSystem {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.windUniforms = { uTime: { value: 0 } };

    this.buildInstancedGrass();
    this.buildForestAndParkTrees();
    this.buildRocksAndBoulders();
  }

  injectWindShader(material, heightScale = 1.0, strength = 0.25) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniforms.uTime;
      shader.vertexShader =
        `uniform float uWindTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float wMask = clamp(position.y / ${heightScale.toFixed(2)}, 0.0, 1.0);
          vec4 wPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float gust = sin(uWindTime * 1.8 + wPos.x * 0.08 + wPos.z * 0.07)
                     + 0.45 * cos(uWindTime * 3.1 + wPos.x * 0.19);
          transformed.x += gust * wMask * wMask * ${strength.toFixed(3)};
          transformed.z += gust * 0.45 * wMask * wMask * ${strength.toFixed(3)};
          `
        );
    };
  }

  buildInstancedGrass() {
    // Realistic multi-blade splayed grass tuft (no spiky cones!)
    const blades = [];
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI + (b % 2) * 0.28;
      const g = new THREE.PlaneGeometry(0.11, 0.38, 1, 2);
      g.translate(0, 0.19, 0);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const y = p.getY(v);
        const t = y / 0.38;
        // Taper tip to a natural point & arch gently outward
        p.setX(v, p.getX(v) * (1.0 - t * 0.85));
        p.setZ(v, t * t * 0.08);
      }
      g.rotateY(ang);
      g.rotateX(0.14);
      g.computeVertexNormals();
      blades.push(g);
    }
    const tuftGeo = mergeGeometriesSimple(blades);

    const grassMat = new THREE.MeshStandardMaterial({
      color: '#6b9440',
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    this.injectWindShader(grassMat, 0.4, 0.12);

    const maxCount = 12000;
    const inst = new THREE.InstancedMesh(tuftGeo, grassMat, maxCount);
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0;

    for (let i = 0; i < 32000 && placed < maxCount; i++) {
      const x = (Math.random() - 0.5) * 260;
      const z = -155 + Math.random() * 270;

      if (distToPath(x, z) < 1.65) continue;
      if (isInsideZooClearZone(x, z)) continue;
      // Keep Rabbit Viewing Deck & Queue clear of tall grass tufts
      if (x > 9 && x < 25 && z > -57 && z < -50) continue;

      const enc = isInsideAnyEnclosure(x, z);
      if (enc && enc.waterHole && ellipseDist(x, z, enc.waterHole.x, enc.waterHole.z, enc.waterHole.rx * 1.2, enc.waterHole.rz * 1.2) < 1) {
        continue;
      }

      const y = getTerrainHeight(x, z);
      if (y < -0.1) continue;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      const s = 0.72 + Math.random() * 0.65;
      dummy.scale.set(s, s * (0.85 + Math.random() * 0.4), s);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);

      if (enc && (enc.id === 'lion' || enc.id === 'zebra' || enc.id === 'giraffe')) {
        col.setHSL(0.14 + Math.random() * 0.05, 0.44, 0.36 + Math.random() * 0.14);
      } else {
        col.setHSL(0.24 + Math.random() * 0.06, 0.46, 0.30 + Math.random() * 0.16);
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
    // 1. Tall Pine Trees (dense surrounding forest like the reference image!)
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 4.2, 7);
    trunkGeo.translate(0, 2.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: this.textures.bark,
      color: '#6b5340',
      roughness: 0.92
    });

    // Multi-tiered pine foliage merged into one lightweight geometry
    const tier1 = new THREE.ConeGeometry(2.6, 5.0, 7);
    tier1.translate(0, 5.2, 0);
    const tier2 = new THREE.ConeGeometry(2.0, 4.4, 7);
    tier2.translate(0, 7.6, 0);
    const tier3 = new THREE.ConeGeometry(1.3, 3.6, 7);
    tier3.translate(0, 9.9, 0);
    const pineCrownGeo = mergeGeometriesSimple([tier1, tier2, tier3]);

    const pineMat = new THREE.MeshStandardMaterial({
      color: '#5a7f2d',
      roughness: 0.88,
      flatShading: true
    });
    this.injectWindShader(pineMat, 11.5, 0.28);

    const pineMatrices = [];
    const pineColors = [];
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();

    // Dense perimeter pine forest (especially back/left/right matching reference image)
    for (let i = 0; i < 620; i++) {
      const x = (Math.random() - 0.5) * 420;
      const z = -220 + Math.random() * 355;

      // Leave central zoo plateau open for exhibits; place trees on perimeter & wooded buffers
      const inCore = Math.abs(x) < 118 && z > -145 && z < 105;
      if (inCore) continue;
      // Don't block default front camera view corridor too tightly
      if (Math.abs(x) < 55 && z > 95 && z < 145) continue;

      const y = getTerrainHeight(x, z);
      if (y > 26) continue; // Keep upper golden mountain ridge bare & sunlit like reference image!

      const s = 0.85 + Math.random() * 0.75;
      dummy.position.set(x, y - 0.2, z);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.9 + Math.random() * 0.35), s);
      dummy.updateMatrix();
      pineMatrices.push(dummy.matrix.clone());

      c.setHSL(0.22 + Math.random() * 0.05, 0.48, 0.27 + Math.random() * 0.14);
      pineColors.push(c.clone());
    }

    // Add scenic pines inside Deer meadow & Tiger jungle & Zoo gardens
    const gardenSpots = [
      [-86, 28], [-88, 12], [-84, -8], [-86, -42], [-82, -62],
      [-52, -74], [-38, -74], [38, -74], [54, -74], [86, -58],
      [90, -28], [88, 36], [88, 66], [46, 94], [-52, 88],
      [-66, 12], [-44, 24], [52, -52], [72, -32]
    ];
    for (const [gx, gz] of gardenSpots) {
      const y = getTerrainHeight(gx, gz);
      const s = 0.85 + Math.random() * 0.35;
      dummy.position.set(gx, y, gz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      pineMatrices.push(dummy.matrix.clone());
      c.setHSL(0.24, 0.46, 0.32);
      pineColors.push(c.clone());
    }

    const pineTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineMatrices.length);
    const pineCrowns = new THREE.InstancedMesh(pineCrownGeo, pineMat, pineMatrices.length);
    pineTrunks.castShadow = true;
    pineCrowns.castShadow = true;
    pineCrowns.receiveShadow = true;

    pineMatrices.forEach((m, i) => {
      pineTrunks.setMatrixAt(i, m);
      pineCrowns.setMatrixAt(i, m);
      pineCrowns.setColorAt(i, pineColors[i]);
    });
    pineTrunks.instanceMatrix.needsUpdate = true;
    pineCrowns.instanceMatrix.needsUpdate = true;
    if (pineCrowns.instanceColor) pineCrowns.instanceColor.needsUpdate = true;
    this.scene.add(pineTrunks, pineCrowns);

    // 2. Natural Broadleaf Oak & Park Shade Trees (lush organic multi-cluster canopies!)
    this.buildBroadleafParkTrees();

    // 3. Savannah Acacia Trees (flat-top umbrella canopy for Giraffe, Zebra, Lion, Elephant!)
    this.buildAcaciaTrees();

    // 4. Ornamental Garden Shrubs, Flower Bushes & Lakeside Reeds
    this.buildGardenShrubs();
    this.buildLakesideReeds();
  }

  buildBroadleafParkTrees() {
    const oakSpots = [
      { x: -16, z: -66, s: 1.05 }, // Left of Entrance Plaza
      { x: 11, z: -66, s: 0.92 },  // Between Lodge & Rabbit Meadow
      { x: 40, z: -66, s: 1.15 },  // East of Rabbit Meadow
      { x: 11.2, z: -61.5, s: 0.88 }, // Shade tree beside Rabbit Meadow & Counter
      { x: -24, z: -58, s: 1.1 },  // North-West lawn
      { x: 4, z: 22, s: 1.05 },    // Lakeside shade
      { x: -36, z: -6, s: 1.0 },   // West central walkway shade
      { x: 42, z: 41, s: 1.12 },   // Food court entrance shade
      { x: 58, z: 72, s: 1.15 },   // South-east pond promenade
      { x: -28, z: -102, s: 1.18 },// Parking border west
      { x: 28, z: -102, s: 1.18 }  // Parking border east
    ];

    const barkMat = new THREE.MeshStandardMaterial({ map: this.textures.bark, color: '#5c4432', roughness: 0.93 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: '#3e722b', roughness: 0.86, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: '#4f8635', roughness: 0.84, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: '#61963c', roughness: 0.82, flatShading: true })
    ];

    const clusterGeo = new THREE.IcosahedronGeometry(1.5, 1);
    const cPos = clusterGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vy = cPos.getY(i);
      const vz = cPos.getZ(i);
      const n = 0.86 + 0.24 * Math.sin(vx * 2.3 + vy * 3.1 + vz * 2.7);
      cPos.setXYZ(i, vx * n, vy * 0.82 * n, vz * n);
    }
    clusterGeo.computeVertexNormals();

    oakSpots.forEach((t, idx) => {
      const grp = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 3.6, 8), barkMat);
      trunk.position.y = 1.8;
      trunk.rotation.z = ((idx % 3) - 1) * 0.05;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      grp.add(trunk);

      // Spreading boughs & 6 organic foliage clusters
      for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2 + idx * 0.7;
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 2.1, 6), barkMat);
        limb.position.set(Math.cos(ang) * 0.65, 3.55, Math.sin(ang) * 0.65);
        limb.rotation.z = -Math.cos(ang) * 0.55;
        limb.rotation.x = Math.sin(ang) * 0.55;
        limb.castShadow = true;
        grp.add(limb);

        const puff = new THREE.Mesh(clusterGeo, leafMats[(idx + b) % leafMats.length]);
        puff.position.set(Math.cos(ang) * 1.35, 4.35 + (b % 2) * 0.45, Math.sin(ang) * 1.35);
        puff.scale.set(0.95 + (b % 2) * 0.2, 0.82, 0.95);
        puff.castShadow = true;
        puff.receiveShadow = true;
        grp.add(puff);
      }

      const crownTop = new THREE.Mesh(clusterGeo, leafMats[1]);
      crownTop.position.set(0, 5.15, 0);
      crownTop.scale.set(1.22, 0.95, 1.22);
      crownTop.castShadow = true;
      crownTop.receiveShadow = true;
      grp.add(crownTop);

      grp.position.set(t.x, getTerrainHeight(t.x, t.z), t.z);
      grp.scale.setScalar(t.s);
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

    const barkMat = new THREE.MeshStandardMaterial({ map: this.textures.bark, color: '#5d4736', roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#5a7f34', roughness: 0.85, flatShading: true });

    for (const a of acaciaCoords) {
      const grp = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.45, 5.4, 8), barkMat);
      trunk.position.y = 2.7;
      trunk.rotation.z = (Math.random() - 0.5) * 0.14;
      trunk.castShadow = true;
      grp.add(trunk);

      // Forked branches
      for (let b = 0; b < 3; b++) {
        const ang = (b / 3) * Math.PI * 2 + 0.4;
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 2.8, 6), barkMat);
        br.position.set(Math.cos(ang) * 0.9, 5.4, Math.sin(ang) * 0.9);
        br.rotation.z = -Math.cos(ang) * 0.65;
        br.rotation.x = Math.sin(ang) * 0.65;
        br.castShadow = true;
        grp.add(br);

        // Flat umbrella canopy disk
        const canopy = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.4, 1.0, 9), leafMat);
        canopy.position.set(Math.cos(ang) * 1.9, 6.5 + (b % 2) * 0.35, Math.sin(ang) * 1.9);
        canopy.scale.set(1.15, 0.85, 1.0);
        canopy.castShadow = true;
        canopy.receiveShadow = true;
        grp.add(canopy);
      }

      const mainCanopy = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 2.0, 1.1, 10), leafMat);
      mainCanopy.position.y = 7.0;
      mainCanopy.castShadow = true;
      mainCanopy.receiveShadow = true;
      grp.add(mainCanopy);

      grp.position.set(a.x, getTerrainHeight(a.x, a.z), a.z);
      grp.scale.setScalar(a.s);
      this.scene.add(grp);
    }
  }

  buildGardenShrubs() {
    const shrubGeo = new THREE.DodecahedronGeometry(0.85, 1);
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#457632', roughness: 0.88, flatShading: true });
    this.injectWindShader(shrubMat, 1.2, 0.08);

    const flowerGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const flowerMat = new THREE.MeshStandardMaterial({ color: '#e65564', roughness: 0.7 });

    const spots = [
      [-10, -68], [10, -68], [-22, -55], [18, -46],
      [-26, 2], [-26, 24], [24, 2], [24, 24],
      [-37, 38], [34, 38], [34, 72], [58, 76], [82, 68],
      [1, 20], [-29, 2], [65, -30], [45, -58]
    ];

    const inst = new THREE.InstancedMesh(shrubGeo, shrubMat, spots.length * 3);
    inst.castShadow = true;
    inst.receiveShadow = true;
    const fInst = new THREE.InstancedMesh(flowerGeo, flowerMat, spots.length * 4);
    const dummy = new THREE.Object3D();
    const fCol = new THREE.Color();
    const palette = ['#e84a5f', '#f6b93b', '#e07be0', '#ff8c42'];

    let si = 0;
    let fi = 0;
    for (const [sx, sz] of spots) {
      for (let k = 0; k < 3; k++) {
        const px = sx + (Math.random() - 0.5) * 3.2;
        const pz = sz + (Math.random() - 0.5) * 3.2;
        const py = getTerrainHeight(px, pz);
        dummy.position.set(px, py + 0.45, pz);
        dummy.scale.set(0.8 + Math.random() * 0.6, 0.65 + Math.random() * 0.4, 0.8 + Math.random() * 0.6);
        dummy.rotation.y = Math.random() * Math.PI;
        dummy.updateMatrix();
        inst.setMatrixAt(si++, dummy.matrix);

        if (fi < spots.length * 4) {
          dummy.position.set(px + (Math.random() - 0.5) * 0.6, py + 0.85, pz + (Math.random() - 0.5) * 0.6);
          dummy.scale.setScalar(0.7 + Math.random() * 0.5);
          dummy.updateMatrix();
          fInst.setMatrixAt(fi, dummy.matrix);
          fCol.set(palette[fi % palette.length]);
          fInst.setColorAt(fi, fCol);
          fi++;
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    fInst.instanceMatrix.needsUpdate = true;
    if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
    this.scene.add(inst, fInst);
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
    this.windUniforms.uTime.value += dt;
  }
}

// Helper to merge simple non-indexed or indexed geometries without external import bloat
function mergeGeometriesSimple(geos) {
  let totalVerts = 0;
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    positions.set(p, offset * 3);
    normals.set(n, offset * 3);
    offset += g.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}
