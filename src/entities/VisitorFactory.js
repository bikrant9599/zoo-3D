import * as THREE from 'three';

const SKIN_TONES = ['#f1cbb2', '#e4b391', '#d69c72', '#c08256', '#9b623d', '#75472c', '#583420'];
const HAIR_COLORS = ['#141210', '#231a14', '#3b281c', '#5e3d26', '#855a36', '#b3894c', '#b95c34', '#9aa0a8'];
const MALE_TOPS = [
  '#2c4a6b', '#385e46', '#7b3430', '#4a4e57', '#d8dce0', '#8b6a3e',
  '#26323d', '#58446c', '#1f5e63', '#8c5332', '#647054', '#b8ab93',
  '#3c4f76', '#6b2d3c', '#2e4f47', '#9e825e'
];
const FEMALE_TOPS = [
  '#b84a5a', '#2e7573', '#d49a3a', '#e8e4dc', '#5d4b7a', '#3f6e52',
  '#c46642', '#355c82', '#8f2d48', '#1e6b6b', '#b56e7a', '#6b7d42',
  '#a64d36', '#4a5480', '#c9935b', '#6d4b5e'
];
const CHILD_TOPS = [
  '#d9534f', '#2e86c1', '#3b9c64', '#e6a832', '#8854b8',
  '#e06e7a', '#389894', '#db7c39', '#4f6ec4', '#6ea847'
];
const DUPATTA_COLORS = ['#d99b38', '#c85a68', '#2f8a7c', '#e8dfd1', '#9c4a6e', '#4d7ea8'];
const PANTS_COLORS = ['#263345', '#36393f', '#5b5245', '#787e85', '#1d2228', '#425263', '#6e6456', '#2e3d36'];
const SHOE_COLORS = ['#1f2124', '#523828', '#dcd8cf', '#34414e', '#6d5440'];

function createSkinTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 64, 64);

  // Subtle vertical warmth gradient (softer jaw shadow, warm sunlit forehead)
  const vg = ctx.createLinearGradient(0, 0, 0, 64);
  vg.addColorStop(0.0, 'rgba(255, 240, 224, 0.14)');
  vg.addColorStop(0.55, 'rgba(255, 225, 200, 0.0)');
  vg.addColorStop(1.0, 'rgba(42, 22, 12, 0.16)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 64, 64);

  // Soft subtle cheek blush mottling (adds life up close without looking painted)
  for (const cx of [20, 44]) {
    const cg = ctx.createRadialGradient(cx, 34, 1, cx, 34, 11);
    cg.addColorStop(0, 'rgba(195, 76, 68, 0.16)');
    cg.addColorStop(1, 'rgba(195, 76, 68, 0.0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, 64, 64);
  }

  // Fine skin pore micro-grain
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = (i & 1) === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(30,15,5,0.045)';
    ctx.fillRect((i * 29) % 64, (i * 47) % 64, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSculptedHandGeo() {
  // Compact merged palm + thumb + grouped fingers silhouette (1 draw call per hand!)
  const parts = [];
  const palm = new THREE.BoxGeometry(0.022, 0.048, 0.038);
  palm.translate(0, -0.012, 0);
  parts.push(palm);

  const fingers = new THREE.BoxGeometry(0.018, 0.042, 0.032);
  fingers.translate(0, -0.052, 0.004);
  fingers.rotateX(0.14);
  parts.push(fingers);

  const thumb = new THREE.BoxGeometry(0.014, 0.03, 0.014);
  thumb.rotateX(-0.55);
  thumb.translate(0, -0.014, 0.024);
  parts.push(thumb);

  let total = 0;
  const ni = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of ni) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  let off = 0;
  for (const g of ni) {
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    off += g.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return merged;
}

function createFabricTexture(baseHex, pattern = 'weave') {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 64, 64);

  if (pattern === 'plaid') {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 64; i += 16) {
      ctx.fillRect(i, 0, 4, 64);
      ctx.fillRect(0, i, 64, 4);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let i = 8; i < 64; i += 16) {
      ctx.fillRect(i, 0, 2, 64);
      ctx.fillRect(0, i, 64, 2);
    }
  } else if (pattern === 'stripe') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let y = 0; y < 64; y += 8) {
      ctx.fillRect(0, y, 64, 2);
    }
  } else {
    // Subtle woven cotton / denim grain
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(Math.random() * 64, Math.random() * 64, 2, 1);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(8, 14, 10, 0.58)');
  g.addColorStop(0.55, 'rgba(8, 14, 10, 0.26)');
  g.addColorStop(1, 'rgba(8, 14, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLatheProfile(points, radialSegs = 12) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

export class VisitorFactory {
  constructor() {
    this.fabricCache = new Map();
    this.solidCache = new Map();
    this.skinCache = new Map();
    // Pre-build refined anatomical human geometries (shared across all NPCs for locked 60 FPS!)
    this.headGeo = new THREE.SphereGeometry(0.118, 12, 10);
    this.headGeo.scale(0.86, 1.06, 0.95);
    this.jawGeo = new THREE.SphereGeometry(0.072, 8, 6);
    this.jawGeo.scale(0.92, 0.72, 0.98);
    this.pelvisGeo = new THREE.SphereGeometry(0.16, 8, 6);
    this.pelvisGeo.scale(1.04, 0.72, 0.76);
    this.skirtGeo = new THREE.CylinderGeometry(0.148, 0.23, 0.34, 10);
    this.kurtiHemGeo = new THREE.CylinderGeometry(0.15, 0.205, 0.26, 10);
    this.dupattaGeo = new THREE.BoxGeometry(0.085, 0.44, 0.028);
    this.lapelGeo = new THREE.BoxGeometry(0.052, 0.34, 0.026);
    this.collarGeo = new THREE.TorusGeometry(0.064, 0.016, 5, 10);
    this.collarGeo.rotateX(Math.PI / 2);
    this.packGeo = new THREE.BoxGeometry(0.24, 0.34, 0.13);
    this.bagGeo = new THREE.BoxGeometry(0.08, 0.18, 0.22);
    this.browGeo = new THREE.BoxGeometry(0.032, 0.007, 0.01);
    this.mouthGeo = new THREE.BoxGeometry(0.044, 0.009, 0.012);
    this.beardGeo = new THREE.SphereGeometry(0.068, 7, 5, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.42);
    this.beardGeo.scale(0.96, 0.9, 0.92);
    this.mustacheGeo = new THREE.BoxGeometry(0.052, 0.012, 0.014);
    this.bridgeGeo = new THREE.BoxGeometry(0.112, 0.014, 0.016);
    this.lensRimGeo = new THREE.TorusGeometry(0.022, 0.0038, 4, 10);
    this.eyelidGeo = new THREE.SphereGeometry(0.019, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.watchGeo = new THREE.CylinderGeometry(0.029, 0.029, 0.018, 8);
    this.braidGeo = new THREE.CylinderGeometry(0.028, 0.018, 0.26, 6);
    this.capDomeGeo = new THREE.SphereGeometry(0.118, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.56);
    this.capBrimGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.014, 9, 1, false, -0.9, 1.8);
    this.hatBrimGeo = new THREE.CylinderGeometry(0.21, 0.22, 0.022, 10);
    this.hatCrownGeo = new THREE.CylinderGeometry(0.105, 0.115, 0.095, 9);
    this.hairCapGeo = new THREE.SphereGeometry(0.116, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.62);
    this.hairCapGeo.scale(0.92, 1.04, 0.98);
    this.bunGeo = new THREE.SphereGeometry(0.062, 8, 6);
    this.backHairGeo = new THREE.CylinderGeometry(0.105, 0.118, 0.19, 8);
    this.backHairGeo.scale(0.9, 1, 0.65);
    this.shoulderCapGeo = new THREE.SphereGeometry(0.052, 7, 5);
    this.shoulderCapGeo.scale(0.95, 1.0, 0.92);
    this.handGeo = createSculptedHandGeo();
    this.carryBagGeo = new THREE.BoxGeometry(0.14, 0.19, 0.09);
    this.cupBodyGeo = new THREE.CylinderGeometry(0.038, 0.028, 0.12, 6);
    this.cupLidGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.018, 6);
    this.coneGeo = new THREE.ConeGeometry(0.032, 0.11, 5);
    this.coneGeo.rotateX(Math.PI);
    this.scoopGeo = new THREE.SphereGeometry(0.038, 5, 4);
    this.snackGeo = new THREE.BoxGeometry(0.09, 0.12, 0.07);

    this.neckGeo = createLatheProfile([
      [0.058, 0.0],
      [0.050, 0.05],
      [0.048, 0.105]
    ], 7);

    // Sculpted anatomical torso (hips -> waist -> ribcage -> tapered shoulder slope)
    this.torsoGeo = createLatheProfile([
      [0.001, 0.0],
      [0.145, 0.015],
      [0.132, 0.11],
      [0.158, 0.25],
      [0.184, 0.37],
      [0.172, 0.43],
      [0.115, 0.47],
      [0.056, 0.485],
      [0.001, 0.488]
    ], 9);

    // Safari vest silhouette wrapping smoothly over torso
    this.vestGeo = createLatheProfile([
      [0.001, -0.01],
      [0.162, 0.01],
      [0.152, 0.12],
      [0.178, 0.26],
      [0.200, 0.38],
      [0.182, 0.44],
      [0.118, 0.468],
      [0.088, 0.472]
    ], 9);

    // Sculpted limbs (origin at top pivot, extending downward along -Y)
    this.upperArmGeo = createLatheProfile([
      [0.001, 0.032],
      [0.048, 0.018],
      [0.051, -0.03],
      [0.044, -0.14],
      [0.037, -0.265],
      [0.001, -0.275]
    ], 7);

    this.foreArmGeo = createLatheProfile([
      [0.001, 0.018],
      [0.037, 0.0],
      [0.040, -0.055],
      [0.032, -0.16],
      [0.025, -0.248],
      [0.001, -0.255]
    ], 7);

    this.thighGeo = createLatheProfile([
      [0.001, 0.03],
      [0.072, 0.0],
      [0.074, -0.07],
      [0.064, -0.23],
      [0.051, -0.405],
      [0.001, -0.415]
    ], 7);

    this.shinGeo = createLatheProfile([
      [0.001, 0.02],
      [0.050, 0.0],
      [0.055, -0.10],
      [0.047, -0.21],
      [0.035, -0.385],
      [0.001, -0.395]
    ], 7);

    // Rounded shoe & sole
    this.shoeGeo = new THREE.CapsuleGeometry(0.041, 0.095, 3, 6);
    this.shoeGeo.rotateX(Math.PI / 2);
    this.shoeGeo.scale(1.02, 0.72, 1.0);

    this.soleGeo = new THREE.CapsuleGeometry(0.043, 0.098, 2, 6);
    this.soleGeo.rotateX(Math.PI / 2);
    this.soleGeo.scale(1.04, 0.25, 1.02);

    this.earGeo = new THREE.SphereGeometry(0.02, 5, 4);
    this.earGeo.scale(0.55, 1.25, 0.75);

    this.contactShadowGeo = new THREE.CircleGeometry(0.25, 10);
    this.contactShadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    this.eyeScleraGeo = new THREE.SphereGeometry(0.017, 5, 4);
    this.eyeIrisGeo = new THREE.SphereGeometry(0.011, 5, 4);
    this.noseGeo = new THREE.ConeGeometry(0.016, 0.042, 4);
    this.phoneGeo = new THREE.BoxGeometry(0.055, 0.105, 0.01);
    this.phoneScreenGeo = new THREE.PlaneGeometry(0.046, 0.09);
    this.camBodyGeo = new THREE.BoxGeometry(0.11, 0.075, 0.055);
    this.camLensGeo = new THREE.CylinderGeometry(0.026, 0.028, 0.045, 10);
    this.flashGeo = new THREE.SphereGeometry(0.14, 6, 6);
  }

  getFabricMat(hex, pattern, roughness = 0.82) {
    const key = `${hex}_${pattern}`;
    if (!this.fabricCache.has(key)) {
      const tex = createFabricTexture(hex, pattern);
      this.fabricCache.set(
        key,
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness,
          metalness: 0.03
        })
      );
    }
    return this.fabricCache.get(key);
  }

  getSkinMat(hex) {
    if (!this.skinCache.has(hex)) {
      const tex = createSkinTexture(hex);
      this.skinCache.set(
        hex,
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.58,
          metalness: 0.02
        })
      );
    }
    return this.skinCache.get(hex);
  }

  getSolidMat(color, roughness = 0.7, metalness = 0.03) {
    const key = `${color}_${roughness}_${metalness}`;
    if (!this.solidCache.has(key)) {
      this.solidCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    }
    return this.solidCache.get(key);
  }

  createHuman(seedIdx, { castFullShadows = seedIdx <= 28 } = {}) {
    // Determine demographic: ~30% Female, ~40% Male, ~30% Child (boy/girl)
    const mod = seedIdx % 10;
    const isChild = mod === 1 || mod === 5 || mod === 8;
    const gender = isChild ? (seedIdx % 2 === 0 ? 'boy' : 'girl') : (mod === 2 || mod === 4 || mod === 7 || mod === 9 ? 'female' : 'male');
    const isSenior = !isChild && seedIdx % 7 === 0;

    // Body build & height diversity
    const buildWidth = isChild ? 0.92 : gender === 'female' ? 0.88 + (seedIdx % 3) * 0.06 : 0.96 + (seedIdx % 4) * 0.07;
    const heightScale = isChild
      ? 0.67 + (seedIdx % 4) * 0.025
      : gender === 'female'
        ? 0.93 + (seedIdx % 4) * 0.025
        : 0.99 + (seedIdx % 5) * 0.025;

    const skinHex = SKIN_TONES[(seedIdx * 3) % SKIN_TONES.length];
    const hairHex = isSenior ? '#c8ccd2' : HAIR_COLORS[(seedIdx * 5) % HAIR_COLORS.length];
    const topPalette = isChild ? CHILD_TOPS : gender === 'female' ? FEMALE_TOPS : MALE_TOPS;
    const topHex = topPalette[(seedIdx * 11) % topPalette.length];
    const pantsHex = PANTS_COLORS[(seedIdx * 13) % PANTS_COLORS.length];
    const shoeHex = SHOE_COLORS[(seedIdx * 7) % SHOE_COLORS.length];
    const pattern = seedIdx % 5 === 0 ? 'plaid' : seedIdx % 4 === 1 ? 'stripe' : 'weave';

    const skinMat = this.getSkinMat(skinHex);
    const topMat = this.getFabricMat(topHex, pattern, 0.84);
    const pantsMat = this.getFabricMat(pantsHex, 'weave', 0.88);
    const hairMat = this.getSolidMat(hairHex, 0.86, 0.02);
    const shoeMat = this.getSolidMat(shoeHex, 0.72, 0.04);
    const soleMat = this.getSolidMat('#e6e4de', 0.9, 0.02);

    const root = new THREE.Group();

    // Soft ground contact shadow disc anchoring feet onto paths & grass
    const contactShadow = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    contactShadow.position.y = 0.014;
    root.add(contactShadow);

    const pelvisPivot = new THREE.Group();
    // Leg length = thigh(0.41) + shin(0.39) + ankle/shoe/sole(0.095) -> hipHeight 0.905 keeps soles crisp ON TOP of pavement!
    const hipHeight = 0.905;
    pelvisPivot.position.y = hipHeight;
    root.add(pelvisPivot);

    // Pelvis / Hips
    const hipScale = (gender === 'female' ? 1.01 : 0.94) * buildWidth;
    const pelvis = new THREE.Mesh(this.pelvisGeo, pantsMat);
    pelvis.scale.set(hipScale, buildWidth, buildWidth);
    pelvis.castShadow = castFullShadows;
    pelvisPivot.add(pelvis);

    // Natural Indian & International clothing variety: Skirt, Kurti/Tunic, Dupatta Scarf, Open Jacket, Shorts!
    const wearsSkirt = (gender === 'female' || gender === 'girl') && seedIdx % 4 === 0;
    const wearsKurti = gender === 'female' && !wearsSkirt && seedIdx % 3 === 1;
    const wearsDupatta = wearsKurti && seedIdx % 2 === 0;
    const wearsJacket = !isChild && gender === 'male' && seedIdx % 4 === 2;
    const wearsShorts = (isChild || (gender === 'male' && seedIdx % 5 === 3)) && !wearsSkirt;
    if (wearsSkirt) {
      const skirt = new THREE.Mesh(this.skirtGeo, this.getFabricMat(topHex, 'weave', 0.84));
      skirt.scale.set(buildWidth, 1, buildWidth);
      skirt.position.y = -0.14;
      skirt.castShadow = castFullShadows;
      pelvisPivot.add(skirt);
    } else if (wearsKurti) {
      const hem = new THREE.Mesh(this.kurtiHemGeo, topMat);
      hem.scale.set(buildWidth * 1.02, 1, buildWidth * 0.88);
      hem.position.y = -0.07;
      hem.castShadow = castFullShadows;
      pelvisPivot.add(hem);
    }

    // Spine & Sculpted Upper Torso
    const spinePivot = new THREE.Group();
    spinePivot.position.y = 0.04;
    pelvisPivot.add(spinePivot);

    const shoulderW = (gender === 'female' ? 0.18 : 0.205) * buildWidth;
    const torsoScaleX = (gender === 'female' ? 0.94 : 1.08) * buildWidth;
    const torsoMesh = new THREE.Mesh(this.torsoGeo, topMat);
    torsoMesh.scale.set(torsoScaleX, 1.0, 0.72 * buildWidth);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = castFullShadows;
    spinePivot.add(torsoMesh);

    // Subtle fitted shirt collar + optional open casual jacket lapels OR draped dupatta scarf
    const collar = new THREE.Mesh(this.collarGeo, topMat);
    collar.position.y = 0.468;
    spinePivot.add(collar);

    if (wearsJacket) {
      const jMat = this.getFabricMat(PANTS_COLORS[(seedIdx * 5 + 1) % PANTS_COLORS.length], 'weave', 0.84);
      for (const ls of [-1, 1]) {
        const lapel = new THREE.Mesh(this.lapelGeo, jMat);
        lapel.position.set(ls * 0.088 * torsoScaleX, 0.25, 0.118 * buildWidth);
        lapel.rotation.z = ls * -0.08;
        spinePivot.add(lapel);
      }
    } else if (wearsDupatta) {
      const dMat = this.getFabricMat(DUPATTA_COLORS[seedIdx % DUPATTA_COLORS.length], 'stripe', 0.78);
      const drapeF = new THREE.Mesh(this.dupattaGeo, dMat);
      drapeF.position.set(0.095 * torsoScaleX, 0.24, 0.116 * buildWidth);
      drapeF.rotation.z = 0.18;
      spinePivot.add(drapeF);
      const drapeB = new THREE.Mesh(this.dupattaGeo, dMat);
      drapeB.position.set(-0.085 * torsoScaleX, 0.23, -0.115 * buildWidth);
      drapeB.rotation.z = -0.14;
      spinePivot.add(drapeB);
    }

    // Accessories: Backpack OR Crossbody Handbag
    if (seedIdx % 4 === 0) {
      const pack = new THREE.Mesh(this.packGeo, this.getFabricMat('#2c4454', 'weave', 0.85));
      pack.position.set(0, 0.26, -0.15);
      pack.castShadow = castFullShadows;
      spinePivot.add(pack);
    } else if (gender === 'female' && seedIdx % 2 === 0) {
      const bag = new THREE.Mesh(this.bagGeo, this.getSolidMat('#6b3e26', 0.65, 0.03));
      bag.position.set(-shoulderW - 0.03, 0.02, 0.02);
      bag.castShadow = castFullShadows;
      spinePivot.add(bag);
    }

    // Neck & Head
    const neckPivot = new THREE.Group();
    neckPivot.position.y = 0.48;
    spinePivot.add(neckPivot);

    const neck = new THREE.Mesh(this.neckGeo, skinMat);
    neck.position.y = -0.005;
    neckPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.y = 0.105;
    neckPivot.add(headPivot);

    const headMesh = new THREE.Mesh(this.headGeo, skinMat);
    headMesh.position.y = 0.08;
    headMesh.castShadow = castFullShadows;
    headPivot.add(headMesh);

    // Subtle contoured chin & jawline for realistic facial profile
    const jawMesh = new THREE.Mesh(this.jawGeo, skinMat);
    jawMesh.position.set(0, 0.015, 0.032);
    headPivot.add(jawMesh);

    // Ears & Facial features (cached geometries + cached materials)
    const nose = new THREE.Mesh(this.noseGeo, skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.072, 0.112);
    headPivot.add(nose);

    const scleraMat = this.getSolidMat('#f6f6f6', 0.2, 0.0);
    const irisMat = this.getSolidMat('#241a14', 0.15, 0.0);
    const browMat = this.getSolidMat(hairHex, 0.85, 0.0);
    const brows = [];
    const eyelids = [];

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(this.earGeo, skinMat);
      ear.position.set(s * 0.101, 0.078, -0.005);
      headPivot.add(ear);

      const sclera = new THREE.Mesh(this.eyeScleraGeo, scleraMat);
      sclera.position.set(s * 0.038, 0.095, 0.098);
      headPivot.add(sclera);

      const iris = new THREE.Mesh(this.eyeIrisGeo, irisMat);
      iris.position.set(s * 0.038, 0.095, 0.108);
      headPivot.add(iris);

      // Blinking upper eyelid matching individual skin tone
      const eyelid = new THREE.Mesh(this.eyelidGeo, skinMat);
      eyelid.position.set(s * 0.038, 0.097, 0.099);
      eyelid.rotation.x = -Math.PI * 0.48; // Open by default, rotates forward during blink!
      headPivot.add(eyelid);
      eyelids.push(eyelid);

      const brow = new THREE.Mesh(this.browGeo, browMat);
      brow.position.set(s * 0.038, 0.118, 0.105);
      brow.rotation.z = s * ((seedIdx % 3) - 1) * 0.06;
      headPivot.add(brow);
      brows.push(brow);
    }

    // Subtle expressive mouth (scales & curves slightly when smiling/talking/happy)
    const mouth = new THREE.Mesh(this.mouthGeo, this.getSolidMat('#9c524b', 0.6, 0.0));
    mouth.position.set(0, 0.042, 0.108);
    headPivot.add(mouth);

    // Subtle facial hair (mustache or trimmed beard) for some adult men
    if (gender === 'male' && !isChild && seedIdx % 3 === 1) {
      const must = new THREE.Mesh(this.mustacheGeo, hairMat);
      must.position.set(0, 0.056, 0.111);
      headPivot.add(must);
      if (seedIdx % 6 === 1) {
        const beard = new THREE.Mesh(this.beardGeo, hairMat);
        beard.position.set(0, 0.03, 0.04);
        headPivot.add(beard);
      }
    }

    // Realistic framed eyeglasses on some visitors
    if (!isChild && seedIdx % 6 === 0) {
      const frameMat = this.getSolidMat('#20262c', 0.25, 0.65);
      const bridge = new THREE.Mesh(this.bridgeGeo, frameMat);
      bridge.position.set(0, 0.096, 0.116);
      headPivot.add(bridge);
      for (const s of [-1, 1]) {
        const rim = new THREE.Mesh(this.lensRimGeo, frameMat);
        rim.position.set(s * 0.038, 0.096, 0.116);
        headPivot.add(rim);
      }
    }

    // Realistic Hairstyles & Hats
    this.addHairAndHat(headPivot, hairMat, { isChild, gender, seedIdx, topHex, castFullShadows });

    // Articulated Arms (Shoulder -> Upper Arm -> Elbow/Forearm -> Hand + Phone/Camera)
    const armOffsetX = shoulderW * 0.94;
    const armL = this.buildArm(-1, armOffsetX, topMat, skinMat, isChild, castFullShadows);
    const armR = this.buildArm(1, armOffsetX, topMat, skinMat, isChild, castFullShadows);
    spinePivot.add(armL.shoulderPivot, armR.shoulderPivot);

    // Handheld Smartphone (left hand) & Compact Camera (right hand)
    const phone = new THREE.Mesh(this.phoneGeo, this.getSolidMat('#1c1f24', 0.3, 0.6));
    phone.position.set(0, -0.05, 0.025);
    phone.visible = false;
    armL.hand.add(phone);

    if (!this.phoneScreenMat) {
      this.phoneScreenMat = new THREE.MeshBasicMaterial({ color: '#9ed8ff' });
    }
    const screen = new THREE.Mesh(this.phoneScreenGeo, this.phoneScreenMat);
    screen.position.set(0, 0, 0.006);
    phone.add(screen);

    const camGrp = new THREE.Group();
    const camBody = new THREE.Mesh(this.camBodyGeo, this.getSolidMat('#1c1e22', 0.35, 0.55));
    camGrp.add(camBody);
    const camLens = new THREE.Mesh(this.camLensGeo, this.getSolidMat('#111315', 0.2, 0.8));
    camLens.rotation.x = Math.PI / 2;
    camLens.position.set(0, 0, 0.042);
    camGrp.add(camLens);
    const flashMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 });
    const flashMesh = new THREE.Mesh(this.flashGeo, flashMat);
    flashMesh.position.set(0.03, 0.03, 0.07);
    camGrp.add(flashMesh);
    camGrp.position.set(0, -0.055, 0.035);
    camGrp.visible = false;
    armR.hand.add(camGrp);

    // Carried Shop Purchases (Shopping Bag, Coffee/Juice Cup, Ice Cream Cone, Snack Box)
    const carryBag = new THREE.Mesh(this.carryBagGeo, this.getSolidMat('#d4a359', 0.8, 0.0));
    carryBag.position.set(0, -0.14, 0.02);
    carryBag.visible = false;
    armR.hand.add(carryBag);

    const carryCup = new THREE.Group();
    const cupBody = new THREE.Mesh(this.cupBodyGeo, this.getSolidMat('#f4efe6', 0.55, 0.0));
    const cupLid = new THREE.Mesh(this.cupLidGeo, this.getSolidMat('#2b2d42', 0.4, 0.0));
    cupLid.position.y = 0.068;
    carryCup.add(cupBody, cupLid);
    carryCup.position.set(0, -0.04, 0.04);
    carryCup.visible = false;
    armR.hand.add(carryCup);

    const carryCone = new THREE.Group();
    const cone = new THREE.Mesh(this.coneGeo, this.getSolidMat('#d49a57', 0.85, 0.0));
    const scoop = new THREE.Mesh(this.scoopGeo, this.getSolidMat('#ff8fab', 0.45, 0.0));
    scoop.position.y = 0.055;
    carryCone.add(cone, scoop);
    carryCone.position.set(0, -0.03, 0.045);
    carryCone.visible = false;
    armR.hand.add(carryCone);

    const carrySnack = new THREE.Mesh(this.snackGeo, this.getSolidMat('#e63946', 0.6, 0.0));
    carrySnack.position.set(0, -0.04, 0.04);
    carrySnack.visible = false;
    armR.hand.add(carrySnack);

    // Articulated Legs (Hip -> Thigh -> Knee/Shin -> Foot/Shoe)
    const hipOffsetX = 0.095 * buildWidth;
    const bareLowerLeg = wearsSkirt || wearsShorts;
    const legL = this.buildLeg(-1, hipOffsetX, pantsMat, skinMat, shoeMat, soleMat, bareLowerLeg, castFullShadows);
    const legR = this.buildLeg(1, hipOffsetX, pantsMat, skinMat, shoeMat, soleMat, bareLowerLeg, castFullShadows);
    pelvisPivot.add(legL.hipPivot, legR.hipPivot);

    // Subtle wristwatch on left wrist for some adults
    if (!isChild && seedIdx % 3 === 0) {
      const watch = new THREE.Mesh(this.watchGeo, this.getSolidMat('#2d3138', 0.35, 0.6));
      watch.position.set(0, -0.225, 0);
      armL.elbowPivot.add(watch);
    }

    root.scale.setScalar(heightScale);

    return {
      root,
      torsoMesh,
      headMesh,
      pelvisPivot,
      spinePivot,
      neckPivot,
      headPivot,
      armL,
      armR,
      legL,
      legR,
      phone,
      camGrp,
      flashMesh,
      flashMat,
      carryBag,
      carryCup,
      carryCone,
      carrySnack,
      mouth,
      brows,
      eyelids,
      hipHeight,
      heightScale,
      isChild,
      gender
    };
  }

  addHairAndHat(headPivot, hairMat, { isChild, gender, seedIdx, topHex, castFullShadows = true }) {
    if (isChild && seedIdx % 2 === 1) {
      // Baseball Cap for kids
      const capMat = this.getSolidMat(topHex, 0.78, 0.02);
      const dome = new THREE.Mesh(this.capDomeGeo, capMat);
      dome.position.y = 0.115;
      headPivot.add(dome);
      const brim = new THREE.Mesh(this.capBrimGeo, capMat);
      brim.position.set(0, 0.125, 0.038);
      headPivot.add(brim);
      return;
    }

    if (!isChild && seedIdx % 8 === 3) {
      // Safari / Sun Hat
      const hatMat = this.getSolidMat('#cbb182', 0.85, 0.02);
      const brim = new THREE.Mesh(this.hatBrimGeo, hatMat);
      brim.position.y = 0.15;
      headPivot.add(brim);
      const crown = new THREE.Mesh(this.hatCrownGeo, hatMat);
      crown.position.y = 0.19;
      headPivot.add(crown);
      return;
    }

    // Hair base cap
    const hairCap = new THREE.Mesh(this.hairCapGeo, hairMat);
    hairCap.position.set(0, 0.092, -0.006);
    hairCap.castShadow = castFullShadows;
    headPivot.add(hairCap);

    if (gender === 'female' || gender === 'girl') {
      if (seedIdx % 3 === 0) {
        // High Ponytail / Bun
        const bun = new THREE.Mesh(this.bunGeo, hairMat);
        bun.position.set(0, 0.145, -0.115);
        bun.castShadow = castFullShadows;
        headPivot.add(bun);
      } else if (seedIdx % 3 === 1) {
        // Classic braided plait down back
        const braid = new THREE.Mesh(this.braidGeo, hairMat);
        braid.position.set(0, -0.025, -0.102);
        braid.rotation.x = 0.12;
        braid.castShadow = castFullShadows;
        headPivot.add(braid);
      } else {
        // Shoulder-framing hair
        const backHair = new THREE.Mesh(this.backHairGeo, hairMat);
        backHair.position.set(0, 0.02, -0.055);
        backHair.castShadow = castFullShadows;
        headPivot.add(backHair);
      }
    }
  }

  buildArm(side, offsetX, sleeveMat, skinMat, isChild, castFullShadows = true) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(offsetX * side, 0.405, 0);

    const upperLen = 0.27;
    const foreLen = 0.25;

    const shoulderCap = new THREE.Mesh(this.shoulderCapGeo, sleeveMat);
    shoulderCap.castShadow = castFullShadows;
    shoulderPivot.add(shoulderCap);

    const upperMesh = new THREE.Mesh(this.upperArmGeo, sleeveMat);
    upperMesh.castShadow = castFullShadows;
    shoulderPivot.add(upperMesh);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -upperLen;
    shoulderPivot.add(elbowPivot);

    const foreMesh = new THREE.Mesh(this.foreArmGeo, isChild ? sleeveMat : skinMat);
    foreMesh.castShadow = castFullShadows;
    elbowPivot.add(foreMesh);

    const hand = new THREE.Mesh(this.handGeo, skinMat);
    hand.position.y = -foreLen - 0.016;
    elbowPivot.add(hand);

    return { shoulderPivot, elbowPivot, hand };
  }

  buildLeg(side, offsetX, pantsMat, skinMat, shoeMat, soleMat, bareLowerLeg, castFullShadows = true) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(offsetX * side, -0.02, 0);

    const thighLen = 0.41;
    const shinLen = 0.39;

    const thighMesh = new THREE.Mesh(this.thighGeo, pantsMat);
    thighMesh.castShadow = castFullShadows;
    hipPivot.add(thighMesh);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -thighLen;
    hipPivot.add(kneePivot);

    const shinMesh = new THREE.Mesh(this.shinGeo, bareLowerLeg ? skinMat : pantsMat);
    shinMesh.castShadow = castFullShadows;
    kneePivot.add(shinMesh);

    const anklePivot = new THREE.Group();
    anklePivot.position.y = -shinLen;
    kneePivot.add(anklePivot);

    // Sculpted Rounded Sneaker / Shoe with Sole
    const shoeUpper = new THREE.Mesh(this.shoeGeo, shoeMat);
    shoeUpper.position.set(0, -0.038, 0.038);
    shoeUpper.castShadow = castFullShadows;
    anklePivot.add(shoeUpper);

    const sole = new THREE.Mesh(this.soleGeo, soleMat);
    sole.position.set(0, -0.064, 0.038);
    anklePivot.add(sole);

    return { hipPivot, kneePivot, anklePivot };
  }

  // Dedicated high-detail Zoo Manager (Player Avatar)
  createManagerHuman() {
    const rig = this.createHuman(4, { castFullShadows: true }); // Clean crisp safari shirt underneath olive vest!
    const { spinePivot, headPivot, armR } = rig;

    // Replace top look with signature Olive-Khaki Zoo Director Safari Vest + Gold Badge
    const vestMat = this.getFabricMat('#4b5d3b', 'weave', 0.8);
    const badgeMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.3, metalness: 0.65 });
    const strapMat = new THREE.MeshStandardMaterial({ color: '#1b6b7a', roughness: 0.6 });

    const vest = new THREE.Mesh(this.vestGeo, vestMat);
    vest.scale.set(1.09, 1.0, 0.76);
    vest.castShadow = true;
    spinePivot.add(vest);

    // Manager ID Badge & Lanyard
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.015), badgeMat);
    badge.position.set(0.078, 0.295, 0.145);
    spinePivot.add(badge);

    const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.15, 0.012), strapMat);
    lanyard.position.set(0.078, 0.385, 0.132);
    spinePivot.add(lanyard);

    // Manager Ranger/Field Hat (subtle dark olive cap for clear silhouette from 3rd person!)
    const capMat = new THREE.MeshStandardMaterial({ color: '#2b3e30', roughness: 0.78 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.122, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
    dome.position.y = 0.118;
    headPivot.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.015, 12, 1, false, -0.95, 1.9), capMat);
    brim.position.set(0, 0.126, 0.042);
    headPivot.add(brim);

    // Action tools (briefly visible during Feed / Clean / Water / Collect actions)
    const broomGrp = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 1.05, 8),
      new THREE.MeshStandardMaterial({ color: '#8f613b', roughness: 0.85 })
    );
    handle.position.y = -0.15;
    broomGrp.add(handle);
    const bristles = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.07),
      new THREE.MeshStandardMaterial({ color: '#c49d4d', roughness: 0.95 })
    );
    bristles.position.y = -0.68;
    broomGrp.add(bristles);
    broomGrp.visible = false;
    armR.hand.add(broomGrp);

    rig.broomGrp = broomGrp;
    rig.root.scale.setScalar(1.06);
    rig.heightScale = 1.06;
    return rig;
  }
}
