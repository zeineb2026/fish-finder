import { analyse, parseTiff, habitatFromRGBA, cell, depthAt, distance, bearing, offset, findSpots, sheltered, crossesLand, inZone } from './engine.js';
import { ZONES } from './zones.js';
import { PLACES, AVOID, SPECIES, HAZARDS, RULES, T } from './data.js';
import { loadWeather, rate, safety, goodWindow, safetyOff, tripWindow } from './weather.js';
import { OFFSHORE, RING, PORTS } from './offshore.js';
import { fishArt, icon } from './art.js';
import { allCatches, saveCatch, deleteCatch, shrink } from './db.js';

const $ = s => document.querySelector(s), L = window.L, NM = 1852;
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('ff.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('ff.' + k, JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } } };
let lang = store.get('lang', (navigator.language || 'fr').startsWith('en') ? 'en' : 'fr');
const t = k => T[lang][k];
const num = (v, d = 0) => v == null || Number.isNaN(v) ? '–' : v.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const time = (d, o = { hour: '2-digit', minute: '2-digit' }) => new Date(d).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { ...o, timeZone: st.tz });
const st = { tab: 'today', catches: [], mine: store.get('mine', []), spots: [], sel: null, me: null, wx: null, grid: null, grids: [], sort: 'top', target: null, heading: null, watch: null, tz: undefined };
const MALTA = [35.93, 14.4], inMalta = (a, o) => a > 35.6 && a < 36.2 && o > 14 && o < 15;
const dirs = { fr: ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'], en: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] };
const short = { fr: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
const oct = b => Math.round(b / 45) % 8;
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const grade = v => v >= .85 ? 3 : v >= .7 ? 2 : v >= .5 ? 1 : 0;
const month = () => new Date().getMonth() + 1;
function toast(m, ms = 4500) { const e = $('#toast'); e.textContent = m; e.className = 'on'; clearTimeout(toast.h); toast.h = setTimeout(() => e.className = '', ms); }
const dmm = (v, p) => { const a = Math.abs(v), d = Math.floor(a + 1e-9); return `${d}°${((a - d) * 60).toFixed(3)}′ ${p[v < 0 ? 1 : 0]}`; };

/* ---------- Carte ---------- */
const map = L.map('map', { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 17 }).setView(MALTA, innerWidth < 799.02 ? 10 : 11);
map.attributionControl.setPrefix(false);
const wms = L.tileLayer.wms('https://ows.emodnet-bathymetry.eu/wms', { layers: 'emodnet:mean_atlas_land', format: 'image/png', className: 'emod', attribution: 'EMODnet Bathymetry, Seabed Habitats' }).addTo(map);
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 17 });
const zoneLayer = L.layerGroup().addTo(map), spotLayer = L.layerGroup().addTo(map), meLayer = L.layerGroup().addTo(map), route = L.layerGroup().addTo(map);
let reliefLayer, habLayer, scanLayer, largeLayer;
const ringLayer = L.polygon(RING, { color: '#FFD23F', weight: 3, dashArray: '10 8', fill: false, interactive: false });
if (innerWidth >= 799.02) L.control.zoom({ position: 'topright' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

const RAMP = [[0, 178, 245, 226], [8, 98, 230, 215], [20, 38, 201, 214], [40, 24, 158, 214], [70, 30, 112, 200], [110, 44, 74, 172], [180, 45, 47, 128], [400, 24, 24, 78], [1500, 12, 12, 44]];
function ramp(d) { let i = 1; while (i < RAMP.length - 1 && d > RAMP[i][0]) i++; const a = RAMP[i - 1], b = RAMP[i], k = Math.min(1, (d - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(n => a[n] + (b[n] - a[n]) * k); }
const HCOL = { 1: [255, 107, 74], 2: [255, 214, 92], 3: [224, 160, 80], 4: [160, 130, 200], 5: [140, 120, 110], 6: [70, 200, 90] };
function paint(g, mode) {
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h; const x = c.getContext('2d'), im = x.createImageData(g.w, g.h), F = 26;
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
    const q = j * g.w + i, z = g.z[q], o = q * 4; let r, a = 255;
    if (mode === 'hab') { r = HCOL[g.hab[q]]; if (!r || !(z < 0)) continue; a = 190; }
    else {
      const e = g.z[q + (i < g.w - 1 ? 1 : 0)], s = g.z[q + (j < g.h - 1 ? g.w : 0)], land = !(z < 0);
      const k = 1 + Math.max(-.28, Math.min(.28, ((z - e) + (z - s)) * (land ? .012 : .014) || 0));
      r = land ? [244 - Math.min(40, z * .16 || 0), 222 - Math.min(40, z * .2 || 0), 170 - Math.min(40, z * .2 || 0)] : ramp(-z); r = r.map(v => Math.min(255, v * k));
      a = 255 * Math.min(1, Math.min(i, j, g.w - 1 - i, g.h - 1 - j) / F);
    }
    im.data[o] = r[0]; im.data[o + 1] = r[1]; im.data[o + 2] = r[2]; im.data[o + 3] = a;
  }
  x.putImageData(im, 0, 0);
  return L.imageOverlay(c.toDataURL(), [[g.north - g.h * g.dy, g.west], [g.north, g.west + g.w * g.dx]], { opacity: 1, className: 'relief' });
}
const layers = store.get('layers', { hab: false, osm: false });
function applyLayers() {
  layers.osm ? (osm.addTo(map), wms.remove(), largeLayer?.remove(), reliefLayer?.remove(), scanLayer?.remove()) : (osm.remove(), wms.addTo(map), largeLayer?.addTo(map), reliefLayer?.addTo(map), scanLayer?.addTo(map));
  layers.hab ? habLayer?.addTo(map) : habLayer?.remove(); store.set('layers', layers);
}
function drawZones() {
  zoneLayer.clearLayers();
  for (const z of ZONES) {
    const o = { color: z.strict ? '#E4362B' : '#FF8A1F', weight: 2, fillOpacity: .32, dashArray: z.strict ? null : '5 4' };
    (z.r ? L.circle(z.c, { ...o, radius: z.r }) : L.polygon(z.p, o)).bindPopup(`<b>${z.name}</b><br>${t(z.strict ? 'zoneA' : 'zoneB')}`).addTo(zoneLayer);
  }
}

/* ---------- Spots ---------- */
const avoid = (a, o) => AVOID.some(v => distance(a, o, v[0], v[1]) < v[2]) || ZONES.some(z => inZone(z, a, o) || distance(a, o, ...(z.c || z.p[0])) < 250);
const gridOf = (a, o) => st.grids.find(g => cell(g, a, o) >= 0);
function label(s) {
  if (s.mine || s.port) return { name: s.name, sub: t('mySpot') };
  if (s.off) return { name: s[lang], sub: t(s.kind) };
  if (!inMalta(s.lat, s.lon)) return { name: t(s.kind), sub: `${dmm(s.lat, 'NS')}  ${dmm(s.lon, 'EW')}` };
  let b = null; for (const p of PLACES) { const d = distance(p[1], p[2], s.lat, s.lon); if (!b || d < b.d) b = { p, d }; }
  if (b.d < 450) return { name: b.p[0], sub: t(s.kind) };
  const k = dirs[lang][oct(bearing(b.p[1], b.p[2], s.lat, s.lon))];
  const vowel = lang === 'fr' && /^[eo]/.test(k), where = lang === 'fr' ? `${vowel ? 'à l’' : 'au '}${k} de ${b.p[0]}` : `${k} of ${b.p[0]}`;
  return { name: `${t(s.kind)} ${where}`, sub: `${num(b.d / 1000, 1)} km` };
}
function fishFor(s, m = month()) {
  const pel = Math.min(1, s.max / 70);
  return SPECIES.map(f => {
    if (f.id === 'swordfish' && m < 4) return null;
    const lo = Math.max(f.d[0], s.min), hi = Math.min(f.d[1], s.max); if (hi < lo) return null;
    const known = s.known > .3, h = known ? Math.min(1, s.rock * f.h[0] * 1.2 + s.grass * f.h[1] * 1.2 + s.sand * f.h[2] + Math.max(0, 1 - s.rock - s.grass - s.sand) * .45 * Math.max(...f.h.slice(0, 3))) : .5;
    const rel = f.h[0] > .7 ? Math.min(.35, s.relief / 90) : 0, center = s.depth >= f.d[0] && s.depth <= f.d[1] ? 1 : .7;
    return { f, v: Math.min(1, Math.max(h + rel, f.h[3] * pel * .8)) * center * (f.m.includes(m) ? 1 : .3) };
  }).filter(x => x && x.v > .38).sort((a, b) => b.v - a.v).slice(0, 8);
}
const nowHour = () => st.wx?.hours.reduce((b, h, i) => Math.abs(h.t - Date.now()) < Math.abs(st.wx.hours[b].t - Date.now()) ? i : b, 0) ?? -1;
function shelterOf(s) { const i = nowHour(), g = gridOf(s.lat, s.lon); if (i < 0 || !g || distance(st.wx.lat, st.wx.lon, s.lat, s.lon) > 60000) return null; return sheltered(g, s.lat, s.lon, st.wx.hours[i].wind_direction_10m); }
const color = v => v >= .75 ? '#FF5C8E' : v >= .6 ? '#FF9F2E' : '#FFD23F';
function drawSpots() {
  spotLayer.clearLayers();
  if (!st.far) for (const s of st.spots) {
    const on = s === st.sel, z = on ? 46 : 34;
    L.marker([s.lat, s.lon], { title: label(s).name, alt: label(s).name, zIndexOffset: on ? 999 : s.score * 100, icon: L.divIcon({ className: 'pin' + (on ? ' on' : ''), iconSize: [z, z], iconAnchor: [z / 2, z], html: `<svg viewBox="0 0 40 46"><path d="M20 45C12 35 3 28 3 18a17 17 0 0 1 34 0c0 10-9 17-17 27z" fill="${color(s.score)}" stroke="#fff" stroke-width="2.500"/><path d="M31 18c-4-7-12-7-17-2l-5-4c2 4 2 8 0 12l5-4c5 5 13 5 17-2z" fill="#062A4F"/><circle cx="25" cy="16.500" r="1.500" fill="#fff"/></svg>` }) }).on('click', () => pick(s)).addTo(spotLayer);
  }
  if (st.far) for (const s of OFFSHORE) { const on = s === st.sel, z = on ? 46 : 36; L.marker([s.lat, s.lon], { title: s[lang], alt: s[lang], zIndexOffset: on ? 999 : 500, icon: L.divIcon({ className: 'pin off' + (on ? ' on' : ''), iconSize: [z, z], iconAnchor: [z / 2, z / 2], html: `<svg viewBox="0 0 40 40"><path d="M20 2l18 18-18 18L2 20z" fill="${s.unsure ? '#CDBBFF' : '#8E6BFF'}" stroke="#fff" stroke-width="2.500"/><path d="M31 20c-4-7-12-7-17-2l-5-4c2 4 2 8 0 12l5-4c5 5 13 5 17-2z" fill="#041632"/></svg>` }) }).on('click', () => pick(s)).addTo(spotLayer); }
  for (const s of st.mine) L.marker([s.lat, s.lon], { title: s.name, alt: s.name, zIndexOffset: 1500, icon: L.divIcon({ className: 'mine', iconSize: [36, 36], html: icon('star') }) }).on('click', () => pick(s)).addTo(spotLayer);
}
function pick(s) { st.sel = s; if (!s.mine) st.far = !!s.off; st.tab = 'map'; open(true); render(); drawSpots(); focus(s.lat, s.lon, s.off ? 11 : Math.max(map.getZoom(), 13)); if (s.off) offWeather(s); }
function focus(a, o, z) { const m = innerWidth < 799.02, p = map.project([a, o], z); if (m) p.y += innerHeight * .24; map.flyTo(map.unproject(p, z), z, { duration: .7 }); }

function section(s) {
  const g = gridOf(s.lat, s.lon); if (!g) return '';
  let best = null;
  for (let b = 0; b < 180; b += 22.5) { const a = []; for (let m = -750; m <= 750; m += 50) a.push(depthAt(g, ...offset(s.lat, s.lon, b, m)) ?? 0); const r = Math.max(...a) - Math.min(...a) - 1e4 * a.filter(d => !d).length; if (!best || r > best.r) best = { r, a }; }
  const W = 340, H = 130, max = Math.max(...best.a) * 1.12 || 1, X = i => i * W / (best.a.length - 1), Y = d => 14 + d / max * (H - 22);
  const line = best.a.map((d, i) => `${X(i).toFixed(1)},${Y(d).toFixed(1)}`).join(' L'), top = fishFor(s).slice(0, 2), my = Y(best.a[15]);
  return `<h3>${t('section')}</h3><svg class="sec" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('section')}, ${num(Math.min(...best.a))} – ${num(Math.max(...best.a))} m"><defs><linearGradient id="w" x2="0" y2="1"><stop stop-color="#5FE3DC"/><stop offset=".5" stop-color="#1E8FD0"/><stop offset="1" stop-color="#1B3A86"/></linearGradient><linearGradient id="r" x2="0" y2="1"><stop stop-color="#FF9A5A"/><stop offset="1" stop-color="#8A3B5C"/></linearGradient></defs>
  <rect y="14" width="${W}" height="${H}" fill="url(#w)"/><path d="M0,${H} L${line} L${W},${H}Z" fill="url(#r)"/><path d="M${W / 2},4 V${my}" stroke="#fff" stroke-width="1.500" stroke-dasharray="3 4"/><path d="M${W / 2 - 13},7 h26 l-5,8 h-16z" fill="#E4362B"/>${top.map((x, i) => `<svg x="${i ? W / 2 + 26 : W / 2 - 64}" y="${Math.max(18, my - 34 + i * 6)}" width="40" height="24">${fishArt(x.f)}</svg>`).join('')}
  <g fill="#fff" font-size="11" font-weight="700"><text x="6" y="28">0 m</text><text x="6" y="${H - 6}">${num(max)} m</text></g></svg>`;
}

/* ---------- Vues ---------- */
const bottom = s => { if (s.known < .3) return t('unknown'); const a = [['rock', s.rock], ['grass', s.grass], ['sand', s.sand]].sort((x, y) => y[1] - x[1])[0]; return a[1] > .3 ? t(a[0]) : t('mixed'); };
const fromMe = s => st.me ? distance(st.me.lat, st.me.lon, s.lat, s.lon) : null;
function row(s, i) { const n = label(s), d = fromMe(s), sh = shelterOf(s); return `<li style="--i:${Math.min(i, 12)}"><button data-spot="${st.spots.indexOf(s)}"><span class="score" style="--c:${color(s.score)}">${fishArt(fishFor(s)[0]?.f || SPECIES[6])}</span><span class="tx"><b>${n.name}</b><small><strong>${t('q')[grade(s.score)]}</strong> · ${num(s.depth)} m${d != null ? ` · ${num(d / NM, 1)} nm` : ''}${sh ? ` · <em>${t('yes')}</em>` : ''}</small></span></button></li>`; }
const offFish = s => { const g = st.grids[1], q = g ? cell(g, s.lat, s.lon) : -1, a = q < 0 ? { rock: 0, grass: 0, sand: 0, known: 0 } : analyse(g, q % g.w, Math.floor(q / g.w)); return fishFor({ ...a, ...s }); };
const boat = store.get('boat', { kn: 15, l: null });
const portFor = s => { const a = st.me || s; return PORTS.map(p => ({ port: 1, name: p[0], lat: p[1], lon: p[2], d: distance(a.lat, a.lon, p[1], p[2]) })).sort((x, y) => x.d - y.d)[0]; };
const wxOff = store.get('wxoff', {});
async function offWeather(s) {
  const c = wxOff[s.id]; if (c && Date.now() - c.at < 18e5) return;
  try { wxOff[s.id] = await loadWeather(s.lat, s.lon); for (const k of Object.keys(wxOff).sort((a, b) => wxOff[b].at - wxOff[a].at).slice(5)) delete wxOff[k]; store.set('wxoff', wxOff); st.offErr = null; } catch (e) { console.warn(e); st.offErr = s.id; }
  if (st.sel === s) render(true);
}
const hm = h => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const colon = () => lang === 'fr' ? ' : ' : ': ';
function offView(s) {
  const atSea = st.me && depthAt(st.grids[0], st.me.lat, st.me.lon) != null && distance(st.me.lat, st.me.lon, s.lat, s.lon) < 60 * NM;
  const p = portFor(s), from = atSea ? st.me : p, d = distance(from.lat, from.lon, s.lat, s.lon) / NM, back = distance(p.lat, p.lon, s.lat, s.lon) / NM, go = (d + back) / boat.kn, w = wxOff[s.id], tz = 'Europe/Malta';
  let wx = `<p class="mut">${t(st.offErr === s.id ? 'noData' : 'offLoad')}</p>`;
  if (w) {
    const i = w.hours.reduce((b, h, k) => Math.abs(h.t - Date.now()) < Math.abs(w.hours[b].t - Date.now()) ? k : b, 0), h = w.hours[i], n = Math.max(1, Math.ceil(go + 3)), seg = w.hours.slice(i, i + n), top = f => Math.max(...seg.map(x => x[f] ?? 0)), run = seg.map(safetyOff), k = run.includes('nogo') ? 'nogo' : run.includes('caution') ? 'caution' : run.includes('unknown') || run.length < n ? 'unknown' : 'go', win = tripWindow(w, go + 3, tz), old = Date.now() - w.at > 7.2e6;
    wx = `${old ? `<p class="warn">${t('noNet').replace('{t}', time(w.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>` : ''}<div class="verdict ${k}"><small>${t('ifNow')}, ${time(h.t)} – ${time(h.t + n * 3.6e6)}</small><h2>${k === 'unknown' ? '–' : t({ go: 'offGo', caution: 'offCaution', nogo: 'offNogo' }[k])}</h2><p class="wl">${t('worst')}${colon()}${t('wind').toLowerCase()} ${num(top('wind_speed_10m'))} kn, ${t('gust')} ${num(top('wind_gusts_10m'))}, ${t('wave').toLowerCase()} ${num(top('wave_height'), 1)} m</p></div><p>${win ? `${t('offWin')}${colon()}<b>${time(win.from, { weekday: 'long', day: 'numeric' })}, ${time(win.from)} – ${time(win.to)}</b>` : t('offNo')}</p>`;
  }
  return `<button class="back" data-back>${icon('back')}${t('back')}</button><h2>${s[lang]}</h2><p class="mut">${dmm(s.lat, 'NS')}  ${dmm(s.lon, 'EW')} · ${num(s.nm)} nm ${t('fromCoast')}</p>${s.unsure ? `<p class="warn">${t('unsure')}</p>` : ''}${s.id === 'e1' ? `<p class="warn">${t('ships')}</p>` : ''}${wx}
  <div class="act"><button class="cta" data-guide>${icon('arrow')}${t('guide')}</button><button class="sec-b" data-gpx>${t('gpx')}</button></div>
  <h3>${t('trip')}</h3><dl class="facts"><div><dt>${atSea ? t('here') : t('fromP').replace('{p}', p.name)}</dt><dd>${num(d)} nm</dd></div><div><dt>${t('roundT')}</dt><dd>${hm(go)}</dd></div><div><dt>${t('depth')}</dt><dd>${num(s.min)}–${num(s.max)} m</dd></div><div><dt>${t('fuelN')}</dt><dd>${boat.l ? `${num(Math.ceil((d + back) * boat.l * 1.5))} L` : '–'}</dd></div></dl><p class="mut">${boat.l ? `${t('fuelN')}${colon()}${t('fuelS')}.` : t('noFuel')}</p>
  <div class="boat"><label>${t('speedB')}<input id="bKn" inputmode="decimal" value="${boat.kn}"></label><label>${t('fuelB')}<input id="bL" inputmode="decimal" value="${boat.l ?? ''}"></label></div>
  ${section(s)}<h3>${t('expect')}</h3>${fishGrid(offFish(s))}<h3>${t('offSafe')}</h3><ul class="plain">${t('offList').map(x => `<li>${x}</li>`).join('')}</ul>`;
}
const fishGrid = f => f.length ? `<div class="fgrid">${f.map(x => `<button data-fish="${x.f.id}">${fishArt(x.f)}<b>${x.f[lang]}</b>${x.f.tn ? `<bdi class="tn" lang="aeb">${x.f.tn[0]}</bdi>` : ''}<small class="${x.v > .7 ? 'hi' : ''}">${t(x.v > .7 ? 'likely' : 'possible')}</small></button>`).join('')}</div>` : `<p>${t('none')}</p>`;
function spotList() {
  const seg = `<div class="seg two">${[['coast', false], ['offshore', true]].map(([k, v]) => `<button data-far="${v ? 1 : 0}" aria-pressed="${!!st.far === v}">${t(k)}</button>`).join('')}</div>`;
  if (st.far) return `${seg}<p class="mut">${t('offSub')}</p>${['n', 'w', 's', 'e'].map(z => `<h2>${t('z' + z)}</h2><ul class="list">${OFFSHORE.filter(s => s.zone === z).sort((a, b) => a.nm - b.nm).map((s, i) => `<li style="--i:${i}"><button data-off="${s.id}"><span class="score" style="--c:#d9ccff">${fishArt(offFish(s)[0]?.f || SPECIES[3])}</span><span class="tx"><b>${s[lang]}</b><small><strong>${num(s.nm)} nm</strong> ${t('fromCoast')} · ${num(s.min)}–${num(s.max)} m</small></span></button></li>`).join('')}</ul>`).join('')}`;
  const l = [...st.spots];
  if (st.sort === 'near' && st.me) { l.sort((a, b) => fromMe(a) - fromMe(b)); const k = l.filter(s => fromMe(s) < 40 * NM); l.splice(0, l.length, ...k); }
  else if (st.sort === 'calm') l.sort((a, b) => (shelterOf(b) === true) - (shelterOf(a) === true) || b.score - a.score);
  else l.sort((a, b) => b.score - a.score);
  return `${seg}${st.mine.length ? `<h2>${t('mine')}</h2><ul class="list">${st.mine.map((s, i) => `<li><button data-mine="${i}"><span class="score star">${icon('star')}</span><span class="tx"><b>${esc(s.name)}</b>${st.me ? `<small>${num(fromMe(s) / NM, 1)} nm</small>` : ''}</span></button></li>`).join('')}</ul>` : ''}<h2>${t('best')}</h2><p class="mut">${t('bestSub')}</p><div class="seg">${['top', 'near', 'calm'].map(k => `<button data-sort="${k}" aria-pressed="${st.sort === k}">${t(k)}</button>`).join('')}</div>${l.length ? '' : `<p class="warn">${t('noNear')}</p>`}
  <ul class="list">${l.map(row).join('')}</ul>`;
}
function spotView(s) {
  if (s.off) return offView(s);
  if (s.mine) {
    const g = gridOf(s.lat, s.lon), q = g ? cell(g, s.lat, s.lon) : -1, a = q < 0 ? null : analyse(g, q % g.w, Math.floor(q / g.w)), f = a ? fishFor({ ...s, ...a }) : [], d = fromMe(s);
    return `<button class="back" data-back>${icon('back')}${t('back')}</button><h2>${esc(s.name)}</h2><p class="mut">${dmm(s.lat, 'NS')}  ${dmm(s.lon, 'EW')}${d != null ? ` · ${num(d / NM, 1)} nm` : ''}</p><div class="act"><button class="cta" data-guide>${icon('arrow')}${t('guide')}</button><button class="sec-b" data-delspot>${t('del')}</button></div>${a ? `<p><b>${t('depth')}</b> ${num(a.min)}–${num(a.max)} m · ${bottom(a)}</p>${section({ ...s, ...a })}<h3>${t('expect')}</h3>${fishGrid(f)}` : ''}`;
  }
  const n = label(s), f = fishFor(s), sh = shelterOf(s), d = fromMe(s);
  return `<button class="back" data-back>${icon('back')}${t('back')}</button><div class="ttl"><div><h2>${n.name}</h2><p class="mut">${dmm(s.lat, 'NS')}  ${dmm(s.lon, 'EW')}${d != null ? ` · ${num(d / NM, 1)} nm` : ''}</p></div><span class="score big" style="--c:${color(s.score)}">${t('q')[grade(s.score)]}</span></div>
  <div class="act"><button class="cta" data-guide>${icon('arrow')}${t('guide')}</button><button class="sec-b" data-gpx>${t('gpx')}</button></div>
  <dl class="facts"><div><dt>${t('depth')}</dt><dd>${num(s.min)}–${num(s.max)} m</dd></div><div><dt>${t('reliefd')}</dt><dd>${num(s.relief)} m</dd></div><div><dt>${t('bottom')}</dt><dd>${bottom(s)}</dd></div><div><dt>${t('shelter')}</dt><dd>${sh == null ? '–' : t(sh ? 'yes' : 'no')}</dd></div></dl>
  ${inMalta(s.lat, s.lon) ? '' : `<p class="warn">${t('noMpa')}</p>`}${section(s)}<h3>${t('expect')}</h3>${fishGrid(f)}`;
}
const arrow = (deg, l) => `<span class="wa" style="transform:rotate(${deg + 180}deg)" title="${l}">${icon('arrow')}</span>`;
function todayView() {
  const w = st.wx, i = nowHour(), h = w?.hours[i], r = h && rate(w.hours, i, w.lat, w.lon), gw = w && goodWindow(w, st.tz), bad = r?.safe === 'nogo';
  const near = st.me ? st.spots.filter(s => fromMe(s) < 40 * NM) : st.spots;
  const top = near.map(s => ({ s, v: s.score * (shelterOf(s) === false ? .82 : 1) * (st.me ? 1 / (1 + fromMe(s) / NM / 12) : 1) })).sort((a, b) => b.v - a.v).slice(0, 3).map(x => x.s);
  const place = w && (inMalta(w.lat, w.lon) ? PLACES.reduce((a, p) => distance(p[1], p[2], w.lat, w.lon) < distance(a[1], a[2], w.lat, w.lon) ? p : a)[0] : `${num(w.lat, 2)}, ${num(w.lon, 2)}`);
  return `${w && Date.now() - w.at > 7.2e6 ? `<p class="warn">${t('noNet').replace('{t}', time(w.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>` : ''}
  ${r ? `<div class="verdict ${r.safe}"><div><small>${place}, ${time(h.t)}</small><h2>${r.safe === 'unknown' ? '–' : t(r.safe)}</h2><p>${r.safe === 'unknown' ? t('noData') : t(r.safe + 'T')}</p><p class="wl">${t('wind')} ${num(h.wind_speed_10m)} kn · ${t('wave')} ${num(h.wave_height, 1)} m</p></div></div>` : `<p class="warn">${t('noData')}</p>`}
  ${canInstall() && isPhone ? `<button class="sec-b wide" data-install>${t('inst')}</button>` : ''}${st.me ? '' : `<button class="cta wide" data-loc>${icon('loc')}${t('usePos')}</button>`}
  <h2>${t('where')}</h2>${bad ? `<p class="mut">${t('whereNo')}</p>` : ''}${top.length ? `<ul class="list">${top.map(row).join('')}</ul><button class="link" data-all>${t('all')}</button>` : `<button class="cta wide" data-scanme>${icon('scan')}${t('scanMe')}</button>`}
  ${w ? `<h2>${t('nextw')}</h2><div class="win"><b>${gw ? `${time(gw.from, { weekday: 'long', day: 'numeric' })}, ${time(gw.from)} – ${time(gw.to)}` : t('noWin')}</b>${gw ? `<button class="sec-b" data-cal>${t('remind')}</button>` : ''}<button class="sec-b" data-alert>${t(store.get('alert', false) ? 'alertYes' : 'alertOn')}</button></div><details class="more" ${st.more ? 'open' : ''}><summary>${icon('sea')}<b>${t('detail')}</b></summary><div class="fd">${seaView()}</div></details>` : ''}`;
}
function logView() {
  return `<h2>${t('log')}</h2><button class="cta wide" data-add>${icon('plus')}${t('add')}</button>${st.catches.length ? `<ul class="list">${st.catches.map((c, i) => { const f = SPECIES.find(x => x.id === c.sp), low = f?.min && c.len && c.len < f.min; return `<li style="--i:${Math.min(i, 12)}"><button data-catch="${esc(c.id)}">${c.photo ? `<img src="${esc(c.photo)}" alt="">` : `<span class="score" style="--c:#d8f5f5">${f ? fishArt(f) : icon('fish')}</span>`}<span class="tx"><b>${f ? f[lang] : t('otherF')}${c.len ? ` · ${num(c.len, c.len % 1 ? 1 : 0)} cm` : ''}</b><small>${time(c.date, { day: 'numeric', month: 'long', year: 'numeric' })}${low ? ` · <em class="low">${t('undersize')}</em>` : ''}</small></span></button></li>`; }).join('')}</ul>` : `<div class="empty">${fishArt(SPECIES[3])}<p>${t('empty')}</p></div>`}<p class="mut">${t('priv')}</p>`;
}
function dialog(html) { const d = $('#dlg'); d.onchange = null; d.innerHTML = html; d.showModal(); return d; }
const closeBtn = () => `<button class="sec-b" type="button" data-x>${t('close')}</button>`;
function catchForm() {
  const m = month(), sp = [...SPECIES].sort((a, b) => b.m.includes(m) - a.m.includes(m)), opt = f => `<option value="${f.id}">${f[lang]}${f.tn ? ` · ${f.tn[1]}` : ''}</option>`;
  const d = dialog(`<form><h2>${t('add')}</h2><label>${t('species')}<select name="sp">${sp.map(opt).join('')}<option value="">${t('otherF')}</option></select></label><label>${t('size')}<input name="len" inputmode="decimal" autocomplete="off"></label><p class="size" role="status"></p><label>${t('photo')}<input type="file" name="photo" accept="image/*"></label><label>${t('note')}<input name="note" maxlength="200" autocomplete="off"></label>${st.me ? `<label class="sw"><input type="checkbox" name="pos" checked><span>${t('posLog')}</span></label>` : ''}<div class="act"><button class="cta">${t('save')}</button>${closeBtn()}</div></form>`);
  const F = d.querySelector('form'), len = () => { const v = parseFloat(F.len.value.replace(',', '.')); return v > 0 && v < 1000 ? v : null; };
  F.oninput = () => { const f = SPECIES.find(x => x.id === F.sp.value), p = d.querySelector('.size'), v = len(); p.className = 'size ' + (v && f?.min ? v < f.min ? 'bad' : 'ok' : ''); p.textContent = !v ? '' : f?.min ? t(v < f.min ? 'small' : 'okSize').replace('{m}', f.min) : t('noMin'); };
  F.onsubmit = async e => {
    e.preventDefault(); const b = F.querySelector('.cta'); b.disabled = true;
    try {
      const file = F.photo.files[0]; let photo = null; if (file) photo = await shrink(file).catch(() => null);
      await saveCatch({ id: crypto.randomUUID(), date: Date.now(), sp: F.sp.value, len: len(), note: F.note.value.trim(), photo, ...(F.pos?.checked && st.me ? { lat: st.me.lat, lon: st.me.lon } : {}) });
      navigator.storage?.persist?.(); st.catches = await allCatches(); d.close(); render(); toast(t('saved'));
    } catch (x) { console.warn(x); b.disabled = false; toast(t('storeFail')); }
  };
}
function catchCard(c) {
  const f = SPECIES.find(x => x.id === c.sp), d = dialog(`<div><h2>${f ? f[lang] : t('otherF')}${c.len ? ` · ${num(c.len, c.len % 1 ? 1 : 0)} cm` : ''}</h2>${c.photo ? `<img class="ph" src="${esc(c.photo)}" alt="">` : ''}<p>${time(c.date, { dateStyle: 'long', timeStyle: 'short' })}${c.lat != null ? `<br>${dmm(c.lat, 'NS')}  ${dmm(c.lon, 'EW')}` : ''}</p>${c.note ? `<p>${esc(c.note)}</p>` : ''}<div class="act"><button class="sec-b" data-del>${t('del')}</button>${closeBtn()}</div></div>`);
  const b = d.querySelector('[data-del]'); b.onclick = async () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = t('delQ'); b.classList.add('red'); return; } await deleteCatch(c.id); st.catches = await allCatches(); d.close(); render(true); };
}
function spotForm(at) {
  const c = at || (st.me ? { lat: st.me.lat, lng: st.me.lon } : map.getCenter());
  const d = dialog(`<form><h2>${t('addSpot')}</h2><p class="mut">${t('hereSpot').replace('{p}', `${dmm(c.lat, 'NS')}  ${dmm(c.lng, 'EW')}`)}${at || st.me ? '' : `<br>${t('centerNote')}`}</p><label>${t('spotName')}<input name="n" maxlength="60" autocomplete="off" value="${t('mySpot')} ${st.mine.length + 1}"></label><p class="mut">${t('priv')}</p><div class="act"><button class="cta">${t('save')}</button>${closeBtn()}</div></form>`);
  d.querySelector('form').onsubmit = e => { e.preventDefault(); st.mine.push({ mine: true, id: crypto.randomUUID(), name: d.querySelector('input').value.trim() || t('mySpot'), lat: c.lat, lon: c.lng }); store.set('mine', st.mine); navigator.storage?.persist?.(); d.close(); drawSpots(); render(true); toast(t('spotSaved')); };
}
function download(name, type, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function calendar() {
  const g = goodWindow(st.wx, st.tz); if (!g) return; const z = x => new Date(x).toISOString().replace(/[-:]|\.\d+/g, ''), al = h => `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Fish Finder\r\nTRIGGER:-PT${h}H\r\nEND:VALARM`;
  download('fish-finder.ics', 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fish Finder//FR', 'BEGIN:VEVENT', `UID:${g.from}@fish-finder`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(g.from)}`, `DTEND:${z(g.to)}`, `SUMMARY:Fish Finder : ${t('calT')}`, al(12), al(2), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'));
}
async function savePrefs() { if (!('caches' in window)) return; const c = await caches.open('prefs'), old = await c.match('/prefs').then(r => r?.json()).catch(() => null), p = st.me || { lat: st.wx?.lat ?? 35.98, lon: st.wx?.lon ?? 14.45 }; await c.put('/prefs', new Response(JSON.stringify({ last: old?.last, on: store.get('alert', false), lat: +p.lat.toFixed(2), lon: +p.lon.toFixed(2), lang, tz: st.tz || Intl.DateTimeFormat().resolvedOptions().timeZone }))); }
async function toggleAlert() {
  if (store.get('alert', false)) { store.set('alert', false); await savePrefs(); return render(true); }
  if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') return toast(t('alertNo'));
  store.set('alert', true); await savePrefs(); const g = await navigator.serviceWorker?.getRegistration(); try { await g?.periodicSync?.register('window', { minInterval: 6 * 3.6e6 }); } catch { /* appli non installée */ }
  render(true); toast(t('alertOk')); notifyWindow();
}
async function notifyWindow() {
  if (!store.get('alert', false) || !st.wx || !('Notification' in window) || Notification.permission !== 'granted') return; const w = goodWindow(st.wx, st.tz); if (!w || store.get('told', 0) === w.from) return;
  const g = await navigator.serviceWorker?.getRegistration(); if (!g) return; store.set('told', w.from); g.showNotification('Fish Finder', { body: `${t('nextw')} : ${time(w.from, { weekday: 'long' })}, ${time(w.from)} – ${time(w.to)}`, icon: 'icons/icon-192.png', tag: 'window' });
}
const okPos = c => Number.isFinite(c.lat) && Number.isFinite(c.lon) && Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180;
async function restore(file) {
  try {
    const j = JSON.parse(await file.text()); if (j.app !== 'fish-finder' || !Array.isArray(j.mine) || !Array.isArray(j.catches)) throw new Error('format');
    for (const s of j.mine) if (okPos(s) && !st.mine.some(o => o.id === s.id)) st.mine.push({ mine: true, id: String(s.id), name: String(s.name).slice(0, 60), lat: s.lat, lon: s.lon });
    for (const c of j.catches) if (c.id && Number.isFinite(c.date)) await saveCatch({ id: String(c.id), date: c.date, sp: String(c.sp || ''), len: Number.isFinite(c.len) ? c.len : null, note: String(c.note || '').slice(0, 200), photo: /^data:image\/jpeg;base64,/.test(c.photo) ? c.photo : null, ...(okPos(c) ? { lat: c.lat, lon: c.lon } : {}) });
    store.set('mine', st.mine); st.catches = await allCatches(); drawSpots(); toast(t('restored'));
  } catch (e) { console.warn(e); toast(t('badFile')); }
}
function seaView() {
  const w = st.wx; if (!w) return `<h2>${t('sea')}</h2><p>${t('noData')}</p>`;
  const i = nowHour(), h = w.hours[i], r = rate(w.hours, i, w.lat, w.lon), S = window.SunCalc;
  const next = w.hours.slice(i, i + 24).map((x, k) => ({ x, r: rate(w.hours, i + k, w.lat, w.lon) }));
  let b = 0; for (let k = 0; k < next.length - 2; k++) if (next[k].r.v + next[k + 1].r.v + next[k + 2].r.v > next[b].r.v + next[b + 1].r.v + next[b + 2].r.v) b = k;
  const pt = r.dp > 1 ? 'rising' : r.dp < -1 ? 'falling' : 'steady', D = short[lang];
  const days = [...Array(7)].map((_, k) => w.hours.slice(k * 24, k * 24 + 24)).filter(d => d.length > 12 && d[12].wave_height != null).map(d => { const dd = d.slice(5, 19), q = dd.map(safety); return { t: d[12].t, w: Math.max(...dd.map(x => x.wind_speed_10m)), s: Math.max(...dd.map(x => x.wave_height ?? 0)), k: q.filter(x => x === 'nogo').length > 4 ? 'nogo' : q.filter(x => x !== 'go').length > 4 ? 'caution' : 'go' }; });
  const cell = (k, v, s) => `<div><dt>${t(k)}</dt><dd>${v}</dd><small>${s}</small></div>`;
  return `<p><b>${t('index')} ${r.v}/100</b></p>
  <dl class="wx">${cell('wind', `${num(h.wind_speed_10m)} kn ${arrow(h.wind_direction_10m, '')}`, `${D[oct(h.wind_direction_10m)]}, ${t('gust')} ${num(h.wind_gusts_10m)} kn`)}${cell('wave', `${num(h.wave_height, 1)} m`, `${num(h.wave_period)} s, ${D[oct(h.wave_direction ?? 0)]}`)}${cell('water', `${num(h.sea_surface_temperature, 1)} °C`, `${lang === 'fr' ? 'air' : 'air'} ${num(h.temperature_2m)} °C`)}${cell('current', `${num((h.ocean_current_velocity ?? 0) / 1.852, 1)} kn`, h.ocean_current_velocity ? D[oct(h.ocean_current_direction)] : '–')}${cell('press', `${num(h.pressure_msl)} hPa`, t(pt))}${cell('sun', time(r.sun.sunrise), time(r.sun.sunset))}${cell('moon', `${num(S.getMoonIllumination(new Date(h.t)).fraction * 100)} %`, t('moons')[Math.round(r.phase * 8) % 8])}${cell('vis', `${num(h.visibility / 1000)} km`, `${t('cloud').toLowerCase()} ${num(h.cloud_cover)} %`)}</dl>
  <h3>${t('hours')}</h3><p class="best">${t('window')} <b>${time(next[b].x.t)} – ${time(next[b + 2].x.t + 3.6e6)}</b></p>
  <div class="bars">${next.map((n, k) => `<div class="${n.r.safe}${k >= b && k < b + 3 ? ' top' : ''}" style="--h:${n.r.v};--i:${k}" title="${time(n.x.t)} · ${n.r.v}/100 · ${num(n.x.wind_speed_10m)} kn · ${num(n.x.wave_height, 1)} m"><span>${n.r.v}</span><i></i><small>${time(n.x.t, { hour: '2-digit' }).replace(/\D/g, '')}</small></div>`).join('')}</div>
  <p class="mut">${t('why')}</p><h3>${t('days')}</h3><div class="days">${days.map(d => `<div class="${d.k}"><b>${time(d.t, { weekday: 'short' })}</b><span>${num(d.w)} kn</span><span>${num(d.s, 1)} m</span></div>`).join('')}</div>
  <p class="mut">Open-Meteo</p>`;
}
function fishView() {
  const m = month(), mo = k => new Date(2026, k - 1, 15).toLocaleDateString(lang, { month: 'narrow' });
  const card = f => `<details id="f-${f.id}"><summary>${fishArt(f)}<span><b>${f[lang]}</b>${f.tn ? `<span class="tn"><bdi lang="aeb">${f.tn[0]}</bdi> · ${f.tn[1]}</span>` : ''}<small>${f.mt} · <i>${f.la}</i></small></span></summary><div class="fd"><div class="mon" role="img" aria-label="${t('seasonl')}: ${f.m.map(k => new Date(2026, k - 1, 15).toLocaleDateString(lang, { month: 'long' })).join(', ')}">${[...Array(12)].map((_, k) => `<i class="${f.m.includes(k + 1) ? 'y' : ''}${k + 1 === m ? ' n' : ''}">${mo(k + 1)}</i>`).join('')}</div><p><b>${t('depth')}</b> ${f.pel ? t('pelag') : `${f.d[0]}–${f.d[1]} m`}${f.min ? `<br><b>${t('min')}</b> ${f.min} cm` : ''}<br><b>${t('tech')}</b> ${f.how[lang]}<br><b>${t('baitl')}</b> ${f.bait[lang]}</p>${f.note ? `<p class="warn">${f.note[lang]}</p>` : ''}</div></details>`;
  return `<h2>${t('season')}</h2>${SPECIES.filter(f => f.m.includes(m)).map(card).join('')}<h2>${t('other')}</h2>${SPECIES.filter(f => !f.m.includes(m)).map(card).join('')}<h2>${t('hazards')}</h2>${HAZARDS.map(h => `<p class="warn"><b>${h[lang][0]}</b><br>${h[lang][1]}</p>`).join('')}`;
}
/* ---------- Installation ---------- */
const APP_URL = 'https://zeineb2026.github.io/fish-finder/?installer', ua = navigator.userAgent;
const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), isPhone = isIos || /Android/.test(ua), inOtherApp = /FBAN|FBAV|Instagram|; wv\)/.test(ua);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let askInstall = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); askInstall = e; if ($('#dlg').open && $('#dlg .inst')) installForm(); else if (st.tab === 'today' || st.tab === 'rules') render(true); });
addEventListener('appinstalled', () => { askInstall = null; if ($('#dlg .inst')) $('#dlg').close(); toast(t('instDone'), 8000); render(true); });
const canInstall = () => !installed() && (isPhone || !!askInstall);
function installForm() {
  if (installed()) return;
  dialog(`<div class="inst"><img src="icons/icon-192.png" alt="" width="72" height="72"><h2>${t(isPhone ? 'inst' : 'instPc')}</h2><p>${t('instP')}</p>${inOtherApp ? `<p class="warn">${t('instApp')}</p>` : askInstall ? `<button class="cta wide" data-install>${t('instGo')}</button>` : `<ol>${t(isIos ? 'instIos' : 'instAnd').map(x => `<li>${x}</li>`).join('')}</ol>`}<button class="link" data-x>${t('later')}</button></div>`);
}
async function install() {
  if (!askInstall) return installForm();
  const p = askInstall; askInstall = null; p.prompt(); await p.userChoice; if ($('#dlg .inst')) $('#dlg').close(); render(true);
}
async function shareApp() {
  try { if (navigator.share) await navigator.share({ title: 'Fish Finder', url: APP_URL }); else { await navigator.clipboard.writeText(APP_URL); toast(t('copied')); } } catch (e) { if (e.name !== 'AbortError') toast(APP_URL, 15000); }
}
const othersView = () => `<h2>${t('others')}</h2><div class="qr"><img src="icons/qr.svg" alt="QR code" width="200" height="200"><p>${t('othersP')}</p><button class="sec-b" data-share>${t('share')}</button><p class="mut">${t('ownData')}</p></div>`;
const rulesView = () => `<button class="back" data-tab="today">${icon('back')}${t('back')}</button>${canInstall() ? `<button class="cta wide" data-install>${t(isPhone ? 'inst' : 'instPc')}</button>` : ''}${othersView()}<h2>${t('info')}</h2><p class="warn"><b>${t('sosT')}</b><br>${t('sos')}</p>${RULES[lang].map(r => `<article class="rule"><h3>${r[0]}</h3><p>${r[1]}</p><a href="${r[2]}" target="_blank" rel="noopener">${new URL(r[2]).hostname}</a></article>`).join('')}<p class="warn">${t('nav')}</p><h2>${t('backupT')}</h2><p>${t('backupP')}</p><div class="act"><button class="sec-b" data-backup>${t('backup')}</button><label class="sec-b">${t('restore')}<input type="file" id="rest" accept=".json,application/json" class="vh"></label></div>`;

function render(keep) {
  document.documentElement.lang = lang; $('#lang').dataset.l = lang;
  $('#tabs').innerHTML = ['today', 'map', 'log', 'fish'].map(k => `<button data-tab="${k}" ${st.tab === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${t(k)}</span></button>`).join('');
  for (const [id, ic, k] of [['scan', 'scan', 'scan'], ['bLayer', 'layer', 'opts'], ['bAdd', 'plus', 'addSpot'], ['bLoc', 'loc', 'locate'], ['bInfo', 'info', 'info']]) { const b = $('#' + id); b.innerHTML = icon(ic) + (id === 'scan' ? t(k) : ''); b.title = t(k); b.setAttribute('aria-label', t(k)); }
  const b = $('#body'), y = b.scrollTop; document.body.dataset.tab = st.tab;
  b.innerHTML = { today: todayView, map: () => st.sel ? spotView(st.sel) : spotList(), log: logView, fish: fishView, rules: rulesView }[st.tab](); b.scrollTop = keep ? y : 0;
  const m = b.querySelector('.more'); if (m) m.ontoggle = () => { st.more = m.open; };
  for (const [id, k, lo, hi] of [['#bKn', 'kn', 3, 60], ['#bL', 'l', .1, 50]]) { const e = $(id); if (e) e.onchange = () => { const v = parseFloat(e.value.replace(',', '.')); if (v >= lo && v <= hi) boat[k] = v; else if (k === 'l' && !e.value.trim()) boat.l = null; store.set('boat', boat); render(true); }; }
  st.far && st.tab === 'map' ? ringLayer.addTo(map) : ringLayer.remove();
  const f = $('#rest'); if (f) f.onchange = () => f.files[0] && restore(f.files[0]);
}
function open(v) { document.body.classList.toggle('open', v); }

/* ---------- Position et guidage ---------- */
function setMe(lat, lon, acc, manual) {
  const first = !st.me; st.me = { lat, lon, acc, manual, speed: st.me?.speed };
  meLayer.clearLayers(); if (acc) L.circle([lat, lon], { radius: acc, weight: 1, color: '#1467C8', fillOpacity: .12 }).addTo(meLayer);
  L.marker([lat, lon], { zIndexOffset: 2000, title: t(manual ? 'manual' : 'here'), icon: L.divIcon({ className: 'me', iconSize: [22, 22] }) }).addTo(meLayer);
  if (first || manual) { focus(lat, lon, 12); weather(lat, lon); if (store.get('alert', false)) savePrefs(); render(true); }
  if (st.target) guideTick();
}
function locate() {
  if (!navigator.geolocation) return toast(t('noGps'));
  if (st.watch != null) { navigator.geolocation.clearWatch(st.watch); st.watch = null; }
  st.me = null; $('#bLoc').classList.add('busy');
  st.watch = navigator.geolocation.watchPosition(p => {
    $('#bLoc').classList.remove('busy'); const c = p.coords; setMe(c.latitude, c.longitude, c.accuracy); st.me.speed = c.speed;
    if (c.speed > 1 && c.heading != null && !Number.isNaN(c.heading)) st.heading = c.heading;
  }, () => { $('#bLoc').classList.remove('busy'); if (st.watch != null) navigator.geolocation.clearWatch(st.watch); st.watch = null; toast(t('noGps')); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 3000 });
}
async function compass() {
  try { const D = window.DeviceOrientationEvent; if (D?.requestPermission && await D.requestPermission() !== 'granted') return; } catch { return; }
  if (compass.on) return; compass.on = true;
  const f = e => { const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null); if (h == null || (st.me?.speed > 1)) return; st.heading = h; const n = Date.now(); if (st.target && n - (compass.t || 0) > 120) { compass.t = n; guideTick(); } };
  addEventListener('deviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', f);
}
let lock;
async function startGuide(s) {
  st.target = s; st.arrived = false; st.zoneHit = null; compass(); if (!st.me) locate(); open(false); st.tab = 'map'; render();
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* facultatif */ }
  guideTick(); if (st.me) map.fitBounds([[st.me.lat, st.me.lon], [s.lat, s.lon]], { padding: [70, 130] });
}
function stopGuide() { st.target = null; route.clearLayers(); $('#nav').hidden = true; lock?.release?.(); lock = null; }
function guideTick() {
  const s = st.target, n = $('#nav'); if (!s) return; n.hidden = false;
  const head = `<button class="x" data-stop aria-label="${t('stop')}">${icon('x')}</button>`;
  if (!st.me) { n.innerHTML = `${head}<p>${label(s).name}<br><small>${t('locate')}…</small></p>`; return; }
  const m = st.me, d = distance(m.lat, m.lon, s.lat, s.lon), b = bearing(m.lat, m.lon, s.lat, s.lon), g = st.grids.find(q => cell(q, m.lat, m.lon) >= 0 && cell(q, s.lat, s.lon) >= 0), sp = m.speed > .4 ? m.speed : null;
  const z = ZONES.find(q => inZone(q, m.lat, m.lon)), land = g && crossesLand(g, m.lat, m.lon, s.lat, s.lon);
  if (z && st.zoneHit !== z) { navigator.vibrate?.([300, 100, 300]); } st.zoneHit = z;
  if (d < 60 && !st.arrived) { st.arrived = true; navigator.vibrate?.([200, 80, 200, 80, 400]); }
  n.innerHTML = `${head}<div class="dial" style="transform:rotate(${b - (st.heading ?? 0)}deg)">${icon('arrow')}</div><div class="nv"><b>${st.arrived && d < 120 ? t('arrived') : label(s).name}</b><dl><div><dt>${t('dist')}</dt><dd>${d < 500 ? num(d) + ' m' : num(d / NM, 2) + ' nm'}</dd></div><div><dt>${t('bear')}</dt><dd>${String(Math.round(b) % 360).padStart(3, '0')}°</dd></div><div><dt>${t('speed')}</dt><dd>${sp ? num(sp * 1.94384, 1) + ' kn' : '–'}</dd></div><div><dt>${t('eta')}</dt><dd>${sp ? time(Date.now() + d / sp * 1000) : '–'}</dd></div></dl></div>${s.port ? '' : `<button class="hm" data-home>${t('home')}</button>`}${z ? `<p class="warn">${t('zone').replace('{z}', z.name)}</p>` : land ? `<p class="warn">${t('land')}</p>` : ''}`;
  route.clearLayers(); L.polyline([[m.lat, m.lon], [s.lat, s.lon]], { color: land ? '#E4362B' : '#fff', weight: 4, dashArray: '8 9' }).addTo(route);
}
export function parseCoords(x) {
  const s = x.trim().toUpperCase().replace(/(\d),(\d)/g, (m, a, b, i, all) => /\d\.\d/.test(all) || /^\D*\d+,\d+\D*$/.test(all) ? `${a} ${b}` : `${a}.${b}`).replace(/OUEST|WEST/g, 'W').replace(/EST|EAST/g, 'E').replace(/(\d|\s|['′’"″])O/g, '$1W');
  const neg = [/S/.test(s), /W/.test(s)], n = (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number), k = n.length / 2; if (![1, 2, 3].includes(k)) return null;
  const v = [0, 1].map(i => { const p = n.slice(i * k, i * k + k), a = Math.abs(p[0]) + (p[1] || 0) / 60 + (p[2] || 0) / 3600; return p[0] < 0 || neg[i] ? -a : a; });
  return Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 180 && n.slice(1, k).every(q => q >= 0 && q < 60) && n.slice(k + 1).every(q => q >= 0 && q < 60) ? v : null;
}
function coordDialog() {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog"><h2>${t('coords')}</h2><label>${t('ex')}<input name="c" autocomplete="off" inputmode="text" placeholder="35.95, 14.42"></label><p class="err" role="alert"></p><div class="act"><button class="cta" value="ok">${t('set')}</button><button class="sec-b" type="button" data-x>${t('close')}</button></div></form>`;
  d.showModal(); d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelector('form').onsubmit = e => { const c = parseCoords(d.querySelector('input').value); if (!c) { e.preventDefault(); d.querySelector('.err').textContent = t('bad'); d.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 200); return; } if (st.watch != null) { navigator.geolocation.clearWatch(st.watch); st.watch = null; } setMe(c[0], c[1], 0, true); };
}
map.on('contextmenu', e => spotForm(e.latlng));

/* ---------- Analyse à la demande, toute la Méditerranée ---------- */
async function pixels(url, w, h) {
  const r = await fetch(url, { signal: AbortSignal.timeout(25000) }); if (!r.ok || !/png/.test(r.headers.get('content-type'))) throw new Error('img');
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, w, h).data;
}
async function scan() {
  if (map.getZoom() < 9) return toast(t('scanZoom'));
  const c = map.getCenter(), b = $('#scan'), vb = map.getBounds(), half = Math.min(.22, Math.max(.06, (vb.getNorth() - vb.getSouth()) / 2)); b.disabled = true; b.classList.add('busy'); b.innerHTML = icon('scan') + t('scanning');
  try {
    let g = st.grids.slice(0, 1).find(q => cell(q, c.lat, c.lng) >= 0); const box = [c.lat - half, c.lng - half * 1.25, c.lat + half, c.lng + half * 1.25];
    if (!g || g !== st.grids[0]) {
      const r = await fetch(`https://ows.emodnet-bathymetry.eu/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=emodnet__mean&format=image/tiff&subset=Lat(${box[0].toFixed(4)},${box[2].toFixed(4)})&subset=Long(${box[1].toFixed(4)},${box[3].toFixed(4)})`, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('wcs'); g = parseTiff(await r.arrayBuffer());
      const u = l => `https://ows.emodnet-seabedhabitats.eu/geoserver/emodnet_view/wms?service=WMS&version=1.1.1&request=GetMap&srs=EPSG:4326&bbox=${g.west},${g.north - g.h * g.dy},${g.west + g.w * g.dx},${g.north}&width=${g.w}&height=${g.h}&format=image/png&transparent=true&styles=&layers=${l}`;
      const [p, q] = await Promise.all([pixels(u('eusm2025_msfd_full'), g.w, g.h).catch(() => null), pixels(u('eov_seagrass_group'), g.w, g.h).catch(() => null)]);
      g.hab = p ? habitatFromRGBA(p, g.w * g.h, q) : new Uint8Array(g.w * g.h); st.grids.splice(2, 3, g); scanLayer?.remove(); scanLayer = paint(g); if (!layers.osm) scanLayer.addTo(map);
    }
    const near = findSpots(g, { limit: 15, gap: 700, minScore: .33, exclude: avoid, bounds: box }).filter(s => !st.spots.some(o => distance(o.lat, o.lon, s.lat, s.lon) < 600));
    st.spots.push(...near); st.sel = null; st.far = false; drawSpots(); weather(c.lat, c.lng); toast(near.length ? t('found').replace('{n}', near.length) : t('scanNone')); if (near.length) render();
  } catch (e) { console.warn(e); toast(t('scanFail')); }
  b.disabled = false; b.classList.remove('busy'); b.innerHTML = icon('scan') + t('scan');
}
let wxN = 0;
async function weather(lat, lon) {
  const n = ++wxN;
  try { const w = await loadWeather(lat, lon); if (n !== wxN) return; st.wx = w; store.set('wx', w); } catch (e) { console.warn(e); if (!st.wx) toast(t('noData')); }
  st.tz = st.wx && inMalta(st.wx.lat, st.wx.lon) ? 'Europe/Malta' : undefined; render(true); notifyWindow();
}
function gpx(s) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Fish Finder" xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="${s.lat.toFixed(6)}" lon="${s.lon.toFixed(6)}"><name>${label(s).name.replace(/&/g, '&amp;')}</name></wpt></gpx>`], { type: 'application/gpx+xml' })); a.download = 'fish-finder.gpx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- Commandes ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if ('x' in d) return $('#dlg').close();
  if (d.tab) { const same = d.tab === st.tab; st.tab = d.tab; if (st.sel) { st.sel = null; drawSpots(); } open(d.tab !== 'map' || (same && !document.body.classList.contains('open'))); render(); }
  else if (d.spot) pick(st.spots[d.spot]); else if ('back' in d) { st.sel = null; render(); drawSpots(); }
  else if (d.sort) { if (d.sort === 'near' && !st.me) locate(); st.sort = d.sort; render(); }
  else if (d.far) { st.far = d.far === '1'; open(true); render(); drawSpots(); if (st.far) map.flyToBounds(ringLayer.getBounds(), innerWidth < 799.02 ? { paddingTopLeft: [10, 10], paddingBottomRight: [10, innerHeight * .66], duration: .7 } : { padding: [20, 20], duration: .7 }); else map.flyTo(MALTA, innerWidth < 799.02 ? 10 : 11, { duration: .7 }); }
  else if (d.off) pick(OFFSHORE.find(s => s.id === d.off)); else if ('home' in d) startGuide(portFor(st.me || st.target));
  else if (d.mine) pick(st.mine[d.mine]); else if ('loc' in d) locate(); else if ('all' in d) { st.tab = 'map'; open(true); render(); } else if ('scanme' in d) { st.tab = 'map'; open(false); render(); map.setView([st.me.lat, st.me.lon], 12, { animate: false }); scan(); }
  else if ('cal' in d) calendar(); else if ('alert' in d) toggleAlert(); else if ('add' in d) catchForm(); else if (d.catch) catchCard(st.catches.find(c => c.id === d.catch));
  else if ('delspot' in d) { if (!d.sure) { d.sure = 1; b.textContent = t('delQ'); b.classList.add('red'); return; } st.mine = st.mine.filter(s => s !== st.sel); store.set('mine', st.mine); st.sel = null; drawSpots(); render(); }
  else if ('install' in d) install(); else if ('share' in d) shareApp();
  else if ('backup' in d) download('fish-finder-sauvegarde.json', 'application/json', JSON.stringify({ app: 'fish-finder', v: 1, mine: st.mine, catches: st.catches }));
  else if ('guide' in d) startGuide(st.sel); else if ('gpx' in d) gpx(st.sel); else if ('stop' in d) stopGuide();
  else if (d.fish) { st.tab = 'fish'; render(); const f = $('#f-' + d.fish); f.open = true; f.scrollIntoView({ block: 'start' }); }
});
$('#lang').onclick = () => { lang = lang === 'fr' ? 'en' : 'fr'; store.set('lang', lang); savePrefs(); render(true); drawZones(); drawSpots(); if (st.target) guideTick(); };
$('#grip').onclick = () => open(!document.body.classList.contains('open')); $('#bInfo').onclick = () => { st.tab = 'rules'; open(true); render(); }; $('#bAdd').onclick = () => spotForm();
$('#bLoc').onclick = locate; $('#scan').onclick = scan;
$('#bLayer').onclick = () => { const d = $('#dlg'); d.innerHTML = `<form method="dialog"><h2>${t('opts')}</h2>${[['hab', 'layers'], ['osm', 'osm']].map(([k, l]) => `<label class="sw"><input type="checkbox" name="${k}" ${layers[k] ? 'checked' : ''}><span>${t(l)}</span></label>`).join('')}<div class="leg">${[[1, 'rock'], [6, 'grass'], [2, 'sand'], [4, 'mixed']].map(([c, l]) => `<span><i style="background:rgb(${HCOL[c]})"></i>${t(l)}</span>`).join('')}</div><div class="act"><button class="sec-b" type="button" id="bCoord">${t('coords')}</button><button class="cta">${t('close')}</button></div></form>`; d.showModal(); d.querySelector('#bCoord').onclick = () => { d.close(); d.onchange = null; coordDialog(); }; d.onchange = e => { if (e.target.name in layers) { layers[e.target.name] = e.target.checked; applyLayers(); } }; };

const inLarge = c => c.lat > 35.3 && c.lat < 36.5 && c.lng > 13.6 && c.lng < 15.2, showScan = () => document.body.classList.toggle('far', map.getZoom() >= 9 && !inLarge(map.getCenter())); map.on('moveend', showScan);

/* ---------- Démarrage ---------- */
async function start() {
  open(true); render(); allCatches().then(c => { st.catches = c; if (st.tab === 'log') render(); }).catch(console.warn); drawZones(); const c = store.get('wx', null); if (c && Date.now() - c.at < 5 * 864e5) { st.wx = c; st.tz = inMalta(c.lat, c.lon) ? 'Europe/Malta' : undefined; }
  const [m, b] = await Promise.all([fetch('data/malta.json').then(r => r.json()), fetch('data/malta.bin').then(r => r.arrayBuffer())]), n = m.w * m.h, i16 = new Int16Array(b, 0, n);
  const g = { ...m, z: Float32Array.from(i16, v => v === 32767 ? NaN : v / 10), hab: new Uint8Array(b, n * 2, n) }; const [lm, lb] = await Promise.all([fetch('data/large.json').then(r => r.json()), fetch('data/large.bin').then(r => r.arrayBuffer())]), ln = lm.w * lm.h, big = { ...lm, z: Float32Array.from(new Int16Array(lb, 0, ln), v => v === 32767 ? NaN : v / 10), hab: new Uint8Array(lb, ln * 2, ln) };
  st.grids = [g, big]; largeLayer = paint(big);
  reliefLayer = paint(g); habLayer = paint(g, 'hab'); applyLayers();
  st.spots = findSpots(g, { limit: 40, exclude: avoid }); drawSpots(); render(true); weather(...MALTA.map((v, i) => i ? 14.45 : 35.98));
  if ('serviceWorker' in navigator && location.hostname !== '127.0.0.1') keepFresh();
  navigator.storage?.persist?.().catch(() => {});
  if (new URLSearchParams(location.search).has('installer') && canInstall()) installForm();
}
// Nouvelle version : rechargement automatique, jamais pendant un guidage ou une saisie.
function keepFresh() {
  const sw = navigator.serviceWorker, had = !!sw.controller; let fresh = false;
  const go = () => { if (fresh && !st.target && !$('#dlg').open && (performance.now() < 15000 || document.hidden)) location.reload(); };
  sw.addEventListener('controllerchange', () => { fresh = had; go(); });
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => document.hidden ? go() : r.update().catch(() => {}))).catch(console.warn);
}
start().catch(e => { console.error(e); toast(String(e)); });
