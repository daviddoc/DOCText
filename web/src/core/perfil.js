import { Emitter } from './events.js';
import { settings, AJUSTES_PORTABLES } from './settings.js';
import { dbGet, dbPut, dbDelete } from './db.js';
import * as F from './perfil-formato.js';

// Perfil: etiquetas base, snippets, personas y ajustes que viajan. Son archivos de texto en una carpeta «.doctext».
// Se usa el primer sitio que tenga alguno de esos archivos, en este orden:
//   1. la bóveda abierta (.doctext dentro de ella)
//   2. la carpeta del programa (.exe o ejecutable de Linux: .doctext junto a él, p. ej. en un pendrive)
//   3. archivos arrastrados a la ventana en esta sesión
//   4. una carpeta o unos archivos elegidos a mano (se recuerdan: Chrome/Edge en el ordenador, la app de Android)
//   5. el almacenamiento propio de la app de Android
//   6. una copia en este dispositivo (lo último que se cargó)
// Si ninguno tiene archivos, se crean en el primero donde se pueda escribir.

const NOMBRES = [...Object.values(F.ARCHIVOS), F.ARCHIVO_PERSONAS_CSV];
const CLAVE_COPIA = 'markdocs:perfil-copia';
const CLAVE_ELEGIDO = 'markdocs:perfil-elegido';
const CLAVE_PENDIENTE = 'markdocs:perfil-pendiente'; // { archivo: texto } cambiado en «este dispositivo»
const leerPendiente = () => { try { return JSON.parse(localStorage.getItem(CLAVE_PENDIENTE)) || {}; } catch { return {}; } };
const nombreDe = (ruta) => String(ruta || '').split(/[\\/]/).filter(Boolean).pop() || '';

// ---------- Fuentes ----------

class FuenteBoveda {
  constructor(vault, android = false) {
    this.vault = vault;
    this.tipo = android ? 'app' : 'boveda';
    this.descripcion = android ? 'el almacenamiento de la app' : `la bóveda «${vault.adapter.name || vault.name}»`;
    this.ruta = '.doctext';
    this.crear = true;
  }
  async presentes() { return new Set((await this.vault.listDir('.doctext')).filter((x) => x.kind !== 'folder').map((x) => x.name)); }
  async leer(n) { try { return await this.vault.readRaw(`.doctext/${n}`); } catch { return null; } }
  escribir(n, t) { return this.vault.writeRaw(`.doctext/${n}`, t); }
}

// .exe / .AppImage: una carpeta del disco. Si la carpeta es la propia «.doctext», se usa tal cual.
class FuenteDisco {
  constructor(raiz, tipo, descripcion) {
    this.raiz = raiz;
    this.tipo = tipo;
    this.descripcion = descripcion;
    this.base = ['.doctext', '.markdocs'].includes(nombreDe(raiz)) ? '' : '.doctext'; // «.markdocs» era el nombre antiguo
    this.ruta = `${raiz}${this.base ? `/${this.base}` : ''}`;
    this.crear = true;
  }
  inv(orden, args) { return window.__TAURI__.core.invoke(orden, args); }
  rel(n) { return this.base ? `${this.base}/${n}` : n; }
  // Si junto al programa solo hay la carpeta antigua (.markdocs), se renombra a .doctext la primera vez.
  async migrar() {
    if (this.base !== '.doctext' || this._migrada) return;
    this._migrada = true;
    try {
      const hay = async (rel) => (await this.inv('listar_dir', { raiz: this.raiz, rel })).length > 0;
      if (!(await hay('.doctext')) && (await hay('.markdocs'))) await this.inv('renombrar', { raiz: this.raiz, de: '.markdocs', a: '.doctext' });
    } catch { /* no hay carpeta antigua o no se puede renombrar */ }
  }
  async presentes() { try { await this.migrar(); return new Set((await this.inv('listar_dir', { raiz: this.raiz, rel: this.base })).filter((x) => x.kind !== 'folder').map((x) => x.name)); } catch { return new Set(); } }
  async leer(n) { try { return await this.inv('leer', { raiz: this.raiz, rel: this.rel(n) }); } catch { return null; } }
  escribir(n, t) { return this.inv('escribir', { raiz: this.raiz, rel: this.rel(n), texto: t }); }
}

// Carpeta elegida en el navegador (File System Access). Usa su «.doctext» si la tiene; si no, la propia carpeta.
class FuenteCarpetaNavegador {
  constructor(handle) {
    this.handle = handle;
    this.tipo = 'carpeta';
    this.descripcion = `la carpeta «${handle.name}»`;
    this.ruta = handle.name;
    this.crear = true;
    this.dir = null;
  }
  async permiso(pedir = false) {
    const o = { mode: 'readwrite' };
    if ((await this.handle.queryPermission?.(o)) === 'granted') return true;
    return pedir && (await this.handle.requestPermission?.(o)) === 'granted';
  }
  async carpeta(crear = false) {
    if (this.dir) return this.dir;
    if (this.handle.name === '.doctext' || this.handle.name === '.markdocs') return (this.dir = this.handle);
    try { this.dir = await this.handle.getDirectoryHandle('.doctext'); this.ruta = `${this.handle.name}/.doctext`; return this.dir; } catch { /* no tiene */ }
    // Carpeta antigua (.markdocs): el navegador no puede renombrar carpetas, así que se sigue usando tal cual.
    try { this.dir = await this.handle.getDirectoryHandle('.markdocs'); this.ruta = `${this.handle.name}/.markdocs`; return this.dir; } catch { /* no tiene */ }
    for await (const [n] of this.handle.entries()) if (NOMBRES.includes(n)) return (this.dir = this.handle);
    if (!crear) return null;
    this.dir = await this.handle.getDirectoryHandle('.doctext', { create: true });
    this.ruta = `${this.handle.name}/.doctext`;
    return this.dir;
  }
  async presentes() {
    if (!(await this.permiso())) return new Set();
    const d = await this.carpeta().catch(() => null);
    const s = new Set();
    if (d) for await (const [n, h] of d.entries()) if (h.kind === 'file') s.add(n);
    return s;
  }
  async leer(n) {
    try { const d = await this.carpeta(); return d ? await (await (await d.getFileHandle(n)).getFile()).text() : null; } catch { return null; }
  }
  async escribir(n, t) {
    if (!(await this.permiso(true))) throw new Error('No hay permiso para escribir en la carpeta');
    const d = await this.carpeta(true);
    const w = await (await d.getFileHandle(n, { create: true })).createWritable();
    await w.write(t);
    await w.close();
  }
}

// Archivos sueltos: arrastrados o elegidos (con handle se pueden guardar; sin él, los cambios quedan en memoria).
class FuenteArchivos {
  constructor(entradas, tipo, descripcion) {
    this.entradas = new Map(entradas.filter((e) => NOMBRES.includes(e.nombre)).map((e) => [e.nombre, e]));
    this.tipo = tipo;
    this.descripcion = descripcion;
    this.ruta = [...this.entradas.keys()].join(', ');
    this.crear = false;
    this.memoria = new Map(); // lo que no se pudo guardar en el archivo
  }
  get vacia() { return !this.entradas.size; }
  async presentes() { return new Set([...this.entradas.keys(), ...this.memoria.keys()]); }
  async leer(n) {
    if (this.memoria.has(n)) return this.memoria.get(n);
    const e = this.entradas.get(n);
    if (!e) return null;
    try {
      if (e.uri) return JSON.parse(window.MarkDocsAndroid.leerUri(e.uri)).datos ?? null;
      if (e.handle) return await (await e.handle.getFile()).text();
      if (e.file) return await e.file.text();
    } catch { /* ilegible */ }
    return null;
  }
  async escribir(n, t) {
    const e = this.entradas.get(n);
    try {
      if (e?.uri && e.escritura !== false) {
        const r = JSON.parse(window.MarkDocsAndroid.escribirUri(e.uri, t));
        if (r.ok) { this.memoria.delete(n); return; }
      } else if (e?.handle) {
        const o = { mode: 'readwrite' };
        if ((await e.handle.queryPermission(o)) === 'granted' || (await e.handle.requestPermission(o)) === 'granted') {
          const w = await e.handle.createWritable();
          await w.write(t);
          await w.close();
          this.memoria.delete(n);
          return;
        }
      }
    } catch (err) { console.warn('[markdocs] perfil: no se pudo guardar', n, err); }
    this.memoria.set(n, t);
    this.sinGuardar = true;
  }
}

// Carpeta elegida en la app de Android (permiso permanente sobre la carpeta).
class FuenteCarpetaAndroid {
  constructor(tree, nombre) {
    this.tree = tree;
    this.tipo = 'carpeta';
    this.descripcion = `la carpeta «${nombre || 'elegida'}»`;
    this.ruta = nombre || tree;
    this.crear = true;
    this.base = /(^|[/:])\.(doctext|markdocs)$/.test(decodeURIComponent(tree)) ? '' : null; // '' = la propia carpeta; null = buscar .doctext (o la antigua .markdocs)
    this.uris = null;
  }
  llamar(m, ...a) { const r = JSON.parse(window.MarkDocsAndroid[m](...a)); if (!r.ok) throw new Error(r.error || m); return r.datos; }
  async mapa() {
    if (this.uris) return this.uris;
    const raiz = this.llamar('listarCarpetaDatos', this.tree, '');
    let hijos = raiz;
    if (this.base !== '') {
      const md = raiz.find((x) => x.carpeta && x.nombre === '.doctext') || raiz.find((x) => x.carpeta && x.nombre === '.markdocs');
      if (md) { this.base = md.uri; hijos = this.llamar('listarCarpetaDatos', this.tree, md.uri); } else this.base = raiz.some((x) => NOMBRES.includes(x.nombre)) ? '' : null;
    }
    this.uris = new Map((this.base === null ? [] : hijos).filter((x) => !x.carpeta).map((x) => [x.nombre, x.uri]));
    return this.uris;
  }
  async presentes() { try { return new Set((await this.mapa()).keys()); } catch { return new Set(); } }
  async leer(n) { try { const u = (await this.mapa()).get(n); return u ? this.llamar('leerUri', u) : null; } catch { return null; } }
  async escribir(n, t) {
    const m = await this.mapa();
    if (this.base === null) this.base = this.llamar('crearEnCarpetaDatos', this.tree, '', '.doctext', true);
    let u = m.get(n);
    if (!u) { u = this.llamar('crearEnCarpetaDatos', this.tree, this.base, n, false); m.set(n, u); }
    this.llamar('escribirUri', u, t);
  }
}

// Copia en este dispositivo: lo último que se cargó (y lo que se cambie sin ningún otro sitio disponible).
class FuenteLocal {
  constructor() {
    this.tipo = 'local';
    this.descripcion = 'este dispositivo';
    this.ruta = '';
    this.crear = true;
  }
  copia() { try { return JSON.parse(localStorage.getItem(CLAVE_COPIA)) || { textos: {} }; } catch { return { textos: {} }; } }
  async presentes() { return new Set(Object.keys(this.copia().textos || {}).filter((n) => this.copia().textos[n] != null)); }
  async leer(n) { return this.copia().textos?.[n] ?? null; }
  async escribir(n, t) {
    const c = this.copia();
    c.textos = { ...(c.textos || {}), [n]: t };
    try {
      localStorage.setItem(CLAVE_COPIA, JSON.stringify(c));
      localStorage.setItem(CLAVE_PENDIENTE, JSON.stringify({ ...leerPendiente(), [n]: t }));
    } catch { /* lleno */ }
  }
}

// ---------- Perfil ----------

export class Perfil extends Emitter {
  constructor(app) {
    super();
    this.app = app;
    this.fuente = null;
    this.textos = {};
    this.arrastrados = null; // FuenteArchivos de esta sesión
    this.elegida = null; // fuente elegida a mano (recordada)
    this.colas = new Map();
    this.cargado = false;
    this.parsear();
    settings.alCambiar = (clave) => { if (AJUSTES_PORTABLES.has(clave) && !this._aplicandoAjustes) this.programarAjustes(); };
  }

  // ---- Datos ----
  get etiquetas() { return this.datos.etiquetas; }
  get snippets() { return this.datos.snippets; }
  get personas() { return this.datos.personas; }
  get ajustes() { return this.datos.ajustes; }
  // Archivo donde están las personas: personas.md, o personas.csv si no hay personas.md.
  get archivoPersonas() { return this.datos.personas.formato === 'csv' ? F.ARCHIVO_PERSONAS_CSV : F.ARCHIVOS.personas; }
  personasArroba() { return this._arroba ||= F.personasParaArroba(this.datos.personas); }

  parsear() {
    const t = this.textos;
    let ajustes = {};
    try { ajustes = F.leerAjustes(t[F.ARCHIVOS.ajustes]); } catch (err) { console.warn('[markdocs] ajustes.json no válido', err); }
    this.datos = {
      etiquetas: F.leerEtiquetas(t[F.ARCHIVOS.etiquetas]),
      snippets: F.leerSnippets(t[F.ARCHIVOS.snippets]),
      personas: t[F.ARCHIVOS.personas] == null && t[F.ARCHIVO_PERSONAS_CSV] != null
        ? F.leerPersonasCsv(t[F.ARCHIVO_PERSONAS_CSV])
        : F.leerPersonas(t[F.ARCHIVOS.personas]),
      ajustes,
    };
    this._arroba = null;
  }

  // Texto de un archivo (si no existe, el que tendría vacío).
  texto(n) {
    if (this.textos[n] != null) return this.textos[n];
    return {
      [F.ARCHIVOS.etiquetas]: F.escribirEtiquetas([]),
      [F.ARCHIVOS.snippets]: F.escribirSnippets([]),
      [F.ARCHIVOS.personas]: F.escribirPersonas(F.leerPersonas('')),
      [F.ARCHIVOS.ajustes]: F.escribirAjustes({}),
    }[n] ?? '';
  }

  descripcion() {
    if (!this.fuente) return 'sin cargar';
    return this.fuente.descripcion;
  }

  // ---- Elegir carpeta o archivos ----
  async recordarElegida() {
    try {
      const e = JSON.parse(localStorage.getItem(CLAVE_ELEGIDO) || 'null');
      if (!e) return null;
      if (e.tipo === 'tauri') return new FuenteDisco(e.ruta, 'carpeta', `la carpeta «${nombreDe(e.ruta)}»`);
      if (e.tipo === 'android-carpeta' && window.MarkDocsAndroid) return new FuenteCarpetaAndroid(e.uri, e.nombre);
      if (e.tipo === 'android-archivos' && window.MarkDocsAndroid) return new FuenteArchivos(e.archivos, 'archivos', 'los archivos elegidos');
      if (e.tipo === 'navegador-carpeta') { const h = await dbGet('handles', 'perfil-carpeta'); return h ? new FuenteCarpetaNavegador(h) : null; }
      if (e.tipo === 'navegador-archivos') {
        const hs = (await dbGet('handles', 'perfil-archivos')) || [];
        return hs.length ? new FuenteArchivos(hs.map((handle) => ({ nombre: handle.name, handle })), 'archivos', 'los archivos elegidos') : null;
      }
    } catch (err) { console.warn('[markdocs] perfil: no se pudo recuperar la carpeta elegida', err); }
    return null;
  }

  async elegir(datos) {
    if (datos.tipo === 'navegador-carpeta') await dbPut('handles', datos.handle, 'perfil-carpeta');
    if (datos.tipo === 'navegador-archivos') await dbPut('handles', datos.handles, 'perfil-archivos');
    const { handle, handles, ...guardable } = datos;
    localStorage.setItem(CLAVE_ELEGIDO, JSON.stringify(guardable));
    this.elegida = null;
    await this.cargar();
  }

  async olvidarElegida() {
    localStorage.removeItem(CLAVE_ELEGIDO);
    await dbDelete('handles', 'perfil-carpeta').catch(() => {});
    await dbDelete('handles', 'perfil-archivos').catch(() => {});
    this.elegida = null;
    await this.cargar();
  }

  tieneElegida() { return !!localStorage.getItem(CLAVE_ELEGIDO); }

  // Archivos o carpeta soltados en la ventana (solo esta sesión). entradas: [{ nombre, handle?, file? }]
  async usarArrastrados(entradas) {
    const f = new FuenteArchivos(entradas, 'arrastrados', 'los archivos arrastrados');
    if (f.vacia) return false;
    this.arrastrados = f;
    await this.cargar();
    return true;
  }

  async usarCarpetaArrastrada(handle) {
    await this.elegir({ tipo: 'navegador-carpeta', handle, nombre: handle.name });
  }

  // ---- Carga ----
  async candidatos() {
    const vault = this.app.vault;
    const android = vault?.adapter?.kind === 'android';
    const out = [];
    if (vault && !android) out.push(new FuenteBoveda(vault));
    if (window.__TAURI__?.core?.invoke) {
      try {
        const raiz = await window.__TAURI__.core.invoke('carpeta_programa');
        if (raiz) out.push(new FuenteDisco(raiz, 'programa', 'la carpeta del programa'));
      } catch { /* versión sin la orden */ }
    }
    if (this.arrastrados) out.push(this.arrastrados);
    this.elegida ||= await this.recordarElegida();
    if (this.elegida) out.push(this.elegida);
    if (vault && android) out.push(new FuenteBoveda(vault, true));
    if (!vault) out.push(new FuenteLocal()); // con una bóveda abierta, lo nuevo se crea en ella
    return out;
  }

  async cargar({ revisar = false } = {}) {
    if (this._cargando) return this._cargando;
    this._cargando = (async () => {
      const cands = await this.candidatos();
      let elegida = null;
      let presentes = new Set();
      for (const c of cands) {
        let p;
        try { p = await c.presentes(); } catch { continue; }
        p = new Set([...p].filter((n) => NOMBRES.includes(n)));
        if (p.size) { elegida = c; presentes = p; break; }
      }
      if (!elegida) elegida = cands.find((c) => c.crear) || cands[cands.length - 1];
      const textos = {};
      for (const n of NOMBRES) textos[n] = presentes.has(n) ? await elegida.leer(n) : null;
      const cambiaFuente = !this.fuente || this.fuente.tipo !== elegida.tipo || this.fuente.ruta !== elegida.ruta;
      const cambiaTexto = NOMBRES.some((n) => (this.textos[n] ?? null) !== (textos[n] ?? null));
      const pendientesLocales = elegida.tipo !== 'local' ? this.pendientesLocales(textos) : [];
      this.fuente = elegida;
      this.textos = textos;
      this.cargado = true;
      if (!cambiaFuente && !cambiaTexto) return;
      this.parsear();
      this.guardarCopia();
      this.emit('cambio', { fuente: cambiaFuente });
      this.aplicarAjustes({ revisar });
      if (pendientesLocales.length) this.emit('pendientes', pendientesLocales);
    })();
    try { return await this._cargando; } finally { this._cargando = null; }
  }

  // Revisa si los archivos han cambiado fuera (OneDrive, otro programa…). Se llama al volver a la ventana.
  async revisar() {
    if (this.colas.size || Date.now() - (this._revisado || 0) < 3000) return;
    this._revisado = Date.now();
    await this.cargar({ revisar: true }).catch((err) => console.warn('[markdocs] perfil', err));
  }

  guardarCopia() {
    if (this.fuente?.tipo === 'local') return;
    try { localStorage.setItem(CLAVE_COPIA, JSON.stringify({ origen: this.fuente?.descripcion, textos: this.textos })); } catch { /* lleno */ }
  }

  // Cambios hechos sin ningún sitio disponible (en «este dispositivo») que no están en la fuente que se acaba de cargar.
  pendientesLocales(textos) {
    const p = leerPendiente();
    return Object.keys(p).filter((n) => NOMBRES.includes(n) && p[n] !== textos[n]).map((n) => ({ nombre: n, texto: p[n] }));
  }

  async pasarPendientes(lista) {
    for (const { nombre, texto } of lista) await this.guardarTexto(nombre, texto);
    this.descartarPendientes();
  }

  descartarPendientes() { localStorage.removeItem(CLAVE_PENDIENTE); }

  // ---- Escritura ----
  // Guarda el texto de un archivo en la fuente actual (en orden: una escritura por archivo a la vez).
  async guardarTexto(nombre, texto) {
    if (!this.cargado) await this.cargar();
    const anterior = this.colas.get(nombre) || Promise.resolve();
    const p = anterior.catch(() => {}).then(async () => {
      await this.fuente.escribir(nombre, texto);
      this.textos[nombre] = texto;
    });
    this.colas.set(nombre, p);
    try { await p; } finally { if (this.colas.get(nombre) === p) this.colas.delete(nombre); }
    this.parsear();
    this.guardarCopia();
    this.emit('cambio', { fuente: false, archivo: nombre });
  }

  setEtiquetas(lista) { return this.guardarTexto(F.ARCHIVOS.etiquetas, F.escribirEtiquetas(lista)); }
  setSnippets(lista) { return this.guardarTexto(F.ARCHIVOS.snippets, F.escribirSnippets(lista)); }
  setPersonas(tabla) {
    const base = this.datos.personas;
    const csv = this.archivoPersonas === F.ARCHIVO_PERSONAS_CSV;
    return this.guardarTexto(this.archivoPersonas, F.escribirPersonas(csv ? { ...tabla, formato: 'csv', bom: base.bom, eol: base.eol } : tabla));
  }

  // ---- Ajustes ----
  // Ajustes que viajan: los que hay ahora en este dispositivo.
  ajustesActuales() {
    const o = {};
    for (const k of AJUSTES_PORTABLES) { const v = settings.get(k, undefined); if (v !== undefined) o[k] = v; }
    return o;
  }

  programarAjustes() {
    if (!this.cargado) return; // hasta saber qué dice el perfil, no se pisa
    clearTimeout(this._tAjustes);
    this._tAjustes = setTimeout(() => {
      const texto = F.escribirAjustes(this.ajustesActuales());
      if (texto === this.textos[F.ARCHIVOS.ajustes]) return;
      this.guardarTexto(F.ARCHIVOS.ajustes, texto).catch((err) => console.warn('[markdocs] no se pudieron guardar los ajustes en el perfil', err));
    }, 500);
  }

  // Pasa los ajustes del archivo a este dispositivo. Si alguno cambia, hay que volver a cargar la app para aplicarlo:
  // al arrancar se hace solo (una vez); más tarde, se ofrece con un aviso.
  aplicarAjustes() {
    const a = this.datos.ajustes;
    const cambiados = Object.keys(a).filter((k) => AJUSTES_PORTABLES.has(k) && JSON.stringify(settings.get(k, undefined)) !== JSON.stringify(a[k]));
    if (!cambiados.length) return;
    this._aplicandoAjustes = true;
    try { for (const k of cambiados) settings.set(k, a[k]); } finally { this._aplicandoAjustes = false; }
    this.emit('ajustes', cambiados);
  }
}

export { NOMBRES as ARCHIVOS_PERFIL };
