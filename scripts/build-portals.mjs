// Builds clean, self-contained HTML5 portal packages for Poki, CrazyGames & itch.io.
// Uses pure Node.js zlib + ZIP writer so every entry path uses POSIX '/' separators
// (required by Linux unzip servers on Poki, CrazyGames, and itch.io).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const OUT_ZIPS = path.join(ROOT, 'builds');
const STRIP_FOR_PORTAL = new Set(['og-image.png', 'robots.txt', 'sitemap.xml', 'ads.txt']);

// Standard IEEE CRC32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function walkFiles(dir, base = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full, base));
    else results.push({ full, rel: path.relative(base, full).replace(/\\/g, '/') });
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel));
}

function writeZip(files, zipPath) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const f of files) {
    const raw = fs.readFileSync(f.full);
    const nameBuf = Buffer.from(f.rel, 'utf8');
    const crc = crc32(raw);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const useDeflate = compressed.length < raw.length;
    const data = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0x5421, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(data.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    localParts.push(lfh, nameBuf, data);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0x5421, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(data.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);
    centralParts.push(cdh, nameBuf);

    offset += lfh.length + nameBuf.length + data.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  fs.writeFileSync(zipPath, Buffer.concat([...localParts, centralBuf, eocd]));
}

function buildOne(platform) {
  console.log(`\n=== Building portal target: ${platform} ===`);
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  execFileSync(process.execPath, [viteBin, 'build'], {
    stdio: 'inherit',
    env: { ...process.env, VITE_PLATFORM: platform }
  });

  const outDir = path.join(ROOT, 'dist-portal', platform);
  // Remove SEO-only files not needed inside portal iframes
  for (const name of STRIP_FOR_PORTAL) {
    const p = path.join(outDir, name);
    if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  }
  // Keep playgama-bridge-config.json only in Playgama builds
  if (platform !== 'playgama') {
    const cfg = path.join(outDir, 'playgama-bridge-config.json');
    if (fs.existsSync(cfg)) fs.rmSync(cfg, { force: true });
  }

  const files = walkFiles(outDir);
  const rawTotal = files.reduce((s, f) => s + fs.statSync(f.full).size, 0);
  const zipPath = path.join(OUT_ZIPS, `wildpark-tycoon-${platform}.zip`);
  writeZip(files, zipPath);
  const zipSize = fs.statSync(zipPath).size;

  console.log(
    `ZIP ready: ${path.relative(ROOT, zipPath)} | ${files.length} files | raw ${(rawTotal / 1024).toFixed(1)} KB | zip ${(zipSize / 1024).toFixed(1)} KB`
  );
  return { platform, files: files.map((f) => f.rel), rawTotal, zipSize, zipPath };
}

const ALL_TARGETS = ['playgama', 'poki', 'crazygames', 'itch', 'gamemonetize'];
const arg = (process.argv[2] || 'all').toLowerCase();
const targets = arg === 'all' ? ALL_TARGETS : [arg];
for (const t of targets) {
  if (!ALL_TARGETS.includes(t)) {
    throw new Error(`Unknown portal target: ${t}`);
  }
  buildOne(t);
}
