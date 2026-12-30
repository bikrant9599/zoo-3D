import * as THREE from 'three';
import {
  ENCLOSURE_SPECS,
  WATER_BODIES,
  ellipseDist,
  getTerrainHeight
} from '../zoo/ZooLayout.js';
import { ZONE_UNIFORMS, REVEAL_GLSL_FUNC, applyWorldZoneGrayscale } from '../core/WorldZoneShader.js';

export class EnvironmentSystem {
  constructor(scene, textures, options = {}) {
    this.scene = scene;
    this.textures = textures;
    this.shadowSize = options.shadowSize || 1536;
    this.time = 0;

    this.sunLight = null;
    this.hemiLight = null;
    this.ambientLight = null;
    this.skyMat = null;
    this.cloudGroups = [];
    this.waterMeshes = [];
    this._sunPos = new THREE.Vector3(0.55 * 135, 0.82 * 135, 0.44 * 115);
    this._sunNorm = this._sunPos.clone().normalize();

    this.buildTerrain();
    this.buildWaterBodies();
    this.buildSkyAndClouds();
    this.buildLighting();
  }

  buildTerrain() {
    const size = 700;
    const segs = 170;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const lushGrass = new THREE.Color('#4f8034');
    const warmMeadow = new THREE.Color('#69943e');
    const goldenMountain = new THREE.Color('#b8953e');
    const wetShore = new THREE.Color('#7a6a4b');
    const deepMud = new THREE.Color('#4b4232');
    const parkGrass = new THREE.Color('#5a9239');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      // Noise for natural organic variation
      const n1 = Math.sin(x * 0.09) * Math.cos(z * 0.09) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.27 + 2.1) * Math.sin(z * 0.23 - 1.4) * 0.5 + 0.5;
      tmp.copy(lushGrass).lerp(warmMeadow, n1 * 0.65 + n2 * 0.2);

      // Park core slight brighter lawn
      if (Math.abs(x) < 174 && z > -100 && z < 198) {
        tmp.lerp(parkGrass, 0.35);
      }

      // Golden sunlit hills in background/high elevation
      if (y > 2.5) {
        const ridgeBlend = Math.min(1, (y - 2.5) / 18);
        tmp.lerp(goldenMountain, ridgeBlend * 0.85);
      }

      // Enclosure natural worn earth & grass blending (matching reference image!)
      for (const enc of ENCLOSURE_SPECS) {
        const d = ellipseDist(x, z, enc.center.x, enc.center.z, enc.rx, enc.rz);
        if (d < 1.02) {
          const inner = 1.0 - Math.min(1, d);
          const patch = Math.sin(x * 0.16 + enc.center.x) * Math.cos(z * 0.18 + enc.center.z) * 0.5 + 0.5;
          tmp.copy(enc.groundTint).lerp(enc.dirtColor, Math.min(1, patch * 0.75 + (1 - inner) * 0.25));
        }
        if (enc.waterHole) {
          const wd = ellipseDist(x, z, enc.waterHole.x, enc.waterHole.z, enc.waterHole.rx * 1.15, enc.waterHole.rz * 1.15);
          if (wd < 1.0) {
            tmp.lerp(wetShore, 1.0 - wd);
          }
        }
      }

      // Artificial lake & pond shore coloring
      for (const w of WATER_BODIES) {
        const d = ellipseDist(x, z, w.x, w.z, w.rx * 1.18, w.rz * 1.18);
        if (d < 1.0) {
          const depthT = Math.max(0, 1.0 - d * 1.2);
          tmp.lerp(wetShore, (1.0 - d) * 0.9);
          tmp.lerp(deepMud, depthT * 0.65);
        }
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.terrainDetail,
      bumpMap: this.textures.terrainBump || this.textures.terrainDetail,
      bumpScale: 0.06,
      displacementMap: this.textures.terrainDisplacement || null,
      displacementScale: this.textures.terrainDisplacement ? 0.14 : 0,
      displacementBias: this.textures.terrainDisplacement ? -0.07 : 0,
      roughnessMap: this.textures.terrainRoughness || null,
      aoMap: this.textures.terrainAO || null,
      aoMapIntensity: 0.36,
      vertexColors: true,
      roughness: this.textures.terrainRoughness ? 1.0 : 0.92,
      metalness: 0.02
    });
    applyWorldZoneGrayscale(mat, 'terrain');

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    this.scene.add(mesh);
  }

  createWaterMaterial(shallowHex, deepHex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
        uSunColor: { value: new THREE.Color('#fff5dd') },
        uSkyColor: { value: new THREE.Color('#7ec2ee') },
        uShallowColor: { value: new THREE.Color(shallowHex) },
        uDeepColor: { value: new THREE.Color(deepHex) },
        uNormalMap: { value: this.textures.waterNormal },
        uEnvCube: { value: null },
        uHasEnv: { value: 0.0 },
        uFogColor: { value: new THREE.Color('#c9e2f5') },
        uFogDensity: { value: 0.00142 },
        uRevealDiscs: ZONE_UNIFORMS.uRevealDiscs,
        uNorthBays: ZONE_UNIFORMS.uNorthBays,
        uTier1Done: ZONE_UNIFORMS.uTier1Done
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(p.x * 0.9 + uTime * 1.6) * 0.025 + cos(p.z * 1.1 - uTime * 1.3) * 0.025;
          p.y += wave;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform sampler2D uNormalMap;
        uniform samplerCube uEnvCube;
        uniform float uHasEnv;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        ${REVEAL_GLSL_FUNC}

        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          vec2 uv1 = vWorldPos.xz * 0.06 + vec2(uTime * 0.022, uTime * 0.015);
          vec2 uv2 = vWorldPos.xz * 0.09 - vec2(uTime * 0.018, uTime * 0.026);
          vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;
          vec3 normal = normalize(vec3((n1.x + n2.x) * 0.35, 1.0, (n1.y + n2.y) * 0.35));

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.4);
          fresnel = clamp(0.14 + fresnel * 0.86, 0.0, 1.0);

          float radial = length(vUv - vec2(0.5)) * 2.0;
          vec3 baseWater = mix(uDeepColor, uShallowColor, clamp(radial * 0.85, 0.0, 1.0));
          vec3 reflCol = uSkyColor * 0.95;
          if (uHasEnv > 0.5) {
            vec3 rDir = reflect(-viewDir, normal);
            rDir.y = abs(rDir.y) + 0.06;
            reflCol = mix(reflCol, textureCube(uEnvCube, rDir).rgb, 0.72);
          }
          vec3 col = mix(baseWater, reflCol, fresnel * 0.78);

          // Sun specular sparkle
          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 110.0);
          col += uSunColor * spec * 1.45;

          // Subtle shoreline foam ring
          float edgeFoam = smoothstep(0.84, 0.98, radial) * (0.5 + 0.5 * sin(uTime * 2.2 + radial * 18.0));
          col = mix(col, vec3(0.92, 0.96, 0.98), edgeFoam * 0.28);

          // Exponential fog
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          // Per-attraction tight grayscale mask (locked ponds & water holes render monochrome silver-gray!)
          float _cf = _zooColorFactor(vWorldPos.xz);
          float _wLum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(mix(0.14, 0.72, _wLum)), col, _cf);

          float alpha = mix(0.92, 0.62, smoothstep(0.75, 1.0, radial));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false
    });
  }

  buildWaterBodies() {
    this.lakeWaterMat = this.createWaterMaterial('#3c8f88', '#154e59');
    this.wallowWaterMat = this.createWaterMaterial('#687d56', '#3a4b34');

    // Main lakes & ponds
    for (const w of WATER_BODIES) {
      const geo = new THREE.CircleGeometry(1, 48);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this.lakeWaterMat);
      mesh.scale.set(w.rx * 0.96, 1, w.rz * 0.96);
      mesh.position.set(w.x, w.level, w.z);
      this.scene.add(mesh);
      this.waterMeshes.push(mesh);
    }

    // Enclosure watering holes
    for (const enc of ENCLOSURE_SPECS) {
      if (!enc.waterHole) continue;
      const wh = enc.waterHole;
      const geo = new THREE.CircleGeometry(1, 32);
      geo.rotateX(-Math.PI / 2);
      const mat = enc.id === 'tiger' || enc.id === 'giraffe' ? this.lakeWaterMat : this.wallowWaterMat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(wh.rx * 0.94, 1, wh.rz * 0.94);
      mesh.position.set(wh.x, -0.18, wh.z);
      this.scene.add(mesh);
      this.waterMeshes.push(mesh);
    }
  }

  buildSkyAndClouds() {
    // Procedural Sky Dome (permanent crisp bright daylight)
    const skyGeo = new THREE.SphereGeometry(420, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#2d74be') },
        uHorizonColor: { value: new THREE.Color('#c3dff4') },
        uSunDir: { value: this._sunNorm.clone() },
        uSunGlow: { value: new THREE.Color('#ffe5a3') }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunGlow;
        varying vec3 vWorldDir;

        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
          float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
          col += uSunGlow * pow(sunAmt, 14.0) * 0.45;
          col += uSunGlow * pow(sunAmt, 220.0) * 1.2;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(skyMesh);

    // Lightweight Volumetric Cloud Clusters
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: '#f6f8fa',
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.9
    });

    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 14; i++) {
      const grp = new THREE.Group();
      const puffs = 4 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(puffGeo, this.cloudMat);
        const rx = 10 + Math.random() * 14;
        const ry = 3.2 + Math.random() * 3.8;
        const rz = 7 + Math.random() * 10;
        puff.scale.set(rx, ry, rz);
        puff.position.set(
          (p - puffs * 0.5) * 8 + (Math.random() - 0.5) * 6,
          (Math.random() - 0.4) * 2.5,
          (Math.random() - 0.5) * 8
        );
        grp.add(puff);
      }
      grp.position.set(
        (Math.random() - 0.5) * 440,
        92 + Math.random() * 26,
        -190 + Math.random() * 340
      );
      grp.userData.speed = 1.2 + Math.random() * 1.4;
      this.scene.add(grp);
      this.cloudGroups.push(grp);
    }
  }

  buildLighting() {
    this.ambientLight = new THREE.AmbientLight('#b8cbe0', 0.42);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#c3dff4', '#5e6d3d', 1.02);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff5df', 2.65);
    this.sunLight.position.copy(this._sunPos);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(this.shadowSize, this.shadowSize);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 320;
    const d = 122;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    this.scene.fog = new THREE.FogExp2('#c9e2f5', 0.00142);

    for (const mat of [this.lakeWaterMat, this.wallowWaterMat]) {
      mat.uniforms.uSunDir.value.copy(this._sunNorm);
      mat.uniforms.uSunColor.value.set('#fff5df');
      mat.uniforms.uSkyColor.value.set('#c9e2f5');
      mat.uniforms.uFogColor.value.set('#c9e2f5');
      mat.uniforms.uFogDensity.value = this.scene.fog.density;
    }
  }

  setWaterReflectionProbe(cubeTex) {
    if (!cubeTex) return;
    for (const mat of [this.lakeWaterMat, this.wallowWaterMat]) {
      mat.uniforms.uEnvCube.value = cubeTex;
      mat.uniforms.uHasEnv.value = 1.0;
    }
  }

  update(dt) {
    this.time += dt;

    // Animate water waves
    this.lakeWaterMat.uniforms.uTime.value = this.time;
    this.wallowWaterMat.uniforms.uTime.value = this.time;

    // Drift clouds gently
    for (const grp of this.cloudGroups) {
      grp.position.x += grp.userData.speed * dt;
      if (grp.position.x > 250) grp.position.x = -250;
    }
  }
}
