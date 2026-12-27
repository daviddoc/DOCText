import { EditorState, EditorSelection, Compartment } from '@codemirror/state';
import { Decoration, ViewPlugin } from '@codemirror/view';
import { indentUnit, syntaxTree } from '@codemirror/language';
import { indentMore, indentLess } from '@codemirror/commands';
import { settings } from '../core/settings.js';

// ---------- Sangría: 2 espacios, 4 espacios o tabulador ----------

export const SANGRIAS = [['2', '2 espacios'], ['4', '4 espacios'], ['tab', 'Tabulador']];
export const modoSangria = () => { const v = String(settings.get('sangria', '2')); return SANGRIAS.some((s) => s[0] === v) ? v : '2'; };
export const sangriaCompartment = new Compartment();
export const sangriaExtension = (modo = modoSangria()) => [
  indentUnit.of(modo === 'tab' ? '\t' : ' '.repeat(Number(modo))),
  EditorState.tabSize.of(4),
];

// Tab fuera de las listas: sin selección, mete la sangría donde está el cursor; con selección, sangra las líneas.
export function tabular(view) {
  const { state } = view;
  if (state.readOnly) return false;
  if (state.selection.ranges.some((r) => !r.empty)) return indentMore(view);
  const unidad = state.facet(indentUnit);
  view.dispatch(state.changeByRange((r) => ({ changes: { from: r.from, insert: unidad }, range: EditorSelection.cursor(r.from + unidad.length) })), { userEvent: 'input.indent', scrollIntoView: true });
  return true;
}
export const desTabular = (view) => indentLess(view);

// Ancho (en columnas) del espacio inicial de una línea; el tabulador cuenta 4.
export const anchoInicial = (txt) => {
  let n = 0;
  for (const c of txt) { if (c === ' ') n += 1; else if (c === '\t') n += 4 - (n % 4); else break; }
  return n;
};
const RE_ITEM = /^(\s*)([-*+]|\d+[.)])(\s+|$)/;

// ---------- Guías verticales en las listas (como en Dynalist o Workflowy) ----------

export const guiasCompartment = new Compartment();
export const guiasActivas = () => settings.get('guiasLista', false) === true;

// Ancho de un espacio y de la viñeta con la letra del editor (puede no ser de ancho fijo).
function medir(view) {
  const linea = view.contentDOM.querySelector('.cm-line');
  const estilo = getComputedStyle(linea || view.contentDOM);
  const lienzo = medir.lienzo || (medir.lienzo = document.createElement('canvas'));
  const ctx = lienzo.getContext('2d');
  ctx.font = `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
  return {
    espacio: ctx.measureText('          ').width / 10 || 4,
    vineta: ctx.measureText('-').width || 4,
    izquierda: parseFloat(estilo.paddingLeft) || 0,
  };
}

// Línea del elemento padre de la línea n (el elemento de lista anterior con menos sangría) y hasta dónde llegan sus hijos.
function ramaDe(doc, n) {
  const t = doc.line(n).text;
  if (!t.trim()) return null;
  const w = anchoInicial(t);
  if (w === 0 && !RE_ITEM.test(t)) return null;
  for (let i = n - 1, mirar = 0; i >= 1 && mirar < 2000; i--, mirar++) {
    const ti = doc.line(i).text;
    if (!ti.trim()) continue;
    const wi = anchoInicial(ti);
    if (wi < w) {
      if (!RE_ITEM.test(ti)) return null;
      let fin = n;
      for (let j = n + 1; j <= doc.lines; j++) {
        const tj = doc.line(j).text;
        if (!tj.trim()) continue;
        if (anchoInicial(tj) <= wi) break;
        fin = j;
      }
      return { col: wi, desde: i + 1, hasta: fin };
    }
    if (wi === 0) return null;
  }
  return null;
}

function construirGuias(view, m) {
  const { doc } = view.state;
  const marcas = [];
  const rama = ramaDe(doc, doc.lineAt(view.state.selection.main.head).number);
  const x = (col) => m.izquierda + col * m.espacio + m.vineta / 2 - 0.5;
  for (const { from, to } of view.visibleRanges) {
    const primera = doc.lineAt(from).number;
    const ultima = doc.lineAt(to).number;
    // Se empieza un poco antes para saber qué elementos de lista hay abiertos (la pila de sangrías).
    let inicio = primera;
    for (let i = primera, mirar = 0; i >= 1 && mirar < 500; i--, mirar++) {
      const t = doc.line(i).text;
      inicio = i;
      if (t.trim() && anchoInicial(t) === 0) break;
    }
    const pila = [];
    for (let n = inicio; n <= ultima; n++) {
      const linea = doc.line(n);
      const t = linea.text;
      if (!t.trim()) continue; // las líneas en blanco no cortan la lista
      const w = anchoInicial(t);
      const item = RE_ITEM.test(t);
      if (w === 0) { pila.length = 0; if (item) pila.push(0); continue; }
      if (!pila.length) continue; // texto sangrado que no está en una lista (código, etc.)
      while (pila.length && pila[pila.length - 1] >= w) pila.pop();
      if (n >= primera && pila.length) {
        const capas = pila.map((col) => {
          const activa = rama && col === rama.col && n >= rama.desde && n <= rama.hasta;
          return { col, color: activa ? 'var(--guia-activa)' : 'var(--guia)' };
        });
        const estilo = `background-image:${capas.map((c) => `linear-gradient(${c.color},${c.color})`).join(',')};`
          + `background-size:${capas.map(() => '1px 100%').join(',')};`
          + `background-position:${capas.map((c) => `${x(c.col).toFixed(1)}px 0`).join(',')};background-repeat:no-repeat;`;
        marcas.push(Decoration.line({ attributes: { style: estilo, class: 'cm-guias' } }).range(linea.from));
      }
      if (item) pila.push(w);
    }
  }
  return Decoration.set(marcas, true);
}

const guias = ViewPlugin.fromClass(class {
  constructor(view) { this.m = medir(view); this.decorations = construirGuias(view, this.m); }
  update(u) {
    let cambio = u.docChanged || u.viewportChanged || u.selectionSet;
    if (u.geometryChanged) {
      const m = medir(u.view);
      if (m.espacio !== this.m.espacio || m.vineta !== this.m.vineta || m.izquierda !== this.m.izquierda) { this.m = m; cambio = true; }
    }
    if (cambio) this.decorations = construirGuias(u.view, this.m);
  }
}, { decorations: (v) => v.decorations });

export const guiasExtension = (activo = guiasActivas()) => (activo ? guias : []);

// ---------- Nivel de los encabezados (H1, H2…) ----------
// La marca se pone siempre en el editor; si se ve, y dónde, lo decide el CSS (:root[data-nivel-h]).

const NIVEL = /^(?:ATXHeading|SetextHeading)(\d)$/;
const marcaNivel = Array.from({ length: 7 }, (_, n) => Decoration.line({ class: 'cm-encabezado', attributes: { 'data-nivel': `H${n}` } }));

function construirNiveles(view) {
  const marcas = [];
  const arbol = syntaxTree(view.state);
  for (const { from, to } of view.visibleRanges) {
    arbol.iterate({
      from, to,
      enter: (nodo) => {
        const m = NIVEL.exec(nodo.name);
        if (m) marcas.push(marcaNivel[Number(m[1])].range(view.state.doc.lineAt(nodo.from).from));
        return !/^(?:FencedCode|CodeBlock|Table)$/.test(nodo.name);
      },
    });
  }
  return Decoration.set(marcas, true);
}

export const nivelesEncabezado = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = construirNiveles(view); }
  update(u) { if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = construirNiveles(u.view); }
}, { decorations: (v) => v.decorations });

export const NIVELES_H = [['no', 'No'], ['izquierda', 'En el margen izquierdo'], ['final', 'Al final del título']];
export const modoNivelH = () => { const v = settings.get('nivelEncabezado', 'no'); return NIVELES_H.some((n) => n[0] === v) ? v : 'no'; };
