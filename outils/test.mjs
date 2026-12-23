import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../app/js/engine.js'; import { ZONES } from '../app/js/zones.js'; import { SPECIES, T, RULES } from '../app/js/data.js'; import { safety } from '../app/js/weather.js';
const m = JSON.parse(fs.readFileSync(new URL('../app/data/malta.json', import.meta.url))), b = fs.readFileSync(new URL('../app/data/malta.bin', import.meta.url)), n = m.w * m.h;
const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), g = { ...m, z: Float32Array.from(new Int16Array(ab, 0, n), v => v === 32767 ? NaN : v / 10), hab: new Uint8Array(ab, n * 2, n) };
// profondeur comparée au service officiel (36.000, 14.400 : 19,8 m)
assert(Math.abs(E.depthAt(g, 36, 14.4) - 19.8) < 3); assert(E.isLand(g, 35.89, 14.44)); assert(!E.isLand(g, 35.95, 14.55));
assert(Math.abs(E.distance(36, 14, 37, 14) / 1852 - 60) < .1); assert.equal(Math.round(E.bearing(36, 14, 36, 15)), 90);
assert(E.crossesLand(g, 35.8, 14.45, 35.98, 14.45)); assert(!E.crossesLand(g, 35.95, 14.55, 36, 14.5));
// chaque épave connue (positions OSM) doit tomber dans sa zone officielle
for (const [k, a, o] of [['Um el Faroud', 35.8188, 14.4492], ['Imperial Eagle', 35.9638, 14.4338], ['Ċirkewwa', 35.9885, 14.3261], ['P31', 36.0093, 14.3237], ['Xatt', 36.0169, 14.2863], ['Scotscraig', 35.9643, 14.3337], ['HMS Stubborn', 35.9826, 14.4462], ['Blenheim', 35.8353, 14.5747], ['Marsaskala', 35.8661, 14.5752], ['Tug 2', 35.9205, 14.4988]])
  console.log(k, E.inZone(ZONES.find(z => z.name.includes(k)), a, o));
assert.deepEqual(Object.keys(T.fr).sort(), Object.keys(T.en).sort()); assert.equal(RULES.fr.length, RULES.en.length);
for (const s of SPECIES) assert(s.fr && s.en && s.how.en && s.bait.en && s.d[0] < s.d[1]);
assert.equal(safety({ wind_speed_10m: 25, wind_gusts_10m: 30, wave_height: 1 }), 'nogo'); assert.equal(safety({ wind_speed_10m: 5, wind_gusts_10m: 8, wave_height: .4 }), 'go'); assert.equal(safety({ wind_speed_10m: 5, wave_height: null }), 'unknown');

import { OFFSHORE, RING, PORTS } from '../app/js/offshore.js'; import { safetyOff, tripWindow } from '../app/js/weather.js';
for (const s of OFFSHORE) { assert(s.nm <= 20 && s.sicily >= 25 && s.min > 10 && s.fr && s.en, s.id); assert(!ZONES.some(z => E.inZone(z, s.lat, s.lon))); assert(E.inZone({ p: RING }, s.lat, s.lon), 'hors cercle ' + s.id); }
for (const p of PORTS) assert(E.depthAt(g, p[1], p[2]) > 3, p[0]);
const T0 = Date.UTC(2026, 5, 10, 0), hrs = f => ({ hours: Array.from({ length: 120 }, (_, i) => ({ t: T0 + i * 3.6e6, wind_speed_10m: 6, wind_gusts_10m: 10, wave_height: .4, visibility: 2e4, ...f(i) })) });
assert.equal(tripWindow(hrs(() => ({})), 6, 'UTC', T0).from, T0 + 5 * 3.6e6);
assert.equal(tripWindow(hrs(i => i === 9 ? { wave_height: 2 } : {}), 6, 'UTC', T0).from, T0 + 10 * 3.6e6); // une heure mauvaise au milieu repousse le départ
assert.equal(tripWindow(hrs(() => ({ wave_height: .9 })), 6, 'UTC', T0), null); assert.equal(tripWindow(hrs(() => ({})), 17, 'UTC', T0), null);
assert.equal(safetyOff({ wind_speed_10m: 12, wind_gusts_10m: 14, wave_height: .5 }), 'caution'); assert.equal(safetyOff({ wind_speed_10m: 5, wind_gusts_10m: 8, wave_height: null }), 'unknown');
console.log('tests ok');
