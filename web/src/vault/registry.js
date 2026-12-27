import { dbAll, dbDelete, dbGet, dbPut, newId } from '../core/db.js';

// Registro de bóvedas y de archivos externos recientes.
// Cada entrada: { id, name, handle, lastOpened }

const MAX_RECIENTES = 20;

async function buscarIgual(store, handle) {
  for (const r of await dbAll(store)) {
    try { if (await r.handle.isSameEntry(handle)) return r; } catch { /* handle caducado */ }
  }
  return null;
}

async function registrar(store, handle) {
  const existente = await buscarIgual(store, handle);
  const rec = existente || { id: newId(), handle };
  rec.name = handle.name;
  rec.lastOpened = Date.now();
  await dbPut(store, rec);
  return rec;
}

const porFecha = (lista) => lista.sort((a, b) => b.lastOpened - a.lastOpened);

// ---- Bóvedas ----
export async function listVaults() {
  try {
    await migrarAntigua();
    return porFecha(await dbAll('vaults'));
  } catch { return []; }
}
export const addVault = (handle) => registrar('vaults', handle);
export const removeVault = (id) => dbDelete('vaults', id);
export async function touchVault(id) {
  const rec = await dbGet('vaults', id);
  if (rec) { rec.lastOpened = Date.now(); await dbPut('vaults', rec); }
}

// ---- Archivos externos recientes ----
export async function listRecent() {
  try { return porFecha(await dbAll('recent')); } catch { return []; }
}
export async function addRecent(handle) {
  const rec = await registrar('recent', handle);
  const todos = porFecha(await dbAll('recent'));
  for (const viejo of todos.slice(MAX_RECIENTES)) await dbDelete('recent', viejo.id);
  return rec;
}
export const removeRecent = (id) => dbDelete('recent', id);

// La primera versión guardaba una sola carpeta en 'handles/ultima'.
async function migrarAntigua() {
  const vieja = await dbGet('handles', 'ultima').catch(() => null);
  if (!vieja) return;
  await registrar('vaults', vieja);
  await dbDelete('handles', 'ultima');
}

// Pide permiso de lectura y escritura si hace falta (requiere un gesto del usuario).
export async function ensurePermission(handle, pedirSiFalta = true) {
  const opts = { mode: 'readwrite' };
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  if (!pedirSiFalta) return false;
  return (await handle.requestPermission(opts)) === 'granted';
}
