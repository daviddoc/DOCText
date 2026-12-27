import { anchoDelCursor, bloqueCursor } from './apariencia.js';
import { EditorState, EditorSelection, Compartment } from '@codemirror/state';
import {
  EditorView, keymap, Decoration, ViewPlugin, drawSelection, dropCursor, highlightActiveLine,
  highlightSpecialChars, rectangularSelection, crosshairCursor, lineNumbers,
} from '@codemirror/view';
import { history, defaultKeymap, historyKeymap } from '@codemirror/commands';
import { sangriaCompartment, sangriaExtension, guiasCompartment, guiasExtension, nivelesEncabezado, tabular, desTabular } from './ayudas-md.js';
import { highlightSelectionMatches } from '@codemirror/search';
import { findExtension } from './find.js';
import { plegadoExtension, teclasLista, pegarUrl } from './esquema.js';
import { listasExtension } from './listas.js';
import { lenguajePara } from './lenguajes.js';

// Cuando el navegador termina de cargar una fuente (la del editor se carga al usarla por primera vez), las líneas
// pueden cambiar de ancho y de alto: el editor tiene que volver a medirlas (solo lo hace solo al arrancar).
const remedirConFuentes = ViewPlugin.fromClass(class {
  constructor(view) {
    this.medir = () => view.requestMeasure();
    document.fonts?.addEventListener?.('loadingdone', this.medir);
  }
  destroy() { document.fonts?.removeEventListener?.('loadingdone', this.medir); }
});
import { closeBrackets, closeBracketsKeymap, autocompletion } from '@codemirror/autocomplete';
import { indentOnInput, bracketMatching, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { tags as t } from '@lezer/highlight';

// Estilo de resaltado: encabezados más grandes, marcas de sintaxis atenuadas.
const resaltado = HighlightStyle.define([
  { tag: t.heading1, fontSize: '1.6em', fontWeight: '700' },
  { tag: t.heading2, fontSize: '1.35em', fontWeight: '700' },
  { tag: t.heading3, fontSize: '1.15em', fontWeight: '650' },
  { tag: [t.heading4, t.heading5, t.heading6], fontWeight: '650' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.link, t.url], color: 'var(--accent)' },
  { tag: t.monospace, fontFamily: 'var(--font-mono)', color: 'var(--code)' },
  { tag: t.quote, color: 'var(--text-muted)', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--text-faint)' },
  { tag: t.contentSeparator, color: 'var(--text-faint)' },
  { tag: [t.keyword, t.operator], color: 'var(--accent)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--code)' },
  { tag: t.comment, color: 'var(--text-faint)', fontStyle: 'italic' },
]);

const tema = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'transparent', color: 'var(--text)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-text)', fontSize: 'var(--editor-size, 14px)', lineHeight: '1.65' },
  '.cm-content': { padding: '32px 24px 40vh', caretColor: 'var(--cursor-color, var(--accent))' },
  '.cm-md-table': { fontFamily: 'var(--font-mono)', fontSize: '0.88em' },
  '.cm-gutters': { backgroundColor: 'color-mix(in srgb, var(--text) 10%, var(--bg))', color: 'var(--text-muted)', border: 'none', borderRight: '1px solid var(--border)' },
  '.cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--text) 8%, transparent)', color: 'var(--text)' },
  '.cm-cursor': { borderLeftColor: 'var(--cursor-color, var(--accent))', borderLeftWidth: '2px' },
  '.cm-activeLine': { backgroundColor: 'var(--active-line)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--selection) !important' },
  '.cm-searchMatch': { backgroundColor: 'var(--match)' },
  '.cm-find-match': { backgroundColor: 'var(--match)', borderRadius: '2px' },
  '.cm-find-actual': { backgroundColor: 'var(--accent-soft)', outline: '2px solid var(--accent)' },
  '.cm-panels': { backgroundColor: 'var(--bg-2)', color: 'var(--text)', borderColor: 'var(--border)' },
  '.cm-panels input, .cm-panels button': { fontFamily: 'var(--font-ui)' },
  '.cm-tooltip': { backgroundColor: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: '0.5714rem', boxShadow: 'var(--shadow)', overflow: 'hidden' },
  '.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-ui)', maxHeight: '18em', padding: '0.2857rem' },
  '.cm-tooltip-autocomplete > ul > li': { padding: '0.2857rem 0.7143rem !important', borderRadius: '0.3571rem', lineHeight: '1.5' },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'var(--accent-soft)', color: 'var(--text)' },
  '.cm-completionDetail': { marginLeft: '0.8571rem', color: 'var(--text-faint)', fontStyle: 'normal', fontSize: '0.8571rem' },
  '.cm-completionMatchedText': { textDecoration: 'none', color: 'var(--accent)' },
});

// Las filas de tabla se ven en letra de ancho fijo: así las columnas alineadas se ven alineadas.
const lineaTabla = Decoration.line({ class: 'cm-md-table' });
function decorarTablas(view) {
  const marcas = [];
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const linea = view.state.doc.lineAt(pos);
      if (/^\s*\|/.test(linea.text)) marcas.push(lineaTabla.range(linea.from));
      pos = linea.to + 1;
    }
  }
  return Decoration.set(marcas);
}
const tablasMonoespaciadas = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = decorarTablas(view); }
  update(u) { if (u.docChanged || u.viewportChanged) this.decorations = decorarTablas(u.view); }
}, { decorations: (v) => v.decorations });

// Teclas que pasan a ser comandos de la app (atajos configurables en Ajustes).
const COMANDOS_APP = ['Mod-f', 'Alt-ArrowUp', 'Alt-ArrowDown', 'Shift-Alt-ArrowUp', 'Shift-Alt-ArrowDown', 'Shift-Mod-k',
  'Mod-Alt-ArrowUp', 'Mod-Alt-ArrowDown', 'Mod-d', 'Mod-Shift-l'];

// Envuelve la selección con una marca (** para negrita, * para cursiva…). Si ya está envuelta, la quita.
export function wrapWith(marca) {
  return (view) => {
    const { state } = view;
    view.dispatch(state.changeByRange((r) => {
      const antes = state.sliceDoc(r.from - marca.length, r.from);
      const despues = state.sliceDoc(r.to, r.to + marca.length);
      if (antes === marca && despues === marca) {
        return {
          changes: [{ from: r.from - marca.length, to: r.from }, { from: r.to, to: r.to + marca.length }],
          range: EditorSelection.range(r.from - marca.length, r.to - marca.length),
        };
      }
      return {
        changes: [{ from: r.from, insert: marca }, { from: r.to, insert: marca }],
        range: EditorSelection.range(r.from + marca.length, r.to + marca.length),
      };
    }));
    view.focus();
    return true;
  };
}

// Crea el editor. Cada pestaña tiene su propio EditorState (conserva deshacer y cursor);
// el EditorView es único y se le cambia el estado al cambiar de pestaña.
// Extensiones del editor. Se crean UNA vez y las comparten todos los paneles: así una pestaña
// (su EditorState, con su historial de deshacer) puede pasar de un panel a otro sin perder nada.
// onChange(update) recibe la actualización; update.view indica en qué panel ocurrió.
export function editorExtensions({ onChange, completions = [], extra = [] }) {
  return [
    highlightSpecialChars(),
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    findExtension,
    autocompletion({ override: completions, icons: false, activateOnTyping: true, closeOnBlur: true }),
    lenguajeCompartment.of(markdown({ base: markdownLanguage })),
    syntaxHighlighting(resaltado),
    tablasMonoespaciadas,
    listasExtension,
    remedirConFuentes,
    nivelesEncabezado,
    anchoDelCursor,
    bloqueCursor,
    tema,
    // Negrita, cursiva, guardar y buscar son comandos de la app (atajos configurables),
    // así que se quitan de los atajos fijos de CodeMirror.
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap.filter((k) => !COMANDOS_APP.includes(k.key)),
      ...historyKeymap,
      ...teclasLista,
      { key: 'Tab', run: tabular, shift: desTabular },
    ]),
    pegarUrl,
    EditorView.updateListener.of((u) => { if (u.docChanged) onChange(u); }),
    ...extra,
  ];
}

// Ajuste de línea: va en un compartimento propio para poder activarlo y desactivarlo en caliente.
export const wrapCompartment = new Compartment();
export const wrapExtension = (activo) => (activo ? EditorView.lineWrapping : []);

// Números de línea: tocar un número selecciona la línea entera (con el salto de línea);
// arrastrar por los números selecciona varias; Mayús+clic amplía la selección.
export const numerosCompartment = new Compartment();
function seleccionarDesdeNumero(view, bloque, e) {
  if (e.button !== 0) return false;
  const doc = view.state.doc;
  const fin = (l) => Math.min(l.to + 1, doc.length);
  const inicial = doc.lineAt(bloque.from);
  const rango = (l) => (l.number >= inicial.number
    ? EditorSelection.range(inicial.from, fin(l))
    : EditorSelection.range(fin(inicial), l.from));
  if (e.shiftKey) {
    const a = view.state.selection.main.anchor;
    const l = inicial;
    view.dispatch({ selection: EditorSelection.range(a, l.number >= doc.lineAt(a).number ? fin(l) : l.from), userEvent: 'select' });
  } else {
    view.dispatch({ selection: rango(inicial), userEvent: 'select' });
  }
  view.focus();
  const mover = (ev) => {
    const y = ev.clientY - view.documentTop;
    const b = view.lineBlockAtHeight(Math.max(0, y));
    view.dispatch({ selection: rango(doc.lineAt(b.from)), userEvent: 'select' });
  };
  const soltar = () => { window.removeEventListener('mousemove', mover); window.removeEventListener('mouseup', soltar); };
  if (!e.shiftKey) { window.addEventListener('mousemove', mover); window.addEventListener('mouseup', soltar); }
  return true;
}
export const numerosExtension = (activo) => (activo ? lineNumbers({ domEventHandlers: { mousedown: seleccionarDesdeNumero } }) : []);

// wrap(): si el ajuste de línea está activo ahora; numeros(): si se ven los números de línea (lo decide la app).
// Extensiones que aportan los plugins activos (se reconfiguran al activarlos o desactivarlos).
export const pluginsCompartment = new Compartment();
export const lenguajeCompartment = new Compartment(); // Markdown, o nada en los archivos de texto plano
export const plegadoCompartment = new Compartment();

export function createEditor(parent, extensions, { wrap = () => true, numeros = () => false, plegado = () => true, plugins = () => [] } = {}) {
  // plano: false (Markdown) o el nombre del archivo de texto plano (su resaltado depende de la extensión).
  const makeState = (doc, plano = false) => plano ? crear(doc).update({ effects: lenguajeCompartment.reconfigure(lenguajePara(typeof plano === 'string' ? plano : '')) }).state : crear(doc);
  const crear = (doc) => EditorState.create({ doc, extensions: [extensions, wrapCompartment.of(wrapExtension(wrap())), numerosCompartment.of(numerosExtension(numeros())), plegadoCompartment.of(plegadoExtension(plegado())), pluginsCompartment.of(plugins()), sangriaCompartment.of(sangriaExtension()), guiasCompartment.of(guiasExtension())] });
  const view = new EditorView({ parent, state: makeState('') });
  return { view, makeState };
}

// Convierte la línea en casilla, la marca o la desmarca: «texto» → «- [ ] texto» → «- [x] texto» → «- [ ] texto».
export function toggleCheckbox(view) {
  const { state } = view;
  const cambios = [];
  const vistas = new Set();
  for (const r of state.selection.ranges) {
    for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) {
      if (vistas.has(n)) continue;
      vistas.add(n);
      const linea = state.doc.line(n);
      const m = /^(\s*)(?:([-*+]|\d+[.)])\s+)?(\[([ xX])\]\s+)?/.exec(linea.text);
      const [todo, sangria, vineta, caja, marca] = m;
      let nuevo;
      if (caja) nuevo = `${sangria}${vineta} [${marca === ' ' ? 'x' : ' '}] `;
      else if (vineta) nuevo = `${sangria}${vineta} [ ] `;
      else nuevo = `${sangria}- [ ] `;
      cambios.push({ from: linea.from, to: linea.from + todo.length, insert: nuevo });
    }
  }
  view.dispatch({ changes: cambios });
  view.focus();
  return true;
}
