// Historial de versiones de las notas. Cada versión es el texto completo (comprimido si se puede), con su fecha y motivo.
// Dónde se guarda (Ajustes → Historial):
//   'dispositivo': en este navegador o en esta app (IndexedDB). No ensucia la bóveda, pero no viaja a otros dispositivos.
//   'boveda': dentro de la bóveda, en «.doctext/historial/» (oculta en el explorador, fuera del índice y la búsqueda).
//   'desactivado': no se guarda nada.
// Cuánto se conserva: todo lo de las últimas 24 horas; luego una por día durante 30 días y una por semana hasta 6 meses.
// Tope por bóveda: 50 MB; al pasarlo se borran las más antiguas (nunca la última de cada nota).
import { settings } from './settings.js';
import { dbAllIdx, dbGet, dbPut, dbDelete, newId } from './db.js';

const MIN = 60e3, HORA = 60 * MIN, DIA = 24 * HORA;
export const INTERVALO = 10 * MIN;
export const TOPE = 50 * 1024 * 1024;
const CARPETA = '.doctext/historial';

export const contarPalabras = (t) => (String(t).match(/[\p{L}\p{N}]+/gu) || []).length;
function huella(t) { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return `${t.length}:${(h >>> 0).toString(36)}`; }

async function comprimir(texto) {
  if (!globalThis.CompressionStream) return { datos: texto, gz: false };
  const s = new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'));
  return { datos: new Uint8Array(await new Response(s).arrayBuffer()), gz: true };
}
async function descomprimir(datos, gz) {
  if (!gz) return typeof datos === 'string' ? datos : new TextDecoder().decode(datos);
  const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).text();
}

// Qué versiones sobran (ids), según la antigüedad y el tope. metas: [{ id, path, t, tam }].
export function sobrantes(metas, ahora = Date.now(), tope = TOPE) {
  const fuera = new Set();
  const porNota = new Map();
  for (const m of metas) (porNota.get(m.path) || porNota.set(m.path, []).get(m.path)).push(m);
  const ultimas = new Set();
  for (const lista of porNota.values()) {
    lista.sort((a, b) => b.t - a.t);
    ultimas.add(lista[0].id);
    const vistos = new Set();
    for (const m of lista) {
      const edad = ahora - m.t;
      if (edad < DIA) continue;
      if (edad > 183 * DIA) { if (m.id !== lista[0].id) fuera.add(m.id); continue; }
      const d = new Date(m.t);
      const cubo = edad < 30 * DIA ? `d${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : `s${Math.floor((m.t + 3 * DIA) / (7 * DIA))}`;
      if (vistos.has(cubo) && m.id !== lista[0].id) fuera.add(m.id); else vistos.add(cubo);
    }
  }
  let total = metas.filter((m) => !fuera.has(m.id)).reduce((s, m) => s + (m.tam || 0), 0);
  if (total > tope) {
    for (const m of [...metas].sort((a, b) => a.t - b.t)) {
      if (total <= tope) break;
      if (fuera.has(m.id) || ultimas.has(m.id)) continue;
      fuera.add(m.id); total -= m.tam || 0;
    }
  }
  return [...fuera];
}

// ---- Almacenes ----
class EnDispositivo {
  constructor(boveda) { this.boveda = boveda; }
  async metas() { return dbAllIdx('hist_meta', 'boveda', this.boveda); }
  async poner(meta, datos) { await dbPut('hist_datos', datos, meta.id); await dbPut('hist_meta', { ...meta, boveda: this.boveda }); }
  async leer(meta) { return dbGet('hist_datos', meta.id); }
  async quitar(ids) { for (const id of ids) { await dbDelete('hist_meta', id); await dbDelete('hist_datos', id); } }
  async cambiar(metas) { for (const m of metas) await dbPut('hist_meta', { ...m, boveda: this.boveda }); }
}

class EnBoveda {
  constructor(adapter) { this.a = adapter; this._metas = null; }
  async metas() {
    if (this._metas) return this._metas;
    try { this._metas = JSON.parse(await this.a.read(`${CARPETA}/indice.json`)); } catch { this._metas = []; }
    return this._metas;
  }
  async guardarIndice() {
    try { await this.a.mkdir?.(CARPETA); } catch { /* ya existe */ }
    await this.a.write(`${CARPETA}/indice.json`, JSON.stringify(this._metas));
  }
  ruta(meta) { return `${CARPETA}/v/${meta.id}${meta.gz ? '.gz' : '.md'}`; }
  async poner(meta, datos) {
    try { await this.a.mkdir?.(`${CARPETA}/v`); } catch { /* ya existe */ }
    if (meta.gz) await this.a.writeBinary(this.ruta(meta), datos); else await this.a.write(this.ruta(meta), datos);
    (await this.metas()).push(meta);
    await this.guardarIndice();
  }
  async leer(meta) {
    if (!meta.gz) return this.a.read(this.ruta(meta));
    return new Uint8Array(await (await this.a.readBlob(this.ruta(meta))).arrayBuffer());
  }
  async quitar(ids) {
    const fuera = new Set(ids);
    for (const m of (await this.metas()).filter((x) => fuera.has(x.id))) { try { await this.a.remove(this.ruta(m)); } catch { /* ya no estaba */ } }
    this._metas = (await this.metas()).filter((x) => !fuera.has(x.id));
    await this.guardarIndice();
  }
  async cambiar(cambiadas) {
    const porId = new Map(cambiadas.map((m) => [m.id, m]));
    this._metas = (await this.metas()).map((m) => porId.get(m.id) || m);
    await this.guardarIndice();
  }
}

export class Historial {
  constructor(app) {
    this.app = app;
    this.cola = Promise.resolve();
    this.ultimas = new Map(); // clave de bóveda + ruta → { t, huella } de la última versión guardada
  }

  modo() { return settings.get('historial', 'dispositivo'); }
  activo() { return this.modo() !== 'desactivado' && !!this.app.vault; }

  almacen() {
    const v = this.app.vault;
    if (!v) return null;
    const clave = `${this.modo()}|${v.adapter.id || `${v.kind}:${v.name}`}`;
    if (this._clave !== clave) {
      this._clave = clave;
      this._almacen = this.modo() === 'boveda' ? new EnBoveda(v.adapter) : new EnDispositivo(v.adapter.id || `${v.kind}:${v.name}`);
    }
    return this._almacen;
  }

  // Todo en fila: nunca dos operaciones del historial a la vez.
  enCola(fn) { const r = this.cola.then(fn, fn); this.cola = r.catch(() => {}); return r; }

  // Guarda una versión. Sin `forzar`, como mucho una cada 10 minutos por nota. Nunca dos iguales seguidas.
  guardar(path, texto, motivo, { forzar = false } = {}) {
    if (!this.activo() || texto == null || !path) return Promise.resolve(null);
    const al = this.almacen();
    const k = `${this._clave}|${path}`;
    return this.enCola(async () => {
      const h = huella(texto);
      let ult = this.ultimas.get(k);
      if (!ult) {
        const previa = (await al.metas()).filter((m) => m.path === path).sort((a, b) => b.t - a.t)[0];
        if (previa) ult = { t: previa.t, huella: previa.huella, sesion: false };
      }
      const ahora = Date.now();
      if (ult && ult.huella === h) return null;
      if (!forzar && ult?.sesion && ahora - ult.t < INTERVALO) return null;
      const { datos, gz } = await comprimir(texto);
      const meta = { id: newId(), path, t: ahora, motivo, palabras: contarPalabras(texto), tam: typeof datos === 'string' ? datos.length * 2 : datos.length, gz, huella: h };
      await al.poner(meta, datos);
      this.ultimas.set(k, { t: ahora, huella: h, sesion: true });
      const ids = sobrantes(await al.metas(), ahora);
      if (ids.length) await al.quitar(ids);
      return meta;
    });
  }

  // La versión del disco antes de que la pise un guardado (la primera vez en la sesión y luego cada 10 minutos).
  antesDeGuardar(path, textoDisco) { return this.guardar(path, textoDisco, 'Automática').catch((e) => console.warn('[markdocs] historial', e)); }

  async lista(path) {
    if (!this.app.vault || this.modo() === 'desactivado') return [];
    const al = this.almacen();
    return this.enCola(async () => (await al.metas()).filter((m) => m.path === path).sort((a, b) => b.t - a.t));
  }

  async leer(meta) {
    const al = this.almacen();
    return this.enCola(async () => descomprimir(await al.leer(meta), meta.gz));
  }

  // Al renombrar o mover (también carpetas), el historial sigue a la nota.
  renombrar(desde, hasta) {
    if (!this.app.vault || this.modo() === 'desactivado') return Promise.resolve();
    const al = this.almacen();
    return this.enCola(async () => {
      const mover = (p) => (p === desde ? hasta : p.startsWith(`${desde}/`) ? hasta + p.slice(desde.length) : null);
      const cambiadas = (await al.metas()).filter((m) => mover(m.path) != null).map((m) => ({ ...m, path: mover(m.path) }));
      if (cambiadas.length) await al.cambiar(cambiadas);
      for (const [k, v] of [...this.ultimas]) { const [a, b, p] = k.split('|'); const n = mover(p); if (n != null) { this.ultimas.delete(k); this.ultimas.set(`${a}|${b}|${n}`, v); } }
    }).catch((e) => console.warn('[markdocs] historial', e));
  }

  // Notas que tienen historial pero ya no existen: [{ path, t }].
  async borradas() {
    if (!this.app.vault || this.modo() === 'desactivado') return [];
    const al = this.almacen();
    const metas = await this.enCola(() => al.metas());
    const ult = new Map();
    for (const m of metas) if (!this.app.vault.editable(m.path) && (!ult.has(m.path) || ult.get(m.path) < m.t)) ult.set(m.path, m.t);
    return [...ult].map(([path, t]) => ({ path, t })).sort((a, b) => b.t - a.t);
  }
}
