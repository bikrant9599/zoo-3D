// GameJuice: Lightweight visual polish & first-60-second guidance.
// - Floating 3D-projected "+₹" cash & milestone popups
// - Pooled 3D confetti celebration bursts on unlocks
// - Subtle floating golden 3D objective beacon pointing to next cash pickup or unlock

import * as THREE from 'three';

const BURST_COLORS = [0xf5b942, 0x34d399, 0x60a5fa, 0xfb7185, 0xfef08a, 0xa78bfa];
const MAX_BURST_PARTS = 26;

export class GameJuice {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this._layer = null;
    this._popups = [];
    this._particles = [];
    this._projVec = new THREE.Vector3();

    this._particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.05);
    this._particleMats = BURST_COLORS.map((hex) => new THREE.MeshBasicMaterial({ color: hex }));

    // Floating golden chevron beacon guiding players straight to the next goal
    this.beaconGroup = new THREE.Group();
    this.beaconGroup.visible = false;
    this.beaconGroup.userData.dynamic = true;
    this.beaconGroup.userData.noGrayscale = true;

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.35
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.72, 4), beaconMat);
    cone.rotation.x = Math.PI;
    cone.position.y = 0.36;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), beaconMat);
    diamond.position.y = 1.05;
    this.beaconGroup.add(cone, diamond);
    this.beaconTarget = null;
    this._beaconPhase = 0;
    this.scene.add(this.beaconGroup);
  }

  _ensureLayer() {
    if (this._layer) return this._layer;
    const el = document.getElementById('fx-layer');
    if (el) {
      this._layer = el;
      return el;
    }
    return null;
  }

  spawnFloatingText(worldX, worldY, worldZ, text, kind = 'cash') {
    const layer = this._ensureLayer();
    if (!layer) return;
    const node = document.createElement('div');
    node.className = `fx-popup fx-${kind}`;
    node.textContent = text;
    layer.appendChild(node);
    this._popups.push({
      node,
      pos: new THREE.Vector3(worldX, worldY, worldZ),
      age: 0,
      life: kind === 'milestone' ? 1.8 : 1.25
    });
  }

  spawnBurst(x, y, z, count = MAX_BURST_PARTS) {
    const n = Math.min(MAX_BURST_PARTS, count);
    for (let i = 0; i < n; i++) {
      const mat = this._particleMats[i % this._particleMats.length];
      const mesh = new THREE.Mesh(this._particleGeo, mat);
      mesh.userData.dynamic = true;
      mesh.userData.noGrayscale = true;
      mesh.position.set(x, y + 1.2, z);
      const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.4;
      const spd = 2.4 + Math.random() * 4.2;
      this.scene.add(mesh);
      this._particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 4.5 + Math.random() * 4.6,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 9,
        age: 0,
        life: 1.05 + Math.random() * 0.45
      });
    }
  }

  setBeaconTarget(targetPos) {
    if (!targetPos) {
      this.beaconTarget = null;
      this.beaconGroup.visible = false;
      return;
    }
    this.beaconTarget = targetPos;
    this.beaconGroup.visible = true;
  }

  update(dt, isShowcase = false) {
    // 1. Floating 3D beacon
    if (this.beaconTarget && !isShowcase) {
      this._beaconPhase += dt * 3.2;
      const bob = Math.sin(this._beaconPhase) * 0.34;
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(this.beaconTarget.x, 2.95 + bob, this.beaconTarget.z);
      this.beaconGroup.rotation.y += dt * 1.9;
    } else {
      this.beaconGroup.visible = false;
    }

    // 2. Confetti particles
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        this._particles.splice(i, 1);
        continue;
      }
      p.vy -= 11.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.12, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      const t = 1 - p.age / p.life;
      p.mesh.scale.setScalar(Math.max(0.05, t));
    }

    // 3. Screen-projected floating cash / unlock popups
    if (this._popups.length > 0) {
      const vw = window.visualViewport?.width || window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;
      for (let i = this._popups.length - 1; i >= 0; i--) {
        const pop = this._popups[i];
        pop.age += dt;
        if (pop.age >= pop.life) {
          pop.node.remove();
          this._popups.splice(i, 1);
          continue;
        }
        const t = pop.age / pop.life;
        this._projVec.set(pop.pos.x, pop.pos.y + t * 2.1, pop.pos.z).project(this.camera);
        if (this._projVec.z > 1) {
          pop.node.style.opacity = '0';
          continue;
        }
        const sx = (this._projVec.x * 0.5 + 0.5) * vw;
        const sy = (-this._projVec.y * 0.5 + 0.5) * vh;
        const opacity = t < 0.15 ? t / 0.15 : t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
        const scale = t < 0.18 ? 0.8 + (t / 0.18) * 0.32 : 1.05;
        pop.node.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
        pop.node.style.opacity = String(Math.max(0, opacity).toFixed(2));
      }
    }
  }
}
