// Fabrique app/data/malta.bin (relief en décimètres puis habitats) et liste les spots.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { parseTiff, habitatFromRGBA, findSpots, inZone } from '../app/js/engine.js'; import { ZONES } from '../app/js/zones.js';
const D = new URL('.', import.meta.url), b = fs.readFileSync(new URL('bathy.tif', D));
const g = parseTiff(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const px = f => execFileSync('python', ['-c', 'import sys;from PIL import Image;sys.stdout.buffer.write(Image.open(sys.argv[1]).convert("RGBA").tobytes())', new URL(f, D).pathname.slice(1).replaceAll('%20', ' ')], { maxBuffer: 1e8 });
g.hab = habitatFromRGBA(px('msfd.png'), g.w * g.h, px('grass.png'));
const z = Int16Array.from(g.z, v => Number.isFinite(v) ? Math.max(-32000, Math.min(32000, Math.round(v * 10))) || (v < 0 ? -1 : 1) : 32767);
fs.writeFileSync(new URL('../app/data/malta.bin', D), Buffer.concat([Buffer.from(z.buffer), Buffer.from(g.hab)]));
fs.writeFileSync(new URL('../app/data/malta.json', D), JSON.stringify({ w: g.w, h: g.h, west: g.west, north: g.north, dx: g.dx, dy: g.dy }));
const cnt = {}; g.hab.forEach(v => cnt[v] = (cnt[v] || 0) + 1);
console.log(g.w, g.h, g.west, g.north, g.dx, g.dy, cnt);
console.time('spots'); const s = findSpots(g, { limit: 45, exclude: (a, o) => ZONES.some(q => inZone(q, a, o)) }); console.timeEnd('spots');
for (const o of s) console.log(o.lat.toFixed(4), o.lon.toFixed(4), o.kind, 'd' + o.depth.toFixed(0), 'rel' + o.relief.toFixed(0), 'prom' + o.prom.toFixed(0), 'rock' + o.rock.toFixed(2), 'gr' + o.grass.toFixed(2), 's' + o.score.toFixed(2));
