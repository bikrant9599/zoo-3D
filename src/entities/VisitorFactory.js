import * as THREE from 'three';

const SKIN_TONES = ['#f3cbb0', '#e6b796', '#d69c74', '#b97b52', '#8c5535', '#5d3823'];
const HAIR_COLORS = ['#181513', '#3b281c', '#6a462b', '#b48a4e', '#c96236', '#9ea3ab'];
const MALE_TOPS = ['#2c4a6b', '#385e46', '#7b3430', '#4a4e57', '#d8dce0', '#8b6a3e', '#26323d', '#58446c'];
const FEMALE_TOPS = ['#b84a5a', '#2e7573', '#d9a441', '#e8e4dc', '#5d4b7a', '#3f6e52', '#c46642', '#355c82'];
const CHILD_TOPS = ['#e25a48', '#2c89c9', '#40a86b', '#f2b138', '#9b5de5', '#ef767a'];
const PANTS_COLORS = ['#263345', '#36393f', '#5b5245', '#787e85', '#1d2228', '#425263'];
const SHOE_COLORS = ['#1f2124', '#523828', '#dcd8cf', '#34414e'];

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

export class VisitorFactory {
  constructor() {
    this.fabricCache = new Map();
    // Pre-build reusable smooth human geometries
    this.headGeo = new THREE.SphereGeometry(0.118, 14, 12);
    this.headGeo.scale(0.88, 1.05, 0.96);

    this.neckGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.1, 10);
    this.eyeScleraGeo = new THREE.SphereGeometry(0.017, 8, 8);
    this.eyeIrisGeo = new THREE.SphereGeometry(0.011, 8, 8);
    this.noseGeo = new THREE.ConeGeometry(0.016, 0.042, 6);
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

  createHuman(seedIdx) {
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
    const topHex = topPalette[(seedIdx * 7) % topPalette.length];
    const pantsHex = PANTS_COLORS[(seedIdx * 2) % PANTS_COLORS.length];
    const shoeHex = SHOE_COLORS[(seedIdx * 3) % SHOE_COLORS.length];
    const pattern = seedIdx % 5 === 0 ? 'plaid' : seedIdx % 4 === 1 ? 'stripe' : 'weave';

    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.62, metalness: 0.02 });
    const topMat = this.getFabricMat(topHex, pattern, 0.84);
    const pantsMat = this.getFabricMat(pantsHex, 'weave', 0.88);
    const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.86 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: shoeHex, roughness: 0.72 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.9 });

    const root = new THREE.Group();
    const pelvisPivot = new THREE.Group();
    // Leg length = thigh(0.41) + shin(0.40) + ankle/shoe(0.08) = 0.89m at scale 1.0 -> exact floor contact!
    const hipHeight = 0.89;
    pelvisPivot.position.y = hipHeight;
    root.add(pelvisPivot);

    // Pelvis / Hips
    const hipWidth = gender === 'female' ? 0.165 : 0.155;
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(hipWidth * buildWidth, 12, 10), pantsMat);
    pelvis.scale.set(1.06, 0.72, 0.78);
    pelvis.castShadow = true;
    pelvisPivot.add(pelvis);

    // Optional Skirt for some female/girl guests
    const wearsSkirt = (gender === 'female' || gender === 'girl') && seedIdx % 3 === 0;
    if (wearsSkirt) {
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155 * buildWidth, 0.24 * buildWidth, 0.34, 14),
        this.getFabricMat(topHex, 'weave', 0.84)
      );
      skirt.position.y = -0.14;
      skirt.castShadow = true;
      pelvisPivot.add(skirt);
    }

    // Spine & Upper Torso
    const spinePivot = new THREE.Group();
    spinePivot.position.y = 0.05;
    pelvisPivot.add(spinePivot);

    const shoulderW = (gender === 'female' ? 0.185 : 0.215) * buildWidth;
    const waistW = (gender === 'female' ? 0.13 : 0.155) * buildWidth;
    const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(shoulderW, waistW, 0.44, 12), topMat);
    torsoMesh.scale.set(1.0, 1.0, 0.66);
    torsoMesh.position.y = 0.24;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    spinePivot.add(torsoMesh);

    // Rounded shoulders cap
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(shoulderW * 0.96, 12, 10), topMat);
    shoulders.scale.set(1.05, 0.42, 0.64);
    shoulders.position.y = 0.44;
    shoulders.castShadow = true;
    spinePivot.add(shoulders);

    // Jacket collar / lapel or scarf detail
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.02, 6, 12), topMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.47;
    spinePivot.add(collar);

    // Accessories: Backpack OR Crossbody Handbag
    if (seedIdx % 4 === 0) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.34, 0.13),
        this.getFabricMat('#2c4454', 'weave', 0.85)
      );
      pack.position.set(0, 0.26, -0.15);
      pack.castShadow = true;
      spinePivot.add(pack);
    } else if (gender === 'female' && seedIdx % 2 === 0) {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: '#6b3e26', roughness: 0.65 })
      );
      bag.position.set(-shoulderW - 0.03, 0.02, 0.02);
      bag.castShadow = true;
      spinePivot.add(bag);
    }

    // Neck & Head
    const neckPivot = new THREE.Group();
    neckPivot.position.y = 0.48;
    spinePivot.add(neckPivot);

    const neck = new THREE.Mesh(this.neckGeo, skinMat);
    neck.position.y = 0.04;
    neckPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.y = 0.11;
    neckPivot.add(headPivot);

    const headMesh = new THREE.Mesh(this.headGeo, skinMat);
    headMesh.position.y = 0.08;
    headMesh.castShadow = true;
    headPivot.add(headMesh);

    // Facial features (nose, eyes, eyebrows, ears)
    const nose = new THREE.Mesh(this.noseGeo, skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.072, 0.112);
    headPivot.add(nose);

    const scleraMat = new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.2 });
    const irisMat = new THREE.MeshStandardMaterial({ color: '#241a14', roughness: 0.15 });
    const browMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85 });
    const brows = [];

    for (const s of [-1, 1]) {
      const sclera = new THREE.Mesh(this.eyeScleraGeo, scleraMat);
      sclera.position.set(s * 0.038, 0.095, 0.098);
      headPivot.add(sclera);

      const iris = new THREE.Mesh(this.eyeIrisGeo, irisMat);
      iris.position.set(s * 0.038, 0.095, 0.108);
      headPivot.add(iris);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.01), browMat);
      brow.position.set(s * 0.038, 0.118, 0.105);
      headPivot.add(brow);
      brows.push(brow);

      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), skinMat);
      ear.scale.set(0.45, 1.0, 0.7);
      ear.position.set(s * 0.102, 0.08, 0.0);
      headPivot.add(ear);
    }

    // Subtle expressive mouth (scales & curves slightly when smiling/talking/happy)
    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.008, 0.012),
      new THREE.MeshStandardMaterial({ color: '#9c524b', roughness: 0.6 })
    );
    mouth.position.set(0, 0.042, 0.108);
    headPivot.add(mouth);

    // Sunglasses on some visitors
    if (!isChild && seedIdx % 6 === 0) {
      const glassMat = new THREE.MeshStandardMaterial({ color: '#14181c', roughness: 0.1, metalness: 0.8 });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.02), glassMat);
      bridge.position.set(0, 0.096, 0.112);
      headPivot.add(bridge);
    }

    // Realistic Hairstyles & Hats
    this.addHairAndHat(headPivot, hairMat, { isChild, gender, seedIdx, topHex });

    // Articulated Arms (Shoulder -> Upper Arm -> Elbow/Forearm -> Hand + Phone/Camera)
    const armOffsetX = shoulderW + 0.016;
    const armL = this.buildArm(-1, armOffsetX, topMat, skinMat, isChild);
    const armR = this.buildArm(1, armOffsetX, topMat, skinMat, isChild);
    spinePivot.add(armL.shoulderPivot, armR.shoulderPivot);

    // Handheld Smartphone (left hand) & Compact Camera (right hand)
    const phone = new THREE.Mesh(
      this.phoneGeo,
      new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.3, metalness: 0.6 })
    );
    phone.position.set(0, -0.05, 0.025);
    phone.visible = false;
    armL.hand.add(phone);

    const screen = new THREE.Mesh(
      this.phoneScreenGeo,
      new THREE.MeshBasicMaterial({ color: '#9ed8ff' })
    );
    screen.position.set(0, 0, 0.006);
    phone.add(screen);

    const camGrp = new THREE.Group();
    const camBody = new THREE.Mesh(
      this.camBodyGeo,
      new THREE.MeshStandardMaterial({ color: '#1c1e22', roughness: 0.35, metalness: 0.55 })
    );
    camGrp.add(camBody);
    const camLens = new THREE.Mesh(
      this.camLensGeo,
      new THREE.MeshStandardMaterial({ color: '#111315', roughness: 0.2, metalness: 0.8 })
    );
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

    // Articulated Legs (Hip -> Thigh -> Knee/Shin -> Foot/Shoe)
    const hipOffsetX = 0.095 * buildWidth;
    const legL = this.buildLeg(-1, hipOffsetX, pantsMat, skinMat, shoeMat, soleMat, wearsSkirt);
    const legR = this.buildLeg(1, hipOffsetX, pantsMat, skinMat, shoeMat, soleMat, wearsSkirt);
    pelvisPivot.add(legL.hipPivot, legR.hipPivot);

    root.scale.setScalar(heightScale);

    return {
      root,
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
      mouth,
      brows,
      hipHeight,
      heightScale,
      isChild,
      gender
    };
  }

  addHairAndHat(headPivot, hairMat, { isChild, gender, seedIdx, topHex }) {
    if (isChild && seedIdx % 2 === 1) {
      // Baseball Cap for kids
      const capMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.78 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
      dome.position.y = 0.115;
      headPivot.add(dome);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.014, 12, 1, false, -0.9, 1.8), capMat);
      brim.position.set(0, 0.125, 0.038);
      headPivot.add(brim);
      return;
    }

    if (!isChild && seedIdx % 8 === 3) {
      // Safari / Sun Hat
      const hatMat = new THREE.MeshStandardMaterial({ color: '#cbb182', roughness: 0.85 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.022, 16), hatMat);
      brim.position.y = 0.15;
      headPivot.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.095, 12), hatMat);
      crown.position.y = 0.19;
      headPivot.add(crown);
      return;
    }

    // Hair base cap
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairCap.scale.set(0.92, 1.04, 0.98);
    hairCap.position.set(0, 0.092, -0.006);
    hairCap.castShadow = true;
    headPivot.add(hairCap);

    if (gender === 'female' || gender === 'girl') {
      if (seedIdx % 2 === 0) {
        // High Ponytail / Bun
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), hairMat);
        bun.position.set(0, 0.145, -0.115);
        bun.castShadow = true;
        headPivot.add(bun);
      } else {
        // Shoulder-framing hair
        const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.118, 0.19, 10), hairMat);
        backHair.scale.set(0.9, 1, 0.65);
        backHair.position.set(0, 0.02, -0.055);
        backHair.castShadow = true;
        headPivot.add(backHair);
      }
    }
  }

  buildArm(side, offsetX, sleeveMat, skinMat, isChild) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(offsetX * side, 0.42, 0);

    const upperLen = 0.27;
    const foreLen = 0.25;

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), sleeveMat);
    shoulderCap.castShadow = true;
    shoulderPivot.add(shoulderCap);

    const upperMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.039, upperLen, 8),
      sleeveMat
    );
    upperMesh.position.y = -upperLen * 0.5;
    upperMesh.castShadow = true;
    shoulderPivot.add(upperMesh);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -upperLen;
    shoulderPivot.add(elbowPivot);

    const foreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.037, 0.029, foreLen, 8),
      isChild ? sleeveMat : skinMat
    );
    foreMesh.position.y = -foreLen * 0.5;
    foreMesh.castShadow = true;
    elbowPivot.add(foreMesh);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), skinMat);
    hand.scale.set(0.8, 1.15, 0.65);
    hand.position.y = -foreLen - 0.02;
    elbowPivot.add(hand);

    return { shoulderPivot, elbowPivot, hand };
  }

  buildLeg(side, offsetX, pantsMat, skinMat, shoeMat, soleMat, bareLowerLeg) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(offsetX * side, -0.02, 0);

    const thighLen = 0.41;
    const shinLen = 0.39;

    const thighMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.054, thighLen, 9),
      pantsMat
    );
    thighMesh.position.y = -thighLen * 0.5;
    thighMesh.castShadow = true;
    hipPivot.add(thighMesh);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -thighLen;
    hipPivot.add(kneePivot);

    const shinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.039, shinLen, 9),
      bareLowerLeg ? skinMat : pantsMat
    );
    shinMesh.position.y = -shinLen * 0.5;
    shinMesh.castShadow = true;
    kneePivot.add(shinMesh);

    const anklePivot = new THREE.Group();
    anklePivot.position.y = -shinLen;
    kneePivot.add(anklePivot);

    // Realistic Sneaker / Shoe with Sole
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.058, 0.185), shoeMat);
    shoeUpper.position.set(0, -0.038, 0.04);
    shoeUpper.castShadow = true;
    anklePivot.add(shoeUpper);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.018, 0.192), soleMat);
    sole.position.set(0, -0.068, 0.04);
    anklePivot.add(sole);

    return { hipPivot, kneePivot, anklePivot };
  }

  // Dedicated high-detail Zoo Manager (Player Avatar)
  createManagerHuman() {
    const rig = this.createHuman(4); // Clean crisp safari shirt underneath olive vest!
    const { spinePivot, headPivot, armR } = rig;

    // Replace top look with signature Olive-Khaki Zoo Director Safari Vest + Gold Badge
    const vestMat = this.getFabricMat('#4b5d3b', 'weave', 0.8);
    const badgeMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.3, metalness: 0.65 });
    const strapMat = new THREE.MeshStandardMaterial({ color: '#1b6b7a', roughness: 0.6 });

    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.185, 0.43, 12), vestMat);
    vest.scale.set(1.03, 1.0, 0.72);
    vest.position.y = 0.24;
    vest.castShadow = true;
    spinePivot.add(vest);

    // Manager ID Badge & Lanyard
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.015), badgeMat);
    badge.position.set(0.08, 0.31, 0.145);
    spinePivot.add(badge);

    const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.16, 0.012), strapMat);
    lanyard.position.set(0.08, 0.4, 0.135);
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
