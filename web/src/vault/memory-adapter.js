import { dirname, isMarkdown, isTextoPlano } from '../core/paths.js';

// Adaptador en memoria: bóveda de demostración y pruebas. No guarda nada en disco.
// Todos los adaptadores cumplen la misma interfaz:
//   list() → [{ path, kind: 'file' | 'folder' }]
//   read(path) → string        write(path, texto)
//   mkdir(path)   rename(desde, hasta)   remove(path)
export class MemoryAdapter {
  constructor(name, files = {}) {
    this.name = name;
    this.kind = 'memory';
    this.files = new Map();
    this.folders = new Set();
    for (const [p, c] of Object.entries(files)) this._putFile(p, c);
  }

  _addParents(p) {
    let d = dirname(p);
    while (d) { this.folders.add(d); d = dirname(d); }
  }

  _putFile(p, c) { this.files.set(p, c); this._addParents(p); }

  async list() {
    return [
      ...[...this.folders].map((path) => ({ path, kind: 'folder' })),
      ...[...this.files.keys()].map((path) => ({ path, kind: isMarkdown(path) ? 'file' : isTextoPlano(path) ? 'text' : 'attachment' })),
    ];
  }

  async read(p) {
    if (!this.files.has(p)) throw new Error(`No existe: ${p}`);
    return this.files.get(p);
  }

  async write(p, c) { this._putFile(p, c); }

  // Archivos binarios (imágenes, PDF…): se guardan como Uint8Array junto a las notas.
  async readBlob(p) {
    if (!this.files.has(p)) throw new Error(`No existe: ${p}`);
    const c = this.files.get(p);
    return c instanceof Uint8Array ? new Blob([c]) : new Blob([String(c)]);
  }

  async writeBinary(p, datos) {
    const bytes = datos instanceof Blob ? new Uint8Array(await datos.arrayBuffer()) : new Uint8Array(datos);
    this._putFile(p, bytes);
  }

  async mkdir(p) { this.folders.add(p); this._addParents(p); }

  async listDir(path) {
    const pre = path ? `${path.replace(/\/+$/, '')}/` : '';
    const vistos = new Map();
    for (const f of [...this.files.keys(), ...this.folders]) {
      if (!f.startsWith(pre) || f === path) continue;
      const resto = f.slice(pre.length);
      const name = resto.split('/')[0];
      const kind = resto.includes('/') || this.folders.has(pre + name) ? 'folder' : 'file';
      if (!vistos.has(name) || kind === 'folder') vistos.set(name, kind);
    }
    return [...vistos].map(([name, kind]) => ({ name, kind }));
  }

  async rename(from, to) {
    if (this.files.has(from)) {
      this._putFile(to, this.files.get(from));
      this.files.delete(from);
      return;
    }
    const pre = `${from}/`;
    for (const [p, c] of [...this.files]) {
      if (p.startsWith(pre)) { this.files.delete(p); this._putFile(to + p.slice(from.length), c); }
    }
    for (const d of [...this.folders]) {
      if (d === from || d.startsWith(pre)) { this.folders.delete(d); this.folders.add(to + d.slice(from.length)); }
    }
    this._addParents(to);
  }

  async remove(p) {
    if (this.files.delete(p)) return;
    const pre = `${p}/`;
    for (const f of [...this.files.keys()]) if (f.startsWith(pre)) this.files.delete(f);
    for (const d of [...this.folders]) if (d === p || d.startsWith(pre)) this.folders.delete(d);
  }
}
