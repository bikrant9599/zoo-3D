import * as THREE from 'three';
import { ENCLOSURE_SPECS, distToCurvedRoads, getTerrainHeight } from './ZooLayout.js';
import { batchStaticMeshes } from '../core/MeshBatcher.js';
import { setGroupGrayscale } from '../core/GrayscaleHelper.js';

export class EnclosureSystem {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.enclosureGroups = new Map();
    this.grayGroundOverlays = new Map(); // enclosureId -> matte monochrome floor disc for locked habitats
    this.feedSpots = new Map(); // enclosureId -> Array<{x,z}>
    this.waterBowls = new Map(); // enclosureId -> {x,z}
    this.pickables = [];

    this.concreteMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: '#aeb4b8',
      roughness: 0.88
    });
    this.capMat = new THREE.MeshStandardMaterial({
      color: '#7c8388',
      roughness: 0.8
    });
    this.postMat = new THREE.MeshStandardMaterial({
      color: '#1b2630',
      metalness: 0.65,
      roughness: 0.35
    });
    this.tealGateMat = new THREE.MeshStandardMaterial({
      color: '#1b7a9c',
      metalness: 0.45,
      roughness: 0.38
    });
    this.meshFenceMat = new THREE.MeshStandardMaterial({
      map: this.textures.fenceMesh,
      alphaTest: 0.35,
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.5,
      metalness: 0.6
    });
    this.woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: '#7c5335',
      roughness: 0.85
    });
    this.hayMat = new THREE.MeshStandardMaterial({
      color: '#cfa94e',
      roughness: 0.95
    });
    this.stoneMat = new THREE.MeshStandardMaterial({ color: '#6e6a61', roughness: 0.88 });
    this.bambooMat = new THREE.MeshStandardMaterial({ color: '#5c9338', roughness: 0.65 });
    this.iceMat = new THREE.MeshStandardMaterial({ color: '#d7eef9', roughness: 0.35, metalness: 0.08 });
    this.aviaryNetMat = new THREE.MeshBasicMaterial({
      color: '#344955',
      wireframe: true,
      transparent: true,
      opacity: 0.24
    });
    this.grayGroundMat = new THREE.MeshStandardMaterial({
      color: '#7a7e82',
      roughness: 0.96,
      metalness: 0.0
    });

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'enclosures_root';
    this.scene.add(this.rootGroup);

    for (const spec of ENCLOSURE_SPECS) {
      this.buildEnclosure(spec);
    }
    // Batch per individual enclosure group so each enclosure can toggle grayscale <-> full color independently!
    for (const grp of this.enclosureGroups.values()) {
      batchStaticMeshes(grp);
    }
  }

  setEnclosureLocked(enclosureId, locked) {
    const grp = this.enclosureGroups.get(enclosureId);
    if (grp) {
      setGroupGrayscale(grp, locked);
    }
    const gDisc = this.grayGroundOverlays.get(enclosureId);
    if (gDisc) {
      gDisc.visible = locked;
    }
  }

  buildEnclosure(spec) {
    if (spec.fenceStyle === 'wooden') {
      this.buildRabbitEnclosure(spec);
      return;
    }
    if (spec.fenceStyle === 'aquarium') {
      // Built as a dedicated 3D Walk-in Glass Oceanarium in AquariumSystem.js!
      return;
    }
    const grp = new THREE.Group();
    const { x: cx, z: cz } = spec.center;
    const segCount = spec.rx >= 17 ? 38 : 26;
    const isAviary = spec.fenceStyle === 'aviary';
    const wallHeight = spec.id === 'lion' || spec.id === 'tiger' ? 3.2 : isAviary ? 3.4 : 2.6;

    // Face transparent viewing mesh toward the enclosure's dedicated viewing deck!
    const dk = spec.viewingCounter?.viewingDeck;
    const toCenterAngle = dk
      ? Math.atan2(dk.z - cz, dk.x - cx)
      : Math.atan2(-cz, -cx);

    const pts = [];
    for (let i = 0; i < segCount; i++) {
      const a = (i / segCount) * Math.PI * 2;
      pts.push({
        a,
        x: cx + Math.cos(a) * spec.rx,
        z: cz + Math.sin(a) * spec.rz
      });
    }

    for (let i = 0; i < segCount; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % segCount];
      const midX = (p1.x + p2.x) * 0.5;
      const midZ = (p1.z + p2.z) * 0.5;
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const segLen = Math.hypot(dx, dz);
      const yaw = -Math.atan2(dz, dx);

      // Angular difference from direction toward central zoo walkways
      let diff = Math.abs(Math.atan2(Math.sin(p1.a - toCenterAngle), Math.cos(p1.a - toCenterAngle)));
      // Elephant foreground gets wide viewing mesh facing front & back
      const isViewingSide = spec.id === 'elephant'
        ? (diff < 1.95 || Math.abs(diff - Math.PI) < 0.75)
        : diff < 1.75;

      const isGateSeg = i === Math.floor((toCenterAngle >= 0 ? toCenterAngle : toCenterAngle + Math.PI * 2) / (Math.PI * 2) * segCount) % segCount;

      if (isGateSeg) {
        // Framed Teal Steel Mesh Keeper Gate (transparent mesh inside open frame, never a solid slab!)
        const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.38, 0.26), this.capMat);
        curb.position.set(midX, 0.19, midZ);
        curb.rotation.y = yaw;
        curb.receiveShadow = true;
        grp.add(curb);

        const gateMesh = new THREE.Mesh(new THREE.PlaneGeometry(segLen - 0.16, wallHeight - 0.42), this.meshFenceMat);
        gateMesh.position.set(midX, 0.38 + (wallHeight - 0.42) * 0.5, midZ);
        gateMesh.rotation.y = yaw;
        grp.add(gateMesh);

        for (const ry of [0.42, wallHeight]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.12, 0.16), this.tealGateMat);
          bar.position.set(midX, ry, midZ);
          bar.rotation.y = yaw;
          bar.castShadow = true;
          grp.add(bar);
        }

        const gatePostL = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallHeight + 0.14, 0.18), this.tealGateMat);
        gatePostL.position.set(p1.x, (wallHeight + 0.14) * 0.5, p1.z);
        gatePostL.castShadow = true;
        grp.add(gatePostL);

        const gatePostR = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallHeight + 0.14, 0.18), this.tealGateMat);
        gatePostR.position.set(p2.x, (wallHeight + 0.14) * 0.5, p2.z);
        gatePostR.castShadow = true;
        grp.add(gatePostR);
      } else if (isViewingSide) {
        // Low concrete curb + dark steel viewing mesh + top/bottom rail + sturdy post
        const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.38, 0.28), this.capMat);
        curb.position.set(midX, 0.19, midZ);
        curb.rotation.y = yaw;
        curb.castShadow = true;
        curb.receiveShadow = true;
        grp.add(curb);

        const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(segLen, wallHeight - 0.38), this.meshFenceMat);
        meshPanel.position.set(midX, 0.38 + (wallHeight - 0.38) * 0.5, midZ);
        meshPanel.rotation.y = yaw;
        meshPanel.castShadow = false;
        grp.add(meshPanel);

        const topRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.12, 0.16), this.postMat);
        topRail.position.set(midX, wallHeight, midZ);
        topRail.rotation.y = yaw;
        topRail.castShadow = false;
        grp.add(topRail);

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallHeight + 0.12, 0.18), this.postMat);
        post.position.set(p1.x, (wallHeight + 0.12) * 0.5, p1.z);
        post.castShadow = false;
        grp.add(post);
      } else {
        // Solid Concrete Privacy Wall with Coping Cap & Pilaster Posts (zero Z-fighting!)
        const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen, wallHeight, 0.4), this.concreteMat);
        wall.position.set(midX, wallHeight * 0.5, midZ);
        wall.rotation.y = yaw;
        wall.castShadow = true;
        wall.receiveShadow = true;
        grp.add(wall);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.16, 0.52), this.capMat);
        cap.position.set(midX, wallHeight + 0.08, midZ);
        cap.rotation.y = yaw;
        cap.castShadow = false;
        grp.add(cap);

        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.48, wallHeight + 0.18, 0.48), this.capMat);
        pilaster.position.set(p1.x, (wallHeight + 0.18) * 0.5, p1.z);
        pilaster.rotation.y = yaw;
        pilaster.castShadow = false;
        grp.add(pilaster);
      }
    }

    // Species-appropriate Habitat Props: Feeding Troughs, Raised Feeders, Climbing Towers, Perches, Icebergs, Basking Stones
    const feedPositions = [];
    const fx = cx + spec.rx * 0.24;
    const fz = cz - spec.rz * 0.16;
    feedPositions.push({ x: fx, z: fz });

    if (spec.id === 'giraffe') {
      const feeder = this.createRaisedFeeder(fx, fz);
      grp.add(feeder);
      const feeder2 = this.createRaisedFeeder(cx - 7, cz + 5);
      grp.add(feeder2);
      feedPositions.push({ x: cx - 7, z: cz + 5 });
    } else if (spec.id === 'lion' || spec.id === 'tiger' || spec.id === 'cheetah' || spec.id === 'wolf' || spec.id === 'fox') {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 4.0, 8), this.woodMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = 0.5;
      log.position.set(cx - spec.rx * 0.28, 0.42, cz + spec.rz * 0.2);
      log.castShadow = true;
      grp.add(log);
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.65, 7), this.stoneMat);
      rock.position.set(cx + spec.rx * 0.2, 0.32, cz + spec.rz * 0.22);
      rock.castShadow = true;
      grp.add(rock);
      feedPositions.push({ x: cx - spec.rx * 0.2, z: cz + spec.rz * 0.1 });
    } else if (spec.id === 'monkey' || spec.id === 'gorilla') {
      const climbTower = this.createClimbingStructure(cx + 1.5, cz + 0.5);
      grp.add(climbTower);
      feedPositions.push({ x: cx - 3.5, z: cz + 2.5 });
    } else if (spec.id === 'penguin') {
      for (const [ix, iz, r, h] of [[cx + 5, cz - 3, 2.2, 1.9], [cx + 7, cz + 2, 1.6, 1.2], [cx - 4, cz - 5, 1.9, 1.4]]) {
        const berg = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), this.iceMat);
        berg.position.set(ix, h * 0.45, iz);
        berg.castShadow = true;
        grp.add(berg);
      }
      feedPositions.push({ x: cx + 2, z: cz - 1 });
    } else if (isAviary) {
      // Overhead protective wire aviary canopy dome + wooden perches inside bird habitat
      const canopyGeo = new THREE.SphereGeometry(1.0, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.46);
      const canopy = new THREE.Mesh(canopyGeo, this.aviaryNetMat);
      canopy.scale.set(spec.rx * 0.99, 2.6, spec.rz * 0.99);
      canopy.position.set(cx, wallHeight - 0.1, cz);
      grp.add(canopy);
      for (const [px, pz, h] of [[cx - 4.2, cz - 2.4, 2.3], [cx + 4.2, cz - 1.8, 2.6], [cx + 1.5, cz + 2.8, 2.0]]) {
        const perch = this.createBirdPerch(px, pz, h);
        grp.add(perch);
      }
      feedPositions.push({ x: cx + 3.2, z: cz + 1 });
    } else if (spec.category === 'Reptiles') {
      for (const [rx, rz, sx, sz] of [[cx - 4.0, cz - 1.5, 2.4, 1.7], [cx - 1.5, cz + 3.2, 2.0, 1.5]]) {
        const slab = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.5, sx * 0.58, 0.35, 8), this.stoneMat);
        slab.scale.set(1, 1, sz / sx);
        slab.position.set(rx, 0.16, rz);
        slab.receiveShadow = true;
        grp.add(slab);
      }
      feedPositions.push({ x: cx - 3.8, z: cz + 1 });
    } else if (spec.id === 'panda' || spec.id === 'bear') {
      const stalkMat = this.bambooMat;
      for (let b = 0; b < 12; b++) {
        const bx = cx + 3.5 + Math.cos(b * 1.3) * 2.6;
        const bz = cz - 3.2 + Math.sin(b * 1.7) * 2.2;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6 + (b % 3) * 0.6, 6), stalkMat);
        stalk.position.set(bx, 1.9, bz);
        stalk.castShadow = true;
        grp.add(stalk);
      }
      grp.add(this.createHayTrough(fx, fz));
      feedPositions.push({ x: cx + 3.2, z: cz - 2.4 });
    } else {
      grp.add(this.createHayTrough(fx, fz));
      grp.add(this.createHayTrough(cx - spec.rx * 0.25, cz - spec.rz * 0.18));
      feedPositions.push({ x: cx - spec.rx * 0.25, z: cz - spec.rz * 0.18 });
    }

    // Shaded timber shelter at back of enclosure
    const shelterX = cx - Math.cos(toCenterAngle) * (spec.rx * 0.52);
    const shelterZ = cz - Math.sin(toCenterAngle) * (spec.rz * 0.52);
    const shelter = this.createShelter(shelterX, shelterZ, toCenterAngle);
    grp.add(shelter);

    // Info Signboard placed strictly on a clear grass verge outside the fence (NEVER on curved roads or behind booths!)
    let plaqueAngle = toCenterAngle + 0.34;
    let plaqueX = cx + Math.cos(plaqueAngle) * (spec.rx + 1.05);
    let plaqueZ = cz + Math.sin(plaqueAngle) * (spec.rz + 1.05);
    for (const off of [0.34, -0.34, 0.58, -0.58, 0.85, -0.85, 1.15, -1.15]) {
      const ang = toCenterAngle + off;
      const tx = cx + Math.cos(ang) * (spec.rx + 1.05);
      const tz = cz + Math.sin(ang) * (spec.rz + 1.05);
      const boothDist = spec.viewingCounter
        ? Math.hypot(tx - spec.viewingCounter.boothPos.x, tz - spec.viewingCounter.boothPos.z)
        : 99;
      if (distToCurvedRoads(tx, tz) >= 0.65 && boothDist >= 2.2) {
        plaqueAngle = ang;
        plaqueX = tx;
        plaqueZ = tz;
        break;
      }
    }
    const faceOutYaw = Math.atan2(Math.cos(plaqueAngle), Math.sin(plaqueAngle));
    const info = this.createInfoPlaque(plaqueX, plaqueZ, spec.name, spec.species, faceOutYaw);
    grp.add(info);

    this.feedSpots.set(spec.id, feedPositions);

    // Subtle monochrome ground overlay disc (shown ONLY when enclosure is locked so habitat floor is black & white!)
    const gGeo = new THREE.CircleGeometry(1, 32);
    gGeo.rotateX(-Math.PI / 2);
    const gDisc = new THREE.Mesh(gGeo, this.grayGroundMat);
    gDisc.scale.set(spec.rx * 0.985, 1, spec.rz * 0.985);
    gDisc.position.set(cx, 0.032, cz);
    gDisc.receiveShadow = true;
    gDisc.visible = false;
    gDisc.userData.dynamic = true;
    gDisc.userData.noGrayscale = true;
    grp.add(gDisc);
    this.grayGroundOverlays.set(spec.id, gDisc);

    this.enclosureGroups.set(spec.id, grp);
    this.rootGroup.add(grp);
  }

  createHayTrough(x, z) {
    const t = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.75, 1.15), this.woodMat);
    box.position.y = 0.45;
    box.castShadow = true;
    box.receiveShadow = true;
    t.add(box);

    const hay = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.45, 0.9), this.hayMat);
    hay.position.y = 0.85;
    t.add(hay);

    t.position.set(x, getTerrainHeight(x, z), z);
    t.rotation.y = Math.random() * Math.PI;
    return t;
  }

  createRaisedFeeder(x, z) {
    const f = new THREE.Group();
    for (const px of [-0.9, 0.9]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.6, 8), this.woodMat);
      post.position.set(px, 1.8, 0);
      post.castShadow = true;
      f.add(post);
    }
    const basket = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.0), this.woodMat);
    basket.position.y = 3.2;
    basket.castShadow = true;
    f.add(basket);
    const hay = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, 0.8), this.hayMat);
    hay.position.y = 3.6;
    f.add(hay);

    f.position.set(x, getTerrainHeight(x, z), z);
    return f;
  }

  createClimbingStructure(x, z) {
    const grp = new THREE.Group();
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#b5945b', roughness: 0.95 });
    for (const [px, pz] of [[-1.4, -0.8], [1.4, -0.8], [0, 1.2]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.2, 8), this.woodMat);
      post.position.set(px, 2.1, pz);
      post.castShadow = true;
      grp.add(post);
    }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 2.4), this.woodMat);
    plat.position.set(0, 2.3, 0);
    plat.castShadow = true;
    grp.add(plat);

    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.8, 8), this.woodMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, 3.8, -0.4);
    beam.castShadow = true;
    grp.add(beam);

    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), ropeMat);
    rope.position.set(-0.6, 2.6, -0.4);
    grp.add(rope);

    grp.position.set(x, getTerrainHeight(x, z), z);
    return grp;
  }

  createBirdPerch(x, z, h = 2.6) {
    const p = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, h, 8), this.woodMat);
    post.position.y = h * 0.5;
    post.castShadow = true;
    p.add(post);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), this.woodMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = h - 0.15;
    bar.castShadow = true;
    p.add(bar);
    p.position.set(x, getTerrainHeight(x, z), z);
    p.rotation.y = x * 0.4;
    return p;
  }

  createShelter(x, z, faceAngle) {
    const s = new THREE.Group();
    for (const px of [-2.2, 2.2]) {
      for (const pz of [-1.4, 1.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 2.8, 8), this.woodMat);
        post.position.set(px, 1.4, pz);
        post.castShadow = true;
        s.add(post);
      }
    }
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.25, 3.8),
      new THREE.MeshStandardMaterial({ map: this.textures.shingles, roughness: 0.85 })
    );
    roof.position.y = 2.9;
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    roof.receiveShadow = true;
    s.add(roof);

    s.position.set(x, getTerrainHeight(x, z), z);
    s.rotation.y = -faceAngle + Math.PI / 2;
    return s;
  }

  createInfoPlaque(x, z, title, species, faceYaw = 0) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#182832';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    let fontSize = 38;
    ctx.font = `bold ${fontSize}px Outfit, sans-serif`;
    while (ctx.measureText(title).width > 450 && fontSize > 22) {
      fontSize -= 2;
      ctx.font = `bold ${fontSize}px Outfit, sans-serif`;
    }
    ctx.fillText(title, 256, 108);

    ctx.fillStyle = '#f5b942';
    ctx.font = '600 28px Inter, sans-serif';
    ctx.fillText(species, 256, 168);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.25, 10), this.postMat);
    pole.position.y = 0.62;
    pole.castShadow = true;
    grp.add(pole);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.86, 0.07), this.woodMat);
    frame.position.set(0, 1.28, -0.02);
    frame.rotation.x = -0.35;
    frame.castShadow = true;
    grp.add(frame);

    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.76),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
    );
    board.position.set(0, 1.28, 0.025);
    board.rotation.x = -0.35;
    grp.add(board);

    grp.position.set(x, 0.03, z);
    grp.rotation.y = faceYaw;
    return grp;
  }

  buildRabbitEnclosure(spec) {
    const grp = new THREE.Group();
    const { x: cx, z: cz } = spec.center;
    const segCount = 36;
    const fenceHeight = 1.32;

    const timberMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: '#9c6e46',
      roughness: 0.84
    });
    const darkTimberMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: '#6e492b',
      roughness: 0.88
    });

    // Clickable lush green meadow pad inside the wooden fence (for rabbit placement & inspection)
    const meadowGeo = new THREE.CircleGeometry(1, 36);
    meadowGeo.rotateX(-Math.PI / 2);
    const meadowMat = new THREE.MeshStandardMaterial({
      color: '#5c933f',
      roughness: 0.94
    });
    const meadow = new THREE.Mesh(meadowGeo, meadowMat);
    meadow.scale.set(spec.rx * 0.96, 1, spec.rz * 0.96);
    meadow.position.set(cx, 0.025, cz);
    meadow.receiveShadow = true;
    meadow.userData = { clickType: 'rabbit_ground', enclosureSpec: spec };
    grp.add(meadow);
    this.pickables.push(meadow);

    // Build rustic wooden post-and-rail fence + lower wire mesh guard around perimeter
    const pts = [];
    for (let i = 0; i < segCount; i++) {
      const a = (i / segCount) * Math.PI * 2;
      pts.push({
        a,
        x: cx + Math.cos(a) * spec.rx,
        z: cz + Math.sin(a) * spec.rz
      });
    }

    const gateIdx = 9; // South-facing wooden keeper gate
    for (let i = 0; i < segCount; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % segCount];
      const midX = (p1.x + p2.x) * 0.5;
      const midZ = (p1.z + p2.z) * 0.5;
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const segLen = Math.hypot(dx, dz);
      const yaw = -Math.atan2(dz, dx);

      // Wooden fence post
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, fenceHeight + 0.15, 7), darkTimberMat);
      post.position.set(p1.x, (fenceHeight + 0.15) * 0.5, p1.z);
      post.castShadow = true;
      grp.add(post);

      // Post cap bevel
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 7), timberMat);
      cap.position.set(p1.x, fenceHeight + 0.18, p1.z);
      grp.add(cap);

      const isGate = i === gateIdx;
      const railMat = isGate ? darkTimberMat : timberMat;
      if (isGate) {
        // Swing wooden keeper gate inward + add stepping stones so Manager can walk in!
        const gateGrp = new THREE.Group();
        gateGrp.position.set(p1.x, 0, p1.z);
        gateGrp.rotation.y = yaw - 1.15; // Swung open!
        for (const ry of [0.46, 0.96, 1.24]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.1, 0.08), railMat);
          rail.position.set(segLen * 0.5, ry, 0);
          rail.castShadow = true;
          gateGrp.add(rail);
        }
        const brace = new THREE.Mesh(new THREE.BoxGeometry(segLen * 0.95, 0.09, 0.08), darkTimberMat);
        brace.position.set(segLen * 0.5, 0.8, 0);
        brace.rotation.z = 0.35;
        gateGrp.add(brace);
        grp.add(gateGrp);

        // Stepping stones at gate threshold
        const stepMat = new THREE.MeshStandardMaterial({ color: '#9aa0a4', roughness: 0.9 });
        for (const sz of [-0.6, 0.3, 1.1]) {
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.06, 8), stepMat);
          st.position.set(midX, 0.04, midZ + sz);
          grp.add(st);
        }
      } else {
        // Top & middle horizontal wooden rails
        for (const ry of [0.46, 0.96, 1.24]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.05, 0.1, 0.08), railMat);
          rail.position.set(midX, ry, midZ);
          rail.rotation.y = yaw;
          rail.castShadow = true;
          grp.add(rail);
        }

        // Fine protective wire mesh along lower fence so rabbits stay safely inside
        const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(segLen, 0.95), this.meshFenceMat);
        meshPanel.position.set(midX, 0.48, midZ);
        meshPanel.rotation.y = yaw;
        grp.add(meshPanel);
      }
    }

    // 1. Cozy Wooden Rabbit Hutch / Small Shelter (north-west corner of meadow)
    const hutch = new THREE.Group();
    const hX = cx - 4.2;
    const hZ = cz - 3.6;

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 2.2), timberMat);
    base.position.y = 0.78;
    base.castShadow = true;
    base.receiveShadow = true;
    hutch.add(base);

    // Pitched shingle roof
    const rShape = new THREE.Shape();
    rShape.moveTo(-1.9, 0);
    rShape.lineTo(0, 1.15);
    rShape.lineTo(1.9, 0);
    rShape.closePath();
    const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: 2.6, bevelEnabled: false });
    rGeo.translate(0, 0, -1.3);
    const roof = new THREE.Mesh(
      rGeo,
      new THREE.MeshStandardMaterial({ map: this.textures.shingles, roughness: 0.82 })
    );
    roof.position.y = 1.48;
    roof.castShadow = true;
    hutch.add(roof);

    // Arched dark doorway opening + straw bedding + ramp
    const doorHole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: '#1b1612', roughness: 0.95 })
    );
    doorHole.rotation.x = Math.PI / 2;
    doorHole.position.set(0, 0.55, 1.12);
    hutch.add(doorHole);

    const straw = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.9), this.hayMat);
    straw.position.set(0, 0.08, 1.45);
    hutch.add(straw);

    const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 1.2), darkTimberMat);
    ramp.position.set(0, 0.14, 1.55);
    ramp.rotation.x = 0.22;
    ramp.castShadow = true;
    hutch.add(ramp);

    hutch.position.set(hX, 0.02, hZ);
    hutch.rotation.y = 0.42;
    grp.add(hutch);

    // 2. Natural Mossy Rock Cluster
    const rockMat = new THREE.MeshStandardMaterial({ color: '#7b7870', roughness: 0.9, flatShading: true });
    const rocks = [
      [cx + 4.8, cz - 3.2, 1.3, 0.85, 1.1],
      [cx + 6.1, cz - 2.3, 0.85, 0.55, 0.8],
      [cx + 3.6, cz - 2.5, 0.7, 0.45, 0.65],
      [cx - 6.8, cz + 2.2, 1.0, 0.6, 0.85]
    ];
    for (const [rx, rz, sx, sy, sz] of rocks) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), rockMat);
      rock.position.set(rx, sy * 0.4, rz);
      rock.scale.set(sx, sy, sz);
      rock.rotation.set(0.2, rx, 0.1);
      rock.castShadow = true;
      rock.receiveShadow = true;
      grp.add(rock);
    }

    // 3. Stone Water Bowl (filled with clear shimmering water!)
    const bowlX = cx + 2.2;
    const bowlZ = cz + 2.6;
    const bowlGrp = new THREE.Group();
    const stoneRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.94, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: '#8a8f94', roughness: 0.82 })
    );
    stoneRim.position.y = 0.14;
    stoneRim.castShadow = true;
    bowlGrp.add(stoneRim);

    const waterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 16),
      new THREE.MeshStandardMaterial({
        color: '#3ba2b8',
        roughness: 0.08,
        metalness: 0.35
      })
    );
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.y = 0.29;
    waterDisc.userData.dynamic = true;
    bowlGrp.add(waterDisc);
    this.rabbitWaterDisc = waterDisc;
    bowlGrp.position.set(bowlX, 0.02, bowlZ);
    grp.add(bowlGrp);
    this.waterBowls.set('rabbit', { x: bowlX, z: bowlZ });

    // 4. Feeding Area: Wooden Feeding Tray + Fresh 3D Carrots & Greens + Hay Rack
    const feedX = cx - 1.4;
    const feedZ = cz + 3.2;
    const feedGrp = new THREE.Group();

    const tray = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.15), timberMat);
    tray.position.y = 0.1;
    tray.castShadow = true;
    tray.receiveShadow = true;
    feedGrp.add(tray);

    const foodContentGrp = new THREE.Group();
    foodContentGrp.userData.dynamic = true;
    feedGrp.add(foodContentGrp);
    this.rabbitFoodGroup = foodContentGrp;

    const hayBed = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, 0.92), this.hayMat);
    hayBed.position.y = 0.2;
    foodContentGrp.add(hayBed);

    // 3D Carrots (orange cones + green leafy tops)
    const carrotMat = new THREE.MeshStandardMaterial({ color: '#eb6b1c', roughness: 0.65 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3b8c32', roughness: 0.8 });
    for (let c = 0; c < 6; c++) {
      const car = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 7), carrotMat);
      car.rotation.z = Math.PI / 2;
      car.rotation.y = (c - 2.5) * 0.45;
      car.position.set((c - 2.5) * 0.28, 0.31, ((c % 2) - 0.5) * 0.25);
      car.castShadow = true;
      foodContentGrp.add(car);

      const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), leafMat);
      top.position.set((c - 2.5) * 0.28 + Math.cos(car.rotation.y) * 0.22, 0.33, ((c % 2) - 0.5) * 0.25 - Math.sin(car.rotation.y) * 0.22);
      foodContentGrp.add(top);
    }

    feedGrp.position.set(feedX, 0.02, feedZ);
    feedGrp.rotation.y = -0.25;
    grp.add(feedGrp);

    // Cleaning area dry-leaf/litter piles (appear gradually when cleanliness drops)
    this.rabbitMessItems = [];
    const messMat = new THREE.MeshStandardMaterial({ color: '#7a5c38', roughness: 0.95 });
    const messSpots = [
      [cx - 3.0, cz - 0.4],
      [cx + 1.5, cz - 2.2],
      [cx - 0.8, cz + 1.1],
      [cx + 3.5, cz + 1.5],
      [cx - 4.8, cz + 1.6],
      [cx + 0.4, cz - 0.6]
    ];
    for (const [mx, mz] of messSpots) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), messMat);
      m.scale.set(1.3, 0.35, 1.1);
      m.position.set(mx, 0.07, mz);
      m.visible = false;
      m.userData.dynamic = true;
      grp.add(m);
      this.rabbitMessItems.push(m);
    }

    // Second natural grazing patch near center-right
    const grazeSpot = { x: cx + 4.4, z: cz + 0.6 };
    this.feedSpots.set('rabbit', [{ x: feedX, z: feedZ }, grazeSpot]);

    // 5. Small Plants, Clover Patches & Wildflowers inside the Rabbit Meadow
    const plantMat = new THREE.MeshStandardMaterial({ color: '#458432', roughness: 0.85, flatShading: true });
    const daisyMat = new THREE.MeshStandardMaterial({ color: '#fff7dc', roughness: 0.6 });
    const pinkFlowerMat = new THREE.MeshStandardMaterial({ color: '#f2789f', roughness: 0.6 });

    for (let p = 0; p < 22; p++) {
      const ang = (p / 22) * Math.PI * 2 + 0.3;
      const rad = 0.45 + (p % 4) * 0.11;
      const px = cx + Math.cos(ang) * (spec.rx * rad);
      const pz = cz + Math.sin(ang) * (spec.rz * rad);

      const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (p % 3) * 0.1, 0), plantMat);
      plant.position.set(px, 0.18, pz);
      plant.scale.set(1.2, 0.72, 1.2);
      plant.castShadow = true;
      grp.add(plant);

      if (p % 2 === 0) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), p % 4 === 0 ? daisyMat : pinkFlowerMat);
        fl.position.set(px + 0.12, 0.36, pz - 0.1);
        grp.add(fl);
      }
    }

    // 6. Info Plaque cleanly positioned on grass verge outside wooden fence (clear of path & gate!)
    const info = this.createInfoPlaque(12.2, -55.6, spec.name, spec.species, -0.35);
    grp.add(info);

    this.enclosureGroups.set(spec.id, grp);
    this.rootGroup.add(grp);
  }

  updateRabbitCareVisuals(care) {
    if (!care) return;
    if (this.rabbitWaterDisc) {
      const wt = THREE.MathUtils.clamp(care.waterLevel / 100, 0.08, 1);
      this.rabbitWaterDisc.position.y = 0.14 + wt * 0.15;
      this.rabbitWaterDisc.scale.setScalar(0.55 + wt * 0.45);
    }
    if (this.rabbitFoodGroup) {
      const ft = THREE.MathUtils.clamp(care.foodLevel / 100, 0.12, 1);
      this.rabbitFoodGroup.scale.set(1, ft, 1);
      this.rabbitFoodGroup.position.y = (1 - ft) * -0.05;
    }
    if (this.rabbitMessItems) {
      const dirtCount = Math.floor(((100 - care.cleanliness) / 85) * this.rabbitMessItems.length);
      this.rabbitMessItems.forEach((m, i) => {
        m.visible = i < dirtCount;
      });
    }
  }
}
