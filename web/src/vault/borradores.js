import { dbAll, dbGet, dbPut, dbDelete, newId } from '../core/db.js';
import { TauriAdapter } from './tauri-adapter.js';

// Borradores: notas sueltas que todavía no son un archivo, para cuando no hay bóveda abierta.
// Se guardan solas mientras escribes; con «Guardar como…» pasan a ser un archivo donde elijas.
//  · En el navegador: dentro del navegador (IndexedDB). Ojo: no viajan a otro navegador ni a otro equipo.
//  · En el .exe: archivos .md normales en DOCText_datos/Borradores, junto al ejecutable.
// (Con una bóveda abierta, la nota suelta va a la carpeta «Borradores» de la bóveda: no pasa por aquí.)

const BASE = 'Sin título';

const enNavegador = {
  async lista() {
    try { return (await dbAll('borradores')).map((r) => ({ id: r.id, nombre: r.nombre, fecha: r.fecha, vacio: !r.texto?.trim() })); } catch { return []; }
  },
  async leer(id) { return (await dbGet('borradores', id))?.texto ?? ''; },
  async escribir(id, nombre, texto) { await dbPut('borradores', { id, nombre, texto, fecha: Date.now() }); },
  async borrar(id) { await dbDelete('borradores', id); },
  async crear(nombre) { const id = newId(); await this.escribir(id, nombre, ''); return id; },
};

const invocar = (orden, args) => window.__TAURI__.core.invoke(orden, args);
let carpetaEscritorio = null;
const carpeta = async () => (carpetaEscritorio ??= await invocar('carpeta_borradores'));
const enEscritorio = {
  async lista() {
    try {
      const raiz = await carpeta();
      return (await invocar('listar_dir', { raiz, rel: '' }))
        .filter((e) => e.kind === 'file' && /\.md$/i.test(e.name))
        .map((e) => ({ id: e.name, nombre: e.name.replace(/\.md$/i, ''), fecha: 0 }));
    } catch { return []; }
  },
  async leer(id) { return invocar('leer', { raiz: await carpeta(), rel: id }); },
  async escribir(id, _nombre, texto) { await invocar('escribir', { raiz: await carpeta(), rel: id, texto }); },
  async borrar(id) { await invocar('borrar', { raiz: await carpeta(), rel: id }); },
  async crear(nombre) { const id = `${nombre}.md`; await this.escribir(id, nombre, ''); return id; },
};

const almacen = () => (TauriAdapter.supported() ? enEscritorio : enNavegador);

// Se usa como `doc.file` de una pestaña, igual que un archivo externo.
export class Borrador {
  constructor({ id, nombre }) {
    this.id = id;
    this.nombre = nombre;
    this.name = `${nombre}.md`;
    this.borrador = true;
    this.readonly = false;
    this.handle = null;
  }

  read() { return almacen().leer(this.id); }
  write(texto) { return almacen().escribir(this.id, this.nombre, texto); }
  isSame(otro) { return !!otro?.borrador && otro.id === this.id; }
  borrar() { return almacen().borrar(this.id); }
}

export async function listaBorradores() {
  return (await almacen().lista()).sort((a, b) => (b.fecha || 0) - (a.fecha || 0) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
}

export async function nuevoBorrador() {
  const usados = new Set((await almacen().lista()).map((b) => b.nombre.toLowerCase()));
  let nombre = BASE;
  for (let n = 2; usados.has(nombre.toLowerCase()); n++) nombre = `${BASE} ${n}`;
  return new Borrador({ id: await almacen().crear(nombre), nombre });
}

export const abrirBorrador = (b) => new Borrador(b);

// Nombre que se propone al guardar: el primer título o la primera línea con texto.
export function nombreSugerido(texto, porDefecto = BASE) {
  const linea = String(texto || '').split('\n').map((l) => l.trim()).find((l) => l && !/^(```|~~~|---)/.test(l)) || '';
  const limpio = linea.replace(/^#{1,6}\s+/, '').replace(/^[-*+>]\s+|^\d+[.)]\s+/, '').replace(/[\\/:*?"<>|#^[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  return `${limpio || porDefecto}.md`;
}
