import { guardarComoNativo } from '../vault/android-adapter.js';
import { guardarComoEscritorio } from '../vault/tauri-adapter.js';
import * as cmState from '@codemirror/state';
import * as cmView from '@codemirror/view';
import * as cmCommands from '@codemirror/commands';
import * as cmLanguage from '@codemirror/language';
import { notice, confirmBox, promptText } from '../ui/dialog.js';
import { openSwitcher, fuzzyScore } from '../ui/switcher.js';
import { basename, dirname, join, stem } from '../core/paths.js';
import { settings } from '../core/settings.js';

// API de plugins, versión 1. Cada plugin recibe su propio objeto `folio`: todo lo que registra
// queda apuntado y se retira solo al desactivarlo. Los nombres siguen a Obsidian donde tiene sentido,
// para que adaptar un plugin de allí sea cambiar poco. Documentación: docs/API.md
export const API_VERSION = 1;
export const API_MENOR = 9; // 1.9: vault.textFiles() (csv, json, txt…) · 1.8: datos del perfil (profile.persons/tags/snippets, profile.onChange) · 1.7: personas para el «@» del editor (completions.persons.set) · 1.6: cuentas atrás en el panel bajo el explorador (countdowns.set) · 1.5: sugerencia al escribir «```nombre» (registerMarkdownCodeBlockProcessor(lang, fn, { plantilla })), plugins de serie y datos sin bóveda · 1.1: vistas en el área central y edición segura por líneas · 1.2: botones en la barra lateral (addRibbonIcon) y botón sugerido en la barra móvil · 1.3: bloques con argumento («```nombre:valor»)

const TIPOS = ['extensiones', 'vistas', 'vistasCentro', 'bloques', 'postproc', 'ajustes', 'botones', 'ribbon', 'cuentas', 'personas'];

// Atajo al estilo de Obsidian ({ modifiers: ['Mod','Shift'], key: 'd' }) → «Mod+Shift+D».
const atajo = (h) => (typeof h === 'string' ? h : [...(h.modifiers || []), String(h.key).length === 1 ? String(h.key).toUpperCase() : h.key].join('+'));

export function crearAPI(app, plugin) {
  const pid = plugin.id;
  const nombre = plugin.manifest?.name || pid;
  const reg = Object.fromEntries(TIPOS.map((t) => [t, []]));
  const limpiar = [];
  let listo = false, montado = true;

  const registrar = (tipo, item) => {
    reg[tipo].push(item);
    if (listo) app.onPluginRegistro(tipo);
    const quitar = () => {
      const i = reg[tipo].indexOf(item);
      if (i < 0) return;
      reg[tipo].splice(i, 1);
      if (listo && montado) app.onPluginRegistro(tipo);
    };
    return quitar;
  };
  const alLimpiar = (fn) => { limpiar.push(fn); return fn; };
  let quitarCuentas = null, quitarPersonas = null;
  limpiar.push(() => quitarCuentas?.());
  limpiar.push(() => quitarPersonas?.());
  const protegido = (donde, fn) => (...args) => {
    try {
      const r = fn(...args);
      if (r && typeof r.catch === 'function') r.catch((err) => avisarError(donde, err));
      return r;
    } catch (err) { avisarError(donde, err); return undefined; }
  };
  const avisarError = (donde, err) => {
    console.error(`[folio] plugin ${pid} (${donde})`, err);
    notice(`${nombre}: ${err?.message || err}`, 5000);
  };
  const vista = () => (app.current ? app.editor.view : null);
  const notaActual = () => { const d = app.current?.doc; return d && !d.file ? d.path : null; };
  const exigirBoveda = () => { if (!app.vault) throw new Error('No hay ninguna bóveda abierta'); return app.vault; };

  const editor = {
    get view() { return vista(); },
    path: notaActual,
    getValue: () => vista()?.state.doc.toString() ?? '',
    getSelection: () => { const v = vista(); if (!v) return ''; const r = v.state.selection.main; return v.state.sliceDoc(r.from, r.to); },
    replaceSelection(texto) { const v = vista(); if (!v) return; v.dispatch(v.state.replaceSelection(texto)); v.focus(); },
    insert(texto, pos) {
      const v = vista(); if (!v) return;
      const at = pos ?? v.state.selection.main.head;
      v.dispatch({ changes: { from: at, insert: texto }, selection: { anchor: at + texto.length } });
      v.focus();
    },
    getCursor() { const v = vista(); if (!v) return null; const h = v.state.selection.main.head; const l = v.state.doc.lineAt(h); return { line: l.number - 1, ch: h - l.from, offset: h }; },
    getLine(n) { const v = vista(); return v && n >= 0 && n < v.state.doc.lines ? v.state.doc.line(n + 1).text : ''; },
  };

  const vault = {
    get name() { return app.vault?.name ?? null; },
    files: () => (app.vault ? [...app.vault.files] : app.docsSueltos().map((x) => x.ruta)),
    // Archivos de texto plano (csv, tsv, json, txt…) de la bóveda (1.9). Sin bóveda, los abiertos («ext:nombre.csv»).
    textFiles: () => (app.vault ? [...app.vault.textos] : app.docsSueltos().map((x) => x.ruta).filter((r) => !/\.(md|markdown)$/i.test(r))),
    folders: () => [...(app.vault?.folders || [])],
    exists: (p) => (app.vault ? !!app.vault.exists(p) : !!app.docSuelto(p)),
    // Lee el texto actual: si la nota está abierta, el del editor (aunque aún no se haya guardado).
    read: (p) => { if (!app.vault && !app.docSuelto(p)) exigirBoveda(); return app.textoActual(p); },
    async write(p, texto) {
      const suelto = app.docSuelto(p);
      if (suelto) return app.escribirNota(p, await app.textoActual(p), texto);
      const v = exigirBoveda();
      if (!v.editable(p)) return v.write(p, texto);
      return app.escribirNota(p, await app.textoActual(p), texto);
    },
    create: (carpeta, nombreNota, texto = '') => exigirBoveda().createNote(carpeta, nombreNota, texto),
    rename: (desde, hasta) => { exigirBoveda(); return app.renameWithLinks(desde, hasta, 'file'); },
    resolve: (enlace, desde = '') => app.vault?.resolve(enlace, desde) ?? null,
    linkText: (p) => app.vault?.linkText(p) ?? stem(p),
    open: (p, opts = {}) => app.open(p, opts),
    openAt: (p, linea = 0) => app.openAt(p, linea),
    // Sustituye las líneas l0..l1-1 por `nuevas`, solo si siguen siendo `antes` (y el total coincide, si se da).
    // Devuelve { ok, motivo?, deshacer() }. Si la nota está abierta, el cambio pasa por el editor.
    applyLines: (p, cambio) => { if (!app.docSuelto(p)) exigirBoveda(); return app.aplicarLineas(p, cambio); },
  };

  const index = {
    get ready() { return !!app.index?.ready; },
    notes: () => [...(app.index?.notes.keys() || [])],
    text: (p) => app.index?.notes.get(p)?.text ?? null,
    tags: () => app.index?.tags() ?? [],
    tagsOf: (p) => [...(app.index?.notes.get(p)?.tags || [])],
    links: (p) => (app.index?.notes.get(p)?.links || []).map((l) => ({ ...l, path: app.vault?.resolve(l.target, p) ?? null })),
    backlinks: (p) => app.index?.backlinks(p) ?? [],
    headings: (p) => app.index?.headings(p) ?? [],
    search: (q) => app.index?.search(q) ?? [],
  };

  const ui = {
    notice: (texto, ms) => notice(String(texto), ms),
    confirm: (texto, opts) => confirmBox(String(texto), opts),
    prompt: (titulo, valor = '') => promptText(String(titulo), valor),
    // Lista para elegir con búsqueda aproximada. Devuelve el elemento elegido o null.
    suggest(items, { placeholder = 'Elige…', label = (x) => String(x), detail = () => '' } = {}) {
      return new Promise((ok) => {
        openSwitcher({
          placeholder,
          onCancel: () => ok(null),
          items: (q) => (q.trim()
            ? items.map((it) => ({ it, s: fuzzyScore(q, label(it)) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.it)
            : items).map((it) => ({ label: label(it), detail: detail(it), run: () => ok(it) })),
        });
      });
    },
    refreshRightView: () => app.right.render(),
  };

  // API 1.4: exportar. render() devuelve un elemento HTML con la nota ya pintada (imágenes con blob:, incrustaciones y
  // bloques de plugins resueltos); bytes(url) lee un blob: o un adjunto; descargar() guarda un archivo.
  const exportar = {
    render: (p, texto) => app.renderizarNota(p, texto),
    async bytes(url) { const r = await fetch(url); return new Uint8Array(await r.arrayBuffer()); },
    async descargar(nombreArchivo, datos, mime = 'application/octet-stream') {
      // En la app de Android no hay descargas: se elige dónde guardar con el selector del sistema.
      if (window.MarkDocsAndroid || window.__TAURI__?.core) {
        const bytes = datos instanceof Blob ? new Uint8Array(await datos.arrayBuffer()) : typeof datos === 'string' ? new TextEncoder().encode(datos) : new Uint8Array(datos);
        const r = window.MarkDocsAndroid ? await guardarComoNativo(nombreArchivo, mime, bytes) : await guardarComoEscritorio(nombreArchivo, bytes);
        notice(r.ok ? `Guardado: ${r.datos || nombreArchivo}` : r.error === 'cancelado' ? 'No se ha guardado' : `No se pudo guardar: ${r.error}`, 3500);
        return;
      }
      const blob = datos instanceof Blob ? datos : new Blob([datos], { type: mime });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: nombreArchivo });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    },
    // CSS de la vista de lectura (tema actual) para incluirlo en un HTML exportado.
    css: () => [...document.styleSheets].flatMap((h) => { try { return [...h.cssRules].map((r) => r.cssText); } catch { return []; } }).join('\n'),
  };

  const folio = {
    version: API_VERSION,
    apiVersion: `${API_VERSION}.${API_MENOR}`,
    manifest: { ...plugin.manifest },
    app,            // acceso total a la app: útil, pero NO es estable entre versiones
    cm: { state: cmState, view: cmView, commands: cmCommands, language: cmLanguage },
    paths: { basename, dirname, join, stem },
    editor, vault, index, ui, exportar,
    notice: ui.notice,

    // Comando: sale en la paleta, admite atajo (editable en Ajustes) y, con `icon`, puede ir en la barra móvil.
    // run/callback(): siempre. editorCallback(editor): solo con una nota abierta.
    addCommand(cmd) {
      if (!cmd?.id || !cmd.name) throw new Error('addCommand necesita «id» y «name»');
      const id = `${pid}:${cmd.id}`;
      const ejecutar = cmd.editorCallback ? () => cmd.editorCallback(editor) : (cmd.run || cmd.callback);
      if (typeof ejecutar !== 'function') throw new Error(`El comando «${cmd.id}» no tiene run, callback ni editorCallback`);
      const quitar = app.commands.add({
        id,
        name: `${nombre}: ${cmd.name}`,
        hotkeys: (cmd.hotkeys || []).map(atajo),
        when: cmd.editorCallback ? () => !!app.current && (!cmd.when || cmd.when()) : cmd.when,
        run: protegido(`comando ${cmd.id}`, ejecutar),
        plugin: pid,
      });
      alLimpiar(quitar);
      if (cmd.icon) alLimpiar(registrar('botones', { id, titulo: `${nombre}: ${cmd.name}`, icono: cmd.icon, sugerido: cmd.toolbar === true }));
      return id;
    },

    // Extensión de CodeMirror 6 para el editor (usa folio.cm.* para no traer otra copia de CodeMirror).
    registerEditorExtension(ext) { return alLimpiar(registrar('extensiones', { ext })); },

    // Bloque de código con nombre en la vista de lectura: ```lang … ```  →  fn(fuente, el, ctx)
    // opciones.plantilla (texto o función): lo que se sugiere al escribir «```» + el principio del nombre (p. ej. «contador:280»).
    registerMarkdownCodeBlockProcessor(lang, fn, opciones = {}) {
      if (!/^[\w-]+$/.test(lang)) throw new Error(`Nombre de bloque no válido: «${lang}»`);
      return alLimpiar(registrar('bloques', { lang, fn, pid, plantilla: opciones.plantilla, descripcion: opciones.descripcion || nombre }));
    },
    // Retoca el HTML ya pintado de la vista de lectura: fn(el, ctx)
    registerMarkdownPostProcessor(fn) { return alLimpiar(registrar('postproc', { fn, pid })); },

    // Pestaña del panel derecho: render(el, { path }) se llama al cambiar de nota y al actualizarse el índice.
    addRightView({ id, title, render }) {
      if (!id || !title || typeof render !== 'function') throw new Error('addRightView necesita id, title y render');
      return alLimpiar(registrar('vistas', { id: `${pid}:${id}`, title, render, pid }));
    },

    // Vista en el área central, como una pestaña más. render(el, ctx) pinta en `el` y puede devolver una función de
    // limpieza o un objeto { destruir(), mostrar(), foco() }. Cada pestaña abierta llama a render una vez.
    addView({ id, title, render }) {
      if (!id || !title || typeof render !== 'function') throw new Error('addView necesita id, title y render');
      return alLimpiar(registrar('vistasCentro', { id: `${pid}:${id}`, title, render, pid }));
    },
    // Abre una vista propia (o la trae al frente). opts: { split: 'right' | 'down' }
    openView(id, opts = {}) { return !!app.openVista(`${pid}:${id}`, opts); },

    // Botón del plugin en la barra lateral (arriba, junto a «Nueva nota»). icon = trazos SVG de 24×24 o un texto corto.
    addRibbonIcon({ id, title, icon, run }) {
      if (!id || !title || typeof run !== 'function') throw new Error('addRibbonIcon necesita id, title y run');
      return alLimpiar(registrar('ribbon', { id: `${pid}:${id}`, title, icon, run: protegido(`botón ${id}`, run), pid }));
    },

    // Cuentas atrás (1.6): barras que se vacían entre `start` y `end` (AAAA-MM-DD), en el panel bajo el explorador.
    // set([{ id, text, start, end, open? }]) sustituye la lista entera de este plugin; open() se llama al pulsar la barra.
    countdowns: {
      set(lista) {
        if (!Array.isArray(lista)) throw new Error('countdowns.set necesita una lista');
        const items = lista.filter((c) => c && c.start && c.end).map((c, i) => ({ id: `${pid}:${c.id ?? i}`, text: String(c.text ?? ''), start: String(c.start), end: String(c.end), open: typeof c.open === 'function' ? protegido('cuenta atrás', c.open) : null, pid }));
        quitarCuentas?.();
        quitarCuentas = registrar('cuentas', { items, pid });
      },
      clear() { quitarCuentas?.(); quitarCuentas = null; },
    },

    // Personas para el «@» del editor (1.7): al escribir «@» y unas letras, se ofrecen junto a las fechas.
    // persons.set([{ name, detail? }]) sustituye la lista de este plugin; al elegir una se escribe «@Nombre».
    completions: {
      persons: {
        set(lista) {
          if (!Array.isArray(lista)) throw new Error('completions.persons.set necesita una lista');
          const items = lista.map((p) => (typeof p === 'string' ? { name: p } : p)).filter((p) => p && String(p.name || '').trim()).map((p) => ({ name: String(p.name).trim(), detail: p.detail ? String(p.detail) : '' }));
          quitarPersonas?.();
          quitarPersonas = registrar('personas', { items, pid });
        },
        clear() { quitarPersonas?.(); quitarPersonas = null; },
      },
    },

    // Datos del perfil (1.8): personas.md, etiquetas base y snippets de .doctext (de la bóveda, junto al programa…).
    // Solo lectura. onChange(fn) avisa cuando cambian (se quita solo al descargar el plugin).
    profile: {
      persons: () => app.perfil.personasArroba().map((p) => ({ name: p.insertar, fullName: p.nombre, detail: p.detalle })),
      tags: () => [...app.perfil.etiquetas],
      snippets: () => app.perfil.snippets.map((x) => ({ name: x.nombre, text: x.texto })),
      onChange(fn) { const quitar = app.on('perfil-cambio', protegido('perfil', fn)); limpiar.push(quitar); return quitar; },
    },

    // Elemento de la barra de estado (inferior). Devuelve el elemento HTML.
    addStatusBarItem() {
      const el = document.createElement('span');
      el.className = 'st-plugin';
      el.dataset.plugin = pid;
      document.getElementById('st-plugins')?.appendChild(el);
      alLimpiar(() => el.remove());
      return el;
    },

    // Opciones del plugin en Ajustes → Plugins: render(el) pinta el formulario.
    addSettingTab(render) { return alLimpiar(registrar('ajustes', { render, pid })); },

    // Eventos: 'file-open' (ruta, { abierta }: true si se abrió el archivo a propósito —explorador, paleta, enlace— y no al cambiar de pestaña), 'editor-change' (ruta), 'modify' (ruta), 'rename' (desde, hasta), 'delete' (ruta)
    on(evento, fn) {
      const f = protegido(`evento ${evento}`, fn);
      let off;
      if (evento === 'file-open') off = app.on('file-open', (tab, info) => f(tab?.doc && !tab.doc.file ? tab.doc.path : tab?.doc?.file ? app.rutaSuelta(tab.doc) : null, info || {}));
      else if (evento === 'editor-change') off = app.on('editor-change', f);
      else if (['modify', 'rename', 'delete'].includes(evento)) { if (!app.vault) off = () => {}; else off = app.vault.on(evento, (...a) => f(...a)); } // sin bóveda no hay cambios de archivos: los de las pestañas llegan por «editor-change»
      else throw new Error(`Evento desconocido: «${evento}»`);
      return alLimpiar(off);
    },
    registerEvent(evento, fn) { return folio.on(evento, fn); },
    // Cualquier otra limpieza (temporizadores, escuchas del DOM…).
    register(fn) { return alLimpiar(fn); },
    registerInterval(id) { alLimpiar(() => clearInterval(id)); return id; },
    registerDomEvent(el, tipo, fn, opts) { const f = protegido(`evento DOM ${tipo}`, fn); el.addEventListener(tipo, f, opts); alLimpiar(() => el.removeEventListener(tipo, f, opts)); },

    // Datos propios del plugin: .doctext/plugins/<id>/data.json
    // Sin bóveda (plugins de serie que funcionan sin ella), los datos van a los ajustes de la app.
    async loadData() {
      if (!app.vault) return settings.get(`plugin:${pid}`, null);
      try { return JSON.parse(await app.vault.readRaw(`${plugin.dir}/data.json`)); } catch { return null; }
    },
    async saveData(datos) {
      if (!app.vault) { settings.set(`plugin:${pid}`, datos); return; }
      await app.vault.writeRaw(`${plugin.dir}/data.json`, `${JSON.stringify(datos, null, 2)}\n`);
    },

    // ---- internos (los usa el gestor) ----
    _reg: reg,
    _limpiar: limpiar,
    _listo() { listo = true; TIPOS.forEach((t) => { if (reg[t].length) app.onPluginRegistro(t); }); },
    _desmontar() {
      const habia = TIPOS.filter((t) => reg[t].length);
      montado = false;
      for (const fn of limpiar.splice(0).reverse()) { try { fn(); } catch (err) { console.error(`[folio] plugin ${pid} limpieza`, err); } }
      TIPOS.forEach((t) => { reg[t].length = 0; });
      if (listo) habia.forEach((t) => app.onPluginRegistro(t));
    },
  };
  return folio;
}
