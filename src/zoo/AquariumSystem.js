import * as THREE from 'three';
import { ENCLOSURE_SPECS } from './ZooLayout.js';
import { ANIMAL_SPEC_MAP } from '../data/AnimalCatalog.js';
import { setGroupGrayscale } from '../core/GrayscaleHelper.js';
import { formatINR, getEnclosureUnlockPrice } from '../data/ProgressionConfig.js';

function makeFishMat(key, drawFn, roughness = 0.28) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  drawFn(ctx, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness: 0.12 });
}

function makeAquariumSign(title, sub) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 140;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0d2b3e';
  ctx.fillRect(0, 0, 512, 140);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 124);
  ctx.fillStyle = '#f0f9ff';
  ctx.font = 'bold 38px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 24px Inter, sans-serif';
  ctx.fillText(sub, 256, 106);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AquariumSystem {
  constructor(scene, textures, collisionWorld) {
    this.scene = scene;
    this.textures = textures;
    this.collisionWorld = collisionWorld;
    this.aquaticAnimals = [];
    this.tanks = [];
    this.tanksBySpecies = new Map();
    this.bubbles = [];
    this.kelpMeshes = [];

    this.aquariumSpecs = ENCLOSURE_SPECS.filter((e) => e.fenceStyle === 'aquarium');
    if (this.aquariumSpecs.length > 0) {
      this.buildAllAquariums();
    }
  }

  buildAllAquariums() {
    const grp = new THREE.Group();
    const baseMat = new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: '#394b59', roughness: 0.8 });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1b2b38', metalness: 0.65, roughness: 0.35 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#154360', roughness: 0.45, metalness: 0.2 });
    const sandMat = new THREE.MeshStandardMaterial({ color: '#d9c89e', roughness: 0.95 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bfefff',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.92,
      envMapIntensity: 1.45,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const kelpMat = new THREE.MeshStandardMaterial({ color: '#2b7a44', roughness: 0.72, side: THREE.DoubleSide });
    const rockMat = new THREE.MeshStandardMaterial({ color: '#5f6468', roughness: 0.9 });
    const coralPalette = ['#e76f51', '#f4a261', '#d65db1', '#ff6f91', '#4ea8de'];
    const coralMats = coralPalette.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }));
    const bubbleGeo = new THREE.SphereGeometry(0.055, 6, 6);
    const bubbleMat = new THREE.MeshBasicMaterial({ color: '#e0f7ff', transparent: true, opacity: 0.65 });

    const themes = {
      goldfish: { water: '#2499a8', coral: false, kelpCount: 7 },
      koifish: { water: '#1e8a9c', coral: false, kelpCount: 6 },
      clownfish: { water: '#1289b8', coral: true, kelpCount: 6 },
      angelfish: { water: '#107ab0', coral: true, kelpCount: 6 },
      bluetang: { water: '#0f74ad', coral: true, kelpCount: 7 },
      seahorse: { water: '#1e8c84', coral: true, kelpCount: 12 },
      jellyfish: { water: '#0b386b', coral: false, kelpCount: 3 },
      stingray: { water: '#135c8c', coral: true, kelpCount: 4 },
      shark: { water: '#0a4475', coral: true, kelpCount: 4 }
    };

    for (let idx = 0; idx < this.aquariumSpecs.length; idx++) {
      const spec = this.aquariumSpecs[idx];
      const tankGrp = new THREE.Group();
      const cx = spec.center.x;
      const cz = spec.center.z;
      const pavW = 16.4;
      const pavD = 13.8;
      const tankW = 12.2;
      const tankH = 3.2;
      const tankD = 9.0;
      const theme = themes[spec.id] || themes.goldfish;

      const plaza = new THREE.Mesh(new THREE.BoxGeometry(pavW, 0.3, pavD), baseMat);
      plaza.position.set(cx, 0.15, cz);
      plaza.receiveShadow = true;
      tankGrp.add(plaza);

      for (const px of [cx - pavW * 0.45, cx + pavW * 0.45]) {
        for (const pz of [cz - pavD * 0.45, cz + pavD * 0.45]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.6, 8), frameMat);
          col.position.set(px, 2.3, pz);
          col.castShadow = true;
          tankGrp.add(col);
        }
      }

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.4, 0.3, pavD + 0.4), roofMat);
      canopy.position.set(cx, 4.7, cz);
      canopy.castShadow = true;
      tankGrp.add(canopy);

      // Signboard facing the species viewing deck (East or West promenade)
      const faceEast = (spec.viewingCounter?.viewingDeck?.x ?? cx) > cx;
      const signMat = new THREE.MeshBasicMaterial({
        map: makeAquariumSign(spec.shortName.toUpperCase() + ' AQUARIUM', spec.species.toUpperCase())
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, 6.4), signMat);
      sign.position.set(cx + (faceEast ? pavW * 0.5 + 0.12 : -pavW * 0.5 - 0.12), 4.05, cz);
      sign.userData.noGrayscale = true;
      tankGrp.add(sign);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(tankW + 0.45, 0.72, tankD + 0.45), baseMat);
      plinth.position.set(cx, 0.5, cz);
      plinth.castShadow = true;
      tankGrp.add(plinth);

      const sand = new THREE.Mesh(new THREE.BoxGeometry(tankW - 0.2, 0.2, tankD - 0.2), sandMat);
      sand.position.set(cx, 0.94, cz);
      tankGrp.add(sand);

      const waterMat = new THREE.MeshStandardMaterial({
        color: theme.water,
        emissive: theme.water,
        emissiveIntensity: 0.28,
        transparent: true,
        opacity: 0.34,
        roughness: 0.12,
        depthWrite: false
      });
      const waterBox = new THREE.Mesh(new THREE.BoxGeometry(tankW - 0.16, tankH - 0.2, tankD - 0.16), waterMat);
      waterBox.position.set(cx, 0.98 + (tankH - 0.2) * 0.5, cz);
      tankGrp.add(waterBox);

      const glassBox = new THREE.Mesh(new THREE.BoxGeometry(tankW, tankH, tankD), glassMat);
      glassBox.position.set(cx, 0.9 + tankH * 0.5, cz);
      tankGrp.add(glassBox);

      const topRim = new THREE.Mesh(new THREE.BoxGeometry(tankW + 0.22, 0.14, tankD + 0.22), frameMat);
      topRim.position.set(cx, 0.9 + tankH, cz);
      tankGrp.add(topRim);

      // Underwater Rocks & Coral Reef Clusters
      for (let r = 0; r < 4; r++) {
        const rx = cx + ((r - 1.5) / 1.9) * (tankW * 0.35);
        const rz = cz + Math.sin(r * 2.1 + idx) * (tankD * 0.26);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (r % 2) * 0.22, 0), rockMat);
        rock.scale.set(1.2, 0.75, 1.0);
        rock.position.set(rx, 1.12, rz);
        tankGrp.add(rock);

        if (theme.coral) {
          const cMat = coralMats[(r + idx) % coralMats.length];
          for (let b = 0; b < 3; b++) {
            const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.095, 0.55 + b * 0.15, 6), cMat);
            branch.position.set(rx + (b - 1) * 0.22, 1.42, rz + (b % 2) * 0.15);
            branch.rotation.z = (b - 1) * 0.38;
            tankGrp.add(branch);
          }
        }
      }

      // Swaying Aquatic Kelp Blades
      for (let k = 0; k < theme.kelpCount; k++) {
        const kx = cx + Math.cos(k * 1.9 + idx) * (tankW * 0.38);
        const kz = cz + Math.sin(k * 2.3 + idx) * (tankD * 0.36);
        const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.55, 1, 3), kelpMat);
        blade.position.set(kx, 1.76, kz);
        blade.rotation.y = k * 0.8;
        blade.userData.baseX = kx;
        blade.userData.phase = k * 0.7;
        blade.userData.speciesId = spec.id;
        tankGrp.add(blade);
        this.kelpMeshes.push(blade);
      }

      // Rising Water Bubbles
      const tankBubbles = [];
      for (let b = 0; b < 12; b++) {
        const bx = cx + (Math.random() - 0.5) * (tankW - 1.2);
        const bz = cz + (Math.random() - 0.5) * (tankD - 1.2);
        const bm = new THREE.Mesh(bubbleGeo, bubbleMat);
        const minY = 1.08;
        const maxY = 0.8 + tankH - 0.18;
        bm.position.set(bx, minY + Math.random() * (maxY - minY), bz);
        tankGrp.add(bm);
        const bObj = {
          speciesId: spec.id,
          mesh: bm,
          baseX: bx,
          baseZ: bz,
          minY,
          maxY,
          speed: 0.45 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2
        };
        this.bubbles.push(bObj);
        tankBubbles.push(bObj);
      }

      grp.add(tankGrp);

      const tank = {
        idx,
        speciesId: spec.id,
        spec,
        group: tankGrp,
        signMat,
        bubbles: tankBubbles,
        active: true,
        x: cx,
        z: cz,
        minX: cx - tankW * 0.5 + 0.55,
        maxX: cx + tankW * 0.5 - 0.55,
        minZ: cz - tankD * 0.5 + 0.55,
        maxZ: cz + tankD * 0.5 - 0.55,
        minY: 1.35,
        maxY: 0.75 + tankH - 0.35
      };
      this.tanks.push(tank);
      this.tanksBySpecies.set(spec.id, tank);

      if (this.collisionWorld && this.collisionWorld.extraAABBs) {
        this.collisionWorld.extraAABBs.push({
          id: `aquarium_${spec.id}`,
          cx,
          cz,
          hw: pavW * 0.5 + 0.25,
          hd: pavD * 0.5 + 0.25
        });
      }
    }

    this.scene.add(grp);
  }

  createAquaticModel(speciesId, variant = 0, gender = 'M') {
    const isFemale = gender === 'F';
    const root = new THREE.Group();
    const bodyGrp = new THREE.Group();
    root.add(bodyGrp);

    const parts = {
      root,
      bodyGrp,
      tailPivot: new THREE.Group(),
      finL: null,
      finR: null,
      wingL: null,
      wingR: null,
      tentacles: []
    };

    if (speciesId === 'jellyfish') {
      const bellMat = new THREE.MeshStandardMaterial({
        color: variant % 2 === 0 ? '#90e0ef' : '#d8b4fe',
        emissive: variant % 2 === 0 ? '#00b4d8' : '#a855f7',
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.72,
        roughness: 0.15
      });
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), bellMat);
      bodyGrp.add(bell);
      for (let t = 0; t < 6; t++) {
        const ang = (t / 6) * Math.PI * 2;
        const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.004, 0.46, 5), bellMat);
        tent.position.set(Math.cos(ang) * 0.11, -0.22, Math.sin(ang) * 0.11);
        bodyGrp.add(tent);
        parts.tentacles.push(tent);
      }
      return parts;
    }

    if (speciesId === 'stingray') {
      const rayMat = makeFishMat('stingray', (ctx, w, h) => {
        ctx.fillStyle = '#4c697a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#60a5fa';
        for (let i = 0; i < 24; i++) {
          ctx.beginPath();
          ctx.arc((i * 43) % w, (i * 89) % h, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), rayMat);
      center.scale.set(1.0, 0.25, 1.35);
      bodyGrp.add(center);

      for (const s of [-1, 1]) {
        const wp = new THREE.Group();
        wp.position.set(s * 0.18, 0, 0);
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), rayMat);
        wing.scale.set(1.25, 0.12, 1.05);
        wing.position.x = s * 0.18;
        wp.add(wing);
        bodyGrp.add(wp);
        if (s < 0) parts.wingL = wp;
        else parts.wingR = wp;
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.55, 6), rayMat);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.52;
      parts.tailPivot.add(tail);
      bodyGrp.add(parts.tailPivot);
      return parts;
    }

    if (speciesId === 'seahorse') {
      const shMat = new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? '#f59f00' : '#f76707', roughness: 0.5 });
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 6, 8), shMat);
      bodyGrp.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), shMat);
      head.position.set(0, 0.14, 0.03);
      bodyGrp.add(head);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.1, 6), shMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.13, 0.1);
      bodyGrp.add(snout);
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.1), shMat);
      fin.position.set(0, 0.02, -0.07);
      fin.rotation.y = Math.PI / 2;
      parts.tailPivot.add(fin);
      bodyGrp.add(parts.tailPivot);
      return parts;
    }

    // Torpedo & Reef Fish (Goldfish, Koi, Clownfish, Angelfish, Blue Tang, Small Shark)
    const fishLook = {
      goldfish: { len: 0.28, w: 0.1, h: 0.13, mat: new THREE.MeshStandardMaterial({ color: '#ff7b00', roughness: 0.28 }) },
      koifish: {
        len: 0.44, w: 0.13, h: 0.14,
        mat: makeFishMat('koi', (ctx, w, h) => {
          ctx.fillStyle = '#f8f9fa';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#ef4444';
          ctx.beginPath(); ctx.arc(44, 52, 26, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(96, 86, 22, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#1f2937';
          ctx.beginPath(); ctx.arc(74, 38, 15, 0, Math.PI * 2); ctx.fill();
        })
      },
      clownfish: {
        len: 0.24, w: 0.08, h: 0.11,
        mat: makeFishMat('clown', (ctx, w, h) => {
          ctx.fillStyle = '#f97316';
          ctx.fillRect(0, 0, w, h);
          for (const bx of [32, 74, 110]) {
            ctx.fillStyle = '#111827';
            ctx.fillRect(bx - 12, 0, 24, h);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(bx - 8, 0, 16, h);
          }
        })
      },
      angelfish: {
        len: 0.26, w: 0.05, h: 0.22,
        mat: makeFishMat('angel', (ctx, w, h) => {
          ctx.fillStyle = '#1d4ed8';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#facc15';
          for (let y = 14; y < h; y += 26) ctx.fillRect(0, y, w, 10);
        })
      },
      bluetang: {
        len: 0.30, w: 0.07, h: 0.16,
        mat: new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.28 })
      },
      shark: {
        len: 0.92, w: 0.19, h: 0.21,
        mat: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.12 })
      }
    };

    const fl = fishLook[speciesId] || fishLook.goldfish;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), fl.mat);
    torso.scale.set(fl.w * 2, fl.h * 2, fl.len * 1.4);
    bodyGrp.add(torso);

    // Dorsal fin
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(fl.len * 0.16, fl.h * 1.25, 4), fl.mat);
    dorsal.scale.set(0.25, 1, 1.4);
    dorsal.position.set(0, fl.h * 1.15, -fl.len * 0.05);
    dorsal.rotation.x = -0.35;
    bodyGrp.add(dorsal);

    // Pectoral fins
    for (const s of [-1, 1]) {
      const fp = new THREE.Group();
      fp.position.set(s * fl.w * 0.85, -fl.h * 0.18, fl.len * 0.18);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(fl.len * 0.28, 0.015, fl.len * 0.14), fl.mat);
      fin.position.x = s * fl.len * 0.14;
      fp.add(fin);
      bodyGrp.add(fp);
      if (s < 0) parts.finL = fp;
      else parts.finR = fp;
    }

    // Caudal Tail Fin
    parts.tailPivot.position.set(0, 0, -fl.len * 0.62);
    const tailMat = speciesId === 'bluetang'
      ? new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
      : fl.mat;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(fl.h * 0.95, fl.len * 0.38, 4), tailMat);
    const tailScaleMult = gender === 'M' ? 1.24 : 0.92;
    tail.scale.set(0.18, tailScaleMult, tailScaleMult);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -fl.len * 0.16;
    parts.tailPivot.add(tail);
    bodyGrp.add(parts.tailPivot);

    // Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#111111' });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.016, fl.h * 0.13), 6, 6), eyeMat);
      eye.position.set(s * fl.w * 0.72, fl.h * 0.22, fl.len * 0.42);
      bodyGrp.add(eye);
    }

    // Sexual dimorphism proportions (female sharks/rays slightly larger; male reef/goldfish slightly slimmer with fuller fins)
    if (speciesId === 'shark' || speciesId === 'stingray') {
      root.scale.setScalar(gender === 'F' ? 1.07 : 0.94);
    } else {
      root.scale.setScalar(gender === 'M' ? 1.04 : 0.96);
    }

    return parts;
  }

  spawnAquaticAnimal(speciesId, gender = 'M') {
    const cat = ANIMAL_SPEC_MAP[speciesId];
    if (!cat || !cat.aquatic) return null;
    const tank = this.tanksBySpecies.get(speciesId);
    if (!tank) return null;
    if (cat.maxCapacity && this.getCountBySpecies(speciesId) >= cat.maxCapacity) {
      return null;
    }

    const actualGender = gender === 'F' ? 'F' : 'M';
    const variant = this.aquaticAnimals.length;
    const model = this.createAquaticModel(speciesId, variant, actualGender);

    const x = THREE.MathUtils.lerp(tank.minX + 0.4, tank.maxX - 0.4, Math.random());
    const y = THREE.MathUtils.lerp(tank.minY + 0.2, tank.maxY - 0.2, Math.random());
    const z = THREE.MathUtils.lerp(tank.minZ + 0.4, tank.maxZ - 0.4, Math.random());
    const yaw = Math.random() * Math.PI * 2;

    model.root.position.set(x, y, z);
    model.root.rotation.y = yaw;
    this.scene.add(model.root);

    const fish = {
      id: `aqua_${speciesId}_${actualGender}_${variant}_${Date.now().toString(36)}`,
      speciesId,
      gender: actualGender,
      species: cat.species,
      tank,
      model,
      x,
      y,
      z,
      yaw,
      targetX: x,
      targetY: y,
      targetZ: z,
      speed: cat.speed || 1.4,
      swimPhase: Math.random() * Math.PI * 2,
      retargetTimer: 0.5 + Math.random() * 2.5
    };
    this.pickTankTarget(fish);
    this.aquaticAnimals.push(fish);
    return fish;
  }

  getGenderCountsBySpecies(speciesId) {
    let M = 0;
    let F = 0;
    for (const f of this.aquaticAnimals) {
      if (f.speciesId === speciesId) {
        if (f.gender === 'F') F++;
        else M++;
      }
    }
    return { M, F };
  }

  pickTankTarget(f) {
    const t = f.tank;
    f.targetX = THREE.MathUtils.lerp(t.minX + 0.3, t.maxX - 0.3, Math.random());
    f.targetY = THREE.MathUtils.lerp(t.minY + 0.15, t.maxY - 0.15, Math.random());
    f.targetZ = THREE.MathUtils.lerp(t.minZ + 0.3, t.maxZ - 0.3, Math.random());
  }

  getCountBySpecies(speciesId) {
    let n = 0;
    for (const f of this.aquaticAnimals) {
      if (f.speciesId === speciesId) n++;
    }
    return n;
  }

  getTotalCount() {
    return this.aquaticAnimals.length;
  }

  setAquariumLocked(speciesId, locked) {
    const tank = this.tanksBySpecies.get(speciesId);
    if (!tank) return;
    tank.active = !locked;
    setGroupGrayscale(tank.group, locked);
    for (const b of tank.bubbles) {
      b.mesh.visible = !locked;
    }
    const price = getEnclosureUnlockPrice(speciesId);
    tank.signMat.map = locked
      ? makeAquariumSign(
          `${tank.spec.shortName.toUpperCase()} — LOCKED`,
          `UNLOCK FOR ${formatINR(price)}`
        )
      : makeAquariumSign(
          `${tank.spec.shortName.toUpperCase()} AQUARIUM`,
          tank.spec.species.toUpperCase()
        );
    tank.signMat.needsUpdate = true;
  }

  update(dt) {
    const now = performance.now() * 0.001;

    // Animate rising aquarium water bubbles & swaying underwater kelp (ONLY for unlocked aquariums!)
    for (const b of this.bubbles) {
      const tank = this.tanksBySpecies.get(b.speciesId);
      if (tank && !tank.active) continue;
      b.mesh.position.y += b.speed * dt;
      b.mesh.position.x = b.baseX + Math.sin(now * 2.4 + b.phase) * 0.06;
      if (b.mesh.position.y > b.maxY) {
        b.mesh.position.y = b.minY;
      }
    }
    for (const k of this.kelpMeshes) {
      const tank = this.tanksBySpecies.get(k.userData.speciesId);
      if (tank && !tank.active) continue;
      k.rotation.z = Math.sin(now * 1.5 + k.userData.phase) * 0.14;
    }

    // Continuous 3D Fish & Marine Swimming AI (strictly contained inside tank glass bounds!)
    for (const f of this.aquaticAnimals) {
      f.retargetTimer -= dt;
      const dx = f.targetX - f.x;
      const dy = f.targetY - f.y;
      const dz = f.targetZ - f.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist < 0.55 || f.retargetTimer <= 0) {
        this.pickTankTarget(f);
        f.retargetTimer = 2.0 + Math.random() * 3.5;
      }

      // Schooling & collision avoidance inside tank
      let sepX = 0;
      let sepY = 0;
      let sepZ = 0;
      for (const other of this.aquaticAnimals) {
        if (other === f || other.tank !== f.tank) continue;
        const ox = f.x - other.x;
        const oy = f.y - other.y;
        const oz = f.z - other.z;
        const od = Math.hypot(ox, oy, oz);
        if (od > 0.001 && od < 0.65) {
          const push = (0.65 - od) / 0.65;
          sepX += (ox / od) * push * 1.2;
          sepY += (oy / od) * push * 0.6;
          sepZ += (oz / od) * push * 1.2;
        }
      }

      const vx = (dx / (dist || 1)) * f.speed + sepX;
      const vz = (dz / (dist || 1)) * f.speed + sepZ;
      const desiredYaw = Math.atan2(vx, vz);
      const diff = Math.atan2(Math.sin(desiredYaw - f.yaw), Math.cos(desiredYaw - f.yaw));
      f.yaw += diff * Math.min(1, dt * 4.5);

      const moveSpd = f.speciesId === 'jellyfish' ? f.speed * (0.65 + 0.5 * Math.sin(now * 2.2 + f.swimPhase)) : f.speed;
      f.x += Math.sin(f.yaw) * moveSpd * dt;
      f.z += Math.cos(f.yaw) * moveSpd * dt;
      f.y += ((dy / (dist || 1)) * moveSpd * 0.55 + sepY) * dt;

      // Hard clamp inside glass tank interior (never touches glass or floats above water!)
      const t = f.tank;
      if (f.x < t.minX || f.x > t.maxX || f.z < t.minZ || f.z > t.maxZ) {
        this.pickTankTarget(f);
      }
      f.x = THREE.MathUtils.clamp(f.x, t.minX, t.maxX);
      f.y = THREE.MathUtils.clamp(f.y, t.minY, t.maxY);
      f.z = THREE.MathUtils.clamp(f.z, t.minZ, t.maxZ);

      const m = f.model;
      m.root.position.set(f.x, f.y, f.z);
      m.root.rotation.y = f.yaw;

      f.swimPhase += dt * (3.5 + f.speed * 3.8);
      if (f.speciesId === 'jellyfish') {
        const pulse = 1.0 + Math.sin(now * 2.6 + f.swimPhase) * 0.14;
        m.bodyGrp.scale.set(pulse, 2.0 - pulse, pulse);
        m.root.position.y += Math.sin(now * 2.6 + f.swimPhase) * 0.04;
      } else if (f.speciesId === 'stingray') {
        const wave = Math.sin(f.swimPhase * 0.65) * 0.34;
        if (m.wingL) m.wingL.rotation.z = wave;
        if (m.wingR) m.wingR.rotation.z = -wave;
      } else if (f.speciesId === 'seahorse') {
        m.root.position.y += Math.sin(now * 3.2 + f.swimPhase) * 0.05;
        m.tailPivot.rotation.y = Math.sin(f.swimPhase * 1.4) * 0.35;
      } else {
        m.tailPivot.rotation.y = Math.sin(f.swimPhase) * 0.42;
        m.bodyGrp.rotation.y = Math.sin(f.swimPhase) * 0.08;
        if (m.finL) m.finL.rotation.y = Math.sin(f.swimPhase * 0.8) * 0.3;
        if (m.finR) m.finR.rotation.y = -Math.sin(f.swimPhase * 0.8) * 0.3;
      }
    }
  }
}
