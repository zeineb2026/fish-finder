// Carnet de prises : reste dans le téléphone (IndexedDB), rien n'est envoyé.
let p;
const db = () => p ??= new Promise((ok, ko) => { const r = indexedDB.open('fishfinder', 1); r.onupgradeneeded = () => r.result.createObjectStore('catches', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => { p = null; ko(r.error); }; });
const run = async (mode, f) => { const d = await db(); return new Promise((ok, ko) => { const t = d.transaction('catches', mode), q = f(t.objectStore('catches')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ko(t.error); }); };
export const allCatches = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.date - a.date);
export const saveCatch = c => run('readwrite', s => s.put(c));
export const deleteCatch = id => run('readwrite', s => s.delete(id));
// Photo réduite à 1000 px. Le passage par canvas retire aussi la position GPS cachée dans le fichier.
export async function shrink(file) {
  const u = URL.createObjectURL(file);
  try { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, 1000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = i.naturalWidth * k; c.height = i.naturalHeight * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); } finally { URL.revokeObjectURL(u); }
}
