import * as THREE from 'three';
import { PATH_ROUTES,
  ENCLOSURE_SPECS,
  ellipseDist,
  getTerrainHeight,
  registerPavedApron, distToCurvedRoads } from './ZooLayout.js';
import {
  TRAIN_GAUGE,
  TRAIN_LENGTH,
  TRAIN_RAIL_TOP_Y,
  TRAIN_STATIONS,
  distToTrainTrack,
  findTrackRoadCrossings,
  sampleTrackAtDist,
  wrapTrackS
} from './TrainLayout.js';
import { batchStaticMeshes } from '../core/MeshBatcher.js';
import { setGroupGrayscale } from '../core/GrayscaleHelper.js';
import { applyWorldZoneGrayscale } from '../core/WorldZoneShader.js';
import { formatINR, getTrainUnlockPrice } from '../data/ProgressionConfig.js';
import { addStaticWallOBB } from '../core/CollisionWorld.js';
import { createMoneyTray, updateMoneyTray } from './MoneyPileHelper.js';
import { createCounterManNPC, animateCounterMan } from './CounterStaffHelper.js';

function makeCanvasSign(title, subtitle, bg = '#163829', border = '#d9a441', w = 512, h = 148) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#faf4e6';
  ctx.font = 'bold 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, h * 0.44);
  ctx.fillStyle = border;
  ctx.font = 'bold 23px Inter, sans-serif';
  ctx.fillText(subtitle, w / 2, h * 0.77);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGravelBallastTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#736f68';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const shade = 75 + Math.floor(Math.random() * 75);
    ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 220);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrossbuckTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8f8f5';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#14171a';
  ctx.font = 'bold 26px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RAIL CROSSING', 128, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBarrierStripeTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#dc2626';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 6, 64);
    ctx.lineTo(x - 18, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTrackRibbon(samples, halfW0, halfW1, y0, y1, uRepeatScale = 1, closed = true) {
  // Cross section: left outer (y0), left top (y1), right top (y1), right outer (y0)
  const count = samples.length;
  const ringVerts = 4;
  const verts = new Float32Array(count * ringVerts * 3);
  const uvs = new Float32Array(count * ringVerts * 2);
  const indices = [];

  for (let i = 0; i < count; i++) {
    const s = samples[i];
    const base = i * ringVerts;
    const vCoord = s.dist * uRepeatScale;

    const pts = [
      [s.x - s.nx * halfW0, y0, s.z - s.nz * halfW0, 0],
      [s.x - s.nx * halfW1, y1, s.z - s.nz * halfW1, 0.25],
      [s.x + s.nx * halfW1, y1, s.z + s.nz * halfW1, 0.75],
      [s.x + s.nx * halfW0, y0, s.z + s.nz * halfW0, 1.0]
    ];
    for (let k = 0; k < 4; k++) {
      const vi = (base + k) * 3;
      verts[vi] = pts[k][0];
      verts[vi + 1] = pts[k][1];
      verts[vi + 2] = pts[k][2];
      const ui = (base + k) * 2;
      uvs[ui] = pts[k][3];
      uvs[ui + 1] = vCoord;
    }

    if (i < count - 1 || closed) {
      const next = (i + 1) % count;
      const nb = next * ringVerts;
      for (let k = 0; k < 3; k++) {
        indices.push(base + k, base + k + 1, nb + k);
        indices.push(base + k + 1, nb + k + 1, nb + k);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRailOffsetRibbon(samples, offsetX, halfRailW, yBottom, yTop) {
  const count = samples.length;
  const ringVerts = 4;
  const verts = new Float32Array(count * ringVerts * 3);
  const indices = [];

  for (let i = 0; i < count; i++) {
    const s = samples[i];
    const cx = s.x + s.nx * offsetX;
    const cz = s.z + s.nz * offsetX;
    const base = i * ringVerts;
    const pts = [
      [cx - s.nx * halfRailW, yBottom, cz - s.nz * halfRailW],
      [cx - s.nx * (halfRailW * 0.8), yTop, cz - s.nz * (halfRailW * 0.8)],
      [cx + s.nx * (halfRailW * 0.8), yTop, cz + s.nz * (halfRailW * 0.8)],
      [cx + s.nx * halfRailW, yBottom, cz + s.nz * halfRailW]
    ];
    for (let k = 0; k < 4; k++) {
      const vi = (base + k) * 3;
      verts[vi] = pts[k][0];
      verts[vi + 1] = pts[k][1];
      verts[vi + 2] = pts[k][2];
    }
    const next = (i + 1) % count;
    const nb = next * ringVerts;
    for (let k = 0; k < 3; k++) {
      indices.push(base + k, base + k + 1, nb + k);
      indices.push(base + k + 1, nb + k + 1, nb + k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Find closest animal enclosure from a given world position so seated passengers look & point toward animals!
export function findNearestVisibleEnclosure(x, z, maxDist = 52) {
  let best = null;
  let bestD = maxDist;
  for (let i = 0; i < ENCLOSURE_SPECS.length; i++) {
    const enc = ENCLOSURE_SPECS[i];
    const ed = ellipseDist(x, z, enc.center.x, enc.center.z, enc.rx, enc.rz);
    const d = Math.max(0, (ed - 1.0) * Math.min(enc.rx, enc.rz));
    if (d < bestD) {
      bestD = d;
      best = enc;
    }
  }
  return best;
}

export class SafariTrainSystem {
  constructor(scene, textures, worldState, collisionWorld) {
    this.scene = scene;
    this.textures = textures;
    this.worldState = worldState;
    this.collisionWorld = collisionWorld;

    this.stations = TRAIN_STATIONS;
    this.stationVisuals = new Map();
    this.crossings = [];
    this.trains = [];
    this.steamParticles = [];
    this.simTime = 0;
    this.bellTimer = 0;
    this._tmpSamp = {};
    this._tmpFront = {};
    this._tmpRear = {};

    // Shared high-craft railway livery materials (clearcoat lacquer & metallic finish for realistic daylight reflections!)
    this.mats = {
      emerald: new THREE.MeshPhysicalMaterial({ color: '#1b4b36', roughness: 0.28, metalness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12, envMapIntensity: 1.2 }),
      emeraldDark: new THREE.MeshPhysicalMaterial({ color: '#113022', roughness: 0.34, metalness: 0.38, clearcoat: 0.85, clearcoatRoughness: 0.14, envMapIntensity: 1.15 }),
      cream: new THREE.MeshPhysicalMaterial({ color: '#efe5cd', roughness: 0.38, metalness: 0.06, clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 1.05 }),
      mahogany: new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#6b3e24', roughness: 0.68 }),
      brass: new THREE.MeshStandardMaterial({ color: '#d4a23e', roughness: 0.22, metalness: 0.88 }),
      iron: new THREE.MeshStandardMaterial({ color: '#22262b', roughness: 0.48, metalness: 0.78 }),
      wheelRim: new THREE.MeshStandardMaterial({ color: '#c4cdd4', roughness: 0.22, metalness: 0.92 }),
      hubRed: new THREE.MeshStandardMaterial({ color: '#9c2c24', roughness: 0.4, metalness: 0.35 }),
      tailLight: new THREE.MeshStandardMaterial({ color: '#991b1b', emissive: '#ef4444', emissiveIntensity: 1.35, roughness: 0.2 }),
      glass: new THREE.MeshPhysicalMaterial({
        color: '#a8d5e5',
        transparent: true,
        opacity: 0.34,
        roughness: 0.05,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 0.9,
        envMapIntensity: 1.45
      }),
      cushion: new THREE.MeshStandardMaterial({ color: '#7d3a2c', roughness: 0.82 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#1c1e21', roughness: 0.9 }),
      headlight: new THREE.MeshStandardMaterial({
        color: '#fff6cc',
        emissive: '#ffdf8e',
        emissiveIntensity: 1.6,
        roughness: 0.2
      }),
      steam: new THREE.MeshBasicMaterial({
        color: '#f2f5f8',
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    };

    this.staticRoot = new THREE.Group();
    this.staticRoot.name = 'train_static_root';
    this.scene.add(this.staticRoot);
    this.stationRoot = new THREE.Group();
    this.stationRoot.name = 'train_stations_root';
    this.scene.add(this.stationRoot);

    this.buildRailwayTrack();
    this.buildLevelCrossings();
    this.buildStations();
    // Apply world-position zone grayscale shader across ALL tracks, crossings, boom gates, crossbucks & signals!
    const seenRailMats = new Set();
    let railTag = 0;
    this.staticRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!seenRailMats.has(m)) {
          seenRailMats.add(m);
          applyWorldZoneGrayscale(m, `rail_${railTag++}`);
        }
      }
    });
    this.scene.traverse((obj) => {
      if (obj.name === 'train_ballast' && obj.material && !seenRailMats.has(obj.material)) {
        seenRailMats.add(obj.material);
        applyWorldZoneGrayscale(obj.material, 'rail_ballast');
      }
    });
    batchStaticMeshes(this.staticRoot);
    for (const vis of this.stationVisuals.values()) {
      batchStaticMeshes(vis.group);
    }
    this.buildTrains();
    this.syncTrainLockStates();
  }

  buildRailwayTrack() {
    const sampleCount = 720;
    const samples = [];
    for (let i = 0; i < sampleCount; i++) {
      const dist = (i / sampleCount) * TRAIN_LENGTH;
      const s = sampleTrackAtDist(dist, {});
      s.dist = dist;
      samples.push(s);
    }

    // 1. Crushed granite gravel ballast embankment
    const ballastTex = makeGravelBallastTexture();
    const ballastGeo = buildTrackRibbon(samples, 1.55, 1.08, 0.015, 0.115, 0.18, true);
    const ballastMat = new THREE.MeshStandardMaterial({
      map: ballastTex,
      roughness: 0.95,
      metalness: 0.02
    });
    const ballast = new THREE.Mesh(ballastGeo, ballastMat);
    ballast.receiveShadow = true;
    ballast.name = 'train_ballast';
    this.scene.add(ballast);

    // 2. Instanced hardwood timber sleepers (ties) spaced every ~1.12m
    const tieSpacing = 1.12;
    const tieCount = Math.floor(TRAIN_LENGTH / tieSpacing);
    const tieGeo = new THREE.BoxGeometry(2.15, 0.09, 0.24);
    const tieMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: '#4f3a2a',
      roughness: 0.92
    });
    applyWorldZoneGrayscale(tieMat, 'rail_tie');
    const tieInst = new THREE.InstancedMesh(tieGeo, tieMat, tieCount);
    tieInst.receiveShadow = true;

    const plateGeo = new THREE.BoxGeometry(0.18, 0.03, 0.28);
    const plateInst = new THREE.InstancedMesh(plateGeo, this.mats.iron, tieCount * 2);

    const dummy = new THREE.Object3D();
    const halfGauge = TRAIN_GAUGE * 0.5;
    let pIdx = 0;
    for (let i = 0; i < tieCount; i++) {
      const s = sampleTrackAtDist(i * tieSpacing, this._tmpSamp);
      dummy.position.set(s.x, 0.13, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tieInst.setMatrixAt(i, dummy.matrix);

      for (const side of [-1, 1]) {
        dummy.position.set(s.x + s.nx * halfGauge * side, 0.17, s.z + s.nz * halfGauge * side);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.updateMatrix();
        plateInst.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    tieInst.instanceMatrix.needsUpdate = true;
    plateInst.instanceMatrix.needsUpdate = true;
    this.scene.add(tieInst, plateInst);

    // 3. Twin swept steel rails (metallic glint, continuous closed seam!)
    const railMat = new THREE.MeshStandardMaterial({
      color: '#adb7c2',
      roughness: 0.28,
      metalness: 0.88
    });
    applyWorldZoneGrayscale(railMat, 'rail_steel');
    const leftRail = new THREE.Mesh(
      buildRailOffsetRibbon(samples, -halfGauge, 0.048, 0.16, TRAIN_RAIL_TOP_Y),
      railMat
    );
    const rightRail = new THREE.Mesh(
      buildRailOffsetRibbon(samples, halfGauge, 0.048, 0.16, TRAIN_RAIL_TOP_Y),
      railMat
    );
    leftRail.castShadow = false;
    rightRail.castShadow = false;
    leftRail.receiveShadow = true;
    rightRail.receiveShadow = true;
    this.scene.add(leftRail, rightRail);
  }

  buildLevelCrossings() {
    const crossings = findTrackRoadCrossings(PATH_ROUTES);
    const deckMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: '#4a433d',
      roughness: 0.88
    });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#2b323a', metalness: 0.65, roughness: 0.38 });
    const pedestalMat = new THREE.MeshStandardMaterial({ color: '#d4d8dd', roughness: 0.55, metalness: 0.3 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#1c2026', roughness: 0.5, metalness: 0.6 });
    const crossTex = makeCrossbuckTexture();
    const crossMat = new THREE.MeshStandardMaterial({ map: crossTex, roughness: 0.45 });
    const stripeTex = makeBarrierStripeTexture();
    const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.38, metalness: 0.1 });

    for (const c of crossings) {
      const grp = new THREE.Group();
      grp.position.set(c.x, getTerrainHeight(c.x, c.z), c.z);
      grp.rotation.y = c.yaw;

      const halfSpan = c.width * 0.5 + 0.58;
      const armLen = halfSpan * 2.02;

      // Flush rubber/timber plank crossing apron across tracks (pedestrians walk straight over when OPEN!)
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.12, c.width), deckMat);
      deck.position.y = 0.14;
      deck.receiveShadow = true;
      grp.add(deck);

      // Yellow tactile warning borders on both pedestrian sides of track
      for (const side of [-1.42, 1.42]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, c.width), yellowMat);
        stripe.position.set(side, 0.19, 0);
        grp.add(stripe);
      }

      // Dual Realistic Railroad Crossing Pedestals with Striped Lowering Boom Gates (like reference photo!)
      // Local +Z = track tangent, Local ±X = across pedestrian road!
      const lamps = [];
      const gateArms = [];
      const armLamps = [];
      // Find exact closest grass spot OUTSIDE both the road curb (>=0.72m) AND train track (>=1.95m) on each side!
      const cosY = Math.cos(c.yaw);
      const sinY = Math.sin(c.yaw);
      const sideCoords = {};
      const sideSpans = {};
      for (const side of [-1, 1]) {
        const lx0 = side * 2.38;
        const lz0 = -side * halfSpan;
        let best = { lx: lx0, lz: lz0, score: Infinity };
        for (let dlx = 0; dlx <= 4.5; dlx += 0.35) {
          const lx = side * (2.15 + dlx);
          for (let lz = lz0 - 4.0; lz <= lz0 + 4.0; lz += 0.35) {
            const wx = c.x + lx * cosY + lz * sinY;
            const wz = c.z - lx * sinY + lz * cosY;
            const rd = distToCurvedRoads(wx, wz);
            if (rd < 0.72) continue;
            const td = distToTrainTrack(wx, wz);
            if (td < 1.95) continue;
            const score = Math.hypot(lx - lx0, lz - lz0);
            if (score < best.score) best = { lx, lz, score };
          }
        }
        // Fallback: widen search slightly if crossing sits inside a dense road plaza
        if (!Number.isFinite(best.score)) {
          for (let dlx = 0; dlx <= 8.5; dlx += 0.45) {
            const lx = side * (2.05 + dlx);
            for (let lz = -10.5; lz <= 10.5; lz += 0.45) {
              const wx = c.x + lx * cosY + lz * sinY;
              const wz = c.z - lx * sinY + lz * cosY;
              if (distToCurvedRoads(wx, wz) < 0.65 || distToTrainTrack(wx, wz) < 1.9) continue;
              const score = Math.hypot(lx - lx0, lz - lz0);
              if (score < best.score) best = { lx, lz, score };
            }
          }
        }
        sideCoords[side] = { x: best.lx, z: best.lz };
        sideSpans[side] = Math.abs(best.lz);
      }

      for (const side of [-1, 1]) {
        const ped = new THREE.Group();
        ped.position.set(sideCoords[side].x, 0, sideCoords[side].z);
        // Local +Z of pedestal faces directly toward oncoming road traffic (-X for side=-1, +X for side=+1)
        // Local -X of pedestal points directly across the pedestrian road toward opposite curb!
        ped.rotation.y = side * (Math.PI / 2);

        // Cast-iron concrete anchor base & mast
        const concreteBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.62), pedestalMat);
        concreteBase.position.y = 0.11;
        ped.add(concreteBase);

        const baseCol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.58, 8), housingMat);
        baseCol.position.y = 0.48;
        ped.add(baseCol);

        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 3.15, 8), postMat);
        mast.position.y = 1.95;
        mast.castShadow = true;
        ped.add(mast);

        // Motorized gate counterweight gearbox housing
        const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.42), housingMat);
        gearbox.position.set(-0.08, 1.08, 0.08);
        ped.add(gearbox);

        // White/red-bordered X Crossbuck Sign facing oncoming pedestrians (+Z local)
        const bar1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.05), crossMat);
        bar1.position.set(0, 2.86, 0.1);
        bar1.rotation.z = 0.56;
        ped.add(bar1);
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.05), crossMat);
        bar2.position.set(0, 2.86, 0.11);
        bar2.rotation.z = -0.56;
        ped.add(bar2);

        // Dual hooded crimson flashing warning lights facing oncoming road traffic (+Z local)
        const signalBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.09, 0.09), housingMat);
        signalBar.position.set(0, 2.18, 0.08);
        ped.add(signalBar);

        for (const lx of [-0.36, 0.36]) {
          // Black backing plate + hood visor around lamp just like real crossings!
          const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 10), housingMat);
          hood.rotation.x = Math.PI / 2;
          hood.position.set(lx, 2.18, 0.15);
          ped.add(hood);

          const visor = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 0.18, 10, 1, true, -Math.PI * 0.5, Math.PI),
            housingMat
          );
          visor.rotation.x = Math.PI / 2;
          visor.position.set(lx, 2.21, 0.24);
          ped.add(visor);

          const lMat = new THREE.MeshStandardMaterial({
            color: '#451212',
            emissive: '#ff1f1f',
            emissiveIntensity: 0.05,
            roughness: 0.22
          });
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), lMat);
          lamp.position.set(lx, 2.18, 0.22);
          lamp.userData.dynamic = true;
          ped.add(lamp);
          lamps.push({ mat: lMat, phase: lx < 0 ? 0 : Math.PI });
        }

        // Animated Red-and-White Striped Boom Barrier Arm (pivots from upright 0 rad -> horizontal +PI/2 rad!)
        const armPivot = new THREE.Group();
        armPivot.userData.dynamic = true;
        armPivot.position.set(0, 1.08, 0.28);

        // Counterweight tail opposite the boom
        const weight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.14), housingMat);
        weight.position.set(0, -0.34, 0);
        armPivot.add(weight);

        // Long striped red/white barrier arm rising vertically along +Y when OPEN, swinging to -X across road when CLOSED!
        const localArmLen = Math.min(11.0, Math.max(armLen, sideSpans[-1] + sideSpans[1] - 0.6));
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, localArmLen, 0.07), stripeMat);
        arm.position.set(0, localArmLen * 0.5, 0);
        armPivot.add(arm);

        // 3 glowing red warning LEDs mounted along the boom arm
        for (const frac of [0.28, 0.6, 0.92]) {
          const ledMat = new THREE.MeshStandardMaterial({
            color: '#5a1212',
            emissive: '#ff2222',
            emissiveIntensity: 0.05,
            roughness: 0.2
          });
          const led = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), ledMat);
          led.position.set(0, localArmLen * frac, 0.05);
          armPivot.add(led);
          armLamps.push({ mat: ledMat, phase: frac * Math.PI * 2 });
        }

        ped.add(armPivot);
        gateArms.push(armPivot);
        grp.add(ped);
      }

      this.staticRoot.add(grp);
      this.crossings.push({
        ...c,
        halfSpan,
        lamps,
        armLamps,
        gateArms,
        active: false,
        gateProgress: 0, // 0 = upright open, 1 = lowered horizontal blocking road!
        state: 'open'    // 'open' | 'closing' | 'closed' | 'opening'
      });
    }
  }

  // Real-time crossing barrier check for visitors & Manager!
  // Keeps people safely behind lowered gates while letting anyone already on the tracks exit to safety!
  checkCrossingBlock(x, z, nextX, nextZ, radius = 0.36) {
    for (let i = 0; i < this.crossings.length; i++) {
      const cr = this.crossings[i];
      if (!cr.active && cr.gateProgress <= 0.12) continue;

      const dx = x - cr.x;
      const dz = z - cr.z;
      const lz = dx * cr.tx + dz * cr.tz;
      if (Math.abs(lz) > cr.halfSpan + 1.35) continue;

      const lx = dx * cr.nx + dz * cr.nz;
      const nextLx = (nextX - cr.x) * cr.nx + (nextZ - cr.z) * cr.nz;
      const stopDist = 2.85 + radius;

      // Safety rule: if actor is already inside the rail hazard strip, let them finish crossing off the tracks!
      if (Math.abs(lx) < 1.85) continue;

      // Block entry if approaching from outside toward the lowered/closing boom gate!
      if (Math.abs(nextLx) < stopDist && Math.abs(nextLx) < Math.abs(lx)) {
        const sideSign = lx >= 0 ? 1 : -1;
        return {
          blocked: true,
          crossing: cr,
          stopX: cr.x + cr.nx * sideSign * stopDist + cr.tx * lz,
          stopZ: cr.z + cr.nz * sideSign * stopDist + cr.tz * lz,
          lookX: cr.x,
          lookZ: cr.z
        };
      }
    }
    return null;
  }

  buildStations() {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.textures.pathColor,
      color: '#d4d0c5',
      roughness: 0.84
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: this.textures.shingles,
      color: '#2c4237',
      roughness: 0.78
    });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#1b5f73', metalness: 0.6, roughness: 0.35 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: 0.5 });

    for (const st of this.stations) {
      this.worldState.registerTrainCounter(st);
      const grp = new THREE.Group();
      const yBase = getTerrainHeight(st.platformCenter.x, st.platformCenter.z);

      // Register properly oriented wide paved apron (hw = perpendicular out, hd = along track!)
      // Covers entire 21m platform, both access ramps, booth, queue slots & exit plaza
      registerPavedApron(
        st.trackPos.x + st.platformNormal.x * 6.0,
        st.trackPos.z + st.platformNormal.z * 6.0,
        5.1,
        11.2,
        st.rotY
      );

      // Build station group aligned with track tangent (+Z = along track forward, +X = outward toward platform or opposite)
      // Easier: compute world angle from platformNormal (+X local = toward track? Use exact basis matrix!)
      const platGrp = new THREE.Group();
      platGrp.position.set(st.platformCenter.x, yBase, st.platformCenter.z);
      // Right-handed basis: +Z = forward along track, +Y = up, +X = up × forward = LEFT normal
      platGrp.rotation.y = Math.atan2(st.trackTan.x, st.trackTan.z);
      const trackSideSign = st.platformSide; // +X is LEFT, -X is RIGHT -> track lies toward +platformSide!
      const backSideSign = -trackSideSign;

      // 1. Elevated Safari Boarding Platform (flush edge right beside coaches!)
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(st.platformWidth, 0.42, st.platformLength),
        stoneMat
      );
      deck.position.y = 0.21;
      deck.receiveShadow = true;
      deck.castShadow = true;
      platGrp.add(deck);

      // Yellow tactile safety stripe flush along train-facing edge
      const safety = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.016, st.platformLength - 0.2),
        yellowMat
      );
      safety.position.set(trackSideSign * (st.platformWidth * 0.5 - 0.22), st.platformTopY + 0.008, 0);
      platGrp.add(safety);

      // Solid stone station plaza behind platform (inside platGrp so orientation is exact!)
      const plazaDepth = 4.7;
      const plazaLen = 19.2;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(plazaDepth, st.apronTopY, plazaLen), stoneMat);
      pad.position.set(
        backSideSign * (st.platformWidth * 0.5 + plazaDepth * 0.5),
        st.apronTopY * 0.5,
        0
      );
      pad.receiveShadow = true;
      platGrp.add(pad);

      // Exact flush solid wedge wooden back access ramps (zero gap, zero floating lip, zero ground step!)
      const rampRun = st.rampOutEnd - st.backEdgeOut; // 2.2 m
      const rampShape = new THREE.Shape();
      rampShape.moveTo(0, 0);
      rampShape.lineTo(rampRun, 0);
      rampShape.lineTo(rampRun, st.apronTopY);
      rampShape.lineTo(0, st.platformTopY);
      rampShape.closePath();
      const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
        depth: st.rampWidth,
        bevelEnabled: false
      });
      // Center along local Z (along track) so extrusion spans [-rampWidth/2, +rampWidth/2]
      rampGeo.translate(0, 0, -st.rampWidth * 0.5);
      // Mirror X when backSideSign === -1 so thick edge (x=0, y=0.42) always meets the platform back wall!
      if (backSideSign < 0) {
        rampGeo.scale(-1, 1, 1);
        // Flip winding after negative scale so outward normals face up!
        const pos = rampGeo.attributes.position;
        for (let vi = 0; vi < pos.count; vi += 3) {
          const x1 = pos.getX(vi + 1), y1 = pos.getY(vi + 1), z1 = pos.getZ(vi + 1);
          pos.setXYZ(vi + 1, pos.getX(vi + 2), pos.getY(vi + 2), pos.getZ(vi + 2));
          pos.setXYZ(vi + 2, x1, y1, z1);
        }
        rampGeo.computeVertexNormals();
      }
      for (const rz of [st.leftRampAlong, st.rightRampAlong]) {
        const ramp = new THREE.Mesh(rampGeo, this.mats.mahogany);
        ramp.position.set(backSideSign * st.platformWidth * 0.5, 0, rz);
        ramp.receiveShadow = true;
        ramp.castShadow = true;
        platGrp.add(ramp);
      }

      // 2. Heritage Timber Pavilion Canopy Roof + Support Pillars
      const canopyLen = st.platformLength - 1.4;
      for (const pz of [-canopyLen * 0.45, -canopyLen * 0.15, canopyLen * 0.15, canopyLen * 0.45]) {
        for (const px of [backSideSign * st.platformWidth * 0.38, trackSideSign * st.platformWidth * 0.28]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), this.mats.mahogany);
          col.position.set(px, 2.2, pz);
          col.castShadow = true;
          platGrp.add(col);
        }
      }
      // Sloped gable roof
      const roofGeo = new THREE.CylinderGeometry(0.1, 3.8, canopyLen + 1.4, 4);
      roofGeo.rotateY(Math.PI / 4);
      roofGeo.rotateX(Math.PI / 2);
      roofGeo.scale(1.05, 0.45, 1.0);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(backSideSign * 0.2, 4.35, 0);
      roof.castShadow = true;
      roof.receiveShadow = true;
      platGrp.add(roof);

      // Gold roof ridge beam + hanging station nameboard (both sides readable!)
      const signTex = makeCanvasSign(
        st.name.toUpperCase(),
        `SAFARI EXPRESS • TICKET ₹${st.ticketPrice} (SEPARATE COUNTER)`,
        '#173d2c',
        '#e0aa3e',
        512,
        148
      );
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, 6.2), [
        signMat, signMat, this.mats.mahogany, this.mats.mahogany, this.mats.mahogany, this.mats.mahogany
      ]);
      signBox.position.set(trackSideSign * st.platformWidth * 0.42, 3.55, 0);
      platGrp.add(signBox);

      // Station clock globe & waiting benches
      const clockFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 16), this.mats.brass);
      clockFrame.rotation.x = Math.PI / 2;
      clockFrame.position.set(backSideSign * 0.2, 3.7, canopyLen * 0.46);
      platGrp.add(clockFrame);

      // Two grounded waiting benches with sturdy cast-iron legs & armrests seated flush on deck (y = 0.42 m!)
      const deckY = st.platformTopY;
      const benchX = backSideSign * (st.platformWidth * 0.5 - 0.58);
      for (const bz of [-1.35, 1.35]) {
        const seatTopY = deckY + 0.44;
        const bSeat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 2.05), this.mats.mahogany);
        bSeat.position.set(benchX, seatTopY - 0.035, bz);
        bSeat.castShadow = true;
        bSeat.receiveShadow = true;
        platGrp.add(bSeat);

        const bBack = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 2.05), this.mats.mahogany);
        bBack.position.set(benchX + backSideSign * 0.23, seatTopY + 0.26, bz);
        bBack.castShadow = true;
        platGrp.add(bBack);

        // Two cast-iron end frames + rear backrest posts grounded strictly at y = deckY (0.42 m)
        for (const lz of [-0.82, 0.82]) {
          for (const lxOff of [-0.18, 0.18]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.41, 0.06), this.mats.iron);
            leg.position.set(benchX + lxOff, deckY + 0.205, bz + lz);
            leg.castShadow = true;
            platGrp.add(leg);
          }
          const footBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.08), this.mats.iron);
          footBar.position.set(benchX, deckY + 0.02, bz + lz);
          platGrp.add(footBar);

          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.06), this.mats.iron);
          arm.position.set(benchX, seatTopY + 0.18, bz + lz);
          platGrp.add(arm);

          const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.055), this.mats.iron);
          backPost.position.set(benchX + backSideSign * 0.24, seatTopY + 0.21, bz + lz);
          platGrp.add(backPost);
        }
      }

      grp.add(platGrp);

      // 3. Separate Hollow Train Ticket Booth with RIGHT (+X) Hinged Door!
      const boothW = 2.0;
      const boothD = 1.5;
      const wallT = 0.10;
      const boothYaw = Math.atan2(st.platformNormal.x, st.platformNormal.z);
      const booth = new THREE.Group();
      booth.position.set(st.boothPos.x, yBase, st.boothPos.z);
      booth.rotation.y = boothYaw;

      const bFloor = new THREE.Mesh(new THREE.BoxGeometry(boothW, 0.08, boothD), this.mats.cream);
      bFloor.position.set(0, 0.02, 0);
      booth.add(bFloor);

      const bFront = new THREE.Mesh(new THREE.BoxGeometry(boothW, 1.12, wallT), this.mats.emerald);
      bFront.position.set(0, 0.58, boothD * 0.5 - wallT * 0.5);
      bFront.castShadow = true;
      booth.add(bFront);
      const bFrontG = new THREE.Mesh(new THREE.BoxGeometry(boothW - 0.24, 1.05, 0.04), this.mats.glass);
      bFrontG.position.set(0, 1.68, boothD * 0.5 - wallT * 0.5);
      booth.add(bFrontG);

      const bBack = new THREE.Mesh(new THREE.BoxGeometry(boothW, 1.12, wallT), this.mats.emerald);
      bBack.position.set(0, 0.58, -boothD * 0.5 + wallT * 0.5);
      bBack.castShadow = true;
      booth.add(bBack);
      const bBackG = new THREE.Mesh(new THREE.BoxGeometry(boothW - 0.24, 1.05, 0.04), this.mats.glass);
      bBackG.position.set(0, 1.68, -boothD * 0.5 + wallT * 0.5);
      booth.add(bBackG);

      // LEFT (-X) closed wall
      const bLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, 1.12, boothD - wallT * 2), this.mats.emerald);
      bLeft.position.set(-boothW * 0.5 + wallT * 0.5, 0.58, 0);
      bLeft.castShadow = true;
      booth.add(bLeft);
      const bLeftG = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, boothD - 0.28), this.mats.glass);
      bLeftG.position.set(-boothW * 0.5 + wallT * 0.5, 1.68, 0);
      booth.add(bLeftG);

      for (const cx of [-boothW * 0.5 + 0.06, boothW * 0.5 - 0.06]) {
        for (const cz of [-boothD * 0.5 + 0.06, boothD * 0.5 - 0.06]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.28, 0.11), this.mats.mahogany);
          p.position.set(cx, 1.16, cz);
          booth.add(p);
        }
      }

      const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.48), this.mats.cream);
      ledge.position.set(0, 1.16, 0.72);
      booth.add(ledge);

      // Proper Rectangular Hip Roof (rotateY baked BEFORE scaling so eaves sit squarely at maxZ = 0.86m!)
      const bRoofGeo = new THREE.ConeGeometry(1.0, 0.95, 4);
      bRoofGeo.rotateY(Math.PI / 4);
      bRoofGeo.scale(2.26 * Math.SQRT1_2, 1.0, 1.72 * Math.SQRT1_2);
      const bRoof = new THREE.Mesh(bRoofGeo, roofMat);
      bRoof.position.y = 2.755;
      bRoof.castShadow = true;
      booth.add(bRoof);

      const cashSignMat = new THREE.MeshBasicMaterial({
        map: makeCanvasSign(`${st.shortName.toUpperCase()} TICKET`, `₹${st.ticketPrice} • COLLECT: ₹0`, '#173d2c', '#34d399', 512, 148)
      });
      const signCanvas = cashSignMat.map.image;
      const signCtx = signCanvas.getContext('2d');
      const bSign = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.84, 0.12), [
        this.mats.iron, this.mats.iron, this.mats.iron, this.mats.iron, cashSignMat, cashSignMat
      ]);
      bSign.position.set(0, 2.46, 1.12);
      bSign.userData.dynamic = true;
      bSign.userData.noGrayscale = true;
      booth.add(bSign);

      for (const sx of [-0.86, 0.86]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.56), this.mats.iron);
        strut.position.set(sx, 2.38, 0.84);
        booth.add(strut);
      }

      // Unlimited GPU-instanced green Indian ₹500 cash pile right on the train booth ledge!
      const moneyTray = createMoneyTray({ width: 1.0, depth: 0.44 });
      moneyTray.root.position.set(0.42, 1.21, 0.72);
      booth.add(moneyTray.root);

      // Register 3 closed static wall OBBs — RIGHT (+X) side permanently OPEN!
      const staffId = `train_${st.id}`;
      addStaticWallOBB(this.collisionWorld, `train_front_${st.id}`, st.boothPos.x, st.boothPos.z, boothYaw, 0, boothD * 0.5 - 0.05, boothW * 0.5, 0.07);
      addStaticWallOBB(this.collisionWorld, `train_back_${st.id}`, st.boothPos.x, st.boothPos.z, boothYaw, 0, -boothD * 0.5 + 0.05, boothW * 0.5, 0.07);
      addStaticWallOBB(this.collisionWorld, `train_left_${st.id}`, st.boothPos.x, st.boothPos.z, boothYaw, -boothW * 0.5 + 0.05, 0, 0.07, boothD * 0.5);

      // Hired Counter Man NPC (visible once hired for ₹40,000!)
      const counterMan = createCounterManNPC();
      counterMan.position.set(0, 0.04, 0.08);
      counterMan.visible = this.worldState.hasCounterMan(staffId);
      booth.add(counterMan);
      st.boothYaw = boothYaw;
      st.boothHalfW = boothW * 0.5;
      st.boothHalfD = boothD * 0.5;
      st.staffId = staffId;

      grp.add(booth);

      // Queue Stanchion Guide Rails behind queue slots (seated squarely on stone plaza!)
      for (let i = 0; i < st.queueSlots.length; i++) {
        const sl = st.queueSlots[i];
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.9, 6), postMat);
        const sideX = st.platformNormal.x * 0.72;
        const sideZ = st.platformNormal.z * 0.72;
        post.position.set(sl.x + sideX, yBase + st.apronTopY + 0.45, sl.z + sideZ);
        grp.add(post);
        if (i < st.queueSlots.length - 1) {
          const sl2 = st.queueSlots[i + 1];
          const midX = (sl.x + sl2.x) * 0.5 + sideX;
          const midZ = (sl.z + sl2.z) * 0.5 + sideZ;
          const len = Math.hypot(sl2.x - sl.x, sl2.z - sl.z);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), ropeMat);
          rail.position.set(midX, yBase + st.apronTopY + 0.82, midZ);
          rail.rotation.y = -Math.atan2(sl2.z - sl.z, sl2.x - sl.x);
          grp.add(rail);
        }
      }

      this.stationRoot.add(grp);
      this.stationVisuals.set(st.id, {
        group: grp,
        st,
        moneyTray,
        counterMan,
        staffId,
        signTex: cashSignMat.map,
        signCtx,
        signCanvas,
        lastCash: -1,
        lastUnlocked: null
      });
    }
  }

  createLocomotiveMesh(trainNum) {
    const grp = new THREE.Group();
    const wheels = [];
    const rods = [];

    // Steel chassis frame & underbody
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.34, 5.75), this.mats.iron);
    chassis.position.set(0, 0.72, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    grp.add(chassis);

    // Front angled slatted steel cowcatcher pilot
    const pilotBase = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.05, 4), this.mats.iron);
    pilotBase.rotation.x = Math.PI / 2;
    pilotBase.rotation.z = Math.PI / 4;
    pilotBase.scale.set(0.95, 0.52, 1.0);
    pilotBase.position.set(0, 0.52, 3.12);
    pilotBase.castShadow = true;
    grp.add(pilotBase);

    // Rear bumper & drawbar coupler
    const rearCoupler = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.58), this.mats.iron);
    rearCoupler.position.set(0, 0.68, -3.05);
    grp.add(rearCoupler);

    // Cylindrical emerald heritage boiler + matte iron front smokebox
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 3.15, 18), this.mats.emerald);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 1.62, 0.78);
    boiler.castShadow = true;
    grp.add(boiler);

    const smokebox = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.92, 18), this.mats.iron);
    smokebox.rotation.x = Math.PI / 2;
    smokebox.position.set(0, 1.62, 2.38);
    smokebox.castShadow = true;
    grp.add(smokebox);

    // Front circular boiler door + brass star emblem
    const doorDisc = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10, 0, Math.PI * 2, 0, 0.55), this.mats.iron);
    doorDisc.rotation.x = Math.PI / 2;
    doorDisc.position.set(0, 1.62, 2.52);
    grp.add(doorDisc);

    // 4 gleaming brass boiler bands
    for (const bz of [-0.55, 0.25, 1.05, 1.85]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.028, 8, 22), this.mats.brass);
      band.position.set(0, 1.62, bz);
      grp.add(band);
    }

    // Flared brass-rimmed smokestack
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.92, 14), this.mats.iron);
    stack.position.set(0, 2.56, 2.38);
    stack.castShadow = true;
    grp.add(stack);
    const stackRim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.036, 8, 16), this.mats.brass);
    stackRim.rotation.x = Math.PI / 2;
    stackRim.position.set(0, 3.01, 2.38);
    grp.add(stackRim);

    // Brass steam dome & sand dome + safety bell
    const steamDome = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.24, 6, 12), this.mats.brass);
    steamDome.position.set(0, 2.45, 1.2);
    grp.add(steamDome);

    const sandDome = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.22, 6, 12), this.mats.emeraldDark);
    sandDome.position.set(0, 2.42, 0.25);
    grp.add(sandDome);

    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 10), this.mats.brass);
    bell.position.set(0, 2.52, 1.82);
    grp.add(bell);

    // Headlamp housing + bright lens + brass front buffer beam & slotted cowcatcher bars
    const lampBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.34), this.mats.brass);
    lampBody.position.set(0, 2.38, 2.86);
    grp.add(lampBody);
    const lampLens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 14), this.mats.headlight);
    lampLens.position.set(0, 2.38, 3.04);
    grp.add(lampLens);
    const bufferBeam = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 0.22), this.mats.hubRed);
    bufferBeam.position.set(0, 0.66, 2.74);
    grp.add(bufferBeam);
    for (const bx of [-0.62, 0.62]) {
      const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 10), this.mats.iron);
      buf.rotation.x = Math.PI / 2;
      buf.position.set(bx, 0.66, 2.9);
      grp.add(buf);
    }
    for (let cb = -3; cb <= 3; cb++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.06), this.mats.iron);
      bar.position.set(cb * 0.22, 0.42, 2.88 - Math.abs(cb) * 0.045);
      bar.rotation.x = -0.58;
      grp.add(bar);
    }

    // Running boards & brass handrails on both sides
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 3.45), this.mats.mahogany);
      board.position.set(side * 0.94, 1.12, 0.85);
      grp.add(board);

      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.1, 8), this.mats.brass);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 0.82, 1.72, 0.85);
      grp.add(rail);
    }

    // Enclosed Heritage Engineer Cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.88, 1.98), this.mats.emerald);
    cab.position.set(0, 1.82, -1.78);
    cab.castShadow = true;
    grp.add(cab);

    // Framed panoramic cab windows (front, back, sides)
    for (const sx of [-1.03, 1.03]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.72), this.mats.glass);
      win.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      win.position.set(sx, 2.12, -1.78);
      grp.add(win);

      // Gold number plate on cab sides
      const plateMat = new THREE.MeshBasicMaterial({
        map: makeCanvasSign(`WILDHORIZON`, `EXPRESS #${trainNum}`, '#1b4b36', '#e0aa3e', 256, 96)
      });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.42), plateMat);
      plate.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      plate.position.set(sx * 1.005, 1.32, -1.78);
      grp.add(plate);
    }

    // Curved cream & mahogany cab roof overhanging cab
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 2.38, 16, 1, false, 0, Math.PI), this.mats.cream);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.scale.set(1.0, 0.34, 0.98);
    roof.position.set(0, 2.75, -1.82);
    roof.castShadow = true;
    grp.add(roof);

    // 6 Rotating Driving Wheels (red centers + silver steel rims) + Oscillating Side Rods!
    const wheelZ = [-1.45, 0.15, 1.55];
    const wheelRadius = 0.42;
    for (const side of [-1, 1]) {
      const rodBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 3.12), this.mats.wheelRim);
      rodBar.position.set(side * 1.04, wheelRadius + 0.1, 0.05);
      rodBar.userData.dynamic = true;
      grp.add(rodBar);
      rods.push({ mesh: rodBar, side, baseX: side * 1.04, baseY: wheelRadius });

      for (const wz of wheelZ) {
        const wGrp = new THREE.Group();
        wGrp.userData.dynamic = true;
        wGrp.position.set(side * 0.86, wheelRadius + TRAIN_RAIL_TOP_Y - 0.16, wz);

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.11, 16), this.mats.wheelRim);
        rim.rotation.z = Math.PI / 2;
        rim.castShadow = true;
        wGrp.add(rim);

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.72, wheelRadius * 0.72, 0.13, 12), this.mats.hubRed);
        hub.rotation.z = Math.PI / 2;
        wGrp.add(hub);

        // Counterweight bar makes rotation vividly readable!
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.15, wheelRadius * 0.75, 0.12), this.mats.brass);
        spoke.position.y = wheelRadius * 0.28;
        wGrp.add(spoke);

        grp.add(wGrp);
        wheels.push({ mesh: wGrp, radius: wheelRadius });
      }
    }

    // Small steam stack anchor for world-space rising steam puffs
    const stackTip = new THREE.Object3D();
    stackTip.position.set(0, 3.08, 2.38);
    stackTip.userData.dynamic = true;
    grp.add(stackTip);

    // Pre-allocate lightweight steam puff meshes for this locomotive
    const steamPuffs = [];
    const puffGeo = new THREE.SphereGeometry(0.28, 7, 6);
    for (let i = 0; i < 12; i++) {
      const mat = this.mats.steam.clone();
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      steamPuffs.push({ mesh, mat, age: i * 0.25, maxAge: 2.6, active: false, vx: 0, vy: 0, vz: 0 });
    }

    // Batch static locomotive body/brass/boiler parts into ~10 draw calls!
    batchStaticMeshes(grp);

    return { grp, wheels, rods, stackTip, steamPuffs, wheelAngle: 0, steamTimer: 0 };
  }

  createCoachMesh(carIdx, trainNum) {
    const grp = new THREE.Group();
    const wheels = [];
    const leftDoors = [];
    const rightDoors = [];
    const seats = [];

    const coachLen = 5.2;
    const halfW = 1.02;

    // Steel underframe & low wooden passenger deck
    const frame = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.24, coachLen), this.mats.iron);
    frame.position.set(0, 0.56, 0);
    frame.castShadow = true;
    grp.add(frame);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 - 0.08, 0.08, coachLen - 0.16), this.mats.mahogany);
    floor.position.set(0, 0.72, 0);
    floor.receiveShadow = true;
    grp.add(floor);

    // Front & rear rubber accordion gangways + drawbar couplers + rear crimson marker taillights on last coach!
    for (const endZ of [-coachLen * 0.5 - 0.24, coachLen * 0.5 + 0.24]) {
      const gangway = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.55, 0.44), this.mats.rubber);
      gangway.position.set(0, 1.55, endZ);
      grp.add(gangway);
    }
    if (carIdx === 2) {
      for (const tx of [-0.74, 0.74]) {
        const tl = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), this.mats.tailLight);
        tl.rotation.y = Math.PI;
        tl.position.set(tx, 1.18, -coachLen * 0.5 - 0.015);
        grp.add(tl);
      }
    }

    // Solid waist-high lower body panels (front/rear + sides leaving wide center doorway opening!)
    for (const endZ of [-coachLen * 0.5 + 0.1, coachLen * 0.5 - 0.1]) {
      const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 1.82, 0.16), this.mats.emerald);
      bulkhead.position.set(0, 1.66, endZ);
      bulkhead.castShadow = true;
      grp.add(bulkhead);
      const endWin = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.65), this.mats.glass);
      endWin.position.set(0, 2.08, endZ > 0 ? endZ + 0.09 : endZ - 0.09);
      endWin.rotation.y = endZ > 0 ? 0 : Math.PI;
      grp.add(endWin);
    }

    // Side walls (open-sided panoramic safari viewing windows + doorway cutout in center!)
    const liveryTex = makeCanvasSign(`WILDHORIZON SAFARI`, `EXPRESS #${trainNum} • CAR ${carIdx + 1}`, '#1b4b36', '#e0aa3e', 256, 72);
    const liveryMat = new THREE.MeshBasicMaterial({ map: liveryTex });

    for (const side of [-1, 1]) {
      // Lower wainscot panels fore & aft of doorway (-0.52..+0.52 doorway gap)
      for (const segZ of [-1.52, 1.52]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 1.98), this.mats.emerald);
        panel.position.set(side * (halfW - 0.06), 1.12, segZ);
        panel.castShadow = true;
        grp.add(panel);

        // Cream beltline + gold trim strip
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 2.0), this.mats.cream);
        trim.position.set(side * (halfW - 0.05), 1.48, segZ);
        grp.add(trim);

        // Clear panoramic viewing window glass
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.88), this.mats.glass);
        glass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        glass.position.set(side * (halfW - 0.02), 2.0, segZ);
        grp.add(glass);

        // Brass safety viewing handrail across open window waist
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6), this.mats.brass);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(side * (halfW + 0.03), 1.62, segZ);
        grp.add(rail);
      }

      // Exterior zoo emblem plaque
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.34), liveryMat);
      plaque.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      plaque.position.set(side * (halfW + 0.01), 1.12, 1.52);
      grp.add(plaque);

      // Vertical mahogany & brass stanchion pillars
      for (const pz of [-2.48, -0.56, 0.56, 2.48]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.85, 0.11), this.mats.mahogany);
        pillar.position.set(side * (halfW - 0.06), 1.72, pz);
        pillar.castShadow = true;
        grp.add(pillar);
      }

      // Animated bi-parting sliding doors (+X = LEFT of travel, -X = RIGHT of travel!)
      const doorArr = side > 0 ? leftDoors : rightDoors;
      for (const dSide of [-1, 1]) {
        const doorLeaf = new THREE.Group();
        doorLeaf.userData.dynamic = true;
        const baseZ = dSide * 0.26;
        doorLeaf.position.set(side * (halfW - 0.02), 1.6, baseZ);

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.88, 0.48), this.mats.cream);
        lower.position.y = -0.36;
        doorLeaf.add(lower);
        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.44), this.mats.glass);
        upper.position.y = 0.48;
        doorLeaf.add(upper);
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.5), this.mats.brass);
        topBar.position.y = 0.88;
        doorLeaf.add(topBar);

        grp.add(doorLeaf);
        doorArr.push({ mesh: doorLeaf, baseZ, slideDir: dSide });
      }
    }

    // Ribbed curved safari canopy roof + raised clerestory skylight
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(halfW + 0.12, halfW + 0.12, coachLen + 0.16, 16, 1, false, 0, Math.PI), this.mats.cream);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.scale.set(1.0, 0.34, 1.0);
    roof.position.set(0, 2.6, 0);
    roof.castShadow = true;
    grp.add(roof);

    const skylight = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, coachLen - 0.8), this.mats.emerald);
    skylight.position.set(0, 2.94, 0);
    grp.add(skylight);

    // 6 Cushioned Safari Bench Seats (3 rows × 2 sides; passengers face slightly toward windows!)
    const seatRows = [-1.75, -0.95, 1.35];
    for (const rz of seatRows) {
      for (const side of [-1, 1]) {
        const seatX = side * 0.48;
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.54), this.mats.mahogany);
        base.position.set(seatX, 1.12, rz);
        grp.add(base);

        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.46), this.mats.cushion);
        pad.position.set(seatX, 1.19, rz);
        grp.add(pad);

        const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.08), this.mats.cushion);
        back.position.set(seatX, 1.42, rz - 0.24);
        grp.add(back);

        seats.push({
          localPos: new THREE.Vector3(seatX, 0.76, rz), // Feet rest cleanly on coach deck!
          side,
          occupant: null
        });
      }
    }

    // 4 Rotating Steel Bogie Wheelsets (front & rear bogies)
    const wheelRadius = 0.31;
    for (const bogieZ of [-1.65, 1.65]) {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.16, 0.92), this.mats.iron);
      bogie.position.set(0, 0.38, bogieZ);
      grp.add(bogie);
      for (const side of [-1, 1]) {
        const wGrp = new THREE.Group();
        wGrp.userData.dynamic = true;
        wGrp.position.set(side * 0.78, wheelRadius + TRAIN_RAIL_TOP_Y - 0.16, bogieZ);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.09, 14), this.mats.wheelRim);
        rim.rotation.z = Math.PI / 2;
        wGrp.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.65, wheelRadius * 0.65, 0.11, 10), this.mats.iron);
        hub.rotation.z = Math.PI / 2;
        wGrp.add(hub);
        const mark = new THREE.Mesh(new THREE.BoxGeometry(0.12, wheelRadius * 0.6, 0.08), this.mats.brass);
        mark.position.y = wheelRadius * 0.25;
        wGrp.add(mark);
        grp.add(wGrp);
        wheels.push({ mesh: wGrp, radius: wheelRadius });
      }
    }

    // Batch static coach frame, pillars, benches, glass & roof into ~10 draw calls!
    batchStaticMeshes(grp);

    return { grp, wheels, leftDoors, rightDoors, seats, coachLen };
  }

  buildTrains() {
    // EXACTLY TWO identical-quality Safari Express trains separated by HALF A ROUTE (~50%)!
    const startStation0 = this.stations[0];
    const startStation1 = this.stations[1];

    const trainConfigs = [
      { id: 'train_1', name: 'Savanna Express #1', num: 1, startS: wrapTrackS(startStation0.stopS + 11.2), startStation: startStation0 },
      { id: 'train_2', name: 'Wildlands Explorer #2', num: 2, startS: wrapTrackS(startStation1.stopS + 11.2), startStation: startStation1 }
    ];

    for (const cfg of trainConfigs) {
      const loco = this.createLocomotiveMesh(cfg.num);
      this.scene.add(loco.grp);

      const coaches = [];
      for (let c = 0; c < 3; c++) {
        const coach = this.createCoachMesh(c, cfg.num);
        this.scene.add(coach.grp);
        coaches.push(coach);
      }

      const saved = this.worldState.trainState?.[cfg.id];
      const hasSaved = saved && Number.isFinite(saved.s);
      const restoredStation = hasSaved && saved.currentStationId
        ? this.stations.find((st) => st.id === saved.currentStationId) || cfg.startStation
        : cfg.startStation;

      const train = {
        id: cfg.id,
        name: cfg.name,
        num: cfg.num,
        s: hasSaved ? wrapTrackS(saved.s) : cfg.startS,
        speed: 0,
        cruiseSpeed: 9.2,      // Relaxed ~33 km/h wildlife sightseeing pace
        state: hasSaved && saved.state && saved.state !== 'locked' ? saved.state : 'boarding',
        currentStation: restoredStation,
        approachStation: null,
        lastStoppedStationId: hasSaved ? (saved.lastStoppedStationId || cfg.startStation.id) : cfg.startStation.id,
        dwellTimer: hasSaved && Number.isFinite(saved.dwellTimer) ? saved.dwellTimer : (7.5 + (cfg.num === 2 ? 1.5 : 0)),
        doorOpen: hasSaved && saved.state === 'boarding' ? 1.0 : 1.0,
        wheelAngle: 0,
        loco,
        coaches,
        carOffsets: [0, -5.85, -11.55, -17.25], // Loco + 3 articulated coaches tightly coupled
        seatsFlat: coaches.flatMap((c, ci) => c.seats.map((st, si) => ({ coach: c, coachIdx: ci, seatIdx: si, seat: st }))),
        brakingSounded: false,
        lastChugPhase: 0,
        lastClackDist: 0,
        hornCooldown: 0
      };

      this.trains.push(train);
      this.applyTrainTransform(train, 0);
    }
  }

  getTotalCapacity() {
    return this.trains.reduce((sum, t) => sum + t.seatsFlat.length, 0);
  }

  getPassengerCount() {
    let c = 0;
    for (const t of this.trains) {
      for (const sf of t.seatsFlat) {
        if (sf.seat.occupant) c++;
      }
    }
    return c;
  }

  syncTrainLockStates() {
    for (const t of this.trains) {
      const unlocked = this.worldState.isTrainUnlocked(t.id);
      t.unlocked = unlocked;
      setGroupGrayscale(t.loco.grp, !unlocked);
      for (const c of t.coaches) setGroupGrayscale(c.grp, !unlocked);
      if (!unlocked) {
        t.speed = 0;
        t.doorOpen = 0;
        t.state = 'locked';
        for (const p of t.loco.steamPuffs) {
          p.active = false;
          p.mesh.visible = false;
        }
      } else if (t.state === 'locked') {
        t.state = 'boarding';
        t.currentStation = t.num === 1 ? this.stations[0] : this.stations[1];
        t.dwellTimer = 6.0;
        t.doorOpen = 0.0;
      }
    }
    for (const [stId, vis] of this.stationVisuals.entries()) {
      const tId = stId === 'east_station' ? 'train_2' : 'train_1';
      const unlocked = this.worldState.isTrainUnlocked(tId);
      setGroupGrayscale(vis.group, !unlocked);
      if (vis.lastUnlocked !== unlocked) {
        vis.lastUnlocked = unlocked;
        vis.lastCash = -1;
      }
    }
  }

  getBoardingTrainAtStation(stationId) {
    for (const t of this.trains) {
      if (t.unlocked && t.state === 'boarding' && t.doorOpen > 0.72 && t.currentStation?.id === stationId) {
        return t;
      }
    }
    return null;
  }

  claimEmptySeat(train, visitor) {
    if (!train) return null;
    for (const sf of train.seatsFlat) {
      if (!sf.seat.occupant) {
        sf.seat.occupant = visitor;
        return sf;
      }
    }
    return null;
  }

  releaseSeat(seatRef) {
    if (seatRef && seatRef.seat) {
      seatRef.seat.occupant = null;
    }
  }

  // World position of a train's boarding doorway facing the station platform
  getDoorWorldPos(train, coachIdx, station) {
    const coach = train.coaches[coachIdx];
    if (!coach || !station) return { x: train.loco.grp.position.x, z: train.loco.grp.position.z };
    coach.grp.updateMatrixWorld(true);
    // Right-handed coach frame: +X = LEFT (-1 side), -X = RIGHT (+1 side)
    const localDoor = new THREE.Vector3(-station.platformSide * 1.15, 0.42, 0);
    coach.grp.localToWorld(localDoor);
    return { x: localDoor.x, z: localDoor.z };
  }

  // Compute exact seat world transform (matrixWorld already refreshed once per frame in applyTrainTransform!)
  getSeatWorldTransform(seatRef, outPos) {
    const { coach, seat } = seatRef;
    outPos.copy(seat.localPos);
    coach.grp.localToWorld(outPos);
    return {
      x: outPos.x,
      y: outPos.y,
      z: outPos.z,
      coachYaw: coach.grp.rotation.y,
      side: seat.side
    };
  }

  update(dt, manager = null, audio = null) {
    this.simTime += dt;
    const halfLoop = TRAIN_LENGTH * 0.5;
    const minSafeGap = 95.0; // Physically impossible for Train 1 & Train 2 to ever collide!

    for (let ti = 0; ti < this.trains.length; ti++) {
      const t = this.trains[ti];
      const unlocked = this.worldState.isTrainUnlocked(t.id);
      if (!unlocked) {
        // Locked train stays parked motionless in grayscale with doors shut & zero steam!
        t.speed = 0;
        t.doorOpen = 0;
        t.state = 'locked';
        this.applyTrainTransform(t, dt);
        continue;
      }
      if (t.state === 'locked') {
        t.state = 'boarding';
        t.currentStation = t.num === 1 ? this.stations[0] : this.stations[1];
        t.dwellTimer = 6.0;
      }
      const other = this.trains[(ti + 1) % this.trains.length];
      const gapAhead = other.unlocked ? wrapTrackS(other.s - t.s) : halfLoop;
      if (t.hornCooldown > 0) t.hornCooldown -= dt;

      if (t.state === 'boarding') {
        t.speed = 0;
        t.doorOpen = Math.min(1, t.doorOpen + dt * 1.6);
        t.dwellTimer -= dt;
        if (t.dwellTimer <= 0) {
          t.state = 'doors_closing';
          if (audio && manager) {
            const d = Math.hypot(t.loco.grp.position.x - manager.x, t.loco.grp.position.z - manager.z);
            audio.playTrainDoors?.(d, false);
          }
        }
      } else if (t.state === 'doors_closing') {
        t.speed = 0;
        t.doorOpen = Math.max(0, t.doorOpen - dt * 1.8);
        if (t.doorOpen <= 0.01) {
          t.doorOpen = 0;
          t.state = 'moving';
          t.lastStoppedStationId = t.currentStation?.id || null;
          t.currentStation = null;
          t.approachStation = null;
          t.brakingSounded = false;
          if (audio && manager && t.hornCooldown <= 0) {
            const d = Math.hypot(t.loco.grp.position.x - manager.x, t.loco.grp.position.z - manager.z);
            audio.playTrainHorn?.(d);
            t.hornCooldown = 14;
          }
        }
      } else {
        // Compute distance to next station ahead (skip the station we just departed until >25m away!)
        let nextSt = t.approachStation;
        let nextStDist = Infinity;
        if (!nextSt) {
          for (const st of this.stations) {
            const targetS = wrapTrackS(st.stopS + 11.2);
            if (st.id === t.lastStoppedStationId && wrapTrackS(t.s - targetS) < 35) continue;
            const d = wrapTrackS(targetS - t.s);
            if (d > 0.1 && d < nextStDist) {
              nextStDist = d;
              nextSt = st;
            }
          }
        } else {
          nextStDist = wrapTrackS(wrapTrackS(nextSt.stopS + 11.2) - t.s);
        }

        // Half-route spacing governor gently keeps gapAhead close to TRAIN_LENGTH / 2
        const spacingError = gapAhead - halfLoop; // positive = plenty of room ahead, can go slightly faster
        const targetCruise = THREE.MathUtils.clamp(
          t.cruiseSpeed + spacingError * 0.025,
          t.cruiseSpeed * 0.72,
          t.cruiseSpeed * 1.18
        );

        let desiredSpeed = targetCruise;
        if (gapAhead < minSafeGap) {
          desiredSpeed = 0; // Hard safety stop!
        } else if (gapAhead < minSafeGap + 55) {
          desiredSpeed = Math.min(desiredSpeed, ((gapAhead - minSafeGap) / 55) * targetCruise);
        }

        // Natural air-brake approach into upcoming station!
        const brakeZone = 26.0;
        if (nextSt && (nextStDist < brakeZone || t.approachStation)) {
          t.approachStation = nextSt;
          const brakeSpeed = nextStDist > TRAIN_LENGTH * 0.5
            ? 0
            : Math.sqrt(Math.max(0, 2 * 1.95 * Math.max(0, nextStDist - 0.1)));
          desiredSpeed = Math.min(desiredSpeed, brakeSpeed);
          t.state = 'braking';
          if (!t.brakingSounded && audio && manager && t.speed > 2.5) {
            const d = Math.hypot(t.loco.grp.position.x - manager.x, t.loco.grp.position.z - manager.z);
            audio.playTrainBrake?.(d);
            t.brakingSounded = true;
          }
        } else {
          t.state = 'moving';
        }

        // Smooth acceleration & natural braking deceleration
        const maxAccel = 2.2;
        const maxBrake = 2.9;
        if (t.speed < desiredSpeed) {
          t.speed = Math.min(desiredSpeed, t.speed + maxAccel * dt);
        } else {
          t.speed = Math.max(desiredSpeed, t.speed - maxBrake * dt);
        }

        const prevS = t.s;
        const ds = t.speed * dt;
        t.s = wrapTrackS(t.s + ds);
        t.wheelAngle += ds / 0.42;

        // Check clean station stop arrival (coaches centered along 21m platform at stopS + 11.2!)
        if (t.approachStation) {
          const st = t.approachStation;
          const targetS = wrapTrackS(st.stopS + 11.2);
          const remBefore = wrapTrackS(targetS - prevS);
          const remAfter = wrapTrackS(targetS - t.s);
          const crossed = remBefore <= ds + 0.5 && remAfter > TRAIN_LENGTH * 0.5;
          if (crossed || remAfter < 0.75 || (remBefore < 2.2 && t.speed < 0.8)) {
            t.s = targetS;
            t.speed = 0;
            t.state = 'boarding';
            t.currentStation = st;
            t.approachStation = null;
            t.lastStoppedStationId = st.id;
            t.dwellTimer = 10.5;
            if (audio && manager) {
              const d = Math.hypot(t.loco.grp.position.x - manager.x, t.loco.grp.position.z - manager.z);
              audio.playStationChime?.(d);
              audio.playTrainDoors?.(d, true);
            }
          }
        }

        // Crossing approach horn trigger
        if (t.speed > 4.0 && t.hornCooldown <= 0 && audio && manager) {
          for (const cr of this.crossings) {
            const dToC = wrapTrackS(cr.s - t.s);
            if (dToC > 12 && dToC < 20) {
              const distMgr = Math.hypot(cr.x - manager.x, cr.z - manager.z);
              if (distMgr < 42) {
                audio.playTrainHorn?.(distMgr);
                t.hornCooldown = 18;
                break;
              }
            }
          }
        }
      }

      this.applyTrainTransform(t, dt);
      this.updateSteamPuffs(t, dt);
      if (this.worldState.trainState) {
        this.worldState.trainState[t.id] = {
          s: +t.s.toFixed(2),
          state: t.state,
          currentStationId: t.currentStation?.id || null,
          lastStoppedStationId: t.lastStoppedStationId || null,
          dwellTimer: +Math.max(0, t.dwellTimer || 0).toFixed(2)
        };
      }
    }

    // Update all level crossing boom barrier gates, alternating crimson signals, arm LEDs & crossing bell!
    let closestActiveDist = Infinity;
    for (const cr of this.crossings) {
      let approaching = false;
      for (const t of this.trains) {
        const dAhead = wrapTrackS(cr.s - t.s);
        const dBehind = wrapTrackS(t.s - cr.s);
        if (dAhead < 50 || dBehind < 32) {
          approaching = true;
          break;
        }
      }
      cr.active = approaching;

      // Smoothly lower boom arms when approaching (0 -> 1) and lift upright after train clears (1 -> 0)
      if (approaching) {
        cr.gateProgress = Math.min(1, cr.gateProgress + dt * 0.85);
        cr.state = cr.gateProgress >= 0.96 ? 'closed' : 'closing';
      } else {
        cr.gateProgress = Math.max(0, cr.gateProgress - dt * 0.72);
        cr.state = cr.gateProgress <= 0.04 ? 'open' : 'opening';
      }

      const armRot = (cr.gateProgress * cr.gateProgress * (3 - 2 * cr.gateProgress)) * (Math.PI / 2);
      for (let ai = 0; ai < cr.gateArms.length; ai++) {
        cr.gateArms[ai].rotation.z = armRot;
      }

      const flashOn = approaching || cr.gateProgress > 0.08;
      for (const l of cr.lamps) {
        l.mat.emissiveIntensity = flashOn
          ? (Math.sin(this.simTime * 8.5 + l.phase) > 0 ? 2.6 : 0.1)
          : 0.05;
      }
      for (const l of cr.armLamps) {
        l.mat.emissiveIntensity = flashOn
          ? (Math.sin(this.simTime * 7.5 + l.phase) > 0 ? 2.2 : 0.25)
          : 0.05;
      }

      if (flashOn && manager) {
        const dm = Math.hypot(cr.x - manager.x, cr.z - manager.z);
        if (dm < closestActiveDist) closestActiveDist = dm;
      }
    }

    if (audio && manager && closestActiveDist < 42) {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) {
        audio.playCrossingBell?.(closestActiveDist);
        this.bellTimer = 0.56;
      }
    }

    // Update separate train station ticket cash stacks & sign text
    this.updateStationVisuals();

    // Update continuous 3D spatial locomotive chug & track clack audio
    if (audio && manager) {
      let bestTrain = null;
      let bestDist = Infinity;
      for (const t of this.trains) {
        const d = Math.hypot(t.loco.grp.position.x - manager.x, t.loco.grp.position.z - manager.z);
        if (d < bestDist) {
          bestDist = d;
          bestTrain = t;
        }
      }
      if (bestTrain) {
        const onboard = bestTrain.seatsFlat.reduce((s, sf) => s + (sf.seat.occupant ? 1 : 0), 0);
        audio.updateTrainAudio?.(dt, {
          dist: bestDist,
          speed: bestTrain.speed,
          onboard
        });
      }
    }
  }

  applyTrainTransform(train, dt) {
    // Update locomotive + 3 coaches directly (zero per-frame array allocation, single matrixWorld sync per car!)
    for (let idx = -1; idx < train.coaches.length; idx++) {
      const isLoco = idx === -1;
      const coach = isLoco ? null : train.coaches[idx];
      const obj = isLoco ? train.loco.grp : coach.grp;
      const offset = train.carOffsets[idx + 1];
      const halfBogie = isLoco ? 1.55 : 1.65;

      const carS = wrapTrackS(train.s + offset);
      const front = sampleTrackAtDist(carS + halfBogie, this._tmpFront);
      const rear = sampleTrackAtDist(carS - halfBogie, this._tmpRear);
      const mid = sampleTrackAtDist(carS, this._tmpSamp);

      const mx = (front.x + rear.x) * 0.5;
      const mz = (front.z + rear.z) * 0.5;
      const yaw = Math.atan2(front.x - rear.x, front.z - rear.z);
      const baseY = getTerrainHeight(mx, mz);
      // Subtle realistic vertical suspension heave synced to rail joints while moving
      const heave = train.speed > 0.2
        ? Math.sin(train.s * 0.95 + offset * 0.5) * 0.012 * Math.min(1, train.speed / 6)
        : 0;
      const roll = THREE.MathUtils.clamp(-mid.curvature * train.speed * train.speed * 0.018, -0.055, 0.055);

      obj.position.set(mx, baseY + 0.16 + heave, mz);
      obj.rotation.set(0, yaw, roll);
      obj.updateMatrixWorld(false);

      if (isLoco) {
        for (const w of train.loco.wheels) {
          w.mesh.rotation.x = train.wheelAngle;
        }
        for (const rod of train.loco.rods) {
          const crankR = 0.16;
          rod.mesh.position.y = rod.baseY + TRAIN_RAIL_TOP_Y - 0.16 + Math.sin(train.wheelAngle) * crankR;
          rod.mesh.position.z = 0.05 + Math.cos(train.wheelAngle) * crankR;
        }
      } else {
        const cAngle = train.wheelAngle * (0.42 / 0.31);
        for (const w of coach.wheels) {
          w.mesh.rotation.x = cAngle;
        }
        const openLeft = train.currentStation?.platformSide === -1 ? train.doorOpen : 0;
        const openRight = train.currentStation?.platformSide === 1 ? train.doorOpen : 0;
        for (const d of coach.leftDoors) {
          d.mesh.position.z = d.baseZ + d.slideDir * openLeft * 0.44;
        }
        for (const d of coach.rightDoors) {
          d.mesh.position.z = d.baseZ + d.slideDir * openRight * 0.44;
        }
      }
    }
  }

  updateSteamPuffs(train, dt) {
    const loco = train.loco;
    loco.steamTimer -= dt;
    const emitInterval = train.speed > 1.0 ? 0.18 : 0.42;
    if (loco.steamTimer <= 0) {
      loco.steamTimer = emitInterval;
      const puff = loco.steamPuffs.find((p) => !p.active);
      if (puff) {
        const wp = new THREE.Vector3();
        loco.stackTip.getWorldPosition(wp);
        puff.mesh.position.copy(wp);
        puff.mesh.scale.setScalar(0.55);
        puff.mesh.visible = true;
        puff.age = 0;
        puff.active = true;
        puff.vx = (Math.random() - 0.5) * 0.45 + 0.35;
        puff.vy = 1.9 + Math.random() * 0.7;
        puff.vz = (Math.random() - 0.5) * 0.45;
      }
    }
    for (const p of loco.steamPuffs) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const k = p.age / p.maxAge;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * (1 - k * 0.45) * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(0.55 + k * 2.1);
      p.mat.opacity = 0.42 * (1 - k) * (1 - k);
    }
  }

  updateStationVisuals() {
    for (const [id, vis] of this.stationVisuals.entries()) {
      const state = this.worldState.trainCounters?.[id];
      if (!state) continue;
      const tId = id === 'east_station' ? 'train_2' : 'train_1';
      const unlocked = this.worldState.isTrainUnlocked(tId);
      const hired = this.worldState.hasCounterMan(vis.staffId);
      if (vis.counterMan) {
        vis.counterMan.visible = hired && unlocked;
        if (hired && unlocked) animateCounterMan(vis.counterMan, this.simTime, id === 'east_station' ? 1.4 : 0.2);
      }
      const cash = state.cash;
      if (cash === vis.lastCash && vis.lastUnlocked === unlocked) continue;
      vis.lastCash = cash;
      vis.lastUnlocked = unlocked;
      updateMoneyTray(vis.moneyTray, unlocked ? cash : 0, state.ticketPrice || 60);

      const ctx = vis.signCtx;
      if (!unlocked) {
        const uPrice = getTrainUnlockPrice(tId);
        ctx.fillStyle = '#1b1d22';
        ctx.fillRect(0, 0, 512, 148);
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 496, 132);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 32px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`TRAIN ${tId === 'train_1' ? '1' : '2'} • LOCKED`, 256, 62);
        ctx.fillStyle = '#e5e7eb';
        ctx.font = 'bold 26px Inter, sans-serif';
        ctx.fillText(`UNLOCK FOR ${formatINR(uPrice)}`, 256, 112);
      } else {
        ctx.fillStyle = '#173d2c';
        ctx.fillRect(0, 0, 512, 148);
        ctx.strokeStyle = cash > 0 ? '#f5b942' : '#34d399';
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 496, 132);
        ctx.fillStyle = '#faf4e6';
        ctx.font = 'bold 34px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${vis.st.shortName.toUpperCase()} TICKET`, 256, 64);
        ctx.fillStyle = cash > 0 ? '#f5b942' : '#34d399';
        ctx.font = 'bold 26px Inter, sans-serif';
        ctx.fillText(`${formatINR(vis.st.ticketPrice)} • COLLECT: ${formatINR(cash)}`, 256, 112);
      }
      vis.signTex.needsUpdate = true;
    }
  }
}
