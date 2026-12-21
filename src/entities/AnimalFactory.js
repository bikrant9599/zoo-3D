import * as THREE from 'three';
import { buildExtraAnimalModel } from './ExtraAnimals.js';

function makeLeg(radiusTop, radiusBot, len, mat, hoofMat = null) {
  const pivot = new THREE.Group();
  const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBot, len, 10), mat);
  legMesh.position.y = -len * 0.5;
  legMesh.castShadow = true;
  legMesh.receiveShadow = true;
  pivot.add(legMesh);

  if (hoofMat) {
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(radiusBot * 1.05, radiusBot * 1.15, len * 0.16, 10), hoofMat);
    hoof.position.y = -len + len * 0.08;
    hoof.castShadow = true;
    pivot.add(hoof);
  }
  return pivot;
}

function addEyes(headGrp, x, y, z, radius = 0.05) {
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.15, metalness: 0.3 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), eyeMat);
    eye.position.set(s * x, y, z);
    headGrp.add(eye);
  }
}

export function createAnimalModel(speciesId, textures, variant = 0, gender = 'M') {
  const isMale = gender !== 'F';
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const parts = {
    root,
    bodyPivot,
    headPivot: new THREE.Group(),
    legs: [],
    tailPivot: new THREE.Group(),
    earL: null,
    earR: null,
    noseMesh: null,
    eyes: [],
    trunkSegments: [],
    baseY: 0
  };

  if (speciesId === 'rabbit') {
    const palettes = [
      { fur: '#9d7453', belly: '#ebe0d1', earInner: '#e6a6a6' }, // Agouti brown
      { fur: '#f0e9da', belly: '#ffffff', earInner: '#f0b2b8' }, // Ivory cream
      { fur: '#c79b6d', belly: '#f5ece0', earInner: '#eab0ae' }, // Cottontail tan
      { fur: '#84888f', belly: '#e2e5ea', earInner: '#dfa8ae' }, // Slate grey
      { fur: '#7d4d2f', belly: '#f5f1ea', earInner: '#e5a4a4' }  // Chestnut Dutch
    ];
    const pal = palettes[variant % palettes.length];
    const furMat = new THREE.MeshStandardMaterial({ color: pal.fur, roughness: 0.88 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: pal.belly, roughness: 0.9 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: pal.earInner, roughness: 0.82 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#e58e98', roughness: 0.45 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#141110', roughness: 0.12, metalness: 0.25 });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    const bodyH = 0.26;
    parts.baseY = bodyH;

    // Plump hindquarters / haunch + tapered torso + fluffy chest bib
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), furMat);
    haunch.scale.set(0.92, 0.9, 1.15);
    haunch.position.set(0, bodyH + 0.02, -0.1);
    haunch.castShadow = true;
    haunch.receiveShadow = true;
    bodyPivot.add(haunch);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 14), furMat);
    torso.scale.set(0.86, 0.84, 1.25);
    torso.position.set(0, bodyH + 0.03, 0.06);
    torso.castShadow = true;
    bodyPivot.add(torso);

    const chestBib = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), bellyMat);
    chestBib.scale.set(0.85, 0.82, 0.92);
    chestBib.position.set(0, bodyH - 0.01, 0.23);
    bodyPivot.add(chestBib);

    // Head Pivot
    parts.headPivot.position.set(0, bodyH + 0.16, 0.26);
    bodyPivot.add(parts.headPivot);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), furMat);
    skull.scale.set(0.92, 0.88, 1.08);
    skull.position.set(0, 0.04, 0.06);
    skull.castShadow = true;
    parts.headPivot.add(skull);

    // Chubby cheeks & snout
    const cheeks = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), furMat);
    cheeks.scale.set(1.08, 0.8, 0.95);
    cheeks.position.set(0, 0.01, 0.14);
    parts.headPivot.add(cheeks);

    // Twitching Pink Nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), noseMat);
    nose.scale.set(1.1, 0.85, 0.9);
    nose.position.set(0, 0.025, 0.245);
    parts.headPivot.add(nose);
    parts.noseMesh = nose;

    // Expressive Glossy Dark Eyes with White Highlight Glint
    for (const s of [-1, 1]) {
      const eyeGrp = new THREE.Group();
      eyeGrp.position.set(s * 0.105, 0.075, 0.145);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), eyeMat);
      eyeGrp.add(eye);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), glintMat);
      glint.position.set(s * 0.008, 0.01, 0.022);
      eyeGrp.add(glint);
      parts.headPivot.add(eyeGrp);
      parts.eyes.push(eyeGrp);
    }

    // Long Articulated Rabbit Ears (outer fur + pink inner groove)
    for (const s of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(s * 0.065, 0.14, 0.02);

      const outerEar = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), furMat);
      outerEar.scale.set(0.68, 2.55, 0.42);
      outerEar.position.set(0, 0.13, 0);
      outerEar.castShadow = true;
      earPivot.add(outerEar);

      const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), earInnerMat);
      innerEar.scale.set(0.55, 2.1, 0.25);
      innerEar.position.set(0, 0.13, 0.016);
      earPivot.add(innerEar);

      earPivot.rotation.z = s * -0.18;
      earPivot.rotation.x = -0.16;
      parts.headPivot.add(earPivot);
      if (s < 0) parts.earL = earPivot;
      else parts.earR = earPivot;
    }

    // Articulated Front Paws (legs[0], legs[1])
    for (const s of [-1, 1]) {
      const fLeg = new THREE.Group();
      fLeg.position.set(s * 0.095, bodyH - 0.02, 0.19);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.2, 8), furMat);
      limb.position.y = -0.1;
      limb.castShadow = true;
      fLeg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), bellyMat);
      paw.scale.set(0.9, 0.6, 1.3);
      paw.position.set(0, -0.2, 0.02);
      fLeg.add(paw);
      bodyPivot.add(fLeg);
      parts.legs.push(fLeg);
    }

    // Articulated Muscular Hind Legs + Long Foot Pads (legs[2], legs[3])
    for (const s of [-1, 1]) {
      const hLeg = new THREE.Group();
      hLeg.position.set(s * 0.145, bodyH - 0.02, -0.12);
      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), furMat);
      thigh.scale.set(0.72, 1.05, 1.28);
      thigh.position.set(0, -0.06, -0.02);
      thigh.castShadow = true;
      hLeg.add(thigh);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), bellyMat);
      foot.scale.set(0.75, 0.45, 2.15);
      foot.position.set(0, -0.19, 0.08);
      foot.castShadow = true;
      hLeg.add(foot);
      bodyPivot.add(hLeg);
      parts.legs.push(hLeg);
    }

    // Fluffy White Cotton Tail
    parts.tailPivot.position.set(0, bodyH + 0.02, -0.34);
    const puffTail = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), bellyMat);
    puffTail.position.set(0, 0.02, -0.03);
    puffTail.castShadow = true;
    parts.tailPivot.add(puffTail);
    bodyPivot.add(parts.tailPivot);

    // Readable tycoon scale (Male slightly leaner, Female slightly rounder)
    const scale = (1.15 + (variant % 3) * 0.1) * (isMale ? 0.97 : 1.03);
    root.scale.setScalar(scale);
    if (isMale && parts.earL && parts.earR) {
      parts.earL.scale.y = 1.08;
      parts.earR.scale.y = 1.08;
    }
  } else if (speciesId === 'elephant') {
    const hideMat = new THREE.MeshStandardMaterial({
      map: textures.elephantHide,
      color: variant % 2 === 0 ? '#6e6963' : '#5e5953',
      roughness: 0.92
    });
    const tuskMat = new THREE.MeshStandardMaterial({ color: '#f3ebd3', roughness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#3b3733', roughness: 0.9 });

    const bodyH = 2.35;
    parts.baseY = bodyH;

    // Torso
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1.45, 18, 14), hideMat);
    torso.scale.set(0.95, 1.05, 1.38);
    torso.position.y = bodyH;
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyPivot.add(torso);

    // Shoulder hump
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 12), hideMat);
    shoulder.position.set(0, bodyH + 0.35, 0.85);
    shoulder.castShadow = true;
    bodyPivot.add(shoulder);

    // Head Pivot
    parts.headPivot.position.set(0, bodyH + 0.55, 1.75);
    bodyPivot.add(parts.headPivot);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 14), hideMat);
    skull.scale.set(0.95, 1.05, 0.98);
    skull.castShadow = true;
    parts.headPivot.add(skull);

    addEyes(parts.headPivot, 0.56, 0.16, 0.62, 0.075);

    // Large Fan Ears
    const earGeo = new THREE.SphereGeometry(0.95, 12, 10);
    earGeo.scale(0.14, 1.08, 0.88);
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.78, 0.18, -0.1);
      const ear = new THREE.Mesh(earGeo, hideMat);
      ear.position.set(side * 0.38, -0.1, -0.35);
      ear.rotation.y = side * -0.45;
      ear.castShadow = true;
      earPivot.add(ear);
      parts.headPivot.add(earPivot);
      if (side < 0) parts.earL = earPivot;
      else parts.earR = earPivot;
    }

    // Curved Ivory Tusks (Male Bull has longer thicker tusks, Female Cow shorter slender tusks)
    for (const side of [-1, 1]) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(side * 0.34, -0.3, 0.55),
        new THREE.Vector3(side * 0.52, -0.58, 1.28),
        new THREE.Vector3(side * 0.44, -0.15, 1.75)
      );
      const tusk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, isMale ? 0.095 : 0.06, 8, false), tuskMat);
      if (!isMale) tusk.scale.set(0.85, 0.85, 0.65);
      tusk.castShadow = true;
      parts.headPivot.add(tusk);
    }

    // 3-Segment Articulated Trunk
    let parent = parts.headPivot;
    const segSpecs = [
      { pos: [0, -0.25, 0.78], r1: 0.24, r2: 0.18, len: 0.85 },
      { pos: [0, -0.82, 0.05], r1: 0.18, r2: 0.13, len: 0.78 },
      { pos: [0, -0.75, 0.05], r1: 0.13, r2: 0.08, len: 0.68 }
    ];
    for (const s of segSpecs) {
      const segPivot = new THREE.Group();
      segPivot.position.set(...s.pos);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(s.r1, s.r2, s.len, 10), hideMat);
      mesh.position.y = -s.len * 0.5;
      mesh.castShadow = true;
      segPivot.add(mesh);
      parent.add(segPivot);
      parts.trunkSegments.push(segPivot);
      parent = segPivot;
    }

    // 4 Pillar Legs
    const legCoords = [
      [-0.68, bodyH - 0.55, 0.98],
      [0.68, bodyH - 0.55, 0.98],
      [-0.66, bodyH - 0.55, -1.02],
      [0.66, bodyH - 0.55, -1.02]
    ];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.34, 0.28, bodyH - 0.5, hideMat, darkMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      parts.legs.push(leg);
    }

    // Tail
    parts.tailPivot.position.set(0, bodyH + 0.1, -1.9);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 1.15, 6), hideMat);
    tail.position.y = -0.58;
    parts.tailPivot.add(tail);
    bodyPivot.add(parts.tailPivot);

    const scale = (0.88 + (variant % 3) * 0.07) * (isMale ? 1.06 : 0.94);
    root.scale.setScalar(scale);
  } else if (speciesId === 'deer') {
    const coatMat = new THREE.MeshStandardMaterial({
      color: variant % 2 === 0 ? '#a86738' : '#965a30',
      roughness: 0.78
    });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.85 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#cbb999', roughness: 0.7 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: '#24201c', roughness: 0.8 });

    const bodyH = 1.08;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), coatMat);
    torso.scale.set(0.88, 0.92, 1.65);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), bellyMat);
    belly.scale.set(0.76, 0.65, 1.35);
    belly.position.set(0, bodyH - 0.14, 0);
    bodyPivot.add(belly);

    parts.headPivot.position.set(0, bodyH + 0.25, 0.58);
    bodyPivot.add(parts.headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.68, 10), coatMat);
    neck.position.set(0, 0.28, 0.12);
    neck.rotation.x = 0.42;
    neck.castShadow = true;
    parts.headPivot.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), coatMat);
    head.scale.set(0.85, 0.88, 1.35);
    head.position.set(0, 0.58, 0.34);
    head.castShadow = true;
    parts.headPivot.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 8), coatMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.53, 0.62);
    parts.headPivot.add(snout);

    addEyes(parts.headPivot, 0.14, 0.63, 0.42, 0.032);

    // Ears & Branched Antlers on Male Stags (Females/Does have no antlers)
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), coatMat);
      ear.position.set(s * 0.15, 0.72, 0.22);
      ear.rotation.z = s * -0.6;
      ear.rotation.x = -0.3;
      parts.headPivot.add(ear);

      if (isMale) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.58, 6), antlerMat);
        beam.position.set(s * 0.14, 0.96, 0.24);
        beam.rotation.z = s * -0.4;
        beam.rotation.x = -0.25;
        beam.castShadow = true;
        parts.headPivot.add(beam);

        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.28, 5), antlerMat);
        tine.position.set(s * 0.24, 1.05, 0.32);
        tine.rotation.x = 0.5;
        parts.headPivot.add(tine);
      }
    }

    const legCoords = [
      [-0.19, bodyH - 0.18, 0.42],
      [0.19, bodyH - 0.18, 0.42],
      [-0.19, bodyH - 0.18, -0.44],
      [0.19, bodyH - 0.18, -0.44]
    ];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.065, 0.04, bodyH - 0.15, coatMat, hoofMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      parts.legs.push(leg);
    }

    parts.tailPivot.position.set(0, bodyH + 0.08, -0.66);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), bellyMat);
    tail.rotation.x = -2.4;
    parts.tailPivot.add(tail);
    bodyPivot.add(parts.tailPivot);
    root.scale.setScalar((0.95 + (variant % 3) * 0.06) * (isMale ? 1.05 : 0.93));
  } else if (speciesId === 'zebra') {
    const zebraMat = new THREE.MeshStandardMaterial({
      map: textures.zebraCoat,
      roughness: 0.72
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1b1a18', roughness: 0.85 });
    const bodyH = 1.32;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 14), zebraMat);
    torso.scale.set(0.85, 0.92, 1.68);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    parts.headPivot.position.set(0, bodyH + 0.22, 0.72);
    bodyPivot.add(parts.headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.85, 12), zebraMat);
    neck.position.set(0, 0.34, 0.18);
    neck.rotation.x = 0.58;
    neck.castShadow = true;
    parts.headPivot.add(neck);

    // Upright Zebra Mane Crest
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.16), darkMat);
    mane.position.set(0, 0.42, 0.02);
    mane.rotation.x = 0.58;
    parts.headPivot.add(mane);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), zebraMat);
    head.scale.set(0.82, 0.88, 1.48);
    head.position.set(0, 0.65, 0.52);
    head.rotation.x = 0.35;
    head.castShadow = true;
    parts.headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), darkMat);
    muzzle.position.set(0, 0.54, 0.82);
    parts.headPivot.add(muzzle);

    addEyes(parts.headPivot, 0.16, 0.71, 0.58, 0.036);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 6), zebraMat);
      ear.position.set(s * 0.14, 0.86, 0.38);
      ear.rotation.z = s * -0.35;
      parts.headPivot.add(ear);
    }

    const legCoords = [
      [-0.25, bodyH - 0.22, 0.54],
      [0.25, bodyH - 0.22, 0.54],
      [-0.25, bodyH - 0.22, -0.56],
      [0.25, bodyH - 0.22, -0.56]
    ];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.095, 0.06, bodyH - 0.2, zebraMat, darkMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      parts.legs.push(leg);
    }

    parts.tailPivot.position.set(0, bodyH + 0.12, -0.88);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.02, 0.75, 6), darkMat);
    tail.position.y = -0.36;
    parts.tailPivot.add(tail);
    bodyPivot.add(parts.tailPivot);
    root.scale.setScalar((0.95 + (variant % 3) * 0.05) * (isMale ? 1.04 : 0.96));
  } else if (speciesId === 'giraffe') {
    const girMat = new THREE.MeshStandardMaterial({
      map: textures.giraffeCoat,
      roughness: 0.75
    });
    const hoofMat = new THREE.MeshStandardMaterial({ color: '#3b2d22', roughness: 0.8 });
    const bodyH = 2.05;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), girMat);
    torso.scale.set(0.84, 0.96, 1.52);
    torso.position.y = bodyH;
    torso.rotation.x = -0.14;
    torso.castShadow = true;
    bodyPivot.add(torso);

    parts.headPivot.position.set(0, bodyH + 0.38, 0.72);
    bodyPivot.add(parts.headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 2.35, 12), girMat);
    neck.position.set(0, 1.08, 0.28);
    neck.rotation.x = 0.24;
    neck.castShadow = true;
    parts.headPivot.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), girMat);
    head.scale.set(0.8, 0.82, 1.5);
    head.position.set(0, 2.22, 0.64);
    head.castShadow = true;
    parts.headPivot.add(head);

    addEyes(parts.headPivot, 0.16, 2.28, 0.68, 0.036);

    for (const s of [-1, 1]) {
      const ossicone = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.24, 6), hoofMat);
      ossicone.position.set(s * 0.1, 2.44, 0.54);
      parts.headPivot.add(ossicone);

      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 6), girMat);
      ear.position.set(s * 0.18, 2.3, 0.48);
      ear.rotation.z = s * -0.9;
      parts.headPivot.add(ear);
    }

    const legCoords = [
      [-0.28, bodyH - 0.2, 0.58],
      [0.28, bodyH - 0.2, 0.58],
      [-0.28, bodyH - 0.32, -0.62],
      [0.28, bodyH - 0.32, -0.62]
    ];
    legCoords.forEach(([lx, ly, lz], idx) => {
      const legLen = idx < 2 ? bodyH - 0.18 : bodyH - 0.3;
      const leg = makeLeg(0.095, 0.06, legLen, girMat, hoofMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      parts.legs.push(leg);
    });

    parts.tailPivot.position.set(0, bodyH - 0.05, -0.98);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 1.05, 6), girMat);
    tail.position.y = -0.52;
    parts.tailPivot.add(tail);
    bodyPivot.add(parts.tailPivot);
    root.scale.setScalar((0.92 + (variant % 3) * 0.06) * (isMale ? 1.06 : 0.94));
  } else if (speciesId === 'lion') {
    const coatMat = new THREE.MeshStandardMaterial({ color: '#e2a346', roughness: 0.72 });
    const legUpperMat = new THREE.MeshStandardMaterial({ color: '#dca044', roughness: 0.74 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#f3e0b8', roughness: 0.8 });
    const maneDarkMat = new THREE.MeshStandardMaterial({ color: '#6b2f12', roughness: 0.86 });
    const maneMidMat = new THREE.MeshStandardMaterial({ color: '#8a411c', roughness: 0.82 });
    const maneTipMat = new THREE.MeshStandardMaterial({ color: '#a35628', roughness: 0.78 });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: '#d7977b', roughness: 0.82 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#6e2c26', roughness: 0.52 });
    const browMat = new THREE.MeshStandardMaterial({ color: '#3b1f10', roughness: 0.7 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#5c3d28', roughness: 0.68 });
    const leatherStrapMat = new THREE.MeshStandardMaterial({ color: '#452b1a', roughness: 0.65 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#b57b42', roughness: 0.78 });
    const goldMedallionMat = new THREE.MeshStandardMaterial({ color: '#d99e42', metalness: 0.35, roughness: 0.42 });
    const scleraMat = new THREE.MeshStandardMaterial({ color: '#fffbf2', roughness: 0.25 });
    const irisMat = new THREE.MeshStandardMaterial({ color: '#df911c', roughness: 0.2, metalness: 0.1 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#140c08', roughness: 0.1 });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const whiskerMat = new THREE.MeshStandardMaterial({ color: '#f7ebd2', roughness: 0.6 });

    const bodyH = 0.96;
    parts.baseY = bodyH;

    // Athletic Sculpted Lion Body (muscular shoulders, arched spine, tucked waist, cream belly)
    const chestTorso = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14), coatMat);
    chestTorso.scale.set(0.88, 0.94, 1.24);
    chestTorso.position.set(0, bodyH + 0.03, 0.22);
    chestTorso.castShadow = true;
    chestTorso.receiveShadow = true;
    bodyPivot.add(chestTorso);

    const hipTorso = new THREE.Mesh(new THREE.SphereGeometry(0.39, 16, 12), coatMat);
    hipTorso.scale.set(0.84, 0.90, 1.22);
    hipTorso.position.set(0, bodyH - 0.01, -0.34);
    hipTorso.castShadow = true;
    bodyPivot.add(hipTorso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 10), creamMat);
    belly.scale.set(0.76, 0.65, 1.65);
    belly.position.set(0, bodyH - 0.17, -0.02);
    bodyPivot.add(belly);

    // Cream chest bib (overlaid by sweeping chestnut mane bib on Male Lions)
    const chestBib = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), creamMat);
    chestBib.scale.set(0.82, 0.95, 0.88);
    chestBib.position.set(0, bodyH - 0.04, 0.56);
    chestBib.castShadow = true;
    bodyPivot.add(chestBib);

    // Head Pivot
    parts.headPivot.position.set(0, bodyH + 0.25, 0.72);
    bodyPivot.add(parts.headPivot);

    // Male Lion Sweeping Multi-Layered Chestnut-Auburn Mane + Forelock Crest + Chest Bib
    if (isMale) {
      const collarBack = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), maneDarkMat);
      collarBack.scale.set(1.06, 1.14, 0.96);
      collarBack.position.set(0, 0.06, 0.02);
      collarBack.castShadow = true;
      parts.headPivot.add(collarBack);

      // V-shaped flowing chest mane locks between front shoulders
      const chestMane = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.68, 10), maneMidMat);
      chestMane.scale.set(1.05, 1.0, 0.78);
      chestMane.rotation.x = Math.PI - 0.18;
      chestMane.position.set(0, -0.26, 0.12);
      chestMane.castShadow = true;
      parts.headPivot.add(chestMane);

      // Radial flame-like swept-back mane spikes framing the face
      const ringCount = 16;
      for (let i = 0; i < ringCount; i++) {
        const ang = (i / ringCount) * Math.PI * 2;
        const lockMat = i % 3 === 0 ? maneTipMat : i % 2 === 0 ? maneMidMat : maneDarkMat;
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 6), lockMat);
        const r = 0.36;
        lock.position.set(Math.sin(ang) * r, 0.12 + Math.cos(ang) * (r * 1.08), -0.02);
        lock.rotation.z = -ang;
        lock.rotation.x = -0.58; // Swept smoothly backward
        lock.castShadow = true;
        parts.headPivot.add(lock);
      }

      // Swept-up peaked forehead forelock tuft matching reference silhouette!
      for (let f = -2; f <= 2; f++) {
        const h = 0.38 - Math.abs(f) * 0.05;
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.095, h, 6), f === 0 ? maneTipMat : maneMidMat);
        tuft.position.set(f * 0.075, 0.46 - Math.abs(f) * 0.03, 0.14 - Math.abs(f) * 0.03);
        tuft.rotation.x = -0.45;
        tuft.rotation.z = -f * 0.16;
        tuft.castShadow = true;
        parts.headPivot.add(tuft);
      }
    }

    // Golden Lion Skull, Cheek Puffs & Sculpted Bridge of Nose
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), coatMat);
    head.scale.set(1.02, 0.96, 1.05);
    head.position.set(0, 0.15, 0.24);
    head.castShadow = true;
    parts.headPivot.add(head);

    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), coatMat);
      cheek.scale.set(1.05, 0.85, 0.95);
      cheek.position.set(s * 0.15, 0.06, 0.32);
      parts.headPivot.add(cheek);
    }

    const noseBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.26, 8), coatMat);
    noseBridge.rotation.x = 1.18;
    noseBridge.position.set(0, 0.15, 0.43);
    parts.headPivot.add(noseBridge);

    // Wide Cream-White Muzzle Pads & Fluffy Chin + Warm Smile Curve
    for (const s of [-1, 1]) {
      const muzPad = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), creamMat);
      muzPad.scale.set(1.05, 0.84, 1.08);
      muzPad.position.set(s * 0.072, 0.045, 0.47);
      parts.headPivot.add(muzPad);

      // Subtle delicate whiskers
      for (const wOff of [-0.02, 0.0, 0.02]) {
        const whisk = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.001, 0.2, 4), whiskerMat);
        whisk.rotation.z = s * (Math.PI * 0.46 + wOff * 3.5);
        whisk.rotation.y = s * -0.25;
        whisk.position.set(s * 0.16, 0.04 + wOff, 0.46);
        parts.headPivot.add(whisk);
      }
    }

    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), creamMat);
    chin.scale.set(1.02, 0.78, 1.05);
    chin.position.set(0, -0.045, 0.45);
    parts.headPivot.add(chin);

    // Gentle friendly smile arc
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.011, 6, 12, Math.PI * 0.82), browMat);
    smile.position.set(0, 0.032, 0.495);
    smile.rotation.z = Math.PI + Math.PI * 0.09;
    smile.rotation.x = 0.35;
    parts.headPivot.add(smile);

    // Reddish-Brown Triangular Nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.068, 4), noseMat);
    nose.rotation.x = Math.PI * 0.52;
    nose.rotation.z = Math.PI * 0.25;
    nose.scale.set(1.25, 0.9, 0.85);
    nose.position.set(0, 0.105, 0.565);
    parts.headPivot.add(nose);

    // Expressive Golden-Amber Eyes (sclera + amber iris + black pupil + catchlight glint) + Dark Eyebrows
    for (const s of [-1, 1]) {
      const eyeGrp = new THREE.Group();
      eyeGrp.position.set(s * 0.118, 0.195, 0.425);
      eyeGrp.rotation.y = s * 0.22;

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), scleraMat);
      sclera.scale.set(1.08, 0.96, 0.65);
      eyeGrp.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), irisMat);
      iris.scale.set(0.95, 1.0, 0.5);
      iris.position.set(0, 0, 0.022);
      eyeGrp.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6), pupilMat);
      pupil.scale.set(0.9, 1.05, 0.45);
      pupil.position.set(0, 0, 0.035);
      eyeGrp.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), glintMat);
      glint.position.set(s * 0.01, 0.014, 0.042);
      eyeGrp.add(glint);

      parts.headPivot.add(eyeGrp);
      parts.eyes.push(eyeGrp);

      // Thick expressive dark-brown arched eyebrow
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.085, 4, 6), browMat);
      brow.position.set(s * 0.12, 0.268, 0.425);
      brow.rotation.z = Math.PI * 0.5 - s * 0.22;
      brow.rotation.y = s * 0.2;
      parts.headPivot.add(brow);
    }

    // Rounded Ears with Peach-Beige Inner Concavity
    for (const s of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(s * 0.235, 0.375, 0.18);
      earPivot.rotation.z = s * -0.35;
      earPivot.rotation.y = s * 0.25;

      const outerEar = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), coatMat);
      outerEar.scale.set(1.0, 1.08, 0.46);
      earPivot.add(outerEar);

      const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 6), innerEarMat);
      innerEar.scale.set(0.95, 0.98, 0.32);
      innerEar.position.set(0, -0.005, 0.024);
      earPivot.add(innerEar);

      parts.headPivot.add(earPivot);
    }

    // 4 Muscular Legs + Rounded Cream 4-Toed Paws + Front Ankle Straps/Medallion (on Male)
    const legCoords = [
      { pos: [-0.22, bodyH - 0.18, 0.48], isFrontR: true, isFrontL: false },
      { pos: [0.22, bodyH - 0.18, 0.48], isFrontR: false, isFrontL: true },
      { pos: [-0.22, bodyH - 0.18, -0.52], isFrontR: false, isFrontL: false },
      { pos: [0.22, bodyH - 0.18, -0.52], isFrontR: false, isFrontL: false }
    ];
    const legLen = bodyH - 0.16;
    for (const lc of legCoords) {
      const [lx, ly, lz] = lc.pos;
      const leg = new THREE.Group();
      leg.position.set(lx, ly, lz);

      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.095, legLen, 10), legUpperMat);
      limb.position.y = -legLen * 0.5;
      limb.castShadow = true;
      limb.receiveShadow = true;
      leg.add(limb);

      // Broad Rounded Cream Paw + 4 Sculpted Toes
      const pawBase = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), creamMat);
      pawBase.scale.set(1.06, 0.58, 1.32);
      pawBase.position.set(0, -legLen + 0.055, 0.06);
      pawBase.castShadow = true;
      leg.add(pawBase);

      for (let t = 0; t < 4; t++) {
        const tx = (t - 1.5) * 0.052;
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), creamMat);
        toe.scale.set(0.82, 0.72, 1.25);
        toe.position.set(tx, -legLen + 0.038, 0.18 - Math.abs(t - 1.5) * 0.015);
        leg.add(toe);
      }

      if (isMale && lc.isFrontR) {
        // Right Front Ankle: Wrapped Dark-Brown Leather Bracer with criss-cross straps
        const wrapBase = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.112, 0.19, 10), leatherMat);
        wrapBase.position.set(0, -legLen + 0.22, 0.005);
        wrapBase.castShadow = true;
        leg.add(wrapBase);
        for (const [ry, tilt] of [[-0.05, 0.22], [0.0, -0.22], [0.05, 0.22]]) {
          const strap = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.016, 6, 12), leatherStrapMat);
          strap.rotation.x = Math.PI * 0.5 + tilt;
          strap.position.set(0, -legLen + 0.22 + ry, 0.005);
          leg.add(strap);
        }
      }

      if (isMale && lc.isFrontL) {
        // Left Front Ankle: Braided Rope Cord Bracelet + Golden Lion Medallion + Tassels
        for (const ry of [-0.025, 0.02]) {
          const cord = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 7, 14), ropeMat);
          cord.rotation.x = Math.PI * 0.5 + (ry > 0 ? 0.12 : -0.1);
          cord.position.set(0, -legLen + 0.19 + ry, 0.005);
          leg.add(cord);
        }
        // Golden Lion Medallion Charm on Front
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.022, 10), goldMedallionMat);
        coin.rotation.x = Math.PI * 0.5;
        coin.position.set(0, -legLen + 0.19, 0.122);
        leg.add(coin);
        const coinFace = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), coatMat);
        coinFace.scale.set(1, 1, 0.5);
        coinFace.position.set(0, -legLen + 0.19, 0.132);
        leg.add(coinFace);
        // Hanging Rope Tassels on Outer Ankle
        for (const tz of [-0.02, 0.03]) {
          const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.14, 5), ropeMat);
          tassel.position.set(0.125, -legLen + 0.13, tz);
          tassel.rotation.z = 0.35;
          leg.add(tassel);
        }
      }

      bodyPivot.add(leg);
      parts.legs.push(leg);
    }

    // Graceful S-Curved Lion Tail with Chestnut-Auburn Flame Tuft
    parts.tailPivot.position.set(0, bodyH + 0.05, -0.76);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.26, -0.28),
      new THREE.Vector3(0, -0.34, -0.62),
      new THREE.Vector3(0, -0.14, -0.90)
    ]);
    const tailStem = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.038, 7, false), coatMat);
    tailStem.castShadow = true;
    parts.tailPivot.add(tailStem);

    const tuftGrp = new THREE.Group();
    tuftGrp.position.set(0, -0.12, -0.92);
    tuftGrp.rotation.x = -0.9;
    const tuftMain = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.28, 7), maneMidMat);
    tuftMain.position.y = 0.1;
    tuftMain.castShadow = true;
    tuftGrp.add(tuftMain);
    const tuftTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), maneTipMat);
    tuftTip.position.set(0, 0.22, -0.02);
    tuftTip.rotation.x = -0.2;
    tuftGrp.add(tuftTip);
    parts.tailPivot.add(tuftGrp);

    bodyPivot.add(parts.tailPivot);
    root.scale.setScalar((isMale ? 1.05 : 0.92) * (1.0 + (variant % 3) * 0.03));
  } else if (speciesId === 'tiger') {
    const coatMat = new THREE.MeshStandardMaterial({ map: textures.tigerCoat, roughness: 0.72 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#efe3cd', roughness: 0.85 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#2b1f1b', roughness: 0.6 });

    const bodyH = 0.98;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), coatMat);
    torso.scale.set(0.86, 0.88, 1.72);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 12), coatMat);
    chest.position.set(0, bodyH + 0.06, 0.52);
    chest.castShadow = true;
    bodyPivot.add(chest);

    parts.headPivot.position.set(0, bodyH + 0.2, 0.78);
    bodyPivot.add(parts.headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), coatMat);
    head.scale.set(0.98, 0.92, 1.08);
    head.position.set(0, 0.16, 0.24);
    head.castShadow = true;
    parts.headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bellyMat);
    muzzle.scale.set(1.05, 0.78, 1.1);
    muzzle.position.set(0, 0.08, 0.45);
    parts.headPivot.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), noseMat);
    nose.position.set(0, 0.13, 0.58);
    parts.headPivot.add(nose);

    addEyes(parts.headPivot, 0.14, 0.22, 0.42, 0.032);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), coatMat);
      ear.scale.set(1, 1, 0.45);
      ear.position.set(s * 0.2, 0.38, 0.16);
      parts.headPivot.add(ear);
    }

    const legCoords = [
      [-0.22, bodyH - 0.18, 0.52],
      [0.22, bodyH - 0.18, 0.52],
      [-0.22, bodyH - 0.18, -0.54],
      [0.22, bodyH - 0.18, -0.54]
    ];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.11, 0.085, bodyH - 0.16, coatMat, coatMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      parts.legs.push(leg);
    }

    parts.tailPivot.position.set(0, bodyH + 0.05, -0.78);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.92, 6), coatMat);
    tail.position.set(0, -0.32, -0.24);
    tail.rotation.x = 0.65;
    parts.tailPivot.add(tail);
    bodyPivot.add(parts.tailPivot);
    root.scale.setScalar(1.08 * (isMale ? 1.05 : 0.92));
  } else if (speciesId === 'rhino') {
    const rhinoMat = new THREE.MeshStandardMaterial({ map: textures.elephantHide, color: '#78746d', roughness: 0.9 });
    const hornMat = new THREE.MeshStandardMaterial({ color: '#d8cfb8', roughness: 0.55 });
    const bodyH = 1.25;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), rhinoMat);
    torso.scale.set(0.9, 0.92, 1.5);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    parts.headPivot.position.set(0, bodyH + 0.05, 1.05);
    bodyPivot.add(parts.headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), rhinoMat);
    head.scale.set(0.85, 0.85, 1.38);
    head.position.set(0, 0, 0.25);
    head.castShadow = true;
    parts.headPivot.add(head);

    const horn1 = new THREE.Mesh(new THREE.ConeGeometry(isMale ? 0.12 : 0.095, isMale ? 0.65 : 0.45, 8), hornMat);
    horn1.position.set(0, 0.35, 0.68);
    horn1.rotation.x = 0.25;
    parts.headPivot.add(horn1);

    const legCoords = [[-0.42, bodyH - 0.3, 0.65], [0.42, bodyH - 0.3, 0.65], [-0.42, bodyH - 0.3, -0.65], [0.42, bodyH - 0.3, -0.65]];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.2, 0.17, bodyH - 0.28, rhinoMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      parts.legs.push(leg);
    }
    bodyPivot.add(parts.tailPivot);
    root.scale.setScalar(isMale ? 1.05 : 0.93);
  } else if (speciesId === 'bear') {
    const bearMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.92 });
    const muzzleMat = new THREE.MeshStandardMaterial({ color: '#8f6746', roughness: 0.85 });
    const bodyH = 1.02;
    parts.baseY = bodyH;

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), bearMat);
    torso.scale.set(0.95, 0.94, 1.48);
    torso.position.y = bodyH;
    torso.castShadow = true;
    bodyPivot.add(torso);

    parts.headPivot.position.set(0, bodyH + 0.16, 0.85);
    bodyPivot.add(parts.headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), bearMat);
    head.castShadow = true;
    parts.headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), muzzleMat);
    muzzle.position.set(0, -0.06, 0.32);
    parts.headPivot.add(muzzle);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), bearMat);
      ear.position.set(s * 0.24, 0.28, 0);
      parts.headPivot.add(ear);
    }

    const legCoords = [[-0.36, bodyH - 0.24, 0.55], [0.36, bodyH - 0.24, 0.55], [-0.36, bodyH - 0.24, -0.55], [0.36, bodyH - 0.24, -0.55]];
    for (const [lx, ly, lz] of legCoords) {
      const leg = makeLeg(0.18, 0.15, bodyH - 0.22, bearMat);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      parts.legs.push(leg);
    }
    bodyPivot.add(parts.tailPivot);
    root.scale.setScalar(isMale ? 1.06 : 0.92);
  } else {
    buildExtraAnimalModel(speciesId, textures, variant, parts, { makeLeg, addEyes, gender });
  }

  return parts;
}
