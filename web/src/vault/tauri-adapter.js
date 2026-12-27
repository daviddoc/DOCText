import { isAdjunto, isMarkdown, isTextoPlano } from '../core/paths.js';

// Adaptador del .exe de escritorio (Tauri). Lee y escribe la carpeta de la bóveda directamente en el disco,
// sin los permisos del navegador. La parte nativa son las órdenes de windows/src-tauri/src/main.rs.

const CLAVE = 'markdocs:bovedas-escritorio';
const invocar = (orden, args) => window.__TAURI__.core.invoke(orden, args);
const nombreDe = (ruta) => String(ruta).split(/[\\/]/).filter(Boolean).pop() || ruta;
const IGNORADAS = (n) => n.startsWith('.') || n === 'node_modules';

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm' };
const mimeDe = (p) => MIME[String(p).split('.').pop().toLowerCase()] || 'application/octet-stream';
import { b64aBytes, bytesAb64, comprobarTamano } from './base64.js';

export class TauriAdapter {
  constructor(raiz) {
    this.raiz = raiz;
    this.name = nombreDe(raiz);
    this.kind = 'tauri';
    this.id = `tauri:${raiz}`;
    this.lecturasSimultaneas = 6; // el puente con el motor web (sobre todo en Linux) se atasca con decenas de órdenes a la vez
  }

  static supported() { return typeof window !== 'undefined' && !!window.__TAURI__?.core?.invoke; }

  // Bóvedas abiertas antes (rutas), la última primero.
  static recientes() { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } }
  static recordar(raiz) { localStorage.setItem(CLAVE, JSON.stringify([raiz, ...TauriAdapter.recientes().filter((r) => r !== raiz)].slice(0, 20))); }
  static olvidar(raiz) { localStorage.setItem(CLAVE, JSON.stringify(TauriAdapter.recientes().filter((r) => r !== raiz))); }
  static existe(raiz) { return invocar('existe', { raiz }); }

  static async pick() {
    const raiz = await invocar('elegir_carpeta');
    if (!raiz) { const e = new Error('cancelado'); e.name = 'AbortError'; throw e; }
    return TauriAdapter.abrir(raiz);
  }

  static async abrir(raiz) {
    if (!(await TauriAdapter.existe(raiz))) throw new Error(`No se encuentra la carpeta «${raiz}». ¿Se ha movido o renombrado?`);
    TauriAdapter.recordar(raiz);
    return new TauriAdapter(raiz);
  }

  async list() {
    const r = await invocar('listar', { raiz: this.raiz });
    this.omitidas = r.omitidas || [];
    const out = [];
    for (const x of r.entradas) {
      if (x.path.split('/').some(IGNORADAS)) continue;
      if (x.kind === 'folder') out.push({ path: x.path, kind: 'folder' });
      else if (isMarkdown(x.path)) out.push({ path: x.path, kind: 'file' });
      else if (isTextoPlano(x.path)) out.push({ path: x.path, kind: 'text' });
      else if (isAdjunto(x.path)) out.push({ path: x.path, kind: 'attachment' });
    }
    return out;
  }

  read(p) { return invocar('leer', { raiz: this.raiz, rel: p }); }
  write(p, texto) { return invocar('escribir', { raiz: this.raiz, rel: p, texto: String(texto) }); }
  async readBlob(p) { return new Blob([b64aBytes(await invocar('leer_b64', { raiz: this.raiz, rel: p }))], { type: mimeDe(p) }); }
  async writeBinary(p, datos) {
    const bytes = datos instanceof Blob ? new Uint8Array(await datos.arrayBuffer()) : new Uint8Array(datos);
    comprobarTamano(bytes, p);
    return invocar('escribir_b64', { raiz: this.raiz, rel: p, datos: bytesAb64(bytes) });
  }
  mkdir(p) { return invocar('crear_carpeta', { raiz: this.raiz, rel: p }); }
  async listDir(p) { try { return await invocar('listar_dir', { raiz: this.raiz, rel: p || '' }); } catch { return []; } }
  rename(de, a) { return invocar('renombrar', { raiz: this.raiz, de, a }); }
  // Lo borrado va a la papelera de Windows (si se puede).
  remove(p) { return invocar('borrar', { raiz: this.raiz, rel: p }); }
}

// Guardar un archivo generado (exportar) con el diálogo de Windows.
export async function guardarComoEscritorio(nombre, bytes) {
  comprobarTamano(bytes, nombre);
  const ruta = await invocar('guardar_como', { nombre, datos: bytesAb64(bytes) });
  return ruta ? { ok: true, datos: nombreDe(ruta), ruta } : { ok: false, error: 'cancelado' };
}

// Archivo suelto del disco en el .exe (por ejemplo, una nota suelta tras «Guardar como…»): se edita en su sitio.
export class ArchivoEscritorio {
  constructor(ruta) {
    this.ruta = String(ruta);
    const corte = Math.max(this.ruta.lastIndexOf('/'), this.ruta.lastIndexOf('\\'));
    this.dir = this.ruta.slice(0, corte) || '/';
    if (/^[A-Za-z]:$/.test(this.dir)) this.dir += '\\'; // «C:» → «C:\» (raíz de la unidad)
    this.name = this.ruta.slice(corte + 1);
    this.id = `escritorio:${this.ruta}`;
    this.readonly = false;
    this.handle = null;
  }

  read() { return invocar('leer', { raiz: this.dir, rel: this.name }); }
  write(texto) { return invocar('escribir', { raiz: this.dir, rel: this.name, texto }); }
  isSame(otro) { return !!otro?.ruta && otro.ruta.toLowerCase() === this.ruta.toLowerCase(); }
}

// Registro de diagnóstico en DOCText_datos/registro.txt (lo escribe la parte nativa).
export function registrar(texto) {
  try { return invocar('registrar', { texto: `${new Date().toISOString()} ${texto}` }).catch(() => {}); } catch { /* sin registro */ }
}

// ---- Enlaces web en escritorio ----
// La ventana del programa no abre pestañas: window.open y los <a target="_blank"> no hacen nada. Las direcciones web,
// de correo y de teléfono se pasan al programa del sistema (el navegador predeterminado, el correo…).
const WEB = /^(https?:|mailto:|tel:)/i;
export function abrirWebEscritorio(url) {
  return invocar('abrir_web', { url: String(url) });
}
export function enlacesWebEscritorio(avisar = () => {}) {
  if (!TauriAdapter.supported() || window.__enlacesWeb) return;
  window.__enlacesWeb = true;
  const abrir = (url) => abrirWebEscritorio(url).catch((err) => avisar(String(err?.message || err)));
  const original = window.open?.bind(window);
  window.open = (url, ...resto) => {
    if (url != null && WEB.test(String(url).trim())) { abrir(String(url).trim()); return null; }
    return original ? original(url, ...resto) : null;
  };
  // Clic (o clic central) en cualquier enlace web: vista previa, visores, paneles y plugins.
  const alPulsar = (e) => {
    if (e.type === 'auxclick' && e.button !== 1) return;
    const a = e.target?.closest?.('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (!WEB.test(href.trim())) return;
    e.preventDefault();
    e.stopPropagation();
    abrir(a.href);
  };
  document.addEventListener('click', alPulsar, true);
  document.addEventListener('auxclick', alPulsar, true);
}
