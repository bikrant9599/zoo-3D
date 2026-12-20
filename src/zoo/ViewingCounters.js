import * as THREE from 'three';
import { ENCLOSURE_SPECS, nearestRoadPoint, registerPavedApron } from './ZooLayout.js';

function makeCounterSignTexture(title, subtitle, bg = '#1b352d', accent = '#f5b942') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 70);
  ctx.fillStyle = accent;
  ctx.font = 'bold 30px Inter, sans-serif';
  ctx.fillText(subtitle, 256, 120);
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

    for (const spec of ENCLOSURE_SPECS) {
      if (spec.viewingCounter) {
        this.createViewingCounterForEnclosure(spec);
      }
    }
  }

  createViewingCounterForEnclosure(spec) {
    const vc = spec.viewingCounter;
    const state = this.worldState.registerEnclosureCounter(spec);
    if (!vc || !state) return;

    const grp = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#7d5336', roughness: 0.84 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.6 });
    const roofMat = new THREE.MeshStandardMaterial({ map: this.textures.shingles, roughness: 0.78 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#a5d8ea', transparent: true, opacity: 0.55, roughness: 0.1 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#1b5f73', metalness: 0.6, roughness: 0.35 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#e3a634', roughness: 0.5 });

    // 1. 3D Timber & Glass Viewing Kiosk
    const bx = vc.boothPos.x;
    const bz = vc.boothPos.z;
    const booth = new THREE.Group();

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.15, 1.3), woodMat);
    base.position.y = 0.58;
    base.castShadow = true;
    base.receiveShadow = true;
    booth.add(base);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.1, 1.2), glassMat);
    upper.position.y = 1.68;
    booth.add(upper);

    // Corner timber pillars
    for (const px of [-0.82, 0.82]) {
      for (const pz of [-0.56, 0.56]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.12), woodMat);
        col.position.set(px, 1.72, pz);
        col.castShadow = true;
        booth.add(col);
      }
    }

    // Counter ledge facing south (+Z)
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.45), trimMat);
    ledge.position.set(0, 1.16, 0.72);
    ledge.castShadow = true;
    booth.add(ledge);

    // Pitched shingle roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.95, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.75;
    roof.castShadow = true;
    booth.add(roof);

    // Visible Payment Signboard: Animal Name + Viewing Fee (updates live when unlocked!)
    const isUnlocked = spec.active !== false;
    const signTex = makeCounterSignTexture(
      `${state.animalName.toUpperCase()} VIEWING`,
      isUnlocked ? `FEE: ₹${state.viewingFee} • PAY HERE` : `LOCKED • BUY ANIMAL TO OPEN`,
      isUnlocked ? '#163029' : '#262b31',
      isUnlocked ? '#34d399' : '#f5b942'
    );
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.66, 0.1), signMat);
    sign.position.set(0, 2.38, 0.74);
    booth.add(sign);

    // Physical Cash Tray & Stacks on counter ledge
    const billMat = new THREE.MeshStandardMaterial({ color: '#3fa35b', roughness: 0.5 });
    const stacks = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), billMat);
      s.position.set(-0.26 + i * 0.17, 1.26, 0.72);
      s.castShadow = true;
      s.visible = false;
      booth.add(s);
      stacks.push(s);
    }

    // Floating live uncollected cash sprite
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(2.3, 0.86, 1);
    sprite.position.set(0, 3.65, 0.2);
    sprite.visible = false;
    booth.add(sprite);

    // Orient the Viewing Counter Booth so its window, cash tray & signboard face straight toward the road!
    const roadPt = nearestRoadPoint(bx, bz);
    const boothYaw = Math.atan2(roadPt.x - bx, roadPt.z - bz);
    booth.position.set(bx, 0.04, bz);
    booth.rotation.y = boothYaw;
    grp.add(booth);

    // 1B. Continuous Paved Stone Connector linking Booth & Queue Bay cleanly to the Road
    const connMidX = (bx + roadPt.x) * 0.5;
    const connMidZ = (bz + roadPt.z) * 0.5;
    const connLen = Math.max(1.2, Math.hypot(roadPt.x - bx, roadPt.z - bz));
    const connYaw = Math.atan2(roadPt.x - bx, roadPt.z - bz);
    const padMat = new THREE.MeshStandardMaterial({ map: this.textures.pathColor, roughness: 0.88 });
    const boothConn = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.07, connLen + 1.2), padMat);
    boothConn.position.set(connMidX, 0.055, connMidZ);
    boothConn.rotation.y = connYaw;
    boothConn.receiveShadow = true;
    grp.add(boothConn);
    registerPavedApron(connMidX, connMidZ, 1.65, (connLen + 1.2) * 0.5, connYaw);

    // 2. Queue Stanchion Line & Ground Pad (supports both E-W and N-S counter orientations!)
    const slots = vc.queueSlots;
    if (slots.length >= 2) {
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

      // Connect Queue Bay to nearest road so customers never step on grass to join queue!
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

    // 3. Designated Viewing Area Deck + Low Rope Boundary Rail + Road Connector
    if (vc.viewingDeck) {
      const dk = vc.viewingDeck;
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(dk.w, 0.08, dk.d),
        new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#8d6542', roughness: 0.85 })
      );
      deck.position.set(dk.x, 0.06, dk.z);
      deck.receiveShadow = true;
      grp.add(deck);
      registerPavedApron(dk.x, dk.z, dk.w * 0.5 + 0.3, dk.d * 0.5 + 0.3, 0);

      const dRoad = nearestRoadPoint(dk.x, dk.z);
      const dConnLen = Math.hypot(dRoad.x - dk.x, dRoad.z - dk.z);
      if (dConnLen > 0.6) {
        const dConnYaw = Math.atan2(dRoad.x - dk.x, dRoad.z - dk.z);
        const dConn = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.065, dConnLen + 0.8), padMat);
        dConn.position.set((dk.x + dRoad.x) * 0.5, 0.052, (dk.z + dRoad.z) * 0.5);
        dConn.rotation.y = dConnYaw;
        dConn.receiveShadow = true;
        grp.add(dConn);
        registerPavedApron((dk.x + dRoad.x) * 0.5, (dk.z + dRoad.z) * 0.5, 1.45, (dConnLen + 0.8) * 0.5, dConnYaw);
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
          vc.viewingSpots.push({ x: dk.x + dk.w * frac, z: dk.z + toEncZ * (dk.d * 0.24), isFront: true });
        }
        for (const frac of [-0.22, 0.14, 0.42]) {
          vc.viewingSpots.push({ x: dk.x + dk.w * frac, z: dk.z - toEncZ * (dk.d * 0.18), isFront: false });
        }
      } else {
        for (const frac of [-0.36, 0, 0.36]) {
          vc.viewingSpots.push({ x: dk.x + toEncX * (dk.w * 0.24), z: dk.z + dk.d * frac, isFront: true });
        }
        for (const frac of [-0.22, 0.14, 0.42]) {
          vc.viewingSpots.push({ x: dk.x - toEncX * (dk.w * 0.18), z: dk.z + dk.d * frac, isFront: false });
        }
      }

      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, railLen, 8), ropeMat);
      if (isHorizontal) rope.rotation.z = Math.PI / 2;
      else rope.rotation.x = Math.PI / 2;
      rope.position.set(railX, 0.72, railZ);
      grp.add(rope);

      for (const offset of [-railLen * 0.5, 0, railLen * 0.5]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.82, 8), postMat);
        p.position.set(isHorizontal ? railX + offset : railX, 0.41, isHorizontal ? railZ : railZ + offset);
        p.castShadow = true;
        grp.add(p);
      }
    }

    // 4. Register static booth collider in CollisionWorld so nobody clips through kiosk
    if (this.collisionWorld && this.collisionWorld.extraAABBs) {
      this.collisionWorld.extraAABBs.push({
        id: `vc_booth_${spec.id}`,
        cx: bx,
        cz: bz,
        hw: 1.0,
        hd: 0.85
      });
    }

    this.scene.add(grp);
    this.counters.set(spec.id, {
      spec,
      vc,
      signMat,
      stacks,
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
    const isUnlocked = vis.spec.active !== false;
    if (vis.lastActive === isUnlocked) return;
    vis.lastActive = isUnlocked;
    vis.signMat.map = makeCounterSignTexture(
      `${state.animalName.toUpperCase()} VIEWING`,
      isUnlocked ? `FEE: ₹${state.viewingFee} • PAY HERE` : `LOCKED • BUY ANIMAL TO OPEN`,
      isUnlocked ? '#163029' : '#262b31',
      isUnlocked ? '#34d399' : '#f5b942'
    );
    vis.signMat.needsUpdate = true;
  }

  updateVisuals() {
    for (const [id, vis] of this.counters.entries()) {
      const state = this.worldState.enclosureCounters[id];
      const amount = state ? state.cash : 0;
      const stackCount = Math.min(4, Math.ceil(amount / 100));
      vis.stacks.forEach((s, i) => {
        s.visible = i < stackCount;
      });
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
