import { newId } from '../core/db.js';
import { addRecent, ensurePermission } from './registry.js';

// Archivo externo: cualquier archivo fuera de la bóveda (o sin bóveda abierta).
// Con File System Access se lee y se guarda en su sitio. Sin ella (Firefox), se abre
// en solo lectura y «guardar» descarga una copia.
export class ExternalFile {
  constructor({ handle = null, file = null, id = newId(), recentId = null }) {
    this.handle = handle;
    this.file = file;
    this.id = id;
    this.recentId = recentId;
    this.name = (handle || file).name;
    this.readonly = !handle;
  }

  static supported() { return typeof window !== 'undefined' && 'showOpenFilePicker' in window; }

  static TIPOS = [{ description: 'Markdown y texto', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt', '.csv', '.tsv', '.log', '.ini', '.yaml', '.yml', '.toml', '.xml'], 'application/json': ['.json'] } }];

  // Elige uno o varios archivos. Devuelve [] si se cancela.
  static async pick() {
    if (ExternalFile.supported()) {
      try {
        const handles = await window.showOpenFilePicker({ id: 'folio-externo', multiple: true, types: ExternalFile.TIPOS });
        return Promise.all(handles.map((h) => ExternalFile.fromHandle(h)));
      } catch (err) { if (err.name === 'AbortError') return []; throw err; }
    }
    return ExternalFile.pickWithInput();
  }

  static async fromHandle(handle) {
    const rec = await addRecent(handle).catch(() => null);
    return new ExternalFile({ handle, recentId: rec?.id });
  }

  static pickWithInput() {
    return new Promise((ok) => {
      const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: '.md,.markdown,.txt,.csv,.tsv,.json,.xml,.yaml,.yml,.toml,.ini,.log,text/*' });
      input.onchange = () => ok([...input.files].map((file) => new ExternalFile({ file })));
      input.click();
    });
  }

  async read() {
    return (await (this.handle ? this.handle.getFile() : this.file)).text();
  }

  async write(texto) {
    if (this.readonly) { descargar(this.name, texto); return; }
    if (!(await ensurePermission(this.handle))) throw new Error('No hay permiso de escritura para este archivo');
    const w = await this.handle.createWritable();
    await w.write(texto);
    await w.close();
  }

  async isSame(otro) {
    if (!this.handle || !otro?.handle) return false;
    try { return await this.handle.isSameEntry(otro.handle); } catch { return false; }
  }
}

function descargar(nombre, texto) {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([texto], { type: 'text/markdown' })),
    download: nombre,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
