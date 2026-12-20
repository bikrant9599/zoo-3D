import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function createNoiseGrid(size, seed = 1) {
  const arr = new Float32Array(size * size);
  let s = seed * 9301 + 49297;
  for (let i = 0; i < arr.length; i++) {
    s = (s * 9301 + 49297) % 233280;
    arr[i] = s / 233280;
  }
  return arr;
}

function makeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

export function createTextureLibrary() {
  const textures = {};

  // 1. Cobblestone / Flagstone Zoo Pathway Texture + Bump
  {
    const [c, ctx] = makeCanvas(512, 512);
    const [b, bctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#8b8d89';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#333333';
    bctx.fillRect(0, 0, 512, 512);

    const rows = 8;
    const cols = 8;
    const cw = 512 / cols;
    const ch = 512 / rows;
    const rng = createNoiseGrid(16, 42);

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const n = rng[(r * 11 + (col + 2)) % rng.length];
        const x = col * cw + offset + 3;
        const y = r * ch + 3;
        const w = cw - 6;
        const h = ch - 6;
        const shade = Math.floor(142 + n * 38);
        const warm = Math.floor(n * 14);
        ctx.fillStyle = `rgb(${shade + warm}, ${shade + warm - 3}, ${shade - 6})`;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 7);
        ctx.fill();

        const bShade = Math.floor(180 + n * 65);
        bctx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
        bctx.beginPath();
        bctx.roundRect(x, y, w, h, 7);
        bctx.fill();
      }
    }
    // Subtle speckle grain
    for (let i = 0; i < 4500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }

    textures.pathColor = makeTexture(c, 1, 1, true);
    textures.pathBump = makeTexture(b, 1, 1, false);
  }

  // 2. Concrete Enclosure Wall Texture
  {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#9aa0a3';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 5000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 256;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(30,35,40,0.08)';
      ctx.fillRect(x, y, 3, 2);
    }
    // Panel seams & form-tie holes
    ctx.strokeStyle = 'rgba(55,60,65,0.45)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 512; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(40,44,48,0.4)';
    for (let x = 64; x < 512; x += 128) {
      ctx.beginPath();
      ctx.arc(x - 32, 64, 3, 0, Math.PI * 2);
      ctx.arc(x + 32, 64, 3, 0, Math.PI * 2);
      ctx.arc(x - 32, 192, 3, 0, Math.PI * 2);
      ctx.arc(x + 32, 192, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Top cap weathering
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(0.75, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(45,48,35,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    textures.concrete = makeTexture(c, 2, 1, true);
  }

  // 3. Dark Steel Chain-Link / Viewing Mesh Fence (Alpha-tested!)
  {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = '#1d2731';
    ctx.lineWidth = 3.2;
    const step = 16;
    for (let i = -128; i < 256; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i + 128, 0);
      ctx.lineTo(i, 128);
      ctx.stroke();
    }
    const tex = makeTexture(c, 8, 2, true);
    textures.fenceMesh = tex;
  }

  // 4. Realistic Meadow Grass & Soil Micro-detail Texture + Bump
  {
    const [c, ctx] = makeCanvas(512, 512);
    const [b, bctx] = makeCanvas(512, 512);
    // Bright neutral-green base so vertex colors remain vibrant and natural
    ctx.fillStyle = '#c8d6b8';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, 512, 512);

    // Soft organic moss / soil patches
    for (let i = 0; i < 120; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 14 + Math.random() * 28;
      const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
      const isRich = Math.random() > 0.35;
      rg.addColorStop(0, isRich ? 'rgba(92, 138, 64, 0.24)' : 'rgba(155, 136, 94, 0.16)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thousands of fine directional grass blades & clover flecks
    for (let i = 0; i < 22000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const ang = (Math.random() - 0.5) * 1.4;
      const len = 3 + Math.random() * 6;
      const r = Math.random();
      ctx.strokeStyle = r < 0.42
        ? 'rgba(84, 132, 56, 0.38)'
        : r < 0.8
          ? 'rgba(148, 178, 96, 0.34)'
          : 'rgba(62, 98, 42, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len);
      ctx.stroke();

      bctx.strokeStyle = r < 0.5 ? 'rgba(205, 205, 205, 0.35)' : 'rgba(55, 55, 55, 0.35)';
      bctx.lineWidth = 1.1;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len);
      bctx.stroke();
    }

    textures.terrainDetail = makeTexture(c, 34, 34, true);
    textures.terrainBump = makeTexture(b, 34, 34, false);
  }

  // 5. Asphalt Parking Lot Texture
  {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#363b40';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }
    textures.asphalt = makeTexture(c, 6, 4, true);
  }

  // 6. Timber / Wood Planks
  {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#7b5336';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
      ctx.fillRect(0, y, 256, 30);
      ctx.fillStyle = '#3f2818';
      ctx.fillRect(0, y + 30, 256, 2);
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = 'rgba(40,22,10,0.14)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 18 + Math.random() * 26, 1);
    }
    textures.wood = makeTexture(c, 2, 2, true);
  }

  // 7. Roof Shingles (dark charcoal slate like lodge in reference image)
  {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#2d3136';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(0, y + 14, 256, 2);
      for (let x = ((y / 16) % 2) * 16; x < 256; x += 32) {
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
        ctx.fillRect(x, y, 30, 14);
      }
    }
    textures.shingles = makeTexture(c, 4, 3, true);
  }

  // 8. Tree Bark
  {
    const [c, ctx] = makeCanvas(128, 256);
    ctx.fillStyle = '#533e2d';
    ctx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = Math.random() > 0.4 ? 'rgba(28,18,10,0.35)' : 'rgba(110,85,62,0.22)';
      ctx.fillRect(Math.random() * 128, Math.random() * 256, 2 + Math.random() * 3, 14 + Math.random() * 35);
    }
    textures.bark = makeTexture(c, 2, 2, true);
  }

  // 9. Animal Coats (Zebra Stripes, Giraffe Spots, Tiger Stripes, Elephant Skin, Deer Fur)
  {
    // Zebra
    const [zc, zctx] = makeCanvas(256, 256);
    zctx.fillStyle = '#f2efe6';
    zctx.fillRect(0, 0, 256, 256);
    zctx.fillStyle = '#1e1c1a';
    for (let x = 0; x < 256; x += 22) {
      zctx.beginPath();
      zctx.moveTo(x, 0);
      zctx.bezierCurveTo(x + 8, 80, x - 8, 170, x + 4, 256);
      zctx.lineTo(x + 14, 256);
      zctx.bezierCurveTo(x + 2, 170, x + 18, 80, x + 11, 0);
      zctx.closePath();
      zctx.fill();
    }
    textures.zebraCoat = makeTexture(zc, 2, 1, true);

    // Giraffe
    const [gc, gctx] = makeCanvas(256, 256);
    gctx.fillStyle = '#ebd39e';
    gctx.fillRect(0, 0, 256, 256);
    gctx.fillStyle = '#8b4d23';
    for (let y = 12; y < 256; y += 34) {
      for (let x = 12; x < 256; x += 34) {
        const ox = (Math.random() - 0.5) * 10;
        const oy = (Math.random() - 0.5) * 10;
        gctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * Math.PI * 2;
          const rad = 11 + Math.random() * 4;
          const px = x + ox + Math.cos(ang) * rad;
          const py = y + oy + Math.sin(ang) * rad;
          if (a === 0) gctx.moveTo(px, py);
          else gctx.lineTo(px, py);
        }
        gctx.closePath();
        gctx.fill();
      }
    }
    textures.giraffeCoat = makeTexture(gc, 2, 2, true);

    // Tiger
    const [tc, tctx] = makeCanvas(256, 256);
    const grad = tctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#d87324');
    grad.addColorStop(0.7, '#e28836');
    grad.addColorStop(1, '#f3e5d2');
    tctx.fillStyle = grad;
    tctx.fillRect(0, 0, 256, 256);
    tctx.fillStyle = '#1d1815';
    for (let x = 8; x < 256; x += 24) {
      tctx.beginPath();
      tctx.moveTo(x, 0);
      tctx.lineTo(x + 9, 0);
      tctx.lineTo(x + 4 + (Math.random() - 0.5) * 10, 180 + Math.random() * 45);
      tctx.closePath();
      tctx.fill();
    }
    textures.tigerCoat = makeTexture(tc, 2, 1, true);

    // Elephant wrinkled hide
    const [ec, ectx] = makeCanvas(256, 256);
    ectx.fillStyle = '#605c57';
    ectx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      ectx.fillStyle = Math.random() > 0.5 ? 'rgba(30,28,26,0.22)' : 'rgba(130,124,116,0.14)';
      ectx.fillRect(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 24, 1.5);
    }
    textures.elephantHide = makeTexture(ec, 3, 2, true);

    // Water normal/ripple canvas
    const [wc, wctx] = makeCanvas(256, 256);
    wctx.fillStyle = '#8080ff';
    wctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 320; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 8 + Math.random() * 18;
      const rg = wctx.createRadialGradient(x, y, 1, x, y, r);
      rg.addColorStop(0, 'rgba(145, 160, 255, 0.35)');
      rg.addColorStop(0.6, 'rgba(110, 115, 255, 0.2)');
      rg.addColorStop(1, 'rgba(128, 128, 255, 0)');
      wctx.fillStyle = rg;
      wctx.beginPath();
      wctx.arc(x, y, r, 0, Math.PI * 2);
      wctx.fill();
    }
    textures.waterNormal = makeTexture(wc, 4, 4, false);
  }

  return textures;
}
