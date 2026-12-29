import * as THREE from 'three';
import { ellipseDist, getTerrainHeight } from '../zoo/ZooLayout.js';
import { getTrainStationSurfaceY } from '../zoo/TrainLayout.js';

function damp(a, b, lambda, dt) {
  return THREE.MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt));
}

export class ManagerCharacter {
  constructor(scene, visitorFactory, audioSystem, collisionWorld) {
    this.scene = scene;
    this.audio = audioSystem;
    this.collisionWorld = collisionWorld;
    this.rig = visitorFactory.createManagerHuman();

    this.id = 'manager_player';
    this.colliderRadius = 0.44;
    this.skipDynamicCollision = false;

    // Start inside the Zoo Entrance Concourse, facing toward Fluffy Rabbit Meadow & Central Plaza
    this.x = -2.5;
    this.z = -64;
    this.yaw = 0.28;
    this.walkSpeed = 3.8;
    this.runSpeed = 6.8;
    this.currentSpeed = 0;
    this.isRunning = false;
    this.walkPhase = 0;
    this.lastStepHalf = 0;
    this.idlePhase = 0.7;

    this.moveBlend = 0;
    this.runBlend = 0;

    // Physical interaction animation state
    this.actionType = null; // 'collect' | 'feed' | 'water' | 'clean' | 'greet'
    this.actionTimer = 0;
    this.actionDuration = 1.0;

    // Input state (keyboard + mobile virtual joystick)
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0, mag: 0, active: false };
    this.bindInputs();

    this.rig.root.position.set(this.x, 0.05, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.scene.add(this.rig.root);

    // Subtle cash/care particle burst pool
    this.particles = [];
    this.partGeo = new THREE.SphereGeometry(0.08, 6, 6);
  }

  bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.setTouchMove(0, 0);
    });
  }

  setTouchMove(right, forward) {
    const mag = Math.min(1, Math.hypot(right, forward));
    if (mag < 0.08) {
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.touchMove.mag = 0;
      this.touchMove.active = false;
    } else {
      this.touchMove.x = right;
      this.touchMove.y = forward;
      this.touchMove.mag = mag;
      this.touchMove.active = true;
    }
  }

  hasMovementInput() {
    return (
      this.touchMove.active ||
      this.keys.has('w') ||
      this.keys.has('s') ||
      this.keys.has('a') ||
      this.keys.has('d') ||
      this.keys.has('arrowup') ||
      this.keys.has('arrowdown') ||
      this.keys.has('arrowleft') ||
      this.keys.has('arrowright')
    );
  }

  triggerAction(type, lookX = null, lookZ = null) {
    this.actionType = type;
    this.actionDuration = type === 'clean' ? 1.45 : type === 'collect' ? 1.0 : 1.25;
    this.actionTimer = this.actionDuration;

    if (lookX !== null && lookZ !== null) {
      this.yaw = Math.atan2(lookX - this.x, lookZ - this.z);
    }

    // Spawn celebratory particle burst
    const colHex =
      type === 'collect'
        ? '#f5b942'
        : type === 'water'
          ? '#38bdf8'
          : type === 'feed'
            ? '#fb923c'
            : '#34d399';
    const mat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 1 });
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(this.partGeo, mat);
      const px = (lookX ?? this.x) + (Math.random() - 0.5) * 0.8;
      const pz = (lookZ ?? this.z) + (Math.random() - 0.5) * 0.8;
      m.position.set(px, 0.9 + Math.random() * 0.6, pz);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        mat,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 1.6 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 1.4,
        life: 0.85
      });
    }
  }

  update(dt, cameraYaw) {
    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= 3.2 * dt;
        p.mat.opacity = Math.max(0, p.life / 0.85);
      }
    }

    // Active physical action pauses locomotion briefly unless player steers away
    if (this.actionTimer > 0) {
      this.actionTimer -= dt;
      if (this.actionTimer <= 0) {
        this.actionType = null;
        if (this.rig.broomGrp) this.rig.broomGrp.visible = false;
      }
    }

    // Movement vector relative to camera horizontal yaw (seamless PC keyboard + mobile analog joystick)
    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) moveForward += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) moveForward -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) moveRight += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) moveRight -= 1;

    let analogScale = 1.0;
    let joyRun = false;
    if (this.touchMove.active && moveForward === 0 && moveRight === 0) {
      moveRight = this.touchMove.x;
      moveForward = this.touchMove.y;
      analogScale = Math.min(1.0, Math.max(0.35, this.touchMove.mag));
      joyRun = this.touchMove.mag > 0.8;
    }

    const wantsMove = moveForward !== 0 || moveRight !== 0;
    this.isRunning = wantsMove && (this.keys.has('shift') || joyRun);

    if (wantsMove) {
      // Cancel action smoothly if player deliberately starts walking
      if (this.actionTimer > 0 && this.actionTimer < this.actionDuration - 0.25) {
        this.actionTimer = 0;
        this.actionType = null;
        if (this.rig.broomGrp) this.rig.broomGrp.visible = false;
      }

      const fwdX = -Math.sin(cameraYaw);
      const fwdZ = -Math.cos(cameraYaw);
      const rgtX = Math.cos(cameraYaw);
      const rgtZ = -Math.sin(cameraYaw);

      let dirX = fwdX * moveForward + rgtX * moveRight;
      let dirZ = fwdZ * moveForward + rgtZ * moveRight;
      const len = Math.hypot(dirX, dirZ) || 1;
      dirX /= len;
      dirZ /= len;

      const targetSpeed = (this.isRunning ? this.runSpeed : this.walkSpeed) * (joyRun ? 1.0 : analogScale);
      this.currentSpeed = damp(this.currentSpeed, targetSpeed, 14.5, dt);

      const desiredYaw = Math.atan2(dirX, dirZ);
      const diff = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
      this.yaw += diff * Math.min(1, dt * 12.5);

      const nextX = this.x + dirX * this.currentSpeed * dt;
      const nextZ = this.z + dirZ * this.currentSpeed * dt;
      this.resolveAndApplyPosition(nextX, nextZ);
    } else {
      this.currentSpeed = damp(this.currentSpeed, 0, 16, dt);
    }

    this.animate(dt);
  }

  resolveAndApplyPosition(nx, nz) {
    const resolved = this.collisionWorld.resolveStatic(nx, nz, this.colliderRadius, {
      allowRabbitGate: true,
      prevX: this.x,
      prevZ: this.z
    });
    if (this.trainSystem) {
      const gateBlock = this.trainSystem.checkCrossingBlock(this.x, this.z, resolved.x, resolved.z, this.colliderRadius);
      if (gateBlock) {
        this.currentSpeed = 0;
        return;
      }
    }
    if (this.expansionBounds && this.expansionBounds.isBlockedTransition(this.x, this.z, resolved.x, resolved.z)) {
      this.currentSpeed = 0;
      return;
    }
    this.x = resolved.x;
    this.z = resolved.z;
  }

  animate(dt) {
    const r = this.rig;
    const now = performance.now();
    const isMoving = this.currentSpeed > 0.15;

    this.moveBlend = damp(this.moveBlend, isMoving ? Math.min(1, this.currentSpeed / this.walkSpeed) : 0, 12, dt);
    this.runBlend = damp(this.runBlend, isMoving && this.isRunning ? 1 : 0, 10, dt);

    const surfY = getTrainStationSurfaceY(this.x, this.z);
    const groundY = surfY !== null ? surfY : Math.max(0.05, getTerrainHeight(this.x, this.z));
    r.root.position.set(this.x, groundY, this.z);
    r.root.rotation.y = this.yaw;

    if (isMoving) {
      this.walkPhase += dt * (this.currentSpeed / r.heightScale) * 4.55;
      const halfStep = Math.floor(this.walkPhase / Math.PI);
      if (halfStep !== this.lastStepHalf) {
        this.lastStepHalf = halfStep;
        const inRabbitGrass = ellipseDist(this.x, this.z, 26, -63, 12.5, 10.0) < 1.0;
        const onRamp = surfY !== null && surfY > 0.08 && surfY < 0.41;
        const onDeck = onRamp || (this.x > 16 && this.x < 24 && this.z > -54 && this.z < -51.5) ||
                       (Math.hypot(this.x - (-4), this.z - 5) < 4.2);
        const surface = inRabbitGrass ? 'grass' : onDeck ? 'wood' : 'stone';
        this.audio?.playFootstep(this.isRunning, surface);
      }
    }

    const sinP = Math.sin(this.walkPhase);
    const cosP = Math.cos(this.walkPhase);
    const strideAmp = (0.42 + this.runBlend * 0.32) * this.moveBlend;

    let hipLX = sinP * strideAmp;
    let hipRX = -sinP * strideAmp;
    let kneeLX = Math.max(0, -cosP) * (0.54 + this.runBlend * 0.44) * this.moveBlend;
    let kneeRX = Math.max(0, cosP) * (0.54 + this.runBlend * 0.44) * this.moveBlend;
    let ankleLX = -hipLX * 0.35 - kneeLX * 0.35;
    let ankleRX = -hipRX * 0.35 - kneeRX * 0.35;

    let armLX = -sinP * strideAmp * 0.72;
    let armRX = sinP * strideAmp * 0.72;
    let elbowLX = -0.18 - this.runBlend * 0.9 - Math.max(0, -sinP) * 0.25 * this.moveBlend;
    let elbowRX = -0.18 - this.runBlend * 0.9 - Math.max(0, sinP) * 0.25 * this.moveBlend;

    let pelvisY = r.hipHeight - Math.abs(sinP) * 0.022 * this.moveBlend;
    let pelvisX = Math.cos(this.walkPhase) * 0.018 * this.moveBlend;
    let pelvisRoll = Math.sin(this.walkPhase) * 0.025 * this.moveBlend;
    let spineX = this.runBlend * 0.16;
    let spineY = -sinP * 0.075 * this.moveBlend;

    // Natural breathing & subtle idle weight shift
    if (!isMoving && !this.actionType) {
      const idleShift = Math.sin(now * 0.0011 + this.idlePhase);
      spineX += Math.sin(now * 0.0022) * 0.015;
      pelvisX += idleShift * 0.015;
      pelvisRoll += idleShift * 0.016;
      r.headPivot.rotation.y = damp(r.headPivot.rotation.y, Math.sin(now * 0.0009) * 0.25, 3, dt);
      r.headPivot.rotation.x = damp(r.headPivot.rotation.x, 0.02, 4, dt);
    } else {
      r.headPivot.rotation.y = damp(r.headPivot.rotation.y, 0, 6, dt);
      r.headPivot.rotation.x = damp(r.headPivot.rotation.x, 0.04, 6, dt);
    }

    // Physical interaction animations!
    if (this.actionType && this.actionTimer > 0) {
      const p = 1 - this.actionTimer / this.actionDuration;
      const envelope = Math.sin(p * Math.PI); // Smooth 0 -> 1 -> 0 bell curve!

      if (this.actionType === 'collect') {
        armRX = THREE.MathUtils.lerp(armRX, -1.25, envelope);
        elbowRX = THREE.MathUtils.lerp(elbowRX, -0.45, envelope);
        spineX = THREE.MathUtils.lerp(spineX, 0.12, envelope);
      } else if (this.actionType === 'feed' || this.actionType === 'water') {
        pelvisY = THREE.MathUtils.lerp(pelvisY, r.hipHeight - 0.16, envelope);
        hipLX = THREE.MathUtils.lerp(hipLX, -0.45, envelope);
        hipRX = THREE.MathUtils.lerp(hipRX, -0.45, envelope);
        kneeLX = THREE.MathUtils.lerp(kneeLX, 0.72, envelope);
        kneeRX = THREE.MathUtils.lerp(kneeRX, 0.72, envelope);
        spineX = THREE.MathUtils.lerp(spineX, 0.38, envelope);
        armRX = THREE.MathUtils.lerp(armRX, -0.95 + Math.sin(p * 18) * 0.15, envelope);
        armLX = THREE.MathUtils.lerp(armLX, -0.75, envelope);
      } else if (this.actionType === 'clean') {
        if (r.broomGrp) r.broomGrp.visible = true;
        const sweep = Math.sin(p * Math.PI * 6) * 0.35;
        spineX = THREE.MathUtils.lerp(spineX, 0.24, envelope);
        spineY = THREE.MathUtils.lerp(spineY, sweep * 0.5, envelope);
        armRX = THREE.MathUtils.lerp(armRX, -0.95 + sweep * 0.4, envelope);
        armLX = THREE.MathUtils.lerp(armLX, -0.85 - sweep * 0.3, envelope);
        elbowRX = THREE.MathUtils.lerp(elbowRX, -0.55, envelope);
      } else if (this.actionType === 'greet') {
        const wave = Math.sin(p * Math.PI * 5) * 0.35;
        armRX = THREE.MathUtils.lerp(armRX, -2.35 + wave, envelope);
        elbowRX = THREE.MathUtils.lerp(elbowRX, -0.45, envelope);
      }
    }

    // Natural periodic eye blinking for the player avatar
    if (r.eyelids && r.eyelids.length === 2) {
      const blinkCycle = (now * 0.00027 + this.idlePhase) % 1;
      const lidX = blinkCycle > 0.968 ? 0.18 : -Math.PI * 0.48;
      r.eyelids[0].rotation.x = lidX;
      r.eyelids[1].rotation.x = lidX;
    }

    r.pelvisPivot.position.y = pelvisY;
    r.pelvisPivot.position.x = pelvisX;
    r.pelvisPivot.rotation.z = pelvisRoll;
    r.spinePivot.rotation.x = spineX;
    r.spinePivot.rotation.y = spineY;

    r.legL.hipPivot.rotation.x = hipLX;
    r.legR.hipPivot.rotation.x = hipRX;
    r.legL.kneePivot.rotation.x = kneeLX;
    r.legR.kneePivot.rotation.x = kneeRX;
    r.legL.anklePivot.rotation.x = ankleLX;
    r.legR.anklePivot.rotation.x = ankleRX;

    r.armL.shoulderPivot.rotation.x = armLX;
    r.armR.shoulderPivot.rotation.x = armRX;
    r.armL.elbowPivot.rotation.x = elbowLX;
    r.armR.elbowPivot.rotation.x = elbowRX;
  }
}
