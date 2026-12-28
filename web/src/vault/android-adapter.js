import { basename, dirname, isMarkdown, isTextoPlano } from '../core/paths.js';

// Adaptador de la app de Android. En Android no hay acceso a la carpeta de OneDrive: se trabaja con
//  · archivos sueltos: los que llegan con «Abrir con» (MiXplorer, Gestor de Archivos Plus…) o se eligen en el
//    selector del sistema. Se guardan en su sitio (content://…). Se recuerdan por su nombre: si vuelve a llegar
//    un archivo con el mismo nombre (MiXplorer crea una copia temporal cada vez), sustituye al anterior.
//  · el almacenamiento propio de la app: la configuración (.doctext: plugins y sus datos) y las notas nuevas.
// La parte nativa es window.MarkDocsAndroid (MainActivity.java). Cada llamada devuelve JSON { ok, datos | error }.

const CLAVE = 'markdocs:sueltos';
// Cambios de archivos sueltos que todavía no se han escrito en el original. Se escriben al salir de la app o
// pasarla a segundo plano, al cerrar la nota o con «Guardar». Así MiXplorer y Gestor de Archivos Plus no
// suben el archivo a OneDrive cada vez que se escribe, como pasaba con Acode. Se guardan también aquí por si
// la app se cierra de golpe: { [ruta]: { uri, texto, fecha } }.
const CLAVE_PENDIENTES = 'markdocs:pendientes';
// Notas del almacenamiento de la app que se ven en esta sesión: cada sesión empieza con la lista vacía.
// Las notas no se borran: siguen ahí y vuelven a verse con «Mostrar las notas guardadas en la app».
const internasVisibles = new Set();
let mostrarInternas = false;
const visibleInterna = (path, kind) => mostrarInternas || path === '.doctext' || path.startsWith('.doctext/') ||
  internasVisibles.has(path) || (kind === 'folder' && [...internasVisibles].some((v) => v.startsWith(`${path}/`)));
const marcarInterna = (path) => { if (path) internasVisibles.add(path); };
const nativo = () => window.MarkDocsAndroid;
// Carpeta que tiene seleccionada la parte nativa ahora mismo (null: sin saber).
let raizNativa = null;
function llamar(metodo, ...args) {
  const r = JSON.parse(nativo()[metodo](...args));
  if (!r.ok) throw new Error(r.error || `Falló ${metodo}`);
  return r.datos;
}
import { b64aBytes, bytesAb64, comprobarTamano } from './base64.js';

// Bóvedas en carpetas del móvil (con el permiso «Acceso a todos los archivos», como Markor).
// La activa se recuerda; '' es el almacenamiento propio de la app («Notas de la app»).
const CLAVE_ACTIVA = 'markdocs:bovedaAndroid';
const CLAVE_CARPETAS = 'markdocs:bovedasAndroid';
const leerLS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const ponerLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } };
// Respuestas del sistema que llegan por un callback global (permiso y selector de carpeta).
const esperar = (nombre, lanzar) => new Promise((ok) => {
  window[nombre] = (r) => { window[nombre] = null; ok(typeof r === 'string' ? JSON.parse(r) : r); };
  try { lanzar(); } catch (e) { window[nombre] = null; ok({ ok: false, error: String(e?.message || e) }); }
});

export class AndroidAdapter {
  // carpeta: ruta absoluta de una carpeta del móvil, o '' para el almacenamiento de la app.
  // Por defecto, la bóveda activa. Si la carpeta no se puede usar (sin permiso, ya no existe…), se vuelve al
  // almacenamiento de la app y queda el motivo en `error`; con { estricto: true } se lanza el error.
  constructor(carpeta = AndroidAdapter.carpetaActiva(), { estricto = false } = {}) {
    this.kind = 'android';
    this.error = null;
    this.carpeta = carpeta || '';
    if (AndroidAdapter.supported() && nativo().usarBoveda) {
      try { llamar('usarBoveda', this.carpeta); raizNativa = this.carpeta; }
      catch (err) {
        raizNativa = null;
        if (estricto || !this.carpeta) throw err;
        this.error = err.message;
        this.carpeta = '';
        llamar('usarBoveda', '');
        raizNativa = '';
      }
    }
    this.id = this.carpeta ? `android:${this.carpeta}` : 'android:app';
    this.name = this.carpeta ? basename(this.carpeta) || this.carpeta : 'Notas de la app';
  }

  static supported() { return typeof window !== 'undefined' && !!window.MarkDocsAndroid; }

  // Antes de tocar archivos de la bóveda: que la parte nativa apunte a esta carpeta (puede haber otra
  // bóveda creada después, p. ej. al cambiar de bóveda mientras se guardan las notas de la anterior).
  activar() {
    if (raizNativa === this.carpeta || !nativo().usarBoveda) return;
    llamar('usarBoveda', this.carpeta);
    raizNativa = this.carpeta;
  }

  // ---------- bóvedas en carpetas ----------
  static carpetaActiva() { return leerLS(CLAVE_ACTIVA, ''); }
  static fijarActiva(ruta) { ponerLS(CLAVE_ACTIVA, ruta || ''); }
  static carpetas() { return leerLS(CLAVE_CARPETAS, []); }
  static anadirCarpeta(ruta) { const l = AndroidAdapter.carpetas().filter((r) => r !== ruta); l.unshift(ruta); ponerLS(CLAVE_CARPETAS, l); }
  static quitarCarpeta(ruta) {
    ponerLS(CLAVE_CARPETAS, AndroidAdapter.carpetas().filter((r) => r !== ruta));
    if (AndroidAdapter.carpetaActiva() === ruta) AndroidAdapter.fijarActiva('');
  }
  static permiso() { try { return !!llamar('permisoArchivos'); } catch { return false; } }
  // Abre los ajustes de Android para conceder el permiso; responde al volver a la app.
  static pedirPermiso() { return esperar('markdocsPermisoArchivos', () => nativo().pedirPermisoArchivos()).then((r) => r === true || r?.ok === true); }
  // Selector de carpetas del sistema: { ok, ruta, nombre } o { ok: false, error }.
  static elegirCarpeta() { return esperar('markdocsCarpetaBoveda', () => nativo().elegirCarpetaBoveda()); }
  static carpetaPorDefecto() { try { return llamar('carpetaPorDefecto'); } catch { return ''; } }
  static notasEnApp() { try { return llamar('notasEnApp'); } catch { return 0; } }
  // Copia las notas de la app a una carpeta sin sobrescribir nada. Devuelve cuántos archivos copió.
  static copiarAppA(ruta) { return llamar('copiarAppA', ruta); }

  // Al arrancar la app: la lista de archivos sueltos empieza vacía (los originales no se tocan).
  static empezarSesion() { try { localStorage.removeItem(CLAVE); } catch { /* */ } }
  static mostrarInternas(si = true) { mostrarInternas = si; }
  static internasVisibles() { return mostrarInternas; }

  // ---------- cambios pendientes de escribir en el original ----------
  pendientes() { try { return JSON.parse(localStorage.getItem(CLAVE_PENDIENTES)) || {}; } catch { return {}; } }
  guardarPendientes(o) { try { localStorage.setItem(CLAVE_PENDIENTES, JSON.stringify(o)); } catch { /* sin sitio: queda en memoria */ } this._pend = o; }
  pendiente(path) { return (this._pend || this.pendientes())[path] || null; }
  hayPendientes() { return Object.keys(this._pend || this.pendientes()).length > 0; }
  descartarPendiente(path) { const o = this.pendientes(); delete o[path]; this.guardarPendientes(o); }

  // Escribe en el original lo pendiente (de una ruta o de todas). Síncrono: sirve también al pasar a segundo plano.
  // Devuelve las rutas que no se pudieron escribir: { path, error }.
  volcar(path = null) {
    const o = this.pendientes();
    const fallos = [];
    for (const [p, x] of Object.entries(o)) {
      if (path != null && p !== path) continue;
      try { llamar('escribirUri', x.uri, x.texto); delete o[p]; }
      catch (err) { fallos.push({ path: p, error: err.message }); }
    }
    this.guardarPendientes(o);
    return fallos;
  }

  // ---------- archivos sueltos ----------
  sueltos() { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } }
  guardarSueltos(l) { localStorage.setItem(CLAVE, JSON.stringify(l)); }
  suelto(path) { return this.sueltos().find((s) => s.path === path) || null; }
  esSuelto(path) { return !!this.suelto(path); }

  // Un archivo que llega de fuera: { uri, nombre, escritura }. Devuelve su ruta en la lista.
  registrar({ uri, nombre, escritura = true }) {
    const l = this.sueltos();
    const n = (nombre || 'Sin nombre.md').replace(/[\\/]/g, '_');
    const path = /\.[a-z0-9]+$/i.test(n) ? n : `${n}.md`;
    const i = l.findIndex((s) => s.path === path);
    const nuevo = { path, uri, escritura, visto: Date.now() };
    if (i >= 0) l[i] = nuevo; else l.push(nuevo);
    this.guardarSueltos(l);
    return path;
  }

  // Lo que quedó sin escribir de una sesión anterior (la app se cerró de golpe) para un archivo que vuelve a llegar.
  // Se escribe en el archivo nuevo si se acepta recuperarlo.
  recuperar(path) {
    const x = this.pendiente(path);
    const s = this.suelto(path);
    if (!x || !s) return;
    const o = this.pendientes();
    o[path] = { ...x, uri: s.uri };
    this.guardarPendientes(o);
  }

  quitar(path) { this.volcar(path); this.guardarSueltos(this.sueltos().filter((s) => s.path !== path)); }

  // ---------- interfaz de los adaptadores ----------
  async list() {
    const out = [];
    const vistos = new Set();
    for (const s of this.sueltos()) { out.push({ path: s.path, kind: isMarkdown(s.path) ? 'file' : isTextoPlano(s.path) ? 'text' : 'attachment' }); vistos.add(s.path); }
    this.activar();
    for (const x of llamar('listarTodoInterno')) {
      // En una carpeta del móvil se ve todo; en el almacenamiento de la app, solo lo de esta sesión (o todo, si se pide).
      if (vistos.has(x.path) || (!this.carpeta && !visibleInterna(x.path, x.kind))) continue;
      out.push({ path: x.path, kind: x.kind === 'folder' ? 'folder' : isMarkdown(x.path) ? 'file' : isTextoPlano(x.path) ? 'text' : 'attachment' });
    }
    return out;
  }

  async read(p) {
    const s = this.suelto(p);
    if (!s) { this.activar(); return llamar('leerInterno', p); }
    const x = this.pendiente(p);
    if (x && x.uri === s.uri) return x.texto; // lo último escrito aquí, aunque aún no haya llegado al original
    try { return llamar('leerUri', s.uri); }
    catch (err) { throw new Error(`ya no hay permiso para leer «${p}»: vuelve a abrirlo desde MiXplorer o con «Abrir archivo…» (${err.message})`); }
  }

  async write(p, c) {
    const s = this.suelto(p);
    if (s) {
      if (s.escritura === false) throw new Error(`«${p}» se abrió solo para leer: ábrelo con «Abrir con» o desde «Abrir archivo…»`);
      const o = this.pendientes();
      o[p] = { uri: s.uri, texto: String(c), fecha: Date.now() };
      this.guardarPendientes(o);
    } else { this.activar(); llamar('escribirInterno', p, String(c)); marcarInterna(p); }
  }

  async readBlob(p) {
    const s = this.suelto(p);
    if (!s) this.activar();
    return new Blob([b64aBytes(s ? llamar('leerUriBase64', s.uri) : llamar('leerInternoBase64', p))]);
  }

  async writeBinary(p, datos) {
    const bytes = datos instanceof Blob ? new Uint8Array(await datos.arrayBuffer()) : new Uint8Array(datos);
    comprobarTamano(bytes, p);
    this.activar();
    llamar('escribirInternoBase64', p, bytesAb64(bytes));
    marcarInterna(p);
  }

  async mkdir(p) { this.activar(); llamar('mkdirInterno', p); marcarInterna(p); }

  async listDir(path) { try { this.activar(); return llamar('listarInterno', path || ''); } catch { return []; } }

  async rename(from, to) {
    const s = this.suelto(from);
    if (s) {
      // Solo cambia el nombre con el que se ve aquí; el archivo de OneDrive sigue llamándose igual.
      if (dirname(to)) throw new Error('Los archivos abiertos desde otra app no se pueden mover a una carpeta');
      this.guardarSueltos(this.sueltos().map((x) => (x.path === from ? { ...x, path: basename(to) } : x)));
      const o = this.pendientes();
      if (o[from]) { o[basename(to)] = o[from]; delete o[from]; this.guardarPendientes(o); }
      return;
    }
    this.activar();
    llamar('renombrarInterno', from, to);
    for (const v of [...internasVisibles]) {
      if (v === from) { internasVisibles.delete(v); marcarInterna(to); }
      else if (v.startsWith(`${from}/`)) { internasVisibles.delete(v); marcarInterna(to + v.slice(from.length)); }
    }
    marcarInterna(to);
  }

  // Un archivo suelto solo se quita de la lista: el original no se toca.
  async remove(p) {
    if (this.esSuelto(p)) { this.quitar(p); return; }
    this.activar();
    llamar('borrarInterno', p);
  }
}

// Guardar un archivo generado (exportar a PDF, Word…) con el selector del sistema.
// Una sola operación a la vez: la respuesta del sistema llega por un callback global y dos a la vez se pisarían.
let colaGuardado = Promise.resolve();
export function guardarComoNativo(nombre, mime, bytes) {
  comprobarTamano(bytes, nombre);
  const hacer = () => new Promise((ok) => {
    window.markdocsGuardado = (r) => { window.markdocsGuardado = null; ok(typeof r === 'string' ? JSON.parse(r) : r); };
    try { nativo().guardarComo(nombre, mime, bytesAb64(bytes)); } catch (e) { window.markdocsGuardado = null; ok({ ok: false, error: String(e?.message || e) }); }
  });
  const r = colaGuardado.then(hacer, hacer);
  colaGuardado = r.catch(() => {});
  return r;
}

// Compartir una nota con otra app (solo en Android, y en versiones de la app que lo tengan).
export const puedeCompartir = () => typeof nativo()?.compartirTexto === 'function';
export const TOPE_TEXTO_COMPARTIR = 200000; // Android no admite mensajes mucho más grandes entre apps
export function compartirTexto(titulo, texto) { return JSON.parse(nativo().compartirTexto(titulo, texto)); }
export function compartirArchivo(nombre, texto) {
  const ext = nombre.split('.').pop().toLowerCase();
  const mime = /^(md|markdown)$/.test(ext) ? 'text/markdown' : ext === 'csv' ? 'text/csv' : 'text/plain';
  return JSON.parse(nativo().compartirArchivo(nombre, mime, texto));
}
