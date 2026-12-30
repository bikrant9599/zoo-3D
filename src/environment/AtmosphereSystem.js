// AtmosphereSystem: Procedural Daylight HDRI IBL + local reflection probe + subtle environmental particles.
// 100% offline / zero external downloads (fully compatible with Playgama & all HTML5 portals).

import * as THREE from 'three';

function createDaylightHDRICanvas(width = 512, height = 256, sunNorm) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');

  // Vertical sky + warm horizon + lush meadow ground bounce (equirectangular lighting!)
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0.0, '#1e5ba8');   // Deep zenith azure
  grad.addColorStop(0.32, '#5ba0de');  // Clear midday sky
  grad.addColorStop(0.49, '#cfe6f7');  // Crisp sunlit horizon haze
  grad.addColorStop(0.51, '#d8e3cf');  // Distant meadow mist
  grad.addColorStop(0.58, '#6f8d4e');  // Upper meadow bounce
  grad.addColorStop(1.0, '#3a4c28');   // Warm earth bounce underneath
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft sunlit cirrus streaks in the upper hemisphere
  for (let i = 0; i < 24; i++) {
    const cx = (i * 47 + 19) % width;
    const cy = 22 + ((i * 29) % 74);
    const rx = 28 + (i % 5) * 16;
    const ry = 4 + (i % 3) * 3;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rx);
    g.addColorStop(0, 'rgba(255, 252, 244, 0.28)');
    g.addColorStop(1, 'rgba(255, 252, 244, 0.0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Solar disc & warm Mie glow aligned accurately with sunLight direction
  const u = (Math.atan2(sunNorm.z, sunNorm.x) / (Math.PI * 2) + 0.5) % 1;
  const v = 0.5 - Math.asin(THREE.MathUtils.clamp(sunNorm.y, -1, 1)) / Math.PI;
  const sx = u * width;
  const sy = v * height;

  const halo = ctx.createRadialGradient(sx, sy, 2, sx, sy, 86);
  halo.addColorStop(0.0, 'rgba(255, 250, 232, 0.96)');
  halo.addColorStop(0.18, 'rgba(255, 236, 188, 0.65)');
  halo.addColorStop(0.55, 'rgba(255, 226, 168, 0.16)');
  halo.addColorStop(1.0, 'rgba(255, 226, 168, 0.0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, 86, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleTexture() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255, 252, 236, 0.9)');
  g.addColorStop(0.45, 'rgba(255, 244, 210, 0.45)');
  g.addColorStop(1, 'rgba(255, 244, 210, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AtmosphereSystem {
  constructor(renderer, scene, sunNorm, { particleScale = 1.0, envIntensity = 0.72 } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.sunNorm = sunNorm.clone().normalize();
    this.envRT = null;
    this.cubeRT = null;
    this.envMap = null;
    this.time = 0;

    this.pollenPoints = null;
    this.dustBasePos = null;
    this.dustVel = null;
    this.exhaustParticles = [];
    this._exhaustGeo = new THREE.SphereGeometry(0.16, 5, 4);
    this._exhaustMat = new THREE.MeshBasicMaterial({
      color: '#d8dde2',
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });

    this.buildDaylightHDRI(envIntensity);
    this.buildAmbientParticles(particleScale);
  }

  buildDaylightHDRI(envIntensity = 0.72) {
    if (!this.renderer) return;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const hdriTex = createDaylightHDRICanvas(512, 256, this.sunNorm);
      this.envRT = pmrem.fromEquirectangular(hdriTex);
      this.envMap = this.envRT.texture;
      this.scene.environment = this.envMap;
      if ('environmentIntensity' in this.scene) {
        this.scene.environmentIntensity = envIntensity;
      }
      hdriTex.dispose();
      pmrem.dispose();
    } catch {}
  }

  setEnvironmentIntensity(val) {
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = val;
    }
  }

  // Capture real surrounding zoo geometry ONCE for authentic water/glass reflections (zero per-frame cost!)
  captureLocalReflectionProbe(probePos = new THREE.Vector3(24, 3.2, -55)) {
    if (!this.renderer || !this.scene) return null;
    try {
      const rt = new THREE.WebGLCubeRenderTarget(128, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter
      });
      const cubeCam = new THREE.CubeCamera(1.2, 460, rt);
      cubeCam.position.copy(probePos);
      if (this.pollenPoints) this.pollenPoints.visible = false;
      cubeCam.update(this.renderer, this.scene);
      if (this.pollenPoints) this.pollenPoints.visible = true;
      if (this.cubeRT) this.cubeRT.dispose();
      this.cubeRT = rt;
      return rt.texture;
    } catch {
      return null;
    }
  }

  buildAmbientParticles(scale = 1.0) {
    const count = Math.max(40, Math.round(180 * Math.max(0.25, scale)));
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);

    const warmPollen = new THREE.Color('#fff5c2');
    const sunlitDust = new THREE.Color('#f4efe2');
    const flowerTint = new THREE.Color('#ffdde8');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // Concentrate gently across active starter zoo + central flower avenues (never obstructive!)
      const x = (Math.random() - 0.5) * 145;
      const z = -92 + Math.random() * 140;
      const y = 0.6 + Math.random() * 6.5;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      vels[i * 3] = 0.35 + Math.random() * 0.55;      // gentle wind drift +X
      vels[i * 3 + 1] = (Math.random() - 0.45) * 0.14; // soft float
      vels[i * 3 + 2] = (Math.random() - 0.5) * 0.25;

      const r = Math.random();
      tmp.copy(r < 0.55 ? warmPollen : r < 0.85 ? sunlitDust : flowerTint);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.22,
      map: createSoftParticleTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.pollenPoints = new THREE.Points(geo, mat);
    this.pollenPoints.userData.dynamic = true;
    this.pollenPoints.userData.noGrayscale = true;
    this.dustBasePos = positions;
    this.dustVel = vels;
    this.scene.add(this.pollenPoints);
  }

  emitExhaust(x, y, z, yaw, speed) {
    if (speed < 0.8 || this.exhaustParticles.length > 14 || Math.random() > 0.35) return;
    const mesh = new THREE.Mesh(this._exhaustGeo, this._exhaustMat.clone());
    mesh.position.set(x - Math.sin(yaw) * 2.1, y + 0.32, z - Math.cos(yaw) * 2.1);
    mesh.userData.dynamic = true;
    mesh.userData.noGrayscale = true;
    this.scene.add(mesh);
    this.exhaustParticles.push({ mesh, age: 0, life: 0.72, vx: -Math.sin(yaw) * 0.6, vy: 0.65, vz: -Math.cos(yaw) * 0.6 });
  }

  update(dt, deliverySystem = null) {
    this.time += dt;
    if (this.pollenPoints) {
      const attr = this.pollenPoints.geometry.attributes.position;
      const arr = attr.array;
      const n = arr.length / 3;
      for (let i = 0; i < n; i++) {
        const ix = i * 3;
        arr[ix] += this.dustVel[ix] * dt;
        arr[ix + 1] += (this.dustVel[ix + 1] + Math.sin(this.time * 1.4 + i) * 0.08) * dt;
        arr[ix + 2] += this.dustVel[ix + 2] * dt;
        if (arr[ix] > 74) arr[ix] = -74;
        if (arr[ix + 1] > 7.5 || arr[ix + 1] < 0.4) arr[ix + 1] = 1.2 + Math.random() * 4.5;
        if (arr[ix + 2] > 50 || arr[ix + 2] < -94) arr[ix + 2] = -90 + Math.random() * 136;
      }
      attr.needsUpdate = true;
    }

    // Subtle exhaust puffs when Money Car drives
    if (deliverySystem?.vanGroup && Math.abs(deliverySystem.vanSpeed || 0) > 1.2) {
      const vg = deliverySystem.vanGroup;
      this.emitExhaust(vg.position.x, vg.position.y, vg.position.z, vg.rotation.y, Math.abs(deliverySystem.vanSpeed));
    }

    for (let i = this.exhaustParticles.length - 1; i >= 0; i--) {
      const p = this.exhaustParticles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.exhaustParticles.splice(i, 1);
        continue;
      }
      const t = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(1 + t * 2.1);
      p.mesh.material.opacity = 0.24 * (1 - t);
    }
  }

  dispose() {
    this.envRT?.dispose();
    this.cubeRT?.dispose();
  }
}
