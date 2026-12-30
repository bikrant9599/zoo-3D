import * as THREE from 'three';
import { CAMERA_PRESETS } from '../zoo/ZooLayout.js';

export class ManagementCamera {
  constructor(camera, domElement, player) {
    this.camera = camera;
    this.domElement = domElement;
    this.player = player;

    this.mode = 'follow'; // 'follow' | 'aerial'
    this.target = new THREE.Vector3(player.x, 1.45, player.z);
    this.desiredTarget = this.target.clone();

    // Third-person spherical orbit behind Zoo Manager
    this.yaw = player.yaw + Math.PI; // Camera looks from behind player toward the zoo
    this.desiredYaw = this.yaw;
    this.pitch = 0.36;
    this.desiredPitch = 0.36;
    this.distance = 10.5;
    this.desiredDistance = 10.5;

    this.minDistance = 4.2;
    this.maxDistance = 185;
    this.minPitch = 0.14;
    this.maxPitch = 1.28;

    this.keys = new Set();
    this.isDragging = false;
    this.lastMouse = { x: 0, y: 0 };
    this.activePointers = new Map(); // pointerId -> { x, y, type } (supports simultaneous joystick + orbit + pinch zoom!)
    this.lastPinchDist = 0;

    this.applyCameraTransform();
    this.bindEvents();
  }

  zoomBy(factor) {
    this.desiredDistance = THREE.MathUtils.clamp(
      this.desiredDistance * factor,
      this.minDistance,
      this.maxDistance
    );
  }

  toggleAerialView() {
    if (this.mode === 'follow') {
      this.mode = 'aerial';
      const preset = CAMERA_PRESETS.overview;
      this.focusCameraView(preset.pos, preset.target);
    } else {
      this.returnToPlayer();
    }
    return this.mode;
  }

  focusCameraView(pos, target) {
    this.mode = 'aerial';
    const offset = pos.clone().sub(target);
    const dist = offset.length();
    this.desiredTarget.copy(target);
    this.desiredDistance = dist;
    this.desiredPitch = Math.asin(THREE.MathUtils.clamp(offset.y / dist, -0.99, 0.99));
    this.desiredYaw = Math.atan2(offset.x, offset.z);
  }

  startShowcase(centerX = 16, centerZ = -63) {
    this.mode = 'showcase';
    this.desiredTarget.set(centerX, 2.2, centerZ);
    this.target.copy(this.desiredTarget);
    this.desiredDistance = 24;
    this.distance = 24;
    this.desiredPitch = 0.43;
    this.pitch = 0.43;
    this.desiredYaw = 0.55;
    this.yaw = 0.55;
    this.applyCameraTransform();
  }

  returnToPlayer() {
    this.mode = 'follow';
    this.desiredDistance = 10.5;
    this.desiredPitch = 0.36;
  }

  bindEvents() {
    const el = this.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      try { el.setPointerCapture(e.pointerId); } catch {}
      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.lastMouse = { x: e.clientX, y: e.clientY };
        this.lastPinchDist = 0;
      } else if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    });

    const onMove = (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      const prev = this.activePointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this.activePointers.size >= 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.lastPinchDist > 8 && dist > 8) {
          this.zoomBy(this.lastPinchDist / dist);
        }
        this.lastPinchDist = dist;
        return;
      }

      const yawSens = prev.type === 'touch' ? 0.0072 : 0.0055;
      const pitchSens = prev.type === 'touch' ? 0.0058 : 0.0045;
      this.desiredYaw -= dx * yawSens;
      this.desiredPitch = THREE.MathUtils.clamp(
        this.desiredPitch + dy * pitchSens,
        this.minPitch,
        this.maxPitch
      );
    };
    window.addEventListener('pointermove', onMove);

    const onEnd = (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.lastPinchDist = 0;
      this.isDragging = this.activePointers.size > 0;
    };
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    el.addEventListener('lostpointercapture', onEnd);

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomBy(1 + Math.sign(e.deltaY) * 0.11);
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === 'v') {
        this.toggleAerialView();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
  }

  update(dt) {
    // Q / E smooth camera orbit around character or aerial target
    if (this.keys.has('q')) this.desiredYaw += 1.45 * dt;
    if (this.keys.has('e') && !this.interactLock) {
      // Note: E is used for interaction; camera rotation uses drag or Q/C
    }

    // Gentle live orbit around sunny starter zoo while on the Title + PLAY screen
    if (this.mode === 'showcase') {
      this.desiredYaw += 0.14 * dt;
      this.desiredPitch = 0.42 + Math.sin(performance.now() * 0.0004) * 0.05;
    }

    // If player walks while in aerial overview, smoothly zoom back behind the Zoo Manager!
    if (this.mode === 'aerial' && this.player.hasMovementInput()) {
      this.returnToPlayer();
    }

    if (this.mode === 'follow') {
      this.desiredTarget.set(this.player.x, 1.48, this.player.z);
    }

    const damp = 1 - Math.exp(-9.5 * dt);
    this.target.lerp(this.desiredTarget, damp);
    this.distance += (this.desiredDistance - this.distance) * damp;
    this.pitch += (this.desiredPitch - this.pitch) * damp;

    const yawDiff = Math.atan2(Math.sin(this.desiredYaw - this.yaw), Math.cos(this.desiredYaw - this.yaw));
    this.yaw += yawDiff * damp;

    this.applyCameraTransform();
  }

  applyCameraTransform() {
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horiz,
      this.target.y + vert,
      this.target.z + Math.cos(this.yaw) * horiz
    );
    this.camera.lookAt(this.target);
  }
}
