import { Emitter } from './events.js';
import { isAdjunto, normalize, stem } from './paths.js';
import { dbGet, dbPut } from './db.js';

// Índice de la bóveda: enlaces, etiquetas y encabezados de cada nota, y búsqueda de texto.
// Se construye al abrir la bóveda y se actualiza al guardar, crear, renombrar o borrar.
// Eventos: 'progress' (hechas, total), 'update'

const RE_WIKI = /!?\[\[([^\]\n]+?)\]\]/g;
const RE_MDLINK = /\[[^\]\n]*\]\(([^)\s]+?\.(?:md|markdown))(?:#[^)]*)?\)/gi;
// Etiquetas como en Obsidian: «#» seguido de cualquier carácter salvo espacios, la puntuación ASCII (menos «-», «_» y «/»)
// y la puntuación Unicode general. Así valen «#-CAÑODO·cur·ROBOT-3D», «#2024-nota» o «#año/mes». No vale solo números.
const TAG_CHAR = '[^\\s\\u2000-\\u206F\\u2E00-\\u2E7F\'!"#$%&()*+,.:;<=>?@^`{|}~\\[\\]\\\\]';
// Delante del «#» no puede haber letra, número, «_», «#», «/» ni «&» (así «a#b», «x.com/#ancla» o «&#123;» no son etiquetas).
export const RE_TAG = new RegExp(`(^|[^\\p{L}\\p{N}_#/&\\\\])#(${TAG_CHAR}+)`, 'gu');
export const esEtiqueta = (t) => /\D/.test(t);
const RE_HEADING = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/gm;

// Texto sin tildes ni mayúsculas para buscar. «normalize» deja la cadena en formato de 2 bytes por letra aunque todo
// quepa en 1; pasarla por JSON la devuelve a 1 byte y el índice ocupa la mitad (medido: 29 MB → 15 MB con 3000 notas).
const normalizarCompacto = (texto) => JSON.parse(JSON.stringify(normalize(texto)));

// Número de línea (desde 0) de una posición. Se anotan una sola vez los saltos de línea y cada consulta es una búsqueda binaria:
// así el coste es lineal con el tamaño de la nota (antes se contaba desde el principio en cada enlace, y era cuadrático).
const numerador = (texto) => {
  const saltos = [];
  for (let i = texto.indexOf('\n'); i >= 0; i = texto.indexOf('\n', i + 1)) saltos.push(i);
  return (pos) => {
    let a = 0, b = saltos.length;
    while (a < b) { const m = (a + b) >> 1; if (saltos[m] < pos) a = m + 1; else b = m; }
    return a;
  };
};

// Sustituye por espacios el código (bloques y en línea) y las propiedades YAML: así no se
// cuentan como enlaces o etiquetas, y las posiciones y números de línea no cambian.
export function sinCodigo(texto) {
  const blanco = (s) => s.replace(/[^\n]/g, ' ');
  return texto
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/, blanco)
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, blanco)
    .replace(/`[^`\n]*`/g, blanco);
}

// Etiquetas del YAML (tags: / tag: / etiquetas:) con su posición: [{ tag, from, to }] (from/to sin el «#» si lo lleva).
// Admite «tags: a, b», «tags: [a, b]» (también en varias líneas) y listas «- a».
export function etiquetasYAMLPos(texto) {
  const fm = /^﻿?---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/.exec(texto);
  if (!fm) return [];
  const ini = fm[0].indexOf(fm[1]);
  const cuerpo = fm[1];
  const out = [];
  const tokens = (desde, s) => {
    for (const t of s.matchAll(/[^\s,[\]"'#]+/g)) out.push({ tag: t[0], from: ini + desde + t.index, to: ini + desde + t.index + t[0].length });
  };
  const re = /^(?:tags?|etiquetas)[ \t]*:[ \t]*(.*)$/gim;
  for (let l = re.exec(cuerpo); l; l = re.exec(cuerpo)) {
    const finLinea = l.index + l[0].length;
    const valor = l[1];
    const valorDesde = finLinea - valor.length;
    if (valor.trim()) {
      tokens(valorDesde, valor);
      if (valor.trim().startsWith('[') && !valor.includes(']')) { // lista entre corchetes en varias líneas
        let pos = finLinea;
        for (const linea of cuerpo.slice(finLinea).split(/\r?\n/).slice(1)) {
          const ini2 = cuerpo.indexOf(linea, pos);
          tokens(ini2, linea);
          pos = ini2 + linea.length;
          if (linea.includes(']')) break;
        }
      }
    } else {
      let pos = finLinea;
      for (const linea of cuerpo.slice(finLinea).split(/\r?\n/).slice(1)) {
        const ini2 = cuerpo.indexOf(linea, pos);
        const item = /^(\s*-\s+["']?#?)([^"'\s]+)/.exec(linea);
        if (!item) break;
        tokens(ini2 + item[1].length, item[2]);
        pos = ini2 + linea.length;
      }
    }
  }
  return out;
}

// Todas las etiquetas de un texto con su posición: las del cuerpo (sin código ni YAML) y las del YAML.
// Es lo que usan el índice (panel de etiquetas) y el renombrado, para que vean exactamente lo mismo.
export function ocurrenciasEtiquetas(texto) {
  const out = etiquetasYAMLPos(texto);
  for (const m of sinCodigo(texto).matchAll(RE_TAG)) {
    if (!esEtiqueta(m[2])) continue;
    const from = m.index + m[1].length + 1;
    out.push({ tag: m[2], from, to: from + m[2].length });
  }
  return out.sort((a, b) => a.from - b.from);
}

// Analiza una nota. Devuelve enlaces (con línea), etiquetas y encabezados.
export function parseNote(texto) {
  const limpio = sinCodigo(texto);
  const lineaDe = numerador(limpio);
  const links = [];
  const adjuntos = []; // ![[foto.png]], [[doc.pdf]], ![](adjuntos/foto.png)…: archivos, no notas
  for (const m of limpio.matchAll(RE_WIKI)) {
    // El destino se guarda entero (con «#…»): un nombre de nota puede llevar «#» y vault.resolve sabe separarlo.
    const target = m[1].split('|')[0].trim();
    const archivo = target.split('#')[0].trim();
    if (!target || (!archivo && !target.slice(1).trim())) continue;
    if (archivo && isAdjunto(archivo)) adjuntos.push(archivo); else links.push({ target, line: lineaDe(m.index) });
  }
  for (const m of limpio.matchAll(RE_MDLINK)) {
    if (/^[a-z]+:/i.test(m[1])) continue;
    let target;
    try { target = decodeURIComponent(m[1]); } catch { target = m[1]; }
    target = target.replace(/^\.\//, '').split('#')[0];
    if (isAdjunto(target)) { adjuntos.push(target); continue; }
    links.push({ target, line: lineaDe(m.index) });
  }
  // En minúsculas para comparar; «formas» guarda cómo está escrita la primera vez (solo si no es en minúsculas).
  const tags = new Set();
  const formas = {};
  for (const o of ocurrenciasEtiquetas(texto)) {
    const t = o.tag.toLowerCase();
    if (!tags.has(t) && o.tag !== t) formas[t] = o.tag;
    tags.add(t);
  }
  const headings = [];
  for (const m of limpio.matchAll(RE_HEADING)) {
    headings.push({ level: m[1].length, text: texto.slice(m.index + m[0].indexOf(m[2]), m.index + m[0].indexOf(m[2]) + m[2].length), line: lineaDe(m.index) });
  }
  return { links, adjuntos, tags: [...tags], formas, headings };
}

// Copia del índice en el propio navegador (IndexedDB): al volver a abrir la bóveda solo se leen las notas que han
// cambiado (por fecha y tamaño). Súbele FORMATO si cambia lo que se saca de cada nota (enlaces, etiquetas…).
const FORMATO = 2; // 2: las etiquetas guardan cómo están escritas (formas)
const MAX_CACHE = 120e6; // caracteres de texto: más que eso no se guarda (copiarlo costaría más que releer)

async function cargarCache(id) {
  try {
    const c = await dbGet('indice', id);
    return c && c.v === FORMATO ? c.notas : null;
  } catch { return null; }
}

export class Index extends Emitter {
  constructor(vault) {
    super();
    this.vault = vault;
    this.notes = new Map(); // path → { text, norm, links, tags, headings }
    this.estado = new Map(); // path → { m, s }: fecha y tamaño del archivo cuando se leyó (para la copia)
    this.ready = false;
    this._rev = null; // destino → Map(origen → líneas): quién enlaza a cada nota (se crea la primera vez que se pide)
    this._destinos = new Map(); // origen → Set de notas a las que enlaza (para poder quitarlo al cambiar)
    this._off = [
      vault.on('modify', (path, texto) => this.update(path, texto)),
      vault.on('change', () => this.sync()),
    ];
  }

  destroy() { this._off.forEach((f) => f()); clearTimeout(this._cacheTimer); }

  // Lee todas las notas con varias lecturas a la vez (sin esperar a que acabe cada tanda).
  async build() {
    const t0 = performance.now();
    const archivos = [...this.vault.files];
    let hechas = 0;
    let i = 0;
    let ultimo = 0;
    const id = this.vault.adapter.id;
    const conCache = !!id && !!this.vault.adapter.archivo;
    const cache = conCache ? await cargarCache(id) : null;
    this.desdeCache = 0;
    this.hechas = 0;
    this.enVuelo = new Set(); // notas que se están leyendo ahora (para saber dónde se atasca)
    this.total = archivos.length;
    const pocos = this.vault.adapter.lecturasSimultaneas || 32;
    const trabajador = async () => {
      while (i < archivos.length) {
        const p = archivos[i++];
        this.enVuelo.add(p);
        if (conCache) await this.cargar(p, cache); else await this.update(p, undefined, false);
        this.enVuelo.delete(p);
        hechas++;
        this.hechas = hechas;
        const ahora = performance.now();
        if (ahora - ultimo > 200 || hechas === archivos.length) { ultimo = ahora; this.emit('progress', hechas, archivos.length); }
      }
    };
    await Promise.all(Array.from({ length: Math.min(pocos, archivos.length || 1) }, trabajador));
    this._rev = null; // se rehace con todas las notas ya leídas
    this._revTarea = null;
    this.ready = true;
    this._revPreparar();
    console.info(`[markdocs] índice hecho en ${((performance.now() - t0) / 1000).toFixed(1)} s (${archivos.length} notas${conCache ? `, ${this.desdeCache} de la copia guardada` : ''})`);
    this.emit('update');
    if (conCache && (this.desdeCache < archivos.length || Object.keys(cache || {}).length !== archivos.length)) this.guardarCache(id);
  }

  // Una nota al construir el índice: si no ha cambiado desde la copia guardada se usa lo que había; si no, se lee.
  async cargar(path, cache) {
    let f;
    try { f = await this.vault.archivo(path); } catch { return; }
    const c = cache?.[path];
    if (c && c.m === f.lastModified && c.s === f.size) {
      this.notes.set(path, { text: c.text, norm: normalizarCompacto(c.text), links: c.links, adjuntos: c.adjuntos, tags: c.tags, formas: c.formas || {}, headings: c.headings });
      this.estado.set(path, { m: f.lastModified, s: f.size });
      this.desdeCache++;
      return;
    }
    let texto;
    try { texto = await f.text(); } catch { return; }
    this.notes.set(path, { text: texto, norm: normalizarCompacto(texto), ...parseNote(texto) });
    this.estado.set(path, { m: f.lastModified, s: f.size });
  }

  // Guarda la copia un poco después, sin molestar a quien acaba de abrir la bóveda.
  guardarCache(id) {
    clearTimeout(this._cacheTimer);
    this._cacheTimer = setTimeout(async () => {
      const notas = {};
      let total = 0;
      for (const [p, e] of this.estado) {
        const n = this.notes.get(p);
        if (!n) continue;
        total += n.text.length;
        notas[p] = { m: e.m, s: e.s, text: n.text, links: n.links, adjuntos: n.adjuntos, tags: n.tags, formas: n.formas, headings: n.headings };
      }
      if (total > MAX_CACHE) return;
      try { await dbPut('indice', { v: FORMATO, fecha: Date.now(), notas }, id); } catch (err) { console.warn('[markdocs] no se pudo guardar la copia del índice', err); }
    }, 3000);
  }

  async update(path, texto, avisar = true) {
    if (texto === undefined) {
      try {
        // Al construir el índice una lectura que no responde no puede dejar parada a toda la bóveda.
        texto = avisar ? await this.vault.read(path) : await Promise.race([this.vault.read(path), new Promise((_, no) => setTimeout(() => no(new Error('tiempo agotado')), 20000))]);
      } catch (err) { if (!avisar) this.fallos = [...(this.fallos || []), `${path}: ${err?.message || err}`].slice(-20); return; }
    }
    const antes = this.notes.get(path)?.adjuntos;
    this.estado.delete(path); // el archivo ha cambiado: la copia guardada ya no vale para esta nota
    this._revQuitar(path);
    if (this._revTarea) this._revTarea.sucio = true;
    this.notes.set(path, { text: texto, norm: normalizarCompacto(texto), ...parseNote(texto) });
    this._revAnotar(path);
    if (avisar) this.emit('update', path);
    // Referencias a archivos que esta nota tenía y ya no tiene (para ofrecer borrar adjuntos huérfanos).
    if (avisar && antes?.length) {
      const ahora = new Set(this.notes.get(path).adjuntos);
      const quitados = [...new Set(antes)].filter((t) => !ahora.has(t));
      if (quitados.length) this.emit('adjuntos-quitados', path, quitados);
    }
  }

  // Tras cambios en la lista de archivos: quita los que ya no están y lee los nuevos.
  async sync() {
    this._rev = null; // cambió la lista de archivos: pueden cambiar a qué nota apunta cada enlace
    this._revTarea = null;
    const existen = new Set(this.vault.files);
    for (const p of [...this.notes.keys()]) if (!existen.has(p)) { this.notes.delete(p); this.estado.delete(p); }
    const nuevos = this.vault.files.filter((f) => !this.notes.has(f));
    await Promise.all(nuevos.map((p) => this.update(p, undefined, false)));
    this._rev = null;
    this._revTarea = null;
    this.emit('update');
    this._revPreparar();
  }

  // ¿Alguna nota (salvo `salvo`) usa este adjunto? `extra`: textos aún sin guardar [[ruta, texto]].
  adjuntoEnUso(adjunto, extra = []) {
    const usa = (ruta, lista) => lista.some((t) => this.vault.resolveAttachment(t, ruta) === adjunto);
    for (const [p, n] of this.notes) if (!extra.some(([q]) => q === p) && usa(p, n.adjuntos || [])) return true;
    return extra.some(([p, texto]) => usa(p, parseNote(texto).adjuntos));
  }

  // Tabla de enlaces entrantes. Se hace de una vez la primera vez que se pide y después se mantiene al día nota a nota
  // (antes cada consulta recorría y resolvía los enlaces de todas las notas: 340 ms con 3000 notas).
  _revAnotar(origen) {
    if (!this._rev) return;
    const nota = this.notes.get(origen);
    if (!nota) return;
    const destinos = new Set();
    for (const l of nota.links) {
      const destino = this.vault.resolve(l.target, origen);
      if (!destino || destino === origen) continue;
      let porOrigen = this._rev.get(destino);
      if (!porOrigen) this._rev.set(destino, (porOrigen = new Map()));
      let lineas = porOrigen.get(origen);
      if (!lineas) porOrigen.set(origen, (lineas = new Set()));
      lineas.add(l.line);
      destinos.add(destino);
    }
    this._destinos.set(origen, destinos);
  }

  _revQuitar(origen) {
    if (!this._rev) return;
    for (const d of this._destinos.get(origen) || []) {
      const m = this._rev.get(d);
      if (m) { m.delete(origen); if (!m.size) this._rev.delete(d); }
    }
    this._destinos.delete(origen);
  }

  _revConstruir() {
    this._revTarea = null;
    this._rev = new Map();
    this._destinos = new Map();
    for (const origen of this.notes.keys()) this._revAnotar(origen);
  }

  // Lo mismo pero en trozos de unos 10 ms con pausas, para tenerla lista sin que se note (al terminar de indexar y tras
  // crear, mover o borrar notas). Si mientras tanto alguien pide los enlaces, se hace de golpe; si cambia algo, se repite.
  _revPreparar() {
    if (this._rev || this._revTarea) return;
    const tarea = { claves: [...this.notes.keys()], i: 0, rev: new Map(), destinos: new Map(), sucio: false };
    this._revTarea = tarea;
    const paso = () => {
      if (this._revTarea !== tarea) return;
      const rev = this._rev, destinos = this._destinos;
      this._rev = tarea.rev; this._destinos = tarea.destinos; // _revAnotar escribe en las tablas «vigentes»
      const fin = performance.now() + 10;
      while (tarea.i < tarea.claves.length && performance.now() < fin) this._revAnotar(tarea.claves[tarea.i++]);
      if (tarea.i < tarea.claves.length) {
        this._rev = rev; this._destinos = destinos;
        setTimeout(paso, 0);
      } else if (tarea.sucio) {
        this._rev = rev; this._destinos = destinos; this._revTarea = null;
        this._revPreparar();
      } else {
        this._revTarea = null; // la tabla terminada se queda como vigente
      }
    };
    setTimeout(paso, 50);
  }

  // Notas que enlazan a `path`, con las líneas donde lo hacen.
  backlinks(path) {
    if (!this._rev || this._revTarea) this._revConstruir();
    const out = [];
    for (const [p, lineas] of this._rev.get(path) || []) {
      const texto = this.notes.get(p)?.text.split('\n') ?? [];
      out.push({ path: p, lines: [...lineas].sort((a, b) => a - b).map((n) => ({ line: n, text: texto[n] ?? '' })) });
    }
    return out.sort((a, b) => a.path.localeCompare(b.path, 'es'));
  }

  // Etiquetas con el número de notas que las usan (las anidadas cuentan también en su padre).
  // Cada etiqueta sale como está escrita la primera vez que aparece (se cuentan juntas sin mirar mayúsculas).
  tags() {
    const cuenta = new Map();
    const forma = new Map();
    for (const nota of this.notes.values()) {
      const vistas = new Set();
      for (const t of nota.tags) {
        const partes = (nota.formas?.[t] || t).split('/');
        for (let i = 1; i <= partes.length; i++) {
          const escrita = partes.slice(0, i).join('/');
          const clave = escrita.toLowerCase();
          vistas.add(clave);
          if (!forma.has(clave) || (forma.get(clave) === clave && escrita !== clave)) forma.set(clave, escrita);
        }
      }
      vistas.forEach((t) => cuenta.set(t, (cuenta.get(t) || 0) + 1));
    }
    return [...cuenta].map(([clave, count]) => ({ tag: forma.get(clave) || clave, count })).sort((a, b) => a.tag.localeCompare(b.tag, 'es'));
  }

  headings(path) { return this.notes.get(path)?.headings || []; }

  // Búsqueda: palabras (todas deben aparecer), "frase exacta", #etiqueta, ruta:carpeta.
  // Sin distinguir mayúsculas ni tildes. Devuelve [{ path, count, lines: [{ line, text, ranges }] }].
  search(consulta, { maxLineas = 6 } = {}) {
    const terminos = [], etiquetas = [], rutas = [];
    for (const m of consulta.matchAll(/"([^"]+)"|(\S+)/g)) {
      const t = m[1] ?? m[2];
      if (!m[1] && t.startsWith('#') && t.length > 1) etiquetas.push(t.slice(1).toLowerCase());
      else if (!m[1] && /^(ruta|path):/i.test(t)) rutas.push(normalize(t.replace(/^(ruta|path):/i, '')));
      else terminos.push(normalize(t));
    }
    if (!terminos.length && !etiquetas.length && !rutas.length) return [];
    const out = [];
    for (const [path, nota] of this.notes) {
      const rutaN = normalize(path);
      if (rutas.some((r) => !rutaN.includes(r))) continue;
      if (etiquetas.some((e) => !nota.tags.some((t) => t === e || t.startsWith(`${e}/`)))) continue;
      const nombreN = normalize(stem(path));
      if (terminos.some((t) => !nota.norm.includes(t) && !nombreN.includes(t))) continue;
      const buscar = [...terminos, ...etiquetas.map((e) => `#${e}`)];
      const lineas = [];
      let count = 0;
      if (buscar.length) {
        const textoL = nota.text.split('\n');
        nota.norm.split('\n').forEach((ln, n) => {
          const ranges = [];
          for (const t of buscar) {
            let i = ln.indexOf(t);
            while (i >= 0) { ranges.push([i, i + t.length]); i = ln.indexOf(t, i + t.length); }
          }
          if (!ranges.length) return;
          count += ranges.length;
          if (lineas.length < maxLineas) lineas.push({ line: n, text: textoL[n] ?? '', ranges: ranges.sort((a, b) => a[0] - b[0]) });
        });
      }
      out.push({ path, count, nameMatch: terminos.some((t) => nombreN.includes(t)), lines: lineas });
    }
    return out.sort((a, b) => (b.nameMatch - a.nameMatch) || (b.count - a.count) || a.path.localeCompare(b.path, 'es'));
  }
}
