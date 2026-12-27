import { Emitter } from '../core/events.js';
import { basename, collator, dirname, join, normalize, partirDestino, stem } from '../core/paths.js';

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', ico: 'image/x-icon', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', opus: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime', mkv: 'video/x-matroska', m4v: 'video/mp4', pdf: 'application/pdf' };

// La bóveda es la ÚNICA puerta al disco. La interfaz, el núcleo y los plugins
// le piden todo a ella; ella delega en el adaptador de cada plataforma.
// Eventos: 'change' (lista de archivos), 'modify' (path, texto), 'rename' (desde, hasta), 'delete' (path)
export class Vault extends Emitter {
  constructor(adapter) {
    super();
    this.adapter = adapter;
    this.files = [];
    this.folders = [];
    this.textos = []; // .txt, .csv, .json…: se editan como texto plano; no entran en el índice ni en la búsqueda
    this.attachments = []; // imágenes, audio, vídeo y PDF (no son notas: no entran en el índice ni en la búsqueda)
    this._urls = new Map();
  }

  get name() { return this.adapter.name; }
  get kind() { return this.adapter.kind; }

  async refresh() {
    // Las rutas con una parte que empieza por punto (.doctext, .obsidian…) son internas: no se ven ni se indexan.
    const entradas = (await this.adapter.list()).filter((e) => !e.path.split('/').some((x) => x.startsWith('.')));
    const orden = (a, b) => collator.compare(a, b);
    this.files = entradas.filter((e) => e.kind === 'file').map((e) => e.path).sort(orden);
    this.folders = entradas.filter((e) => e.kind === 'folder').map((e) => e.path).sort(orden);
    this.attachments = entradas.filter((e) => e.kind === 'attachment').map((e) => e.path).sort(orden);
    this.textos = entradas.filter((e) => e.kind === 'text').map((e) => e.path).sort(orden);
    this._mapas();
    this.emit('change');
  }

  // Tablas para resolver enlaces al instante: por ruta sin extensión y por nombre de archivo.
  _mapas() {
    this._memoNota = new Map(); // resultados ya calculados de _resolverNota (se vacía al cambiar la lista de archivos)
    this._porRuta = new Map();
    this._porNombre = new Map();
    for (const f of this.files) {
      this._porRuta.set(sinExt(f), f);
      const n = normalize(stem(f));
      const ya = this._porNombre.get(n);
      // Si hay varias notas con el mismo nombre, gana la de ruta más corta (como Obsidian).
      if (!ya || f.split('/').length < ya.split('/').length) this._porNombre.set(n, f);
    }
    const cuenta = new Map();
    for (const f of this.files) { const n = normalize(stem(f)); cuenta.set(n, (cuenta.get(n) || 0) + 1); }
    this._repetidos = new Set([...cuenta].filter(([, c]) => c > 1).map(([n]) => n));
    this._adjPorRuta = new Map(this.attachments.map((a) => [normalize(a), a]));
    this._adjPorNombre = new Map();
    const adjCuenta = new Map();
    for (const a of this.attachments) {
      const n = normalize(basename(a));
      adjCuenta.set(n, (adjCuenta.get(n) || 0) + 1);
      const ya = this._adjPorNombre.get(n);
      if (!ya || a.split('/').length < ya.split('/').length) this._adjPorNombre.set(n, a);
    }
    this._adjRepetidos = new Set([...adjCuenta].filter(([, c]) => c > 1).map(([n]) => n));
  }

  // Texto mínimo para enlazar un adjunto: el nombre con extensión si es único; si no, la ruta.
  attachmentLinkText(path) {
    return this._adjRepetidos?.has(normalize(basename(path))) ? path : basename(path);
  }

  // Adjunto al que apunta un enlace: por ruta desde la raíz, relativa a la nota o por nombre (gana la ruta más corta).
  resolveAttachment(destino, desde = '') {
    if (!this._adjPorRuta) this._mapas();
    const t = destino.trim().replace(/^\.\//, '');
    if (!t) return null;
    return (
      (desde && this._adjPorRuta.get(normalize(join(dirname(desde), t)))) ||
      this._adjPorRuta.get(normalize(t)) ||
      this._adjPorNombre.get(normalize(basename(t))) ||
      null
    );
  }

  // Nota o adjunto, lo que sea.
  resolveAny(destino, desde = '') { return this.resolve(destino, desde) || this.resolveAttachment(destino, desde); }

  // [[archivo#encabezado]] → { ruta, archivo, encabezado }, teniendo en cuenta nombres de archivo con «#».
  partirEnlace(destino, desde = '') {
    return partirDestino(destino, (x) => this._resolverNota(x, desde) || this.resolveAttachment(x, desde));
  }

  // Contenido binario de un adjunto (un Blob/File). Los adaptadores lo leen sin pasarlo por texto.
  async readBlob(path) {
    const b = await this.adapter.readBlob(path);
    const tipo = MIME[(/\.([a-z0-9]+)$/i.exec(path)?.[1] || '').toLowerCase()];
    return tipo && b.type !== tipo ? new Blob([b], { type: tipo }) : b;
  }

  // Dirección temporal (blob:) para mostrar un adjunto en una imagen, vídeo, audio o PDF. Se guarda para no leerlo dos veces.
  async attachmentUrl(path) {
    if (!this._urls.has(path)) this._urls.set(path, this.readBlob(path).then((b) => URL.createObjectURL(b)));
    return this._urls.get(path);
  }

  _olvidarUrl(path) {
    const u = this._urls.get(path);
    if (u) { u.then((x) => URL.revokeObjectURL(x)).catch(() => {}); this._urls.delete(path); }
  }

  // Guarda un adjunto nuevo (pegado, arrastrado…). Devuelve la ruta final (nunca pisa uno existente).
  async addAttachment(carpeta, nombre, datos) {
    const ext = /\.[^.]+$/.exec(nombre)?.[0] || '';
    const base = ext ? nombre.slice(0, -ext.length) : nombre;
    const path = this.uniquePath(carpeta, base, ext);
    await this.adapter.writeBinary(path, datos);
    await this.refresh();
    return path;
  }

  // Texto mínimo para enlazar una nota: el nombre si es único; si no, la ruta sin extensión.
  linkText(path) {
    const n = stem(path);
    return this._repetidos?.has(normalize(n)) ? path.replace(/\.(md|markdown)$/i, '') : n;
  }

  exists(path) { return this.files.includes(path) || this.folders.includes(path) || this.attachments.includes(path) || this.textos.includes(path); }
  // Lo que se abre en el editor: notas y archivos de texto plano.
  // Los SVG son adjuntos, pero también se pueden editar como texto.
  editable(path) { return this.files.includes(path) || this.textos.includes(path) || (/\.svg$/i.test(path) && this.attachments.includes(path)); }

  read(path) { return this.adapter.read(path); }

  // El File de una nota (con lastModified y size), si el adaptador lo permite; si no, null. Es lo que permite
  // reconocer qué notas no han cambiado desde la última vez sin volver a leerlas.
  archivo(path) { return this.adapter.archivo ? this.adapter.archivo(path) : null; }

  // Acceso «crudo» para la configuración interna (.doctext/…): no refresca la lista ni avisa a nadie.
  readRaw(path) { return this.adapter.read(path); }
  writeRaw(path, texto) { return this.adapter.write(path, texto); }
  listDir(path) { return this.adapter.listDir ? this.adapter.listDir(path) : Promise.resolve([]); }

  async write(path, texto) {
    const nuevo = !this.editable(path);
    await this.adapter.write(path, texto);
    if (nuevo) await this.refresh();
    this.emit('modify', path, texto);
  }

  // Devuelve una ruta libre: "Sin título.md", "Sin título 2.md"…
  uniquePath(carpeta, nombre, ext = '.md') {
    let n = 1, path;
    do { path = join(carpeta, `${nombre}${n > 1 ? ` ${n}` : ''}${ext}`); n++; } while (this.exists(path));
    return path;
  }

  async createNote(carpeta = '', nombre = 'Sin título', texto = '') {
    const path = this.uniquePath(carpeta, nombre);
    await this.write(path, texto);
    return path;
  }

  async createFolder(carpeta = '', nombre = 'Nueva carpeta') {
    const path = this.uniquePath(carpeta, nombre, '');
    await this.adapter.mkdir(path);
    await this.refresh();
    return path;
  }

  async rename(from, to) {
    if (from === to) return;
    if (this.exists(to)) throw new Error(`Ya existe «${basename(to)}»`);
    await this.adapter.rename(from, to);
    for (const a of [...this._urls.keys()]) if (a === from || a.startsWith(`${from}/`)) this._olvidarUrl(a);
    await this.refresh();
    this.emit('rename', from, to);
  }

  async remove(path) {
    await this.adapter.remove(path);
    for (const a of [...this._urls.keys()]) if (a === path || a.startsWith(`${path}/`)) this._olvidarUrl(a);
    await this.refresh();
    this.emit('delete', path);
  }

  // Resuelve un wikilink [[destino]]: primero por ruta, luego relativa a la nota, luego por nombre.
  resolve(destino, desde = '') {
    const d = String(destino ?? '');
    if (!d.includes('#')) return this._resolverNota(d, desde);
    const r = partirDestino(d, (x) => this._resolverNota(x, desde));
    return r.ruta;
  }

  _resolverNota(destino, desde = '') {
    if (!this._porRuta) this._mapas();
    // Mismo destino desde la misma carpeta da siempre lo mismo: se guarda (las notas repiten muchos enlaces).
    const clave = `${desde ? dirname(desde) : ''}\0${destino}`;
    const guardado = this._memoNota.get(clave);
    if (guardado !== undefined) return guardado;
    const t = sinExt(destino.trim());
    const r = !t ? null : (
      this._porRuta.get(t) ||
      (desde && this._porRuta.get(sinExt(join(dirname(desde), destino.trim())))) ||
      this._porNombre.get(normalize(basename(t))) ||
      null
    );
    this._memoNota.set(clave, r);
    return r;
  }
}

const sinExt = (p) => normalize(p.replace(/\.(md|markdown)$/i, ''));
