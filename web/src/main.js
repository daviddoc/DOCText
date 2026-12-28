import './style.css';
import { Annotation } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { moveLineUp, moveLineDown, copyLineDown, deleteLine, addCursorAbove, addCursorBelow, undo, redo, indentMore, indentLess, cursorCharLeft, cursorCharRight, selectLine, isolateHistory } from '@codemirror/commands';
import { selectNextOccurrence, selectSelectionMatches } from '@codemirror/search';
import { Vault } from './vault/vault.js';
import { MemoryAdapter } from './vault/memory-adapter.js';
import { BrowserAdapter } from './vault/browser-adapter.js';
import { AndroidAdapter, guardarComoNativo, puedeCompartir, compartirTexto, compartirArchivo, TOPE_TEXTO_COMPARTIR } from './vault/android-adapter.js';
import { TauriAdapter, ArchivoEscritorio, guardarComoEscritorio, registrar as registrarEscritorio, enlacesWebEscritorio } from './vault/tauri-adapter.js';
if (TauriAdapter.supported()) {
  window.addEventListener('error', (e) => registrarEscritorio(`error: ${e.message} (${String(e.filename).split('/').pop()}:${e.lineno})`));
  window.addEventListener('unhandledrejection', (e) => registrarEscritorio(`promesa rechazada: ${e.reason?.message || e.reason}`));
}
import { listaBorradores, nuevoBorrador, abrirBorrador, nombreSugerido } from './vault/borradores.js';
import { ExternalFile } from './vault/external.js';
import { listVaults, listRecent, ensurePermission } from './vault/registry.js';
import { DEMO_FILES } from './vault/demo.js';
import { Commands, showHotkey } from './core/commands.js';
import { Emitter } from './core/events.js';
import { settings } from './core/settings.js';
import { Index } from './core/indexer.js';
import { planLinkUpdates, applyChanges } from './core/links.js';
import { basename, cleanName, claveEncabezado, collator, dirname, isAdjunto, isTextoPlano, join, normalize, stem, tipoAdjunto } from './core/paths.js';
import { editorExtensions, createEditor, wrapWith, toggleCheckbox, wrapCompartment, wrapExtension, numerosCompartment, numerosExtension, plegadoCompartment, pluginsCompartment } from './ui/editor.js';
import { toggleLinePrefix, setHeading, insertLink, insertTable, insertWikilink, insertTag } from './ui/editing.js';
import { tablesExtension, ops as tableOps, TABLE_COMMANDS, inTable, csvATabla } from './ui/tables.js';
import { montarCuentas } from './ui/cuentas-atras.js';
import { montarActualizaciones } from './ui/actualizacion.js';
import * as Texto from './core/texto.js';
import { montarUbicacion } from './ui/ubicacion.js';
import { menuTeclado } from './ui/menu-teclado.js';
import { Historial } from './core/historial.js';
import { abrirHistorial, dialogoComparar } from './ui/historial-ui.js';
import { dialogoLimpiar } from './ui/limpiar-pdf.js';
import { wikilinkSource, tagSource, bloqueSource } from './ui/completions.js';
import { barraSource, pedirBarra } from './ui/menu-barra.js';
import { plegadoExtension, plegadoPorDefecto, alternarPlegado, plegarTodo, pegarTextoPlano, moverItem, sangrarItem, fechaSource, contarTexto } from './ui/esquema.js';
import { llamadasEditor, marcasEditor, temaExtras, llamadaSource, pedirLlamada } from './ui/extras-md.js';
import { hidratarAdjuntos, hidratarIncrustaciones, guardarAdjuntos, esIncrustable, vistaAdjunto } from './ui/adjuntos.js';
import { startCompletion } from '@codemirror/autocomplete';
import { SearchPanel } from './ui/search-panel.js';
import { RightPanel } from './ui/right-panel.js';
import { Layout, deserializeLayout } from './ui/layout.js';
import { renderMarkdown, toggleTask, trocear } from './ui/preview.js';
import { Explorer } from './ui/explorer.js';
import { openSwitcher, fuzzyScore } from './ui/switcher.js';
import { dialogoConflicto } from './ui/conflicto.js';
import { promptText, confirmBox, notice } from './ui/dialog.js';
enlacesWebEscritorio((m) => notice(m, 5000));
import { openSettings } from './ui/settings.js';
import { transformarTexto } from './ui/case.js';
import { MobileToolbar } from './ui/toolbar.js';
import { rangoSeccion } from './core/seccion.js';
import { cambiosRenombrarEtiqueta, cuantasQuedan, normalizarEtiqueta, ETIQUETA_VALIDA } from './core/tags.js';
import { aplicarApariencia } from './ui/apariencia.js';
import { sangriaCompartment, sangriaExtension, guiasCompartment, guiasExtension } from './ui/ayudas-md.js';
import { tituloCompartment, tituloExtension, tituloActivo, configurarTitulo, refrescarTitulo } from './ui/titulo-nota.js';
import { aplicarFuente, TAMANO_MIN, TAMANO_MAX, TAMANO_DEFECTO } from './ui/fonts.js';
import { abrirBuscar, siguiente as buscarSiguiente } from './ui/find.js';
import { enlacesEditor, enlaceEnCursor } from './ui/enlaces-editor.js';
import { posicionEditor, irEditor, posicionLectura, irLectura, enlazarDesplazamiento } from './ui/sincro.js';
import { aplicarCambios } from './core/findreplace.js';
import { PluginManager } from './plugins/manager.js';
import { Perfil } from './core/perfil.js';
import { montarPerfil, soltarEnPerfil } from './ui/perfil-ui.js';
import { abrirEmojis } from './ui/emojis.js';
import { Reproductor, registrarOrdenesAudio } from './ui/reproductor.js';
import { openSendDialog } from './ui/send-dialog.js';
import { planInsercion, aplicarPlan, cambioDe } from './core/send.js';

const $ = (s) => document.querySelector(s);
const MODOS = ['edit', 'split', 'read'];
const RETRASO_GUARDADO = 600;
// ¿Está `pos` dentro de un bloque de código ``` o ~~~?
function enBloqueCodigo(state, pos) {
  const n = state.doc.lineAt(pos).number;
  let abierto = null;
  for (let i = 1; i < n; i++) {
    const m = /^\s{0,3}(`{3,}|~{3,})/.exec(state.doc.line(i).text);
    if (!m) continue;
    if (!abierto) abierto = m[1];
    else if (m[1][0] === abierto[0] && m[1].length >= abierto.length) abierto = null;
  }
  return !!abierto;
}
// El error de leer un archivo que ya no está (navegador, Windows, Linux, Android o memoria).
const noExiste = (err) => err?.name === 'NotFoundError' || /not ?found|no such file|ENOENT|os error [23]\b|no existe|no se puede encontrar/i.test(String(err?.message || err));
const CARPETA_BORRADORES = 'Borradores'; // notas sueltas dentro de una bóveda
const sincronizado = Annotation.define(); // marca los cambios copiados de otro panel con la misma nota

// Modelo:
//   documento (doc): una nota de la bóveda o un archivo externo abierto. { key, path | file, dirty, timer }
//   pestaña (tab):   un doc dentro de un panel, con su propio cursor e historial. { doc, group, state }
//   panel (group):   barra de pestañas + editor + vista previa. Los paneles forman un árbol (Layout).
// Si un doc está abierto en varios paneles, lo que se escribe en uno se copia a los demás.

const SVG = {
  side: '<svg viewBox="0 0 20 20"><rect x="2.5" y="3.5" width="15" height="13" rx="2"/><path d="M7.5 3.5v13"/></svg>',
  right: '<svg viewBox="0 0 20 20"><rect x="2.5" y="3.5" width="15" height="13" rx="2"/><path d="M12.5 3.5v13"/></svg>',
  atras: '<svg viewBox="0 0 20 20"><path d="M12 4.5 6.5 10l5.5 5.5"/></svg>',
  adelante: '<svg viewBox="0 0 20 20"><path d="M8 4.5 13.5 10 8 15.5"/></svg>',
  more: '<svg viewBox="0 0 20 20"><circle cx="5" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/></svg>',
};

const HTML_PANEL = `
  <div class="group-bar">
    <button class="icon-btn g-side" data-cmd="explorador" title="Explorador" aria-label="Mostrar u ocultar el explorador">${SVG.side}</button>
    <button class="icon-btn g-nav g-atras" title="Atrás" aria-label="Volver a la nota anterior" disabled>${SVG.atras}</button>
    <button class="icon-btn g-nav g-adelante" title="Adelante" aria-label="Ir a la nota siguiente" disabled>${SVG.adelante}</button>
    <div class="tabs" role="tablist"></div>
    <button class="g-titulo" aria-haspopup="menu" title="Notas abiertas"><span class="g-titulo-n"></span><em class="g-titulo-c"></em><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5l3.5 3.5 3.5-3.5"/></svg></button>
    <button class="g-cycle" title="Cambiar de panel" aria-label="Cambiar de panel"></button>
    <div class="mode-switch" role="group" aria-label="Modo de vista">
      <button data-mode="edit" title="Edición">Editar</button>
      <button data-mode="split" title="Lado a lado">Ambos</button>
      <button data-mode="read" title="Lectura">Leer</button>
    </div>
    <button class="icon-btn g-menu" title="Opciones del panel" aria-label="Opciones del panel">${SVG.more}</button>
    <button class="icon-btn g-right" data-cmd="panel-derecho" title="Panel derecho: enlaces, esquema y etiquetas" aria-label="Mostrar u ocultar el panel derecho">${SVG.right}</button>
  </div>
  <div class="group-body">
    <div class="editor-pane"></div>
    <div class="preview-pane"><article class="preview"></article></div>
    <div class="view-pane"></div>
    <div class="empty"><div class="empty-box"></div></div>
    <div class="drop-overlay"></div>
  </div>`;

// El cambio más pequeño que convierte `a` en `b` (prefijo y sufijo comunes): { from, to, insert } o null.
function cambioMinimo(a, b) {
  if (a === b) return null;
  let i = 0;
  const n = Math.min(a.length, b.length);
  while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  let j = 0;
  while (j < n - i && a.charCodeAt(a.length - 1 - j) === b.charCodeAt(b.length - 1 - j)) j++;
  return { from: i, to: a.length - j, insert: b.slice(i, b.length - j) };
}

class App extends Emitter {
  constructor() {
    super();
    this.isDesktop = '__TAURI__' in window || '__TAURI_INTERNALS__' in window;
    this.vault = null;
    this.index = null;
    this.docs = new Map();
    this._colaAdjuntos = new Set();
    this._adjuntosConservados = new Set();
    this.groupSeq = 0;
    this.group = null;      // panel activo
    this.dragTab = null;    // pestaña que se está arrastrando
    this.commands = new Commands();
    this.plugins = new PluginManager(this);
    this.cuentas = montarCuentas(this);
    montarActualizaciones(this, $('#st-actualizar'));
    this.historial = new Historial(this);
    this.perfil = new Perfil(this);
    this.vistas = new Map();
    this.wrap = settings.get('ajusteLinea', true);
    this.numeros = settings.get('numerosLinea', false);
    this.plegado = settings.get('flechasPlegado', plegadoPorDefecto());

    this.extensions = editorExtensions({
      onChange: (u) => { const g = this.groups().find((x) => x.editor.view === u.view); if (g) this.onEdit(g, u); },
      completions: [wikilinkSource(this), tagSource(this), llamadaSource(), fechaSource(this), bloqueSource(this), barraSource(this)],
      extra: [
        EditorView.updateListener.of((u) => {
          if (u.docChanged || u.selectionSet || u.viewportChanged || u.geometryChanged) this.groups().find((x) => x.editor.view === u.view)?.ubic?.pronto();
          if (!u.selectionSet || u.docChanged || u.view !== this.editor?.view) return;
          cancelAnimationFrame(this._rafSel);
          this._rafSel = requestAnimationFrame(() => this.renderWords());
        }),
        tituloCompartment.of(tituloExtension(tituloActivo())),
        tablesExtension({ hint: (id) => showHotkey(this.commands.hotkeys(id)[0]) }),
        llamadasEditor, marcasEditor, temaExtras,
        enlacesEditor((enlace, o) => this.abrirEnlace(enlace, o)),
        // Pegar o arrastrar imágenes, audio, vídeo o PDF: se guardan en «adjuntos» junto a la nota y se enlazan.
        EditorView.domEventHandlers({
          paste: (e, view) => this.alPegarArchivos(e, view) || this.alPegarTexto(e, view),
          drop: (e, view) => this.alSoltarArchivos(e, view),
        }),
      ],
    });
    // Nombre del archivo como título arriba de la nota: cambiarlo renombra el archivo.
    configurarTitulo({
      datos: (view) => {
        const t = this.groups().find((x) => x.editor.view === view)?.viewTab;
        const d = t?.doc;
        if (!d || d.vista || this.esPlano(d)) return null;
        return { texto: d.file ? stem(d.file.name) : stem(d.path), editable: !!this.vault && this.esDeBoveda(d) };
      },
      renombrar: (view, nuevo) => this.renombrarDesdeTitulo(this.groups().find((x) => x.editor.view === view)?.viewTab, nuevo),
    });
    this.layout = new Layout($('#workspace'), { onChange: (motivo) => this.onLayout(motivo) });
    this.explorer = new Explorer($('#tree'), {
      onOpen: (path, opts) => this.open(path, opts),
      onAdjunto: (path) => (tipoAdjunto(path) === 'audio' ? this.reproductor.reproducir(path) : this.openAdjunto(path)),
      onContext: (e, item) => this.contextMenu(e, item),
      onMove: (path, kind, carpeta) => this.moverA(path, kind, carpeta),
    });
    this.search = new SearchPanel($('#search-panel'), this);
    this.right = new RightPanel($('#rightbar'), this);
    this.reproductor = new Reproductor(this);

    const g = this.createGroup();
    this.layout.setRoot({ type: 'group', group: g });
    this.focusGroup(g);

    this.toggleRight(!settings.get('panelDerecho', innerWidth >= 1100));
    this.setSideView('files');
    this.on('file-open', () => this.right.render());
    let tIncrustar;
    this.on('editor-change', (ruta) => { clearTimeout(tIncrustar); tIncrustar = setTimeout(() => this.refrescarIncrustaciones(ruta), 400); });
    this.registerCommands();
    montarPerfil(this);
    this.vigilarCambiosExternos();
    aplicarFuente();
    aplicarApariencia();
    this.toolbar = new MobileToolbar(this);
    this.bindUI();
    this.commands.on('hotkeys-change', () => this.renderHints());
    this.renderHints();
    this.setTheme(settings.get('tema', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    this.closeSidebarOnMobile();
  }

  // ---------- Accesos cómodos al panel activo ----------
  // La pestaña activa si es una nota (o un archivo externo); null si es una vista de plugin.
  get current() { const t = this.currentTab; return t && !t.doc.vista ? t : null; }
  get currentTab() { return this.group?.tabs[this.group.active] || null; }
  get editor() { return this.group.editor; }
  get mode() { return this.group?.mode || 'edit'; }
  groups() { return this.layout.root ? this.layout.leaves() : []; }
  allTabs() { return this.groups().flatMap((g) => g.tabs); }
  tabsOf(doc) { return this.allTabs().filter((t) => t.doc === doc); }
  tabState(t) { return t.group.viewTab === t ? t.group.editor.view.state : t.state; }
  docText(doc) { const t = this.tabsOf(doc)[0]; return t ? this.tabState(t).doc.toString() : null; }

  // ---------- Arranque ----------
  async start() {
    console.info(`[folio] versión del ${__COMPILACION__}`);
    if (AndroidAdapter.supported()) { await this.iniciarAndroid(); return; }
    if (TauriAdapter.supported()) {
      // .exe de escritorio: se abre la última bóveda (si sigue existiendo).
      document.documentElement.classList.add('app-escritorio');
      const ultima = TauriAdapter.recientes()[0];
      if (ultima) { try { await this.loadVault(await TauriAdapter.abrir(ultima)); return; } catch (err) { notice(err.message, 6000); } }
      await this.closeVault();
      return;
    }
    const bovedas = BrowserAdapter.supported() ? await listVaults() : [];
    if (bovedas.length) {
      try {
        if (await ensurePermission(bovedas[0].handle, false)) { await this.loadVault(await BrowserAdapter.open(bovedas[0], false)); return; }
      } catch { /* se elige a mano */ }
      await this.closeVault();
      return;
    }
    await this.loadVault(new MemoryAdapter('Demostración', DEMO_FILES));
  }

  // ---------- App de Android ----------
  // Sin carpeta de bóveda: archivos sueltos (de MiXplorer, Gestor de Archivos Plus o el selector) más el
  // almacenamiento de la app, donde viven la configuración y los plugins que trae la app.
  async iniciarAndroid() {
    document.documentElement.classList.add('app-android');
    // Lo que no llegó a escribirse en su sitio la última vez (la app se cerró de golpe) se intenta escribir ahora.
    const sinGuardar = new AndroidAdapter().volcar().map((f) => f.path);
    // Cada sesión empieza con la lista vacía: los archivos se vuelven a abrir desde MiXplorer o «Abrir archivo…».
    AndroidAdapter.empezarSesion();
    if (sinGuardar.length) notice(`Hay cambios de la última vez que no llegaron a guardarse en ${sinGuardar.map((x) => `«${x}»`).join(', ')}. Vuelve a abrir ${sinGuardar.length > 1 ? 'esos archivos' : 'ese archivo'} y podrás recuperarlos.`, 15000);
    const ad = new AndroidAdapter();
    // Los plugins de serie van dentro del programa (ya no se copian a .doctext/plugins).
    await this.loadVault(ad);
    if (ad.error) {
      notice(`No se pudo abrir la bóveda «${basename(AndroidAdapter.carpetaActiva())}» (${ad.error}). Se muestran las notas de la app.`, 10000,
        { texto: 'Volver a intentarlo', run: () => this.abrirBovedaAndroid(AndroidAdapter.carpetaActiva()) });
    } else this.ofrecerCarpetaAndroid();
    // Archivos que llegan de fuera: «Abrir con», compartir o el selector («Abrir archivo…»).
    window.markdocsAbrirNativo = (info) => this.abrirNativo(typeof info === 'string' ? JSON.parse(info) : info).catch((err) => notice(`No se pudo abrir: ${err.message}`, 5000));
    for (const x of window.__markdocsCola || []) await window.markdocsAbrirNativo(x);
    window.__markdocsCola = [];
    // Al salir de la app (o pasar a otra) se guarda todo: MiXplorer sube el archivo al volver.
    // Los archivos sueltos se escriben en su sitio solo entonces (y al cerrar la nota o con «Guardar»).
    window.markdocsAlSalir = () => {
      this.volcarAndroid();
      this.flushAll().finally(() => this.volcarAndroid());
      return 'ok';
    };
    window.markdocsGuardarYSalir = async () => {
      let fallos = [];
      try { fallos = await this.flushAll(); } catch { /* se pregunta abajo si hace falta */ }
      if (!(await this.confirmarPerdida(fallos, 'Salir'))) return;
      const sinEscribir = this.volcarAndroid({ avisar: false });
      if (sinEscribir.length && !(await confirmBox(`No se pudieron guardar en su sitio ${sinEscribir.map((f) => `«${f.path}» (${f.error})`).join(', ')}. Los cambios se quedan en la app y se te ofrecerán al volver a abrir el archivo. ¿Salir igualmente?`, { aceptar: 'Salir', peligro: true }))) return;
      window.MarkDocsAndroid.salir();
    };
    // Botón «atrás» de Android: cierra menús y ventanas, luego vuelve a la nota anterior.
    window.markdocsAtras = () => {
      const abierto = document.querySelector('.modal-bg, .menu, .switcher-bg, .ag-ficha-fondo, .pr-menu, .ag-modal-fondo');
      if (abierto) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); abierto.isConnected && abierto.remove?.(); return 'true'; }
      if (matchMedia('(max-width: 760px)').matches && !$('#app').classList.contains('side-hidden')) { this.toggleSidebar(true); return 'true'; }
      const t = this.group?.tabs[this.group.active];
      if (t?.hist?.atras.length) { this.navegar(-1); return 'true'; }
      return 'false';
    };
  }

  async abrirNativo(info) {
    // En Android la «bóveda» es la lista de archivos de la app. Si no está abierta (se cerró o se pasó a la
    // demostración), se vuelve a ella antes de abrir el archivo: antes el archivo se descartaba sin avisar.
    if (!(this.vault?.adapter instanceof AndroidAdapter)) {
      if (!AndroidAdapter.supported()) return;
      await this.loadVault(new AndroidAdapter());
    }
    const ad = this.vault.adapter;
    const path = ad.registrar(info);
    // Cambios de este archivo que no llegaron a su sitio (la app se cerró de golpe o no se pudo escribir).
    const previo = ad.pendiente(path);
    if (previo && previo.uri !== info.uri) {
      const cuando = new Date(previo.fecha || Date.now()).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
      if (await confirmBox(`«${path}» tiene cambios hechos aquí (${cuando}) que no llegaron a guardarse en el archivo. ¿Recuperarlos? Si los recuperas, sustituyen a lo que tiene ahora el archivo.`, { aceptar: 'Recuperar', cancelar: 'Descartarlos' })) ad.recuperar(path);
      else ad.descartarPendiente(path);
    }
    await this.vault.refresh();
    // Audios, imágenes y PDF no son notas: el audio va al minirreproductor y lo demás a su visor.
    if (isAdjunto(path)) {
      if (tipoAdjunto(path) === 'audio') await this.reproductor.reproducir(path);
      else await this.openAdjunto(path);
      return;
    }
    // Si ya estaba abierto, se trae el texto nuevo (MiXplorer entrega una copia reciente cada vez).
    // Quien siga ese archivo (la Agenda, Procesos…) lo vuelve a leer.
    try { this.vault.emit('modify', path, await this.vault.read(path)); } catch { /* sin permiso: se avisa al abrir */ }
    const d = this.docs.get(`vault:${path}`);
    if (d && !d.dirty) {
      try {
        const texto = await this.vault.read(path);
        const actual = this.docText(d);
        if (actual != null && actual !== texto) { this.editDoc(d, { from: 0, to: actual.length, insert: texto }); d.dirty = false; clearTimeout(d.timer); }
        d.disco = texto; // lo que hay ahora en el archivo: así el guardado no lo toma por un cambio de fuera
      } catch { /* se queda como estaba */ }
    }
    await this.open(path);
    if (info.escritura === false) notice('Este archivo se ha abierto solo para leer: los cambios no se guardarán en su sitio', 5000);
  }

  abrirArchivoAndroid() { window.MarkDocsAndroid?.abrirDocumento(); }

  // ---------- Paneles ----------
  createGroup(mode = settings.get('modo', 'edit')) {
    const g = { id: ++this.groupSeq, tabs: [], active: -1, viewTab: null, mode: MODOS.includes(mode) ? mode : 'edit' };
    const el = document.createElement('div');
    el.className = 'group';
    el.dataset.group = g.id;
    el.innerHTML = HTML_PANEL;
    Object.assign(g, {
      el,
      tabsEl: el.querySelector('.tabs'),
      body: el.querySelector('.group-body'),
      previewEl: el.querySelector('.preview'),
      emptyEl: el.querySelector('.empty-box'),
      overlay: el.querySelector('.drop-overlay'),
      editor: createEditor(el.querySelector('.editor-pane'), this.extensions, { wrap: () => this.wrap, numeros: () => this.numeros, plegado: () => this.plegado, plugins: () => this.plugins?.extensiones() ?? [] }),
    });
    el.addEventListener('mousedown', () => this.focusGroup(g), true);
    el.addEventListener('focusin', () => this.focusGroup(g));
    el.querySelectorAll('.mode-switch button').forEach((b) => b.addEventListener('click', () => this.setMode(b.dataset.mode, g)));
    el.querySelector('.g-menu').addEventListener('click', (e) => { e.stopPropagation(); this.groupMenu(g, e.currentTarget); });
    el.querySelector('.g-cycle').addEventListener('click', () => this.cycleGroup(1));
    el.querySelector('.g-atras').addEventListener('click', () => this.navegar(-1, g));
    el.querySelector('.g-adelante').addEventListener('click', () => this.navegar(1, g));
    el.querySelector('.g-titulo').addEventListener('click', (e) => { e.stopPropagation(); this.menuAbiertas(g, e.currentTarget); });
    g.ubic = montarUbicacion(this, g);
    this.bindPreview(g);
    this.bindTabDrop(g);
    this.applyMode(g);
    // En «Ambos», el editor y la lectura se desplazan a la vez (ajuste «desplazarAmbos»).
    enlazarDesplazamiento(g.editor.view, g.previewEl.parentElement, g.previewEl, () => g.mode === 'split' && settings.get('desplazarAmbos', true) && !g.tabs[g.active]?.doc.vista);
    return g;
  }

  focusGroup(g) {
    if (this.group === g) return;
    this.group = g;
    this.groups().forEach((x) => x.el.classList.toggle('is-active', x === g));
    this.explorer.reveal(this.current && !this.current.doc.file ? this.current.doc.path : null);
    this.renderStatusBar();
    this.right.render();
    this.renderCycle();
    this.renderAbiertas();
  }

  onLayout(motivo) {
    const grupos = this.groups();
    const primero = grupos[0];
    const esquina = this.layout.topRight();
    grupos.forEach((g) => {
      g.el.classList.toggle('has-side-btn', g === primero);
      g.el.classList.toggle('has-right-btn', g === esquina);
      g.el.classList.toggle('is-active', g === this.group);
    });
    $('#app').classList.toggle('multi-group', grupos.length > 1);
    this.renderCycle();
    this.renderHints();
    if (motivo) this.saveSession();
  }

  renderCycle() {
    const grupos = this.groups();
    grupos.forEach((g, i) => { g.el.querySelector('.g-cycle').textContent = `${i + 1}/${grupos.length}`; });
  }

  // Divide el panel. Sin pestaña: abre la nota actual también en el panel nuevo (sincronizada).
  splitGroup(g, lado, tab = null) {
    const nuevo = this.createGroup(g.mode);
    this.layout.insert(g, nuevo, lado);
    if (tab) this.moveTab(tab, nuevo, 0);
    else {
      const actual = g.tabs[g.active];
      if (actual && !actual.doc.vista) this.addTab(nuevo, actual.doc, this.docText(actual.doc), { focus: true });
      else { this.focusGroup(nuevo); this.renderGroup(nuevo); }
    }
    return nuevo;
  }

  removeGroup(g) {
    if (!this.layout.remove(g)) return;
    g.editor.view.destroy();
    if (this.group === g) { this.group = null; this.focusGroup(this.groups()[0]); }
    this.renderGroup(this.group);
    this.saveSession();
  }

  cycleGroup(paso) {
    const grupos = this.groups();
    if (grupos.length < 2) return;
    const g = grupos[(grupos.indexOf(this.group) + paso + grupos.length) % grupos.length];
    this.focusGroup(g);
    if (g.mode !== 'read' && this.current) g.editor.view.focus();
  }

  async closeGroup(g = this.group) {
    for (const t of [...g.tabs].reverse()) await this.closeTab(g, g.tabs.indexOf(t), { keepGroup: true });
    if (g.tabs.length) return;
    if (this.groups().length > 1) this.removeGroup(g);
  }

  // Junta todas las pestañas en un único panel.
  mergeGroups() {
    const [primero, ...resto] = this.groups();
    for (const g of resto) for (const t of [...g.tabs]) this.moveTab(t, primero);
  }

  groupMenu(g, anchor) {
    const r = anchor.getBoundingClientRect();
    const items = [];
    const t = g.tabs[g.active];
    if (t && !t.doc.vista) items.push({ label: 'Guardar como…', run: () => this.guardarComo(t) });
    if (t && !t.doc.vista && puedeCompartir()) items.push({ label: 'Compartir…', run: () => this.compartir(t, r.right - 200, r.bottom + 4) });
    items.push({ label: 'Nota suelta nueva', run: () => this.notaSuelta() }, '-');
    items.push(
      { label: 'Dividir a la derecha', run: () => this.splitGroup(g, 'right') },
      { label: 'Dividir abajo', run: () => this.splitGroup(g, 'down') },
    );
    if (this.groups().length > 1) {
      items.push('-');
      items.push({ label: 'Juntar todos los paneles', run: () => this.mergeGroups() });
      items.push({ label: 'Cerrar este panel', run: () => this.closeGroup(g) });
    }
    showMenu(r.right - 200, r.bottom + 4, items);
  }

  // ---------- Bóvedas ----------
  async loadVault(adapter) {
    if (!(await this.confirmarPerdida(await this.flushAll((d) => this.esDeBoveda(d)), 'Cambiar de bóveda'))) return false;
    await this.plugins.detenerTodos();
    this.reproductor?.cerrar();
    this.dropVaultTabs();
    this.vault = new Vault(adapter);
    this.vault.on('change', () => this.explorer.render());
    this.vault.on('rename', (from, to) => this.onRenamed(from, to));
    this.vault.on('delete', (path) => this.onDeleted(path));
    // Mientras se recorre la carpeta (puede tardar en Windows), el explorador dice cuánto lleva.
    const t0 = performance.now();
    $('#vault-name').textContent = adapter.name || '';
    this.explorer.leyendo?.(0);
    adapter.onProgreso = (n) => this.explorer.leyendo?.(n);
    try { await this.vault.refresh(); }
    catch (err) {
      const pista = err.name === 'NotFoundError' ? '. ¿Se ha movido, renombrado o borrado la carpeta? Vuelve a añadirla con «Añadir carpeta como bóveda…»' : '';
      throw new Error(`no se pudo leer la carpeta de la bóveda (${err.name}: ${err.message})${pista}`);
    }
    const omitidas = adapter.omitidas || [];
    if (omitidas.length) notice(`${omitidas.length === 1 ? 'Una carpeta no se ha podido leer y se ha saltado' : `${omitidas.length} carpetas no se han podido leer y se han saltado`}: ${omitidas.slice(0, 3).map((x) => x.path).join(', ')}${omitidas.length > 3 ? '…' : ''}`, 7000);
    adapter.onProgreso = null;
    const t1 = performance.now();
    console.info(`[markdocs] carpeta leída en ${((t1 - t0) / 1000).toFixed(1)} s: ${this.vault.files.length} notas, ${this.vault.attachments.length} adjuntos, ${this.vault.folders.length} carpetas`);
    this.explorer.setVault(this.vault);
    this.startIndex();
    this.renderVaultName();
    await this.migrarConfig(); // antes del perfil y de los plugins: leen de .doctext
    await this.perfil.cargar().catch((err) => console.warn('[markdocs] perfil', err));
    await this.restoreSession();
    this.emit('vault-open', this.vault);
    await this.plugins.iniciar();
  }

  // La configuración de la bóveda se llamaba .folio y luego .markdocs: la primera vez se pasa a .doctext
  // (perfil, plugins, sus datos, la lista de activados y el historial). Si ya existe .doctext no se toca nada.
  async migrarConfig() {
    try {
      if ((await this.vault.listDir('.doctext')).length) return;
      for (const vieja of ['.markdocs', '.folio']) {
        if (!(await this.vault.listDir(vieja)).length) continue;
        await this.vault.adapter.rename(vieja, '.doctext');
        notice(`La configuración de la bóveda (${vieja}) ahora está en .doctext`, 4000);
        return;
      }
    } catch (err) {
      console.warn('[markdocs] no se pudo pasar la configuración a .doctext:', err);
    }
  }

  // Cierra las pestañas de notas de la bóveda; los archivos externos se quedan.
  dropVaultTabs() {
    this.ultimoReemplazo = null;
    for (const g of this.groups()) {
      if (g.viewTab && g.tabs.includes(g.viewTab) && !g.viewTab.doc.vista) g.viewTab.state = g.editor.view.state;
      for (const t of g.tabs) if (t.doc.vista) { this.desmontarVista(t); t.vistaEl?.remove(); }
      g.el.classList.remove('con-vista');
      g.tabs = g.tabs.filter((t) => t.doc.file);
      g.viewTab = null;
      g.active = -1;
    }
    for (const [k, d] of this.docs) if (!d.file) { clearTimeout(d.timer); this.docs.delete(k); }
  }

  startIndex() {
    this.index?.destroy();
    const index = new Index(this.vault);
    this.index = index;
    index.on('adjuntos-quitados', (nota, targets) => { if (this.index === index) this.revisarAdjuntosHuerfanos(nota, targets); });
    let t;
    index.on('progress', (hechas, total) => { if (this.index === index) $('#st-index').textContent = hechas < total ? `Indexando ${hechas}/${total}` : ''; });
    // En escritorio se anota en registro.txt cómo va el indexado y si se atasca (cada 10 s, hasta que termine).
    if (this.vault.adapter.kind === 'tauri') {
      registrarEscritorio(`indexado: empieza (${this.vault.files.length} archivos) en ${this.vault.adapter.raiz}`);
      let antes = -1;
      const vigia = setInterval(() => {
        if (this.index !== index || index.ready) { clearInterval(vigia); if (index.ready) registrarEscritorio(`indexado: terminado (${index.notes.size} notas${index.fallos?.length ? `; fallos: ${index.fallos.join(' | ')}` : ''})`); return; }
        registrarEscritorio(`indexado: ${index.hechas}/${index.total}${index.hechas === antes ? ' SIN AVANCE' : ''}; leyendo: ${[...index.enVuelo].slice(0, 6).join(' | ')}`);
        antes = index.hechas;
      }, 10000);
    }
    index.on('update', () => {
      if (this.index !== index) return;
      clearTimeout(t);
      t = setTimeout(() => { this.right.render(); this.search.run(); }, 150);
    });
    index.build();
  }

  async closeVault() {
    if (!(await this.confirmarPerdida(await this.flushAll((d) => this.esDeBoveda(d)), 'Cerrar la bóveda'))) return false;
    await this.plugins.detenerTodos();
    this.emit('plugins-change');
    this.reproductor?.cerrar();
    this.dropVaultTabs();
    this.index?.destroy();
    this.index = null;
    this.vault = null;
    this.explorer.setVault(null);
    this.renderVaultName();
    // En Android no hay «sin bóveda»: se vuelve a la lista de archivos de la app (si no, nada se podría abrir).
    if (AndroidAdapter.supported()) { await this.loadVault(new AndroidAdapter()); return true; }
    await this.perfil.cargar().catch((err) => console.warn('[markdocs] perfil', err));
    await this.plugins.iniciar(); // sin bóveda: los plugins de serie que funcionan sin ella (el contador)
    for (const g of [...this.groups()]) {
      if (!g.tabs.length && this.groups().length > 1) this.removeGroup(g);
      else if (g.tabs.length) this.activate(g, 0, { focus: false });
      else this.clearGroup(g);
    }
    this.saveSession();
  }

  sessionKey() { return `sesion:${this.vault.kind}:${this.vault.name}`; }

  saveSession() {
    if (!this.vault || this.restoring || !this.layout.root) return;
    const datos = this.layout.serialize((g) => {
      const notas = g.tabs.filter((t) => !t.doc.file);
      return { tabs: notas.map((t) => (t.doc.vista ? `@vista:${t.doc.vista}` : t.doc.path)), active: Math.max(0, notas.indexOf(g.tabs[g.active])), mode: g.mode };
    });
    settings.set(this.sessionKey(), { layout: datos, group: this.groups().indexOf(this.group) });
  }

  // Reconstruye los paneles y pestañas de la última sesión de esta bóveda.
  async restoreSession() {
    const sesion = settings.get(this.sessionKey(), null);
    let datos = sesion?.layout;
    if (!datos && sesion?.tabs) datos = { g: { tabs: sesion.tabs, active: sesion.active } }; // sesión antigua
    if (!datos && this.vault.kind === 'memory') datos = { g: { tabs: ['Bienvenida.md'], active: 0 } };
    const externos = this.allTabs().filter((t) => t.doc.file);
    const viejos = this.groups();
    this.restoring = true;
    const nuevos = [];
    const raiz = deserializeLayout(datos, (d) => {
      const tabs = (d.tabs || []).filter((p) => p.startsWith('@vista:') || this.vault.editable(p));
      if (!tabs.length && nuevos.length) return null;
      const g = this.createGroup(d.mode || settings.get('modo', 'edit'));
      nuevos.push({ g, tabs, active: d.active || 0 });
      return g;
    }) || (() => { const g = this.createGroup(); nuevos.push({ g, tabs: [], active: 0 }); return { type: 'group', group: g }; })();
    this.layout.setRoot(raiz);
    viejos.forEach((g) => g.editor.view.destroy());
    this.group = null;
    for (const { g, tabs } of nuevos) {
      for (const p of tabs) {
        if (p.startsWith('@vista:')) { g.tabs.push({ doc: this.vistaDoc(p.slice(7)), group: g, state: null }); continue; }
        const doc = this.getDoc({ path: p });
        let texto = this.docText(doc);
        if (texto === null) { try { texto = await this.vault.read(p); doc.disco = texto; } catch { continue; } }
        g.tabs.push({ doc, group: g, state: g.editor.makeState(texto, this.lenguajeDoc(doc)) });
      }
    }
    // Los archivos externos que seguían abiertos pasan al primer panel.
    const primero = nuevos[0].g;
    for (const t of externos) { t.group = primero; primero.tabs.push(t); }
    this.restoring = false;
    const activoIdx = Math.min(Math.max(0, sesion?.group ?? 0), nuevos.length - 1);
    for (const [i, { g, active }] of nuevos.entries()) {
      if (g.tabs.length) this.activate(g, Math.min(active, g.tabs.length - 1), { focus: false });
      else this.clearGroup(g);
      if (i === activoIdx) this.focusGroup(g);
    }
    if (!this.group) this.focusGroup(primero);
    // Paneles que quedaron vacíos (sus notas ya no existen) sobran si hay más.
    for (const { g } of nuevos) if (!g.tabs.length && this.groups().length > 1) this.removeGroup(g);
    this.onLayout();
    this.render();
    this.saveSession();
  }

  // Bóvedas conocidas: rutas en el .exe, carpetas con permiso en el navegador.
  async listaBovedas() {
    if (AndroidAdapter.supported()) {
      return [
        { id: 'android:app', name: 'Notas de la app', detalle: 'Dentro de la app (ningún explorador de archivos llega aquí)', fija: true, abrir: () => this.abrirBovedaAndroid('') },
        ...AndroidAdapter.carpetas().map((r) => ({ id: `android:${r}`, name: basename(r) || r, detalle: r, abrir: () => this.abrirBovedaAndroid(r), quitar: () => AndroidAdapter.quitarCarpeta(r) })),
      ];
    }
    if (TauriAdapter.supported()) {
      return TauriAdapter.recientes().map((r) => ({ id: `tauri:${r}`, name: r.split(/[\\/]/).filter(Boolean).pop() || r, detalle: r, abrir: () => this.abrirBovedaEscritorio(r) }));
    }
    const recs = BrowserAdapter.supported() ? await listVaults() : [];
    return recs.map((rec) => ({ id: rec.id, name: rec.name, rec, abrir: () => this.openVaultRecord(rec) }));
  }

  async abrirBovedaEscritorio(raiz) {
    try { await this.loadVault(await TauriAdapter.abrir(raiz)); }
    catch (err) { console.error('[markdocs] abrir bóveda:', err); notice(`No se pudo abrir: ${err.message}`, 8000); }
  }

  async addVault() {
    if (AndroidAdapter.supported()) { await this.anadirBovedaAndroid(); return; }
    if (TauriAdapter.supported()) {
      try { await this.loadVault(await TauriAdapter.pick()); }
      catch (err) { if (err.name !== 'AbortError') { console.error('[markdocs] abrir bóveda:', err); notice(`No se pudo abrir la carpeta: ${err.message}`, 8000); } }
      return;
    }
    if (!BrowserAdapter.supported()) {
      notice('Este navegador no permite abrir carpetas. Usa Vivaldi, Chrome o Edge (o la futura app de escritorio).', 5000);
      return;
    }
    try { await this.loadVault(await BrowserAdapter.pick()); }
    catch (err) { if (err.name !== 'AbortError') { console.error('[markdocs] abrir bóveda:', err); notice(`No se pudo abrir la carpeta: ${err.message}`, 8000); } }
  }

  // ---------- Android: bóvedas en carpetas del móvil (como Markor) ----------
  // Hace falta el permiso «Acceso a todos los archivos». Los archivos de fuera de la bóveda se siguen abriendo igual.
  async permisoArchivosAndroid() {
    if (AndroidAdapter.permiso()) return true;
    const si = await confirmBox('Para usar una carpeta del móvil como bóveda, DOCText necesita el permiso «Acceso a todos los archivos». Se abrirán los ajustes de Android: actívalo y vuelve a la app.', { aceptar: 'Ir a los ajustes' });
    if (!si) return false;
    const ok = await AndroidAdapter.pedirPermiso();
    if (!ok) notice('Sin ese permiso no se puede usar una carpeta como bóveda. Las notas de la app y los archivos sueltos siguen funcionando.', 7000);
    return ok;
  }

  // Elegir una carpeta del móvil (o usar `ruta`) y abrirla como bóveda.
  async anadirBovedaAndroid(ruta = null) {
    if (!(await this.permisoArchivosAndroid())) return;
    if (!ruta) {
      const r = await AndroidAdapter.elegirCarpeta();
      if (!r?.ok) { if (r?.error && r.error !== 'cancelado') notice(r.error, 7000); return; }
      ruta = r.ruta;
    }
    await this.abrirBovedaAndroid(ruta, { nueva: true });
  }

  async abrirBovedaAndroid(ruta, { nueva = false } = {}) {
    if (ruta && !AndroidAdapter.permiso() && !(await this.permisoArchivosAndroid())) return;
    // Se guarda lo pendiente de la bóveda actual antes de cambiar.
    if (!(await this.confirmarPerdida(await this.flushAll((d) => this.esDeBoveda(d)), 'Cambiar de bóveda'))) return;
    let ad;
    try { ad = new AndroidAdapter(ruta, { estricto: true }); }
    catch (err) { notice(`No se pudo abrir «${ruta}»: ${err.message}`, 8000); return; }
    if (ruta) AndroidAdapter.anadirCarpeta(ruta);
    AndroidAdapter.fijarActiva(ruta);
    if ((await this.loadVault(ad)) === false) return;
    if (ruta && nueva) await this.ofrecerCopiaAndroid(ruta);
  }

  // Notas que había dentro de la app: se ofrece copiarlas a la carpeta nueva (sin sobrescribir nada).
  async ofrecerCopiaAndroid(ruta) {
    const n = AndroidAdapter.notasEnApp();
    if (!n) return;
    const si = await confirmBox(`Dentro de la app hay ${n === 1 ? '1 archivo guardado' : `${n} archivos guardados`}. ¿Copiarlos a «${basename(ruta)}»? No se sobrescribe nada y los de la app se quedan donde están.`, { aceptar: 'Copiar' });
    if (!si) return;
    try {
      const copiados = AndroidAdapter.copiarAppA(ruta);
      await this.vault?.refresh();
      notice(copiados ? `Copiados ${copiados} archivos a «${basename(ruta)}»` : 'No había nada nuevo que copiar', 4000);
    } catch (err) { notice(`No se pudieron copiar: ${err.message}`, 7000); }
  }

  // La primera vez: proponer una carpeta del móvil para las notas (Documentos/DOCText u otra).
  ofrecerCarpetaAndroid() {
    if (AndroidAdapter.carpetaActiva() || settings.get('androidCarpetaOfrecida', false)) return;
    settings.set('androidCarpetaOfrecida', true);
    const defecto = AndroidAdapter.carpetaPorDefecto();
    setTimeout(async () => {
      const si = await confirmBox('¿Quieres guardar tus notas en una carpeta del móvil, como hace Markor? Así las ves con cualquier explorador de archivos y puedes sincronizarlas. Los archivos de fuera de esa carpeta se siguen abriendo igual.', { aceptar: 'Elegir carpeta' });
      if (!si) { notice('Puedes hacerlo cuando quieras desde el nombre de la bóveda → «Añadir carpeta como bóveda…».', 6000); return; }
      openSwitcher({
        placeholder: 'Carpeta para tus notas',
        items: () => [
          ...(defecto ? [{ label: 'Documentos/DOCText', detail: 'recomendada', run: () => this.anadirBovedaAndroid(defecto) }] : []),
          { label: 'Elegir otra carpeta…', run: () => this.anadirBovedaAndroid() },
        ],
      });
    }, 600);
  }

  async openVaultRecord(rec) {
    try { await this.loadVault(await BrowserAdapter.open(rec)); }
    catch (err) { console.error('[markdocs] abrir bóveda:', err); notice(`No se pudo abrir «${rec.name}»: ${err.message}`, 8000); }
  }

  async vaultMenu(anchor) {
    const r = anchor.getBoundingClientRect();
    const bovedas = await this.listaBovedas();
    const activa = this.vault?.adapter;
    const items = bovedas.map((b) => ({ label: b.name, checked: activa?.id === b.id, run: () => activa?.id !== b.id && b.abrir() }));
    items.push({ label: 'Demostración', checked: activa?.kind === 'memory', run: () => activa?.kind !== 'memory' && this.commands.run('demo') });
    items.push('-');
    items.push({ label: 'Añadir carpeta como bóveda…', run: () => this.addVault() });
    if (AndroidAdapter.supported()) {
      items.push({ label: 'Abrir archivo (OneDrive, descargas…)…', run: () => this.abrirArchivoAndroid() });
      if (activa instanceof AndroidAdapter && !activa.carpeta) items.push({ label: 'Mostrar las notas guardadas en la app', checked: AndroidAdapter.internasVisibles(), run: () => this.commands.run('android-notas-app') });
    }
    else items.push({ label: 'Abrir archivo externo…', run: () => this.openExternal() });
    items.push({ label: 'Nota suelta nueva', run: () => this.notaSuelta() });
    if (this.vault && !(this.vault.adapter instanceof AndroidAdapter)) items.push({ label: 'Cerrar la bóveda', run: () => this.closeVault() });
    items.push('-');
    items.push({ label: 'Gestionar bóvedas…', run: () => openSettings(this, 'bovedas') });
    showMenu(r.left, r.bottom + 4, items);
  }

  async switchVault() {
    const bovedas = await this.listaBovedas();
    const opciones = [
      ...bovedas.map((b) => ({ label: b.name, detail: this.vault?.adapter.id === b.id ? 'abierta' : b.detalle || '', run: () => b.abrir() })),
      { label: 'Demostración', detail: 'en memoria', run: () => this.commands.run('demo') },
      { label: 'Añadir carpeta como bóveda…', run: () => this.addVault() },
    ];
    openSwitcher({
      placeholder: 'Cambiar a la bóveda…',
      items: (q) => opciones.map((o) => ({ o, s: fuzzyScore(q, o.label) })).filter((x) => x.s >= 0).sort((a, b) => (q ? b.s - a.s : 0)).map((x) => x.o),
    });
  }

  // ---------- Documentos ----------
  getDoc({ path, file }) {
    const key = file ? `ext:${file.id}` : `vault:${path}`;
    let d = this.docs.get(key);
    if (!d) { d = { key, path: path || null, file: file || null, dirty: false, timer: null }; this.docs.set(key, d); }
    return d;
  }

  docTitle(doc) { return doc.vista ? (this.defVista(doc.vista)?.title || 'Vista') : doc.file ? stem(doc.file.name) : stem(doc.path); }

  // Definición de una vista: las de plugin están registradas; las de adjuntos («adjunto:ruta») son del propio DOCText.
  defVista(id) {
    if (!id.startsWith('adjunto:')) return this.vistas.get(id);
    this._visores ||= new Map();
    if (!this._visores.has(id)) this._visores.set(id, { ...vistaAdjunto(this.vault, id.slice(8), { editarTexto: (p) => this.editarComoTexto(p) }), render: null });
    const d = this._visores.get(id);
    d.render = (el) => vistaAdjunto(this.vault, id.slice(8), { editarTexto: (p) => this.editarComoTexto(p) }).render(el);
    return d;
  }

  // Abre un adjunto (imagen, audio, vídeo, PDF) en una pestaña propia.
  openAdjunto(ruta, { split = null, group = this.group } = {}) {
    if (!this.vault || !ruta) return null;
    const id = `adjunto:${ruta}`;
    for (const g of this.groups()) {
      const i = g.tabs.findIndex((t) => t.doc.vista === id);
      if (i >= 0 && !split) { this.focusGroup(g); this.activate(g, i); return g.tabs[i]; }
    }
    const doc = this.vistaDoc(id);
    if (split) {
      const g = this.createGroup(group.mode);
      this.layout.insert(group, g, split);
      return this.addTab(g, doc, '');
    }
    return this.addTab(group, doc, '', { at: group.tabs.length });
  }

  // ---------- Vistas de plugin en el área central ----------
  // Una vista es una pestaña más (se mueve, se divide, se recuerda en la sesión), pero en lugar del editor
  // muestra lo que pinta el plugin. Cada pestaña tiene su propio contenedor, que se conserva al cambiar de pestaña.
  vistaDoc(id) {
    const key = `vista:${id}`;
    let d = this.docs.get(key);
    if (!d) { d = { key, vista: id, path: null, file: null, dirty: false, timer: null }; this.docs.set(key, d); }
    return d;
  }

  // Abre la vista (o la trae al frente si ya está abierta). opts: { split: 'right'|'down', group }
  openVista(id, { split = null, group = this.group } = {}) {
    if (!this.defVista(id)) { notice('Esa vista no está disponible: ¿está activo su plugin?'); return null; }
    for (const g of this.groups()) {
      const i = g.tabs.findIndex((t) => t.doc.vista === id);
      if (i >= 0 && !split) { this.activate(g, i); return g.tabs[i]; }
    }
    const doc = this.vistaDoc(id);
    if (split) {
      const g = this.createGroup(group.mode);
      this.layout.insert(group, g, split);
      return this.addTab(g, doc, '');
    }
    return this.addTab(group, doc, '', { at: group.tabs.length });
  }

  // Monta (o enseña) el contenedor de la vista de una pestaña.
  mostrarVista(g, tab) {
    const pane = g.el.querySelector('.view-pane');
    for (const el of pane.children) el.hidden = el !== tab.vistaEl;
    if (tab.vistaEl && tab.vistaMontada === this.defVista(tab.doc.vista)) { tab.vistaInst?.mostrar?.(); return; }
    this.desmontarVista(tab);
    const el = tab.vistaEl || document.createElement('div');
    el.className = 'vista-host';
    el.hidden = false;
    if (!el.isConnected) pane.appendChild(el);
    tab.vistaEl = el;
    const def = this.defVista(tab.doc.vista);
    tab.vistaMontada = def || null;
    if (!def) {
      el.innerHTML = '<div class="vista-falta"><p>El plugin de esta vista no está activo.</p><button class="btn small">Cerrar la pestaña</button></div>';
      el.querySelector('button').onclick = () => this.closeTab(tab.group, tab.group.tabs.indexOf(tab));
      return;
    }
    try {
      const r = def.render(el, { vault: this.vault?.name ?? null, cerrar: () => this.closeTab(tab.group, tab.group.tabs.indexOf(tab)) });
      tab.vistaInst = typeof r === 'function' ? { destruir: r } : r || null;
    } catch (err) {
      console.error(`[folio] vista ${def.id}`, err);
      el.textContent = `Error del plugin: ${err.message}`;
      el.classList.add('plugin-error');
    }
  }

  desmontarVista(tab) {
    if (!tab.vistaMontada && !tab.vistaInst) return;
    try { tab.vistaInst?.destruir?.(); } catch (err) { console.error('[folio] vista', err); }
    tab.vistaInst = null;
    tab.vistaMontada = null;
    tab.vistaEl?.replaceChildren();
  }

  // Un plugin registra o retira vistas: las pestañas abiertas se vuelven a montar.
  actualizarVistas() {
    this.vistas = new Map(this.plugins.registros('vistasCentro').map((v) => [v.id, v]));
    for (const g of this.groups()) {
      for (const t of g.tabs) {
        if (!t.doc.vista) continue;
        if (t.vistaMontada && t.vistaMontada !== this.defVista(t.doc.vista)) this.desmontarVista(t);
      }
      const t = g.tabs[g.active];
      if (t?.doc.vista) this.mostrarVista(g, t);
      this.renderTabs(g);
    }
  }

  // Si ninguna pestaña usa ya el doc, se guarda y se olvida.
  async releaseDoc(doc) {
    if (this.tabsOf(doc).length) return;
    clearTimeout(doc.timer);
    this.docs.delete(doc.key);
  }

  // ---------- Archivos externos ----------
  async openExternal() {
    try { for (const f of await ExternalFile.pick()) await this.openFile(f); }
    catch (err) { notice(`No se pudo abrir el archivo: ${err.message}`, 4000); }
  }

  async openRecent(rec) {
    try {
      if (!(await ensurePermission(rec.handle))) throw new Error('No se concedió permiso');
      await this.openFile(await ExternalFile.fromHandle(rec.handle));
    } catch (err) { notice(`No se pudo abrir «${rec.name}»: ${err.message}`, 4000); }
  }

  async openFile(ext, g = this.group) {
    if (ext.handle && this.vault?.adapter.pathOf) {
      const p = await this.vault.adapter.pathOf(ext.handle);
      if (p && this.vault.editable(p)) { await this.open(p, { newTab: true, group: g }); return; }
    }
    for (const d of this.docs.values()) {
      if (d.file && await d.file.isSame(ext)) {
        const i = g.tabs.findIndex((t) => t.doc === d);
        this._abierta = true;
        try { if (i >= 0) this.activate(g, i); else this.addTab(g, d, this.docText(d), { focus: true }); } finally { this._abierta = false; }
        return;
      }
    }
    let texto;
    try { texto = await ext.read(); }
    catch (err) { notice(`No se pudo leer «${ext.name}»: ${err.message}`, 4000); return; }
    this._abierta = true; // se abrió a propósito: los plugins (la Agenda…) pueden mostrar su vista
    const doc = this.getDoc({ file: ext });
    if (this.vigilable(doc)) doc.disco = texto; // así se nota si otro programa lo cambia mientras está abierto
    try { this.addTab(g, doc, texto, { focus: true }); } finally { this._abierta = false; }
    if (ext.readonly) notice('Este navegador abre el archivo en solo lectura: Ctrl+S descarga una copia.', 4500);
  }

  // ---------- Notas sueltas (borradores) ----------
  // Con bóveda: una nota nueva donde digan los ajustes (por defecto, la raíz de la bóveda). Si se cierra vacía, se borra.
  // Sin bóveda: un borrador guardado aquí (navegador, o junto al .exe) hasta que se use «Guardar como…».
  async notaSuelta() {
    if (this.vault) {
      const path = await this.vault.createNote(this.carpetaNotasNuevas(), 'Sin título', '');
      (this.notasNuevas ||= new Set()).add(path);
      await this.open(path, { newTab: true });
      if (this.group.mode === 'read') this.setMode('edit');
      requestAnimationFrame(() => this.editor.view.focus());
      return;
    }
    try {
      const b = await nuevoBorrador();
      this.addTab(this.group, this.getDoc({ file: b }), '', { focus: true });
      if (this.group.mode === 'read') this.setMode('edit');
      requestAnimationFrame(() => this.editor.view.focus());
    } catch (err) { notice(`No se pudo crear la nota: ${err.message}`, 5000); }
  }

  esBorrador(doc) {
    return !!doc?.file?.borrador || (!!doc && !doc.file && !doc.vista && (!!doc.path?.startsWith(`${CARPETA_BORRADORES}/`) || !!this.notasNuevas?.has(doc.path)));
  }

  async abrirBorrador(reg) { await this.openFile(abrirBorrador(reg)); }

  async elegirBorrador() {
    const lista = await listaBorradores();
    if (!lista.length) { notice(this.vault ? 'No hay notas sueltas guardadas fuera de la bóveda (las notas nuevas de la bóveda están en la propia bóveda)' : 'No hay notas sueltas', 3500); return; }
    const fecha = (b) => (b.fecha ? new Date(b.fecha).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }) : '');
    openSwitcher({
      placeholder: 'Nota suelta…',
      items: (q) => lista.filter((b) => fuzzyScore(q, b.nombre) >= 0).map((b) => ({ label: b.nombre, detail: b.vacio ? 'vacía' : fecha(b), run: () => this.abrirBorrador(b) })),
    });
  }

  // Guarda la nota activa como un archivo donde se elija. Una nota suelta se convierte en ese archivo
  // (el borrador desaparece); cualquier otra nota se copia y se abre la copia.
  // Compartir la nota con otra app (Android): su texto, o una copia como archivo. Va lo que se ve, aunque no esté guardado.
  compartir(tab = this.current, x = innerWidth / 2 - 100, y = innerHeight / 3) {
    if (!tab || tab.doc.vista) return;
    const doc = tab.doc;
    const texto = this.docText(doc) ?? '';
    if (!texto.trim()) { notice('La nota está vacía: no hay nada que compartir.', 3000); return; }
    const sinTitulo = /^Sin título( \d+)?$/.test(this.docTitle(doc));
    const nombre = sinTitulo ? nombreSugerido(texto) : doc.file ? doc.file.name : basename(doc.path);
    const enviar = (f) => {
      window.markdocsCompartirFallo = () => notice('No se pudo abrir el panel de compartir.', 4000);
      try { const r = f(); if (!r.ok) throw new Error(r.error); } catch (err) { notice(`No se pudo compartir: ${err.message}`, 5000); }
    };
    showMenu(x, y, [
      { label: 'Como texto', run: () => {
        if (texto.length > TOPE_TEXTO_COMPARTIR) { notice('La nota es demasiado larga para compartirla como texto. Compártela como archivo.', 5000); return; }
        enviar(() => compartirTexto(stem(nombre), texto));
      } },
      { label: `Como archivo .${nombre.split('.').pop()}`, run: () => enviar(() => compartirArchivo(nombre, texto)) },
    ]);
  }

  async guardarComo(tab = this.current) {
    if (!tab || tab.doc.vista) return;
    const doc = tab.doc;
    await this.flush(doc);
    const texto = this.docText(doc) ?? '';
    const titulo = this.docTitle(doc);
    const nombre = /^Sin título( \d+)?$/.test(titulo) ? nombreSugerido(texto) : `${titulo}.md`;
    const bytes = new TextEncoder().encode(texto);
    let destino;
    try {
      if (AndroidAdapter.supported()) {
        const r = await guardarComoNativo(nombre, 'text/markdown', bytes);
        if (!r.ok) { if (r.error !== 'cancelado') notice(`No se pudo guardar: ${r.error}`, 5000); return; }
        if (!r.uri) { notice(`Guardado: ${r.datos}`, 3000); return; }
        if (this.esBorrador(doc)) await this.retirarBorrador(tab);
        await this.abrirNativo({ uri: r.uri, nombre: r.datos, escritura: r.escritura !== false });
        notice(`Guardado: ${r.datos}`, 3000);
        return;
      }
      if (TauriAdapter.supported()) {
        const r = await guardarComoEscritorio(nombre, bytes);
        if (!r.ok) return;
        destino = new ArchivoEscritorio(r.ruta);
      } else if (ExternalFile.supported()) {
        let handle;
        try { handle = await window.showSaveFilePicker({ id: 'folio-guardar', suggestedName: nombre, types: ExternalFile.TIPOS }); }
        catch (err) { if (err.name === 'AbortError') return; throw err; }
        destino = await ExternalFile.fromHandle(handle);
        await destino.write(texto);
      } else {
        // Sin acceso a archivos (Firefox): se descarga una copia y el borrador sigue aquí.
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([texto], { type: 'text/markdown' })), download: nombre });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        notice('Se ha descargado una copia. Este navegador no deja guardar en una carpeta: la nota sigue aquí.', 5000);
        return;
      }
    } catch (err) { notice(`No se pudo guardar: ${err.message}`, 5000); return; }
    const g = tab.group;
    const cursor = this.tabState(tab).selection.main.head;
    if (g.tabs.includes(tab)) this.activate(g, g.tabs.indexOf(tab), { focus: false });
    // El cursor sigue donde estaba, ya en el archivo guardado.
    const ponerCursor = () => { const v = this.editor.view; if (this.current) v.dispatch({ selection: { anchor: Math.min(cursor, v.state.doc.length) }, scrollIntoView: true }); };
    // Si se ha guardado dentro de la bóveda abierta, se abre como nota de la bóveda.
    const raiz = this.vault?.adapter.raiz;
    if (destino instanceof ArchivoEscritorio && raiz) {
      const norm = (x) => x.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
      if (norm(destino.ruta).startsWith(`${norm(raiz)}/`)) {
        await this.vault.refresh();
        const rel = destino.ruta.replace(/\\/g, '/').slice(norm(raiz).length + 1);
        if (this.vault.files.includes(rel)) { if (this.esBorrador(doc)) await this.retirarBorrador(tab); await this.open(rel, { newTab: true, group: g }); ponerCursor(); notice(`Guardado: ${rel}`, 3000); return; }
      }
    }
    await this.openFile(destino, g);
    if (this.esBorrador(doc)) await this.retirarBorrador(tab);
    else if (this.vault && destino.handle) await this.vault.refresh();
    ponerCursor();
    notice(`Guardado: ${destino.name}`, 3000);
  }

  // Cierra la pestaña de una nota suelta (sin guardar nada más) y borra el borrador.
  async retirarBorrador(tab) {
    const doc = tab.doc;
    doc.dirty = false;
    clearTimeout(doc.timer);
    for (const t of this.tabsOf(doc)) if (t.group.tabs.includes(t)) await this.closeTab(t.group, t.group.tabs.indexOf(t), { borrar: false });
    try {
      if (doc.file?.borrador) await doc.file.borrar();
      else if (this.vault?.files.includes(doc.path)) await this.vault.remove(doc.path);
    } catch (err) { console.warn('[markdocs] no se pudo borrar el borrador', err); }
  }

  // ---------- Pestañas ----------
  addTab(g, doc, texto, { at = g.active + 1, focus = true } = {}) {
    const tab = { doc, group: g, state: g.editor.makeState(texto ?? '', this.lenguajeDoc(doc)) };
    g.tabs.splice(at, 0, tab);
    this.activate(g, g.tabs.indexOf(tab), { focus });
    return tab;
  }

  // Duplica la pestaña (en el mismo panel, a su derecha): misma nota, mismo texto sincronizado, con su propio cursor y
  // su propia posición. Sirve para trabajar a la vez en dos partes de un archivo.
  duplicarPestana(g = this.group, i = g?.active) {
    const t = g?.tabs[i];
    if (!t || t.doc.vista) { notice('Esta pestaña no se puede duplicar', 2000); return; }
    const linea = this.puntoVisible(g) ?? t.linea;
    const copia = { doc: t.doc, group: g, state: this.tabState(t), linea };
    if (t.hist) copia.hist = { atras: [...t.hist.atras], adelante: [...t.hist.adelante] };
    g.tabs.splice(i + 1, 0, copia);
    this.activate(g, g.tabs.indexOf(copia));
    if (linea != null) this.irAPunto(g, linea, 'read', { sinCursor: true });
    notice('Pestaña duplicada: cada una tiene su cursor y su posición; los cambios se ven en las dos', 3000);
  }

  menuPestana(e, g, t) {
    e.preventDefault();
    const i = g.tabs.indexOf(t);
    const items = [];
    if (!t.doc.vista) {
      items.push({ label: 'Duplicar pestaña', run: () => this.duplicarPestana(g, g.tabs.indexOf(t)) });
      if (!t.doc.file && t.doc.path) items.push({ label: 'Historial de versiones', run: () => abrirHistorial(this, t.doc.path) });
      items.push({ label: 'Abrir también en un panel a la derecha', run: () => { this.activate(g, g.tabs.indexOf(t)); this.splitGroup(g, 'right'); } });
      // Lo que ofrece el plugin Exportar (si está activado): Word, PDF y HTML de esta nota.
      const exp = [['exportar:docx', 'Exportar a Word (.docx)'], ['exportar:pdf', 'Exportar a PDF'], ['exportar:html', 'Exportar a HTML']].filter(([id]) => this.commands.get(id));
      if (exp.length) { items.push('-'); exp.forEach(([id, label]) => items.push({ label, run: () => { this.activate(g, g.tabs.indexOf(t)); this.commands.run(id); } })); }
      items.push('-');
    }
    items.push({ label: 'Cerrar pestaña', run: () => this.closeTab(g, g.tabs.indexOf(t)) });
    if (g.tabs.length > 1) {
      items.push({ label: 'Cerrar las demás', run: () => this.cerrarVarias(g, g.tabs.filter((x) => x !== t)) });
      const j = g.tabs.indexOf(t);
      if (j < g.tabs.length - 1) items.push({ label: 'Cerrar las de la derecha', run: () => this.cerrarVarias(g, g.tabs.slice(g.tabs.indexOf(t) + 1)) });
      if (g.tabs.some((x) => !x.doc.dirty && !x.doc.conflicto)) items.push({ label: 'Cerrar las guardadas', run: () => this.cerrarVarias(g, g.tabs.filter((x) => !x.doc.dirty && !x.doc.conflicto)) });
    }
    if (this.cerradas?.length) items.push({ label: 'Reabrir la última cerrada', run: () => this.reabrirCerrada() });
    showMenu(e.clientX, e.clientY, items);
  }

  async open(path, { newTab = false, silent = false, group = this.group, historial = true, aqui = false } = {}) {
    const suelto = this.docSuelto(path);
    if (suelto) { // archivo suelto (sin bóveda): ya está abierto en una pestaña; se muestra
      const t = this.tabsOf(suelto)[0];
      if (t) { this._abierta = true; try { this.activate(t.group, t.group.tabs.indexOf(t)); } finally { this._abierta = false; } }
      return;
    }
    if (!this.vault?.editable(path)) { notice(`No existe «${path}»`); return; }
    const g = group;
    const ya = aqui ? -1 : g.tabs.findIndex((t) => !t.doc.file && t.doc.path === path);
    if (ya >= 0) { if (!silent) { this._abierta = true; try { this.activate(g, ya); } finally { this._abierta = false; } } return; }
    const doc = this.getDoc({ path });
    let texto = this.docText(doc);
    if (texto === null) {
      try { texto = await this.vault.read(path); doc.disco = texto; }
      catch (err) { this.releaseDoc(doc); notice(`No se pudo leer: ${err.message}`, 4000); return; }
    }
    const actual = g.tabs[g.active];
    this._abierta = true;
    try {
    if (newTab || !actual || actual.doc.file || actual.doc.vista) this.addTab(g, doc, texto);
    else {
      // Sustituye la pestaña actual (como Obsidian). Antes se guarda lo pendiente.
      const r = await this.flush(actual.doc);
      if (!r.ok && r.motivo !== 'solo-lectura' && this.tabsOf(actual.doc).length === 1) {
        // No se guardó: en vez de sustituirla (y perder su texto), la nota nueva se abre en otra pestaña.
        this.addTab(g, doc, texto);
        notice(`«${this.docTitle(actual.doc)}» no se ha podido guardar: sigue abierta en su pestaña y «${stem(path)}» se abre en otra`, 5000);
        return;
      }
      // Cada pestaña recuerda las notas por las que ha pasado (Atrás / Adelante, como Obsidian).
      const hist = actual.hist || { atras: [], adelante: [] };
      if (historial && actual.doc.path !== path) {
        hist.atras.push(this.marcaHistorial(g, actual));
        if (hist.atras.length > 100) hist.atras.shift();
        hist.adelante = [];
      }
      const tab = { doc, group: g, state: g.editor.makeState(texto, this.lenguajeDoc(doc)), hist };
      g.tabs[g.active] = tab;
      this.activate(g, g.active);
      this.releaseDoc(actual.doc);
    }
    } finally { this._abierta = false; }
    this.closeSidebarOnMobile();
  }

  // Dónde está la nota en esa pestaña: ruta, línea visible arriba y cursor.
  marcaHistorial(g, t) {
    const enVista = g.viewTab === t;
    const estado = enVista ? g.editor.view.state : t.state;
    return { path: t.doc.path, linea: enVista ? this.puntoVisible(g) ?? 0 : 0, cursor: estado?.selection.main.anchor ?? 0 };
  }

  // Atrás (-1) o adelante (1) en el historial de la pestaña activa del panel.
  async navegar(paso, g = this.group) {
    const t = g?.tabs[g.active];
    const hist = t?.hist;
    const pila = paso < 0 ? hist?.atras : hist?.adelante;
    while (pila?.length) {
      const m = pila.pop();
      if (!this.vault?.editable(m.path)) continue; // la nota ya no existe
      (paso < 0 ? hist.adelante : hist.atras).push(this.marcaHistorial(g, t));
      await this.open(m.path, { group: g, historial: false, aqui: true });
      const nueva = g.tabs[g.active];
      if (nueva) nueva.hist = hist;
      const view = g.editor.view;
      view.dispatch({ selection: { anchor: Math.min(m.cursor, view.state.doc.length) } });
      this.irAPunto(g, m.linea, 'read', { sinCursor: true });
      this.renderTabs(g);
      return;
    }
    notice(paso < 0 ? 'No hay ninguna nota anterior en esta pestaña' : 'No hay ninguna nota siguiente en esta pestaña', 2000);
  }

  // Muestra la pestaña i del panel g. focus: el panel pasa a ser el activo.
  activate(g, i, { focus = true } = {}) {
    if (i < 0 || i >= g.tabs.length) return;
    if (g.viewTab && g.tabs.includes(g.viewTab) && !g.viewTab.doc.vista) g.viewTab.state = g.editor.view.state;
    const tabPrevia = g.viewTab && g.tabs.includes(g.viewTab) ? g.viewTab : null;
    // Cada pestaña recuerda por dónde iba: así dos pestañas de la misma nota sirven para trabajar en dos sitios a la vez.
    if (tabPrevia && !tabPrevia.doc.vista) { const l = this.puntoVisible(g); if (l != null) tabPrevia.linea = l; }
    g.active = i;
    const tab = g.tabs[i];
    if (tabPrevia && tabPrevia !== tab) g.previa = tabPrevia;
    const vista = !!tab.doc.vista;
    g.el.classList.toggle('con-vista', vista);
    if (vista) this.mostrarVista(g, tab);
    else g.editor.view.setState(tab.state);
    g.viewTab = tab;
    if (!vista && tab.linea != null && tab !== tabPrevia) this.irAPunto(g, tab.linea, 'read', { sinCursor: true });
    this.renderGroup(g);
    if (focus) {
      this.focusGroup(g);
      this.explorer.reveal(tab.doc.file ? null : tab.doc.path);
      this.renderStatusBar();
      this.right.render();
      if (vista) requestAnimationFrame(() => tab.vistaInst?.foco?.());
      else if (g.mode !== 'read') requestAnimationFrame(() => g.editor.view.focus());
      this.emit('file-open', tab, { abierta: !!this._abierta });
    }
    this.saveSession();
  }

  clearGroup(g) {
    g.active = -1;
    g.el.classList.remove('con-vista');
    g.viewTab = null;
    g.editor.view.setState(g.editor.makeState(''));
    this.renderGroup(g);
    if (g === this.group) { this.explorer.reveal(null); this.renderStatusBar(); this.right.render(); }
    this.saveSession();
  }

  async closeTab(g = this.group, i = g?.active, { keepGroup = false, borrar = true } = {}) {
    const tab = g?.tabs[i];
    if (!tab) return;
    const doc = tab.doc;
    const ultima = this.tabsOf(doc).length === 1;
    // Una nota suelta que se cierra vacía no se guarda: se borra.
    if (ultima && borrar && this.esBorrador(doc) && !(this.docText(doc) || '').trim()) {
      doc.dirty = false;
      clearTimeout(doc.timer);
      const quitar = doc.file?.borrador ? () => doc.file.borrar() : this.vault?.files.includes(doc.path) ? () => this.vault.remove(doc.path) : null;
      if (quitar) setTimeout(() => quitar().catch(() => {}), 0);
    }
    if (ultima && doc.file?.readonly && doc.dirty &&
        !(await confirmBox(`«${doc.file.name}» tiene cambios que no se han descargado. ¿Cerrar igualmente?`, { aceptar: 'Cerrar', peligro: true }))) return;
    if (ultima && doc.conflicto) {
      if (!(await confirmBox(`«${this.docTitle(doc)}» cambió fuera del programa y tiene cambios tuyos sin guardar. ¿Cerrar y perderlos?`, { aceptar: 'Cerrar', peligro: true }))) return;
      clearTimeout(doc.timer); doc.timer = null; doc.dirty = false;
    } else if (ultima) {
      const r = await this.flush(doc);
      if (r.ok && !doc.file && doc.path) this.volcarAndroid({ path: doc.path });
      // No se cierra una nota que no se pudo guardar sin preguntar: su texto solo existe en esta pestaña.
      if (!r.ok && r.motivo !== 'solo-lectura' && !(await this.confirmarPerdida([{ doc, ...r }], 'Cerrar'))) return;
    }
    if (!g.tabs.includes(tab)) return; // se cerró mientras tanto
    this.recordarCerrada(g, tab);
    if (doc.vista) { this.desmontarVista(tab); tab.vistaEl?.remove(); }
    g.tabs.splice(g.tabs.indexOf(tab), 1);
    this.releaseDoc(doc);
    if (!g.tabs.length) {
      if (!keepGroup && this.groups().length > 1) this.removeGroup(g);
      else this.clearGroup(g);
      return;
    }
    if (g.viewTab !== tab) { g.active = g.tabs.indexOf(g.viewTab); this.renderGroup(g); this.saveSession(); return; }
    this.activate(g, Math.min(i, g.tabs.length - 1), { focus: g === this.group });
  }

  // ---------- Historial ----------
  // Pone en la nota el texto de una versión antigua. Lo que había se guarda antes en el historial.
  async restaurarVersion(path, texto) {
    const existe = this.vault.editable(path);
    if (existe) await this.historial.guardar(path, await this.textoActual(path), 'Antes de restaurar', { forzar: true }).catch(() => {});
    const doc = this.docs.get(`vault:${path}`);
    if (existe && doc && this.tabsOf(doc).length) {
      const c = cambioMinimo(this.docText(doc), texto);
      if (c) this.editDoc(doc, c);
      const r = await this.flush(doc);
      notice(r.ok ? 'Versión restaurada' : 'Versión restaurada en el editor, pero aún no se ha podido guardar', 3000);
    } else {
      await this.vault.write(path, texto);
      notice(existe ? 'Versión restaurada' : `«${stem(path)}» se ha vuelto a crear`, 3000);
      if (!existe) this.open(path, { newTab: true });
    }
  }

  async notasBorradas() {
    const l = await this.historial.borradas();
    if (!l.length) { notice(this.historial.modo() === 'desactivado' ? 'El historial está desactivado (Ajustes → Notas)' : 'No hay notas borradas con historial', 3000); return; }
    openSwitcher({ placeholder: 'Nota borrada que recuperar…', items: (q) => l.filter((x) => !q || fuzzyScore(q, x.path) >= 0).map((x) => ({ label: stem(x.path), detail: x.path, run: () => abrirHistorial(this, x.path) })) });
  }

  compararCon() {
    const t = this.current;
    if (!t || t.doc.vista) return;
    const yo = this.docText(t.doc) ?? '';
    const nombre = this.docTitle(t.doc);
    const notas = (this.vault?.files || []).filter((f) => f !== t.doc.path);
    openSwitcher({ placeholder: `Comparar «${nombre}» con…`, items: (q) => notas.filter((f) => !q || fuzzyScore(q, f) >= 0).slice(0, 200).map((f) => ({ label: stem(f), detail: f, run: async () => dialogoComparar({ titulo: `«${nombre}» y «${stem(f)}»`, a: await this.textoActual(f), b: yo, nombreA: stem(f), nombreB: nombre }) })) });
  }

  async compararPortapapeles() {
    const t = this.current;
    if (!t || t.doc.vista) return;
    let otro;
    try { otro = await navigator.clipboard.readText(); } catch { notice('El navegador no deja leer el portapapeles', 3000); return; }
    dialogoComparar({ titulo: `«${this.docTitle(t.doc)}» y el portapapeles`, a: otro, b: this.docText(t.doc) ?? '', nombreA: 'portapapeles', nombreB: this.docTitle(t.doc) });
  }

  // ---------- Pestañas cerradas (para reabrirlas) ----------
  recordarCerrada(g, tab) {
    const d = tab.doc;
    if (this.esBorrador(d) && !(this.docText(d) || '').trim()) return; // la nota suelta vacía se borra al cerrarla
    const e = { grupo: g.id, i: g.tabs.indexOf(tab), path: d.file || d.vista ? null : d.path, file: d.file && !d.file.borrador ? d.file : null, vista: d.vista || null };
    if (!e.path && !e.file && !e.vista) return;
    this.cerradas = [e, ...(this.cerradas || []).filter((x) => !(x.path && x.path === e.path) && !(x.vista && x.vista === e.vista))].slice(0, 20);
  }

  async reabrirCerrada() {
    while (this.cerradas?.length) {
      const e = this.cerradas.shift();
      const g = this.groups().find((x) => x.id === e.grupo) || this.group;
      if (e.path) { if (!this.vault?.editable(e.path)) continue; await this.open(e.path, { newTab: true, group: g }); }
      else if (e.file) await this.openFile(e.file);
      else if (e.vista) { if (!this.defVista(e.vista)) continue; this.openVista(e.vista, { group: g }); }
      // Vuelve a su sitio en la tira de pestañas.
      const gg = this.groups().find((x) => x.tabs[x.active] && (e.path ? x.tabs[x.active].doc.path === e.path : e.vista ? x.tabs[x.active].doc.vista === e.vista : x.tabs[x.active].doc.file === e.file));
      if (gg && e.i < gg.tabs.length - 1) {
        const [t] = gg.tabs.splice(gg.active, 1);
        gg.tabs.splice(Math.max(0, e.i), 0, t);
        gg.active = gg.tabs.indexOf(t);
        this.renderTabs(gg); this.saveSession();
      }
      return;
    }
    notice('No hay pestañas cerradas que reabrir', 2000);
  }

  // Cierra varias, una a una y con las comprobaciones de siempre; si alguna se cancela, para ahí.
  async cerrarVarias(g, tabs) {
    for (const t of tabs) {
      const i = g.tabs.indexOf(t);
      if (i < 0) continue;
      await this.closeTab(g, i, { keepGroup: true });
      if (g.tabs.includes(t)) break;
    }
  }

  cycleTab(paso) {
    const g = this.group;
    if (g.tabs.length < 2) return;
    this.activate(g, (g.active + paso + g.tabs.length) % g.tabs.length);
  }

  // Mueve una pestaña a otro panel (o la reordena en el mismo). j = posición de destino.
  moveTab(tab, dst, j = dst.tabs.length) {
    const src = tab.group;
    const i = src.tabs.indexOf(tab);
    if (i < 0) return;
    if (src === dst) {
      if (j > i) j--;
      if (j === i) return;
      src.tabs.splice(i, 1);
      src.tabs.splice(j, 0, tab);
      src.active = src.tabs.indexOf(src.viewTab);
      this.renderTabs(src);
      this.saveSession();
      return;
    }
    if (src.viewTab === tab && !tab.doc.vista) tab.state = src.editor.view.state;
    if (tab.doc.vista) { this.desmontarVista(tab); tab.vistaEl?.remove(); tab.vistaEl = null; }
    const eraVisible = src.viewTab === tab;
    src.tabs.splice(i, 1);
    const existente = dst.tabs.findIndex((t) => t.doc === tab.doc);
    if (existente >= 0) this.activate(dst, existente);
    else {
      tab.group = dst;
      dst.tabs.splice(Math.min(j, dst.tabs.length), 0, tab);
      this.activate(dst, dst.tabs.indexOf(tab));
    }
    if (!src.tabs.length) {
      if (this.groups().length > 1) this.removeGroup(src); else this.clearGroup(src);
    } else if (eraVisible) {
      src.viewTab = null;
      this.activate(src, Math.min(i, src.tabs.length - 1), { focus: false });
    } else {
      src.active = src.tabs.indexOf(src.viewTab);
      this.renderGroup(src);
    }
    this.saveSession();
  }

  moveTabToNextGroup() {
    const t = this.current;
    if (!t) return;
    const grupos = this.groups();
    if (grupos.length < 2) { this.splitGroup(this.group, 'right', this.group.tabs.length > 1 ? t : null); return; }
    this.moveTab(t, grupos[(grupos.indexOf(this.group) + 1) % grupos.length]);
  }

  // ---------- Edición, sincronización y guardado ----------
  onEdit(g, u) {
    const tab = g.viewTab;
    if (!tab) return;
    tab.state = u.state;
    const remoto = u.transactions.some((tr) => tr.annotation(sincronizado));
    if (!remoto) {
      // Copia el cambio a las demás pestañas de la misma nota (en otros paneles).
      for (const t of this.tabsOf(tab.doc)) {
        if (t === tab) continue;
        if (t.group.viewTab === t) t.group.editor.view.dispatch({ changes: u.changes, annotations: sincronizado.of(true) });
        else t.state = t.state.update({ changes: u.changes, annotations: sincronizado.of(true) }).state;
      }
      this.markDirty(tab.doc);
      this.emit('editor-change', tab.doc.file ? (this.vault ? null : this.rutaSuelta(tab.doc)) : tab.doc.path);
    }
    clearTimeout(g.previewTimer);
    g.previewTimer = setTimeout(() => {
      if (g.mode !== 'edit') this.renderPreview(g);
      if (g === this.group) {
        this.renderWords();
        if (this.right.vista !== 'etiquetas') this.right.render();
      }
    }, 200);
  }

  markDirty(doc) {
    const antes = doc.dirty;
    doc.dirty = true;
    doc.rev = (doc.rev || 0) + 1; // cada edición sube la revisión: solo se da por guardada la que llegó al disco
    clearTimeout(doc.timer);
    // Los externos de solo lectura no se guardan solos: se descargan con Ctrl+S.
    if (!doc.file?.readonly) doc.timer = setTimeout(() => this.save(doc), RETRASO_GUARDADO);
    if (!antes) this.renderAllTabs(); // las pestañas solo cambian al pasar de «guardada» a «sin guardar»
    if (this.current?.doc === doc) this.renderSave('Sin guardar');
  }

  // Guarda la nota. Devuelve { ok: true } o { ok: false, motivo: 'conflicto' | 'error' | 'solo-lectura', error }.
  // Los guardados de una misma nota van en cola: nunca hay dos escrituras de la misma nota a la vez,
  // así que una escritura antigua no puede acabar encima de una nueva.
  save(doc, forzar = false) {
    const previo = doc.guardando || Promise.resolve();
    const r = previo.then(() => this._guardar(doc, forzar), () => this._guardar(doc, forzar));
    doc.guardando = r;
    r.finally(() => { if (doc.guardando === r) doc.guardando = null; });
    return r;
  }

  async _guardar(doc, forzar) {
    const OK = { ok: true };
    clearTimeout(doc.timer);
    doc.timer = null;
    if (!doc.dirty && !forzar) return OK;
    if (doc.file?.readonly && !forzar) return { ok: false, motivo: 'solo-lectura' };
    // Si la nota cambió fuera mientras tanto, no se pisa: se deja decidir (ver conflictoExterno).
    if (doc.conflicto) { if (forzar) this.mostrarConflicto(doc); return { ok: false, motivo: 'conflicto' }; }
    if (doc.disco != null && this.vigilable(doc)) {
      const c = await this.hayConflicto(doc);
      if (c.conflicto) return { ok: false, motivo: 'conflicto' };
      if (c.error) return this.falloGuardado(doc, `no se pudo comprobar si cambió fuera (${c.error})`);
    }
    const texto = this.docText(doc);
    if (texto === null) return OK;
    const rev = doc.rev;
    // Historial: la versión del disco antes de pisarla (la primera vez en la sesión y luego como mucho cada 10 minutos).
    if (!doc.file && doc.path && doc.disco != null) this.historial.antesDeGuardar(doc.path, doc.disco);
    doc.escribiendo = true;
    try {
      if (doc.file) { await doc.file.write(texto); if (this.vigilable(doc)) doc.disco = texto; }
      else { await this.vault.write(doc.path, texto); doc.disco = texto; }
    } catch (err) {
      return this.falloGuardado(doc, err.message);
    } finally { doc.escribiendo = false; }
    doc.error = null;
    // Si se siguió escribiendo durante el guardado, queda pendiente (su temporizador ya está en marcha).
    if (doc.rev === rev) doc.dirty = false;
    if (this.current?.doc === doc) this.renderSave(doc.dirty ? 'Sin guardar' : doc.file?.readonly ? 'Descargado' : this.textoGuardado(doc));
    this.renderAllTabs();
    return OK;
  }

  // El texto se queda en el editor (sin guardar) y se reintenta solo; el aviso sale una vez por error distinto.
  falloGuardado(doc, mensaje) {
    doc.dirty = true;
    if (this.current?.doc === doc) this.renderSave('Error al guardar');
    if (doc.error !== mensaje) notice(`No se pudo guardar «${this.docTitle(doc)}»: ${mensaje}. Se reintentará; no cierres la nota.`, 6000);
    doc.error = mensaje;
    clearTimeout(doc.timer);
    if (!doc.file?.readonly) doc.timer = setTimeout(() => this.save(doc), 10000);
    this.renderAllTabs();
    return { ok: false, motivo: 'error', error: mensaje };
  }

  // ---------- Cambios hechos fuera (OneDrive, otro dispositivo, otro editor) ----------
  // Cada nota abierta recuerda el texto que tenía el archivo la última vez que se leyó o se guardó (doc.disco).
  // Si el archivo ya no coincide: sin cambios aquí se recarga sola; con cambios aquí se pregunta (y no se guarda encima).
  igualTexto(a, b) { return a.replace(/\r\n?/g, '\n') === b.replace(/\r\n?/g, '\n'); }

  // Notas cuyo archivo se vigila por si cambia fuera: las de la bóveda y los archivos sueltos con permiso de escritura
  // (no los de solo lectura ni las notas sueltas internas, que no puede tocar nadie más).
  vigilable(doc) { return doc.file ? !doc.file.readonly && !doc.file.borrador && typeof doc.file.read === 'function' : !doc.vista && !!doc.path; }
  leerDisco(doc) { return doc.file ? doc.file.read() : this.vault.read(doc.path); }

  // { conflicto: true } si cambió fuera; { error } si no se pudo leer por otra cosa que no sea que ya no existe; {} si se puede guardar.
  async hayConflicto(doc) {
    let disco;
    try { disco = await this.leerDisco(doc); }
    catch (err) {
      if (noExiste(err)) return {}; // la borraron fuera: se vuelve a crear al guardar, con el texto de aquí
      return { error: err?.message || String(err) };
    }
    if (this.igualTexto(disco, doc.disco)) return {};
    const mio = this.docText(doc);
    if (mio != null && this.igualTexto(disco, mio)) { doc.disco = disco; return {}; }
    this.conflictoExterno(doc, disco);
    return { conflicto: true };
  }

  conflictoExterno(doc, disco) {
    if (doc.conflicto) { doc.conflicto.disco = disco; return; }
    clearTimeout(doc.timer);
    doc.timer = null;
    doc.conflicto = { disco, abierto: false };
    this.renderAllTabs();
    this.mostrarConflicto(doc);
  }

  async mostrarConflicto(doc) {
    const c = doc.conflicto;
    if (!c || c.abierto) return;
    c.abierto = true;
    const elegido = await dialogoConflicto({ titulo: this.docTitle(doc), mio: this.docText(doc) ?? '', disco: c.disco });
    c.abierto = false;
    if (elegido === 'luego') { notice('Cambios sin guardar: la nota cambió fuera. Pulsa Ctrl+S para decidir', 5000); return; }
    const disco = c.disco;
    // Historial: lo que se va a descartar queda guardado (la tuya si cargas la del disco; la de fuera si te quedas con la tuya).
    if (!doc.file && doc.path) {
      if (elegido === 'mia') this.historial.guardar(doc.path, disco, 'Versión de fuera, antes de quedarte con la tuya', { forzar: true }).catch(() => {});
      else this.historial.guardar(doc.path, this.docText(doc) ?? '', 'Tu versión, antes de cargar la del disco', { forzar: true }).catch(() => {});
    }
    if (elegido === 'copia') {
      try {
        if (doc.file) { // archivo suelto: la copia se descarga
          const nombre = `${this.docTitle(doc)} (mi versión).md`;
          const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([this.docText(doc) ?? ''], { type: 'text/markdown' })), download: nombre });
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          notice(`Tu versión se ha descargado como «${nombre}»`, 4000);
        } else {
          const nueva = await this.vault.createNote(dirname(doc.path), `${stem(doc.path)} (mi versión)`, this.docText(doc) ?? '');
          notice(`Tu versión se ha guardado en «${stem(nueva)}»`, 4000);
        }
      } catch (err) { notice(`No se pudo guardar tu versión aparte: ${err.message}. No se ha cambiado nada`, 5000); return; }
    }
    doc.conflicto = null;
    if (elegido === 'mia') { doc.disco = disco; doc.dirty = true; await this.save(doc, true); }
    else this.aplicarDisco(doc, disco);
    this.renderAllTabs();
  }

  // Pone en el editor el texto del disco cambiando solo lo que difiere (así el cursor y el desplazamiento se mantienen).
  aplicarDisco(doc, disco) {
    const nuevo = disco.replace(/\r\n?/g, '\n');
    const actual = this.docText(doc);
    if (actual == null) return;
    if (!doc.file && doc.path && actual !== nuevo) this.historial.guardar(doc.path, actual, 'Antes de un cambio hecho fuera', { forzar: true }).catch(() => {});
    let a = 0;
    const max = Math.min(actual.length, nuevo.length);
    while (a < max && actual[a] === nuevo[a]) a++;
    let b = 0;
    while (b < max - a && actual[actual.length - 1 - b] === nuevo[nuevo.length - 1 - b]) b++;
    if (a < actual.length - b || a < nuevo.length - b) this.editDoc(doc, { from: a, to: actual.length - b, insert: nuevo.slice(a, nuevo.length - b) });
    doc.dirty = false;
    clearTimeout(doc.timer);
    doc.timer = null;
    doc.disco = disco;
    this.vault.emit('modify', doc.path, disco); // el índice y los plugins que siguen la nota la vuelven a leer
    this.renderAllTabs();
    if (this.current?.doc === doc) this.renderSave('Guardado');
  }

  async revisarExternos() {
    if (this._revisando || document.hidden) return;
    this._revisando = true;
    try {
      for (const doc of [...this.docs.values()]) {
        if (!this.vigilable(doc) || doc.disco == null || doc.conflicto || doc.escribiendo || doc.guardando || !this.tabsOf(doc).length) continue;
        if (!doc.file && !this.vault) continue;
        let disco;
        try { disco = await this.leerDisco(doc); } catch { continue; }
        if (this.igualTexto(disco, doc.disco)) continue;
        const mio = this.docText(doc);
        if (mio == null) continue;
        if (this.igualTexto(disco, mio)) { doc.disco = disco; continue; }
        if (!doc.dirty && this.igualTexto(mio, doc.disco)) {
          this.aplicarDisco(doc, disco);
          // Los archivos de datos (.doctext) cambian también desde sus paneles: se ponen al día sin avisar.
          if (!doc.file?.perfil) notice(`«${this.docTitle(doc)}» se ha actualizado: había cambiado fuera del programa`, 3500);
        } else this.conflictoExterno(doc, disco);
      }
    } finally { this._revisando = false; }
  }

  vigilarCambiosExternos() {
    // Los archivos de datos (.doctext) se miran solo al volver a la ventana: en Android pueden estar en OneDrive.
    const mirar = (conDatos = true) => {
      if (conDatos === true) this.perfil.revisar();
      this.revisarExternos().catch((err) => console.warn('[markdocs] revisión de cambios externos', err));
    };
    window.addEventListener('focus', () => mirar());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) mirar(); });
    setInterval(() => mirar(false), 15000);
  }

  // Ctrl+S en una nota suelta sin bóveda: elegir dónde guardarla.
  saveActive() {
    if (!this.current) return;
    const doc = this.current.doc;
    if (doc.file?.borrador) { this.guardarComo(); return; }
    this.save(doc, true).then((r) => { if (r.ok && !doc.file && doc.path) this.volcarAndroid({ path: doc.path }); });
  }

  // Android: un archivo suelto (MiXplorer, «Abrir archivo…») se guarda en la app mientras se escribe y se
  // escribe en su sitio al salir, al cerrar la nota o con «Guardar». Así no se sube a OneDrive a cada letra.
  pendienteEnOriginal(doc) {
    const ad = this.vault?.adapter;
    return !doc?.file && !!doc?.path && ad instanceof AndroidAdapter && !!ad.pendiente(doc.path);
  }
  textoGuardado(doc) { return this.pendienteEnOriginal(doc) ? 'Se guardará al salir' : 'Guardado'; }

  // Escribe en su sitio lo pendiente (de una nota o de todas). Devuelve los fallos: [{ path, error }].
  volcarAndroid({ path = null, avisar = true } = {}) {
    const ad = this.vault?.adapter;
    if (!(ad instanceof AndroidAdapter)) return [];
    const fallos = ad.volcar(path);
    if (avisar) for (const f of fallos) notice(`No se pudo guardar «${f.path}» en su sitio: ${f.error}. Los cambios siguen en la app; prueba otra vez con «Guardar» o vuelve a abrir el archivo desde MiXplorer.`, 8000);
    const d = this.current?.doc;
    if (d && !d.dirty && !d.file && !d.vista) this.renderSave(this.textoGuardado(d));
    return fallos;
  }

  // Espera a que la nota esté guardada. Devuelve el resultado de save (ok, conflicto, error o solo-lectura).
  async flush(doc) {
    if (!doc || doc.vista) return { ok: true };
    if (doc.file?.readonly) return doc.dirty ? { ok: false, motivo: 'solo-lectura' } : { ok: true };
    if (doc.conflicto) return { ok: false, motivo: 'conflicto' };
    if (!doc.dirty) {
      if (doc.guardando) await doc.guardando;
      return doc.dirty ? this.save(doc) : { ok: true };
    }
    return this.save(doc);
  }

  // Lista de las que no se pudieron guardar: [{ doc, motivo, error }]. Las de solo lectura no cuentan (se avisa al cerrarlas).
  async flushAll(filtro = () => true) {
    const fallos = [];
    for (const d of [...this.docs.values()]) {
      if (!filtro(d)) continue;
      const r = await this.flush(d);
      if (!r.ok && r.motivo !== 'solo-lectura') fallos.push({ doc: d, ...r });
    }
    return fallos;
  }

  // Ante notas que no se pudieron guardar: se pregunta antes de seguir. true = seguir (y se descartan esos cambios).
  async confirmarPerdida(fallos, accion) {
    if (!fallos.length) return true;
    const lista = fallos.map((f) => `«${this.docTitle(f.doc)}» (${f.motivo === 'conflicto' ? 'cambió fuera del programa' : f.error || 'error al guardar'})`).join(', ');
    const seguir = await confirmBox(`No se ${fallos.length === 1 ? 'ha podido guardar' : 'han podido guardar'} ${lista}. Si sigues, perderás esos cambios. ¿${accion} igualmente?`, { aceptar: `${accion} y perderlos`, peligro: true, sinEnter: true });
    if (seguir) for (const f of fallos) { clearTimeout(f.doc.timer); f.doc.timer = null; f.doc.dirty = false; }
    return seguir;
  }
  // Las notas de la bóveda (no los archivos sueltos, que siguen abiertos al cambiar de bóveda).
  esDeBoveda(d) { return !d.file && !d.vista; }

  // Aplica cambios a un doc abierto: pasan por el editor (sincronización y guardado incluidos).
  editDoc(doc, changes) {
    const tabs = this.tabsOf(doc);
    const visible = tabs.find((t) => t.group.viewTab === t);
    if (visible) { visible.group.editor.view.dispatch({ changes }); return; }
    for (const t of tabs) t.state = t.state.update({ changes }).state;
    this.markDirty(doc);
  }

  // ---------- Notas y carpetas de la bóveda ----------
  targetFolder() { return this.current && !this.current.doc.file ? dirname(this.current.doc.path) : ''; }

  // Dónde se crean las notas nuevas (Ctrl+N, nota en blanco…): la raíz de la bóveda (por defecto),
  // la carpeta de la nota abierta o una carpeta fija. «Nueva nota aquí» del explorador usa siempre esa carpeta.
  carpetaNotasNuevas() {
    const modo = settings.get('carpetaNotasNuevas', 'raiz');
    if (modo === 'actual') return this.targetFolder();
    if (modo === 'carpeta') return String(settings.get('carpetaNotasNuevasRuta', '') || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    return '';
  }

  needVault() {
    if (this.vault) return true;
    notice('Abre una bóveda para crear notas. Los archivos externos se editan igualmente.', 3500);
    return false;
  }

  async newNote(carpeta = this.carpetaNotasNuevas()) {
    if (!this.needVault()) return;
    const nombre = await promptText('Nombre de la nota', 'Sin título');
    if (!nombre) return;
    const path = await this.vault.createNote(carpeta, cleanName(nombre) || 'Sin título');
    await this.open(path, { newTab: true });
  }

  async newFolder(carpeta = this.targetFolder()) {
    if (!this.needVault()) return;
    const nombre = await promptText('Nombre de la carpeta', 'Nueva carpeta');
    if (!nombre) return;
    const path = await this.vault.createFolder(carpeta, cleanName(nombre) || 'Nueva carpeta');
    this.explorer.abiertas.add(path);
    this.explorer.render();
  }

  // Renombrar desde el título de la nota. Devuelve true si el archivo se ha renombrado.
  async renombrarDesdeTitulo(tab, nuevo) {
    const d = tab?.doc;
    if (!d || !this.vault || !this.esDeBoveda(d)) return false;
    const nombre = cleanName(nuevo);
    if (!nombre) return false;
    const ext = /\.[A-Za-z0-9]{1,5}$/.exec(d.path)?.[0] || '.md';
    const destino = join(dirname(d.path), `${nombre}${ext}`);
    if (destino === d.path) return true;
    if (this.vault.exists(destino) && destino.toLowerCase() !== d.path.toLowerCase()) { notice(`Ya existe «${nombre}» en esta carpeta`, 4000); return false; }
    await this.renameWithLinks(d.path, destino, 'file');
    return d.path === destino;
  }

  async rename(path, kind = 'file') {
    const actual = kind === 'file' ? stem(path) : basename(path);
    const nombre = await promptText(kind === 'file' ? 'Renombrar nota' : kind === 'attachment' ? 'Renombrar adjunto' : 'Renombrar carpeta', actual);
    if (!nombre || nombre === actual) return;
    const ext = /\.[A-Za-z0-9]{1,5}$/.exec(path)?.[0] || '';
    const nuevoNombre = cleanName(nombre);
    const destino = join(dirname(path), kind === 'file' ? `${nuevoNombre}.md` : kind === 'attachment' ? (/\.[A-Za-z0-9]{1,5}$/.test(nuevoNombre) ? nuevoNombre : nuevoNombre + ext) : nuevoNombre);
    await this.renameWithLinks(path, destino, kind);
  }

  // Renombra o mueve y, si el ajuste está activo, actualiza los enlaces que apuntaban ahí.
  async renameWithLinks(path, destino, kind = 'file') {
    const fallos = await this.flushAll((d) => this.esDeBoveda(d));
    const afectada = fallos.find((f) => f.doc.path === path || f.doc.path?.startsWith(`${path}/`));
    if (afectada) { notice(`No se renombra: «${this.docTitle(afectada.doc)}» tiene cambios que no se han podido guardar`, 5000); return; }
    const movidos = new Map();
    if (kind === 'file' || kind === 'attachment') movidos.set(path, destino);
    else for (const f of [...this.vault.files, ...this.vault.attachments]) if (f.startsWith(`${path}/`)) movidos.set(f, destino + f.slice(path.length));
    const plan = settings.get('actualizarEnlaces', true) && this.index ? planLinkUpdates(this.index, this.vault, movidos) : new Map();
    try { await this.vault.rename(path, destino); }
    catch (err) { notice(err.message, 4000); return; }
    if (plan.size) await this.applyLinkPlan(plan, movidos);
  }

  async applyLinkPlan(plan, movidos) {
    let enlaces = 0, notas = 0, fallidas = 0;
    for (const [rutaVieja, { text, changes }] of plan) {
      const ruta = movidos.get(rutaVieja) ?? rutaVieja;
      const doc = this.docs.get(`vault:${ruta}`);
      try {
        if (doc && this.tabsOf(doc).length) {
          if (this.docText(doc) !== text) { fallidas++; continue; }
          this.historial.guardar(ruta, text, 'Antes de actualizar enlaces', { forzar: true }).catch(() => {});
          this.editDoc(doc, changes);
          if (!(await this.flush(doc)).ok) { fallidas++; continue; } // el cambio queda en el editor, sin guardar
        } else {
          if ((await this.vault.read(ruta)) !== text) { fallidas++; continue; }
          await this.historial.guardar(ruta, text, 'Antes de actualizar enlaces', { forzar: true }).catch(() => {});
          await this.vault.write(ruta, applyChanges(text, changes));
        }
        enlaces += changes.length;
        notas++;
      } catch { fallidas++; }
    }
    if (notas) notice(`Enlaces actualizados: ${enlaces} en ${notas} ${notas === 1 ? 'nota' : 'notas'}${fallidas ? ` (${fallidas} sin cambiar)` : ''}`, 3500);
    else if (fallidas) notice(`No se pudieron actualizar los enlaces de ${fallidas} ${fallidas === 1 ? 'nota' : 'notas'}`, 4000);
  }

  async remove(path, kind = 'file') {
    const que = kind === 'file' ? `la nota «${stem(path)}»` : kind === 'attachment' ? `el archivo «${basename(path)}»` : `la carpeta «${basename(path)}» y todo su contenido`;
    if (!(await confirmBox(`¿Eliminar ${que}?`, { aceptar: 'Eliminar', peligro: true }))) return;
    for (const d of this.docs.values()) {
      if (!d.file && d.path && (d.path === path || d.path.startsWith(`${path}/`))) { d.dirty = false; clearTimeout(d.timer); }
    }
    try { await this.vault.remove(path); }
    catch (err) { notice(err.message, 4000); }
  }

  // Los visores de adjuntos apuntan a una ruta: si el archivo se mueve o se borra, su pestaña se cierra.
  cerrarVisores(ruta) {
    for (const g of [...this.groups()]) {
      for (const t of [...g.tabs]) {
        const v = t.doc.vista;
        if (v?.startsWith('adjunto:') && (v.slice(8) === ruta || v.slice(8).startsWith(`${ruta}/`))) this.closeTab(g, g.tabs.indexOf(t));
      }
    }
  }

  onRenamed(from, to) {
    this.cerrarVisores(from);
    this.historial.renombrar(from, to);
    const mover = (p) => (p === from ? to : p.startsWith(`${from}/`) ? to + p.slice(from.length) : p);
    for (const d of [...this.docs.values()]) {
      if (d.file || d.vista || !d.path) continue; // las vistas de plugins (Agenda…) no tienen ruta
      const nuevo = mover(d.path);
      if (nuevo === d.path) continue;
      this.docs.delete(d.key);
      d.path = nuevo;
      d.key = `vault:${nuevo}`;
      this.docs.set(d.key, d);
    }
    if (this.current && !this.current.doc.file) this.explorer.reveal(this.current.doc.path);
    this.render();
    this.saveSession();
  }

  // Si se quita de una nota el último enlace a un adjunto de una carpeta «adjuntos», se ofrece borrar el archivo.
  revisarAdjuntosHuerfanos(nota, targets) {
    const candidatos = targets.map((t) => this.vault.resolveAttachment(t, nota)).filter((a) => a && basename(dirname(a)).toLowerCase() === 'adjuntos');
    for (const a of candidatos) this._colaAdjuntos.add(a);
    clearTimeout(this._tAdjuntos);
    // Margen para que no salte a mitad de una edición (o de un cortar y pegar entre notas).
    this._tAdjuntos = setTimeout(() => this.procesarAdjuntosHuerfanos(), 4000);
  }

  async procesarAdjuntosHuerfanos() {
    if (this._preguntandoAdjuntos) return;
    this._preguntandoAdjuntos = true;
    try {
      while (this._colaAdjuntos.size) {
        const a = this._colaAdjuntos.values().next().value;
        this._colaAdjuntos.delete(a);
        if (!this.vault?.attachments.includes(a) || this._adjuntosConservados.has(a)) continue;
        const sinGuardar = [...this.docs.values()].filter((d) => !d.file && !d.vista && d.dirty).map((d) => [d.path, this.docText(d)]).filter(([, t]) => t != null);
        if (this.index.adjuntoEnUso(a, sinGuardar)) continue;
        if (!(await confirmBox(`«${basename(a)}» ya no aparece en ninguna nota. ¿Borrar el archivo de la carpeta «${basename(dirname(a))}»?`, { aceptar: 'Borrar archivo', peligro: true, sinEnter: true }))) { this._adjuntosConservados.add(a); continue; }
        this.cerrarVisores(a);
        await this.vault.remove(a);
      }
    } finally { this._preguntandoAdjuntos = false; }
  }

  // Una carpeta «adjuntos» que se queda vacía se elimina sin preguntar.
  limpiarCarpetaAdjuntos(archivo) {
    const carpeta = dirname(archivo);
    if (!carpeta || basename(carpeta).toLowerCase() !== 'adjuntos' || !this.vault?.folders.includes(carpeta)) return;
    const pre = `${carpeta}/`;
    const hayAlgo = this.vault.files.some((f) => f.startsWith(pre)) || this.vault.attachments.some((f) => f.startsWith(pre)) || this.vault.folders.some((f) => f.startsWith(pre));
    if (!hayAlgo) this.vault.remove(carpeta).catch(() => {});
  }

  onDeleted(path) {
    this.limpiarCarpetaAdjuntos(path);
    this.cerrarVisores(path);
    const fuera = (t) => !t.doc.file && !t.doc.vista && (t.doc.path === path || t.doc.path.startsWith(`${path}/`));
    for (const g of [...this.groups()]) {
      const activo = g.tabs[g.active];
      g.tabs = g.tabs.filter((t) => !fuera(t));
      if (!g.tabs.length) {
        if (this.groups().length > 1) this.removeGroup(g); else this.clearGroup(g);
        continue;
      }
      const i = g.tabs.indexOf(activo);
      if (i >= 0) g.active = i;
      else { g.viewTab = null; this.activate(g, Math.min(g.active, g.tabs.length - 1), { focus: g === this.group }); }
      this.renderGroup(g);
    }
    for (const d of [...this.docs.values()]) if (!this.tabsOf(d).length) this.docs.delete(d.key);
    this.saveSession();
  }

  // Panel nuevo a la derecha del indicado (Ctrl+Alt+clic en un enlace).
  panelDerecha(g = this.group) {
    const nuevo = this.createGroup(g.mode);
    this.layout.insert(g, nuevo, 'right');
    this.focusGroup(nuevo);
    return nuevo;
  }

  async followLink(destino, { newTab = false, group = this.group, split = false } = {}) {
    console.info('[folio] abrir enlace:', JSON.stringify(destino), '→', this.vault?.partirEnlace(destino, this.current?.doc.path || ''));
    if (!this.needVault()) return;
    const desde = this.current?.doc.path || '';
    // Un nombre de archivo puede llevar «#» (notas con nombre de etiqueta): primero se busca el archivo.
    const { ruta, archivo, encabezado } = this.vault.partirEnlace(destino, desde);
    if (split && (ruta || (archivo && !isAdjunto(archivo)))) { group = this.panelDerecha(group); newTab = false; }
    if (ruta && isAdjunto(ruta)) { this.openAdjunto(ruta, { group }); return; }
    if (ruta) {
      await this.open(ruta, { newTab, group });
      if (encabezado) await this.irAEncabezado(encabezado, group);
      return;
    }
    if (isAdjunto(archivo)) { notice(`No se encuentra «${archivo}»`, 3000); return; }
    // [[#Encabezado]]: un encabezado de la propia nota.
    if (!archivo) {
      if (encabezado && this.current && !this.current.doc.file) { await this.irAEncabezado(encabezado, group); return; }
      notice(`El enlace «${destino}» no apunta a ninguna nota`, 3500);
      return;
    }
    const path = join(dirname(archivo), `${cleanName(basename(archivo))}.md`);
    if (!(await confirmBox(`«${archivo}» no existe. ¿Crear la nota?`, { aceptar: 'Crear' }))) return;
    await this.vault.write(path, '');
    await this.open(path, { newTab, group });
    if (encabezado) await this.irAEncabezado(encabezado, group);
  }

  // Lleva la vista (edición y/o lectura) hasta un encabezado de la nota actual.
  async irAEncabezado(texto, group = this.group) {
    const t = this.current;
    if (!t) return;
    const buscado = claveEncabezado(texto);
    const g = t.group || group;
    // Primero el encabezado exacto; si no lo hay, el primero que empiece igual o lo contenga.
    const elegir = (lista, clave) => lista.find((x) => clave(x) === buscado) || lista.find((x) => clave(x).startsWith(buscado)) || lista.find((x) => buscado && clave(x).includes(buscado));
    let hallado = false;
    if (g.mode !== 'read') {
      const doc = g.editor.view.state.doc;
      const lineas = [];
      let enCodigo = false;
      for (let n = 1; n <= doc.lines; n++) {
        const texto = doc.line(n).text;
        if (/^\s*(```|~~~)/.test(texto)) enCodigo = !enCodigo;
        const m = !enCodigo && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(texto);
        if (m) lineas.push({ n, t: m[1] });
      }
      const h = elegir(lineas, (x) => claveEncabezado(x.t));
      if (h) {
        hallado = true;
        const l = doc.line(h.n);
        g.editor.view.dispatch({ selection: { anchor: l.from }, effects: EditorView.scrollIntoView(l.from, { y: 'start', yMargin: 8 }) });
      }
    }
    if (g.mode !== 'edit') {
      await new Promise((r) => requestAnimationFrame(r));
      const h = elegir([...g.previewEl.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter((x) => !x.closest('.embed-cuerpo')), (x) => claveEncabezado(x.textContent));
      if (h) { hallado = true; h.scrollIntoView({ block: 'start' }); }
    }
    if (!hallado) notice(`No hay ningún encabezado «${texto}» en esta nota`, 3500);
  }

  // ---------- Modos y vista previa ----------
  setMode(modo, g = this.group) {
    const anterior = g.mode;
    const punto = this.puntoVisible(g);
    g.mode = MODOS.includes(modo) ? modo : 'edit';
    settings.set('modo', g.mode);
    this.applyMode(g);
    if (g.mode !== 'edit') this.renderPreview(g);
    if (punto != null && anterior !== g.mode) this.irAPunto(g, punto, anterior);
    if (g.mode !== 'read' && g.tabs.length) requestAnimationFrame(() => g.editor.view.focus({ preventScroll: true }));
    this.saveSession();
  }

  // Línea de la nota que se ve arriba del todo (con decimales), en el modo actual del panel.
  puntoVisible(g) {
    const t = g.tabs[g.active];
    if (!t || t.doc.vista || t.adjunto || g.viewTab !== t) return null;
    try {
      if (g.mode === 'read') return posicionLectura(g.previewEl.parentElement, g.previewEl);
      return posicionEditor(g.editor.view);
    } catch { return null; }
  }

  // Lleva el modo nuevo a esa misma línea. En lectura reintenta mientras se pinta (trozos, imágenes).
  irAPunto(g, linea, anterior, { sinCursor = false } = {}) {
    const turno = (g._turnoPunto = (g._turnoPunto || 0) + 1);
    const vigente = () => turno === g._turnoPunto;
    if (g.mode !== 'read' && anterior === 'read') {
      requestAnimationFrame(() => { if (vigente()) irEditor(g.editor.view, linea, { moverCursor: !sinCursor }); });
    }
    if (g.mode === 'edit') return;
    const pane = g.previewEl.parentElement;
    let fijado = null;
    let intentos = 0;
    const paso = () => {
      if (!vigente() || g.mode === 'edit') return;
      // Si la persona ya ha movido la vista, no se toca.
      if (fijado != null && Math.abs(pane.scrollTop - fijado) > 2) return;
      const ok = irLectura(pane, g.previewEl, linea);
      fijado = pane.scrollTop;
      if (++intentos < 12) setTimeout(paso, ok ? 150 * intentos : 80);
    };
    requestAnimationFrame(paso);
  }

  // Ctrl+clic o Alt+Intro sobre un enlace en el modo editar.
  abrirEnlace(enlace, { nuevaPestana = false, dividir = false } = {}) {
    console.info('[folio] clic en enlace (editor):', enlace);
    if (!enlace) { notice('No hay ningún enlace bajo el cursor', 2000); return; }
    if (enlace.tipo === 'web') { window.open(enlace.destino, '_blank', 'noopener'); return; }
    this.followLink(enlace.destino, { newTab: nuevaPestana, split: dividir }).catch((err) => notice(`No se pudo abrir el enlace: ${err.message}`, 4000));
  }

  applyMode(g) {
    MODOS.forEach((m) => g.el.classList.toggle(`mode-${m}`, m === g.mode));
    g.ubic?.pintar();
    g.el.querySelectorAll('.mode-switch button').forEach((b) => b.classList.toggle('on', b.dataset.mode === g.mode));
  }

  // En la lectura, el nombre del archivo va arriba como título (solo se ve; se cambia en el editor).
  tituloLectura(g, t) {
    if (!tituloActivo()) return;
    const h = document.createElement('div');
    h.className = 'titulo-lectura';
    h.textContent = t.doc.file ? stem(t.doc.file.name) : stem(t.doc.path);
    g.previewEl.prepend(h);
  }

  renderPreview(g = this.group) {
    const t = g.tabs[g.active];
    if (t?.doc.vista || this.esPlano(t?.doc)) return;
    if (!t || g.mode === 'edit') { if (!t) g.previewEl.innerHTML = ''; return; }
    const bloques = new Map(this.plugins.registros('bloques').map((b) => [b.lang, b]));
    const fuentes = [];
    const path = t.doc.file ? null : t.doc.path;
    const texto = this.tabState(t).doc.toString();
    const opciones = {
      resolve: (x, p) => this.vault?.resolve(x, p),
      resolveAdjunto: (x, p) => this.vault?.resolveAttachment(x, p),
      path: t.doc.path || '', bloques, fuentes,
    };
    const turno = (g._turnoPreview = (g._turnoPreview || 0) + 1);
    const terminar = () => {
      if (turno !== g._turnoPreview) return;
      if (this.vault) {
        hidratarAdjuntos(g.previewEl, this.vault);
        hidratarIncrustaciones(g.previewEl, this.ctxIncrustar()).catch((err) => console.error('[folio] incrustaciones', err));
      }
      if (fuentes.length || this.plugins.activos.size) this.procesarPreview(g.previewEl, bloques, fuentes, path);
    };
    if (texto.length < 250000) {
      g.previewEl.innerHTML = renderMarkdown(texto, opciones);
      this.tituloLectura(g, t);
      terminar();
      return;
    }
    // Nota muy grande: se pinta por trozos para que la pantalla no se quede congelada.
    const trozos = trocear(texto);
    const scroll = g.previewEl.parentElement?.scrollTop || 0;
    g.previewEl.innerHTML = renderMarkdown(trozos[0].texto, opciones);
    this.tituloLectura(g, t);
    if (g.previewEl.parentElement) g.previewEl.parentElement.scrollTop = scroll;
    let i = 1;
    const siguiente = () => {
      if (turno !== g._turnoPreview) return;
      if (i >= trozos.length) { terminar(); return; }
      const z = trozos[i++];
      g.previewEl.insertAdjacentHTML('beforeend', renderMarkdown(z.texto, { ...opciones, sinPropiedades: true, lineaInicial: z.linea }));
      setTimeout(siguiente, 0);
    };
    setTimeout(siguiente, 0);
  }

  // Pinta una nota entera, fuera de pantalla, lista para exportar: bloques de plugins, imágenes (blob:) e incrustaciones ya cargadas.
  async renderizarNota(ruta, texto = null) {
    if (!this.vault) throw new Error('No hay ninguna bóveda abierta');
    const src = texto ?? await this.textoActual(ruta);
    const bloques = new Map(this.plugins.registros('bloques').map((b) => [b.lang, b]));
    const fuentes = [];
    const el = document.createElement('div');
    el.className = 'preview';
    el.innerHTML = renderMarkdown(src, {
      resolve: (x, p) => this.vault.resolve(x, p),
      resolveAdjunto: (x, p) => this.vault.resolveAttachment(x, p),
      path: ruta, bloques, fuentes,
    });
    await hidratarAdjuntos(el, this.vault, true);
    await hidratarIncrustaciones(el, { ...this.ctxIncrustar(), inmediato: true });
    if (fuentes.length || this.plugins.activos.size) await this.procesarPreview(el, bloques, fuentes, ruta);
    return el;
  }

  // Lo que necesitan las notas incrustadas: el texto actual de cada nota (si está abierta, el del editor).
  ctxIncrustar() {
    return {
      vault: this.vault,
      textoDe: async (ruta) => {
        const doc = this.docs.get(`vault:${ruta}`);
        const abierto = doc && this.docText(doc);
        return abierto ?? this.vault.read(ruta);
      },
    };
  }

  // Una nota ha cambiado: los paneles en lectura que la incrustan se vuelven a pintar.
  refrescarIncrustaciones(ruta) {
    if (!ruta) return;
    for (const g of this.groups()) {
      if (g.mode === 'edit') continue;
      if ([...g.previewEl.querySelectorAll('.embed-nota[data-path]')].some((e) => e.dataset.path === ruta)) this.renderPreview(g);
    }
  }

  // Bloques de código con nombre y retoques de los plugins sobre la vista de lectura.
  procesarPreview(el, bloques, fuentes, path) {
    const fallo = (caja, pid, err) => {
      console.error(`[folio] plugin ${pid} (vista de lectura)`, err);
      caja.replaceChildren();
      caja.classList.add('plugin-error');
      caja.textContent = `Error del plugin «${pid}»: ${err?.message || err}`;
    };
    el.querySelectorAll('.plugin-block').forEach((caja) => {
      const f = fuentes[Number(caja.dataset.i)];
      const b = f && bloques.get(f.lang);
      if (!b) return;
      const ctx = { path, sourcePath: path, lineStart: f.line, lang: f.lang, info: f.info };
      try {
        const r = b.fn(f.source, caja, ctx);
        if (r?.catch) r.catch((err) => fallo(caja, b.pid, err));
      } catch (err) { fallo(caja, b.pid, err); }
    });
    for (const pp of this.plugins.registros('postproc')) {
      try {
        const r = pp.fn(el, { path, sourcePath: path });
        if (r?.catch) r.catch((err) => console.error(`[folio] plugin ${pp.pid}`, err));
      } catch (err) { console.error(`[folio] plugin ${pp.pid} (posproceso)`, err); }
    }
  }

  // Un plugin ha añadido o quitado algo: se actualiza solo la parte afectada.
  onPluginRegistro(tipo) {
    if (tipo === 'extensiones') this.aplicarEfecto(pluginsCompartment.reconfigure(this.plugins.extensiones()));
    else if (tipo === 'vistas') this.right.setPluginViews(this.plugins.registros('vistas'));
    else if (tipo === 'vistasCentro') this.actualizarVistas();
    else if (tipo === 'bloques' || tipo === 'postproc') { for (const g of this.groups()) if (g.mode !== 'edit') this.renderPreview(g); }
    else if (tipo === 'botones') this.toolbar?.render();
    else if (tipo === 'ribbon') this.pintarRibbon();
    else if (tipo === 'cuentas') this.cuentas?.actualizar();
    this.emit('plugins-change');
  }

  // Botones que los plugins ponen en la barra lateral.
  pintarRibbon() {
    const cont = $('#side-plugins');
    if (!cont) return;
    cont.replaceChildren();
    const lista = this.plugins.registros('ribbon');
    cont.hidden = !lista.length;
    for (const r of lista) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'side-plugin';
      b.title = r.title; b.setAttribute('aria-label', r.title);
      b.dataset.ribbon = r.id;
      const d = String(r.icon || '').trim();
      b.innerHTML = d.startsWith('<')
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
        : `<span aria-hidden="true" class="side-plugin-t">${d.slice(0, 3).replace(/[<>&"]/g, '')}</span>`;
      const et = document.createElement('span'); et.textContent = r.title; b.appendChild(et);
      b.addEventListener('click', () => { this.closeSidebarOnMobile(); r.run(); });
      cont.appendChild(b);
    }
  }

  toggleTaskLine(g, linea) {
    const { view } = g.editor;
    const texto = toggleTask(view.state.doc.toString(), linea);
    if (texto === null) return;
    const l = view.state.doc.line(linea + 1);
    view.dispatch({ changes: { from: l.from, to: l.to, insert: texto.split('\n')[linea] } });
    this.renderPreview(g);
  }

  // ---------- Ajuste de línea (para todos los paneles) ----------
  setWrap(activo = !this.wrap) {
    this.wrap = activo;
    settings.set('ajusteLinea', activo);
    this.aplicarEfecto(wrapCompartment.reconfigure(wrapExtension(activo)));
    this.emit('wrap-change', activo);
  }

  // Tamaño de letra del editor (y, proporcionalmente, de la vista de lectura).
  setTamano(px) {
    const v = Math.min(TAMANO_MAX, Math.max(TAMANO_MIN, Math.round(px)));
    settings.set('tamanoEditor', v);
    aplicarFuente();
    for (const g of this.groups()) g.editor.view.requestMeasure();
    this.emit('fuente-change');
    return v;
  }

  setFuente(id) {
    settings.set('fuenteEditor', id);
    aplicarFuente();
    for (const g of this.groups()) g.editor.view.requestMeasure();
    this.emit('fuente-change');
  }

  get tamano() { return Math.min(TAMANO_MAX, Math.max(TAMANO_MIN, Number(settings.get('tamanoEditor', TAMANO_DEFECTO)) || TAMANO_DEFECTO)); }

  setPlegado(activo = !this.plegado) {
    this.plegado = activo;
    settings.set('flechasPlegado', activo);
    this.aplicarEfecto(plegadoCompartment.reconfigure(plegadoExtension(activo)));
  }

  // Sangría del Tab (2, 4 espacios o tabulador) y guías de las listas: para todas las pestañas.
  setSangria(modo) {
    settings.set('sangria', modo);
    this.aplicarEfecto(sangriaCompartment.reconfigure(sangriaExtension(modo)));
  }

  setTituloEnNota(activo) {
    settings.set('tituloEnNota', activo);
    this.aplicarEfecto(tituloCompartment.reconfigure(tituloExtension(activo)));
    this.groups().forEach((g) => { this.renderPreview(g); refrescarTitulo(g.editor.view); });
  }

  setGuias(activo) {
    settings.set('guiasLista', activo);
    aplicarApariencia();
    this.aplicarEfecto(guiasCompartment.reconfigure(guiasExtension(activo)));
  }

  setNumeros(activo = !this.numeros) {
    this.numeros = activo;
    settings.set('numerosLinea', activo);
    this.aplicarEfecto(numerosCompartment.reconfigure(numerosExtension(activo)));
    this.emit('numeros-change', activo);
  }

  // Aplica un efecto de configuración a todas las pestañas (visibles o no) y a los paneles vacíos.
  aplicarEfecto(efecto) {
    for (const t of this.allTabs()) {
      if (!t.state) continue; // pestañas de vistas (agenda, visor de adjuntos): no tienen editor
      if (t.group.viewTab === t) t.group.editor.view.dispatch({ effects: efecto });
      else t.state = t.state.update({ effects: efecto }).state;
    }
    for (const g of this.groups()) if (!g.tabs.length) g.editor.view.dispatch({ effects: efecto });
  }

  // ---------- Edición segura por líneas (para plugins) ----------
  // d = { l0, l1, antes, nuevas, total? }: sustituir las líneas l0..l1-1 (que deben seguir siendo `antes`) por `nuevas`.
  // Si la nota está abierta, el cambio pasa por el editor (Ctrl+Z lo deshace); si no, se escribe en el archivo.
  // ---------- Archivos sueltos para los plugins ----------
  // Sin bóveda, los plugins ven como «archivos» los externos y las notas sueltas que hay abiertos: ruta «ext:nombre.md».
  docsSueltos() {
    if (this.vault) return [];
    const docs = [...new Set(this.allTabs().filter((t) => t.doc.file).map((t) => t.doc))];
    const vistos = new Map();
    return docs.map((doc) => {
      const base = doc.file.name || 'Sin nombre.md';
      const n = (vistos.get(base) || 0) + 1; vistos.set(base, n);
      return { doc, ruta: `ext:${n > 1 ? `${base} (${n})` : base}` };
    });
  }
  rutaSuelta(doc) { return this.docsSueltos().find((x) => x.doc === doc)?.ruta ?? null; }
  docSuelto(ruta) { return typeof ruta === 'string' && ruta.startsWith('ext:') ? this.docsSueltos().find((x) => x.ruta === ruta)?.doc || null : null; }
  existeArchivo(path) { return this.vault ? this.vault.editable(path) : !!this.docSuelto(path); }

  async aplicarLineas(path, d) {
    if (!this.existeArchivo(path)) return { ok: false, motivo: `No existe «${path}»` };
    const texto = await this.textoActual(path);
    const L = texto.split('\n');
    const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    if ((d.total != null && d.total !== L.length) || !igual(L.slice(d.l0, d.l1), d.antes || [])) {
      return { ok: false, motivo: 'el archivo ha cambiado desde que se leyó' };
    }
    const nuevo = L.slice(0, d.l0).concat(d.nuevas, L.slice(d.l1)).join('\n');
    const c = cambioMinimo(texto, nuevo);
    if (!c) return { ok: true, sinCambios: true, deshacer: async () => ({ ok: true }) };
    await this.escribirCambio(path, texto, c);
    const inverso = { from: c.from, to: c.from + c.insert.length, insert: texto.slice(c.from, c.to) };
    const despues = texto.slice(0, c.from) + c.insert + texto.slice(c.to);
    const boveda = this.vault;
    return {
      ok: true,
      linea: d.ir ?? d.l0,
      deshacer: async () => {
        // Solo si es la misma bóveda y el archivo sigue exactamente como quedó (si se borró texto, comparar el hueco no basta).
        if (this.vault !== boveda || !this.existeArchivo(path)) return { ok: false, motivo: 'esa nota ya no está abierta' };
        const ahora = await this.textoActual(path);
        if (ahora !== despues) return { ok: false, motivo: 'el archivo ha cambiado después' };
        await this.escribirCambio(path, ahora, inverso);
        return { ok: true };
      },
    };
  }

  async escribirCambio(path, texto, c) {
    const doc = this.docSuelto(path) || this.docs.get(`vault:${path}`);
    if (doc && this.tabsOf(doc).length) this.editDoc(doc, c);
    else await this.vault.write(path, texto.slice(0, c.from) + c.insert + texto.slice(c.to));
  }

  // ---------- Reemplazo en varias notas ----------
  // Texto de una nota tal como está ahora: el del editor si está abierta (aunque no se haya guardado), si no el del índice.
  textoDeNota(path) {
    const d = this.docs.get(`vault:${path}`);
    if (d && this.tabsOf(d).length) return this.docText(d);
    return this.index?.notes.get(path)?.text ?? null;
  }

  async textoActual(path) {
    const suelto = this.docSuelto(path);
    if (suelto) return this.docText(suelto);
    const d = this.docs.get(`vault:${path}`);
    if (d && this.tabsOf(d).length) return this.docText(d);
    return this.vault.read(path);
  }

  // Escribe un texto completo en una nota (por el editor si está abierta: sincroniza pestañas y se puede deshacer allí).
  async escribirNota(path, antes, despues) {
    const d = this.docSuelto(path) || this.docs.get(`vault:${path}`);
    if (d && this.tabsOf(d).length) this.editDoc(d, { from: 0, to: antes.length, insert: despues });
    else await this.vault.write(path, despues);
  }

  // sel: [{ path, matches: [{from,to,orig,ins}] }]. Antes de cada nota comprueba que su texto no haya cambiado.
  async aplicarReemplazos(sel) {
    const deshacer = [];
    const omitidas = [];
    let cambios = 0;
    for (const g of sel) {
      try {
        const texto = await this.textoActual(g.path);
        const ms = [...g.matches].sort((a, b) => a.from - b.from);
        if (ms.some((m) => texto.slice(m.from, m.to) !== m.orig)) { omitidas.push(stem(g.path)); continue; }
        const nuevo = aplicarCambios(texto, ms.map((m) => ({ from: m.from, to: m.to, insert: m.ins })));
        await this.historial.guardar(g.path, texto, 'Antes de reemplazar', { forzar: true }).catch(() => {});
        await this.escribirNota(g.path, texto, nuevo);
        deshacer.push({ path: g.path, antes: texto, despues: nuevo });
        cambios += ms.length;
      } catch (err) { omitidas.push(`${stem(g.path)} (${err.message})`); }
    }
    this.ultimoReemplazo = { vault: this.vault, lista: deshacer };
    const resumen = `${cambios} ${cambios === 1 ? 'cambio' : 'cambios'} en ${deshacer.length} ${deshacer.length === 1 ? 'nota' : 'notas'}`;
    notice(omitidas.length ? `${resumen}. No se tocaron (habían cambiado): ${omitidas.join(', ')}` : `Reemplazado: ${resumen}`, omitidas.length ? 6000 : 3000);
    return { cambios, notas: deshacer.length, omitidas };
  }

  // Deshace el último reemplazo global. Las notas que se hayan modificado después no se tocan.
  async deshacerReemplazoGlobal() {
    const u = this.ultimoReemplazo;
    // El historial es de una bóveda: en otra, las mismas rutas son otras notas.
    if (u && u.vault !== this.vault) this.ultimoReemplazo = null;
    const lista = this.ultimoReemplazo?.lista;
    if (!lista?.length) { notice('No hay ningún reemplazo que deshacer'); return; }
    let hechas = 0;
    const saltadas = [];
    for (const e of lista) {
      try {
        const actual = await this.textoActual(e.path);
        if (actual !== e.despues) { saltadas.push(stem(e.path)); continue; }
        await this.escribirNota(e.path, actual, e.antes);
        hechas++;
      } catch (err) { saltadas.push(`${stem(e.path)} (${err.message})`); }
    }
    this.ultimoReemplazo = null;
    notice(saltadas.length ? `Deshecho en ${hechas}. No se tocaron (cambiaron después): ${saltadas.join(', ')}` : `Reemplazo deshecho en ${hechas} ${hechas === 1 ? 'nota' : 'notas'}`, saltadas.length ? 6000 : 3000);
  }

  // ---------- Secciones (un encabezado y todo lo que contiene) ----------
  // Selecciona la sección del encabezado de la línea `linea` (desde 0; por defecto, la del cursor).
  seleccionarSeccion(linea) {
    if (!this.current) { notice('Abre una nota primero'); return null; }
    const view = this.editor.view;
    const st = view.state;
    const l = linea ?? st.doc.lineAt(st.selection.main.head).number - 1;
    const r = rangoSeccion(st.doc.toString(), l);
    if (!r) { notice('Pon el cursor dentro de un encabezado o de su contenido', 3000); return null; }
    if (this.mode === 'read') this.setMode('edit');
    view.dispatch({ selection: { anchor: r.from, head: r.to }, effects: EditorView.scrollIntoView(r.from, { y: 'start', yMargin: 40 }) });
    return r;
  }

  // Copia o corta la sección al portapapeles (se puede deshacer con Ctrl+Z).
  async copiarSeccion(linea, cortar = false) {
    const r = this.seleccionarSeccion(linea);
    if (!r) return;
    const view = this.editor.view;
    const texto = view.state.sliceDoc(r.from, r.to);
    let copiado = true;
    try { await navigator.clipboard.writeText(texto); }
    catch { view.focus(); copiado = document.execCommand('copy'); }
    if (!copiado) { notice('No se pudo usar el portapapeles: la sección queda seleccionada, usa Ctrl+C', 4000); return; }
    const resumen = `«${r.titulo}» (${r.lineas} ${r.lineas === 1 ? 'línea' : 'líneas'})`;
    if (cortar && this.current?.doc.file?.readonly) notice(`Archivo de solo lectura: sección ${resumen} copiada, no cortada`, 3500);
    else if (cortar) { view.dispatch({ changes: { from: r.from, to: r.to, insert: '' }, userEvent: 'delete.cut' }); notice(`Sección ${resumen} cortada. Pega donde quieras (Ctrl+Z la devuelve)`, 3500); }
    else notice(`Sección ${resumen} copiada`, 2500);
    view.focus();
  }

  async moverSeccion(linea, modo = 'mover') {
    if (!this.seleccionarSeccion(linea)) return;
    await this.sendSelection(modo);
  }

  menuSeccion(x, y, linea) {
    showMenu(x, y, [
      { label: 'Seleccionar la sección', run: () => { this.seleccionarSeccion(linea); this.editor.view.focus(); } },
      { label: 'Cortar la sección', run: () => this.copiarSeccion(linea, true) },
      { label: 'Copiar la sección', run: () => this.copiarSeccion(linea, false) },
      '-',
      { label: 'Mover a otra nota…', run: () => this.moverSeccion(linea, 'mover') },
      { label: 'Copiar a otra nota…', run: () => this.moverSeccion(linea, 'copiar') },
    ]);
  }

  // ---------- Renombrar una etiqueta en todas las notas ----------
  focusEditor() { this.editor.view.focus(); }

  abrirAjustes(seccion) { openSettings(this, seccion); }

  // Renombra una etiqueta en todas las notas y en las etiquetas base del perfil (.doctext/etiquetas.md).
  async renombrarEtiqueta(viejo, nuevoRaw) {
    const nuevo = normalizarEtiqueta(nuevoRaw);
    if (!ETIQUETA_VALIDA.test(nuevo)) return notice('Nombre no válido: usa letras, números, _ - y / (y al menos una letra)', 4000);
    if (nuevo === viejo) return;
    const v = viejo.toLowerCase();
    const afecta = (t) => t.toLowerCase() === v || t.toLowerCase().startsWith(`${v}/`);
    const enNotas = !!this.index?.tags().some((t) => afecta(t.tag));
    const enBase = this.perfil.etiquetas.some(afecta);
    if (enNotas && (await this.renombrarEtiquetaEnNotas(viejo, nuevo)) === false) return;
    if (enBase) {
      await this.perfil.setEtiquetas(this.perfil.etiquetas.map((t) => (afecta(t) ? nuevo + t.slice(viejo.length) : t)));
      if (!enNotas) notice(`#${viejo} → #${nuevo} en las etiquetas base`);
    }
    this.right.render();
  }

  // Devuelve false si no se hizo (cancelado o imposible).
  async renombrarEtiquetaEnNotas(viejo, nuevo) {
    if (!this.needVault()) return false;
    if (!this.index?.ready) { notice('Espera a que termine de indexar la bóveda'); return false; }
    const sel = [];
    let apariciones = 0;
    for (const path of this.index.notes.keys()) {
      let texto;
      try { texto = await this.textoActual(path); } catch { continue; }
      const cambios = cambiosRenombrarEtiqueta(texto, viejo, nuevo);
      if (cambios.length) { sel.push({ path, matches: cambios }); apariciones += cambios.length; }
    }
    if (!sel.length) { notice(`No se encontró #${viejo} en el texto de las notas`); return false; }
    const existe = this.index.tags().some((t) => t.tag.toLowerCase() === nuevo.toLowerCase() && t.tag.toLowerCase() !== viejo.toLowerCase());
    const nombres = sel.map((g) => stem(g.path));
    const lista = nombres.length <= 8 ? nombres.join(', ') : `${nombres.slice(0, 8).join(', ')} y ${nombres.length - 8} más`;
    const ok = await confirmBox(`Renombrar #${viejo} a #${nuevo} en ${sel.length} ${sel.length === 1 ? 'nota' : 'notas'} (${apariciones} ${apariciones === 1 ? 'aparición' : 'apariciones'}): ${lista}${existe ? `. #${nuevo} ya existe: se unirán` : ''}. Se puede deshacer desde la paleta de comandos.`, { aceptar: 'Renombrar' });
    if (!ok) return false;
    const res = await this.aplicarReemplazos(sel);
    // Comprobación: ninguna nota debería conservar la etiqueta vieja (salvo las que no se pudieron tocar).
    const quedan = [];
    for (const path of this.index.notes.keys()) {
      try { if (cuantasQuedan(await this.textoActual(path), viejo)) quedan.push(stem(path)); } catch { /* se ignora */ }
    }
    if (quedan.length) notice(`Aviso: #${viejo} sigue en ${quedan.length} ${quedan.length === 1 ? 'nota' : 'notas'}: ${quedan.slice(0, 6).join(', ')}${quedan.length > 6 ? '…' : ''}${res.omitidas.length ? ' (algunas habían cambiado mientras tanto)' : ''}`, 9000);
    return true;
  }

  // ---------- Enviar la selección a otras notas ----------
  // Copia o mueve el texto seleccionado a una o varias notas de la bóveda, o a notas nuevas.
  async sendSelection(modo = 'copiar') {
    const doc = this.current?.doc;
    if (!doc) return notice('Abre una nota primero');
    if (!this.needVault()) return;
    const view = this.editor.view;
    const rangos = view.state.selection.ranges.filter((r) => !r.empty);
    if (!rangos.length) return notice('Selecciona primero el texto que quieres enviar');
    const texto = rangos.map((r) => view.state.sliceDoc(r.from, r.to)).join('\n');
    const res = await openSendDialog({ archivos: this.vault.files, excluir: doc.file ? '' : doc.path, texto, modo });
    if (!res) { view.focus(); return; }
    const mover = res.modo === 'mover' && !doc.file?.readonly;
    if (res.modo === 'mover' && !mover) notice('Este archivo es de solo lectura: se copia sin quitarlo del original', 3500);

    const fallos = [];
    let hechos = 0;
    const carpeta = this.targetFolder();
    const origen = this.current; // pestaña y trozos originales, para comprobar que siguen igual antes de quitarlos
    const trozos = rangos.map((r) => ({ from: r.from, to: r.to, texto: view.state.sliceDoc(r.from, r.to) }));
    for (const ruta of res.destinos) {
      try {
        const abierto = this.docs.get(`vault:${ruta}`);
        if (abierto && this.tabsOf(abierto).length) {
          this.editDoc(abierto, cambioDe(planInsercion(this.docText(abierto), texto, res.donde)));
          // Se espera a que llegue al disco: hasta entonces no cuenta como hecho (y el original no se toca).
          const r = await this.flush(abierto);
          if (!r.ok) throw new Error(r.motivo === 'conflicto' ? 'cambió fuera del programa; el texto queda sin guardar en esa nota' : `no se pudo guardar (${r.error || r.motivo}); el texto queda en esa nota sin guardar`);
        } else {
          const actual = await this.vault.read(ruta);
          await this.vault.write(ruta, aplicarPlan(actual, planInsercion(actual, texto, res.donde)));
        }
        hechos++;
      } catch (err) { fallos.push(`${stem(ruta)}: ${err.message}`); }
    }
    for (const nombre of res.nuevas) {
      try { await this.vault.createNote(carpeta, cleanName(nombre) || 'Sin título', `${texto}\n`); hechos++; }
      catch (err) { fallos.push(`${nombre}: ${err.message}`); }
    }
    // Solo se quita del original si llegó a todos los destinos: nunca se pierde texto.
    let quitado = false;
    if (mover && !fallos.length) {
      const sigue = this.current === origen && origen.doc === doc && trozos.every((t) => view.state.sliceDoc(t.from, t.to) === t.texto);
      if (sigue) { view.dispatch({ changes: trozos.map((t) => ({ from: t.from, to: t.to })) }); quitado = true; }
      else fallos.push('la nota original cambió mientras tanto: se ha copiado, pero no se ha quitado del original');
    }
    view.focus();
    const verbo = quitado ? 'Movido' : 'Copiado';
    if (fallos.length) notice(`${hechos ? `${verbo} a ${hechos}, pero ` : ''}${fallos.join('; ')}${quitado ? '' : '. El original no se ha tocado.'}`, 7000);
    else notice(`${verbo} a ${hechos} ${hechos === 1 ? 'nota' : 'notas'}`, 2500);
  }

  // ---------- Saltos, búsqueda y paneles laterales ----------
  async openAt(path, line, range) {
    await this.open(path);
    if (this.docSuelto(path) ? this.current?.doc === this.docSuelto(path) : this.current?.doc.path === path) this.goToLine(line, range);
  }

  goToLine(line, range = [0, 0]) {
    const { view } = this.editor;
    const doc = view.state.doc;
    const l = doc.line(Math.min(Math.max(1, line + 1), doc.lines));
    const from = l.from + Math.min(range[0], l.length);
    const to = l.from + Math.min(range[1], l.length);
    if (this.mode === 'read') this.setMode('edit');
    view.dispatch({ selection: { anchor: from, head: to }, effects: EditorView.scrollIntoView(from, { y: 'center' }) });
    requestAnimationFrame(() => view.focus());
  }

  setSideView(vista) {
    this.sideView = vista;
    $('#sidebar').classList.toggle('view-search', vista === 'search');
    document.querySelectorAll('.side-view').forEach((b) => { const on = b.dataset.view === vista; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  }

  showSearch(consulta, { reemplazar } = {}) {
    this.toggleSidebar(false);
    this.setSideView('search');
    const s = this.editor.view.state;
    const sel = this.editorFocused() ? s.sliceDoc(s.selection.main.from, s.selection.main.to) : '';
    if (reemplazar !== undefined) this.search.setReemplazo(reemplazar);
    this.search.focus(consulta ?? (sel && !sel.includes('\n') ? sel : undefined));
    if (reemplazar) this.search.input.value && this.search.rInput.focus();
  }

  searchFor(consulta) { this.showSearch(consulta); }

  toggleRight(ocultar) {
    const app = $('#app');
    const oculto = ocultar ?? !app.classList.contains('right-hidden');
    app.classList.toggle('right-hidden', oculto);
    if (!matchMedia('(max-width: 760px)').matches) settings.set('panelDerecho', !oculto);
    if (!oculto) this.right?.render();
  }

  showRight(vista) { this.toggleRight(false); this.right.show(vista); }

  setTheme(tema) {
    document.documentElement.dataset.theme = tema;
    settings.set('tema', tema);
    requestAnimationFrame(() => aplicarApariencia());
  }

  toggleSidebar(forzar) {
    $('#app').classList.toggle('side-hidden', forzar ?? !$('#app').classList.contains('side-hidden'));
  }

  closeSidebarOnMobile() {
    if (!matchMedia('(max-width: 760px)').matches) return;
    this.toggleSidebar(true);
    this.toggleRight(true);
  }

  editorFocused() { return !!this.current && this.editor.view.hasFocus; }

  // ---------- Pintado ----------
  renderVaultName() {
    const nombre = this.vault ? this.vault.name : 'Sin bóveda';
    $('#vault-name').textContent = nombre;
    $('#vault-switch').title = `${this.vault?.kind === 'memory' ? 'Bóveda de demostración (en memoria)' : nombre} — cambiar de bóveda`;
    $('#app').classList.toggle('is-demo', this.vault?.kind === 'memory');
    $('#app').classList.toggle('no-vault', !this.vault);
  }

  render() {
    this.groups().forEach((g) => this.renderGroup(g));
    this.renderStatusBar();
    this.right.render();
  }

  // Archivos de texto plano (.txt, .csv, .json…): sin Markdown y siempre en edición.
  esPlano(doc) { const n = doc && !doc.vista ? (doc.file ? doc.file.name : doc.path || '') : ''; return !!n && (isTextoPlano(n) || /\.svg$/i.test(n)); }
  // Para el editor: false (Markdown) o el nombre del archivo de texto plano (su resaltado va por la extensión).
  lenguajeDoc(doc) { return this.esPlano(doc) ? (doc.file ? doc.file.name : doc.path) : false; }

  // Un SVG es una imagen, pero también un texto: se puede abrir en el editor (con resaltado XML).
  async editarComoTexto(path) { await this.open(path, { newTab: true }); }

  renderGroup(g) {
    if (!g) return;
    g.el.classList.toggle('texto-plano', this.esPlano(g.tabs[g.active]?.doc));
    g.el.classList.toggle('no-tabs', !g.tabs.length);
    this.renderTabs(g);
    this.renderPreview(g);
    if (!g.tabs.length) this.renderEmpty(g);
    if (g === this.group) this.renderStatusBar();
    g.ubic?.pintar();
  }

  mostrarMenu(x, y, items) { showMenu(x, y, items); }

  renderAllTabs() { this.groups().forEach((g) => this.renderTabs(g)); }

  renderTabs(g) {
    requestAnimationFrame(() => refrescarTitulo(g.editor.view));
    const th = g.tabs[g.active]?.hist;
    g.el.querySelector('.g-atras').disabled = !th?.atras.length;
    g.el.querySelector('.g-adelante').disabled = !th?.adelante.length;
    g.tabsEl.replaceChildren(...g.tabs.map((t, i) => {
      const el = document.createElement('div');
      const d = t.doc;
      el.className = `tab${i === g.active ? ' active' : ''}${d.dirty ? ' dirty' : ''}${d.conflicto ? ' conflicto' : ''}${d.file ? ' external' : ''}${d.vista ? ' vista' : ''}`;
      el.title = d.vista ? this.docTitle(d) : d.file?.borrador ? 'Nota suelta: se guarda aquí hasta que uses «Guardar como…» (Ctrl+S)' : d.file ? `Archivo externo: ${d.file.name}` : d.path;
      el.draggable = true;
      el.setAttribute('role', 'tab');
      el.setAttribute('aria-selected', String(i === g.active));
      el.tabIndex = i === g.active ? 0 : -1;
      el.setAttribute('aria-label', `${this.docTitle(d)}${d.dirty ? ', sin guardar' : ''}${d.conflicto ? ', cambió fuera' : ''}`);
      el.addEventListener('keydown', (e) => this.teclaPestana(e, g, t));
      el.innerHTML = '<span class="tab-ext" aria-hidden="true">↗</span><span class="tab-name"></span><button class="tab-close" aria-label="Cerrar pestaña">×</button>';
      const hermanas = g.tabs.filter((x) => x.doc === d);
      el.querySelector('.tab-name').textContent = this.docTitle(d) + (hermanas.length > 1 ? ` · ${hermanas.indexOf(t) + 1}` : '');
      el.addEventListener('contextmenu', (e) => this.menuPestana(e, g, t));
      el.addEventListener('mousedown', (e) => {
        if (e.button === 1) { e.preventDefault(); this.closeTab(g, g.tabs.indexOf(t)); return; }
        if (e.button === 0 && !e.target.closest('.tab-close')) this.activate(g, g.tabs.indexOf(t));
      });
      el.querySelector('.tab-close').addEventListener('click', () => this.closeTab(g, g.tabs.indexOf(t)));
      el.addEventListener('dragstart', (e) => {
        this.dragTab = t;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('application/x-folio-tab', String(g.id));
        $('#app').classList.add('dragging-tab');
      });
      el.addEventListener('dragend', () => this.endDrag());
      return el;
    }));
    // Solo se desplaza la tira de pestañas (scrollIntoView movería también la cabecera entera en pantallas estrechas).
    const act = g.tabsEl.querySelector('.active');
    if (act) {
      const r = act.getBoundingClientRect(), c = g.tabsEl.getBoundingClientRect();
      if (r.left < c.left) g.tabsEl.scrollLeft -= c.left - r.left + 8;
      else if (r.right > c.right) g.tabsEl.scrollLeft += r.right - c.right + 8;
    }
    if (this._focoPestana === g) { this._focoPestana = null; act?.focus(); }
    this.renderTitulo(g);
    if (g === this.group) this.renderAbiertas();
  }

  // Teclado en la tira de pestañas (patrón de pestañas de WAI-ARIA): flechas, Inicio/Fin, Supr cierra.
  teclaPestana(e, g, t) {
    const i = g.tabs.indexOf(t), n = g.tabs.length;
    let j = null;
    if (e.key === 'ArrowRight') j = (i + 1) % n;
    else if (e.key === 'ArrowLeft') j = (i - 1 + n) % n;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = n - 1;
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.activate(g, i); return; }
    else if (e.key === 'Delete') { e.preventDefault(); this.closeTab(g, i).then(() => requestAnimationFrame(() => requestAnimationFrame(() => g.tabsEl.querySelector('.tab.active')?.focus()))); return; }
    if (j == null) return;
    e.preventDefault();
    this._focoPestana = g;
    this.activate(g, j, { focus: false });
  }

  // ---- Móvil: título de la nota activa + lista de notas abiertas ----
  renderTitulo(g) {
    const t = g.tabs[g.active];
    g.el.querySelector('.g-titulo-n').textContent = t ? this.docTitle(t.doc) + (t.doc.dirty ? ' •' : '') : 'Sin notas abiertas';
    g.el.querySelector('.g-titulo-c').textContent = g.tabs.length > 1 ? String(g.tabs.length) : '';
  }

  menuAbiertas(g, anchor) {
    const items = g.tabs.map((t, i) => ({
      label: `${i === g.active ? '✓ ' : '   '}${this.docTitle(t.doc)}${t.doc.dirty ? ' •' : ''}`,
      run: () => this.activate(g, i),
    }));
    if (g.previa && g.tabs.includes(g.previa)) { items.push('-'); items.push({ label: '↩ Nota anterior', run: () => this.notaAnterior(g) }); }
    if (g.tabs.length) items.push({ label: '✕ Cerrar esta nota', run: () => this.closeTab(g, g.active) });
    if (!items.length) items.push({ label: 'No hay notas abiertas', run: () => {} });
    const r = anchor.getBoundingClientRect();
    showMenu(r.left, r.bottom + 4, items);
  }

  notaAnterior(g = this.group) {
    const i = g?.previa ? g.tabs.indexOf(g.previa) : -1;
    if (i >= 0) this.activate(g, i);
  }

  renderAbiertas() {
    const g = this.group, cont = document.querySelector('#abiertas');
    if (!g || !cont) return;
    const plegado = !!settings.get('abiertasPlegado', false);
    cont.classList.toggle('plegado', plegado);
    cont.querySelector('.abiertas-cab').setAttribute('aria-expanded', String(!plegado));
    cont.querySelector('.abiertas-n').textContent = g.tabs.length ? String(g.tabs.length) : '';
    cont.hidden = !g.tabs.length;
    cont.querySelector('.abiertas-lista').replaceChildren(...g.tabs.map((t, i) => {
      const fila = document.createElement('div');
      fila.className = `abierta${i === g.active ? ' on' : ''}${t.doc.dirty ? ' dirty' : ''}`;
      fila.setAttribute('role', 'listitem');
      fila.innerHTML = '<button class="abierta-n"></button><button class="abierta-x" aria-label="Cerrar">×</button>';
      const nombre = fila.querySelector('.abierta-n');
      nombre.textContent = this.docTitle(t.doc);
      nombre.title = t.doc.vista ? '' : (t.doc.file ? t.doc.file.name : t.doc.path);
      nombre.addEventListener('click', () => { this.activate(g, g.tabs.indexOf(t)); this.closeSidebarOnMobile(); });
      fila.querySelector('.abierta-x').addEventListener('click', (e) => { e.stopPropagation(); this.closeTab(g, g.tabs.indexOf(t)); });
      return fila;
    }));
  }

  renderStatusBar() {
    const tv = this.currentTab;
    if (tv?.doc.vista) {
      this.renderWords();
      this.renderSave('');
      $('#st-path').textContent = this.docTitle(tv.doc);
      document.title = `${this.docTitle(tv.doc)} — DOCText`;
      return;
    }
    const t = this.current;
    const d = t?.doc;
    this.renderWords();
    this.renderSave(d?.dirty ? 'Sin guardar' : t ? (d.file?.readonly ? 'Solo lectura' : this.textoGuardado(d)) : '');
    $('#st-path').textContent = !t ? '' : d.file ? `Archivo externo · ${d.file.name}${d.file.readonly ? ' · solo lectura' : ''}` : d.path;
    document.title = t ? `${this.docTitle(d)} — DOCText` : 'DOCText';
  }

  // Panel sin pestañas: con bóveda, accesos rápidos; sin bóveda, la lista para elegir.
  async renderEmpty(g) {
    const boton = (texto, run, cmd) => {
      const b = document.createElement('button');
      b.className = 'link-btn';
      b.textContent = texto;
      const hk = cmd && this.commands.hotkeys(cmd)[0];
      if (hk) b.appendChild(Object.assign(document.createElement('kbd'), { textContent: showHotkey(hk) }));
      b.addEventListener('click', run);
      return b;
    };
    const titulo = (t) => Object.assign(document.createElement('div'), { className: 'empty-title', textContent: t });
    const partes = [];
    if (this.vault) {
      partes.push(titulo('Ninguna nota abierta'),
        boton('Nueva nota', () => this.commands.run('nueva-nota'), 'nueva-nota'),
        boton('Nota nueva en blanco', () => this.commands.run('nota-suelta'), 'nota-suelta'),
        boton('Abrir nota', () => this.commands.run('abrir-rapido'), 'abrir-rapido'),
        boton(AndroidAdapter.supported() ? 'Abrir archivo (OneDrive…)' : 'Abrir archivo externo', () => this.commands.run('abrir-archivo'), 'abrir-archivo'),
        boton('Paleta de comandos', () => this.commands.run('paleta'), 'paleta'));
    } else {
      partes.push(titulo('Ninguna bóveda abierta'));
      const bovedas = await this.listaBovedas();
      const sueltas = (await listaBorradores()).filter((b) => !b.vacio).slice(0, 8);
      if (this.vault || g.tabs.length) return;
      partes.push(boton('Nota suelta nueva', () => this.commands.run('nota-suelta'), 'nota-suelta'));
      if (sueltas.length) {
        partes.push(Object.assign(document.createElement('div'), { className: 'empty-sub', textContent: 'Notas sueltas sin guardar en un archivo' }));
        sueltas.forEach((b) => partes.push(boton(b.nombre, () => this.abrirBorrador(b))));
      }
      if (bovedas.length) {
        partes.push(Object.assign(document.createElement('div'), { className: 'empty-sub', textContent: 'Tus bóvedas' }));
        bovedas.forEach((b) => partes.push(boton(b.name, () => b.abrir())));
        partes.push(Object.assign(document.createElement('div'), { className: 'empty-sub', textContent: 'Más' }));
      }
      partes.push(
        boton('Añadir carpeta como bóveda…', () => this.addVault()),
        boton(AndroidAdapter.supported() ? 'Abrir archivo (OneDrive…)' : 'Abrir archivo externo…', () => this.commands.run('abrir-archivo'), 'abrir-archivo'),
        boton('Bóveda de demostración', () => this.commands.run('demo')));
    }
    g.emptyEl.replaceChildren(...partes);
  }

  renderWords() {
    const el = $('#st-words');
    if (!this.current) { el.textContent = ''; el.classList.remove('sel'); return; }
    const estado = this.editor.view.state;
    const total = contarTexto(estado.doc.toString());
    const sel = estado.selection.ranges.filter((r) => !r.empty);
    const nf = (n) => n.toLocaleString('es');
    if (sel.length) {
      const s = contarTexto(sel.map((r) => estado.sliceDoc(r.from, r.to)).join('\n'));
      el.textContent = `${nf(s.palabras)} de ${nf(total.palabras)} palabras · ${nf(s.caracteres)} car. seleccionados`;
      el.classList.add('sel');
    } else {
      el.textContent = `${nf(total.palabras)} palabras · ${nf(total.caracteres)} caracteres`;
      el.classList.remove('sel');
    }
  }

  renderSave(texto) {
    const el = $('#st-save');
    el.textContent = texto;
    el.dataset.state = texto === 'Guardado' ? 'ok' : texto === 'Solo lectura' || texto === 'Descargado' ? '' : texto ? 'pending' : '';
  }

  renderHints() {
    document.querySelectorAll('[data-cmd]').forEach((b) => {
      const base = b.dataset.label || b.title || '';
      b.dataset.label = base;
      const hk = this.commands.hotkeys(b.dataset.cmd)[0];
      b.title = hk ? `${base} (${showHotkey(hk)})` : base;
    });
    document.querySelectorAll('.mode-switch button[data-mode]').forEach((b) => {
      const base = b.dataset.label || b.title;
      b.dataset.label = base;
      const hk = this.commands.hotkeys('alternar-modo')[0];
      b.title = hk && b.dataset.mode !== 'split' ? `${base} (${showHotkey(hk)})` : base;
    });
    this.groups().forEach((g) => { if (!g.tabs.length) this.renderEmpty(g); });
  }

  // ---------- Adjuntos: pegar, soltar y elegir archivos ----------
  alPegarArchivos(e, view) {
    const files = [...(e.clipboardData?.files || [])].filter(esIncrustable);
    if (!files.length) return false;
    // Al copiar celdas de Excel el portapapeles trae también una imagen: si hay texto, manda el texto (tablas).
    if ((e.clipboardData.getData('text/plain') || '').trim()) return false;
    e.preventDefault();
    this.adjuntarArchivos(files, view);
    return true;
  }

  // Texto que parece copiado de un PDF: se pega tal cual y se ofrece limpiarlo (o se limpia solo, según Ajustes).
  alPegarTexto(e, view) {
    const modo = settings.get('pegarPDF', 'preguntar');
    if (modo === 'no') return false;
    const plano = (e.clipboardData?.getData('text/plain') || '').replace(/\r\n?/g, '\n');
    if (!Texto.pareceDePDF(plano) || enBloqueCodigo(view.state, view.state.selection.main.from)) return false;
    e.preventDefault();
    const sel = view.state.selection.main;
    view.dispatch({ changes: { from: sel.from, to: sel.to, insert: plano }, selection: { anchor: sel.from + plano.length }, scrollIntoView: true, userEvent: 'input.paste' });
    const desde = sel.from;
    const limpiar = async () => {
      if (this.editor.view !== view || view.state.sliceDoc(desde, desde + plano.length) !== plano) { notice('El texto pegado ya ha cambiado: selecciónalo y usa «Texto: limpiar texto copiado de PDF»', 4500); return; }
      let r = Texto.limpiarPDF(plano);
      let nuevo = r.texto;
      if (r.dudas.length) { nuevo = await dialogoLimpiar(plano); if (nuevo == null) return; if (view.state.sliceDoc(desde, desde + plano.length) !== plano) return; }
      // Paso aparte en el historial: Ctrl+Z vuelve al texto tal como se pegó.
      view.dispatch({ changes: { from: desde, to: desde + plano.length, insert: nuevo }, selection: { anchor: desde + nuevo.length }, annotations: isolateHistory.of('full'), userEvent: 'input' });
      view.focus();
    };
    if (modo === 'siempre') limpiar();
    else notice('Parece texto copiado de un PDF.', 7000, { texto: 'Limpiar', run: limpiar });
    return true;
  }

  // Aplica una orden de texto a la selección (ampliada a líneas completas si `lineas`). Sin selección:
  // 'siguiente' = la línea y la de debajo, 'bloque' = las líneas seguidas sin blancos alrededor del cursor, 'nota' = toda.
  transformar(view, fn, { lineas = true, sinSeleccion = 'bloque' } = {}) {
    const st = view.state, doc = st.doc, sel = st.selection.main;
    let from, to;
    if (!sel.empty) {
      from = sel.from; to = sel.to;
      if (lineas) { from = doc.lineAt(from).from; const lt = doc.lineAt(to); to = to === lt.from && to > from ? to - 1 : lt.to; }
    } else if (sinSeleccion === 'siguiente') {
      const l = doc.lineAt(sel.head);
      if (l.number >= doc.lines) { notice('No hay línea siguiente', 1800); return false; }
      from = l.from; to = doc.line(l.number + 1).to;
    } else if (sinSeleccion === 'bloque') {
      let a = doc.lineAt(sel.head);
      if (!a.text.trim()) { notice('Pon el cursor en el texto o selecciónalo', 2500); return false; }
      let b = a;
      while (a.number > 1 && doc.line(a.number - 1).text.trim()) a = doc.line(a.number - 1);
      while (b.number < doc.lines && doc.line(b.number + 1).text.trim()) b = doc.line(b.number + 1);
      from = a.from; to = b.to;
    } else if (sinSeleccion === 'nota') { from = 0; to = doc.length; }
    else { notice('Selecciona primero el texto', 2500); return false; }
    const antes = st.sliceDoc(from, to);
    const despues = fn(antes);
    if (despues == null) return false;
    if (despues === antes) { notice('No había nada que cambiar', 1800); return false; }
    view.dispatch({ changes: { from, to, insert: despues }, selection: { anchor: from, head: from + despues.length }, scrollIntoView: true, userEvent: 'input' });
    view.focus();
    return true;
  }

  async limpiarTextoPDF(view) {
    const sel = view.state.selection.main;
    const from = sel.empty ? 0 : sel.from, to = sel.empty ? view.state.doc.length : sel.to;
    const original = view.state.sliceDoc(from, to);
    const nuevo = await dialogoLimpiar(original);
    if (nuevo == null || nuevo === original) return;
    if (view.state.sliceDoc(from, to) !== original) { notice('La nota cambió mientras tanto: no se ha tocado', 3000); return; }
    view.dispatch({ changes: { from, to, insert: nuevo }, selection: { anchor: from, head: from + nuevo.length }, scrollIntoView: true, userEvent: 'input' });
    view.focus();
  }

  alSoltarArchivos(e, view) {
    const todos = [...(e.dataTransfer?.files || [])];
    if (!todos.length || !todos.every(esIncrustable)) return false;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    this.adjuntarArchivos(todos, view, pos);
    return true;
  }

  async adjuntarArchivos(files, view = this.editor.view, pos = null) {
    const t = this.current;
    if (!this.vault || !t || t.doc.file) { notice('Para adjuntar archivos hace falta una nota de una bóveda', 3500); return; }
    try {
      const md = await guardarAdjuntos(this.vault, t.doc.path, files);
      const sel = pos == null ? view.state.selection.main : { from: pos, to: pos };
      view.dispatch({ changes: { from: sel.from, to: sel.to, insert: md }, selection: { anchor: sel.from + md.length }, userEvent: 'input.paste' });
      notice(files.length === 1 ? 'Guardado en «adjuntos»' : `${files.length} archivos guardados en «adjuntos»`, 2000);
    } catch (err) { notice(`No se pudo guardar el adjunto: ${err.message}`, 4000); }
  }

  elegirAdjuntos() {
    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.multiple = true;
    entrada.accept = 'image/*,audio/*,video/*,application/pdf';
    entrada.addEventListener('change', () => { if (entrada.files.length) this.adjuntarArchivos([...entrada.files]); });
    entrada.click();
  }

  // ---------- Menú contextual del explorador ----------
  contextMenu(e, { path, kind }) {
    if (!this.vault) return;
    const items = [];
    const carpeta = kind === 'folder' ? path : dirname(path);
    if (kind === 'attachment' && tipoAdjunto(path) === 'audio') {
      items.push({ label: 'Reproducir', run: () => this.reproductor.reproducir(path) });
      items.push({ label: 'Reproducir desde el principio', run: () => this.reproductor.reproducir(path, { desdeCero: true }) });
      items.push({ label: 'Abrir en una pestaña', run: () => this.openAdjunto(path) });
    } else if (kind === 'attachment') {
      items.push({ label: 'Abrir', run: () => this.openAdjunto(path) });
      items.push({ label: 'Abrir a la derecha', run: () => this.openAdjunto(path, { split: 'right' }) });
      if (/\.svg$/i.test(path)) items.push({ label: 'Editar como texto', run: () => this.editarComoTexto(path) });
      items.push({ label: 'Copiar enlace', run: () => navigator.clipboard?.writeText(`![[${this.vault.attachmentLinkText(path)}]]`).then(() => notice('Enlace copiado', 1500)).catch(() => {}) });
      items.push('-');
    }
    if (kind === 'file') {
      items.push({ label: 'Abrir en pestaña nueva', run: () => this.open(path, { newTab: true }) });
      items.push({ label: 'Abrir a la derecha', run: () => this.openInSplit(path, 'right') });
      items.push({ label: 'Abrir abajo', run: () => this.openInSplit(path, 'down') });
      items.push('-');
    }
    items.push({ label: 'Nueva nota aquí', run: () => this.newNote(carpeta) });
    items.push({ label: 'Nueva carpeta aquí', run: () => this.newFolder(carpeta) });
    if (path) {
      items.push('-');
      items.push({ label: 'Renombrar…', run: () => this.rename(path, kind) });
      items.push({ label: 'Mover a…', run: () => this.elegirCarpeta(path, kind) });
      if (this.vault?.adapter instanceof AndroidAdapter && this.vault.adapter.esSuelto(path)) items.push({ label: 'Quitar de la lista', run: () => this.vault.remove(path) });
      else items.push({ label: 'Eliminar', danger: true, run: () => this.remove(path, kind) });
    }
    showMenu(e.clientX, e.clientY, items);
  }

  // Mueve una nota, un adjunto o una carpeta a otra carpeta ('' = la raíz), con sus enlaces.
  async moverA(path, kind, carpeta) {
    if (!this.vault) return;
    const nombre = basename(path);
    const destino = carpeta ? join(carpeta, nombre) : nombre;
    if (destino === path) return;
    if (kind === 'folder' && (carpeta === path || carpeta.startsWith(`${path}/`))) { notice('Una carpeta no se puede mover dentro de sí misma', 3000); return; }
    const ocupado = kind === 'folder' ? this.vault.folders.includes(destino) : [...this.vault.files, ...(this.vault.attachments || [])].includes(destino);
    if (ocupado) { notice(`Ya hay «${nombre}» en ${carpeta || 'la raíz'}`, 3500); return; }
    await this.renameWithLinks(path, destino, kind);
    if (carpeta) { this.explorer.abiertas.add(carpeta); this.explorer.render(); }
    notice(`«${kind === 'file' ? stem(path) : nombre}» → ${carpeta || 'raíz'}`, 2000);
  }

  // «Mover a…»: lista de carpetas con buscador (sirve también en el móvil, donde no se arrastra).
  elegirCarpeta(path, kind) {
    const actual = dirname(path);
    const carpetas = ['', ...this.vault.folders].filter((c) => c !== actual && !(kind === 'folder' && (c === path || c.startsWith(`${path}/`))));
    openSwitcher({
      placeholder: `Mover «${basename(path)}» a…`,
      emptyText: 'Ninguna carpeta coincide',
      items: (q) => carpetas
        .map((c) => ({ c, s: fuzzyScore(q, c || 'raíz') }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => (q ? b.s - a.s : collator.compare(a.c, b.c)))
        .map(({ c }) => ({ label: c ? basename(c) : '/ (raíz de la bóveda)', detail: c ? dirname(c) : '', run: () => this.moverA(path, kind, c) })),
    });
  }

  async openInSplit(path, lado) {
    const nuevo = this.createGroup(this.mode);
    this.layout.insert(this.group, nuevo, lado);
    this.focusGroup(nuevo);
    await this.open(path, { group: nuevo });
    if (!nuevo.tabs.length) this.removeGroup(nuevo);
  }

  // ---------- Comandos ----------
  registerCommands() {
    const d = this.isDesktop;
    const c = (id, name, run, hotkeys = [], when) => this.commands.add({ id, name, run, hotkeys, when });
    const enEditor = () => this.editorFocused();
    const v = () => this.editor.view;
    c('abrir-rapido', 'Apertura rápida de notas', () => this.quickOpen(), ['Mod+O']);
    c('ir-carpeta', 'Ir a una carpeta del explorador', () => this.carpetasRapido(), ['Mod+Alt+G']);
    c('paleta', 'Paleta de comandos', () => this.commandPalette(), ['Mod+P']);
    c('ajustes', 'Abrir ajustes', () => openSettings(this, 'bovedas'), ['Mod+,']);
    c('ajustes-plugins', 'Gestionar plugins', () => openSettings(this, 'plugins'));
    c('ajustes-datos', 'Ajustes de datos (.doctext)', () => openSettings(this, 'datos'));
    c('emojis', 'Insertar emoji o símbolo', () => abrirEmojis(this), ['Mod+Alt+.']);
    registrarOrdenesAudio(this, c);
    c('recargar-plugins', 'Recargar plugins', () => this.plugins.recargar());
    c('atajos', 'Configurar atajos de teclado', () => openSettings(this, 'atajos'));
    c('nueva-nota', 'Nueva nota', () => this.newNote(), [d ? 'Mod+N' : 'Mod+Alt+N']);
    c('nueva-carpeta', 'Nueva carpeta', () => this.newFolder());
    c('nota-suelta', 'Nota suelta nueva (en blanco)', () => this.notaSuelta(), [d ? 'Mod+Shift+N' : 'Mod+Alt+D']);
    c('guardar-como', 'Guardar como…', () => this.guardarComo(), ['Mod+Shift+S'], () => !!this.current);
    if (puedeCompartir()) c('compartir', 'Compartir la nota…', () => this.compartir(), [], () => !!this.current);
    c('abrir-borrador', 'Abrir una nota suelta guardada aquí…', () => this.elegirBorrador());
    c('anadir-boveda', 'Añadir carpeta como bóveda…', () => this.addVault());
    c('cambiar-boveda', 'Cambiar de bóveda…', () => this.switchVault(), ['Mod+Alt+O']);
    c('cerrar-boveda', 'Cerrar la bóveda actual', () => this.closeVault());
    c('abrir-archivo', AndroidAdapter.supported() ? 'Abrir archivo…' : 'Abrir archivo externo…', () => (AndroidAdapter.supported() ? this.abrirArchivoAndroid() : this.openExternal()), ['Mod+Shift+O']);
    c('demo', 'Abrir la bóveda de demostración', () => this.loadVault(new MemoryAdapter('Demostración', DEMO_FILES)));
    c('guardar', 'Guardar', () => this.saveActive(), ['Mod+S']);
    if (AndroidAdapter.supported()) c('android-notas-app', 'Mostrar u ocultar las notas guardadas en la app', async () => {
      AndroidAdapter.mostrarInternas(!AndroidAdapter.internasVisibles());
      if (this.vault?.adapter instanceof AndroidAdapter) await this.vault.refresh();
      notice(AndroidAdapter.internasVisibles() ? 'Se ven las notas guardadas en la app' : 'Las notas guardadas en la app ya no se ven (siguen ahí)', 3000);
    });
    c('duplicar-pestana', 'Duplicar pestaña (misma nota en otra pestaña)', () => this.duplicarPestana(), ['Mod+Alt+Shift+D'], () => !!this.current);
    c('cerrar-pestana', 'Cerrar pestaña', () => this.closeTab(), [d ? 'Mod+W' : 'Mod+Alt+W']);
    c('historial-nota', 'Historial de la nota (versiones anteriores)', () => { const t = this.current; if (!t || t.doc.vista || t.doc.file) { notice('El historial es de las notas de una bóveda', 2500); return; } abrirHistorial(this, t.doc.path); });
    c('notas-borradas', 'Recuperar una nota borrada (desde el historial)…', () => this.notasBorradas());
    c('comparar-con-nota', 'Comparar con otra nota…', () => this.compararCon());
    c('comparar-portapapeles', 'Comparar con el portapapeles', () => this.compararPortapapeles());
    c('reabrir-pestana', 'Reabrir la última pestaña cerrada', () => this.reabrirCerrada(), [d ? 'Mod+Shift+T' : 'Mod+Alt+Shift+T']);
    c('cerrar-otras', 'Cerrar las demás pestañas', () => this.group && this.cerrarVarias(this.group, this.group.tabs.filter((x) => x !== this.group.tabs[this.group.active])));
    c('cerrar-derecha', 'Cerrar las pestañas de la derecha', () => this.group && this.cerrarVarias(this.group, this.group.tabs.slice(this.group.active + 1)));
    c('cerrar-guardadas', 'Cerrar las pestañas guardadas', () => this.group && this.cerrarVarias(this.group, this.group.tabs.filter((x) => !x.doc.dirty && !x.doc.conflicto)));
    c('atras', 'Atrás (nota anterior en esta pestaña)', () => this.navegar(-1), [d ? 'Mod+Alt+ArrowLeft' : 'Alt+ArrowLeft']);
    c('adelante', 'Adelante (nota siguiente en esta pestaña)', () => this.navegar(1), [d ? 'Mod+Alt+ArrowRight' : 'Alt+ArrowRight']);
    c('pestana-siguiente', 'Pestaña siguiente', () => this.cycleTab(1), [d ? 'Mod+Tab' : 'Mod+Alt+ArrowRight']);
    c('pestana-anterior', 'Pestaña anterior', () => this.cycleTab(-1), [d ? 'Mod+Shift+Tab' : 'Mod+Alt+ArrowLeft']);
    c('nota-anterior', 'Volver a la nota anterior', () => this.notaAnterior(), ['Mod+Alt+B']);
    c('dividir-derecha', 'Dividir a la derecha', () => this.splitGroup(this.group, 'right'), ['Mod+Alt+V']);
    c('dividir-abajo', 'Dividir abajo', () => this.splitGroup(this.group, 'down'), ['Mod+Alt+H']);
    c('panel-siguiente', 'Ir al panel siguiente', () => this.cycleGroup(1), ['Mod+Alt+PageDown']);
    c('panel-anterior', 'Ir al panel anterior', () => this.cycleGroup(-1), ['Mod+Alt+PageUp']);
    c('mover-pestana-panel', 'Mover pestaña al panel siguiente', () => this.moveTabToNextGroup(), ['Mod+Alt+M']);
    c('cerrar-panel', 'Cerrar panel', () => this.closeGroup());
    c('juntar-paneles', 'Juntar todos los paneles', () => this.mergeGroups());
    c('alternar-modo', 'Alternar edición y lectura', () => this.setMode(this.mode === 'edit' ? 'read' : 'edit'), ['Mod+E']);
    c('modo-edicion', 'Modo edición', () => this.setMode('edit'));
    c('modo-lado', 'Modo lado a lado', () => this.setMode('split'));
    c('modo-lectura', 'Modo lectura', () => this.setMode('read'));
    c('renombrar', 'Renombrar nota actual', () => this.current && !this.current.doc.file && this.rename(this.current.doc.path), ['F2'], () => !document.activeElement?.classList?.contains('rp-tag'));
    c('eliminar', 'Eliminar nota actual', () => this.current && !this.current.doc.file && this.remove(this.current.doc.path));
    c('tema', 'Cambiar tema claro / oscuro', () => this.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
    c('cuentas-atras', 'Mostrar u ocultar las cuentas atrás', () => this.cuentas.alternar());
    c('explorador', 'Mostrar u ocultar el explorador', () => this.toggleSidebar(), ['Mod+Alt+B']);
    c('ajuste-linea', 'Alternar ajuste de línea', () => { this.setWrap(); notice(`Ajuste de línea ${this.wrap ? 'activado' : 'desactivado'}`, 1500); }, ['Alt+Z']);
    c('letra-mayor', 'Aumentar el tamaño de letra', () => notice(`Tamaño de letra: ${this.setTamano(this.tamano + 1)} px`, 1200));
    c('letra-menor', 'Reducir el tamaño de letra', () => notice(`Tamaño de letra: ${this.setTamano(this.tamano - 1)} px`, 1200));
    c('numeros-linea', 'Mostrar u ocultar números de línea', () => { this.setNumeros(); notice(`Números de línea ${this.numeros ? 'activados' : 'desactivados'}`, 1500); });
    c('recargar', 'Recargar archivos de la bóveda', () => this.vault?.refresh());
    c('negrita', 'Negrita', () => wrapWith('**')(v()), ['Mod+B'], enEditor);
    c('cursiva', 'Cursiva', () => wrapWith('*')(v()), ['Mod+I'], enEditor);
    c('tachado', 'Tachado', () => wrapWith('~~')(v()), [], enEditor);
    c('resaltar', 'Resaltado (==texto==)', () => wrapWith('==')(v()), ['Mod+Alt+J'], enEditor);
    c('menu-barra', 'Insertar bloque o elemento (menú «/»)', () => pedirBarra(v()), [], enEditor);
    c('insertar-llamada', 'Insertar llamada (elegir tipo)', () => pedirLlamada(v(), startCompletion), ['Mod+Alt+K'], enEditor);
    c('abrir-enlace', 'Abrir el enlace bajo el cursor', () => this.abrirEnlace(enlaceEnCursor(v())), ['Alt+Enter'], enEditor);
    c('pegar-texto-plano', 'Pegar como texto plano (sin convertir enlaces)', () => pegarTextoPlano(v()).catch(() => notice('El navegador no permite leer el portapapeles: usa Ctrl+Mayús+V', 3500)), [], enEditor);
    c('insertar-adjunto', 'Adjuntar imagen, audio, vídeo o PDF…', () => this.elegirAdjuntos(), [], enEditor);
    c('codigo', 'Código en línea', () => wrapWith('`')(v()), [], enEditor);
    c('casilla', 'Insertar o marcar casilla', () => toggleCheckbox(v()), ['Mod+L'], enEditor);
    c('buscar-global', 'Buscar en todas las notas', () => this.showSearch(undefined, { reemplazar: false }), ['Mod+Shift+F']);
    c('reemplazar-global', 'Buscar y reemplazar en todas las notas', () => this.showSearch(undefined, { reemplazar: true }), ['Mod+Shift+H']);
    c('deshacer-reemplazo-global', 'Deshacer el último reemplazo en varias notas', () => this.deshacerReemplazoGlobal().then(() => this.search.run()));
    c('mostrar-archivos', 'Mostrar el explorador de archivos', () => { this.toggleSidebar(false); this.setSideView('files'); }, ['Mod+Shift+E']);
    c('panel-derecho', 'Mostrar u ocultar el panel derecho', () => this.toggleRight(), ['Mod+Alt+R']);
    c('ver-enlaces', 'Ver enlaces de la nota', () => this.showRight('enlaces'));
    c('ver-esquema', 'Ver esquema de la nota', () => this.showRight('esquema'));
    c('ver-etiquetas', 'Ver etiquetas', () => this.showRight('etiquetas'));
    c('buscar-esquema', 'Buscar en el esquema de la nota', () => this.right.focusSearch('esquema'), ['Mod+Alt+E']);
    c('buscar-etiquetas', 'Buscar o renombrar etiquetas', () => this.right.focusSearch('etiquetas'));
    c('buscar-enlaces', 'Filtrar los enlaces de la nota', () => this.right.focusSearch('enlaces'));
    c('insertar-enlace', 'Insertar enlace', () => insertLink(v()), ['Mod+K'], enEditor);
    c('insertar-tabla', 'Insertar tabla', () => insertTable(v()), [], () => !!this.current);
    c('alinear-tabla', 'Alinear columnas de la tabla', () => tableOps.align(v()) || notice('Pon el cursor dentro de una tabla'), ['Mod+Alt+T'], () => !!this.current);
    const enTabla = () => !!this.current && inTable(v());
    for (const [id, nombre, op, atajos] of TABLE_COMMANDS) c(id, nombre, () => tableOps[op](v()) || notice('Pon el cursor dentro de una tabla'), atajos, enTabla);
    c('lista-vinetas', 'Lista con viñetas', () => toggleLinePrefix('bullet')(v()), [], enEditor);
    c('lista-numerada', 'Lista numerada', () => toggleLinePrefix('number')(v()), [], enEditor);
    c('cita', 'Cita', () => toggleLinePrefix('quote')(v()), [], enEditor);
    for (let n = 1; n <= 6; n++) c(`encabezado-${n}`, `Encabezado ${n}`, () => setHeading(n)(v()), [], enEditor);
    c('texto-normal', 'Quitar encabezado (texto normal)', () => setHeading(0)(v()), [], enEditor);
    c('mover-linea-arriba', 'Mover línea o elemento de lista arriba', () => (moverItem(v(), -1) || moveLineUp(v())), ['Alt+ArrowUp'], enEditor);
    c('mover-linea-abajo', 'Mover línea o elemento de lista abajo', () => (moverItem(v(), 1) || moveLineDown(v())), ['Alt+ArrowDown'], enEditor);
    c('duplicar-linea', 'Duplicar línea', () => copyLineDown(v()), ['Alt+Shift+ArrowDown'], enEditor);
    c('borrar-linea', 'Borrar línea', () => deleteLine(v()), ['Mod+Shift+K'], enEditor);
    c('cursor-arriba', 'Añadir cursor en la línea de arriba', () => addCursorAbove(v()), ['Mod+Alt+ArrowUp'], enEditor);
    c('cursor-abajo', 'Añadir cursor en la línea de abajo', () => addCursorBelow(v()), ['Mod+Alt+ArrowDown'], enEditor);
    c('seleccionar-siguiente', 'Añadir la siguiente aparición a la selección', () => selectNextOccurrence(v()), ['Mod+D'], enEditor);
    c('seleccionar-todas', 'Seleccionar todas las apariciones', () => selectSelectionMatches(v()), ['Mod+Shift+L'], enEditor);
    c('deshacer', 'Deshacer', () => undo(v()), [], enEditor);
    c('rehacer', 'Rehacer', () => redo(v()), [], enEditor);
    c('sangrar', 'Sangrar', () => (sangrarItem(v(), true) || indentMore(v())), [], enEditor);
    c('desangrar', 'Quitar sangría', () => (sangrarItem(v(), false) || indentLess(v())), [], enEditor);
    c('plegar', 'Plegar o desplegar el bloque actual', () => alternarPlegado(v()), ['Mod+Alt+['], enEditor);
    c('plegar-todo', 'Plegar todos los encabezados y listas', () => plegarTodo(v(), true), [], enEditor);
    c('desplegar-todo', 'Desplegar todo', () => plegarTodo(v(), false), [], enEditor);
    c('flechas-plegado', 'Mostrar u ocultar las flechas de plegado', () => { this.setPlegado(); notice(`Flechas de plegado ${this.plegado ? 'activadas' : 'desactivadas'}`, 1500); });
    c('cursor-izq', 'Mover el cursor a la izquierda', () => cursorCharLeft(v()), [], enEditor);
    c('cursor-der', 'Mover el cursor a la derecha', () => cursorCharRight(v()), [], enEditor);
    c('seleccionar-linea', 'Seleccionar la línea', () => selectLine(v()), [], enEditor);
    c('insertar-wikilink', 'Insertar enlace a nota [[ ]]', () => insertWikilink(v()), [], enEditor);
    c('insertar-etiqueta', 'Insertar etiqueta #', () => insertTag(v()), [], enEditor);
    c('ocultar-teclado', 'Ocultar el teclado', () => document.activeElement?.blur(), [], enEditor);
    const tx = (fn, o) => () => this.transformar(v(), fn, o);
    c('texto-unir-lineas', 'Texto: unir líneas (todo en una línea)', tx(Texto.unirLineas, { sinSeleccion: 'siguiente' }), [], enEditor);
    c('texto-unir-parrafos', 'Texto: unir párrafos (cada párrafo en una línea)', tx(Texto.unirParrafos), [], enEditor);
    c('texto-ordenar-az', 'Texto: ordenar líneas A→Z', tx((t) => Texto.ordenarLineas(t, 'az')), [], enEditor);
    c('texto-ordenar-za', 'Texto: ordenar líneas Z→A', tx((t) => Texto.ordenarLineas(t, 'za')), [], enEditor);
    c('texto-ordenar-fecha', 'Texto: ordenar líneas por fecha (antiguas primero)', tx((t) => Texto.ordenarLineas(t, 'fecha')), [], enEditor);
    c('texto-ordenar-fecha-desc', 'Texto: ordenar líneas por fecha (recientes primero)', tx((t) => Texto.ordenarLineas(t, 'fecha-desc')), [], enEditor);
    c('texto-quitar-vacias', 'Texto: quitar líneas en blanco', tx(Texto.quitarLineasEnBlanco, { sinSeleccion: 'exigir' }), [], enEditor);
    c('texto-comillas-es', 'Texto: comillas españolas «»', tx((t) => Texto.normalizarComillas(t, '«»'), { lineas: false, sinSeleccion: 'nota' }), [], enEditor);
    c('texto-comillas-rectas', 'Texto: comillas rectas ""', tx((t) => Texto.normalizarComillas(t, '""'), { lineas: false, sinSeleccion: 'nota' }), [], enEditor);
    c('csv-a-tabla', 'Tabla: convertir el CSV seleccionado en tabla', () => this.transformar(v(), (t) => csvATabla(t) ?? (notice('Eso no parece CSV: hacen falta 2 o más líneas con el mismo número de separadores (; , o tabulador)', 4500), null), { sinSeleccion: 'bloque' }), [], enEditor);
    c('texto-limpiar-pdf', 'Texto: limpiar texto copiado de PDF', () => this.limpiarTextoPDF(v()), [], enEditor);
    c('a-mayusculas', 'Texto a MAYÚSCULAS', () => transformarTexto('mayusculas')(v()), [], enEditor);
    c('a-minusculas', 'Texto a minúsculas', () => transformarTexto('minusculas')(v()), [], enEditor);
    c('a-oracion', 'Texto a tipo oración', () => transformarTexto('oracion')(v()), [], enEditor);
    c('a-camel', 'Texto a camelCase', () => transformarTexto('camel')(v()), [], enEditor);
    c('seleccionar-seccion', 'Seleccionar el encabezado y su contenido', () => { this.seleccionarSeccion(); this.editor.view.focus(); }, ['Mod+Alt+S'], () => !!this.current);
    c('cortar-seccion', 'Cortar el encabezado y su contenido', () => this.copiarSeccion(undefined, true), ['Mod+Alt+X'], () => !!this.current);
    c('copiar-seccion', 'Copiar el encabezado y su contenido', () => this.copiarSeccion(undefined, false), ['Mod+Alt+C'], () => !!this.current);
    c('mover-seccion', 'Mover el encabezado y su contenido a otra nota…', () => this.moverSeccion(undefined, 'mover'), [], () => !!this.current);
    c('copiar-a-notas', 'Copiar la selección a otras notas…', () => this.sendSelection('copiar'), [], enEditor);
    c('mover-a-notas', 'Mover la selección a otras notas…', () => this.sendSelection('mover'), [], enEditor);
    const conNota = () => !!this.current;
    const editar = () => { if (this.mode === 'read') this.setMode('edit'); return v(); };
    c('buscar-en-nota', 'Buscar en la nota', () => abrirBuscar(editar()), ['Mod+F'], conNota);
    c('reemplazar-en-nota', 'Buscar y reemplazar en la nota', () => abrirBuscar(editar(), { reemplazar: true }), ['Mod+H'], conNota);
    c('buscar-siguiente', 'Buscar siguiente coincidencia', () => buscarSiguiente(v(), 1), ['Mod+G', 'F3'], conNota);
    c('buscar-anterior', 'Buscar coincidencia anterior', () => buscarSiguiente(v(), -1), ['Mod+Shift+G', 'Shift+F3'], conNota);
  }

  // Selector de carpetas: al elegir una, el explorador se despliega hasta ella y la marca.
  itemsCarpetas(q) {
    const carpetas = (this.vault?.folders || []).filter((f) => f && !f.startsWith('.'));
    const t = q.trim();
    const lista = !t ? [...carpetas].sort(collator.compare)
      : carpetas.map((f) => ({ f, s: Math.max(fuzzyScore(t, basename(f)) * 1.5, fuzzyScore(t, f)) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.f);
    return lista.map((f) => ({ label: basename(f), detail: dirname(f) || 'raíz', hint: '📁', run: () => this.irACarpeta(f) }));
  }

  irACarpeta(path) {
    this.toggleSidebar(false);
    this.setSideView('files');
    this.explorer.revelarCarpeta(path);
  }

  carpetasRapido() {
    if (!this.vault) { notice('Abre una bóveda para buscar carpetas', 2500); return; }
    openSwitcher({ placeholder: 'Ir a la carpeta…', emptyText: 'Ninguna carpeta coincide', items: (q) => this.itemsCarpetas(q) });
  }

  quickOpen() {
    const abiertas = this.allTabs().filter((t) => !t.doc.file && !t.doc.vista).map((t) => t.doc.path);
    const archivos = this.vault?.files || [];
    let externos = [];
    let sueltas = [];
    const sw = openSwitcher({
      placeholder: this.vault ? 'Buscar nota por nombre… (escribe / para buscar carpetas)' : 'Buscar archivo externo reciente…',
      emptyText: 'Nada coincide',
      items: (q) => {
        if (this.vault && q.startsWith('/')) return this.itemsCarpetas(q.slice(1));
        let notas;
        if (!q.trim()) notas = [...new Set([...abiertas, ...archivos])];
        else {
          notas = archivos
            .map((f) => ({ f, s: Math.max(fuzzyScore(q, stem(f)) * 1.5, fuzzyScore(q, f)) }))
            .filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.f);
        }
        const items = notas.map((f) => ({ label: stem(f), detail: dirname(f), run: () => this.open(f) }));
        const ext = externos.filter((r) => !q.trim() ? !this.vault : fuzzyScore(q, r.name) >= 0).slice(0, 8);
        items.push(...ext.map((r) => ({ label: stem(r.name), detail: 'archivo externo', run: () => this.openRecent(r) })));
        if (!this.vault) items.push(...sueltas.filter((b) => !b.vacio && fuzzyScore(q, b.nombre) >= 0).slice(0, 8).map((b) => ({ label: b.nombre, detail: 'nota suelta', run: () => this.abrirBorrador(b) })));
        const nombre = cleanName(q);
        if (this.vault && nombre && !archivos.some((f) => stem(f).toLowerCase() === nombre.toLowerCase())) {
          items.push({ label: `Crear «${nombre}»`, detail: this.targetFolder() || 'raíz', hint: '↵', run: async () => {
            const p = await this.vault.createNote(this.carpetaNotasNuevas(), nombre);
            await this.open(p, { newTab: true });
          } });
        }
        if (!this.vault || !q.trim()) items.push({ label: 'Abrir archivo externo…', hint: showHotkey(this.commands.hotkeys('abrir-archivo')[0]), run: () => this.openExternal() });
        return items;
      },
    });
    listRecent().then((r) => { externos = r; if (r.length) sw.refresh(); });
    if (!this.vault) listaBorradores().then((r) => { sueltas = r; if (r.length) sw.refresh(); });
  }

  commandPalette() {
    openSwitcher({
      placeholder: 'Escribe un comando…',
      emptyText: 'Ningún comando coincide',
      items: (q) => this.commands.all()
        .filter((c) => c.id !== 'paleta')
        .map((c) => ({ c, s: fuzzyScore(q, c.name) }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => (q ? b.s - a.s : a.c.name.localeCompare(b.c.name, 'es')))
        .map(({ c }) => ({ label: c.name, hint: showHotkey(this.commands.hotkeys(c.id)[0]), run: () => this.commands.run(c.id) })),
    });
  }

  // ---------- Eventos ----------
  bindUI() {
    window.addEventListener('keydown', (e) => {
      if (document.querySelector('.modal-bg')) return;
      const cmd = this.commands.match(e);
      if (!cmd) return;
      e.preventDefault();
      e.stopPropagation();
      this.commands.run(cmd.id);
    }, true);

    // Cualquier botón con data-cmd ejecuta su comando (también los de paneles creados después).
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cmd]');
      if (b && !b.closest('.modal-bg')) this.commands.run(b.dataset.cmd);
    });
    $('#vault-switch').addEventListener('click', (e) => { e.stopPropagation(); this.vaultMenu(e.currentTarget); });
    $('#scrim').addEventListener('click', () => { this.toggleSidebar(true); this.toggleRight(true); });
    document.querySelector('.abiertas-cab').addEventListener('click', () => { settings.set('abiertasPlegado', !settings.get('abiertasPlegado', false)); this.renderAbiertas(); });
    document.querySelectorAll('.side-view').forEach((b) => b.addEventListener('click', () => {
      this.setSideView(b.dataset.view);
      if (b.dataset.view === 'search') this.search.focus();
    }));

    this.bindDrop();
    window.addEventListener('beforeunload', (e) => {
      if ([...this.docs.values()].some((d) => d.dirty)) { this.flushAll(); e.preventDefault(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      this.volcarAndroid();
      this.flushAll().finally(() => this.volcarAndroid());
    });
    // Ningún enlace «#» de la interfaz debe navegar nunca (en la pantalla sale como file:///…/DOCText.html#).
    document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href="#"]'); if (a) e.preventDefault(); });
    // Cualquier fallo inesperado se avisa en pantalla (así se puede saber qué pasa en cada navegador).
    const avisarFallo = (err) => {
      const m = String(err?.message || err || '');
      if (!m || /ResizeObserver|Script error/i.test(m)) return;
      console.error('[folio]', err);
      notice(`Error: ${m}`, 6000);
    };
    // Botones laterales del ratón (atrás / adelante): navegan por las notas, no por el navegador.
    const lateral = (e) => {
      if (e.button !== 3 && e.button !== 4) return;
      e.preventDefault();
      if (e.type !== 'mouseup') return;
      const g = this.groups().find((x) => x.el.contains(e.target)) || this.group;
      this.navegar(e.button === 3 ? -1 : 1, g);
    };
    window.addEventListener('mousedown', lateral, true);
    window.addEventListener('mouseup', lateral, true);
    window.addEventListener('error', (e) => avisarFallo(e.error || e.message));
    window.addEventListener('unhandledrejection', (e) => avisarFallo(e.reason));
    document.addEventListener('mousedown', (e) => { if (!e.target.closest('.menu')) document.querySelector('.menu')?.remove(); });
  }

  bindPreview(g) {
    // Fase de captura: el enlace se atiende antes que cualquier otro código de la página o de una extensión del navegador.
    g.previewEl.addEventListener('click', (e) => {
      const wiki = e.target.closest?.('a.wikilink');
      if (!wiki || wiki.classList.contains('adj-link')) return;
      e.preventDefault();
      e.stopPropagation();
      const destino = wiki.dataset.target || wiki.textContent;
      const mod = e.ctrlKey || e.metaKey;
      console.info('[folio] clic en enlace (lectura):', destino);
      // Clic: aquí. Ctrl+clic: pestaña nueva. Ctrl+Alt+clic: panel a la derecha.
      this.followLink(destino, { newTab: mod && !e.altKey, split: mod && e.altKey, group: g }).catch((err) => notice(`No se pudo abrir el enlace: ${err.message}`, 4000));
    }, true);
    // Clic con la rueda: pestaña nueva (y sin el desplazamiento automático del navegador).
    g.previewEl.addEventListener('mousedown', (e) => { if (e.button === 1 && e.target.closest?.('a.wikilink')) e.preventDefault(); });
    g.previewEl.addEventListener('auxclick', (e) => {
      const wiki = e.button === 1 && e.target.closest?.('a.wikilink');
      if (!wiki || wiki.classList.contains('adj-link')) return;
      e.preventDefault();
      this.followLink(wiki.dataset.target || wiki.textContent, { newTab: true, group: g }).catch((err) => notice(`No se pudo abrir el enlace: ${err.message}`, 4000));
    });
    // Intro sobre un enlace con el foco (teclado).
    g.previewEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches?.('a[role="link"]')) { e.preventDefault(); e.target.click(); }
    });
    g.previewEl.addEventListener('click', (e) => {
      const wiki = e.target.closest('a.wikilink');
      if (wiki && !wiki.classList.contains('adj-link')) return;
      const tag = e.target.closest('a.tag');
      if (tag) { e.preventDefault(); this.searchFor(`#${tag.dataset.tag}`); return; }
      const adj = e.target.closest('a.adj-link, img.adj-img');
      if (adj) {
        e.preventDefault();
        const ruta = adj.dataset.adjAbrir || adj.dataset.adj;
        if (ruta) this.openAdjunto(ruta, { group: g });
        return;
      }
      const interno = e.target.closest('a.internal');
      if (interno) {
        e.preventDefault();
        const href = decodeURIComponent(interno.getAttribute('href') || '');
        if (href && !href.startsWith('#')) this.followLink(href.replace(/\.md$/i, ''), { group: g });
      }
    });
    g.previewEl.addEventListener('change', (e) => {
      if (e.target.matches('input.task')) this.toggleTaskLine(g, Number(e.target.dataset.line));
    });
  }

  // Arrastrar pestañas: a otra barra de pestañas (mover o reordenar), al centro de un panel
  // (mover ahí) o a un borde (dividir ese panel en esa dirección).
  bindTabDrop(g) {
    const bar = g.tabsEl;
    const indice = (x) => {
      const tabs = [...bar.children];
      const i = tabs.findIndex((el) => { const r = el.getBoundingClientRect(); return x < r.left + r.width / 2; });
      return i < 0 ? tabs.length : i;
    };
    const marcar = (j) => {
      [...bar.children].forEach((el, k) => {
        el.classList.toggle('drop-before', k === j);
        el.classList.toggle('drop-after', j === bar.children.length && k === j - 1);
      });
    };
    bar.addEventListener('dragover', (e) => { if (!this.dragTab) return; e.preventDefault(); marcar(indice(e.clientX)); });
    bar.addEventListener('dragleave', (e) => { if (!bar.contains(e.relatedTarget)) marcar(-1); });
    bar.addEventListener('drop', (e) => {
      if (!this.dragTab) return;
      e.preventDefault();
      const t = this.dragTab;
      const j = indice(e.clientX);
      this.endDrag();
      this.moveTab(t, g, j);
    });
    const zona = (e) => {
      const r = g.body.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      const m = Math.min(x, 1 - x, y, 1 - y);
      if (m > 0.22) return 'center';
      return m === x ? 'left' : m === 1 - x ? 'right' : m === y ? 'up' : 'down';
    };
    // En fase de captura: así el editor no trata la pestaña como texto arrastrado.
    g.body.addEventListener('dragover', (e) => {
      if (!this.dragTab) return;
      e.preventDefault();
      e.stopPropagation();
      g.overlay.className = `drop-overlay zone-${zona(e)}`;
    }, true);
    g.body.addEventListener('dragleave', (e) => { if (!g.body.contains(e.relatedTarget)) g.overlay.className = 'drop-overlay'; }, true);
    g.body.addEventListener('drop', (e) => {
      if (!this.dragTab) return;
      e.preventDefault();
      e.stopPropagation();
      const t = this.dragTab;
      const z = zona(e);
      this.endDrag();
      if (z === 'center') { this.moveTab(t, g); return; }
      if (t.group === g && g.tabs.length === 1) return; // no tiene sentido dividir con su única pestaña
      this.splitGroup(g, z, t);
    }, true);
  }

  endDrag() {
    this.dragTab = null;
    $('#app').classList.remove('dragging-tab');
    document.querySelectorAll('.drop-overlay').forEach((o) => { o.className = 'drop-overlay'; });
    document.querySelectorAll('.drop-before, .drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
  }

  bindDrop() {
    const app = $('#app');
    let profundidad = 0;
    const conArchivos = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    window.addEventListener('dragenter', (e) => { if (conArchivos(e)) { profundidad++; app.classList.add('dropping'); } });
    window.addEventListener('dragleave', (e) => { if (conArchivos(e) && --profundidad <= 0) { profundidad = 0; app.classList.remove('dropping'); } });
    window.addEventListener('dragover', (e) => { if (conArchivos(e)) e.preventDefault(); });
    window.addEventListener('drop', async (e) => {
      if (!conArchivos(e)) return;
      const yaTratado = e.defaultPrevented; // el editor ya guardó los adjuntos soltados sobre él
      e.preventDefault();
      profundidad = 0;
      app.classList.remove('dropping');
      if (yaTratado) return;
      const items = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
      if (items.length && items[0].getAsFileSystemHandle) {
        const handles = await Promise.all(items.map((i) => i.getAsFileSystemHandle()));
        if (await soltarEnPerfil(this, handles.filter(Boolean).map((h) => ({ nombre: h.name, handle: h, carpeta: h.kind === 'directory' })))) return;
        for (const h of handles) {
          try {
            if (h?.kind === 'directory') {
              if (!(await ensurePermission(h))) throw new Error('No se concedió permiso para la carpeta');
              await this.loadVault(await BrowserAdapter.fromHandle(h));
            } else if (h) await this.openFile(await ExternalFile.fromHandle(h));
          } catch (err) { notice(err.message, 4000); }
        }
      } else {
        if (await soltarEnPerfil(this, [...e.dataTransfer.files].map((file) => ({ nombre: file.name, file })))) return;
        for (const file of e.dataTransfer.files) await this.openFile(new ExternalFile({ file }));
      }
    });
  }
}

let quitarTeclaMenu = null;
function showMenu(x, y, items) {
  document.querySelector('.menu')?.remove();
  quitarTeclaMenu?.(); // como mucho una escucha de teclado, se cierre el menú como se cierre
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  for (const it of items) {
    if (it === '-') { menu.appendChild(Object.assign(document.createElement('div'), { className: 'menu-sep' })); continue; }
    const b = document.createElement('button');
    b.className = `menu-item${it.danger ? ' danger' : ''}${it.checked ? ' checked' : ''}`;
    b.setAttribute('role', 'menuitem');
    b.textContent = it.label;
    b.addEventListener('click', () => { menu.remove(); quitarTeclaMenu?.(); it.run(); });
    menu.appendChild(b);
  }
  document.body.appendChild(menu);
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  const quitar = menuTeclado(menu, { cerrar: () => menu.remove() });
  quitarTeclaMenu = () => { quitar(); if (quitarTeclaMenu) quitarTeclaMenu = null; };
  // La opción marcada (la nota o el encabezado actual) se ve al abrir, aunque el menú tenga desplazamiento.
  menu.querySelector('.checked')?.scrollIntoView({ block: 'nearest' });
}

// ---------- Arranque ----------
const app = new App();
window.folio = app; // acceso desde la consola; base de la futura API de plugins
app.adapters = { MemoryAdapter, BrowserAdapter, ExternalFile };
app.start();
