import * as THREE from 'three';
import { SHOP_SPECS } from '../data/AnimalCatalog.js';
import { getTerrainHeight, nearestRoadPoint, registerPavedApron } from './ZooLayout.js';
import { batchStaticMeshes } from '../core/MeshBatcher.js';
import { setGroupGrayscale } from '../core/GrayscaleHelper.js';
import { formatINR, getShopUnlockPrice } from '../data/ProgressionConfig.js';
import { createMoneyTray, updateMoneyTray } from './MoneyPileHelper.js';
import { addStaticWallOBB } from '../core/CollisionWorld.js';
import { createCounterManNPC, animateCounterMan } from './CounterStaffHelper.js';

function makeShopSignTexture(title, subtitle, bg = '#222a33', accent = '#f5b942') {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 192);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 620, 172);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';

  let titleFs = 48;
  ctx.font = `bold ${titleFs}px Outfit, sans-serif`;
  while (ctx.measureText(title).width > 580 && titleFs > 26) {
    titleFs -= 2;
    ctx.font = `bold ${titleFs}px Outfit, sans-serif`;
  }
  ctx.fillText(title, 320, 86);

  ctx.fillStyle = accent;
  let subFs = 34;
  ctx.font = `bold ${subFs}px Inter, sans-serif`;
  while (ctx.measureText(subtitle).width > 580 && subFs > 20) {
    subFs -= 2;
    ctx.font = `bold ${subFs}px Inter, sans-serif`;
  }
  ctx.fillText(subtitle, 320, 148);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ShopSystem {
  constructor(scene, textures, worldState, collisionWorld) {
    this.scene = scene;
    this.textures = textures;
    this.worldState = worldState;
    this.collisionWorld = collisionWorld;
    this.shops = [];
    this.staffMeshes = [];
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'shops_root';
    this.scene.add(this.rootGroup);

    // Hoisted shared materials across all 10 shops & interior products
    this.mats = {
      wood: new THREE.MeshStandardMaterial({ map: this.textures.wood, color: '#6b472d', roughness: 0.84 }),
      stone: new THREE.MeshStandardMaterial({ map: this.textures.concrete, color: '#8a8e92', roughness: 0.88 }),
      innerFloor: new THREE.MeshStandardMaterial({ color: '#4c3e32', roughness: 0.9 }),
      doorMat: new THREE.MeshStandardMaterial({ color: '#1f513c', roughness: 0.85 }),
      glass: new THREE.MeshStandardMaterial({ color: '#cfeef9', transparent: true, opacity: 0.34, roughness: 0.08, depthWrite: false }),
      skin: new THREE.MeshStandardMaterial({ color: '#d89f78', roughness: 0.65 }),
      reg: new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.4 }),
      bill: new THREE.MeshStandardMaterial({ color: '#3fa35b', roughness: 0.5 }),
      apron: new THREE.MeshStandardMaterial({
        map: this.textures.pathColor,
        bumpMap: this.textures.pathBump,
        bumpScale: 0.03,
        roughness: 0.88
      }),
      products: ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#a855f7'].map(
        (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })
      )
    };

    for (const spec of SHOP_SPECS) {
      this.buildShop(spec);
    }
    // Batch each shop individually so locked shops switch grayscale <-> full color cleanly!
    for (const shop of this.shops) {
      batchStaticMeshes(shop.group);
    }
  }

  localToWorld(spec, lx, lz) {
    const cos = Math.cos(spec.rotY);
    const sin = Math.sin(spec.rotY);
    return {
      x: spec.center.x + lx * cos + lz * sin,
      z: spec.center.z - lx * sin + lz * cos
    };
  }

  buildShop(spec) {
    this.worldState.registerShopCounter(spec);
    const grp = new THREE.Group();
    const { w, d } = spec;
    const h = 3.2;

    const wallMat = new THREE.MeshStandardMaterial({ color: spec.wallColor, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ map: this.textures.shingles, color: spec.roofColor, roughness: 0.72 });
    const woodMat = this.mats.wood;
    const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.55 });
    const stoneMat = this.mats.stone;
    const glassMat = this.mats.glass;

    // 1. Foundation Plinth & Back/Side Walls (front +Z is open glass storefront!)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.16, d + 1.4), stoneMat);
    floor.position.set(0, 0.08, 0.45);
    floor.receiveShadow = true;
    grp.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), wallMat);
    backWall.position.set(0, h * 0.5 + 0.16, -d * 0.5 + 0.11);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    grp.add(backWall);

    // LEFT (-X) wall CLOSED; RIGHT (+X) side has an animated sliding service door!
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, d), wallMat);
    leftWall.position.set(-w * 0.5 + 0.11, h * 0.5 + 0.16, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    grp.add(leftWall);

    // Structural front/rear pillars + overhead lintel framing the RIGHT (+X) sliding door
    for (const pz of [-d * 0.5 + 0.11, d * 0.5 - 0.11]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, 0.22), wallMat);
      post.position.set(w * 0.5 - 0.11, h * 0.5 + 0.16, pz);
      post.castShadow = true;
      grp.add(post);
    }
    const rightLintel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, d), wallMat);
    rightLintel.position.set(w * 0.5 - 0.11, h - 0.05, 0);
    grp.add(rightLintel);

    // Welcome threshold mat at RIGHT doorway
    const doorMat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, Math.max(1.2, d - 0.9)), this.mats.doorMat);
    doorMat.position.set(w * 0.5 + 0.14, 0.16, 0);
    doorMat.receiveShadow = true;
    grp.add(doorMat);

    // Interior Dark Flooring
    const innerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.3, d - 0.3),
      this.mats.innerFloor
    );
    innerFloor.rotation.x = -Math.PI / 2;
    innerFloor.position.set(0, 0.17, 0);
    grp.add(innerFloor);

    // 2. Interior Shelves & Stocked Products (products hidden while shop is locked!)
    const productsGroup = new THREE.Group();
    productsGroup.userData.dynamic = true;
    for (const shelfY of [1.15, 1.95]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.9, 0.08, 0.48), woodMat);
      shelf.position.set(0, shelfY, -d * 0.5 + 0.48);
      grp.add(shelf);
      const count = Math.floor((w - 1.2) / 0.46);
      for (let p = 0; p < count; p++) {
        const px = -((count - 1) * 0.22) + p * 0.44;
        const pMat = this.mats.products[(p + Math.round(shelfY * 3)) % this.mats.products.length];
        const item = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.24), pMat);
        item.position.set(px, shelfY + 0.2, -d * 0.5 + 0.48);
        productsGroup.add(item);
      }
    }
    grp.add(productsGroup);

    // 3. Staff Member standing inside behind the cashier counter
    const staff = new THREE.Group();
    staff.userData.dynamic = true;
    const shirtMat = new THREE.MeshStandardMaterial({ color: spec.staffShirt, roughness: 0.75 });
    const skinMat = this.mats.skin;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.55, 8), shirtMat);
    torso.position.y = 1.18;
    staff.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), skinMat);
    head.position.y = 1.62;
    staff.add(head);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 8), accentMat);
    visor.position.y = 1.71;
    staff.add(visor);
    staff.position.set(-w * 0.25, 0.16, 0.18);
    grp.add(staff);
    this.staffMeshes.push(staff);

    // 4. Front Service Counter, Cash Register & Clear Glass Upper Window
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 1.08, 0.56), woodMat);
    counterBase.position.set(0, 0.7, d * 0.5 - 0.25);
    counterBase.castShadow = false;
    grp.add(counterBase);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.1, 0.75), accentMat);
    counterTop.position.set(0, 1.26, d * 0.5 - 0.15);
    grp.add(counterTop);

    // Cash Register
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.38), this.mats.reg);
    reg.position.set(-w * 0.22, 1.46, d * 0.5 - 0.18);
    grp.add(reg);

    // Front Window Glass (upper half leaving service pass-through gap)
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, 1.15), glassMat);
    frontGlass.position.set(0, 2.38, d * 0.5 - 0.05);
    grp.add(frontGlass);

    // Dedicated 3D Growing Money Section ("CASH BOX") right on the shop counter ledge!
    const moneyTray = createMoneyTray({ width: Math.min(1.38, w * 0.34), depth: 0.56 });
    moneyTray.root.position.set(w * 0.24, 1.31, d * 0.5 - 0.12);
    grp.add(moneyTray.root);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(2.4, 0.9, 1);
    sprite.position.set(0, 5.05, d * 0.5 + 0.65);
    sprite.visible = false;
    grp.add(sprite);

    // 5. Proper Rectangular Hip Roof (rotateY baked BEFORE scaling so corners align squarely to walls!)
    const roofOverhang = 0.35;
    const roofGeo = new THREE.ConeGeometry(1.0, 1.55, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale((w + roofOverhang * 2) * Math.SQRT1_2, 1.0, (d + roofOverhang * 2) * Math.SQRT1_2);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, h + 0.16 + 0.775, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    grp.add(roof);

    // Front Awning tucked cleanly BELOW the signboard (no overlap!)
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.12, 1.3), accentMat);
    awning.position.set(0, 2.72, d * 0.5 + 0.58);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    grp.add(awning);

    // Fascia Signboard mounted cleanly IN FRONT of roof eaves (+0.68m > +0.35m roof edge) — 100% unobstructed!
    const signZ = d * 0.5 + 0.68;
    const signY = 3.60;
    const signH = 0.96;
    const signW = Math.min(w * 0.94, 4.9);
    const isUnlocked = this.worldState.isShopUnlocked(spec.id);
    const unlockPrice = getShopUnlockPrice(spec.id);
    const signMat = new THREE.MeshBasicMaterial({
      map: isUnlocked
        ? makeShopSignTexture(`${spec.shortLabel} • ₹${spec.itemPrice}`, spec.subLabel, spec.roofColor, '#f5b942')
        : makeShopSignTexture(`${spec.shortLabel} • LOCKED`, `UNLOCK FOR ${formatINR(unlockPrice)}`, '#1e2024', '#f3f4f6')
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1b1e23', roughness: 0.6, metalness: 0.3 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.12), [
      frameMat, frameMat, frameMat, frameMat, signMat, signMat
    ]);
    sign.position.set(0, signY, signZ);
    sign.userData.dynamic = true;
    sign.userData.noGrayscale = true;
    grp.add(sign);

    // Sturdy steel mounting brackets tying signboard cleanly back to front wall & eaves
    for (const bx of [-signW * 0.36, signW * 0.36]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.68), this.mats.reg);
      strut.position.set(bx, signY, d * 0.5 + 0.32);
      grp.add(strut);
      const dropPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.08), this.mats.reg);
      dropPost.position.set(bx, 3.04, signZ - 0.04);
      grp.add(dropPost);
    }

    const shopRoot = new THREE.Group();
    grp.position.set(spec.center.x, getTerrainHeight(spec.center.x, spec.center.z), spec.center.z);
    grp.rotation.y = spec.rotY;
    shopRoot.add(grp);
    this.rootGroup.add(shopRoot);

    // Compute world queue slots & manager collect spot directly on paved front apron (+Z local)
    const queueSlots = [
      this.localToWorld(spec, -1.6, d * 0.5 + 2.1),
      this.localToWorld(spec, -0.8, d * 0.5 + 1.7),
      this.localToWorld(spec, 0.0, d * 0.5 + 1.35)
    ];
    const collectSpot = this.localToWorld(spec, 1.35, d * 0.5 + 1.65);
    const serviceSpot = this.localToWorld(spec, 0.0, d * 0.5 + 1.15);

    // Paved Cobblestone Front Queue Pad + Connector Walkway (inside shopRoot so locked shops turn fully grayscale!)
    const apronMat = this.mats.apron;
    const apronWorld = this.localToWorld(spec, 0, d * 0.5 + 1.55);
    const shopApron = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.075, 2.8), apronMat);
    shopApron.position.set(apronWorld.x, 0.058, apronWorld.z);
    shopApron.rotation.y = spec.rotY;
    shopApron.receiveShadow = true;
    shopRoot.add(shopApron);
    registerPavedApron(apronWorld.x, apronWorld.z, (w + 0.8) * 0.5, 1.45, spec.rotY);

    const roadPt = nearestRoadPoint(apronWorld.x, apronWorld.z);
    const connLen = Math.hypot(roadPt.x - apronWorld.x, roadPt.z - apronWorld.z);
    if (connLen > 0.5) {
      const connYaw = Math.atan2(roadPt.x - apronWorld.x, roadPt.z - apronWorld.z);
      const conn = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.072, connLen + 1.2), apronMat);
      conn.position.set((apronWorld.x + roadPt.x) * 0.5, 0.054, (apronWorld.z + roadPt.z) * 0.5);
      conn.rotation.y = connYaw;
      conn.receiveShadow = true;
      shopRoot.add(conn);
      registerPavedApron((apronWorld.x + roadPt.x) * 0.5, (apronWorld.z + roadPt.z) * 0.5, 1.65, (connLen + 1.2) * 0.5, connYaw);
    }

    // Register 3 closed static wall OBBs (Front, Back, Left) — RIGHT (+X) side permanently OPEN!
    const staffId = `shop_${spec.id}`;
    addStaticWallOBB(this.collisionWorld, `shop_front_${spec.id}`, spec.center.x, spec.center.z, spec.rotY, 0, d * 0.5 - 0.25, w * 0.5, 0.30);
    addStaticWallOBB(this.collisionWorld, `shop_back_${spec.id}`, spec.center.x, spec.center.z, spec.rotY, 0, -d * 0.5 + 0.11, w * 0.5, 0.14);
    addStaticWallOBB(this.collisionWorld, `shop_left_${spec.id}`, spec.center.x, spec.center.z, spec.rotY, -w * 0.5 + 0.11, 0, 0.14, d * 0.5);

    // Hired Counter Man NPC (stands on right half, collects money automatically once hired for ₹40,000!)
    const counterMan = createCounterManNPC();
    counterMan.position.set(w * 0.22, 0.16, 0.16);
    counterMan.visible = this.worldState.hasCounterMan(staffId);
    grp.add(counterMan);

    this.shops.push({
      group: shopRoot,
      staff,
      staffId,
      counterMan,
      productsGroup,
      signMat,
      spec,
      queueSlots,
      collectSpot,
      serviceSpot,
      moneyTray,
      canvas,
      ctx,
      tex,
      sprite,
      lastVal: -1,
      lastUnlocked: isUnlocked
    });
  }

  setShopLocked(shopId, locked) {
    const shop = this.shops.find((s) => s.spec.id === shopId);
    if (!shop) return;
    const isUnlocked = !locked;
    shop.staff.visible = isUnlocked;
    shop.productsGroup.visible = isUnlocked;
    setGroupGrayscale(shop.group, locked);
    if (shop.lastUnlocked !== isUnlocked) {
      shop.lastUnlocked = isUnlocked;
      const unlockPrice = getShopUnlockPrice(shop.spec.id);
      shop.signMat.map = isUnlocked
        ? makeShopSignTexture(`${shop.spec.shortLabel} • ₹${shop.spec.itemPrice}`, shop.spec.subLabel, shop.spec.roofColor, '#f5b942')
        : makeShopSignTexture(`${shop.spec.shortLabel} • LOCKED`, `UNLOCK FOR ${formatINR(unlockPrice)}`, '#1e2024', '#f3f4f6');
      shop.signMat.needsUpdate = true;
    }
  }

  updateVisuals(dt = 0.016) {
    const t = performance.now() * 0.002;
    for (let i = 0; i < this.staffMeshes.length; i++) {
      this.staffMeshes[i].rotation.y = Math.sin(t + i * 1.1) * 0.25;
    }

    for (const shop of this.shops) {
      const hired = this.worldState.hasCounterMan(shop.staffId) && this.worldState.isShopUnlocked(shop.spec.id);
      if (shop.counterMan) {
        shop.counterMan.visible = hired;
        if (hired) animateCounterMan(shop.counterMan, t, shop.spec.center.x);
      }
      const state = this.worldState.shopCounters[shop.spec.id];
      const amount = state ? state.cash : 0;
      updateMoneyTray(shop.moneyTray, amount, shop.spec.itemPrice || 100);
      shop.sprite.visible = amount > 0;
      if (shop.lastVal === amount) continue;
      shop.lastVal = amount;

      const { ctx, canvas, tex } = shop;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (amount <= 0) {
        tex.needsUpdate = true;
        continue;
      }
      ctx.fillStyle = 'rgba(12, 18, 24, 0.88)';
      ctx.beginPath();
      ctx.roundRect(8, 8, 240, 80, 16);
      ctx.fill();
      ctx.strokeStyle = '#f5b942';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#9eb0c0';
      ctx.font = 'bold 17px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shop.spec.shortLabel, 128, 34);

      ctx.fillStyle = '#f5b942';
      ctx.font = 'bold 30px Outfit, sans-serif';
      ctx.fillText(`₹${amount.toLocaleString()}`, 128, 70);
      tex.needsUpdate = true;
    }
  }
}
