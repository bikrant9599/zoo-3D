import * as THREE from 'three';

// Shared 3D Counter Man NPC spawned inside any counter once hired for ₹40,000!
// Uniformed staff worker stands inside behind the front counter, serves queued guests automatically,
// and auto-collects counter money directly into the player's available Zoo Balance.

export const COUNTER_MAN_COST = 40000;

let _staffMats = null;
let _staffGeos = null;

function getAssets() {
  if (_staffMats && _staffGeos) return { mats: _staffMats, geos: _staffGeos };
  _staffMats = {
    shirt: new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.7 }),
    pants: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }),
    skin: new THREE.MeshStandardMaterial({ color: '#d89f78', roughness: 0.62 }),
    hair: new THREE.MeshStandardMaterial({ color: '#1f1814', roughness: 0.85 }),
    cap: new THREE.MeshStandardMaterial({ color: '#0d4f49', roughness: 0.65 }),
    badge: new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.3, metalness: 0.75 })
  };
  _staffGeos = {
    leg: new THREE.CylinderGeometry(0.068, 0.056, 0.76, 8),
    torso: new THREE.CylinderGeometry(0.185, 0.155, 0.56, 10),
    arm: new THREE.CylinderGeometry(0.052, 0.045, 0.48, 8),
    head: new THREE.SphereGeometry(0.135, 10, 8),
    capDome: new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    capBrim: new THREE.BoxGeometry(0.17, 0.025, 0.11),
    badge: new THREE.BoxGeometry(0.075, 0.05, 0.02)
  };
  return { mats: _staffMats, geos: _staffGeos };
}

export function createCounterManNPC() {
  const { mats, geos } = getAssets();
  const root = new THREE.Group();
  root.userData.dynamic = true;
  root.userData.noGrayscale = true;

  for (const lx of [-0.085, 0.085]) {
    const leg = new THREE.Mesh(geos.leg, mats.pants);
    leg.position.set(lx, 0.38, 0);
    leg.castShadow = true;
    root.add(leg);
  }

  const torso = new THREE.Mesh(geos.torso, mats.shirt);
  torso.position.y = 1.04;
  torso.castShadow = true;
  root.add(torso);

  const badge = new THREE.Mesh(geos.badge, mats.badge);
  badge.position.set(0.085, 1.14, 0.165);
  root.add(badge);

  for (const ax of [-0.215, 0.215]) {
    const arm = new THREE.Mesh(geos.arm, mats.shirt);
    arm.position.set(ax, 1.02, 0.08);
    arm.rotation.x = -0.35;
    root.add(arm);
  }

  const head = new THREE.Mesh(geos.head, mats.skin);
  head.position.y = 1.48;
  head.castShadow = true;
  root.add(head);

  const cap = new THREE.Mesh(geos.capDome, mats.cap);
  cap.position.y = 1.51;
  root.add(cap);

  const brim = new THREE.Mesh(geos.capBrim, mats.cap);
  brim.position.set(0, 1.525, 0.12);
  root.add(brim);

  root.visible = false;
  return root;
}
