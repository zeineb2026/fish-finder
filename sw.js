// Coquille de l'appli disponible hors réseau. La météo garde sa dernière copie dans l'appli elle-même.
const V = 'ff-7', SHELL = ['./', 'css/app.css', 'js/app.js', 'js/engine.js', 'js/data.js', 'js/zones.js', 'js/weather.js', 'js/art.js', 'js/db.js', 'js/offshore.js', 'data/large.bin', 'data/large.json', 'data/malta.bin', 'data/malta.json', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/suncalc.js', 'vendor/figtree-latin-wght-normal.woff2', 'vendor/figtree-latin-ext-wght-normal.woff2', 'vendor/bricolage-grotesque-latin-wght-normal.woff2', 'vendor/bricolage-grotesque-latin-ext-wght-normal.woff2', 'icons/logo.svg', 'icons/qr.svg', 'icons/apple-180.png', 'icons/maskable-512.png', 'icons/icon-512.png', 'icons/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ff-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => {
    // Réseau d'abord pour avoir la dernière version ; copie locale si rien ne vient en 3 secondes.
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    return Promise.race([net.then(r => r.ok ? r : hit).catch(() => hit), new Promise(ok => setTimeout(ok, 3000, hit))]);
  }));
});
// Alerte automatique (Android, appli installée) : le navigateur réveille ce code de temps en temps.
self.addEventListener('periodicsync', e => { if (e.tag === 'window') e.waitUntil(check()); });
async function check() {
  const c = await caches.open('prefs'), r = await c.match('/prefs'); if (!r) return; const p = await r.json(); if (!p.on) return;
  const q = `latitude=${p.lat}&longitude=${p.lon}&timeformat=unixtime&timezone=UTC&forecast_days=3&cell_selection=sea`;
  const [a, b] = await Promise.all([`https://api.open-meteo.com/v1/forecast?${q}&hourly=wind_speed_10m,wind_gusts_10m&wind_speed_unit=kn`, `https://marine-api.open-meteo.com/v1/marine?${q}&hourly=wave_height`].map(u => fetch(u).then(x => x.json()).then(x => x.hourly)));
  const f = (t, o) => new Date(t * 1000).toLocaleString(p.lang, { ...o, timeZone: p.tz }), hr = t => +new Date(t * 1000).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: p.tz });
  const ok = i => a.wind_speed_10m[i] <= 12 && a.wind_gusts_10m[i] <= 19 && b.wave_height[i] != null && b.wave_height[i] <= .9;
  const i = a.time.findIndex((t, k) => t * 1000 > Date.now() && hr(t) >= 5 && hr(t) <= 18 && ok(k) && ok(k + 1) && ok(k + 2)); if (i < 0) return;
  const day = f(a.time[i], { dateStyle: 'short' }); if (day === p.last) return;
  await self.registration.showNotification('Fish Finder', { body: `${p.lang === 'fr' ? 'Mer calme prévue' : 'Calm sea expected'} : ${f(a.time[i], { weekday: 'long', hour: '2-digit', minute: '2-digit' })}`, icon: 'icons/icon-192.png', tag: 'window' });
  await c.put('/prefs', new Response(JSON.stringify({ ...p, last: day })));
}
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.openWindow('./')); });
