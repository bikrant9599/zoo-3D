import * as THREE from 'three';
import { PATH_ROUTES, QUEUE_SLOTS, ZOO_WALL_BOUNDS, getTerrainHeight } from './ZooLayout.js';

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
    this.interactables = []; // Clickable 3D objects (expansions, buildings)
    this.expansionGroups = {};
    this.cashVisuals = {};

    this.buildWalkingPaths();
    this.buildParkingLot();
    this.buildEntranceAndQueue();
    this.buildPerimeterBoundaryWall();
    this.buildFoodCourtAndWashrooms();
    this.buildLakeBoardwalk();
    this.buildPathPropsAndStreetlamps();
  }

  buildWalkingPaths() {
    const pathMat = new THREE.MeshStandardMaterial({
      map: this.textures.pathColor,
      bumpMap: this.textures.pathBump,
      bumpScale: 0.04,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    const curbMat = new THREE.MeshStandardMaterial({
      color: '#6b7073',
      roughness: 0.92
    });

    PATH_ROUTES.forEach((route, routeIdx) => {
      // Unique micro-elevation per route eliminates 100% of road-overlap Z-fighting!
      const roadY = 0.062 + routeIdx * 0.0035;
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
      this.scene.add(mesh);

      const curbGeo = new THREE.BufferGeometry();
      curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
      curbGeo.setIndex(curbIdx);
      curbGeo.computeVertexNormals();
      const curbMesh = new THREE.Mesh(curbGeo, curbMat);
      curbMesh.receiveShadow = true;
      this.scene.add(curbMesh);
    });

    // Circular stone plazas at every junction above all road ribbons (zero Z-fighting & seamless joins!)
    const plazaSpots = [
      { x: 0, z: -72, r: 7.2 },
      { x: 0, z: -58, r: 4.5 },
      { x: -10, z: -52, r: 5.2 },
      { x: 14, z: -50.2, r: 3.8 },
      { x: 34.5, z: -49.2, r: 3.8 },
      { x: -15, z: -12, r: 4.4 },
      { x: 28, z: 12, r: 4.4 },
      { x: 27.5, z: 31, r: 4.2 },
      { x: 0, z: 32, r: 4.0 },
      { x: -28, z: 32.5, r: 4.4 },
      { x: -38, z: 62, r: 4.2 },
      { x: 46, z: 62, r: 13.5 }, // Food court patio!
      { x: -70, z: -10, r: 4.5 },
      { x: -64, z: 60, r: 4.2 },
      { x: 0, z: 88, r: 5.5 },
      { x: 78, z: 36, r: 4.2 },
      { x: 78, z: 54, r: 4.2 },
      { x: 80, z: -10, r: 4.4 }
    ];
    plazaSpots.forEach((p, idx) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(p.r, 28), pathMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, 0.106 + idx * 0.0005, p.z);
      m.receiveShadow = true;
      this.scene.add(m);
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

    this.scene.add(grp);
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
    const gateLight = new THREE.PointLight('#ffca7a', 0, 22, 1.6);
    gateLight.position.set(0, 4.6, -73);
    grp.add(gateLight);
    this.envSystem.registerNightLight(gateLight, winMat, 3.2);

    // 3. Ticket Collection Counter & Turnstiles (right in front of gate arch at Z: -79.5)
    const boothMat = new THREE.MeshStandardMaterial({ color: '#1f4e5f', roughness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#9ed5e8', transparent: true, opacity: 0.55, roughness: 0.1 });
    const ticketBooth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 2.2), boothMat);
    ticketBooth.position.set(1.5, 1.3, -79.2);
    ticketBooth.castShadow = true;
    grp.add(ticketBooth);

    const boothWin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.1, 1.5), glassMat);
    boothWin.position.set(1.5, 1.85, -79.2);
    grp.add(boothWin);

    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 2.8), trimMat);
    boothRoof.position.set(1.5, 2.7, -79.2);
    grp.add(boothRoof);

    const ticketSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.7),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('ZOO ENTRY', 'TICKET ₹100 • ENTRY ONLY', '#14323d', '#34d399') })
    );
    ticketSign.rotation.y = Math.PI;
    ticketSign.position.set(1.5, 3.25, -79.25);
    grp.add(ticketSign);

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

    this.scene.add(grp);
  }

  createCashStationVisual(parentGrp, x, y, z) {
    const trayGrp = new THREE.Group();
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

  updateCashVisuals() {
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
      // North Wall East Wing (+13 -> maxX at z = minZ)
      { x1: 13.0, z1: minZ, x2: maxX, z2: minZ },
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

    this.scene.add(grp);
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

    wc.position.set(68, 0.05, 59);
    wc.rotation.y = -0.35;
    grp.add(wc);

    this.scene.add(grp);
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
    this.scene.add(deck);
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

    // Benches & Trash Bins placed cleanly beside path curbs (never blocking walkways!)
    const benchSpots = [
      [-16.5, -53.8, 0.35], [14.2, -47.2, -0.2], [22.0, -46.8, Math.PI], [-27.8, -20, Math.PI / 2],
      [-25.8, 20, Math.PI / 2], [24.5, 16, -Math.PI / 2], [-10, 28.5, 0],
      [12, 28.5, 0], [-22, 80.5, 0.2], [22, 80.5, -0.2], [31.2, -22, -Math.PI / 2]
    ];

    for (const [bx, bz, ry] of benchSpots) {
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
      // Trash bin next to bench
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.72, 10), binMat);
      bin.position.set(1.45, 0.36, 0);
      bin.castShadow = true;
      bench.add(bin);

      bench.position.set(bx, 0.04, bz);
      bench.rotation.y = ry;
      this.scene.add(bench);
    }

    // Streetlamps placed beside path curbs (clear of walking lanes & viewing decks)
    const lampSpots = [
      [-6.5, -72], [6.5, -72], [-16.5, -48], [16.2, -55.4], [32.5, -52],
      [-34.5, -32], [-25.5, 8], [-37.5, 44], [24.5, -4],
      [24.5, 28], [0, 28.5], [-18, 80], [20, 80],
      [38, 56], [62, 66], [-18, -118], [18, -118]
    ];

    for (const [lx, lz] of lampSpots) {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 4.4, 8), ironMat);
      pole.position.y = 2.2;
      pole.castShadow = true;
      lamp.add(pole);

      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), bulbMat);
      lantern.position.y = 4.55;
      lamp.add(lantern);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.25, 8), ironMat);
      cap.position.y = 4.82;
      lamp.add(cap);

      // Add real PointLights on key plaza, rabbit & entrance lamps
      let ptLight = null;
      if (Math.abs(lx) < 42 && (lz < -40 || lz > 20)) {
        ptLight = new THREE.PointLight('#ffca74', 0, 22, 1.7);
        ptLight.position.set(0, 4.4, 0);
        lamp.add(ptLight);
      }
      this.envSystem.registerNightLight(ptLight, bulbMat, 2.5);

      lamp.position.set(lx, getTerrainHeight(lx, lz), lz);
      this.scene.add(lamp);
    }

    // Warm Timber & Copper Garden Pathway Bollard Lights along walkways & lakeside
    const copperMat = new THREE.MeshStandardMaterial({ color: '#4a3a2b', metalness: 0.4, roughness: 0.55 });
    const bollardSpots = [
      [-4.2, -66], [4.2, -66], [-4.2, -60], [4.2, -60],
      [11.0, -52.2], [25.5, -52.0], [31.0, -51.2],
      [-5.8, -18], [5.8, -10], [2.2, 6.5],
      [34, 48], [46, 58]
    ];
    for (const [bx, bz] of bollardSpots) {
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

      this.envSystem.registerNightLight(null, bulbMat, 2.2);
      bollard.position.set(bx, getTerrainHeight(bx, bz), bz);
      this.scene.add(bollard);
    }
  }

  buildLockedExpansions() {
    const hazardTex = (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#e09f1f';
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = '#1f2328';
      for (let x = -64; x < 320; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 24, 0);
        ctx.lineTo(x - 16, 64);
        ctx.lineTo(x - 40, 64);
        ctx.closePath();
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(6, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    })();

    const postMat = new THREE.MeshStandardMaterial({ color: '#6b4f35', roughness: 0.9 });
    const railMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65 });

    for (const key of Object.keys(this.worldState.expansions)) {
      const exp = this.worldState.expansions[key];
      const grp = new THREE.Group();
      const { x: cx, z: cz } = exp.center;

      // Perimeter wooden barricade & hazard rails
      const segs = 18;
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2;
        const a2 = ((i + 1) / segs) * Math.PI * 2;
        const x1 = cx + Math.cos(a1) * exp.rx;
        const z1 = cz + Math.sin(a1) * exp.rz;
        const x2 = cx + Math.cos(a2) * exp.rx;
        const z2 = cz + Math.sin(a2) * exp.rz;

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.8, 0.3), postMat);
        post.position.set(x1, 0.9, z1);
        post.castShadow = true;
        grp.add(post);

        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.35, 0.12), railMat);
        rail.position.set((x1 + x2) * 0.5, 1.25, (z1 + z2) * 0.5);
        rail.rotation.y = -Math.atan2(dz, dx);
        rail.castShadow = true;
        grp.add(rail);
      }

      // Clickable Expansion Signboard
      const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.2, 8), postMat);
      const signX = key === 'west' ? cx + exp.rx - 2 : cx - exp.rx + 2;
      signPost.position.set(signX, 2.1, cz);
      grp.add(signPost);

      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 2.3, 0.35),
        new THREE.MeshStandardMaterial({
          map: makeSignTexture(
            `EXPANSION: ${exp.species.toUpperCase()}`,
            `LOCKED • $${exp.cost.toLocaleString()} (CLICK TO UNLOCK)`,
            '#222831',
            '#f5b942'
          )
        })
      );
      signMesh.position.set(signX, 4.3, cz);
      signMesh.rotation.y = key === 'west' ? Math.PI * 0.42 : -Math.PI * 0.42;
      signMesh.userData = { clickType: 'expansion', expansionId: key };
      grp.add(signMesh);
      this.interactables.push(signMesh);

      this.expansionGroups[key] = grp;
      this.scene.add(grp);
    }
  }
}
