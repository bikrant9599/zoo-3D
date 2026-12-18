import * as THREE from 'three';
import {
  ENCLOSURE_SPECS,
  QUEUE_SLOTS,
  buildNavGraph
} from '../zoo/ZooLayout.js';

const SHIRT_COLORS = ['#e05348', '#2a7fb8', '#3c9963', '#f2b138', '#9b59b6', '#e67e22', '#e8ecf0', '#2c3e50', '#d95b8e'];
const PANTS_COLORS = ['#2b3648', '#423c35', '#212529', '#5a6570', '#8d7960'];
const SKIN_TONES = ['#f2c9ac', '#e0a984', '#c6865c', '#8d5534', '#5c3824'];
const HAIR_COLORS = ['#1d1916', '#4a3222', '#8c6239', '#d1a85c', '#5e5e62'];
const VISITOR_NAMES = ['Alex', 'Maya', 'Liam', 'Sophia', 'Noah', 'Chloe', 'Ethan', 'Priya', 'Lucas', 'Elena', 'Marcus', 'Ava'];

function bfsPath(nodes, startIdx, goalIdx) {
  if (startIdx === goalIdx) return [goalIdx];
  const visited = new Uint8Array(nodes.length);
  const parent = new Int16Array(nodes.length).fill(-1);
  const queue = [startIdx];
  visited[startIdx] = 1;

  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === goalIdx) break;
    for (const next of nodes[curr].edges) {
      if (!visited[next]) {
        visited[next] = 1;
        parent[next] = curr;
        queue.push(next);
      }
    }
  }

  const path = [];
  let cur = goalIdx;
  while (cur !== -1) {
    path.push(cur);
    if (cur === startIdx) break;
    cur = parent[cur];
  }
  path.reverse();
  return path.length > 0 && path[0] === startIdx ? path : [goalIdx];
}

export class VisitorSystem {
  constructor(scene, worldState) {
    this.scene = scene;
    this.worldState = worldState;
    this.nav = buildNavGraph();
    this.visitors = [];
    this.pickables = [];
    this.spawnTimer = 1.5;
    this.maxVisitors = 46;

    // Shared geometries for optimal GPU performance
    this.headGeo = new THREE.SphereGeometry(0.15, 10, 10);
    this.torsoGeo = new THREE.CylinderGeometry(0.17, 0.14, 0.56, 8);
    this.limbGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.56, 7);
    this.limbGeo.translate(0, -0.28, 0);
    this.legGeo = new THREE.CylinderGeometry(0.068, 0.052, 0.64, 7);
    this.legGeo.translate(0, -0.32, 0);
    this.camGeo = new THREE.BoxGeometry(0.14, 0.1, 0.08);
    this.flashGeo = new THREE.SphereGeometry(0.16, 6, 6);

    // Pre-populate realistic queue + strolling visitors on startup
    this.seedInitialVisitors();
  }

  createVisitorMesh(idx) {
    const grp = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: SKIN_TONES[idx % SKIN_TONES.length], roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: SHIRT_COLORS[(idx * 3) % SHIRT_COLORS.length], roughness: 0.78 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: PANTS_COLORS[(idx * 2) % PANTS_COLORS.length], roughness: 0.85 });
    const hairMat = new THREE.MeshStandardMaterial({ color: HAIR_COLORS[(idx * 5) % HAIR_COLORS.length], roughness: 0.88 });

    const bodyPivot = new THREE.Group();
    grp.add(bodyPivot);

    // Legs
    const legL = new THREE.Mesh(this.legGeo, pantsMat);
    legL.position.set(-0.085, 0.66, 0);
    legL.castShadow = true;
    bodyPivot.add(legL);

    const legR = new THREE.Mesh(this.legGeo, pantsMat);
    legR.position.set(0.085, 0.66, 0);
    legR.castShadow = true;
    bodyPivot.add(legR);

    // Torso
    const torso = new THREE.Mesh(this.torsoGeo, shirtMat);
    torso.position.y = 0.94;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Optional Backpack
    if (idx % 3 === 0) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.34, 0.14),
        new THREE.MeshStandardMaterial({ color: '#2b4c5e', roughness: 0.85 })
      );
      pack.position.set(0, 0.98, -0.17);
      pack.castShadow = true;
      bodyPivot.add(pack);
    }

    // Arms
    const armL = new THREE.Mesh(this.limbGeo, shirtMat);
    armL.position.set(-0.22, 1.18, 0);
    armL.castShadow = true;
    bodyPivot.add(armL);

    const armR = new THREE.Mesh(this.limbGeo, shirtMat);
    armR.position.set(0.22, 1.18, 0);
    armR.castShadow = true;
    bodyPivot.add(armR);

    // Handheld Camera on right hand
    const camMesh = new THREE.Mesh(
      this.camGeo,
      new THREE.MeshStandardMaterial({ color: '#1a1c1e', roughness: 0.4, metalness: 0.5 })
    );
    camMesh.position.set(0, -0.52, 0.08);
    armR.add(camMesh);

    // Camera Flash Spark
    const flashMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 });
    const flashMesh = new THREE.Mesh(this.flashGeo, flashMat);
    flashMesh.position.set(0, -0.5, 0.18);
    armR.add(flashMesh);

    // Head + Hair / Sunhat
    const head = new THREE.Mesh(this.headGeo, skinMat);
    head.position.y = 1.38;
    head.castShadow = true;
    bodyPivot.add(head);

    const isChild = idx % 3 === 1;
    if (isChild) {
      // Playful baseball cap for kids
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({ color: SHIRT_COLORS[(idx + 2) % SHIRT_COLORS.length], roughness: 0.75 })
      );
      cap.position.y = 1.42;
      bodyPivot.add(cap);
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.03, 0.14),
        new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.7 })
      );
      visor.position.set(0, 1.43, 0.14);
      bodyPivot.add(visor);
    } else if (idx % 4 === 2) {
      // Sunhat
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.25, 0.04, 12),
        new THREE.MeshStandardMaterial({ color: '#d4b47c', roughness: 0.85 })
      );
      brim.position.y = 1.48;
      bodyPivot.add(brim);
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.15, 0.1, 10),
        new THREE.MeshStandardMaterial({ color: '#c4a268', roughness: 0.85 })
      );
      crown.position.y = 1.54;
      bodyPivot.add(crown);
    } else {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.156, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
      hair.position.y = 1.4;
      bodyPivot.add(hair);
    }

    const heightScale = isChild ? 0.68 + (idx % 3) * 0.03 : 0.94 + (idx % 5) * 0.035;
    grp.scale.setScalar(heightScale);
    this.scene.add(grp);

    return { grp, bodyPivot, legL, legR, armL, armR, flashMesh, flashMat, isChild };
  }

  seedInitialVisitors() {
    // 1. Place 10 visitors inside the long zig-zag waiting queue right away!
    for (let q = 0; q < 10; q++) {
      const slotIdx = QUEUE_SLOTS.length - 1 - q * 2;
      if (slotIdx < 0) break;
      const slot = QUEUE_SLOTS[slotIdx];
      this.spawnVisitor('queue', slot.x, slot.z, slotIdx);
    }

    // 2. Place 5 initial guests (adults + happy kids) right along the Rabbit Enclosure fence!
    const rabbitEnc = ENCLOSURE_SPECS.find((e) => e.id === 'rabbit');
    if (rabbitEnc && rabbitEnc.viewPoints) {
      for (let r = 0; r < 5; r++) {
        const vp = rabbitEnc.viewPoints[r % rabbitEnc.viewPoints.length];
        const vx = vp.x + (Math.random() - 0.5) * 2.2;
        const vz = vp.z + (Math.random() - 0.5) * 1.4;
        const v = this.spawnVisitor('viewing', vx, vz, 0);
        v.currNode = rabbitEnc.navNodes[r % rabbitEnc.navNodes.length];
        v.targetEnclosure = rabbitEnc;
        v.yaw = Math.atan2(rabbitEnc.center.x - vx, rabbitEnc.center.z - vz);
        v.waitTimer = 3 + Math.random() * 4;
        if (v.isChild && r % 2 === 0) {
          v.mode = 'happy_child';
        }
      }
    }

    // 3. Place 20 visitors strolling paths across the zoo!
    for (let i = 0; i < 20; i++) {
      const nodeIdx = Math.floor(Math.random() * this.nav.nodes.length);
      const node = this.nav.nodes[nodeIdx];
      const vx = node.x + (Math.random() - 0.5) * 1.4;
      const vz = node.z + (Math.random() - 0.5) * 1.4;
      const v = this.spawnVisitor('explore', vx, vz, 0);
      v.currNode = nodeIdx;
      this.assignNextZooDestination(v);
    }
  }

  spawnVisitor(mode = 'parking', x = 0, z = -114, queueSlotIdx = 0) {
    const idx = this.visitors.length + Math.floor(Math.random() * 50);
    const meshData = this.createVisitorMesh(idx);
    meshData.grp.position.set(x, 0.05, z);

    const visitor = {
      id: `guest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: VISITOR_NAMES[idx % VISITOR_NAMES.length],
      isChild: meshData.isChild,
      meshData,
      x,
      z,
      yaw: 0,
      speed: 2.3 + Math.random() * 0.55,
      mode, // 'parking', 'queue', 'paying', 'explore', 'viewing', 'photo', 'food'
      queueSlotIdx,
      payTimer: 0,
      currNode: this.nav.pois.gateExit,
      route: [],
      targetEnclosure: null,
      waitTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      happiness: 85 + Math.floor(Math.random() * 14),
      photosTaken: 0
    };

    meshData.grp.traverse((obj) => {
      if (obj.isMesh && obj !== meshData.flashMesh) {
        obj.userData.clickType = 'visitor';
        obj.userData.visitorRef = visitor;
        this.pickables.push(obj);
      }
    });

    this.visitors.push(visitor);
    return visitor;
  }

  assignNextZooDestination(v) {
    const activeEnclosures = ENCLOSURE_SPECS.filter((e) => e.active !== false);
    const r = Math.random();
    if (r < 0.72 && activeEnclosures.length > 0) {
      // Visit an active animal enclosure viewpoint (Rabbit Meadow)
      const enc = activeEnclosures[Math.floor(Math.random() * activeEnclosures.length)];
      const destNode = enc.navNodes[Math.floor(Math.random() * enc.navNodes.length)];
      v.targetEnclosure = enc;
      v.route = bfsPath(this.nav.nodes, v.currNode, destNode);
      v.mode = 'explore';
    } else if (r < 0.87) {
      // Visit Food Court
      v.targetEnclosure = null;
      v.route = bfsPath(this.nav.nodes, v.currNode, this.nav.pois.foodCourt);
      v.mode = 'explore_food';
    } else {
      // Visit Lake or Washrooms
      const poi = Math.random() < 0.5 ? this.nav.pois.centralLake : this.nav.pois.washrooms;
      v.targetEnclosure = null;
      v.route = bfsPath(this.nav.nodes, v.currNode, poi);
      v.mode = 'explore_poi';
    }
  }

  getQueueCount() {
    let c = 0;
    for (const v of this.visitors) {
      if (v.mode === 'queue' || v.mode === 'paying' || v.mode === 'parking') c++;
    }
    return c;
  }

  getInsideCount() {
    return this.visitors.length - this.getQueueCount();
  }

  update(dt) {
    // Continuously spawn new guests from parking lot if below cap
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.visitors.length < this.maxVisitors) {
      const startX = (Math.random() - 0.5) * 14;
      const startZ = -114 - Math.random() * 8;
      this.spawnVisitor('parking', startX, startZ, 0);
      this.spawnTimer = 2.4 + Math.random() * 2.0;
    }

    // Track occupied queue slots so guests line up neatly without bunching!
    const occupiedSlots = new Set();
    for (const v of this.visitors) {
      if (v.mode === 'queue' || v.mode === 'paying') {
        occupiedSlots.add(v.queueSlotIdx);
      }
    }

    for (const v of this.visitors) {
      let moving = false;

      if (v.mode === 'parking') {
        // Walk from parking lot to queue entry slot 0
        const entry = QUEUE_SLOTS[0];
        const dx = entry.x - v.x;
        const dz = entry.z - v.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.1) {
          v.mode = 'queue';
          v.queueSlotIdx = 0;
        } else {
          this.steerMove(v, entry.x, entry.z, dt, false);
          moving = true;
        }
      } else if (v.mode === 'queue') {
        const targetSlot = QUEUE_SLOTS[v.queueSlotIdx];
        const dx = targetSlot.x - v.x;
        const dz = targetSlot.z - v.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.35) {
          this.steerMove(v, targetSlot.x, targetSlot.z, dt, false);
          moving = true;
        } else {
          // Face next slot or counter
          if (v.queueSlotIdx < QUEUE_SLOTS.length - 1) {
            if (!occupiedSlots.has(v.queueSlotIdx + 1)) {
              occupiedSlots.delete(v.queueSlotIdx);
              v.queueSlotIdx += 1;
              occupiedSlots.add(v.queueSlotIdx);
            } else {
              const nextS = QUEUE_SLOTS[v.queueSlotIdx + 1];
              v.yaw = Math.atan2(nextS.x - v.x, nextS.z - v.z);
            }
          } else {
            // Reached Ticket Counter!
            v.mode = 'paying';
            v.payTimer = 1.25;
            v.yaw = Math.PI / 2; // Face ticket booth
          }
        }
      } else if (v.mode === 'paying') {
        v.payTimer -= dt;
        if (v.payTimer <= 0) {
          // Pay entry ticket fee!
          this.worldState.addCash(this.worldState.ticketPrice, 'ticket');
          this.worldState.totalTicketsSold += 1;
          occupiedSlots.delete(v.queueSlotIdx);

          // Step through turnstiles into gate exit
          v.currNode = this.nav.pois.gateExit;
          this.assignNextZooDestination(v);
          v.route.unshift(this.nav.pois.gateExit);
        }
      } else if (v.mode === 'explore' || v.mode === 'explore_food' || v.mode === 'explore_poi') {
        if (v.route.length === 0) {
          if (v.mode === 'explore' && v.targetEnclosure) {
            v.mode = 'viewing';
            v.waitTimer = 4.0 + Math.random() * 5.0;
            v.yaw = Math.atan2(v.targetEnclosure.center.x - v.x, v.targetEnclosure.center.z - v.z);
          } else if (v.mode === 'explore_food') {
            v.mode = 'viewing';
            v.waitTimer = 4.5 + Math.random() * 3;
            this.worldState.addCash(12, 'food');
            this.worldState.foodSales += 12;
          } else {
            v.mode = 'viewing';
            v.waitTimer = 3.5 + Math.random() * 3;
          }
        } else {
          const nextNodeIdx = v.route[0];
          const node = this.nav.nodes[nextNodeIdx];
          const dx = node.x - v.x;
          const dz = node.z - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 1.15) {
            v.currNode = nextNodeIdx;
            v.route.shift();
          } else {
            this.steerMove(v, node.x, node.z, dt, true);
            moving = true;
          }
        }
      } else if (v.mode === 'viewing') {
        v.waitTimer -= dt;
        // Children react happily when watching rabbits!
        if (v.targetEnclosure && v.isChild && v.waitTimer < 4.2 && Math.random() < 0.14) {
          v.mode = 'happy_child';
          v.waitTimer = 2.4;
          v.happiness = Math.min(100, v.happiness + 4);
        } else if (v.targetEnclosure && !v.isChild && v.waitTimer < 3.2 && v.waitTimer > 1.8 && Math.random() < 0.12) {
          // Adults take photographs of the rabbits!
          v.mode = 'photo';
          v.waitTimer = 1.2;
          v.photosTaken += 1;
          v.meshData.flashMat.opacity = 1.0;
        }
        if (v.waitTimer <= 0) {
          this.assignNextZooDestination(v);
        }
      } else if (v.mode === 'happy_child') {
        v.waitTimer -= dt;
        if (v.waitTimer <= 0) {
          this.assignNextZooDestination(v);
        }
      } else if (v.mode === 'photo') {
        v.waitTimer -= dt;
        v.meshData.flashMat.opacity = Math.max(0, v.meshData.flashMat.opacity - dt * 4.5);
        if (v.waitTimer <= 0) {
          v.meshData.flashMat.opacity = 0;
          this.assignNextZooDestination(v);
        }
      }

      this.animateVisitor(v, dt, moving);
    }
  }

  steerMove(v, tx, tz, dt, avoidPeers = true) {
    const dx = tx - v.x;
    const dz = tz - v.z;
    const dist = Math.hypot(dx, dz) || 1;
    let vx = (dx / dist) * v.speed;
    let vz = (dz / dist) * v.speed;

    // Separation force so visitors never overlap each other!
    if (avoidPeers) {
      for (const other of this.visitors) {
        if (other === v) continue;
        const ox = v.x - other.x;
        const oz = v.z - other.z;
        const d2 = ox * ox + oz * oz;
        if (d2 > 0.0001 && d2 < 1.35 * 1.35) {
          const d = Math.sqrt(d2);
          const push = ((1.35 - d) / 1.35) * 2.4;
          vx += (ox / d) * push;
          vz += (oz / d) * push;
        }
      }
    }

    const desiredYaw = Math.atan2(vx, vz);
    const diff = Math.atan2(Math.sin(desiredYaw - v.yaw), Math.cos(desiredYaw - v.yaw));
    v.yaw += diff * Math.min(1, dt * 8.0);

    const speedNow = Math.min(v.speed * 1.15, Math.hypot(vx, vz));
    v.x += Math.sin(v.yaw) * speedNow * dt;
    v.z += Math.cos(v.yaw) * speedNow * dt;
  }

  animateVisitor(v, dt, moving) {
    const m = v.meshData;
    m.grp.position.set(v.x, 0.05, v.z);
    m.grp.rotation.y = v.yaw;

    if (moving) {
      v.walkPhase += dt * v.speed * 4.2;
      const swing = Math.sin(v.walkPhase) * 0.55;
      m.legL.rotation.x = swing;
      m.legR.rotation.x = -swing;
      m.armL.rotation.x = -swing * 0.7;
      m.armR.rotation.x = swing * 0.7;
      m.bodyPivot.position.y = Math.abs(Math.sin(v.walkPhase)) * 0.035;
    } else if (v.mode === 'happy_child') {
      // Excited happy jump & waving arms reaction for children watching rabbits!
      const t = performance.now() * 0.009 + v.walkPhase;
      m.legL.rotation.x = Math.sin(t) * 0.25;
      m.legR.rotation.x = -Math.sin(t) * 0.25;
      m.armL.rotation.x = -2.1 + Math.sin(t * 1.4) * 0.35;
      m.armR.rotation.x = -2.1 - Math.sin(t * 1.4) * 0.35;
      m.bodyPivot.position.y = Math.abs(Math.sin(t)) * 0.17;
    } else {
      m.legL.rotation.x += (0 - m.legL.rotation.x) * Math.min(1, dt * 8);
      m.legR.rotation.x += (0 - m.legR.rotation.x) * Math.min(1, dt * 8);
      m.armL.rotation.x += (0 - m.armL.rotation.x) * Math.min(1, dt * 8);

      // Raise camera arm when taking photos!
      const targetArmR = v.mode === 'photo' ? -1.45 : 0;
      m.armR.rotation.x += (targetArmR - m.armR.rotation.x) * Math.min(1, dt * 10);
      m.bodyPivot.position.y = 0;
    }
  }
}
