import * as THREE from 'three';
import { ENCLOSURE_SPECS, distToCurvedRoads, nearestRoadPoint, registerPavedApron } from './ZooLayout.js';
import { batchStaticMeshes } from '../core/MeshBatcher.js';
import { setGroupGrayscale } from '../core/GrayscaleHelper.js';
import { formatINR } from '../data/ProgressionConfig.js';
import { createMoneyTray, updateMoneyTray } from './MoneyPileHelper.js';
import { addStaticWallOBB } from '../core/CollisionWorld.js';
import { createCounterManNPC, animateCounterMan } from './CounterStaffHelper.js';

function makeCounterSignTexture(title, subtitle, bg = '#1b352d', accent = '#f5b942', line3 = '') {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 208;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 208);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 620, 188);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  let fs = 44;
  ctx.font = `bold ${fs}px Outfit, sans-serif`;
  while (ctx.measureText(title).width > 580 && fs > 24) {
    fs -= 2;
    ctx.font = `bold ${fs}px Outfit, sans-serif`;
  }
  if (line3) {
    ctx.fillText(title, 320, 68);
    ctx.fillStyle = '#f3f4f6';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.fillText(subtitle, 320, 122);
    ctx.fillStyle = accent;
    let fs3 = 32;
    ctx.font = `bold ${fs3}px Inter, sans-serif`;
    while (ctx.measureText(line3).width > 580 && fs3 > 20) {
      fs3 -= 2;
      ctx.font = `bold ${fs3}px Inter, sans-serif`;
    }
    ctx.fillText(line3, 320, 172);
  } else {
    ctx.fillText(title, 320, 90);
    ctx.fillStyle = accent;
    let fs2 = 34;
    ctx.font = `bold ${fs2}px Inter, sans-serif`;
    while (ctx.measureText(subtitle).width > 580 && fs2 > 20) {
      fs2 -= 2;
      ctx.font = `bold ${fs2}px Inter, sans-serif`;
    }
    ctx.fillText(subtitle, 320, 152);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ViewingCounterSystem {
  constructor(scene, textures, worldState, collisionWorld) {
    this.scene = scene;
    this.textures = textures;
    this.worldState = worldState;
    this.collisionWorld = collisionWorld;
    this.counters = new Map(); // enclosureId -> visual & spatial record
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'viewing_counters_root';
    this.scene.add(this.rootGroup);

    // Hoisted shared materials across all 45 viewing counters (cuts ~450 redundant materials!)
    this.mats = {
      wood: new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#7d5336', roughness: 0.84 }),
      trim: new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.6 }),
      roof: new THREE.MeshStandardMaterial({ map: this.textures.shingles, roughness: 0.78 }),
      glass: new THREE.MeshStandardMaterial({ color: '#a5d8ea', transparent: true, opacity: 0.55, roughness: 0.1 }),
      post: new THREE.MeshStandardMaterial({ color: '#1b5f73', metalness: 0.6, roughness: 0.35 }),
      rope: new THREE.MeshStandardMaterial({ color: '#e3a634', roughness: 0.5 }),
      bill: new THREE.MeshStandardMaterial({ color: '#3fa35b', roughness: 0.5 }),
      frame: new THREE.MeshStandardMaterial({ color: '#1c2026', roughness: 0.55, metalness: 0.4 }),
      doorMat: new THREE.MeshStandardMaterial({ color: '#1f513c', roughness: 0.85 }),
      pad: new THREE.MeshStandardMaterial({ map: this.textures.pathColor, roughness: 0.88 })
    };

    for (const spec of ENCLOSURE_SPECS) {
      if (spec.viewingCounter) {
        this.createViewingCounterForEnclosure(spec);
      }
    }
    // Batch per counter group so locked counters turn grayscale individually!
    for (const vis of this.counters.values()) {
      batchStaticMeshes(vis.group);
    }
  }

  createViewingCounterForEnclosure(spec) {
    const vc = spec.viewingCounter;
    const state = this.worldState.registerEnclosureCounter(spec);
    if (!vc || !state) return;

    const grp = new THREE.Group();
    const woodMat = this.mats.wood;
    const trimMat = this.mats.trim;
    const roofMat = this.mats.roof;
    const glassMat = this.mats.glass;
    const postMat = this.mats.post;
    const ropeMat = this.mats.rope;

    // 1. Hollow Walk-In Timber & Glass Viewing Kiosk (LEFT closed; RIGHT / +X side hinged door!)
    const bx = vc.boothPos.x;
    const bz = vc.boothPos.z;
    const boothW = 2.0;
    const boothD = 1.6;
    const wallT = 0.10;
    const booth = new THREE.Group();

    // Solid booth floor slab + subtle emerald walk-in threshold mat at RIGHT (+X) doorway
    const boothFloor = new THREE.Mesh(new THREE.BoxGeometry(boothW, 0.08, boothD), this.mats.pad);
    boothFloor.position.set(0, 0.02, 0);
    boothFloor.receiveShadow = true;
    booth.add(boothFloor);

    const thresholdMat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, boothD - 0.34), this.mats.doorMat);
    thresholdMat.position.set(boothW * 0.5 + 0.12, 0.02, 0);
    thresholdMat.receiveShadow = true;
    booth.add(thresholdMat);

    // Front (+Z) waist wall — leaves upper window clear for serving customers
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(boothW, 1.12, wallT), woodMat);
    frontWall.position.set(0, 0.58, boothD * 0.5 - wallT * 0.5);
    frontWall.castShadow = true;
    frontWall.receiveShadow = true;
    booth.add(frontWall);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(boothW - 0.24, 1.05, 0.04), glassMat);
    frontGlass.position.set(0, 1.68, boothD * 0.5 - wallT * 0.5);
    booth.add(frontGlass);

    // Back (-Z) full waist wall + upper glass window
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(boothW, 1.12, wallT), woodMat);
    backWall.position.set(0, 0.58, -boothD * 0.5 + wallT * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    booth.add(backWall);

    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(boothW - 0.24, 1.05, 0.04), glassMat);
    backGlass.position.set(0, 1.68, -boothD * 0.5 + wallT * 0.5);
    booth.add(backGlass);

    // LEFT (-X) CLOSED waist wall + upper glass window (NO opening from left or front!)
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, 1.12, boothD - wallT * 2), woodMat);
    leftWall.position.set(-boothW * 0.5 + wallT * 0.5, 0.58, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    booth.add(leftWall);

    const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, boothD - 0.28), glassMat);
    leftGlass.position.set(-boothW * 0.5 + wallT * 0.5, 1.68, 0);
    booth.add(leftGlass);

    // Full-height corner timber pillars framing the RIGHT (+X) hinged door
    for (const px of [-boothW * 0.5 + 0.06, boothW * 0.5 - 0.06]) {
      for (const pz of [-boothD * 0.5 + 0.06, boothD * 0.5 - 0.06]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.28, 0.12), woodMat);
        col.position.set(px, 1.16, pz);
        col.castShadow = true;
        booth.add(col);
      }
    }

    // RIGHT (+X) doorway lintel header beam
    const rightHeader = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, boothD), woodMat);
    rightHeader.position.set(boothW * 0.5 - 0.06, 2.19, 0);
    booth.add(rightHeader);

    // Counter ledge facing road (+Z)
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(boothW + 0.12, 0.1, 0.44), trimMat);
    ledge.position.set(0, 1.16, boothD * 0.5 + 0.04);
    ledge.castShadow = false;
    booth.add(ledge);

    // Proper Rectangular Hip Roof (rotateY baked BEFORE scaling so eaves sit squarely at maxZ = 0.96m!)
    const roofGeo = new THREE.ConeGeometry(1.0, 0.95, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(2.38 * Math.SQRT1_2, 1.0, 1.92 * Math.SQRT1_2);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 2.755, 0); // minY = 2.28m resting flush on top of corner pillars!
    roof.castShadow = true;
    booth.add(roof);

    // Visible Payment Signboard mounted cleanly IN FRONT of roof eaves (z=1.20m > roof maxZ=0.96m!)
    const isUnlocked = this.worldState.isEnclosureUnlocked(spec.id);
    const signTex = isUnlocked
      ? makeCounterSignTexture(
          `${state.animalName.toUpperCase()} VIEWING`,
          `FEE: ${formatINR(state.viewingFee)} • PAY HERE`,
          '#163029',
          '#34d399'
        )
      : makeCounterSignTexture(
          `${state.animalName.toUpperCase()} ENCLOSURE`,
          'LOCKED',
          '#1d1f23',
          '#f3f4f6',
          `UNLOCK FOR ${formatINR(state.unlockPrice)}`
        );
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.86, 0.12), [
      this.mats.frame, this.mats.frame, this.mats.frame, this.mats.frame, signMat, signMat
    ]);
    sign.position.set(0, 2.42, 1.20);
    sign.userData.dynamic = true;
    sign.userData.noGrayscale = true;
    booth.add(sign);

    // Steel mounting struts tying signboard cleanly back to front roof pillars
    for (const sx of [-0.88, 0.88]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.56), this.mats.frame);
      strut.position.set(sx, 2.34, 0.90);
      booth.add(strut);
    }

    // Dedicated 3D Growing Green-Note Money Section ("CASH BOX") right on the viewing counter ledge!
    const moneyTray = createMoneyTray({ width: 0.96, depth: 0.42 });
    moneyTray.root.position.set(0.42, 1.21, boothD * 0.5 + 0.04);
    booth.add(moneyTray.root);

    // Floating live uncollected cash sprite
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(2.3, 0.86, 1);
    sprite.position.set(0, 3.82, 0.42);
    sprite.visible = false;
    booth.add(sprite);

    // Orient the Viewing Counter Booth so its window, cash tray & signboard face straight toward the road!
    const roadPt = nearestRoadPoint(bx, bz);
    const boothYaw = Math.atan2(roadPt.x - bx, roadPt.z - bz);
    booth.position.set(bx, 0.04, bz);
    booth.rotation.y = boothYaw;
    grp.add(booth);

    // Save exact local-space booth orientation & size for VisitorSystem inside-counter payment check!
    vc.boothYaw = boothYaw;
    vc.boothHalfW = boothW * 0.5;
    vc.boothHalfD = boothD * 0.5;

    // 1B. Continuous Paved Stone Connector linking Booth & Queue Bay cleanly to the Road
    const connMidX = (bx + roadPt.x) * 0.5;
    const connMidZ = (bz + roadPt.z) * 0.5;
    const connLen = Math.max(1.2, Math.hypot(roadPt.x - bx, roadPt.z - bz));
    const connYaw = Math.atan2(roadPt.x - bx, roadPt.z - bz);
    const padMat = this.mats.pad;
    const boothConn = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.07, connLen + 1.2), padMat);
    boothConn.position.set(connMidX, 0.055, connMidZ);
    boothConn.rotation.y = connYaw;
    boothConn.receiveShadow = true;
    grp.add(boothConn);
    registerPavedApron(connMidX, connMidZ, 1.65, (connLen + 1.2) * 0.5, connYaw);

    // 2. Queue Stanchion Line & Ground Pad (supports both E-W and N-S counter orientations!)
    const slots = vc.queueSlots;
    if (slots.length >= 2) {
      // Align pay slot & queue line cleanly in front of the service window (1.55m outside booth collider!)
      const lastIdx = slots.length - 1;
      const qLastOrig = slots[lastIdx];
      if (Math.hypot(qLastOrig.x - bx, qLastOrig.z - bz) < 1.48) {
        const winX = bx + Math.sin(boothYaw) * 1.55;
        const winZ = bz + Math.cos(boothYaw) * 1.55;
        const sx = winX - qLastOrig.x;
        const sz = winZ - qLastOrig.z;
        for (let i = 0; i < slots.length; i++) {
          const candX = slots[i].x + sx;
          const candZ = slots[i].z + sz;
          // Keep queue entry slot 0 off the active road while shifting all other slots cleanly clear of the booth
          if (i === 0 && distToCurvedRoads(candX, candZ) < 0.15) {
            continue;
          }
          slots[i].x = candX;
          slots[i].z = candZ;
        }
      }

      const startX = slots[0].x;
      const startZ = slots[0].z;
      const endX = slots[slots.length - 1].x;
      const endZ = slots[slots.length - 1].z;
      const dx = endX - startX;
      const dz = endZ - startZ;
      const len = Math.hypot(dx, dz);
      const midX = (startX + endX) * 0.5;
      const midZ = (startZ + endZ) * 0.5;
      const yaw = Math.atan2(dz, dx);

      // Rail offset toward the enclosure side (normal pointing from center/path toward enclosure)
      const toEncX = spec.center.x - midX;
      const toEncZ = spec.center.z - midZ;
      const nx = -dz / (len || 1);
      const nz = dx / (len || 1);
      const signN = nx * toEncX + nz * toEncZ >= 0 ? 1 : -1;
      const railOffsetX = nx * signN * 0.68;
      const railOffsetZ = nz * signN * 0.68;

      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), ropeMat);
      bar.rotation.z = Math.PI / 2;
      bar.rotation.y = -yaw;
      bar.position.set(midX + railOffsetX, 0.78, midZ + railOffsetZ);
      grp.add(bar);

      for (const t of [0, 0.5, 1]) {
        const sx = startX + dx * t + railOffsetX;
        const sz = startZ + dz * t + railOffsetZ;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.85, 8), postMat);
        post.position.set(sx, 0.42, sz);
        post.castShadow = true;
        grp.add(post);
      }

      const qPad = new THREE.Mesh(
        new THREE.BoxGeometry(len + 1.4, 0.065, 1.8),
        padMat
      );
      qPad.position.set(midX, 0.05, midZ);
      qPad.rotation.y = -yaw;
      qPad.receiveShadow = true;
      grp.add(qPad);
      registerPavedApron(midX, midZ, (len + 1.4) * 0.5, 0.95, -yaw);

      // Connect Queue Entry (slot 0) AND Queue Bay midpoint to nearest road so customers never touch grass!
      const q0Road = nearestRoadPoint(startX, startZ);
      const q0ConnLen = Math.hypot(q0Road.x - startX, q0Road.z - startZ);
      if (q0ConnLen > 0.5) {
        const q0Yaw = Math.atan2(q0Road.x - startX, q0Road.z - startZ);
        const q0Conn = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.064, q0ConnLen + 0.9), padMat);
        q0Conn.position.set((startX + q0Road.x) * 0.5, 0.051, (startZ + q0Road.z) * 0.5);
        q0Conn.rotation.y = q0Yaw;
        q0Conn.receiveShadow = true;
        grp.add(q0Conn);
        registerPavedApron((startX + q0Road.x) * 0.5, (startZ + q0Road.z) * 0.5, 1.4, (q0ConnLen + 0.9) * 0.5, q0Yaw);
      }

      // Connect Queue Bay midpoint to nearest road
      const qRoad = nearestRoadPoint(midX, midZ);
      const qConnLen = Math.hypot(qRoad.x - midX, qRoad.z - midZ);
      if (qConnLen > 0.6) {
        const qConnYaw = Math.atan2(qRoad.x - midX, qRoad.z - midZ);
        const qConn = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(2.6, len * 0.65), 0.065, qConnLen + 0.8),
          padMat
        );
        qConn.position.set((midX + qRoad.x) * 0.5, 0.052, (midZ + qRoad.z) * 0.5);
        qConn.rotation.y = qConnYaw;
        qConn.receiveShadow = true;
        grp.add(qConn);
        registerPavedApron((midX + qRoad.x) * 0.5, (midZ + qRoad.z) * 0.5, Math.max(1.3, len * 0.35), (qConnLen + 0.8) * 0.5, qConnYaw);
      }
    }

    // 3. Designated Viewing Area Deck + Enclosure Viewing Guardrail + Road Rope Rail + Paved Aprons
    if (vc.viewingDeck) {
      const dk = vc.viewingDeck;
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(dk.w, 0.08, dk.d),
        new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#8d6542', roughness: 0.85 })
      );
      deck.position.set(dk.x, 0.06, dk.z);
      deck.receiveShadow = true;
      grp.add(deck);
      registerPavedApron(dk.x, dk.z, dk.w * 0.5 + 0.45, dk.d * 0.5 + 0.45, 0);

      // Connect Counter Pay Window -> Viewing Deck with paved stone so visitors never touch grass
      if (vc.queueSlots && vc.queueSlots.length > 0) {
        const paySlot = vc.queueSlots[vc.queueSlots.length - 1];
        const b2dLen = Math.hypot(dk.x - paySlot.x, dk.z - paySlot.z);
        if (b2dLen > 0.4) {
          const b2dYaw = Math.atan2(dk.x - paySlot.x, dk.z - paySlot.z);
          const b2dPad = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.064, b2dLen + 0.6), padMat);
          b2dPad.position.set((paySlot.x + dk.x) * 0.5, 0.051, (paySlot.z + dk.z) * 0.5);
          b2dPad.rotation.y = b2dYaw;
          b2dPad.receiveShadow = true;
          grp.add(b2dPad);
          registerPavedApron((paySlot.x + dk.x) * 0.5, (paySlot.z + dk.z) * 0.5, 1.35, (b2dLen + 0.6) * 0.5, b2dYaw);
        }
      }

      const dRoad = nearestRoadPoint(dk.x, dk.z);
      const dConnLen = Math.hypot(dRoad.x - dk.x, dRoad.z - dk.z);
      if (dConnLen > 0.6) {
        const dConnYaw = Math.atan2(dRoad.x - dk.x, dRoad.z - dk.z);
        const dConn = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.065, dConnLen + 0.8), padMat);
        dConn.position.set((dk.x + dRoad.x) * 0.5, 0.052, (dk.z + dRoad.z) * 0.5);
        dConn.rotation.y = dConnYaw;
        dConn.receiveShadow = true;
        grp.add(dConn);
        registerPavedApron((dk.x + dRoad.x) * 0.5, (dk.z + dRoad.z) * 0.5, 1.55, (dConnLen + 0.8) * 0.5, dConnYaw);
      }

      // Connect Viewing Deck -> Exit Gate -> Nearest Road continuously
      if (vc.exitGate) {
        registerPavedApron(vc.exitGate.x, vc.exitGate.z, 1.4, 1.4, 0);
        const d2eLen = Math.hypot(vc.exitGate.x - dk.x, vc.exitGate.z - dk.z);
        if (d2eLen > 0.4) {
          const d2eYaw = Math.atan2(vc.exitGate.x - dk.x, vc.exitGate.z - dk.z);
          const d2ePad = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.064, d2eLen + 0.8), padMat);
          d2ePad.position.set((dk.x + vc.exitGate.x) * 0.5, 0.051, (dk.z + vc.exitGate.z) * 0.5);
          d2ePad.rotation.y = d2eYaw;
          d2ePad.receiveShadow = true;
          grp.add(d2ePad);
          registerPavedApron((dk.x + vc.exitGate.x) * 0.5, (dk.z + vc.exitGate.z) * 0.5, 1.35, (d2eLen + 0.8) * 0.5, d2eYaw);
        }
        const exRoad = nearestRoadPoint(vc.exitGate.x, vc.exitGate.z);
        const exConnLen = Math.hypot(exRoad.x - vc.exitGate.x, exRoad.z - vc.exitGate.z);
        if (exConnLen > 0.5) {
          const exYaw = Math.atan2(exRoad.x - vc.exitGate.x, exRoad.z - vc.exitGate.z);
          const exPad = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.064, exConnLen + 0.8), padMat);
          exPad.position.set((vc.exitGate.x + exRoad.x) * 0.5, 0.051, (vc.exitGate.z + exRoad.z) * 0.5);
          exPad.rotation.y = exYaw;
          exPad.receiveShadow = true;
          grp.add(exPad);
          registerPavedApron((vc.exitGate.x + exRoad.x) * 0.5, (vc.exitGate.z + exRoad.z) * 0.5, 1.45, (exConnLen + 0.8) * 0.5, exYaw);
        }
      }

      const isHorizontal = dk.w >= dk.d;
      const railLen = (isHorizontal ? dk.w : dk.d) - 0.8;
      // Place rope rail on the road-facing side (away from enclosure center)
      const awayX = dk.x - spec.center.x;
      const awayZ = dk.z - spec.center.z;
      const railX = isHorizontal ? dk.x : dk.x + Math.sign(awayX || 1) * (dk.w * 0.5);
      const railZ = isHorizontal ? dk.z + Math.sign(awayZ || 1) * (dk.d * 0.5) : dk.z;

      // Build 6 evenly spaced staggered standing positions (3 front row for children/photos, 3 back row for adults!)
      vc.viewingSpots = [];
      const toEncX = Math.sign(spec.center.x - dk.x) || 1;
      const toEncZ = Math.sign(spec.center.z - dk.z) || -1;
      if (isHorizontal) {
        for (const frac of [-0.36, 0, 0.36]) {
          vc.viewingSpots.push({ x: dk.x + dk.w * frac, z: dk.z + toEncZ * (dk.d * 0.25), isFront: true });
        }
        for (const frac of [-0.24, 0.12, 0.40]) {
          vc.viewingSpots.push({ x: dk.x + dk.w * frac, z: dk.z - toEncZ * (dk.d * 0.20), isFront: false });
        }
      } else {
        for (const frac of [-0.36, 0, 0.36]) {
          vc.viewingSpots.push({ x: dk.x + toEncX * (dk.w * 0.25), z: dk.z + dk.d * frac, isFront: true });
        }
        for (const frac of [-0.24, 0.12, 0.40]) {
          vc.viewingSpots.push({ x: dk.x - toEncX * (dk.w * 0.20), z: dk.z + dk.d * frac, isFront: false });
        }
      }

      // Enclosure-facing safety viewing balustrade (keeps deck clearly bounded outside the enclosure fence)
      const encRailX = isHorizontal ? dk.x : dk.x + toEncX * (dk.w * 0.5 - 0.06);
      const encRailZ = isHorizontal ? dk.z + toEncZ * (dk.d * 0.5 - 0.06) : dk.z;
      const encRailLen = (isHorizontal ? dk.w : dk.d) - 0.5;
      const handrailMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#5c3c24', roughness: 0.72 });
      const safetyGlassMat = new THREE.MeshStandardMaterial({
        color: '#b8e0ef',
        transparent: true,
        opacity: 0.24,
        roughness: 0.15,
        metalness: 0.1,
        depthWrite: false
      });
      const handrail = new THREE.Mesh(
        new THREE.BoxGeometry(isHorizontal ? encRailLen : 0.1, 0.08, isHorizontal ? 0.1 : encRailLen),
        handrailMat
      );
      handrail.position.set(encRailX, 0.92, encRailZ);
      handrail.castShadow = true;
      grp.add(handrail);

      const glassPanel = new THREE.Mesh(
        new THREE.BoxGeometry(isHorizontal ? encRailLen - 0.16 : 0.03, 0.68, isHorizontal ? 0.03 : encRailLen - 0.16),
        safetyGlassMat
      );
      glassPanel.position.set(encRailX, 0.52, encRailZ);
      grp.add(glassPanel);

      for (const offset of [-encRailLen * 0.5, -encRailLen * 0.16, encRailLen * 0.16, encRailLen * 0.5]) {
        const ep = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.96, 0.11), postMat);
        ep.position.set(isHorizontal ? encRailX + offset : encRailX, 0.48, isHorizontal ? encRailZ : encRailZ + offset);
        ep.castShadow = true;
        grp.add(ep);
      }

      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, railLen, 8), ropeMat);
      if (isHorizontal) rope.rotation.z = Math.PI / 2;
      else rope.rotation.x = Math.PI / 2;
      rope.position.set(railX, 0.72, railZ);
      grp.add(rope);

      for (const offset of [-railLen * 0.5, 0, railLen * 0.5]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.82, 8), postMat);
        p.position.set(isHorizontal ? railX + offset : railX, 0.41, isHorizontal ? railZ : railZ + offset);
        p.castShadow = false;
        grp.add(p);
      }
    }

    // 4. Register 3 closed static wall OBBs (Front, Back, Left) — RIGHT (+X) side permanently OPEN!
    const staffId = `vc_${spec.id}`;
    addStaticWallOBB(this.collisionWorld, `vc_front_${spec.id}`, bx, bz, boothYaw, 0, boothD * 0.5 - 0.05, boothW * 0.5, 0.07);
    addStaticWallOBB(this.collisionWorld, `vc_back_${spec.id}`, bx, bz, boothYaw, 0, -boothD * 0.5 + 0.05, boothW * 0.5, 0.07);
    addStaticWallOBB(this.collisionWorld, `vc_left_${spec.id}`, bx, bz, boothYaw, -boothW * 0.5 + 0.05, 0, 0.07, boothD * 0.5);

    // 3D Counter Man NPC (visible once hired for ₹40,000!)
    const counterMan = createCounterManNPC();
    counterMan.position.set(0, 0.04, 0.08);
    counterMan.visible = this.worldState.hasCounterMan(staffId);
    booth.add(counterMan);
    vc.staffId = staffId;

    this.rootGroup.add(grp);
    this.counters.set(spec.id, {
      group: grp,
      spec,
      vc,
      staffId,
      counterMan,
      signMat,
      moneyTray,
      canvas,
      ctx,
      tex,
      sprite,
      lastVal: -1,
      lastActive: isUnlocked
    });
  }

  refreshCounterSign(enclosureId) {
    const vis = this.counters.get(enclosureId);
    const state = this.worldState.enclosureCounters[enclosureId];
    if (!vis || !state) return;
    const isUnlocked = this.worldState.isEnclosureUnlocked(enclosureId);
    setGroupGrayscale(vis.group, !isUnlocked);
    if (vis.lastActive === isUnlocked) return;
    vis.lastActive = isUnlocked;
    vis.signMat.map = isUnlocked
      ? makeCounterSignTexture(
          `${state.animalName.toUpperCase()} VIEWING`,
          `FEE: ${formatINR(state.viewingFee)} • PAY HERE`,
          '#163029',
          '#34d399'
        )
      : makeCounterSignTexture(
          `${state.animalName.toUpperCase()} ENCLOSURE`,
          'LOCKED',
          '#1d1f23',
          '#e5e7eb',
          `UNLOCK FOR ${formatINR(state.unlockPrice)}`
        );
    vis.signMat.needsUpdate = true;
  }

  updateVisuals() {
    const t = performance.now() * 0.002;
    for (const [id, vis] of this.counters.entries()) {
      const hired = this.worldState.hasCounterMan(vis.staffId) && this.worldState.isEnclosureUnlocked(id);
      if (vis.counterMan) {
        vis.counterMan.visible = hired;
        if (hired) animateCounterMan(vis.counterMan, t, vis.spec.center.x);
      }
      const state = this.worldState.enclosureCounters[id];
      const amount = state ? state.cash : 0;
      updateMoneyTray(vis.moneyTray, amount, state?.viewingFee || 300);
      vis.sprite.visible = amount > 0;
      if (vis.lastVal === amount) continue;
      vis.lastVal = amount;

      const { ctx, canvas, tex } = vis;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (amount <= 0) {
        tex.needsUpdate = true;
        continue;
      }

      ctx.fillStyle = 'rgba(12, 18, 24, 0.88)';
      ctx.beginPath();
      ctx.roundRect(8, 8, 240, 80, 16);
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#9eb0c0';
      ctx.font = 'bold 17px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${state.animalName.toUpperCase()} COUNTER`, 128, 34);

      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 30px Outfit, sans-serif';
      ctx.fillText(`₹${amount.toLocaleString()}`, 128, 70);
      tex.needsUpdate = true;
    }
  }
}
