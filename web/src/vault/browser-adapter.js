import { isAdjunto, isMarkdown, isTextoPlano } from '../core/paths.js';
import { addVault, ensurePermission } from './registry.js';

// Adaptador para carpetas reales desde el navegador (File System Access API).
// Funciona en Chromium de escritorio: Vivaldi, Chrome, Edge. No en Firefox.

const IGNORADAS = (nombre) => nombre.startsWith('.') || nombre === 'node_modules';

export class BrowserAdapter {
  constructor(root, id = null) {
    this.root = root;
    this.id = id;
    this.name = root.name;
    this.kind = 'browser';
  }

  static supported() { return typeof window !== 'undefined' && 'showDirectoryPicker' in window; }

  // Pide una carpeta al usuario y la registra como bóveda.
  static async pick() {
    const handle = await window.showDirectoryPicker({ id: 'folio-boveda', mode: 'readwrite' });
    return BrowserAdapter.fromHandle(handle);
  }

  static async fromHandle(handle) {
    const rec = await addVault(handle);
    return new BrowserAdapter(handle, rec.id);
  }

  // Reabre una bóveda registrada. Si el permiso no está concedido, lo pide (necesita un clic).
  static async open(rec, pedir = true) {
    if (!(await ensurePermission(rec.handle, pedir))) throw new Error(`Sin permiso para «${rec.name}»`);
    return BrowserAdapter.fromHandle(rec.handle);
  }

  // Si el archivo está dentro de esta bóveda, devuelve su ruta; si no, null.
  async pathOf(fileHandle) {
    try {
      const partes = await this.root.resolve(fileHandle);
      return partes ? partes.join('/') : null;
    } catch { return null; }
  }

  // Recorre la carpeta leyendo muchas subcarpetas a la vez (en Windows el navegador tarda mucho en cada una,
  // y de una en una se notaba). Si una subcarpeta no se puede leer (accesos directos de OneDrive, nombres que
  // acaban en punto o espacio…), se salta y se apunta en this.omitidas, sin parar todo.
  // this.onProgreso(n) recibe cuántas entradas lleva, para enseñarlo mientras tanto.
  async list() {
    const out = [];
    this.omitidas = [];
    // Los accesos a cada nota que ya se han obtenido al recorrer: así leerlas no repite el camino por todas sus carpetas.
    this._handles = new Map();
    const pendientes = [[this.root, '']];
    let activos = 0;
    let ultimoAviso = 0;
    const SIMULTANEAS = 24;
    await new Promise((fin, falla) => {
      const leer = async (dir, prefix) => {
        try {
          for await (const [nombre, h] of dir.entries()) {
            if (IGNORADAS(nombre)) continue;
            const path = prefix ? `${prefix}/${nombre}` : nombre;
            if (h.kind === 'directory') { out.push({ path, kind: 'folder' }); pendientes.push([h, path]); }
            else if (isMarkdown(nombre)) { out.push({ path, kind: 'file' }); this._handles.set(path, h); }
            else if (isTextoPlano(nombre)) { out.push({ path, kind: 'text' }); this._handles.set(path, h); }
            else if (isAdjunto(nombre)) out.push({ path, kind: 'attachment' });
          }
        } catch (err) {
          if (!prefix) throw err; // la propia bóveda: eso sí es un error
          this.omitidas.push({ path: prefix, error: `${err.name}: ${err.message}` });
          console.warn('[markdocs] carpeta que no se puede leer:', prefix, err);
        }
      };
      const siguiente = () => {
        while (activos < SIMULTANEAS && pendientes.length) {
          const [dir, prefix] = pendientes.shift();
          activos++;
          leer(dir, prefix).then(() => {
            activos--;
            const ahora = performance.now();
            if (this.onProgreso && ahora - ultimoAviso > 150) { ultimoAviso = ahora; this.onProgreso(out.length); }
            if (!activos && !pendientes.length) fin(); else siguiente();
          }, falla);
        }
      };
      siguiente();
    });
    return out;
  }

  async _dir(path, create = false) {
    let d = this.root;
    for (const parte of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(parte, { create });
    return d;
  }

  async _parent(path, create = false) {
    const partes = path.split('/');
    const nombre = partes.pop();
    return [await this._dir(partes.join('/'), create), nombre];
  }

  // El File de una nota (con su fecha de modificación y tamaño). Usa el acceso guardado al recorrer; si falla
  // (la nota se movió o se rehízo), vuelve a buscarla por su ruta.
  async archivo(path) {
    const h = this._handles?.get(path);
    if (h) { try { return await h.getFile(); } catch { this._handles.delete(path); } }
    const [d, n] = await this._parent(path);
    return (await d.getFileHandle(n)).getFile();
  }

  async read(path) { return (await this.archivo(path)).text(); }

  async write(path, texto) {
    const [d, n] = await this._parent(path, true);
    const w = await (await d.getFileHandle(n, { create: true })).createWritable();
    await w.write(texto);
    await w.close();
  }

  // Archivos binarios: se leen como File (sin cargarlos en memoria hasta que se usan) y se escriben tal cual.
  async readBlob(path) {
    const [d, n] = await this._parent(path);
    return (await d.getFileHandle(n)).getFile();
  }

  async writeBinary(path, datos) {
    const [d, n] = await this._parent(path, true);
    const w = await (await d.getFileHandle(n, { create: true })).createWritable();
    await w.write(datos);
    await w.close();
  }

  async mkdir(path) { await this._dir(path, true); }

  // Contenido de una carpeta, incluidas las ocultas (.doctext). Si no existe, lista vacía.
  async listDir(path) {
    let d;
    try { d = await this._dir(path); } catch { return []; }
    const out = [];
    for await (const [name, h] of d.entries()) out.push({ name, kind: h.kind === 'directory' ? 'folder' : 'file' });
    return out;
  }

  async remove(path) {
    const [d, n] = await this._parent(path);
    await d.removeEntry(n, { recursive: true });
  }

  // Renombrar o mover: se copia y se borra el original (funciona en cualquier Chromium).
  async rename(from, to) {
    const [dOrigen, nOrigen] = await this._parent(from);
    const [dDestino, nDestino] = await this._parent(to, true);
    let esArchivo = true;
    try { await dOrigen.getFileHandle(nOrigen); } catch { esArchivo = false; }
    if (esArchivo) await copiarArchivo(dOrigen, nOrigen, dDestino, nDestino);
    else await copiarCarpeta(await dOrigen.getDirectoryHandle(nOrigen), await dDestino.getDirectoryHandle(nDestino, { create: true }));
    await dOrigen.removeEntry(nOrigen, { recursive: true });
  }
}

async function copiarArchivo(dOrigen, nOrigen, dDestino, nDestino) {
  const archivo = await (await dOrigen.getFileHandle(nOrigen)).getFile();
  const w = await (await dDestino.getFileHandle(nDestino, { create: true })).createWritable();
  await w.write(archivo);
  await w.close();
}

async function copiarCarpeta(origen, destino) {
  for await (const [nombre, h] of origen.entries()) {
    if (h.kind === 'directory') await copiarCarpeta(h, await destino.getDirectoryHandle(nombre, { create: true }));
    else await copiarArchivo(origen, nombre, destino, nombre);
  }
}
