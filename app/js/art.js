// Dessins stylisés des espèces et icônes.
const B = {
  bream: 'M112,34 C100,8 58,2 32,24 L8,8 C14,26 14,42 8,60 L32,44 C58,66 100,60 112,34Z', grouper: 'M112,38 C104,8 54,0 30,22 L10,16 Q4,34 10,54 L30,46 C54,68 104,66 112,38Z',
  jack: 'M114,33 C94,14 54,12 32,29 L6,8 C16,26 16,42 6,60 L32,38 C54,54 96,52 114,33Z', mahi: 'M112,40 C114,10 84,8 32,30 L4,8 C14,26 14,44 4,62 L32,38 C70,56 104,58 112,40Z',
  slim: 'M112,36 C98,16 58,16 32,30 L10,16 C16,28 16,40 10,54 L32,40 C58,52 98,52 112,36Z', long: 'M118,35 C98,24 52,24 28,31 L6,16 C14,28 14,40 6,54 L28,38 C52,46 98,46 118,35Z',
  tuna: 'M116,34 C98,10 52,8 26,32 L6,4 C14,24 14,44 6,64 L26,36 C52,60 98,58 116,34Z', sword: 'M92,33 L121,30 L92,37 C74,50 48,48 26,37 L6,60 C14,42 14,26 6,8 L26,31 C36,24 44,24 50,8 L60,23 C74,22 86,26 92,33Z',
  squid: 'M4,34 L30,10 L36,22 C60,16 78,20 86,28 L86,40 C78,48 60,52 36,46 L30,58Z',
};
let n = 0;
export function fishArt(s) {
  const id = 'f' + n++, [a, b] = s.col, p = B[s.shape];
  let x = '';
  if (s.pat === 'spots') for (let i = 0; i < 12; i++) x += `<circle cx="${40 + (i * 17) % 54}" cy="${18 + (i * 11) % 24}" r="1.8" fill="#fff" opacity=".75"/>`;
  if (s.pat === 'bars') for (let i = 0; i < 6; i++) x += `<path d="M${42 + i * 9},0 v70" stroke="#10263c" stroke-width="3" opacity=".4"/>`;
  if (s.pat === 'two') x = '<path d="M86,0 v70 M34,0 v70" stroke="#10263c" stroke-width="8" opacity=".8"/>';
  if (s.pat === 'blotch') for (let i = 0; i < 9; i++) x += `<ellipse cx="${38 + (i * 23) % 58}" cy="${20 + (i * 13) % 28}" rx="6" ry="4" fill="${b}" opacity=".7"/>`;
  if (s.pat === 'line') x = `<path d="M10,34 Q60,26 112,32" stroke="${b}" stroke-width="5" fill="none"/>`;
  if (s.pat === 'back') for (let i = 0; i < 5; i++) x += `<path d="M${40 + i * 10},14 q6,6 2,12" stroke="#0a2344" stroke-width="2.5" fill="none"/>`;
  if (s.pat === 'brow') x = `<path d="M96,12 Q92,20 95,28" stroke="${b}" stroke-width="6" fill="none"/>`;
  const arms = s.shape === 'squid' ? `<g stroke="${a}" stroke-width="3.5" fill="none" stroke-linecap="round"><path d="M86,29 q14,-8 28,-2"/><path d="M86,33 q16,-2 31,2"/><path d="M86,36 q16,4 30,4"/><path d="M86,39 q12,8 24,10"/></g>` : '';
  const ex = s.shape === 'squid' ? 80 : s.shape === 'sword' ? 84 : 98, ey = s.shape === 'long' || s.shape === 'sword' ? 32 : 30;
  return `<svg viewBox="0 0 122 70" aria-hidden="true"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${s.shape === 'squid' ? '#FFD7E5' : b}"/></linearGradient><clipPath id="${id}c"><path d="${p}"/></clipPath></defs>${arms}<path d="${p}" fill="url(#${id})"/><g clip-path="url(#${id}c)">${x}</g><circle cx="${ex}" cy="${ey}" r="4.4" fill="#fff"/><circle cx="${ex + .8}" cy="${ey}" r="2.5" fill="#0a1c30"/></svg>`;
}
const I = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', log: '<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM5 19a2 2 0 0 1 2-2h12M9 8h6M9 12h4"/>', plus: '<path d="M12 5v14M5 12h14"/>', star: '<path d="M12 3l2.700 5.800 6.300.800-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.800z"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.010"/>',
  map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>', spots: '<path d="M12 21c-4-5-7-8-7-12a7 7 0 0 1 14 0c0 4-3 7-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  sea: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16M3 17q2.200-2 4.500 0t4.500 0 4.500 0 4.500 0"/>', fish: '<path d="M21 12c-3-5-10-6-14-1L3 8c1 3 1 5 0 8l4-3c4 5 11 4 14-1z"/><path d="M16.500 11v.01"/>',
  rules: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>', loc: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  layer: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>', key: '<path d="M4 7h16M4 12h10M4 17h7"/><path d="M17 14v6M14 17h6"/>', scan: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5M8 11q1.500-2 3 0t3 0"/>',
  arrow: '<path d="M12 2l7 19-7-5-7 5z" fill="currentColor"/>', back: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const icon = k => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
