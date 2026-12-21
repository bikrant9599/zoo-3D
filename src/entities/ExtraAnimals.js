import * as THREE from 'three';

const _matCache = new Map();

function getPatternMat(key, drawFn, roughness = 0.78) {
  if (_matCache.has(key)) return _matCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  drawFn(ctx, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness });
  _matCache.set(key, mat);
  return mat;
}

function makeSpotMat(key, baseHex, spotHex, count = 70, radius = 9, roughness = 0.74) {
  return getPatternMat(key, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = spotHex;
    for (let i = 0; i < count; i++) {
      const x = ((i * 73) % w);
      const y = ((i * 137) % h);
      const r = radius * (0.65 + (i % 4) * 0.2);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, roughness);
}

function makeShellMat(key, darkHex, plateHex) {
  return getPatternMat(key, (ctx, w, h) => {
    ctx.fillStyle = darkHex;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = plateHex;
    const step = 42;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const ox = (Math.floor(y / step) % 2) * (step * 0.5);
        ctx.beginPath();
        ctx.roundRect(x + ox + 4, y + 4, step - 8, step - 8, 8);
        ctx.fill();
      }
    }
  }, 0.65);
}

function makeSnakeMat(key, baseHex, saddleHex, edgeHex) {
  return getPatternMat(key, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 36) {
      ctx.fillStyle = edgeHex;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, y + 18, 92, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = saddleHex;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, y + 18, 76, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 0.48);
}

function makePeacockPlumeMat() {
  return getPatternMat('peacock_plume', (ctx, w, h) => {
    ctx.fillStyle = '#18633b';
    ctx.fillRect(0, 0, w, h);
    for (let x = 18; x < w; x += 44) {
      for (let y = 26; y < h; y += 52) {
        ctx.fillStyle = '#c89b2b';
        ctx.beginPath();
        ctx.ellipse(x, y, 14, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0d6e6e';
        ctx.beginPath();
        ctx.ellipse(x, y, 10, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0c2366';
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 6, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, 0.55);
}

export function buildExtraAnimalModel(speciesId, textures, variant, parts, helpers) {
  const { makeLeg, addEyes } = helpers;
  const isMale = helpers.gender !== 'F';
  const { root, bodyPivot, headPivot, tailPivot, legs } = parts;

  // === CHEETAH, FOX, WOLF ===
  if (speciesId === 'cheetah' || speciesId === 'fox' || speciesId === 'wolf') {
    const isCheetah = speciesId === 'cheetah';
    const isFox = speciesId === 'fox';
    const coatMat = isCheetah
      ? makeSpotMat('cheetah_coat', '#e3b857', '#1d1610', 85, 7, 0.72)
      : new THREE.MeshStandardMaterial({
          color: isFox ? '#c95626' : (variant % 2 === 0 ? '#777b82' : '#585d66'),
          roughness: 0.82
        });
    const creamMat = new THREE.MeshStandardMaterial({ color: isFox ? '#f5efe6' : '#ddd5c7', roughness: 0.86 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.75 });

    const bodyH = isCheetah ? 0.86 : isFox ? 0.52 : 0.78;
    const bodyScale = isCheetah ? 1.0 : isFox ? 0.66 : 0.92;
    parts.baseY = bodyH;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.32 * bodyScale, 14, 12), coatMat);
    chest.scale.set(0.84, 0.96, 1.35);
    chest.position.set(0, bodyH + 0.02, 0.36 * bodyScale);
    chest.castShadow = true;
    bodyPivot.add(chest);

    const waist = new THREE.Mesh(new THREE.SphereGeometry(0.29 * bodyScale, 14, 12), coatMat);
    waist.scale.set(0.8, 0.88, 1.45);
    waist.position.set(0, bodyH, -0.22 * bodyScale);
    waist.castShadow = true;
    bodyPivot.add(waist);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.24 * bodyScale, 10, 8), creamMat);
    belly.scale.set(0.75, 0.65, 1.4);
    belly.position.set(0, bodyH - 0.1 * bodyScale, 0.1 * bodyScale);
    bodyPivot.add(belly);

    headPivot.position.set(0, bodyH + 0.18 * bodyScale, 0.68 * bodyScale);
    bodyPivot.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * bodyScale, 0.2 * bodyScale, 0.34 * bodyScale, 10), coatMat);
    neck.rotation.x = 0.45;
    neck.position.set(0, 0.05 * bodyScale, 0.04);
    headPivot.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2 * bodyScale, 12, 10), coatMat);
    skull.scale.set(0.92, 0.86, 1.15);
    skull.position.set(0, 0.16 * bodyScale, 0.18 * bodyScale);
    skull.castShadow = true;
    headPivot.add(skull);

    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.11 * bodyScale, 0.26 * bodyScale, 8), isFox ? creamMat : coatMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.12 * bodyScale, 0.38 * bodyScale);
    headPivot.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036 * bodyScale, 8, 6), darkMat);
    nose.position.set(0, 0.13 * bodyScale, 0.51 * bodyScale);
    headPivot.add(nose);

    addEyes(headPivot, 0.095 * bodyScale, 0.2 * bodyScale, 0.31 * bodyScale, 0.028 * bodyScale);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.065 * bodyScale, isCheetah ? 0.12 * bodyScale : 0.2 * bodyScale, 6),
        coatMat
      );
      ear.position.set(s * 0.12 * bodyScale, 0.33 * bodyScale, 0.13 * bodyScale);
      ear.rotation.z = s * -0.25;
      headPivot.add(ear);
    }

    const legCoords = [
      [-0.17 * bodyScale, bodyH - 0.12 * bodyScale, 0.44 * bodyScale],
      [0.17 * bodyScale, bodyH - 0.12 * bodyScale, 0.44 * bodyScale],
      [-0.17 * bodyScale, bodyH - 0.12 * bodyScale, -0.44 * bodyScale],
      [0.17 * bodyScale, bodyH - 0.12 * bodyScale, -0.44 * bodyScale]
    ];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.08 * bodyScale, 0.055 * bodyScale, bodyH - 0.1, isFox ? darkMat : coatMat, darkMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }

    tailPivot.position.set(0, bodyH + 0.04, -0.62 * bodyScale);
    const tail = new THREE.Mesh(
      new THREE.CylinderGeometry(isCheetah ? 0.035 : 0.075 * bodyScale, isCheetah ? 0.03 : 0.04 * bodyScale, 0.72 * bodyScale, 8),
      coatMat
    );
    tail.position.set(0, -0.22 * bodyScale, -0.22 * bodyScale);
    tail.rotation.x = 0.78;
    tailPivot.add(tail);
    if (isFox) {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075 * bodyScale, 8, 8), creamMat);
      tip.position.set(0, -0.44 * bodyScale, -0.44 * bodyScale);
      tailPivot.add(tip);
    }
    bodyPivot.add(tailPivot);
    root.scale.setScalar(isMale ? 1.04 : 0.93);
    return;
  }

  // === MONKEY & GORILLA ===
  if (speciesId === 'monkey' || speciesId === 'gorilla') {
    const isGorilla = speciesId === 'gorilla';
    const furMat = new THREE.MeshStandardMaterial({ color: isGorilla ? (isMale ? '#25272b' : '#303238') : '#855835', roughness: 0.88 });
    const faceMat = new THREE.MeshStandardMaterial({ color: isGorilla ? '#38383d' : '#dfb392', roughness: 0.75 });
    const silverMat = new THREE.MeshStandardMaterial({ color: '#9ca3ad', roughness: 0.85 });

    const sc = isGorilla ? (isMale ? 1.32 : 1.12) : (isMale ? 0.74 : 0.68);
    const bodyH = isGorilla ? 0.92 : 0.56;
    parts.baseY = bodyH;
    parts.isPrimate = true;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.38 * sc, 14, 12), furMat);
    torso.scale.set(1.05, 1.18, 0.95);
    torso.position.set(0, bodyH + 0.05 * sc, 0);
    torso.rotation.x = isGorilla ? 0.45 : 0.35;
    torso.castShadow = true;
    bodyPivot.add(torso);

    if (isGorilla && isMale) {
      const back = new THREE.Mesh(new THREE.SphereGeometry(0.34 * sc, 12, 10), silverMat);
      back.scale.set(0.95, 0.85, 0.65);
      back.position.set(0, bodyH + 0.05 * sc, -0.18 * sc);
      bodyPivot.add(back);
    }

    headPivot.position.set(0, bodyH + 0.44 * sc, 0.24 * sc);
    bodyPivot.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24 * sc, 14, 12), furMat);
    head.position.set(0, 0.1 * sc, 0.04);
    head.castShadow = true;
    headPivot.add(head);

    const face = new THREE.Mesh(new THREE.SphereGeometry(0.18 * sc, 12, 10), faceMat);
    face.scale.set(0.92, 0.95, 0.72);
    face.position.set(0, 0.06 * sc, 0.16 * sc);
    headPivot.add(face);

    addEyes(headPivot, 0.075 * sc, 0.12 * sc, 0.25 * sc, 0.025 * sc);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065 * sc, 8, 8), faceMat);
      ear.scale.set(0.4, 1.0, 0.8);
      ear.position.set(s * 0.23 * sc, 0.1 * sc, 0.02);
      headPivot.add(ear);
    }

    // Arms + Legs (4 limbs for knuckle/biped movement)
    const armCoords = [
      [-0.36 * sc, bodyH + 0.24 * sc, 0.18 * sc, bodyH + 0.2],
      [0.36 * sc, bodyH + 0.24 * sc, 0.18 * sc, bodyH + 0.2],
      [-0.22 * sc, bodyH - 0.15 * sc, -0.18 * sc, bodyH - 0.18],
      [0.22 * sc, bodyH - 0.15 * sc, -0.18 * sc, bodyH - 0.18]
    ];
    for (const [lx, ly, lz, len] of armCoords) {
      const leg = makeLeg(0.095 * sc, 0.07 * sc, len, furMat, faceMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }

    if (!isGorilla) {
      tailPivot.position.set(0, bodyH - 0.1, -0.26 * sc);
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.35, -0.45),
        new THREE.Vector3(0, 0.65, -0.28)
      );
      const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.024, 6, false), furMat);
      tailPivot.add(tail);
      bodyPivot.add(tailPivot);
    } else {
      bodyPivot.add(tailPivot);
    }
    return;
  }

  // === HIPPOPOTAMUS & PANDA ===
  if (speciesId === 'hippo' || speciesId === 'panda') {
    const isHippo = speciesId === 'hippo';
    const baseMat = new THREE.MeshStandardMaterial({
      color: isHippo ? '#6f6169' : '#f4f2eb',
      roughness: isHippo ? 0.62 : 0.88
    });
    const secMat = new THREE.MeshStandardMaterial({
      color: isHippo ? '#997a82' : '#1b1d20',
      roughness: isHippo ? 0.68 : 0.88
    });
    const bodyH = isHippo ? 0.96 : 0.84;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(isHippo ? 0.86 : 0.56, 16, 14), baseMat);
    torso.scale.set(1.05, 0.9, 1.48);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    if (!isHippo) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.44, 14), secMat);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.04, 1.0, 0.94);
      band.position.set(0, bodyH + 0.05, 0.34);
      bodyPivot.add(band);
    }

    headPivot.position.set(0, bodyH + (isHippo ? 0.08 : 0.24), isHippo ? 1.05 : 0.72);
    bodyPivot.add(headPivot);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(isHippo ? 0.46 : 0.34, 14, 12), baseMat);
    skull.scale.set(1.05, 0.92, 1.12);
    skull.castShadow = true;
    headPivot.add(skull);

    if (isHippo) {
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), secMat);
      snout.scale.set(1.12, 0.76, 1.05);
      snout.position.set(0, -0.08, 0.48);
      snout.castShadow = true;
      headPivot.add(snout);
      addEyes(headPivot, 0.28, 0.24, 0.22, 0.045);
    } else {
      for (const s of [-1, 1]) {
        const patch = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), secMat);
        patch.scale.set(0.95, 1.1, 0.5);
        patch.position.set(s * 0.14, 0.06, 0.28);
        headPivot.add(patch);
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), secMat);
        ear.position.set(s * 0.26, 0.3, -0.02);
        headPivot.add(ear);
      }
      addEyes(headPivot, 0.14, 0.07, 0.32, 0.032);
    }

    const legCoords = isHippo
      ? [[-0.48, bodyH - 0.34, 0.65], [0.48, bodyH - 0.34, 0.65], [-0.48, bodyH - 0.34, -0.65], [0.48, bodyH - 0.34, -0.65]]
      : [[-0.32, bodyH - 0.2, 0.46], [0.32, bodyH - 0.2, 0.46], [-0.32, bodyH - 0.2, -0.46], [0.32, bodyH - 0.2, -0.46]];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(isHippo ? 0.23 : 0.16, isHippo ? 0.2 : 0.13, isHippo ? bodyH - 0.32 : bodyH - 0.18, isHippo ? baseMat : secMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }
    bodyPivot.add(tailPivot);
    root.scale.setScalar(isMale ? 1.05 : 0.93);
    return;
  }

  // === KANGAROO ===
  if (speciesId === 'kangaroo') {
    const coatMat = new THREE.MeshStandardMaterial({ color: isMale ? '#b66c41' : '#a88a74', roughness: 0.82 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#ebd9c3', roughness: 0.86 });
    const bodyH = 0.82;
    parts.baseY = bodyH;
    parts.isHopper = true;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), coatMat);
    torso.scale.set(0.88, 1.35, 0.92);
    torso.position.set(0, bodyH + 0.12, 0);
    torso.rotation.x = 0.38;
    torso.castShadow = true;
    bodyPivot.add(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bellyMat);
    chest.scale.set(0.8, 1.15, 0.72);
    chest.position.set(0, bodyH + 0.16, 0.15);
    chest.rotation.x = 0.38;
    bodyPivot.add(chest);

    if (!isMale) {
      const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), coatMat);
      pouch.scale.set(0.95, 0.9, 0.65);
      pouch.position.set(0, bodyH - 0.02, 0.25);
      bodyPivot.add(pouch);
    }

    headPivot.position.set(0, bodyH + 0.65, 0.3);
    bodyPivot.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.38, 10), coatMat);
    neck.position.set(0, 0.12, 0.05);
    neck.rotation.x = 0.25;
    headPivot.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), coatMat);
    skull.scale.set(0.84, 0.86, 1.32);
    skull.position.set(0, 0.32, 0.16);
    skull.castShadow = true;
    headPivot.add(skull);

    addEyes(headPivot, 0.09, 0.35, 0.26, 0.025);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), coatMat);
      ear.position.set(s * 0.09, 0.5, 0.1);
      ear.rotation.z = s * -0.22;
      headPivot.add(ear);
    }

    // Small forepaws (legs[0], legs[1]) + big hopping hind legs (legs[2], legs[3])
    for (const s of [-1, 1]) {
      const arm = makeLeg(0.05, 0.035, 0.34, coatMat);
      arm.position.set(s * 0.22, bodyH + 0.35, 0.24);
      arm.rotation.x = -0.6;
      bodyPivot.add(arm);
      legs.push(arm);
    }
    for (const s of [-1, 1]) {
      const hLeg = new THREE.Group();
      hLeg.position.set(s * 0.22, bodyH - 0.15, -0.06);
      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), coatMat);
      thigh.scale.set(0.7, 1.4, 1.1);
      thigh.position.set(0, -0.22, 0);
      thigh.castShadow = true;
      hLeg.add(thigh);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.52), coatMat);
      foot.position.set(0, -0.6, 0.16);
      foot.castShadow = true;
      hLeg.add(foot);
      bodyPivot.add(hLeg);
      legs.push(hLeg);
    }

    tailPivot.position.set(0, bodyH - 0.2, -0.28);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.25, 8), coatMat);
    tail.rotation.x = -Math.PI * 0.62;
    tail.position.set(0, -0.18, -0.52);
    tail.castShadow = true;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);
    return;
  }

  // === CAMEL & HORSE ===
  if (speciesId === 'camel' || speciesId === 'horse') {
    const isCamel = speciesId === 'camel';
    const horseCoats = ['#6e3f23', '#36271e', '#cfc7ba', '#8c532e'];
    const coatMat = new THREE.MeshStandardMaterial({
      color: isCamel ? '#c79f62' : horseCoats[variant % horseCoats.length],
      roughness: 0.78
    });
    const maneMat = new THREE.MeshStandardMaterial({ color: isCamel ? '#8c693a' : '#1f1814', roughness: 0.85 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: '#1d1916', roughness: 0.8 });

    const bodyH = isCamel ? 1.56 : 1.38;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), coatMat);
    torso.scale.set(0.84, 0.92, 1.72);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    if (isCamel) {
      for (const hz of [-0.34, 0.34]) {
        const hump = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), coatMat);
        hump.scale.set(0.85, 1.28, 0.95);
        hump.position.set(0, bodyH + 0.45, hz);
        hump.castShadow = true;
        bodyPivot.add(hump);
      }
    }

    headPivot.position.set(0, bodyH + 0.2, 0.76);
    bodyPivot.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.29, isCamel ? 1.15 : 0.92, 12), coatMat);
    neck.position.set(0, isCamel ? 0.36 : 0.36, isCamel ? 0.24 : 0.18);
    neck.rotation.x = isCamel ? 0.72 : 0.52;
    neck.castShadow = true;
    headPivot.add(neck);

    if (!isCamel) {
      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.18), maneMat);
      mane.position.set(0, 0.44, 0.04);
      mane.rotation.x = 0.52;
      headPivot.add(mane);
    }

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), coatMat);
    skull.scale.set(0.8, 0.86, 1.48);
    skull.position.set(0, isCamel ? 0.72 : 0.72, isCamel ? 0.62 : 0.52);
    skull.rotation.x = 0.35;
    skull.castShadow = true;
    headPivot.add(skull);

    addEyes(headPivot, 0.14, 0.78, isCamel ? 0.65 : 0.55, 0.032);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), coatMat);
      ear.position.set(s * 0.12, 0.92, isCamel ? 0.48 : 0.38);
      headPivot.add(ear);
    }

    const legCoords = [[-0.25, bodyH - 0.25, 0.62], [0.25, bodyH - 0.25, 0.62], [-0.25, bodyH - 0.25, -0.64], [0.25, bodyH - 0.25, -0.64]];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.11, 0.072, bodyH - 0.22, coatMat, hoofMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }

    tailPivot.position.set(0, bodyH + 0.15, -0.92);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.025, 0.75, 6), maneMat);
    tail.position.set(0, -0.35, -0.08);
    tail.rotation.x = 0.2;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);
    root.scale.setScalar(isMale ? 1.04 : 0.95);
    return;
  }

  // === ALL 10 BIRD SPECIES (authentic Male & Female plumage & proportions) ===
  const birdDefs = {
    duck: isMale
      ? { body: '#6b5344', chest: '#703d2a', head: '#1c6b42', wing: '#5d6673', beak: '#e6b422', leg: '#e07a22', h: 0.24, sc: 0.57, neckLen: 0.18, wSpan: 0.42 }
      : { body: '#8a6d52', chest: '#9c7e62', head: '#826449', wing: '#6e5640', beak: '#c98838', leg: '#d47428', h: 0.23, sc: 0.52, neckLen: 0.16, wSpan: 0.39 },
    swan: { body: '#f7f8fa', chest: '#f7f8fa', head: '#f7f8fa', wing: '#eef1f5', beak: '#e87624', leg: '#2a2d30', h: 0.38, sc: isMale ? 0.88 : 0.80, neckLen: 0.62, wSpan: 0.75 },
    parrot: { body: isMale ? '#d62828' : '#c9433b', chest: isMale ? '#d62828' : '#d65545', head: isMale ? '#d62828' : '#c9433b', wing: isMale ? '#1d4ed8' : '#2563eb', beak: '#e8dcc4', leg: '#3b3733', h: 0.34, sc: isMale ? 0.54 : 0.50, neckLen: 0.12, wSpan: 0.46 },
    toucan: { body: '#1c1f24', chest: '#f5cb22', head: '#1c1f24', wing: '#15181c', beak: '#f77f00', leg: '#4b5563', h: 0.36, sc: isMale ? 0.56 : 0.51, neckLen: 0.14, wSpan: 0.45 },
    owl: { body: '#7c5d41', chest: '#cbb396', head: '#7c5d41', wing: '#5c422c', beak: '#d9a426', leg: '#9a7c58', h: 0.38, sc: isMale ? 0.55 : 0.62, neckLen: 0.1, wSpan: 0.52 },
    eagle: { body: '#4a3525', chest: '#4a3525', head: '#f4f4f2', wing: '#3b291c', beak: '#f5b922', leg: '#f5b922', h: 0.46, sc: isMale ? 0.68 : 0.76, neckLen: 0.18, wSpan: 0.82 },
    peacock: isMale
      ? { body: '#14529e', chest: '#14529e', head: '#14529e', wing: '#5b4b38', beak: '#4b5563', leg: '#6b645c', h: 0.54, sc: 0.80, neckLen: 0.48, wSpan: 0.6 }
      : { body: '#7e7356', chest: '#9b8e6e', head: '#5d6b47', wing: '#695c44', beak: '#4b5563', leg: '#6b645c', h: 0.50, sc: 0.68, neckLen: 0.42, wSpan: 0.52 },
    flamingo: { body: isMale ? '#f28482' : '#f4a29e', chest: '#f5cac3', head: isMale ? '#f28482' : '#f4a29e', wing: '#e56b6f', beak: '#1b1d21', leg: '#e58e88', h: 0.92, sc: isMale ? 0.78 : 0.70, neckLen: 0.68, wSpan: 0.62 },
    ostrich: isMale
      ? { body: '#23252a', chest: '#23252a', head: '#d9a89c', wing: '#f2f2f2', beak: '#d49a6a', leg: '#c99789', h: 1.28, sc: 1.18, neckLen: 0.95, wSpan: 0.78 }
      : { body: '#6e655c', chest: '#7b7269', head: '#c9a69b', wing: '#8b8378', beak: '#c49065', leg: '#b88f83', h: 1.20, sc: 1.06, neckLen: 0.88, wSpan: 0.72 },
    penguin: { body: '#1e242b', chest: '#f6f8fa', head: '#1e242b', wing: '#1e242b', beak: '#f59f00', leg: '#e67e22', h: 0.42, sc: isMale ? 0.77 : 0.70, neckLen: 0.1, wSpan: 0.42 }
  };

  if (birdDefs[speciesId]) {
    const bd = birdDefs[speciesId];
    const bodyMat = new THREE.MeshStandardMaterial({ color: bd.body, roughness: 0.76 });
    const chestMat = new THREE.MeshStandardMaterial({ color: bd.chest, roughness: 0.8 });
    const headMat = new THREE.MeshStandardMaterial({ color: bd.head, roughness: 0.74 });
    const wingMat = new THREE.MeshStandardMaterial({ color: bd.wing, roughness: 0.72 });
    const beakMat = new THREE.MeshStandardMaterial({ color: bd.beak, roughness: 0.45 });
    const legMat = new THREE.MeshStandardMaterial({ color: bd.leg, roughness: 0.7 });

    parts.baseY = bd.h;
    parts.isBird = true;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32 * bd.sc, 14, 12), bodyMat);
    if (speciesId === 'penguin' || speciesId === 'owl') {
      torso.scale.set(0.88, 1.38, 0.85);
      torso.rotation.x = 0.08;
    } else {
      torso.scale.set(0.85, 0.85, 1.42);
    }
    torso.position.y = bd.h;
    torso.castShadow = true;
    bodyPivot.add(torso);

    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.27 * bd.sc, 12, 10), chestMat);
    if (speciesId === 'penguin' || speciesId === 'owl') {
      breast.scale.set(0.82, 1.28, 0.65);
      breast.position.set(0, bd.h - 0.02, 0.12 * bd.sc);
    } else {
      breast.scale.set(0.76, 0.75, 1.15);
      breast.position.set(0, bd.h - 0.06 * bd.sc, 0.14 * bd.sc);
    }
    bodyPivot.add(breast);

    // Neck & Head
    const isUprightBird = speciesId === 'penguin' || speciesId === 'owl';
    headPivot.position.set(0, bd.h + (isUprightBird ? 0.34 * bd.sc : 0.14 * bd.sc), isUprightBird ? 0.04 : 0.32 * bd.sc);
    bodyPivot.add(headPivot);

    if (bd.neckLen > 0.2) {
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065 * bd.sc, 0.1 * bd.sc, bd.neckLen, 10),
        headMat
      );
      neck.position.set(0, bd.neckLen * 0.45, 0.04);
      neck.rotation.x = speciesId === 'swan' || speciesId === 'flamingo' ? 0.12 : 0.25;
      neck.castShadow = true;
      headPivot.add(neck);
    }

    const headY = bd.neckLen > 0.2 ? bd.neckLen * 0.92 : 0.12 * bd.sc;
    const headZ = bd.neckLen > 0.2 ? 0.08 : 0.04;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15 * bd.sc, 12, 10), headMat);
    skull.position.set(0, headY, headZ);
    skull.castShadow = true;
    headPivot.add(skull);

    // Beak (species shaped!)
    const beakLen = speciesId === 'toucan' ? 0.38 * bd.sc : speciesId === 'flamingo' ? 0.18 * bd.sc : 0.18 * bd.sc;
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(speciesId === 'toucan' ? 0.095 * bd.sc : 0.055 * bd.sc, beakLen, 7),
      beakMat
    );
    beak.rotation.x = speciesId === 'flamingo' ? Math.PI * 0.65 : Math.PI * 0.5;
    beak.position.set(0, headY - 0.02 * bd.sc, headZ + 0.16 * bd.sc + beakLen * 0.35);
    headPivot.add(beak);

    addEyes(headPivot, 0.085 * bd.sc, headY + 0.04 * bd.sc, headZ + 0.1 * bd.sc, 0.024 * bd.sc);

    // Articulated Wings
    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.24 * bd.sc, bd.h + 0.06 * bd.sc, 0.04);
      const wingMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18 * bd.sc, 10, 8), wingMat);
      wingMesh.scale.set(0.28, 0.95, 1.85);
      wingMesh.position.set(s * 0.04 * bd.sc, -0.05 * bd.sc, -0.1 * bd.sc);
      wingMesh.castShadow = true;
      wingPivot.add(wingMesh);
      bodyPivot.add(wingPivot);
      if (s < 0) parts.wingL = wingPivot;
      else parts.wingR = wingPivot;
    }

    // 2 Bird Legs
    for (const s of [-1, 1]) {
      const leg = makeLeg(0.036 * bd.sc, 0.026 * bd.sc, bd.h - 0.04, legMat);
      leg.position.set(s * 0.11 * bd.sc, bd.h - 0.06 * bd.sc, 0);
      bodyPivot.add(leg);
      legs.push(leg);
    }

    // Tail + Male Peacock Fan Train (Peahen has compact feathered tail!)
    tailPivot.position.set(0, bd.h - 0.04, -0.4 * bd.sc);
    if (speciesId === 'peacock' && isMale) {
      const fanMat = makePeacockPlumeMat();
      const fan = new THREE.Mesh(new THREE.CircleGeometry(0.95, 14, 0, Math.PI), new THREE.MeshStandardMaterial({
        map: fanMat.map,
        side: THREE.DoubleSide,
        roughness: 0.55
      }));
      fan.position.set(0, 0.05, -0.08);
      fan.rotation.x = -0.32;
      fan.castShadow = true;
      tailPivot.add(fan);
      parts.fanTail = fan;
    } else {
      const tLen = speciesId === 'parrot' || speciesId === 'peacock' ? 0.42 * bd.sc : 0.25 * bd.sc;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08 * bd.sc, tLen, 6), wingMat);
      tail.rotation.x = -Math.PI * 0.58;
      tail.position.set(0, -0.04, -tLen * 0.4);
      tailPivot.add(tail);
    }
    bodyPivot.add(tailPivot);
    return;
  }

  // === 7 REPTILE SPECIES ===
  if (speciesId === 'crocodile' || speciesId === 'alligator' || speciesId === 'iguana') {
    const isIguana = speciesId === 'iguana';
    const isCroc = speciesId === 'crocodile';
    const skinMat = new THREE.MeshStandardMaterial({
      color: isIguana ? '#468a39' : isCroc ? '#4d5d39' : '#2e3c29',
      roughness: 0.65
    });
    const sc = isIguana ? 0.52 : 1.05;
    const bodyH = isIguana ? 0.24 : 0.34;
    parts.baseY = bodyH;
    parts.isAmphibious = !isIguana;

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * sc, 0.28 * sc, 1.45 * sc, 10), skinMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(1.2, 1.0, 0.72);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Dorsal armored ridge / Iguana crest spines
    for (let r = 0; r < 7; r++) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.045 * sc, isIguana ? 0.16 * sc : 0.08 * sc, 4), skinMat);
      ridge.position.set(0, bodyH + 0.2 * sc, (-0.5 + r * 0.17) * sc);
      bodyPivot.add(ridge);
    }

    headPivot.position.set(0, bodyH + 0.04, 0.78 * sc);
    bodyPivot.add(headPivot);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32 * sc, 0.16 * sc, 0.42 * sc), skinMat);
    skull.position.set(0, 0.04, 0.16 * sc);
    skull.castShadow = true;
    headPivot.add(skull);

    const snoutW = isCroc ? 0.16 * sc : isIguana ? 0.18 * sc : 0.24 * sc;
    const snout = new THREE.Mesh(new THREE.BoxGeometry(snoutW, 0.11 * sc, isIguana ? 0.22 * sc : 0.56 * sc), skinMat);
    snout.position.set(0, 0.02, (isIguana ? 0.38 : 0.52) * sc);
    snout.castShadow = true;
    headPivot.add(snout);

    addEyes(headPivot, 0.11 * sc, 0.12 * sc, 0.22 * sc, 0.03 * sc);

    // Splayed reptile legs
    const legCoords = [[-0.3 * sc, bodyH, 0.44 * sc], [0.3 * sc, bodyH, 0.44 * sc], [-0.3 * sc, bodyH, -0.44 * sc], [0.3 * sc, bodyH, -0.44 * sc]];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.08 * sc, 0.06 * sc, bodyH, skinMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }

    tailPivot.position.set(0, bodyH, -0.72 * sc);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2 * sc, 1.45 * sc, 8), skinMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, -0.04, -0.72 * sc);
    tail.castShadow = true;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);
    return;
  }

  if (speciesId === 'turtle' || speciesId === 'tortoise') {
    const isTortoise = speciesId === 'tortoise';
    const shellMat = makeShellMat(isTortoise ? 'tortoise_shell' : 'turtle_shell', '#2b241d', isTortoise ? '#7d5f3b' : '#4f6d3c');
    const skinMat = new THREE.MeshStandardMaterial({ color: isTortoise ? '#6e6456' : '#4d7341', roughness: 0.8 });
    const sc = isTortoise ? 1.15 : 0.72;
    const bodyH = isTortoise ? 0.42 : 0.24;
    parts.baseY = bodyH;
    parts.isAmphibious = !isTortoise;

    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.48 * sc, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), shellMat);
    shell.scale.set(0.95, isTortoise ? 0.92 : 0.62, 1.18);
    shell.position.y = bodyH - 0.04;
    shell.castShadow = true;
    bodyPivot.add(shell);

    headPivot.position.set(0, bodyH + 0.04, 0.52 * sc);
    bodyPivot.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * sc, 0.1 * sc, 0.26 * sc, 8), skinMat);
    neck.rotation.x = Math.PI * 0.35;
    neck.position.set(0, 0.04, 0.08 * sc);
    headPivot.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11 * sc, 10, 8), skinMat);
    skull.scale.set(0.9, 0.85, 1.2);
    skull.position.set(0, 0.08 * sc, 0.2 * sc);
    headPivot.add(skull);

    addEyes(headPivot, 0.065 * sc, 0.1 * sc, 0.24 * sc, 0.02 * sc);

    for (const [lx, ly, lz] of [[-0.32 * sc, bodyH, 0.3 * sc], [0.32 * sc, bodyH, 0.3 * sc], [-0.32 * sc, bodyH, -0.3 * sc], [0.32 * sc, bodyH, -0.3 * sc]]) {
      const leg = makeLeg(0.09 * sc, 0.08 * sc, bodyH, skinMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }
    bodyPivot.add(tailPivot);
    return;
  }

  // === PYTHON & COBRA (Multi-segment sinusoidal slithering spine!) ===
  if (speciesId === 'python' || speciesId === 'cobra') {
    const isCobra = speciesId === 'cobra';
    const snakeMat = isCobra
      ? new THREE.MeshStandardMaterial({ color: '#423626', roughness: 0.52 })
      : makeSnakeMat('python_scales', '#b89a67', '#5a3a22', '#261a12');
    const hoodMat = new THREE.MeshStandardMaterial({ color: '#7a5c38', roughness: 0.62 });

    parts.baseY = 0.08;
    parts.isSnake = true;
    parts.spineSegments = [];

    const segCount = 9;
    for (let i = 0; i < segCount; i++) {
      const t = i / (segCount - 1);
      const r = (isCobra ? 0.085 : 0.13) * (1.0 - t * 0.72);
      const segGrp = new THREE.Group();
      const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.34, 10), snakeMat);
      segMesh.rotation.x = Math.PI / 2;
      segMesh.castShadow = true;
      segGrp.add(segMesh);
      segGrp.position.set(0, 0.08, 0.6 - i * 0.28);
      bodyPivot.add(segGrp);
      parts.spineSegments.push(segGrp);
    }

    headPivot.position.set(0, 0.11, 0.78);
    bodyPivot.add(headPivot);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(isCobra ? 0.11 : 0.14, 10, 8), snakeMat);
    skull.scale.set(1.05, 0.65, 1.38);
    skull.position.set(0, 0, 0.08);
    headPivot.add(skull);

    if (isCobra) {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), hoodMat);
      hood.scale.set(1.28, 1.45, 0.28);
      hood.position.set(0, -0.08, -0.04);
      headPivot.add(hood);
      parts.hoodMesh = hood;
    }

    addEyes(headPivot, 0.06, 0.03, 0.16, 0.02);
    bodyPivot.add(tailPivot);
  }
}
