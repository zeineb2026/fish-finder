// Moteur Fish Finder : lecture du relief, calcul des zones à potentiel, abri au vent.
// Aucune dépendance, utilisable dans le navigateur et dans Node.

export const HAB = { NONE: 0, ROCK: 1, SAND: 2, COARSE: 3, MIXED: 4, MUD: 5, GRASS: 6 };

// Couleurs de la légende EMODnet (EUSeaMap 2025, MSFD) vers nos classes.
const LEGEND = {
  '823700': 3, '0028be': 4, '00a884': 5, 'ff0000': 1, 'e6e600': 2, 'a0501e': 3, '0050f0': 4,
  '78c800': 5, 'ff7878': 1, 'c8aa00': 2, 'be693c': 3, '3c78ff': 4, 'd3ffbe': 5, 'ffc8c8': 1,
  'ffffbe': 2, '8200b9': 5, 'ff73df': 1, 'be1eff': 5, 'e8ccff': 1,
};
export function habitatFromRGBA(rgba, n, grass) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (grass && grass[o + 3] > 128) { out[i] = HAB.GRASS; continue; }
    if (rgba[o + 3] < 128) continue;
    const hex = ((1 << 24) | (rgba[o] << 16) | (rgba[o + 1] << 8) | rgba[o + 2]).toString(16).slice(1);
    out[i] = LEGEND[hex] || 0;
  }
  return out;
}

// GeoTIFF float32 non compressé, tel que renvoyé par le WCS d'EMODnet.
export function parseTiff(buf) {
  const v = new DataView(buf), le = v.getUint16(0) === 0x4949;
  const u16 = o => v.getUint16(o, le), u32 = o => v.getUint32(o, le);
  if (u16(2) !== 42) throw new Error('not a tiff');
  const size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8 }, t = {};
  let p = u32(4);
  for (let n = u16(p), i = 0, e = p + 2; i < n; i++, e += 12) {
    const type = u16(e + 2), cnt = u32(e + 4), len = (size[type] || 1) * cnt;
    const at = len <= 4 ? e + 8 : u32(e + 8), a = [];
    for (let k = 0; k < cnt && k < 1e5; k++)
      a.push(type === 3 ? u16(at + 2 * k) : type === 4 ? u32(at + 4 * k) : type === 12 ? v.getFloat64(at + 8 * k, le) : v.getUint8(at + k));
    t[u16(e)] = a;
  }
  if ((t[259]?.[0] ?? 1) !== 1 || t[258][0] !== 32) throw new Error('unsupported tiff');
  const w = t[256][0], h = t[257][0], z = new Float32Array(w * h).fill(NaN);
  const tiled = !!t[322], tw = tiled ? t[322][0] : w, th = tiled ? t[323][0] : (t[278]?.[0] ?? h);
  const off = tiled ? t[324] : t[273], across = Math.ceil(w / tw);
  off.forEach((o, i) => {
    const x0 = (i % across) * tw, y0 = Math.floor(i / across) * th;
    for (let y = 0; y < th && y0 + y < h; y++) for (let x = 0; x < tw && x0 + x < w; x++) {
      const q = o + 4 * (y * tw + x);
      if (q + 4 <= buf.byteLength) z[(y0 + y) * w + x0 + x] = v.getFloat32(q, le);
    }
  });
  const s = t[33550], tie = t[33922], m = t[34264];
  if (m) return { w, h, z, west: m[3], north: m[7], dx: m[0], dy: -m[5] };
  return { w, h, z, west: tie[3], north: tie[4], dx: s[0], dy: s[1] };
}

export const cell = (g, lat, lon) => {
  const x = Math.floor((lon - g.west) / g.dx), y = Math.floor((g.north - lat) / g.dy);
  return x < 0 || y < 0 || x >= g.w || y >= g.h ? -1 : y * g.w + x;
};
export const depthAt = (g, lat, lon) => { const i = cell(g, lat, lon); return i < 0 || !(g.z[i] < 0) ? null : -g.z[i]; };
export const isLand = (g, lat, lon) => { const i = cell(g, lat, lon); return i >= 0 && !(g.z[i] < 0); };

const R = 6371008.8, rad = Math.PI / 180;
export function distance(a, b, c, d) {
  const x = Math.sin((c - a) * rad / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin((d - b) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export function bearing(a, b, c, d) {
  const y = Math.sin((d - b) * rad) * Math.cos(c * rad);
  const x = Math.cos(a * rad) * Math.sin(c * rad) - Math.sin(a * rad) * Math.cos(c * rad) * Math.cos((d - b) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}
export function offset(lat, lon, brg, m) {
  return [lat + m * Math.cos(brg * rad) / 111195, lon + m * Math.sin(brg * rad) / (111195 * Math.cos(lat * rad))];
}

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// Analyse d'une cellule : relief, tête de roche, nature du fond.
export function analyse(g, x, y) {
  const { w, h, z, hab } = g, d = -z[y * w + x];
  if (!(d > 0)) return null;
  let min = d, max = d, wet = 0, rock = 0, grass = 0, sand = 0, known = 0;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const q = Y * w + X, e = -z[q]; if (!(e > 0)) continue;
    wet++; if (e < min) min = e; if (e > max) max = e;
    const c = hab ? hab[q] : 0; if (c) known++;
    if (c === HAB.ROCK) rock++; else if (c === HAB.GRASS) grass++; else if (c === HAB.SAND || c === HAB.COARSE) sand++;
  }
  let sum = 0, n = 0, deeper = 0;
  for (let k = 0; k < 16; k++) {
    const X = Math.round(x + 7 * Math.cos(k * Math.PI / 8)), Y = Math.round(y + 7 * Math.sin(k * Math.PI / 8));
    if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const e = -z[Y * w + X]; if (e > 0) { sum += e; n++; if (e > d * 1.12 + 2) deeper++; }
  }
  const prom = n > 12 ? sum / n - d : 0, relief = max - min;
  rock /= wet; grass /= wet; sand /= wet;
  const sRelief = clamp(relief / (22 + .55 * d)), sProm = clamp(prom / (14 + .3 * d));
  const edge = grass > 0 ? clamp(1 - Math.abs(grass - .5) * 2) : 0;
  const fDepth = d < 4 ? 0 : d < 10 ? (d - 4) / 6 : d < 90 ? 1 : clamp(1 - (d - 90) / 110);
  const score = fDepth * clamp(.15 + .38 * sRelief + .27 * sProm + .22 * rock + .12 * edge);
  const kind = deeper >= 12 && prom > 4 ? 'pinnacle' : relief > 25 && sRelief > .35 ? 'dropoff' : grass > .25 ? 'meadow' : rock > .4 ? 'reef' : 'slope';
  return { depth: d, min, max, relief, prom, rock, grass, sand, known: known / wet, score, kind };
}

// Meilleures zones, espacées d'au moins `gap` mètres.
export function findSpots(g, { limit = 40, gap = 1400, minScore = .4, exclude = () => false, bounds } = {}) {
  const c = [];
  for (let y = 3; y < g.h - 3; y++) for (let x = 3; x < g.w - 3; x++) {
    if (!(g.z[y * g.w + x] < -4) || g.z[y * g.w + x] < -200) continue;
    const lat = g.north - (y + .5) * g.dy, lon = g.west + (x + .5) * g.dx;
    if (bounds && (lat < bounds[0] || lat > bounds[2] || lon < bounds[1] || lon > bounds[3])) continue;
    const a = analyse(g, x, y);
    if (a && a.score >= minScore) c.push({ lat, lon, ...a });
  }
  c.sort((a, b) => b.score - a.score);
  const out = [];
  for (const s of c) {
    if (out.length >= limit) break;
    if (exclude(s.lat, s.lon) || out.some(o => distance(o.lat, o.lon, s.lat, s.lon) < gap)) continue;
    out.push(s);
  }
  return out;
}

// Une terre au vent à moins de 6 km protège le spot. `from` : direction d'où vient le vent.
export function sheltered(g, lat, lon, from) {
  let hit = 0;
  for (const da of [-20, 0, 20]) for (let m = 150; m <= 6000; m += 100)
    if (isLand(g, ...offset(lat, lon, from + da, m))) { hit++; break; }
  return hit >= 2;
}
// Le trajet direct coupe-t-il la terre ?
export function crossesLand(g, a, b, c, d) {
  const D = distance(a, b, c, d), n = Math.ceil(D / 80); let run = 0;
  for (let i = 1; i < n; i++) {
    if (isLand(g, a + (c - a) * i / n, b + (d - b) * i / n)) { if (++run > 1) return true; } else run = 0;
  }
  return false;
}
export function inZone(z, lat, lon) {
  if (z.r) return distance(lat, lon, z.c[0], z.c[1]) <= z.r;
  let k = false; const p = z.p;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][0] > lat) !== (p[j][0] > lat) && lon < (p[j][1] - p[i][1]) * (lat - p[i][0]) / (p[j][0] - p[i][0]) + p[i][1]) k = !k;
  return k;
}
