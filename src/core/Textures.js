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
    const [c, ctx] = makeCanvas(256, 256);
    const [b, bctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#8b8d89';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#333333';
    bctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const cols = 8;
    const cw = 256 / cols;
    const ch = 256 / rows;
    const rng = createNoiseGrid(16, 42);

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const n = rng[(r * 11 + (col + 2)) % rng.length];
        const x = col * cw + offset + 1.5;
        const y = r * ch + 1.5;
        const w = cw - 3;
        const h = ch - 3;
        const shade = Math.floor(142 + n * 38);
        const warm = Math.floor(n * 14);
        ctx.fillStyle = `rgb(${shade + warm}, ${shade + warm - 3}, ${shade - 6})`;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 4);
        ctx.fill();

        const bShade = Math.floor(180 + n * 65);
        bctx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
        bctx.beginPath();
        bctx.roundRect(x, y, w, h, 4);
        bctx.fill();
      }
    }
    // Subtle speckle grain
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 1.5, 1.5);
    }

    textures.pathColor = makeTexture(c, 1, 1, true);
    textures.pathBump = makeTexture(b, 1, 1, false);

    // Derive physical roughness & crevice AO maps from flagstone layout
    const [pr, prctx] = makeCanvas(256, 256);
    const [pa, pactx] = makeCanvas(256, 256);
    prctx.drawImage(b, 0, 0);
    prctx.fillStyle = 'rgba(255,255,255,0.65)';
    prctx.fillRect(0, 0, 256, 256);
    // Bright stones -> smoother worn surface (lower roughness ~0.68), dark joints -> rough (1.0)
    prctx.globalCompositeOperation = 'difference';
    prctx.drawImage(b, 0, 0);
    prctx.globalCompositeOperation = 'source-over';
    prctx.fillStyle = 'rgba(175,175,175,0.38)';
    prctx.fillRect(0, 0, 256, 256);

    pactx.fillStyle = '#5a5a5a';
    pactx.fillRect(0, 0, 256, 256);
    pactx.globalAlpha = 0.85;
    pactx.drawImage(b, 0, 0);
    pactx.globalAlpha = 1.0;

    textures.pathRoughness = makeTexture(pr, 1, 1, false);
    textures.pathAO = makeTexture(pa, 1, 1, false);
    textures.pathAO.channel = 0; // Three.js r151+ reads aoMap from channel 1 by default; use primary UV (0)!
  }

  // 2. Concrete Enclosure Wall Texture
  {
    const [c, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = '#9aa0a3';
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 128;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(30,35,40,0.08)';
      ctx.fillRect(x, y, 2, 1.5);
    }
    // Panel seams & form-tie holes
    ctx.strokeStyle = 'rgba(55,60,65,0.45)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(40,44,48,0.4)';
    for (let x = 32; x < 256; x += 64) {
      ctx.beginPath();
      ctx.arc(x - 16, 32, 2, 0, Math.PI * 2);
      ctx.arc(x + 16, 32, 2, 0, Math.PI * 2);
      ctx.arc(x - 16, 96, 2, 0, Math.PI * 2);
      ctx.arc(x + 16, 96, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Top cap weathering
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(0.75, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(45,48,35,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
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

  // 4. Realistic Meadow Grass & Soil Micro-detail Texture + Bump (512x512 layered turf!)
  {
    const [c, ctx] = makeCanvas(512, 512);
    const [b, bctx] = makeCanvas(512, 512);
    // Natural muted meadow-green base (avoids overly bright/plastic lawn look!)
    ctx.fillStyle = '#bac9a8';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#727272';
    bctx.fillRect(0, 0, 512, 512);

    let gSeed = 2026;
    const gRand = () => {
      gSeed = (gSeed * 1664525 + 1013904223) >>> 0;
      return gSeed / 4294967296;
    };

    // Soft organic moss, humus soil & sun-warmed turf mottling
    for (let i = 0; i < 160; i++) {
      const x = gRand() * 512;
      const y = gRand() * 512;
      const r = 16 + gRand() * 38;
      const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
      const roll = gRand();
      rg.addColorStop(
        0,
        roll < 0.42
          ? 'rgba(76, 120, 52, 0.24)'
          : roll < 0.72
            ? 'rgba(138, 122, 82, 0.16)'
            : 'rgba(128, 158, 86, 0.2)'
      );
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const bg = bctx.createRadialGradient(x, y, 2, x, y, r);
      bg.addColorStop(0, roll < 0.5 ? 'rgba(155,155,155,0.18)' : 'rgba(80,80,80,0.18)');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      bctx.fillStyle = bg;
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }

    // Fine multi-direction turf blades, dry thatch flecks & tiny clover spots
    for (let i = 0; i < 22000; i++) {
      const x = gRand() * 512;
      const y = gRand() * 512;
      const ang = (gRand() - 0.5) * 1.9;
      const len = 3 + gRand() * 5.5;
      const r = gRand();
      ctx.strokeStyle =
        r < 0.34
          ? 'rgba(72, 114, 48, 0.42)'
          : r < 0.66
            ? 'rgba(126, 156, 82, 0.36)'
            : r < 0.88
              ? 'rgba(56, 88, 38, 0.38)'
              : 'rgba(164, 146, 98, 0.28)';
      ctx.lineWidth = r < 0.2 ? 1.5 : 1.05;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len);
      ctx.stroke();

      if ((i & 1) === 0) {
        bctx.strokeStyle = r < 0.5 ? 'rgba(218, 218, 218, 0.36)' : 'rgba(48, 48, 48, 0.36)';
        bctx.lineWidth = 1.05;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len);
        bctx.stroke();
      }
    }

    // Tiny scattered clover leaflets for up-close botanical realism
    for (let i = 0; i < 260; i++) {
      const cx = gRand() * 512;
      const cy = gRand() * 512;
      ctx.fillStyle = gRand() > 0.3 ? 'rgba(88, 134, 62, 0.34)' : 'rgba(162, 184, 128, 0.3)';
      for (let lf = 0; lf < 3; lf++) {
        const a = (lf / 3) * Math.PI * 2 + cx * 0.05;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 2.1, cy + Math.sin(a) * 2.1, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    textures.terrainDetail = makeTexture(c, 36, 36, true);
    textures.terrainBump = makeTexture(b, 36, 36, false);

    // Derive physical terrain roughness (matte grass & damp earth variation) + subtle AO + displacement
    const [tr, trctx] = makeCanvas(256, 256);
    trctx.fillStyle = '#e0e0e0'; // High base roughness (~0.88) so grass never looks plastic!
    trctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      const x = gRand() * 256;
      const y = gRand() * 256;
      const rad = 10 + gRand() * 24;
      const rg = trctx.createRadialGradient(x, y, 2, x, y, rad);
      rg.addColorStop(0, gRand() < 0.5 ? 'rgba(195,195,195,0.36)' : 'rgba(250,250,250,0.42)');
      rg.addColorStop(1, 'rgba(224,224,224,0)');
      trctx.fillStyle = rg;
      trctx.beginPath();
      trctx.arc(x, y, rad, 0, Math.PI * 2);
      trctx.fill();
    }
    const [ta, tactx] = makeCanvas(256, 256);
    tactx.fillStyle = '#f2f2f2';
    tactx.fillRect(0, 0, 256, 256);
    tactx.globalAlpha = 0.28;
    tactx.drawImage(b, 0, 0, 256, 256);
    tactx.globalAlpha = 1.0;

    textures.terrainRoughness = makeTexture(tr, 36, 36, false);
    textures.terrainAO = makeTexture(ta, 36, 36, false);
    textures.terrainAO.channel = 0;
    textures.terrainDisplacement = textures.terrainBump;
  }

  // 5. Asphalt Parking Lot Texture
  {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#363b40';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4500; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 1.5, 1.5);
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
    // Roughness map for bark (deep fissures rougher than sunlit ridge bark)
    const [br, brctx] = makeCanvas(64, 128);
    brctx.drawImage(c, 0, 0, 64, 128);
    brctx.fillStyle = 'rgba(218,218,218,0.68)';
    brctx.fillRect(0, 0, 64, 128);
    textures.barkRoughness = makeTexture(br, 2, 2, false);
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
    const [wc, wctx] = makeCanvas(128, 128);
    wctx.fillStyle = '#8080ff';
    wctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 140; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 128;
      const r = 4 + Math.random() * 9;
      const rg = wctx.createRadialGradient(x, y, 0.5, x, y, r);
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
