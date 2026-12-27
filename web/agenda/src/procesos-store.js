import { rutaTrasMover, dentroDe } from './rutas.js';
import P from './procesos-core.js';
import { diffLineas } from './agenda-edits.js';
import { toast } from './ui/toast.js';

// Procesos: el .md de las tablas de centros y de actividades (el mismo de los plugins de Acode y Obsidian).
// Solo se tocan celdas de las tablas: el resto del archivo no se toca. Cada cambio se escribe al momento y se puede deshacer.
export const AJ_PROC = {
  procArchivo: '',
  procOcultar: false,      // ocultar los pasos hechos
  procOcultarNA: false,    // ocultar también «no aplica»
  procTarifa: 60,          // tarifa de ponente por defecto
  procVista: 'auto',       // auto (tabla en pantalla ancha) · lista · tabla
  procAncho: 900,          // ancho (px) a partir del que «auto» usa la tabla
  procCodigo: false,       // enseñar el código de cada paso
  procBuscadorFoco: true,  // el cursor entra en el buscador al abrir
  procTabla: 'cen',        // pestaña: cen · act
  procSel: {},             // centro / actividad elegido en cada pestaña
  procRecientes: [],
};

const MAX_OTROS = 150;
const MAX_TAM = 400000;
const MAX_TAM_NOMBRE = 5000000;
const ceder = () => new Promise((r) => setTimeout(r, 0));
// Tabla de centros (2) y de actividades (2), y «proceso» en el nombre (1). 0 si no es un archivo de procesos.
function puntuaProcesos(t, f) {
  if (!t.includes('░')) return 0;
  let doc;
  try { doc = P.parse(t); } catch { return 0; }
  const cen = doc.tables.some((x) => x.kind === 'cen');
  const act = doc.tables.some((x) => x.kind === 'act');
  return cen || act ? (cen ? 2 : 0) + (act ? 2 : 0) + (/proceso/i.test(f) ? 1 : 0) : 0;
}

export class ProcStore {
  constructor(folio, agenda) {
    this.folio = folio;
    this.agenda = agenda; // los ajustes se guardan con los de la agenda (un solo data.json)
    this.path = null;
    this.texto = '';
    this.doc = null;
    this.error = null;
    this.avisos = [];
    this.version = 0;
    this.subs = new Set();
  }

  get aj() { return this.agenda.ajustes; }
  guardarAjustes(c) { return this.agenda.guardarAjustes(c); }

  async iniciar() {
    for (const [k, v] of Object.entries(AJ_PROC)) if (this.aj[k] === undefined) this.aj[k] = structuredClone(v);
    let t = null;
    const recargar = (p) => { if (p && p === this.path) { clearTimeout(t); t = setTimeout(() => this.cargar(), 120); } };
    this.folio.on('editor-change', recargar);
    this.folio.on('modify', recargar);
    this.folio.on('file-open', (p, info) => {
      if (p && p === this.path) { if (this.aj.abrirAlDetectar && info?.abierta && !this.verMd) setTimeout(() => this.folio.openView('procesos'), 0); }
      else {
        this.verMd = false;
        // Sin archivo todavía (p. ej. en Android, donde los archivos llegan de uno en uno): ¿es este?
        if (p && !this.path) this.probar(p).then(() => { if (this.path === p && this.aj.abrirAlDetectar && info?.abierta) this.folio.openView('procesos'); });
      }
    });
    // También cuando se renombra, mueve o borra una carpeta que lo contiene (el aviso llega con la ruta de la carpeta).
    this.folio.on('rename', (desde, hasta) => {
      const nueva = rutaTrasMover(this.path, desde, hasta);
      if (nueva == null) return;
      const ajuste = rutaTrasMover(this.aj.procArchivo, desde, hasta);
      this.path = nueva;
      if (ajuste != null) this.guardarAjustes({ procArchivo: ajuste });
      this.emitir();
    });
    this.folio.on('delete', (p) => { if (dentroDe(this.path, p)) { this.path = null; this.doc = null; this.emitir(); } });
    this.folio.register(() => clearTimeout(t));
    await this.elegirArchivo();
  }

  // El archivo elegido en los ajustes o el que tiene las tablas de procesos (primero los que llevan «proceso» en el nombre
  // y luego unos pocos más, sin los muy grandes, cediendo el paso para no congelar la app en bóvedas enormes).
  async candidatos() {
    const md = this.folio.vault.files().filter((f) => /\.md$/i.test(f) && f !== this.agenda.path);
    const orden = [...md.filter((f) => /proceso/i.test(f)), ...md.filter((f) => !/proceso/i.test(f)).slice(0, MAX_OTROS)];
    const out = [];
    let n = 0;
    for (const f of orden) {
      if (++n % 4 === 0) await ceder();
      let t = '';
      try { t = (await this.folio.vault.read(f)) || ''; } catch { continue; }
      if (t.length > (/proceso/i.test(f) ? MAX_TAM_NOMBRE : MAX_TAM)) continue;
      const p = puntuaProcesos(t, f);
      if (p) out.push({ f, p });
      if (out.length && /proceso/i.test(f) && p >= 4) break;
    }
    return out.sort((a, b) => b.p - a.p || a.f.localeCompare(b.f)).map((x) => x.f);
  }

  // Al abrir una nota sin tener archivo de procesos todavía: se mira solo esa.
  async probar(p) {
    if (this.path || !/\.md$/i.test(p) || p === this.agenda.path) return;
    let t = '';
    try { t = (await this.folio.vault.read(p)) || ''; } catch { return; }
    if (this.path || t.length > MAX_TAM_NOMBRE || !puntuaProcesos(t, p)) return;
    this.path = p;
    await this.cargar();
  }

  async elegirArchivo() {
    const fijo = this.aj.procArchivo;
    this.path = fijo && this.folio.vault.exists(fijo) ? fijo : (await this.candidatos())[0] || null;
    if (this.path) await this.cargar(); else { this.doc = null; this.emitir(); }
  }

  async cargar() {
    if (!this.path) return;
    try {
      const texto = await this.folio.vault.read(this.path);
      if (texto === this.texto && this.doc) return;
      this.texto = texto;
      this.doc = P.parse(texto);
      this.avisos = P.validate(this.doc);
      this.error = this.doc.tables.length ? null : 'no hay tablas de procesos en el archivo';
    } catch (err) {
      this.error = err.message;
    }
    this.emitir();
  }

  tabla(kind) { return this.doc?.tables.find((t) => t.kind === kind) || null; }

  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emitir() { this.version++; for (const f of this.subs) { try { f(); } catch (err) { console.error('[procesos]', err); } } }

  abrirMd(linea) {
    if (!this.path) return;
    this.verMd = true;
    return linea == null ? this.folio.vault.open(this.path) : this.folio.vault.openAt(this.path, linea);
  }

  // fn(doc) devuelve { text } (las funciones del núcleo). Se escribe solo lo que cambia y sale «Deshacer».
  async hacer(fn, msg) {
    if (!this.doc) return false;
    let res;
    try { res = fn(this.doc); } catch (err) { toast(err.message || String(err), null, 5000); return false; }
    const d = diffLineas(this.texto.split('\n'), res.text.split('\n'));
    if (!d) return true;
    const r = await this.folio.vault.applyLines(this.path, d);
    await this.cargar();
    if (!r.ok) { toast(`No se ha cambiado: ${r.motivo}. Prueba otra vez.`, null, 5000); return false; }
    if (msg) toast(msg, { label: 'Deshacer', fn: async () => { const u = await r.deshacer(); await this.cargar(); if (!u.ok) toast(`No se ha deshecho: ${u.motivo}`, null, 5000); } }, 4000);
    return true;
  }
}
