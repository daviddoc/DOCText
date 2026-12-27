// IndexedDB mínima. Guarda los accesos a carpetas y archivos (los "handles" no caben en localStorage).
// Almacenes: 'vaults' (bóvedas registradas), 'recent' (archivos externos recientes) y 'borradores' (notas sueltas sin guardar en un archivo) 'indice' (copia del índice de cada bóveda, para abrirla antes la próxima vez) y 'hist_meta'/'hist_datos' (historial de versiones).

let dbPromise;

function abrir() {
  if (!dbPromise) {
    dbPromise = new Promise((ok, mal) => {
      const req = indexedDB.open('folio', 5);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('vaults')) db.createObjectStore('vaults', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('recent')) db.createObjectStore('recent', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
        if (!db.objectStoreNames.contains('borradores')) db.createObjectStore('borradores', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('indice')) db.createObjectStore('indice');
        // Historial de versiones (Ajustes → Historial → En este dispositivo): datos por un lado y fichas por otro, para listar sin cargar textos.
        if (!db.objectStoreNames.contains('hist_meta')) db.createObjectStore('hist_meta', { keyPath: 'id' }).createIndex('boveda', 'boveda');
        if (!db.objectStoreNames.contains('hist_datos')) db.createObjectStore('hist_datos');
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => mal(req.error);
    });
  }
  return dbPromise;
}

const pedir = (req) => new Promise((ok, mal) => { req.onsuccess = () => ok(req.result); req.onerror = () => mal(req.error); });

export async function dbAll(store) {
  const db = await abrir();
  return pedir(db.transaction(store).objectStore(store).getAll());
}

export async function dbAllIdx(store, indice, valor) {
  const db = await abrir();
  return pedir(db.transaction(store).objectStore(store).index(indice).getAll(valor));
}

export async function dbGet(store, key) {
  const db = await abrir();
  return pedir(db.transaction(store).objectStore(store).get(key));
}

export async function dbPut(store, value, key) {
  const db = await abrir();
  return pedir(db.transaction(store, 'readwrite').objectStore(store).put(value, key));
}

export async function dbDelete(store, key) {
  const db = await abrir();
  return pedir(db.transaction(store, 'readwrite').objectStore(store).delete(key));
}

export const newId = () => (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
