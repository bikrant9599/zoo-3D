import * as THREE from 'three';

// Shared Right-Side (+X local ONLY!) Counter Door / Sliding Panel Mechanism
// - Independent state per counter: 'closed' | 'opening' | 'open' | 'closing'
// - Smooth cubic-eased animation; ignores duplicate open/close triggers mid-transition
// - Dynamic thin OBB collider blocks entry while closed & opens cleanly once progress >= 0.72

let _handleMat = null;
let _railMat = null;

function getSharedDoorMats() {
  if (!_handleMat) {
    _handleMat = new THREE.MeshStandardMaterial({ color: '#f5b942', roughness: 0.28, metalness: 0.82 });
    _railMat = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.4, metalness: 0.75 });
  }
  return { handleMat: _handleMat, railMat: _railMat };
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function createCounterDoor({
  id,
  parentGroup,
  collisionWorld,
  worldX,
  worldZ,
  yaw,
  halfW,
  halfD,
  doorHeight = 2.15,
  waistHeight = 1.12,
  wallMat,
  glassMat,
  kind = 'hinged', // 'hinged' (viewing/ticket booths) | 'sliding' (shops)
  initialOpen = false
}) {
  const { handleMat, railMat } = getSharedDoorMats();
  const doorThick = 0.09;
  const doorSpan = Math.max(0.85, halfD * 2 - 0.16);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const toWorld = (lx, lz) => ({
    x: worldX + lx * cosY + lz * sinY,
    z: worldZ - lx * sinY + lz * cosY
  });

  const makePanel = () => {
    const panel = new THREE.Group();
    const lower = new THREE.Mesh(new THREE.BoxGeometry(doorThick, waistHeight, doorSpan), wallMat);
    lower.position.y = waistHeight * 0.5;
    lower.castShadow = true;
    lower.receiveShadow = true;
    panel.add(lower);

    const glassH = Math.max(0.4, doorHeight - waistHeight - 0.14);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.04, glassH, doorSpan - 0.18), glassMat);
    upper.position.y = waistHeight + glassH * 0.5;
    panel.add(upper);

    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(doorThick + 0.02, 0.1, doorSpan), wallMat);
    topFrame.position.y = doorHeight - 0.05;
    panel.add(topFrame);

    // Brass handle clearly indicating RIGHT-side entry
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.06), handleMat);
    handle.position.set(doorThick * 0.5 + 0.04, waistHeight + 0.08, doorSpan * 0.34);
    panel.add(handle);
    return panel;
  };

  const doorRoot = new THREE.Group();
  doorRoot.userData.dynamic = true;
  let pivot = null;
  let slidePanel = null;
  let slideDist = 0;

  if (kind === 'sliding') {
    // Overhead steel track rail for smooth right-side sliding panel
    slideDist = doorSpan * 0.92;
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, halfD * 2 + slideDist * 0.6), railMat);
    track.position.set(halfW + 0.06, doorHeight + 0.22, -slideDist * 0.25);
    doorRoot.add(track);

    slidePanel = makePanel();
    slidePanel.position.set(halfW + 0.06, 0.16, 0);
    doorRoot.add(slidePanel);
  } else {
    // Hinged at rear-right corner post so door swings smoothly outward away from the interior!
    pivot = new THREE.Group();
    pivot.position.set(halfW - 0.05, 0.04, -halfD + 0.08);
    const panel = makePanel();
    panel.position.set(0, 0, doorSpan * 0.5);
    pivot.add(panel);
    doorRoot.add(pivot);
  }

  parentGroup.add(doorRoot);

  // Dynamic thin right-side OBB collider (blocks entry while closed, opens smoothly once >= 0.72!)
  const obbCenter = toWorld(halfW - 0.05, 0);
  const doorOBB = {
    id: `door_right_${id}`,
    cx: obbCenter.x,
    cz: obbCenter.z,
    hw: 0.08,
    hd: halfD,
    cos: cosY,
    sin: sinY,
    boundR: Math.hypot(0.08, halfD),
    enabled: !initialOpen
  };
  if (collisionWorld?.extraOBBs) {
    collisionWorld.extraOBBs.push(doorOBB);
  }

  const ctrl = {
    id,
    kind,
    worldX,
    worldZ,
    yaw,
    halfW,
    halfD,
    progress: initialOpen ? 1 : 0, // 0 = closed, 1 = open
    state: initialOpen ? 'open' : 'closed',
    speed: kind === 'sliding' ? 2.1 : 2.3,
    doorOBB,
    doorRoot,
    applyVisual() {
      const eased = easeInOutCubic(Math.max(0, Math.min(1, ctrl.progress)));
      if (kind === 'sliding' && slidePanel) {
        slidePanel.position.z = -eased * slideDist;
      } else if (pivot) {
        pivot.rotation.y = eased * 1.72; // Swings cleanly outward ~98.5° on the RIGHT (+X) side!
      }
      doorOBB.enabled = ctrl.progress < 0.72;
    },
    open() {
      if (ctrl.state === 'open' || ctrl.state === 'opening') return false;
      ctrl.state = 'opening';
      return true;
    },
    close() {
      if (ctrl.state === 'closed' || ctrl.state === 'closing') return false;
      ctrl.state = 'closing';
      return true;
    },
    toggle() {
      if (ctrl.state === 'opening' || ctrl.state === 'closing') return false;
      return ctrl.state === 'open' ? ctrl.close() : ctrl.open();
    },
    isOpen() {
      return ctrl.progress >= 0.72;
    },
    isClosed() {
      return ctrl.progress <= 0.02 && ctrl.state === 'closed';
    },
    isBusy() {
      return ctrl.state === 'opening' || ctrl.state === 'closing';
    },
    update(dt) {
      if (ctrl.state === 'opening') {
        ctrl.progress = Math.min(1, ctrl.progress + dt * ctrl.speed);
        if (ctrl.progress >= 1) ctrl.state = 'open';
        ctrl.applyVisual();
      } else if (ctrl.state === 'closing') {
        ctrl.progress = Math.max(0, ctrl.progress - dt * ctrl.speed);
        if (ctrl.progress <= 0) ctrl.state = 'closed';
        ctrl.applyVisual();
      }
    },
    toLocal(wx, wz) {
      const dx = wx - worldX;
      const dz = wz - worldZ;
      return {
        lx: dx * cosY - dz * sinY,
        lz: dx * sinY + dz * cosY
      };
    },
    isManagerAtRightDoor(mx, mz, maxReach = 2.45) {
      const { lx, lz } = ctrl.toLocal(mx, mz);
      return lx >= halfW - 0.5 && lx <= halfW + maxReach && Math.abs(lz) <= halfD + 1.05;
    },
    isManagerInside(mx, mz) {
      const { lx, lz } = ctrl.toLocal(mx, mz);
      return lx >= -halfW + 0.04 && lx <= halfW + 0.16 && Math.abs(lz) <= halfD - 0.04;
    }
  };

  ctrl.applyVisual();
  return ctrl;
}

// Helper to add a thin rotated wall OBB for Front / Back / Left closed walls
export function addStaticWallOBB(collisionWorld, id, worldX, worldZ, yaw, lx, lz, hw, hd) {
  if (!collisionWorld?.extraOBBs) return null;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const seg = {
    id,
    cx: worldX + lx * cosY + lz * sinY,
    cz: worldZ - lx * sinY + lz * cosY,
    hw,
    hd,
    cos: cosY,
    sin: sinY,
    boundR: Math.hypot(hw, hd),
    enabled: true
  };
  collisionWorld.extraOBBs.push(seg);
  return seg;
}
