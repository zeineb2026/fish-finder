// Zone du large, 35,3–36,9 N et 13,6–15,2 E, maille divisée par deux (environ 230 m).
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { parseTiff, habitatFromRGBA } from '../app/js/engine.js';
const D = new URL('.', import.meta.url), load = k => { const b = fs.readFileSync(new URL(`large-${k}.tif`, D)), g = parseTiff(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); g.hab = habitatFromRGBA(execFileSync('python', ['-c', 'import sys;from PIL import Image;sys.stdout.buffer.write(Image.open(sys.argv[1]).convert("RGBA").tobytes())', fileURLToPath(new URL(`large-${k}.png`, D))], { maxBuffer: 1e8 }), g.w * g.h); return g; };
const N = load('n'), S = load('s'), w = N.w / 2, h = (N.h + S.h) / 2, z = new Int16Array(w * h), hab = new Uint8Array(w * h);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const g = y * 2 < N.h ? N : S, Y = y * 2 - (g === S ? N.h : 0); let s = 0, n = 0, land = 0;
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = g.z[(Y + b) * g.w + x * 2 + a]; if (Number.isFinite(v)) { s += v; n++; if (v >= 0) land++; } }
  z[y * w + x] = !n ? 32767 : land >= 2 ? Math.max(1, Math.round(Math.abs(s / n) * 10)) : Math.min(-1, Math.round(s / n * 10));
  hab[y * w + x] = g.hab[Y * g.w + x * 2];
}
fs.writeFileSync(new URL('../app/data/large.bin', D), Buffer.concat([Buffer.from(z.buffer), Buffer.from(hab)]));
const m = { w, h, west: N.west, north: N.north, dx: N.dx * 2, dy: N.dy * 2 }; fs.writeFileSync(new URL('../app/data/large.json', D), JSON.stringify(m));
let mn = 0, land = 0; z.forEach(v => { if (v < mn) mn = v; if (v > 0) land++; }); const c = {}; hab.forEach(v => c[v] = (c[v] || 0) + 1); console.log(m, 'max', mn / 10, 'terre', land, c, 'raccord', N.north - N.h * N.dy, S.north);
