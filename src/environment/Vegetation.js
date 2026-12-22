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

    const maxCount = 7500;
    const inst = new THREE.InstancedMesh(tuftGeo, grassMat, maxCount);
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0;

    for (let i = 0; i < 20000 && placed < maxCount; i++) {
      const x = (Math.random() - 0.5) * 260;
      const z = -155 + Math.random() * 270;

      // Wide margin off ALL curved roads, curbs & plazas so zero grass ever pokes through pavement!
      if (distToPath(x, z) < 1.95) continue;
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
    for (let i = 0; i < 280; i++) {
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

    // Add scenic pines inside Deer meadow & Tiger jungle & Zoo gardens (synced to ZooLayout.PINE_GARDEN_SPOTS)
    for (const [gx, gz] of PINE_GARDEN_SPOTS) {
      if (distToTrainTrack(gx, gz) < 3.0 || isNearTrainStation(gx, gz, 0.8)) continue;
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

    // 4. Realistic Landscaping: Leafy Shrubs, Roses, Marigolds, Tulips, Herbs & Lakeside Reeds
    this.buildLandscaping();
    this.buildLakesideReeds();
  }

  buildBroadleafParkTrees() {
    const oakSpots = OAK_TREE_SPOTS;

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

    const rose = makeRoseGeos();
    const marigold = makeMarigoldGeos();
    const tulip = makeTulipGeos();
    const fernGeo = makeFernGeo();
    const lavender = makeLavenderGeos();

    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.85,
      side: THREE.DoubleSide
    });
    this.injectWindShader(foliageMat, 0.52, 0.085);

    const bloomMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.56,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    this.injectWindShader(bloomMat, 0.52, 0.085);

    const fernMat = new THREE.MeshStandardMaterial({
      map: herbTex,
      alphaTest: 0.38,
      color: '#ffffff',
      roughness: 0.82,
      side: THREE.DoubleSide
    });
    this.injectWindShader(fernMat, 0.58, 0.09);

    const mulchGeo = new THREE.CylinderGeometry(1, 1.08, 0.055, 16);
    const mulchMat = new THREE.MeshStandardMaterial({ color: '#423222', roughness: 0.96 });

    // Curated Landscaped Zones (positioned cleanly outside paths, enclosures, queues, decks & plaques!)
    const flowerBedAnchors = [
      // Entrance Wing Lawns (outside Lodge Wings, clear of x: -14..+14)
      { x: -16.5, z: -76.5, r: 1.5, type: 'rose' },
      { x: 16.5, z: -76.5, r: 1.5, type: 'rose' },
      { x: -18.5, z: -64.0, r: 1.6, type: 'tulip' },
      // Rabbit Meadow Outer Garden Borders (clear of deck & queue)
      { x: 11.2, z: -58.5, r: 1.3, type: 'lavender' },
      { x: 32.5, z: -53.0, r: 1.4, type: 'marigold' },
      { x: 39.5, z: -56.5, r: 1.5, type: 'rose' },
      // Dedicated Exit Gate Outer & Inner Garden Beds (flanking walkway, zero obstruction!)
      { x: 35.0, z: -79.2, r: 1.5, type: 'tulip' },
      { x: 56.2, z: -79.2, r: 1.5, type: 'rose' },
      { x: 50.8, z: -67.8, r: 1.4, type: 'lavender' },
      { x: 40.2, z: -67.8, r: 1.4, type: 'marigold' },
      // North Plaza & Lion Walkway Verges
      { x: -20.5, z: -42.5, r: 1.5, type: 'tulip' },
      { x: -9.0, z: -38.5, r: 1.3, type: 'marigold' },
      { x: -9.0, z: -18.5, r: 1.4, type: 'rose' },
      // West Loop (Deer & Zebra borders)
      { x: -35.5, z: -22.0, r: 1.5, type: 'lavender' },
      { x: -34.8, z: 6.0, r: 1.5, type: 'tulip' },
      { x: -35.0, z: 25.0, r: 1.5, type: 'marigold' },
      // Central Lake Shore & Promenade Gardens
      { x: 1.5, z: -1.5, r: 1.4, type: 'rose' },
      { x: 9.5, z: 4.5, r: 1.5, type: 'lavender' },
      { x: 20.5, z: 21.0, r: 1.5, type: 'tulip' },
      { x: -6.5, z: 27.5, r: 1.4, type: 'marigold' },
      // East Loop (Tiger, Giraffe, Food Court & Pond)
      { x: 39.5, z: -22.0, r: 1.5, type: 'rose' },
      { x: 33.5, z: 4.0, r: 1.5, type: 'marigold' },
      { x: 33.5, z: 24.5, r: 1.5, type: 'lavender' },
      { x: 46.5, z: 44.5, r: 1.5, type: 'tulip' },
      { x: 60.5, z: 75.5, r: 1.6, type: 'rose' },
      // South Promenade (Elephant front & South Lawns)
      { x: -29.0, z: 77.5, r: 1.6, type: 'tulip' },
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
      const flowerCount = 10;
      for (let f = 0; f < flowerCount; f++) {
        const ang = f * 2.39996 + bIdx;
        const rad = Math.sqrt((f + 0.5) / flowerCount) * (bed.r * 0.82);
        const fx = bx + Math.cos(ang) * rad;
        const fz = bz + Math.sin(ang) * rad;
        const sc = 0.88 + ((f * 7 + bIdx) % 5) * 0.09;
        const target =
          bed.type === 'rose'
            ? roseList
            : bed.type === 'marigold'
              ? marigoldList
              : bed.type === 'tulip'
                ? tulipList
                : lavenderList;
        tryAdd(target, fx, fz, 0.2, { sc, rot: ang, ci: (bIdx * 3 + f) });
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
          const flTarget = (i % 3 === 0) ? roseList : (i % 3 === 1) ? marigoldList : tulipList;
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
    const flowerArrays = [roseList, marigoldList, tulipList, lavenderList];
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

          // Front lush cluster of colorful blooms (roses, marigolds, tulips, lavender)
          const targetArr = flowerArrays[roadFlowerIdx % 4];
          for (let sub = 0; sub < 3; sub++) {
            const ang = sub * 2.09 + roadFlowerIdx * 0.7;
            const fx = rx + Math.cos(ang) * 0.24;
            const fz = rz + Math.sin(ang) * 0.24;
            tryAdd(
              sub === 2 ? flowerArrays[(roadFlowerIdx + 1) % 4] : targetArr,
              fx,
              fz,
              0.2,
              { sc: 0.94 + (sub % 3) * 0.14, rot: ang, ci: roadFlowerIdx + sub },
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
            const arr2 = flowerArrays[(roadFlowerIdx + 2) % 4];
            for (let sub = 0; sub < 2; sub++) {
              const ang = sub * Math.PI + roadFlowerIdx * 0.5;
              tryAdd(
                arr2,
                bx + Math.cos(ang) * 0.22,
                bz + Math.sin(ang) * 0.22,
                0.2,
                { sc: 1.0 + sub * 0.12, rot: ang, ci: roadFlowerIdx + sub + 1 },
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
      mInst.receiveShadow = true;
      mulchTransforms.forEach((m, idx) => {
        dummy.position.set(m.x, m.y, m.z);
        dummy.rotation.set(0, idx * 0.6, 0);
        dummy.scale.set(m.r, 1, m.r * 0.86);
        dummy.updateMatrix();
        mInst.setMatrixAt(idx, dummy.matrix);
      });
      mInst.instanceMatrix.needsUpdate = true;
      this.scene.add(mInst);
    }

    const shrubDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: leafTex,
      alphaTest: 0.42
    });
    const fernDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: herbTex,
      alphaTest: 0.38
    });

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

    const emitPairedFlowers = (geos, items, bloomPalette, foliagePalette) => {
      if (items.length === 0) return;
      const fInst = new THREE.InstancedMesh(geos.foliage, foliageMat, items.length);
      const bInst = new THREE.InstancedMesh(geos.bloom, bloomMat, items.length);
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
      });
      fInst.instanceMatrix.needsUpdate = true;
      bInst.instanceMatrix.needsUpdate = true;
      if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
      if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
      this.scene.add(fInst, bInst);
    };

    emitPairedFlowers(rose, roseList, ['#c92a42', '#e66785', '#f07154', '#f4ede2', '#d94862'], ['#2d6322', '#38742a']);
    emitPairedFlowers(marigold, marigoldList, ['#f59f00', '#f76707', '#fcc419', '#e8590c'], ['#376e28', '#457e32']);
    emitPairedFlowers(tulip, tulipList, ['#e03131', '#ffd43b', '#ae3ec9', '#ff922b', '#f06595'], ['#3c7a2e', '#4c8b39']);
    emitPairedFlowers(lavender, lavenderList, ['#7c5ce6', '#9775fa', '#6d4fc4', '#845ef7'], ['#547548', '#618253']);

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
    this.windUniforms.uTime.value += dt;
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
