import * as THREE from 'three';
import { ENCLOSURE_SPECS, getTerrainHeight } from './ZooLayout.js';

export class EnclosureSystem {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.enclosureGroups = new Map();
    this.feedSpots = new Map(); // enclosureId -> Array<{x,z}>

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

    for (const spec of ENCLOSURE_SPECS) {
      this.buildEnclosure(spec);
    }
  }

  buildEnclosure(spec) {
    const grp = new THREE.Group();
    const { x: cx, z: cz } = spec.center;
    const segCount = 44;
    const wallHeight = spec.id === 'lion' || spec.id === 'tiger' ? 3.2 : 2.6;

    // Determine which perimeter segments face the zoo paths (mesh viewing) vs outer/privacy (concrete wall)
    // Facing the center of the zoo (0, 0) gets steel mesh viewing fences + teal keeper gate!
    const toCenterAngle = Math.atan2(-cz, -cx);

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
        // Teal keeper gate (signature detail from reference image!)
        const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(segLen, wallHeight + 0.2, 0.22), this.tealGateMat);
        gateFrame.position.set(midX, (wallHeight + 0.2) * 0.5, midZ);
        gateFrame.rotation.y = yaw;
        gateFrame.castShadow = true;
        grp.add(gateFrame);

        const gateMesh = new THREE.Mesh(new THREE.PlaneGeometry(segLen * 0.88, wallHeight * 0.82), this.meshFenceMat);
        gateMesh.position.set(midX, wallHeight * 0.5, midZ);
        gateMesh.rotation.y = yaw;
        grp.add(gateMesh);
      } else if (isViewingSide) {
        // Low concrete curb + dark steel viewing mesh + top/bottom rail + sturdy post
        const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.08, 0.38, 0.28), this.capMat);
        curb.position.set(midX, 0.19, midZ);
        curb.rotation.y = yaw;
        curb.castShadow = true;
        curb.receiveShadow = true;
        grp.add(curb);

        const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(segLen, wallHeight - 0.38), this.meshFenceMat);
        meshPanel.position.set(midX, 0.38 + (wallHeight - 0.38) * 0.5, midZ);
        meshPanel.rotation.y = yaw;
        meshPanel.castShadow = true;
        grp.add(meshPanel);

        const topRail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.06, 0.12, 0.16), this.postMat);
        topRail.position.set(midX, wallHeight, midZ);
        topRail.rotation.y = yaw;
        topRail.castShadow = true;
        grp.add(topRail);

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallHeight + 0.12, 0.18), this.postMat);
        post.position.set(p1.x, (wallHeight + 0.12) * 0.5, p1.z);
        post.castShadow = true;
        grp.add(post);
      } else {
        // Solid Concrete Privacy Wall with Coping Cap (exact match to reference image!)
        const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.12, wallHeight, 0.42), this.concreteMat);
        wall.position.set(midX, wallHeight * 0.5, midZ);
        wall.rotation.y = yaw;
        wall.castShadow = true;
        wall.receiveShadow = true;
        grp.add(wall);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.16, 0.16, 0.54), this.capMat);
        cap.position.set(midX, wallHeight + 0.08, midZ);
        cap.rotation.y = yaw;
        cap.castShadow = true;
        grp.add(cap);
      }
    }

    // Add Habitat Props: Feeding Troughs, Raised Giraffe Feeders, Shaded Shelters, Fallen Logs
    const feedPositions = [];
    const fx = cx + spec.rx * 0.28;
    const fz = cz - spec.rz * 0.18;
    feedPositions.push({ x: fx, z: fz });

    if (spec.id === 'giraffe') {
      // Elevated wooden browse feeder for giraffes
      const feeder = this.createRaisedFeeder(fx, fz);
      grp.add(feeder);
      const feeder2 = this.createRaisedFeeder(cx - 8, cz + 6);
      grp.add(feeder2);
      feedPositions.push({ x: cx - 8, z: cz + 6 });
    } else if (spec.id === 'lion' || spec.id === 'tiger') {
      // Fallen log + flat basking stone slab
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 4.6, 10), this.woodMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = 0.5;
      log.position.set(cx - 6, 0.45, cz + 4);
      log.castShadow = true;
      grp.add(log);
      feedPositions.push({ x: cx - 4, z: cz + 2 });
    } else {
      // Wooden hay trough (visible in deer/elephant/zebra enclosures!)
      const trough = this.createHayTrough(fx, fz);
      grp.add(trough);
      const trough2 = this.createHayTrough(cx - 6, cz - 4);
      grp.add(trough2);
      feedPositions.push({ x: cx - 6, z: cz - 4 });
    }

    // Shaded timber shelter at back of enclosure
    const shelterX = cx - Math.cos(toCenterAngle) * (spec.rx * 0.52);
    const shelterZ = cz - Math.sin(toCenterAngle) * (spec.rz * 0.52);
    const shelter = this.createShelter(shelterX, shelterZ, toCenterAngle);
    grp.add(shelter);

    // Info Signboard outside viewing fence
    if (spec.viewPoints && spec.viewPoints.length > 0) {
      const vp = spec.viewPoints[0];
      const info = this.createInfoPlaque(vp.x, vp.z, spec.name, spec.species);
      grp.add(info);
    }

    this.feedSpots.set(spec.id, feedPositions);
    this.enclosureGroups.set(spec.id, grp);
    this.scene.add(grp);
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

  createInfoPlaque(x, z, title, species) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b2b34';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Outfit, sans-serif';
    ctx.fillText(title, 18, 52);
    ctx.fillStyle = '#f5b942';
    ctx.font = '18px Inter, sans-serif';
    ctx.fillText(species, 18, 88);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.25, 8), this.postMat);
    pole.position.y = 0.62;
    grp.add(pole);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.78, 0.08),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
    );
    board.position.set(0, 1.28, 0);
    board.rotation.x = -0.35;
    board.castShadow = true;
    grp.add(board);

    grp.position.set(x + 1.2, 0.05, z + 0.6);
    return grp;
  }
}
