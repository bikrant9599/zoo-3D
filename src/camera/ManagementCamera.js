import * as THREE from 'three';
import { CAMERA_PRESETS } from '../zoo/ZooLayout.js';

export class ManagementCamera {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.target = new THREE.Vector3(0, 0, -8);
    this.desiredTarget = this.target.clone();

    // Spherical coordinates around target
    this.yaw = 0;
    this.desiredYaw = 0;
    this.pitch = 0.62; // ~35.5 deg elevation from horizon -> high-angle cinematic view
    this.desiredPitch = 0.62;
    this.distance = 158;
    this.desiredDistance = 158;

    this.minDistance = 10;
    this.maxDistance = 230;
    this.minPitch = 0.24;
    this.maxPitch = 1.32;

    this.keys = new Set();
    this.dragMode = null; // 'pan' | 'orbit'
    this.lastMouse = { x: 0, y: 0 };
    this.dragMoved = 0;

    this.tourActive = false;
    this.followEntity = null;

    this.initFromPreset(CAMERA_PRESETS.overview, true);
    this.bindEvents();
  }

  initFromPreset(preset, instant = false) {
    const offset = preset.pos.clone().sub(preset.target);
    const dist = offset.length();
    const pitch = Math.asin(THREE.MathUtils.clamp(offset.y / dist, -0.99, 0.99));
    const yaw = Math.atan2(offset.x, offset.z);

    this.desiredTarget.copy(preset.target);
    this.desiredDistance = dist;
    this.desiredPitch = THREE.MathUtils.clamp(pitch, this.minPitch, this.maxPitch);
    this.desiredYaw = yaw;

    if (instant) {
      this.target.copy(this.desiredTarget);
      this.distance = this.desiredDistance;
      this.pitch = this.desiredPitch;
      this.yaw = this.desiredYaw;
      this.applyCameraTransform();
    }
  }

  flyToPreset(preset) {
    this.followEntity = null;
    this.tourActive = false;
    this.initFromPreset(preset, false);
  }

  resetOverview() {
    this.flyToPreset(CAMERA_PRESETS.overview);
  }

  follow(entity) {
    this.followEntity = entity;
    this.tourActive = false;
    this.desiredDistance = Math.min(this.desiredDistance, 20);
    this.desiredPitch = 0.42;
  }

  bindEvents() {
    const el = this.domElement;

    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.dragMoved = 0;
      if (e.button === 2 || e.shiftKey) {
        this.dragMode = 'orbit';
      } else if (e.button === 0 || e.button === 1) {
        this.dragMode = 'pan';
      }
      if (this.dragMode) {
        this.tourActive = false;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.dragMode) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.dragMoved += Math.abs(dx) + Math.abs(dy);

      if (this.dragMode === 'orbit') {
        this.desiredYaw -= dx * 0.0055;
        this.desiredPitch = THREE.MathUtils.clamp(
          this.desiredPitch + dy * 0.0045,
          this.minPitch,
          this.maxPitch
        );
      } else if (this.dragMode === 'pan') {
        if (this.dragMoved > 6) this.followEntity = null;
        const panScale = this.distance * 0.00145;
        const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        this.desiredTarget.addScaledVector(right, -dx * panScale);
        this.desiredTarget.addScaledVector(forward, dy * panScale);
        this.clampTarget();
      }
    });

    window.addEventListener('pointerup', () => {
      this.dragMode = null;
    });

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.tourActive = false;
        const factor = 1 + Math.sign(e.deltaY) * 0.11;
        this.desiredDistance = THREE.MathUtils.clamp(
          this.desiredDistance * factor,
          this.minDistance,
          this.maxDistance
        );
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === 'r') {
        this.resetOverview();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
  }

  clampTarget() {
    this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -128, 128);
    this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -140, 110);
    this.desiredTarget.y = 0.5;
  }

  update(dt) {
    // Keyboard movement (WASD / Arrows + Q/E rotate)
    const moveSpeed = Math.max(18, this.distance * 0.55) * dt;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let moved = false;
    if (this.keys.has('w') || this.keys.has('arrowup')) {
      this.desiredTarget.addScaledVector(forward, moveSpeed);
      moved = true;
    }
    if (this.keys.has('s') || this.keys.has('arrowdown')) {
      this.desiredTarget.addScaledVector(forward, -moveSpeed);
      moved = true;
    }
    if (this.keys.has('a') || this.keys.has('arrowleft')) {
      this.desiredTarget.addScaledVector(right, -moveSpeed);
      moved = true;
    }
    if (this.keys.has('d') || this.keys.has('arrowright')) {
      this.desiredTarget.addScaledVector(right, moveSpeed);
      moved = true;
    }
    if (this.keys.has('q')) {
      this.desiredYaw += 1.35 * dt;
    }
    if (this.keys.has('e')) {
      this.desiredYaw -= 1.35 * dt;
    }
    if (moved) {
      this.followEntity = null;
      this.tourActive = false;
      this.clampTarget();
    }

    // Gentle cinematic orbit tour
    if (this.tourActive) {
      this.desiredYaw += dt * 0.085;
      this.desiredDistance += (138 - this.desiredDistance) * dt * 0.5;
      this.desiredPitch += (0.56 - this.desiredPitch) * dt * 0.5;
    }

    // Follow animal or visitor smoothly
    if (this.followEntity) {
      this.desiredTarget.set(this.followEntity.x, 1.4, this.followEntity.z);
    }

    // Smooth damped interpolation
    const damp = 1 - Math.exp(-8.5 * dt);
    this.target.lerp(this.desiredTarget, damp);
    this.distance += (this.desiredDistance - this.distance) * damp;
    this.pitch += (this.desiredPitch - this.pitch) * damp;

    // Shortest-angle yaw lerp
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
