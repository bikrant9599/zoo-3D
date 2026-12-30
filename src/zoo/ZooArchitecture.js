import * as THREE from 'three';
import {
  BENCH_SPOTS,
  BOLLARD_SPOTS,
  EXIT_GATE,
  PATH_ROUTES,
  PEDESTRIAN_ONLY_ROUTES,
  PLAZA_SPOTS,
  QUEUE_SLOTS,
  ROAD_DIVIDER_OFFSET,
  STREETLIGHT_SPOTS,
  ZOO_WALL_BOUNDS,
  getTerrainHeight,
  registerPavedApron
} from './ZooLayout.js';
import { batchStaticMeshes } from '../core/MeshBatcher.js';
import { applyWorldZoneGrayscale } from '../core/WorldZoneShader.js';
import { addStaticWallOBB } from '../core/CollisionWorld.js';
import { createMoneyTray, updateMoneyTray } from './MoneyPileHelper.js';
import { createCounterManNPC } from './CounterStaffHelper.js';

function makeSignTexture(title, subtitle, bg = '#1e352f', border = '#f5b942') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#fdf7e3';
  ctx.font = 'bold 42px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 74);
  ctx.fillStyle = border;
  ctx.font = '600 26px Inter, sans-serif';
  ctx.fillText(subtitle, 256, 122);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ZooArchitecture {
  constructor(scene, textures, envSystem, worldState) {
    this.scene = scene;
    this.textures = textures;
    this.envSystem = envSystem;
    this.worldState = worldState;
    this.cashVisuals = {};
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'architecture_root';
    this.scene.add(this.rootGroup);

    this.buildWalkingPaths();
    this.buildParkingLot();
    this.buildEntranceAndQueue();
    this.buildExitGateAndPlaza();
    this.buildPerimeterBoundaryWall();
    this.buildFoodCourtAndWashrooms();
    this.buildLakeBoardwalk();
    this.buildPathPropsAndStreetlamps();

    // Apply world-position grayscale shader across roads, curbs, plazas, walls, washrooms, benches & lamps!
    const seenArchMats = new Set();
    this.rootGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!seenArchMats.has(m)) {
          seenArchMats.add(m);
          applyWorldZoneGrayscale(m, 'arch');
        }
      }
    });

    // Collapse thousands of static fence bars/posts/benches/bollards/curbs into ~25 batched draw calls!
    batchStaticMeshes(this.rootGroup);
  }

  buildWalkingPaths() {
    const pathMat = new THREE.MeshStandardMaterial({
      map: this.textures.pathColor,
      bumpMap: this.textures.pathBump,
      bumpScale: 0.048,
      roughnessMap: this.textures.pathRoughness || null,
      aoMap: this.textures.pathAO || null,
      aoMapIntensity: 0.34,
      roughness: this.textures.pathRoughness ? 1.0 : 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    const curbMat = new THREE.MeshStandardMaterial({
      color: '#6b7073',
      roughness: 0.92
    });

    // Pre-sample every vehicle route centerline so road markings cleanly drop out inside ANY other road overlap!
    const routeSampleLists = PATH_ROUTES.map((r) => {
      const vc = new THREE.CatmullRomCurve3(r.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.35);
      const cnt = Math.max(12, Math.ceil(vc.getLength() / 1.8));
      const pts = [];
      for (let i = 0; i <= cnt; i++) {
        const p = vc.getPointAt(i / cnt);
        pts.push([p.x, p.z]);
      }
      return { id: r.id, hw: r.width * 0.5, pts };
    });
    const isInsideOtherRoad = (routeId, px, pz, pad = 0.25) => {
      for (let ri = 0; ri < routeSampleLists.length; ri++) {
        const o = routeSampleLists[ri];
        if (o.id === routeId) continue;
        const maxD = o.hw + pad;
        const maxD2 = maxD * maxD;
        for (let k = 0; k < o.pts.length; k++) {
          const dx = px - o.pts[k][0];
          const dz = pz - o.pts[k][1];
          if (dx * dx + dz * dz < maxD2) return true;
        }
      }
      return false;
    };

    PATH_ROUTES.forEach((route, routeIdx) => {
      // Unique compact micro-elevation per route keeps EVERY road, lane tint & divider strictly below circular plazas!
      const roadY = 0.060 + routeIdx * 0.0016;
      const curbY = roadY - 0.012;
      const vecs = route.points.map(([x, z]) => new THREE.Vector3(x, roadY, z));
      const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
      const length = curve.getLength();
      const segs = Math.max(12, Math.ceil(length * 1.4));
      const halfW = route.width * 0.5;

      const positions = [];
      const uvs = [];
      const indices = [];

      const curbPos = [];
      const curbIdx = [];

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const pt = curve.getPointAt(t);
        const tan = curve.getTangentAt(t).normalize();
        const norm = new THREE.Vector3(-tan.z, 0, tan.x);

        const lx = pt.x - norm.x * halfW;
        const lz = pt.z - norm.z * halfW;
        const rx = pt.x + norm.x * halfW;
        const rz = pt.z + norm.z * halfW;

        positions.push(lx, roadY, lz, rx, roadY, rz);
        const uCoord = (t * length) / 5.0;
        uvs.push(0, uCoord, 1, uCoord);

        // Granite curb shoulders tucked cleanly under roadY so curbs never slice across intersections!
        const clx = pt.x - norm.x * (halfW + 0.32);
        const clz = pt.z - norm.z * (halfW + 0.32);
        const crx = pt.x + norm.x * (halfW + 0.32);
        const crz = pt.z + norm.z * (halfW + 0.32);
        curbPos.push(clx, curbY, clz, lx, curbY, lz, rx, curbY, rz, crx, curbY, crz);

        if (i < segs) {
          const a = i * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

          const cBase = i * 4;
          curbIdx.push(cBase, cBase + 1, cBase + 4, cBase + 1, cBase + 5, cBase + 4);
          curbIdx.push(cBase + 2, cBase + 3, cBase + 6, cBase + 3, cBase + 7, cBase + 6);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, pathMat);
      mesh.receiveShadow = true;
      this.rootGroup.add(mesh);

      const curbGeo = new THREE.BufferGeometry();
      curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
      curbGeo.setIndex(curbIdx);
      curbGeo.computeVertexNormals();
      const curbMesh = new THREE.Mesh(curbGeo, curbMat);
      curbMesh.receiveShadow = true;
      this.rootGroup.add(curbMesh);

      // Divided Car / Customer Road Markings on every internal vehicle road:
      //  - Subtle darker tarmac car-lane surface strip (+norm side)
      //  - Crisp yellow traffic divider line (ROAD_DIVIDER_OFFSET) cleanly stopping outside circular plazas!
      if (!PEDESTRIAN_ONLY_ROUTES.has(route.id)) {
        const lineHalf = 0.085;
        const lineY = roadY + 0.012;
        const carTintY = roadY + 0.005;
        const divPos = [];
        const divIdx = [];
        const carPos = [];
        const carIdx = [];
        const inPlaza = [];

        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const pt = curve.getPointAt(t);
          const tan = curve.getTangentAt(t).normalize();
          const norm = new THREE.Vector3(-tan.z, 0, tan.x);

          let insideMask = false;
          for (let p = 0; p < PLAZA_SPOTS.length; p++) {
            const pl = PLAZA_SPOTS[p];
            if (Math.hypot(pt.x - pl.x, pt.z - pl.z) < pl.r + 0.45) {
              insideMask = true;
              break;
            }
          }
          if (!insideMask) {
            insideMask = isInsideOtherRoad(route.id, pt.x, pt.z, 0.2);
          }
          inPlaza.push(insideMask);

          const c0 = ROAD_DIVIDER_OFFSET - lineHalf;
          const c1 = ROAD_DIVIDER_OFFSET + lineHalf;
          divPos.push(
            pt.x + norm.x * c0, lineY, pt.z + norm.z * c0,
            pt.x + norm.x * c1, lineY, pt.z + norm.z * c1
          );
          const k0 = ROAD_DIVIDER_OFFSET + 0.14;
          const k1 = halfW - 0.14;
          carPos.push(
            pt.x + norm.x * k0, carTintY, pt.z + norm.z * k0,
            pt.x + norm.x * k1, carTintY, pt.z + norm.z * k1
          );

          if (i < segs) {
            const a = i * 2;
            carIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            divIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }

        // Remove any divider / lane tint quad overlapping a circular roundabout plaza!
        for (let k = divIdx.length - 6; k >= 0; k -= 6) {
          const segIdx = divIdx[k] >> 1;
          if (inPlaza[segIdx] || inPlaza[segIdx + 1]) {
            divIdx.splice(k, 6);
            carIdx.splice(k, 6);
          }
        }

        if (!this._carLaneMat) {
          this._carLaneMat = new THREE.MeshStandardMaterial({
            color: '#484f56',
            roughness: 0.9,
            metalness: 0.03,
            transparent: true,
            opacity: 0.34,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1
          });
          this._dividerLineMat = new THREE.MeshBasicMaterial({
            color: '#f5c542',
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2
          });
        }

        if (carIdx.length > 0) {
          const carLaneGeo = new THREE.BufferGeometry();
          carLaneGeo.setAttribute('position', new THREE.Float32BufferAttribute(carPos, 3));
          carLaneGeo.setIndex(carIdx);
          carLaneGeo.computeVertexNormals();
          const carLaneMesh = new THREE.Mesh(carLaneGeo, this._carLaneMat);
          carLaneMesh.receiveShadow = true;
          this.rootGroup.add(carLaneMesh);
        }

        if (divIdx.length > 0) {
          const divGeo = new THREE.BufferGeometry();
          divGeo.setAttribute('position', new THREE.Float32BufferAttribute(divPos, 3));
          divGeo.setIndex(divIdx);
          const divMesh = new THREE.Mesh(divGeo, this._dividerLineMat);
          this.rootGroup.add(divMesh);
        }
      }
    });

    // Circular stone plazas physically ABOVE every road ribbon, lane tint & divider line (zero bleed-through at any angle!)
    const plazaMat = pathMat.clone();
    plazaMat.polygonOffsetFactor = -4;
    plazaMat.polygonOffsetUnits = -4;
    PLAZA_SPOTS.forEach((p, idx) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(p.r, 28), plazaMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, 0.122 + idx * 0.0004, p.z);
      m.receiveShadow = true;
      this.rootGroup.add(m);
    });
  }

  buildParkingLot() {
    const grp = new THREE.Group();
    const lotMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      roughness: 0.88,
      metalness: 0.05
    });

    const lot = new THREE.Mesh(new THREE.BoxGeometry(66, 0.14, 34), lotMat);
    lot.position.set(0, 0.04, -122);
    lot.receiveShadow = true;
    grp.add(lot);

    // Concrete Perimeter Curb
    const curbMat = new THREE.MeshStandardMaterial({ color: '#9ea3a6', roughness: 0.9 });
    const curbN = new THREE.Mesh(new THREE.BoxGeometry(66.8, 0.28, 0.6), curbMat);
    curbN.position.set(0, 0.14, -139.2);
    grp.add(curbN);

    // Painted White Parking Bay Lines
    const lineMat = new THREE.MeshBasicMaterial({ color: '#e6e8ea' });
    for (let x = -28; x <= 28; x += 4.5) {
      if (Math.abs(x) < 5) continue; // Center aisle
      const line1 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 6.2), lineMat);
      line1.rotation.x = -Math.PI / 2;
      line1.position.set(x, 0.12, -133);
      grp.add(line1);

      const line2 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 6.2), lineMat);
      line2.rotation.x = -Math.PI / 2;
      line2.position.set(x, 0.12, -112);
      grp.add(line2);
    }

    // 2 Safari Tour Buses (just like in the back of the reference image!)
    grp.add(this.createTourBus(-18, -132, Math.PI * 0.02));
    grp.add(this.createTourBus(18, -132, -Math.PI * 0.02));

    // Visitor Cars & SUVs
    const carColors = ['#2d5d8a', '#9c2c2c', '#3c6e47', '#d1d5db', '#b58932', '#343a40', '#5a4e7c'];
    const carSpots = [
      [-24, -112, 0], [-15, -112, 0], [-10.5, -112, 0],
      [10.5, -112, 0], [15, -112, 0], [24, -112, 0], [-25, -132, Math.PI]
    ];
    carSpots.forEach(([cx, cz, ry], i) => {
      grp.add(this.createCar(cx, cz, ry, carColors[i % carColors.length]));
    });

    this.rootGroup.add(grp);
  }

  createTourBus(x, z, ry) {
    const bus = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#eef2f5', roughness: 0.35, metalness: 0.25 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#2b7a78', roughness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2b38', roughness: 0.15, metalness: 0.65 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1c1e21', roughness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.6, 2.9), bodyMat);
    chassis.position.y = 1.7;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bus.add(chassis);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.64, 0.45, 2.94), stripeMat);
    stripe.position.y = 1.1;
    bus.add(stripe);

    const windows = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.95, 2.96), glassMat);
    windows.position.y = 2.25;
    bus.add(windows);

    const ac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 1.8), bodyMat);
    ac.position.set(-0.6, 3.12, 0);
    bus.add(ac);

    for (const wx of [-3.1, 3.1]) {
      for (const wz of [-1.42, 1.42]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.32, 14), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.52, wz);
        bus.add(w);
      }
    }
    bus.position.set(x, 0.08, z);
    bus.rotation.y = ry;
    return bus;
  }

  createCar(x, z, ry, colorHex) {
    const car = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.4 });
    const glass = new THREE.MeshStandardMaterial({ color: '#1a2733', roughness: 0.12, metalness: 0.7 });
    const tire = new THREE.MeshStandardMaterial({ color: '#1d1f21', roughness: 0.88 });

    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.3), paint);
    lower.position.y = 0.65;
    lower.castShadow = true;
    car.add(lower);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.68, 2.2), paint);
    cabin.position.set(0, 1.32, -0.15);
    cabin.castShadow = true;
    car.add(cabin);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.52, 1.95), glass);
    win.position.set(0, 1.3, -0.15);
    car.add(win);

    for (const wx of [-0.95, 0.95]) {
      for (const wz of [-1.35, 1.35]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), tire);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        car.add(w);
      }
    }
    car.position.set(x, 0.08, z);
    car.rotation.y = ry;
    return car;
  }

  buildEntranceAndQueue() {
    const grp = new THREE.Group();

    // 1. Paved Queue & Entrance Forecourt Pad
    const padMat = new THREE.MeshStandardMaterial({
      map: this.textures.pathColor,
      bumpMap: this.textures.pathBump,
      bumpScale: 0.03,
      roughness: 0.86
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.08, 29), padMat);
    pad.position.set(0, 0.015, -87.5);
    pad.receiveShadow = true;
    grp.add(pad);

    // 2. Main Entrance Lodge & Grand Zoo Gate (inspired by reference image's dark-roof timber lodge!)
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#8f6b4b', roughness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: '#8d9296', roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ map: this.textures.shingles, roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#ece7dc', roughness: 0.6 });

    // Left & Right Lodge Wings flanking the central 8.6m walkthrough portal
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(8.6, 5.2, 8.2), wallMat);
      wing.position.set(side * 8.6, 2.6, -75.5);
      wing.castShadow = true;
      wing.receiveShadow = true;
      grp.add(wing);

      const base = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.4, 8.4), stoneMat);
      base.position.set(side * 8.6, 0.7, -75.5);
      base.castShadow = true;
      grp.add(base);
    }

    // Central Gate Bridge / Archway Header
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.4, 8.2), wallMat);
    archTop.position.set(0, 5.0, -75.5);
    archTop.castShadow = true;
    grp.add(archTop);

    // Pitched Lodge Roof across entire Entrance Complex
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-14.2, 0);
    roofShape.lineTo(0, 4.4);
    roofShape.lineTo(14.2, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 9.8, bevelEnabled: false });
    roofGeo.translate(0, 0, -4.9);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 5.2, -75.5);
    roof.castShadow = true;
    roof.receiveShadow = true;
    grp.add(roof);

    // Central Gable Dormer Accent
    const dormer = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.2, 4), roofMat);
    dormer.rotation.y = Math.PI / 4;
    dormer.position.set(0, 7.6, -72.5);
    dormer.castShadow = true;
    grp.add(dormer);

    // Grand Zoo Signboard (Front & Back facing)
    const signTex = makeSignTexture('WILDHORIZON ZOO', 'SANCTUARY & WILDLIFE PARK');
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.4, 0.35), signMat);
    signBoard.position.set(0, 5.2, -71.2);
    grp.add(signBoard);

    const signBoardBack = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.4, 0.35), signMat);
    signBoardBack.position.set(0, 5.2, -79.8);
    grp.add(signBoardBack);

    // Warm Glowing Lodge Windows (Night Lights!)
    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffe4a8',
      emissive: '#ffb84d',
      emissiveIntensity: 0.15,
      roughness: 0.2
    });
    for (const sx of [-10.2, -6.4, 6.4, 10.2]) {
      const winF = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), winMat);
      winF.position.set(sx, 3.2, -71.35);
      grp.add(winF);
      const winB = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), winMat);
      winB.rotation.y = Math.PI;
      winB.position.set(sx, 3.2, -79.65);
      grp.add(winB);
    }

    // 3. Hollow Main Entrance Ticket Booth with animated RIGHT (+X) hinged door!
    const boothMat = new THREE.MeshStandardMaterial({ color: '#1f4e5f', roughness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#9ed5e8', transparent: true, opacity: 0.55, roughness: 0.1 });
    const tbX = 1.5, tbZ = -79.2, tbW = 2.4, tbD = 2.2, tbT = 0.12;
    const tbGrp = new THREE.Group();
    tbGrp.position.set(tbX, 0, tbZ);
    grp.add(tbGrp);

    const tbFloor = new THREE.Mesh(new THREE.BoxGeometry(tbW, 0.08, tbD), trimMat);
    tbFloor.position.set(0, 0.04, 0);
    tbGrp.add(tbFloor);

    // Front (+Z), Back (-Z), Left (-X) CLOSED walls
    const tbFront = new THREE.Mesh(new THREE.BoxGeometry(tbW, 1.15, tbT), boothMat);
    tbFront.position.set(0, 0.58, tbD * 0.5 - tbT * 0.5);
    tbFront.castShadow = true;
    tbGrp.add(tbFront);
    const tbFrontG = new THREE.Mesh(new THREE.BoxGeometry(tbW - 0.24, 1.1, 0.04), glassMat);
    tbFrontG.position.set(0, 1.75, tbD * 0.5 - tbT * 0.5);
    tbGrp.add(tbFrontG);

    const tbBack = new THREE.Mesh(new THREE.BoxGeometry(tbW, 1.15, tbT), boothMat);
    tbBack.position.set(0, 0.58, -tbD * 0.5 + tbT * 0.5);
    tbBack.castShadow = true;
    tbGrp.add(tbBack);
    const tbBackG = new THREE.Mesh(new THREE.BoxGeometry(tbW - 0.24, 1.1, 0.04), glassMat);
    tbBackG.position.set(0, 1.75, -tbD * 0.5 + tbT * 0.5);
    tbGrp.add(tbBackG);

    const tbLeft = new THREE.Mesh(new THREE.BoxGeometry(tbT, 1.15, tbD - tbT * 2), boothMat);
    tbLeft.position.set(-tbW * 0.5 + tbT * 0.5, 0.58, 0);
    tbLeft.castShadow = true;
    tbGrp.add(tbLeft);
    const tbLeftG = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.1, tbD - 0.28), glassMat);
    tbLeftG.position.set(-tbW * 0.5 + tbT * 0.5, 1.75, 0);
    tbGrp.add(tbLeftG);

    for (const px of [-tbW * 0.5 + 0.08, tbW * 0.5 - 0.08]) {
      for (const pz of [-tbD * 0.5 + 0.08, tbD * 0.5 - 0.08]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), boothMat);
        col.position.set(px, 1.3, pz);
        col.castShadow = true;
        tbGrp.add(col);
      }
    }

    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 2.8), trimMat);
    boothRoof.position.set(1.5, 2.7, -79.2);
    grp.add(boothRoof);

    // Save door metadata so CollisionWorld attaches thin walls + RIGHT hinged door
    this._tbMeta = { tbGrp, tbX, tbZ, tbW, tbD, boothMat, glassMat };

    const entrySignMat = new THREE.MeshBasicMaterial({ map: makeSignTexture('ZOO ENTRY', 'TICKET ₹100 • ENTRY ONLY', '#14323d', '#34d399') });
    const ticketSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.82, 0.12),
      [boothMat, boothMat, boothMat, boothMat, entrySignMat, entrySignMat]
    );
    ticketSign.position.set(1.5, 3.30, -79.2);
    grp.add(ticketSign);
    for (const sx of [0.65, 2.35]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.25, 0.08), boothMat);
      post.position.set(sx, 2.86, -79.2);
      grp.add(post);
    }

    // Turnstiles at the entrance passage (x = -1.5, z = -78.2)
    const steelMat = new THREE.MeshStandardMaterial({ color: '#b8c2c9', metalness: 0.75, roughness: 0.25 });
    for (const tx of [-2.4, -0.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 0.9), steelMat);
      post.position.set(tx, 0.55, -78.0);
      post.castShadow = true;
      grp.add(post);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8), steelMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(tx + (tx < -1.5 ? 0.42 : -0.42), 0.85, -78.0);
      grp.add(arm);
    }

    // 4. Long Zig-Zag Customer Waiting Queue Stanchions & Open Central Entrance Gate
    const postMat = new THREE.MeshStandardMaterial({ color: '#1b5f73', metalness: 0.6, roughness: 0.35 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#e3a634', roughness: 0.45 });

    const rails = [
      // South Entrance Boundary at z = -98.5: TWO clean wings leaving a 4.2m central entrance opening (x: -2.1 .. +2.1)
      { z: -98.5, x0: -7.2, x1: -2.1 },
      { z: -98.5, x0: 2.1, x1: 7.2 },
      // Serpentine interior queue dividers (completely clear of all turn openings)
      { z: -94.5, x0: -4.4, x1: 7.2 },
      { z: -90.5, x0: -7.2, x1: 4.4 },
      { z: -86.5, x0: -4.4, x1: 7.2 },
      // North Ticket Counter exit boundary at z = -82.5 (3.6m opening at x: -3.2 .. +0.4)
      { z: -82.5, x0: -7.2, x1: -3.2 },
      { z: -82.5, x0: 0.4, x1: 7.2 }
    ];
    for (const r of rails) {
      const len = Math.abs(r.x1 - r.x0);
      const midX = (r.x0 + r.x1) * 0.5;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 8), railMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(midX, 0.92, r.z);
      bar.castShadow = true;
      grp.add(bar);

      const segs = Math.max(2, Math.round(len / 2.6));
      for (let i = 0; i <= segs; i++) {
        const px = r.x0 + (r.x1 - r.x0) * (i / segs);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.0, 8), postMat);
        st.position.set(px, 0.5, r.z);
        st.castShadow = true;
        grp.add(st);
      }
    }

    // Side queue boundaries (left/right outer rails + right-side entry chute guide rail x=2.1)
    for (const sx of [-7.2, 7.2]) {
      const sideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 16, 8), railMat);
      sideBar.rotation.x = Math.PI / 2;
      sideBar.position.set(sx, 0.92, -90.5);
      grp.add(sideBar);
    }
    const entryGuideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 4.0, 8), railMat);
    entryGuideBar.rotation.x = Math.PI / 2;
    entryGuideBar.position.set(2.1, 0.92, -96.5);
    grp.add(entryGuideBar);

    // Welcoming Queue Entrance Gateway Archway directly aligned with parking_walk (x: -2.1 .. +2.1, z = -98.5)
    const archMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#5c3d28', roughness: 0.8 });
    for (const gx of [-2.1, 2.1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.95, 0.26), archMat);
      pillar.position.set(gx, 1.48, -98.5);
      pillar.castShadow = true;
      grp.add(pillar);
    }
    const gateHeader = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.28, 0.32), archMat);
    gateHeader.position.set(0, 2.95, -98.5);
    gateHeader.castShadow = true;
    grp.add(gateHeader);

    const entryBanner = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.68, 0.14),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('ZOO ENTRANCE', 'TICKET QUEUE', '#18404d', '#f5b942') })
    );
    entryBanner.position.set(0, 3.25, -98.5);
    grp.add(entryBanner);

    // Outer Pergola Corner Columns (placed outside walkway edge so they never obstruct entrance view or path)
    const pergolaMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#6b4930', roughness: 0.85 });
    for (const px of [-7.8, 7.8]) {
      for (const pz of [-98.8, -82.2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.32), pergolaMat);
        col.position.set(px, 1.7, pz);
        col.castShadow = true;
        grp.add(col);
      }
    }

    // Keep reference to ticket counter position and add physical uncollected cash tray + 3D badge
    this.ticketCounterPos = new THREE.Vector3(1.5, 1.15, -77.6);
    this.cashVisuals.ticket = this.createCashStationVisual(grp, 1.5, 1.15, -77.7);

    this.rootGroup.add(grp);
  }

  createCashStationVisual(parentGrp, x, y, z) {
    const trayGrp = new THREE.Group();
    trayGrp.userData.dynamic = true;
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.08, 0.55),
      new THREE.MeshStandardMaterial({ color: '#3b2c20', roughness: 0.7 })
    );
    trayGrp.add(tray);

    const billMat = new THREE.MeshStandardMaterial({ color: '#3fa35b', roughness: 0.5 });
    const stacks = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.34), billMat);
      s.position.set(-0.27 + i * 0.18, 0.08, 0);
      s.castShadow = true;
      trayGrp.add(s);
      stacks.push(s);
    }

    // Crisp 3D Floating Counter Cash Badge
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(2.6, 0.96, 1);
    sprite.position.set(0, 1.55, 0);
    trayGrp.add(sprite);

      trayGrp.position.set(x, y, z);
    parentGrp.add(trayGrp);
    return { trayGrp, stacks, canvas, ctx, tex, sprite, lastVal: -1 };
  }

  buildExitGateAndPlaza() {
    const grp = new THREE.Group();
    const gx = EXIT_GATE.x;
    const gz = EXIT_GATE.z;

    const padMat = new THREE.MeshStandardMaterial({
      map: this.textures.pathColor,
      bumpMap: this.textures.pathBump,
      bumpScale: 0.03,
      roughness: 0.86
    });
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#8f6b4b', roughness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: '#8d9296', roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ map: this.textures.shingles, roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#1f2830', metalness: 0.7, roughness: 0.35 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c49a45', metalness: 0.65, roughness: 0.35 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#6b472d', roughness: 0.86 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: '#ffe4a8',
      emissive: '#ffb84d',
      emissiveIntensity: 0.16,
      roughness: 0.2
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: '#ffd280',
      emissiveIntensity: 0.22,
      roughness: 0.2
    });
    const greenAccentMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 0.45,
      roughness: 0.35
    });

    // 1. Paved Outer Exit Waiting Courtyard & Inner Approach Pad (flush above grass!)
    const outerPad = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.08, 18.0), padMat);
    outerPad.position.set(gx, 0.025, gz - 9.2);
    outerPad.receiveShadow = true;
    grp.add(outerPad);
    registerPavedApron(gx, gz - 9.2, 8.2, 9.0, 0);

    // Threshold stone apron right beneath the exit portal
    const portalPad = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.085, 8.0), padMat);
    portalPad.position.set(gx, 0.032, gz);
    portalPad.receiveShadow = true;
    grp.add(portalPad);
    registerPavedApron(gx, gz, 4.4, 4.0, 0);

    // 2. Architectural Exit Lodge matching Main Entrance Lodge (left/right wings, 6.2m wide open exit portal!)
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.9, 6.4), wallMat);
      wing.position.set(gx + side * 4.7, 2.45, gz);
      wing.castShadow = true;
      wing.receiveShadow = true;
      grp.add(wing);

      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.25, 6.6), stoneMat);
      base.position.set(gx + side * 4.7, 0.625, gz);
      base.castShadow = true;
      grp.add(base);

      // Warm matching lodge windows (front & back)
      const winF = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), glowMat);
      winF.position.set(gx + side * 4.7, 3.0, gz + 3.22);
      grp.add(winF);
      const winB = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), glowMat);
      winB.rotation.y = Math.PI;
      winB.position.set(gx + side * 4.7, 3.0, gz - 3.22);
      grp.add(winB);
    }

    // Central Exit Archway Header Bridge
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.85, 6.4), wallMat);
    archTop.position.set(gx, 4.45, gz);
    archTop.castShadow = true;
    grp.add(archTop);

    // Pitched Charcoal Shingle Roof spanning entire Exit Lodge
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-7.6, 0);
    roofShape.lineTo(0, 3.1);
    roofShape.lineTo(7.6, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 7.8, bevelEnabled: false });
    roofGeo.translate(0, 0, -3.9);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(gx, 4.9, gz);
    roof.castShadow = true;
    roof.receiveShadow = true;
    grp.add(roof);

    // Dormer Peak matching Main Entrance silhouette
    const dormer = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.1, 4), roofMat);
    dormer.rotation.y = Math.PI / 4;
    dormer.position.set(gx, 6.6, gz + 1.8);
    dormer.castShadow = true;
    grp.add(dormer);

    // Crisp EXIT Signboards on BOTH sides (inside zoo facing departing guests + outside facing parking!)
    const exitInsideTex = makeSignTexture('EXIT  ↑', 'THANK YOU FOR VISITING • TO PARKING', '#134e4a', '#facc15');
    const exitInsideMat = new THREE.MeshBasicMaterial({ map: exitInsideTex });
    const signIn = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.45, 0.2), exitInsideMat);
    signIn.position.set(gx, 4.45, gz + 3.28);
    grp.add(signIn);

    const exitOutTex = makeSignTexture('EXIT ONLY', 'NO ENTRY • MAIN ENTRANCE ←', '#4a1d1f', '#fde047');
    const exitOutMat = new THREE.MeshBasicMaterial({ map: exitOutTex });
    const signOut = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.45, 0.2), exitOutMat);
    signOut.position.set(gx, 4.45, gz - 3.28);
    grp.add(signOut);

    // Subtle green wayfinding light strip under the archway
    const strip = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.18), greenAccentMat);
    strip.position.set(gx, 3.48, gz + 3.15);
    grp.add(strip);

    // 3. One-Way Exit Gate Barrier Posts on outer sides of the wide 6.2m portal (clear 4.4m center path!)
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#c4cdd4', metalness: 0.85, roughness: 0.22 });
    for (const bx of [gx - 2.65, gx + 2.65]) {
      const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 8), chromeMat);
      bPost.position.set(bx, 0.575, gz + 0.4);
      grp.add(bPost);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.06), chromeMat);
      arm.position.set(bx + (bx < gx ? 0.3 : -0.3), 0.92, gz + 0.4);
      grp.add(arm);

      const capLed = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), greenAccentMat);
      capLed.position.set(bx, 1.2, gz + 0.4);
      grp.add(capLed);
    }

    // 4. Outer Courtyard Decorative Perimeter Railing (open South to gate & open West-North to parking walkway!)
    const postMat = new THREE.MeshStandardMaterial({ color: '#1b3830', metalness: 0.55, roughness: 0.4 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#d4a348', roughness: 0.45 });
    const railSpans = [
      // East courtyard fence (full north-south edge)
      { x0: gx + 7.9, z0: gz - 3.6, x1: gx + 7.9, z1: gz - 17.8 },
      // West courtyard fence (leaves opening toward parking path z = -88..-94)
      { x0: gx - 7.9, z0: gz - 3.6, x1: gx - 7.9, z1: gz - 11.2 },
      // North-east courtyard fence leaving wide exit walkway opening on West-North side
      { x0: gx + 7.9, z0: gz - 17.8, x1: gx + 2.6, z1: gz - 17.8 }
    ];
    for (const r of railSpans) {
      const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
      const yaw = -Math.atan2(r.z1 - r.z0, r.x1 - r.x0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), railMat);
      bar.position.set((r.x0 + r.x1) * 0.5, 0.92, (r.z0 + r.z1) * 0.5);
      bar.rotation.y = yaw;
      grp.add(bar);

      const nPosts = Math.max(2, Math.round(len / 3.0));
      for (let i = 0; i <= nPosts; i++) {
        const t = i / nPosts;
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 1.0, 6), postMat);
        p.position.set(r.x0 + (r.x1 - r.x0) * t, 0.5, r.z0 + (r.z1 - r.z0) * t);
        grp.add(p);
      }
    }

    // 5. Outer Waiting Area Benches & Trash Bins (aligned neatly on courtyard edges, clear of center path!)
    for (const [bx, bz, ry] of [
      [gx + 6.4, gz - 7.2, -Math.PI / 2],
      [gx + 6.4, gz - 13.0, -Math.PI / 2],
      [gx - 6.4, gz - 7.2, Math.PI / 2]
    ]) {
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.58), woodMat);
      seat.position.y = 0.48;
      bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 0.09), woodMat);
      back.position.set(0, 0.78, -0.25);
      bench.add(back);
      for (const lx of [-0.75, 0.75]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.52), ironMat);
        leg.position.set(lx, 0.23, 0);
        bench.add(leg);
      }
      bench.position.set(bx, 0.06, bz);
      bench.rotation.y = ry;
      grp.add(bench);
    }

    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.78, 8), postMat);
    bin.position.set(gx + 6.4, 0.45, gz - 15.2);
    grp.add(bin);

    // 6. Heritage Streetlights flanking Exit Courtyard & Inside Approach Path (cleanly off stone curbs!)
    for (const [lx, lz, ry] of [
      [gx - 7.5, gz - 16.5, Math.PI * 0.25],
      [gx + 7.5, gz - 16.5, -Math.PI * 0.25],
      [gx - 7.5, gz - 5.2, Math.PI / 2],
      [gx + 7.5, gz - 5.2, -Math.PI / 2],
      [40.4, -68.2, Math.PI / 2],
      [50.6, -68.2, -Math.PI / 2]
    ]) {
      const lamp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 8), ironMat);
      base.position.y = 0.22;
      lamp.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 4.15, 8), ironMat);
      pole.position.y = 2.3;
      lamp.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.68), ironMat);
      arm.position.set(0, 4.32, 0.3);
      lamp.add(arm);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), bulbMat);
      lantern.position.set(0, 4.18, 0.58);
      lamp.add(lantern);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 8), brassMat);
      cap.position.set(0, 4.4, 0.58);
      lamp.add(cap);
      lamp.position.set(lx, 0, lz);
      lamp.rotation.y = ry;
      grp.add(lamp);
    }

    // 7. Exit Information Board (outside courtyard edge) + Directional Signposts (inside zoo beside path!)
    const infoBoard = new THREE.Group();
    for (const px of [-0.95, 0.95]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.3, 6), woodMat);
      p.position.set(px, 1.15, 0);
      infoBoard.add(p);
    }
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.25, 0.12),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture('EXIT & PARKING INFO', '← PARKING LOT • OPEN 8:30 AM – 4:30 PM', '#18362e', '#f5b942')
      })
    );
    board.position.set(0, 1.85, 0);
    infoBoard.add(board);
    infoBoard.position.set(gx + 5.1, 0.04, gz - 10.1);
    infoBoard.rotation.y = -Math.PI / 2;
    grp.add(infoBoard);

    // Inside Zoo Directional Signpost at Rabbit/Tiger/Exit junction (safely beside walkway!)
    const dirSign = new THREE.Group();
    const dPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 2.6, 6), ironMat);
    dPole.position.y = 1.3;
    dirSign.add(dPole);
    const dBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.85, 0.12),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture('EXIT GATE  ↗', 'TO PARKING LOT', '#134e4a', '#facc15')
      })
    );
    dBoard.position.y = 2.35;
    dirSign.add(dBoard);
    dirSign.position.set(41.2, 0, -46.8);
    dirSign.rotation.y = -0.52;
    grp.add(dirSign);

    // 8. Decorative Planter Boxes & Greenery flanking outer Exit Gate corners (zero path obstruction!)
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3e7a2f', roughness: 0.86, flatShading: true });
    const flowerMats = [
      new THREE.MeshStandardMaterial({ color: '#e03131', roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: '#fcc419', roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: '#ae3ec9', roughness: 0.6 })
    ];
    for (const [px, pz] of [
      [gx - 9.2, gz - 6.0],
      [gx + 9.2, gz - 6.0],
      [gx - 9.2, gz - 11.2],
      [gx + 9.2, gz - 15.8],
      [gx - 4.8, gz + 4.8],
      [gx + 4.8, gz + 4.8]
    ]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 1.6), stoneMat);
      box.position.set(px, 0.21, pz);
      grp.add(box);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), leafMat);
      bush.position.set(px, 0.65, pz);
      bush.scale.set(1.15, 0.72, 1.15);
      grp.add(bush);
      for (let f = 0; f < 4; f++) {
        const ang = (f / 4) * Math.PI * 2 + 0.4;
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 5, 4), flowerMats[(f + Math.round(Math.abs(px))) % 3]);
        fl.position.set(px + Math.cos(ang) * 0.42, 0.92, pz + Math.sin(ang) * 0.42);
        grp.add(fl);
      }
    }

    this.rootGroup.add(grp);
  }

  attachEntryDoor(collisionWorld) {
    if (!this._tbMeta || this._entryAttached) return;
    this._entryAttached = true;
    const { tbGrp, tbX, tbZ, tbW, tbD } = this._tbMeta;
    // Closed Front, Back, Left walls — RIGHT (+X) side permanently OPEN!
    addStaticWallOBB(collisionWorld, 'entry_front', tbX, tbZ, 0, 0, tbD * 0.5 - 0.06, tbW * 0.5, 0.08);
    addStaticWallOBB(collisionWorld, 'entry_back', tbX, tbZ, 0, 0, -tbD * 0.5 + 0.06, tbW * 0.5, 0.08);
    addStaticWallOBB(collisionWorld, 'entry_left', tbX, tbZ, 0, -tbW * 0.5 + 0.06, 0, 0.08, tbD * 0.5);

    this.entryStaff = createCounterManNPC();
    this.entryStaff.position.set(0, 0.08, 0.12);
    this.entryStaff.visible = this.worldState.hasCounterMan('main_entry');
    tbGrp.add(this.entryStaff);

    this.entryMoneyTray = createMoneyTray({ width: 1.08, depth: 0.5 });
    this.entryMoneyTray.root.position.set(0.35, 1.18, tbD * 0.5 + 0.02);
    tbGrp.add(this.entryMoneyTray.root);
    this.entryMeta = { x: tbX, z: tbZ, hw: tbW * 0.5, hd: tbD * 0.5 };
  }

  updateCashVisuals() {
    if (this.entryStaff) {
      const hired = this.worldState.hasCounterMan('main_entry');
      this.entryStaff.visible = hired;
      if (hired) this.entryStaff.rotation.y = Math.sin(performance.now() * 0.002) * 0.22;
    }
    updateMoneyTray(this.entryMoneyTray, this.worldState.ticketCounterCash, 100);
    this.syncCashStation(this.cashVisuals.ticket, this.worldState.ticketCounterCash, 'ENTRY COUNTER');
  }

  syncCashStation(vis, amount, label) {
    if (!vis) return;
    const stackCount = Math.min(4, Math.ceil(amount / 300));
    vis.stacks.forEach((s, idx) => {
      s.visible = idx < stackCount;
    });
    vis.sprite.visible = amount > 0;
    if (vis.lastVal === amount) return;
    vis.lastVal = amount;

    const { ctx, canvas, tex } = vis;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (amount <= 0) {
      tex.needsUpdate = true;
      return;
    }
    ctx.fillStyle = 'rgba(12, 18, 24, 0.86)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 80, 16);
    ctx.fill();
    ctx.strokeStyle = '#f5b942';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#9eb0c0';
    ctx.font = 'bold 18px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 128, 34);

    ctx.fillStyle = '#f5b942';
    ctx.font = 'bold 30px Outfit, sans-serif';
    ctx.fillText(`₹${amount.toLocaleString()}`, 128, 70);
    tex.needsUpdate = true;
  }

  buildPerimeterBoundaryWall() {
    // Realistic 4-sided stone & wrought-iron perimeter fence completely enclosing the zoo!
    // Connects cleanly to West & East Entrance Lodge wings at z = -75.5 (x = ±13)
    const { minX, maxX, minZ, maxZ } = ZOO_WALL_BOUNDS;
    const grp = new THREE.Group();

    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: '#939691',
      roughness: 0.9
    });
    const capMat = new THREE.MeshStandardMaterial({ color: '#6b6f73', roughness: 0.8 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#1b242c', metalness: 0.7, roughness: 0.35 });
    const accentGold = new THREE.MeshStandardMaterial({ color: '#d4a348', metalness: 0.55, roughness: 0.35 });

    const segments = [
      // North Wall West Wing (minX -> -13 at z = minZ)
      { x1: minX, z1: minZ, x2: -13.0, z2: minZ },
      // North Wall East Segment A (+13 -> Exit Gate West Wing at x = 39.2)
      { x1: 13.0, z1: minZ, x2: EXIT_GATE.x - EXIT_GATE.wingOuterHalfW, z2: minZ },
      // North Wall East Segment B (Exit Gate East Wing at x = 51.8 -> maxX)
      { x1: EXIT_GATE.x + EXIT_GATE.wingOuterHalfW, z1: minZ, x2: maxX, z2: minZ },
      // West Boundary Wall
      { x1: minX, z1: minZ, x2: minX, z2: maxZ },
      // East Boundary Wall
      { x1: maxX, z1: minZ, x2: maxX, z2: maxZ },
      // South Boundary Wall
      { x1: minX, z1: maxZ, x2: maxX, z2: maxZ }
    ];

    const spanTarget = 8.0;
    const curbH = 0.75;
    const fenceTop = 2.65;

    for (const seg of segments) {
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const totalLen = Math.hypot(dx, dz);
      const yaw = -Math.atan2(dz, dx);
      const nSpans = Math.max(2, Math.round(totalLen / spanTarget));
      const spanLen = totalLen / nSpans;

      // Stone base curb along full segment
      const curb = new THREE.Mesh(new THREE.BoxGeometry(totalLen, curbH, 0.55), stoneMat);
      curb.position.set((seg.x1 + seg.x2) * 0.5, curbH * 0.5, (seg.z1 + seg.z2) * 0.5);
      curb.rotation.y = yaw;
      curb.castShadow = true;
      curb.receiveShadow = true;
      grp.add(curb);

      // Top & bottom iron rails along full segment
      for (const ry of [curbH + 0.12, fenceTop - 0.15]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(totalLen, 0.1, 0.14), ironMat);
        rail.position.set((seg.x1 + seg.x2) * 0.5, ry, (seg.z1 + seg.z2) * 0.5);
        rail.rotation.y = yaw;
        rail.castShadow = true;
        grp.add(rail);
      }

      // Stone pillars & vertical wrought-iron pickets per span
      for (let i = 0; i <= nSpans; i++) {
        const t = i / nSpans;
        const px = seg.x1 + dx * t;
        const pz = seg.z1 + dz * t;

        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, fenceTop + 0.35, 0.68), stoneMat);
        pillar.position.set(px, (fenceTop + 0.35) * 0.5, pz);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        grp.add(pillar);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.82), capMat);
        cap.position.set(px, fenceTop + 0.42, pz);
        grp.add(cap);

        if (i % 4 === 0) {
          const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), accentGold);
          finial.position.set(px, fenceTop + 0.62, pz);
          grp.add(finial);
        }

        if (i < nSpans) {
          // Vertical iron pickets along this span
          const picketCount = 6;
          for (let k = 1; k <= picketCount; k++) {
            const pt = (i + k / (picketCount + 1)) / nSpans;
            const kx = seg.x1 + dx * pt;
            const kz = seg.z1 + dz * pt;
            const picket = new THREE.Mesh(
              new THREE.CylinderGeometry(0.032, 0.032, fenceTop - curbH, 5),
              ironMat
            );
            picket.position.set(kx, curbH + (fenceTop - curbH) * 0.5, kz);
            grp.add(picket);
          }
        }
      }
    }

    this.rootGroup.add(grp);
  }

  buildFoodCourtAndWashrooms() {
    const grp = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#7d5638', roughness: 0.82 });
    const roofMat = new THREE.MeshStandardMaterial({ map: this.textures.shingles, roughness: 0.78 });

    // Outdoor Umbrella Picnic Tables (Food Shop & Juice Shop buildings are created in ShopSystem.js!)
    const umbrellaColors = ['#e76f51', '#2a9d8f', '#e9c46a', '#457b9d', '#e76f51'];
    const tableSpots = [
      [38, 63], [45, 65], [51, 63], [42, 70], [49, 70]
    ];
    tableSpots.forEach(([tx, tz], i) => {
      const tGrp = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 12), woodMat);
      top.position.y = 0.78;
      top.castShadow = true;
      tGrp.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.78, 8), woodMat);
      leg.position.y = 0.39;
      tGrp.add(leg);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: '#ddd' })
      );
      pole.position.y = 1.4;
      tGrp.add(pole);
      const umb = new THREE.Mesh(
        new THREE.ConeGeometry(1.65, 0.7, 8),
        new THREE.MeshStandardMaterial({ color: umbrellaColors[i], roughness: 0.7, side: THREE.DoubleSide })
      );
      umb.position.y = 2.65;
      umb.castShadow = true;
      tGrp.add(umb);
      tGrp.position.set(tx, 0.05, tz);
      grp.add(tGrp);
    });

    // Washrooms Building (x: 68, z: 59)
    const wc = new THREE.Group();
    const wcStone = new THREE.Mesh(
      new THREE.BoxGeometry(7.0, 3.0, 4.4),
      new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: '#a5a7a1', roughness: 0.88 })
    );
    wcStone.position.y = 1.5;
    wcStone.castShadow = true;
    wcStone.receiveShadow = true;
    wc.add(wcStone);

    const wcRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 1.8, 4), roofMat);
    wcRoof.rotation.y = Math.PI / 4;
    wcRoof.position.y = 3.9;
    wcRoof.castShadow = true;
    wc.add(wcRoof);

    const wcSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 0.9),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('RESTROOMS', 'WASHROOMS & BABY CARE', '#1f3644', '#90e0ef') })
    );
    wcSign.position.set(0, 2.5, 2.25);
    wc.add(wcSign);

    wc.position.set(63.5, 0.05, 51.5);
    wc.rotation.y = 0.22;
    grp.add(wc);

    // Paved cobblestone entrance walkway connecting Washrooms & Baby Care cleanly to junction plaza (66, 62)
    const wcApronMat = new THREE.MeshStandardMaterial({
      map: this.textures.pathColor,
      bumpMap: this.textures.pathBump,
      bumpScale: 0.03,
      roughness: 0.88
    });
    const wcApron = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 8.6), wcApronMat);
    wcApron.position.set(64.8, 0.06, 57.6);
    wcApron.rotation.y = 0.22;
    wcApron.receiveShadow = true;
    grp.add(wcApron);
    registerPavedApron(64.8, 57.6, 2.2, 4.3, 0.22);

    this.rootGroup.add(grp);
  }

  buildLakeBoardwalk() {
    // Wooden lakeside viewing deck jutting over Central Lake (-14, 12)
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#845937', roughness: 0.85 });
    const deck = new THREE.Group();

    const platform = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 5.4), woodMat);
    platform.position.y = 0.22;
    platform.castShadow = true;
    platform.receiveShadow = true;
    deck.add(platform);

    // Timber pilings into the water
    for (const px of [-3.2, 0, 3.2]) {
      for (const pz of [-2.4, 2.4]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 8), woodMat);
        pile.position.set(px, -0.4, pz);
        deck.add(pile);
      }
    }

    // Safety railing
    for (const px of [-3.4, -1.7, 0, 1.7, 3.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), woodMat);
      post.position.set(px, 0.72, -2.55);
      deck.add(post);
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.1, 0.16), woodMat);
    topRail.position.set(0, 1.2, -2.55);
    deck.add(topRail);

    deck.position.set(-4, 0.0, 5);
    deck.rotation.y = 0.48;
    this.rootGroup.add(deck);
  }

  buildPathPropsAndStreetlamps() {
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#784e30', roughness: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#1f262c', metalness: 0.65, roughness: 0.35 });
    const binMat = new THREE.MeshStandardMaterial({ color: '#2b5f44', roughness: 0.65 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff3cf',
      emissive: '#ffbe55',
      emissiveIntensity: 0.2,
      roughness: 0.2
    });

    // Systematically Aligned Benches & Roadside Trash Bins (parallel to road curbs, clear of viewing decks!)
    const padMat = new THREE.MeshStandardMaterial({
      map: this.textures.pathColor,
      bumpMap: this.textures.pathBump,
      bumpScale: 0.03,
      roughness: 0.88
    });
    for (const b of BENCH_SPOTS) {
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.65), woodMat);
      seat.position.y = 0.48;
      seat.castShadow = true;
      bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 0.08), woodMat);
      back.position.set(0, 0.82, -0.28);
      back.rotation.x = -0.15;
      back.castShadow = true;
      bench.add(back);
      for (const lx of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.58), ironMat);
        leg.position.set(lx, 0.24, 0);
        bench.add(leg);
      }
      bench.position.set(b.x, 0.05, b.z);
      bench.rotation.y = b.ry;
      this.rootGroup.add(bench);

      // Paved stone pad directly under the bench connecting cleanly to road curb
      const benchPad = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.06, 1.45), padMat);
      benchPad.position.set(b.x, 0.045, b.z);
      benchPad.rotation.y = b.ry;
      benchPad.receiveShadow = true;
      this.rootGroup.add(benchPad);

      // Trash bin neatly aligned beside bench along the road curb
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.72, 10), binMat);
      bin.position.set(b.x + b.binOffsetX, 0.36, b.z + b.binOffsetZ);
      bin.castShadow = true;
      this.rootGroup.add(bin);
    }

    // Realistic Daytime Decorative Streetlights evenly spaced along walking path curbs
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c49a45', metalness: 0.65, roughness: 0.35 });
    for (const l of STREETLIGHT_SPOTS) {
      const lamp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 8), ironMat);
      base.position.y = 0.22;
      base.castShadow = true;
      lamp.add(base);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 4.15, 8), ironMat);
      pole.position.y = 2.3;
      pole.castShadow = true;
      lamp.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.68), ironMat);
      arm.position.set(0, 4.32, 0.3);
      arm.castShadow = true;
      lamp.add(arm);

      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), bulbMat);
      lantern.position.set(0, 4.18, 0.58);
      lamp.add(lantern);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 8), brassMat);
      cap.position.set(0, 4.4, 0.58);
      lamp.add(cap);

      lamp.position.set(l.x, getTerrainHeight(l.x, l.z), l.z);
      lamp.rotation.y = l.ry;
      this.rootGroup.add(lamp);
    }

    // Curb-Aligned Timber & Copper Pathway Bollards flanking main entrance concourse
    const copperMat = new THREE.MeshStandardMaterial({ color: '#4a3a2b', metalness: 0.4, roughness: 0.55 });
    for (const [bx, bz] of BOLLARD_SPOTS) {
      const bollard = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.85, 8), copperMat);
      post.position.y = 0.42;
      post.castShadow = true;
      bollard.add(post);

      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 8), bulbMat);
      glow.position.y = 0.92;
      bollard.add(glow);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 8), copperMat);
      cap.position.y = 1.1;
      bollard.add(cap);

      bollard.position.set(bx, getTerrainHeight(bx, bz), bz);
      this.rootGroup.add(bollard);
    }
  }
}
