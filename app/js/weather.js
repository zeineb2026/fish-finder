// Prévisions Open-Meteo et indice de pêche.
const H = 'wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,cloud_cover,temperature_2m,visibility,precipitation';
const M = 'wave_height,wave_period,wave_direction,sea_surface_temperature,ocean_current_velocity,ocean_current_direction';
export async function loadWeather(lat, lon) {
  const q = `latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&timeformat=unixtime&timezone=UTC&forecast_days=7`;
  const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(r.status); return (await r.json()).hourly; };
  const [a, b] = await Promise.all([get(`https://api.open-meteo.com/v1/forecast?${q}&hourly=${H}&wind_speed_unit=kn&cell_selection=sea`), get(`https://marine-api.open-meteo.com/v1/marine?${q}&hourly=${M}&cell_selection=sea`)]);
  const im = new Map(b.time.map((t, i) => [t, i]));
  const hours = a.time.map((t, i) => {
    const j = im.get(t), o = { t: t * 1000 };
    for (const k in a) if (k !== 'time') o[k] = a[k][i];
    for (const k in b) if (k !== 'time') o[k] = j === undefined ? null : b[k][j];
    return o;
  });
  return { at: Date.now(), lat, lon, hours };
}
const cl = v => Math.max(0, Math.min(1, v));
// Seuils pensés pour une petite embarcation (environ 5 à 7 m).
export function safety(h) {
  const w = h.wind_speed_10m, g = h.wind_gusts_10m, s = h.wave_height;
  if (w == null || s == null) return 'unknown';
  if (w > 19 || g > 28 || s > 1.6) return 'nogo';
  if (w > 12 || g > 19 || s > .9 || (h.visibility != null && h.visibility < 2000)) return 'caution';
  return 'go';
}
export function rate(hours, i, lat, lon) {
  const h = hours[i], S = window.SunCalc, d = new Date(h.t), sun = S.getTimes(d, lat, lon);
  const near = Math.min(Math.abs(h.t - sun.sunrise), Math.abs(h.t - sun.sunset)) / 3.6e6;
  const day = h.t > sun.sunrise && h.t < sun.sunset;
  const light = near < 1.5 ? 1 : near < 3 ? .75 : day ? .45 + .25 * (h.cloud_cover ?? 0) / 100 : .5;
  const p = hours[Math.max(0, i - 6)], dp = h.pressure_msl - p.pressure_msl;
  const sea = cl(1.15 - h.wave_height / 1.7), w = h.wind_speed_10m, wind = w < 4 ? .8 : cl(1 - (w - 9) / 16);
  const press = dp < -3 ? .3 : dp < -.8 ? .8 : dp > 3 ? .45 : .7, cur = h.ocean_current_velocity == null ? .5 : cl(.4 + h.ocean_current_velocity / 1.5);
  const ph = S.getMoonIllumination(d).phase, moon = Math.abs(Math.cos(2 * Math.PI * ph));
  let v = 100 * (.3 * sea + .2 * wind + .25 * light + .12 * press + .08 * cur + .05 * moon);
  const safe = safety(h); if (safe === 'nogo') v = Math.min(v, 20); else if (safe === 'caution') v *= .7;
  return { v: Math.round(v), safe, dp, sun, phase: ph };
}
// Prochain bon créneau : trois heures de suite maniables, entre 5 h et 21 h, avec un bon indice.
export function goodWindow(w, tz, now = Date.now()) {
  const hr = t => +new Date(t).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz });
  for (let i = 0; i < w.hours.length - 3; i++) {
    const h = w.hours[i]; if (h.t < now || hr(h.t) < 5 || hr(h.t) > 18) continue;
    const r = [0, 1, 2].map(k => rate(w.hours, i + k, w.lat, w.lon));
    if (r.every(x => x.safe === 'go') && (r[0].v + r[1].v + r[2].v) / 3 >= 72) return { from: h.t, to: w.hours[i + 2].t + 3.6e6, v: Math.round((r[0].v + r[1].v + r[2].v) / 3) };
  }
  return null;
}
// Au large, tout est plus strict : on doit pouvoir rentrer.
export function safetyOff(h) {
  const w = h.wind_speed_10m, g = h.wind_gusts_10m, s = h.wave_height;
  if (w == null || g == null || s == null) return 'unknown';
  if (w > 15 || g > 22 || s > 1.2) return 'nogo';
  if (w > 10 || g > 16 || s > .7 || (h.visibility != null && h.visibility < 5000)) return 'caution';
  return 'go';
}
// Première suite d'heures toutes sûres, départ après 5 h et retour avant 21 h. null si la sortie ne tient pas dans une journée.
export function tripWindow(w, hours, tz, now = Date.now()) {
  const n = Math.ceil(hours), hr = t => +new Date(t).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz });
  for (let i = 0; i + n <= w.hours.length; i++) {
    const h = w.hours[i]; if (h.t < now) continue; if (h.t > now + 5 * 864e5) break; const a = hr(h.t); if (a < 5 || a + n > 21) continue;
    if (w.hours.slice(i, i + n).every(x => safetyOff(x) === 'go')) return { from: h.t, to: h.t + n * 3.6e6 };
  }
  return null;
}
