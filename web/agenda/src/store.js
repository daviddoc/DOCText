import { rutaTrasMover, dentroDe } from './rutas.js';
import C from './agenda-core.js';
import * as E from './agenda-edits.js';
import { hoy } from './modelo.js';
import { toast } from './ui/toast.js';

// El estado del plugin: qué archivo es la agenda, su texto, el documento leído y las acciones que lo cambian.
// Todas las vistas abiertas se suscriben y se vuelven a pintar cuando cambia.
export const AJUSTES = { archivo: '', vista: 'tareas', tableros: {}, deslizarDer: 'hoy', deslizarIzq: 'eliminar', abrirAlDetectar: true };

// Detección del archivo: límites para que una bóveda enorme no congele la app.
const MAX_OTROS = 150;         // notas sin «agenda» en el nombre que se miran
const MAX_TAM = 400000;        // y sin pasar de este tamaño (caracteres)
const MAX_TAM_NOMBRE = 5000000;
const ceder = () => new Promise((r) => setTimeout(r, 0));
// YAML del principio con «proyectos:» (2), «## Calendario» (2), «## Tareas / En espera / Difusión» (1).
export function puntuaAgenda(t) {
  let p = 0;
  if (t.startsWith('---')) {
    const fin = t.indexOf('\n---', 3);
    if (fin > 0 && /\nproyectos:/.test(t.slice(0, fin))) p += 2;
  }
  if (/^## Calendario[ \t\r]*$/m.test(t)) p += 2;
  if (/^## (?:Tareas|En espera|Difusión)[ \t\r]*$/m.test(t)) p += 1;
  return p;
}

export class Store {
  constructor(folio) {
    this.folio = folio;
    this.path = null;
    this.texto = '';
    this.doc = null;
    this.version = 0;
    this.subs = new Set();
    this.ajustes = { ...AJUSTES };
    this.error = null;
  }

  async iniciar() {
    this.ajustes = { ...AJUSTES, ...((await this.folio.loadData()) || {}) };
    let t = null;
    const recargar = (p) => { if (p && p === this.path) { clearTimeout(t); t = setTimeout(() => this.cargar(), 120); } };
    this.folio.on('editor-change', recargar);
    this.folio.on('modify', recargar);
    // Al abrir (o volver a) el .md de la agenda, se muestra la vista de la agenda, salvo que se haya pedido ver el .md.
    // Solo al abrir el archivo a propósito (explorador, paleta, enlace): cambiar a su pestaña ya abierta muestra el texto.
    this.folio.on('file-open', (p, info) => {
      if (p && p === this.path) { if (this.ajustes.abrirAlDetectar && info?.abierta && !this.verMd) setTimeout(() => this.folio.openView('agenda'), 0); }
      else {
        this.verMd = false;
        // Sin archivo todavía (p. ej. en Android, donde los archivos llegan de uno en uno): ¿es este?
        if (p && !this.path) this.probar(p).then(() => { if (this.path === p && this.ajustes.abrirAlDetectar && info?.abierta) this.folio.openView('agenda'); });
      }
    });
    // También cuando se renombra, mueve o borra una carpeta que lo contiene (el aviso llega con la ruta de la carpeta).
    this.folio.on('rename', (desde, hasta) => {
      const nueva = rutaTrasMover(this.path, desde, hasta);
      if (nueva == null) return;
      const ajuste = rutaTrasMover(this.ajustes.archivo, desde, hasta);
      this.path = nueva;
      if (ajuste != null) this.guardarAjustes({ archivo: ajuste });
      this.emitir();
    });
    this.folio.on('delete', (p) => { if (dentroDe(this.path, p)) { this.path = null; this.doc = null; this.emitir(); } });
    this.folio.register(() => clearTimeout(t));
    await this.elegirArchivo();
  }

  // El archivo elegido en los ajustes o, si no, el que parece una agenda (YAML con «proyectos:» y «## Calendario»).
  // Se lee de la bóveda (no del índice, que puede estar aún construyéndose): primero los que tienen «agenda» en el nombre
  // y luego unos pocos más, sin los muy grandes, cediendo el paso para no congelar la app en bóvedas enormes.
  async candidatos() {
    const md = this.folio.vault.files().filter((f) => /\.md$/i.test(f));
    const conNombre = md.filter((f) => /agenda/i.test(f));
    const orden = [...conNombre, ...md.filter((f) => !/agenda/i.test(f)).slice(0, MAX_OTROS)];
    const out = [];
    let n = 0;
    for (const f of orden) {
      if (++n % 4 === 0) await ceder();
      let t = '';
      try { t = (await this.folio.vault.read(f)) || ''; } catch { continue; }
      if (t.length > (/agenda/i.test(f) ? MAX_TAM_NOMBRE : MAX_TAM)) continue;
      const p = puntuaAgenda(t);
      if (p >= 3) out.push({ f, p });
      if (out.length && /agenda/i.test(f) && p >= 4) break;
    }
    return out.sort((a, b) => b.p - a.p || a.f.localeCompare(b.f)).map((x) => x.f);
  }

  // Al abrir una nota sin tener agenda todavía: se mira solo esa (no toda la bóveda otra vez).
  async probar(p) {
    if (this.path || !/\.md$/i.test(p)) return;
    let t = '';
    try { t = (await this.folio.vault.read(p)) || ''; } catch { return; }
    if (this.path || t.length > MAX_TAM_NOMBRE || puntuaAgenda(t) < 3) return;
    this.path = p;
    await this.cargar();
  }

  async elegirArchivo() {
    const fijo = this.ajustes.archivo;
    this.path = fijo && this.folio.vault.exists(fijo) ? fijo : (await this.candidatos())[0] || null;
    if (this.path) await this.cargar(); else { this.doc = null; this.emitir(); }
  }

  async cargar() {
    if (!this.path) return;
    try {
      const texto = await this.folio.vault.read(this.path);
      if (texto === this.texto && this.doc) return;
      this.texto = texto;
      const nuevo = C.parseDoc(texto, hoy());
      this.estabilizar(this.doc, nuevo);
      this.doc = nuevo;
      this.fest = C.festivosSet((this.doc.yaml.data || {}).festivos);
      this.error = null;
    } catch (err) {
      this.error = err.message;
    }
    this.emitir();
  }

  // Cada lectura da ids nuevos: se conservan los de los elementos que siguen igual (misma clave, la línea más cercana),
  // para que la ficha abierta, la selección y el foco no se pierdan al cambiar otra cosa del archivo.
  estabilizar(viejo, nuevo) {
    if (!viejo) return;
    const porClave = new Map();
    for (const it of viejo.items) { const k = C.itemKey(it); if (!porClave.has(k)) porClave.set(k, []); porClave.get(k).push(it); }
    for (const it of nuevo.items) {
      const l = porClave.get(C.itemKey(it));
      if (!l?.length) continue;
      let mejor = 0;
      l.forEach((o, i) => { if (Math.abs((o.ln ?? 0) - (it.ln ?? 0)) < Math.abs((l[mejor].ln ?? 0) - (it.ln ?? 0))) mejor = i; });
      it.id = l.splice(mejor, 1)[0].id;
    }
  }

  // Otra vista (Procesos) pide enseñar la agenda filtrada: la vista lo recoge al pintarse.
  filtrar(q) { this.filtroPedido = q; this.emitir(); }

  porLinea(ln) { return this.doc?.items.find((i) => i.ln === ln) || null; }

  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emitir() { this.version++; for (const f of this.subs) { try { f(); } catch (err) { console.error('[agenda]', err); } } }

  // Abre el .md (en una línea, si se da) sin que «abrir la agenda al abrir el .md» lo devuelva a la agenda.
  abrirMd(linea) {
    if (!this.path) return;
    this.verMd = true;
    return linea == null ? this.folio.vault.open(this.path) : this.folio.vault.openAt(this.path, linea);
  }

  async guardarAjustes(cambios) {
    Object.assign(this.ajustes, cambios);
    await this.folio.saveData(this.ajustes);
  }

  byId(id) { return this.doc?.items.find((i) => i.id === id) || null; }

  // ---------- Cambios ----------
  async aplicar(d, msg) {
    if (!d) { toast('No hay nada que cambiar.'); return false; }
    const r = await this.folio.vault.applyLines(this.path, d);
    await this.cargar();
    if (!r.ok) { toast(`No se ha cambiado: ${r.motivo}. Prueba otra vez.`, null, 5000); return false; }
    if (msg) toast(msg, { label: 'Deshacer', fn: async () => { const u = await r.deshacer(); await this.cargar(); if (!u.ok) toast(`No se ha deshecho: ${u.motivo}`, null, 5000); } });
    // El elemento cambiado (para que la ficha lo siga): el que queda en la línea a la que va el cambio.
    this.ultimo = d.ir != null ? this.porLinea(d.ir) : null;
    return this.ultimo || true;
  }

  accion(it, a, v, msg) {
    if (!it) return false;
    return this.aplicar(E.accion(this.texto, this.doc, it, a, v), msg);
  }

  acciones(its, a, v, msg) {
    if (!its.length) return false;
    return this.aplicar(E.acciones(this.texto, this.doc, its, a, v), msg);
  }

  insertar(it, notas = [], msg = 'Añadido.') {
    const d = E.insertar(this.texto, this.doc, it, notas);
    return this.aplicar(d, msg);
  }

  // Crear, renombrar, mover o borrar una categoría propia. Devuelve un texto de error o null.
  validarCategoria(nombre, actual = null) {
    const v = String(nombre || '').replace(/\s+/g, ' ').trim();
    if (!v) return 'Escribe un nombre.';
    if (/[#|]/.test(v)) return 'El nombre no puede llevar # ni |.';
    if (C.sectionKind(v)) return 'Ese nombre ya lo usa la agenda.';
    if (C.catsDe(this.doc.yaml).some((c) => c !== actual && C.fold(c) === C.fold(v))) return 'Ya hay una categoría con ese nombre.';
    if ((this.doc.extra || []).some((x) => C.fold(String(x.title).replace(/^##\s+/, '').trim()) === C.fold(v))) return 'Ya hay una sección con ese nombre en el .md.';
    return null;
  }

  async categoria(op, msg) {
    const d = E.categorias(this.texto, this.doc, op);
    if (d && d.error) { toast(d.error, null, 5000); return false; }
    return this.aplicar(d, msg);
  }

  subtareas(it) { return E.subtareas(this.texto, this.doc, it); }
  editable(it) { return E.editable(it); }
  leerTexto(it, v) { return E.leerTexto(it, v); }
}
