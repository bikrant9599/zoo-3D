import * as THREE from 'three';

// Shared lifelike uniformed Counter Man NPC spawned inside any counter once hired for ₹40,000!
// Uniformed staff worker stands inside behind the front counter, greets & serves queued guests naturally
// with breathing, blinking, head turns, and subtle counter hand gestures.

export const COUNTER_MAN_COST = 40000;

let _staffMats = null;
let _staffGeos = null;

function makePoloTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = (i & 1) === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect((i * 19) % 64, (i * 37) % 64, 2, 1);
  }
  ctx.fillStyle = '#f5b942';
  ctx.fillRect(0, 52, 64, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getAssets() {
  if (_staffMats && _staffGeos) return { mats: _staffMats, geos: _staffGeos };
  _staffMats = {
    shirt: new THREE.MeshStandardMaterial({ map: makePoloTex(), roughness: 0.78 }),
    apron: new THREE.MeshStandardMaterial({ color: '#134e4a', roughness: 0.84 }),
    pants: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 }),
    belt: new THREE.MeshStandardMaterial({ color: '#241a14', roughness: 0.52, metalness: 0.08 }),
    buckle: new THREE.MeshStandardMaterial({ color: '#cfd5dc', roughness: 0.25, metalness: 0.85 }),
    shoe: new THREE.MeshStandardMaterial({ color: '#181c21', roughness: 0.68 }),
    sole: new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.88 }),
    skin: new THREE.MeshStandardMaterial({ color: '#d89f78', roughness: 0.58 }),
    hair: new THREE.MeshStandardMaterial({ color: '#1f1814', roughness: 0.85 }),
    cap: new THREE.MeshStandardMaterial({ color: '#0d4f49', roughness: 0.65 }),
    badge: new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.3, metalness: 0.72 }),
    sclera: new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.2 }),
    iris: new THREE.MeshStandardMaterial({ color: '#241a14', roughness: 0.15 }),
    mouth: new THREE.MeshStandardMaterial({ color: '#9c524b', roughness: 0.6 })
  };
  _staffGeos = {
    leg: new THREE.CylinderGeometry(0.068, 0.056, 0.74, 8),
    shoe: new THREE.BoxGeometry(0.095, 0.056, 0.18),
    sole: new THREE.BoxGeometry(0.099, 0.018, 0.186),
    belt: new THREE.TorusGeometry(0.156, 0.018, 5, 12),
    buckle: new THREE.BoxGeometry(0.045, 0.032, 0.016),
    torso: new THREE.CylinderGeometry(0.185, 0.155, 0.56, 10),
    collar: new THREE.TorusGeometry(0.072, 0.018, 5, 10),
    apron: new THREE.BoxGeometry(0.28, 0.38, 0.04),
    neck: new THREE.CylinderGeometry(0.05, 0.056, 0.09, 8),
    upperArm: new THREE.CylinderGeometry(0.052, 0.045, 0.26, 8),
    foreArm: new THREE.CylinderGeometry(0.044, 0.036, 0.24, 8),
    hand: new THREE.BoxGeometry(0.042, 0.078, 0.048),
    head: new THREE.SphereGeometry(0.132, 12, 10),
    ear: new THREE.SphereGeometry(0.022, 6, 5),
    nose: new THREE.ConeGeometry(0.016, 0.04, 4),
    eye: new THREE.SphereGeometry(0.016, 6, 5),
    iris: new THREE.SphereGeometry(0.01, 5, 4),
    eyelid: new THREE.SphereGeometry(0.018, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55),
    brow: new THREE.BoxGeometry(0.034, 0.008, 0.01),
    mouth: new THREE.BoxGeometry(0.046, 0.01, 0.012),
    hair: new THREE.SphereGeometry(0.134, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
    capDome: new THREE.SphereGeometry(0.138, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    capBrim: new THREE.BoxGeometry(0.17, 0.022, 0.115),
    badge: new THREE.BoxGeometry(0.075, 0.05, 0.02)
  };
  _staffGeos.collar.rotateX(Math.PI / 2);
  _staffGeos.belt.rotateX(Math.PI / 2);
  _staffGeos.nose.rotateX(Math.PI * 0.42);
  return { mats: _staffMats, geos: _staffGeos };
}

export function createCounterManNPC() {
  const { mats, geos } = getAssets();
  const root = new THREE.Group();
  root.userData.dynamic = true;
  root.userData.noGrayscale = true;

  for (const lx of [-0.085, 0.085]) {
    const leg = new THREE.Mesh(geos.leg, mats.pants);
    leg.position.set(lx, 0.41, 0);
    leg.castShadow = true;
    root.add(leg);
    const shoe = new THREE.Mesh(geos.shoe, mats.shoe);
    shoe.position.set(lx, 0.044, 0.04);
    root.add(shoe);
    const sole = new THREE.Mesh(geos.sole, mats.sole);
    sole.position.set(lx, 0.009, 0.04);
    root.add(sole);
  }

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.78;
  root.add(torsoPivot);

  const belt = new THREE.Mesh(geos.belt, mats.belt);
  belt.position.y = 0.01;
  torsoPivot.add(belt);
  const buckle = new THREE.Mesh(geos.buckle, mats.buckle);
  buckle.position.set(0, 0.01, 0.165);
  torsoPivot.add(buckle);

  const torso = new THREE.Mesh(geos.torso, mats.shirt);
  torso.position.y = 0.28;
  torso.castShadow = true;
  torsoPivot.add(torso);

  const collar = new THREE.Mesh(geos.collar, mats.shirt);
  collar.position.y = 0.55;
  torsoPivot.add(collar);

  const apron = new THREE.Mesh(geos.apron, mats.apron);
  apron.position.set(0, 0.15, 0.155);
  torsoPivot.add(apron);

  const badge = new THREE.Mesh(geos.badge, mats.badge);
  badge.position.set(0.085, 0.37, 0.175);
  torsoPivot.add(badge);

  const arms = [];
  for (const side of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.215, 0.49, 0.02);
    const upper = new THREE.Mesh(geos.upperArm, mats.shirt);
    upper.position.y = -0.12;
    armPivot.add(upper);
    const fore = new THREE.Mesh(geos.foreArm, mats.skin);
    fore.position.set(0, -0.32, 0.05);
    fore.rotation.x = -0.52;
    armPivot.add(fore);
    const hand = new THREE.Mesh(geos.hand, mats.skin);
    hand.position.set(0, -0.43, 0.12);
    hand.rotation.x = -0.52;
    armPivot.add(hand);
    torsoPivot.add(armPivot);
    arms.push(armPivot);
  }

  const neck = new THREE.Mesh(geos.neck, mats.skin);
  neck.position.y = 0.58;
  torsoPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.y = 0.7;
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(geos.head, mats.skin);
  head.scale.set(0.88, 1.05, 0.96);
  head.castShadow = true;
  headPivot.add(head);

  const nose = new THREE.Mesh(geos.nose, mats.skin);
  nose.position.set(0, -0.005, 0.122);
  headPivot.add(nose);

  const mouth = new THREE.Mesh(geos.mouth, mats.mouth);
  mouth.position.set(0, -0.044, 0.116);
  headPivot.add(mouth);

  const eyelids = [];
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(geos.ear, mats.skin);
    ear.position.set(s * 0.115, 0, -0.005);
    headPivot.add(ear);

    const eye = new THREE.Mesh(geos.eye, mats.sclera);
    eye.position.set(s * 0.042, 0.02, 0.106);
    headPivot.add(eye);

    const iris = new THREE.Mesh(geos.iris, mats.iris);
    iris.position.set(s * 0.042, 0.02, 0.115);
    headPivot.add(iris);

    const lid = new THREE.Mesh(geos.eyelid, mats.skin);
    lid.position.set(s * 0.042, 0.022, 0.107);
    lid.rotation.x = -Math.PI * 0.48;
    headPivot.add(lid);
    eyelids.push(lid);

    const brow = new THREE.Mesh(geos.brow, mats.hair);
    brow.position.set(s * 0.042, 0.044, 0.113);
    headPivot.add(brow);
  }

  const hair = new THREE.Mesh(geos.hair, mats.hair);
  hair.position.set(0, 0.015, -0.012);
  headPivot.add(hair);

  const cap = new THREE.Mesh(geos.capDome, mats.cap);
  cap.position.y = 0.032;
  headPivot.add(cap);

  const brim = new THREE.Mesh(geos.capBrim, mats.cap);
  brim.position.set(0, 0.045, 0.12);
  headPivot.add(brim);

  root.userData.staffRig = { torsoPivot, headPivot, arms, eyelids, mouth };
  root.visible = false;
  return root;
}

// Smooth lifelike employee idle/serving animation (no rigid whole-body rocking!)
export function animateCounterMan(root, t, phase = 0) {
  const rig = root?.userData?.staffRig;
  if (!rig) return;
  const breath = Math.sin(t * 2.2 + phase);
  rig.torsoPivot.position.y = 0.78 + breath * 0.008;
  rig.torsoPivot.rotation.x = 0.02 + breath * 0.015;
  rig.headPivot.rotation.y = Math.sin(t * 0.75 + phase) * 0.28;
  rig.headPivot.rotation.x = 0.04 + Math.sin(t * 1.1 + phase * 1.4) * 0.05;
  // Friendly subtle welcoming hand gestures behind counter
  rig.arms[0].rotation.x = -0.26 + Math.sin(t * 1.5 + phase) * 0.12;
  rig.arms[1].rotation.x = -0.34 + Math.cos(t * 1.8 + phase) * 0.16;
  // Natural periodic blinking (~every 3.5–5s)
  const blinkPhase = (t * 0.26 + phase * 0.37) % 1;
  const lidAngle = blinkPhase > 0.96 ? 0.18 : -Math.PI * 0.48;
  for (let i = 0; i < rig.eyelids.length; i++) {
    rig.eyelids[i].rotation.x = lidAngle;
  }
}
