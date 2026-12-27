// Listas: renumeración automática, sangría colgante y salto de línea dentro de un elemento.
import { EditorState, EditorSelection, Annotation, RangeSetBuilder, Prec } from '@codemirror/state';
import { EditorView, ViewPlugin, Decoration, keymap } from '@codemirror/view';
import { syntaxTree, language } from '@codemirror/language';

// Las ayudas de listas son para Markdown y texto sin más (no para HTML, JSON, YAML, Python…).
const enProsa = (state) => { const l = state.facet(language); return !l || l.name === 'markdown'; };
import { settings } from '../core/settings.js';

// Marca de lista al principio de una línea: sangría, marca (-, *, +, 1., 1)), espacios y casilla opcional.
export const RE_MARCA = /^([ \t]*)([-*+]|(\d{1,9})([.)]))([ \t]+)(\[[ xX]\][ \t]+)?/;

const ancho = (txt) => { let n = 0; for (const c of txt) { if (c === ' ') n += 1; else if (c === '\t') n += 4 - (n % 4); else break; } return n; };
const vacia = (t) => !t.trim();
const valla = (t) => /^\s{0,3}(```|~~~)/.test(t);

// ---------- Renumeración ----------

// Elemento numerado de una línea: { nivel, numero, desde, hasta (del número), delim } o null.
function numerado(texto) {
  const m = RE_MARCA.exec(texto);
  if (!m || m[3] == null) return null;
  const desde = m[1].length;
  return { nivel: ancho(m[1]), numero: Number(m[3]), desde, hasta: desde + m[3].length, delim: m[4] };
}

// Líneas [primera, última] (base 1) de la zona de lista que contiene la línea n, o null si n no está en una lista.
// Una zona es un tramo seguido de elementos, texto sangrado bajo ellos y líneas en blanco entre medias.
export function zonaLista(lineas, n) {
  const esItem = (t) => RE_MARCA.test(t);
  const dentro = (t) => esItem(t) || (!vacia(t) && ancho(t) > 0);
  const t0 = lineas[n - 1];
  if (t0 == null || vacia(t0) || !dentro(t0) || valla(t0)) return null;
  let a = n;
  for (let i = n - 1; i >= 1; i--) {
    const t = lineas[i - 1];
    if (valla(t)) break;
    if (vacia(t)) continue;
    if (!dentro(t)) break;
    a = i;
  }
  let z = n;
  for (let i = n + 1; i <= lineas.length; i++) {
    const t = lineas[i - 1];
    if (valla(t)) break;
    if (vacia(t)) continue;
    if (!dentro(t)) break;
    z = i;
  }
  // La zona tiene que empezar en un elemento (si no, es texto sangrado suelto, p. ej. código).
  while (a <= z && !esItem(lineas[a - 1])) a++;
  return a <= z ? [a, z] : null;
}

// Cambios para renumerar las listas numeradas de las líneas [a, z] (base 1).
// Cada nivel se cuenta por separado; un elemento de viñeta, otro delimitador o un elemento de menos sangría cortan la serie.
// La serie empieza en el número más bajo que tenga (así mover elementos no cambia dónde empieza),
// salvo que `primeroManda(linea)` diga que el primer número se acaba de escribir a mano: entonces empieza en ese.
export function renumerar(lineas, a, z, { primeroManda = () => false } = {}) {
  const series = []; // { nivel, delim, items: [{ n, num }] }
  let pila = []; // series abiertas, de menos a más sangría
  for (let i = a; i <= z; i++) {
    const t = lineas[i - 1];
    if (vacia(t)) continue;
    const m = RE_MARCA.exec(t);
    if (!m) { const w = ancho(t); pila = pila.filter((s) => s.nivel < w); continue; }
    const w = ancho(m[1]);
    pila = pila.filter((s) => s.nivel <= w);
    const top = pila[pila.length - 1];
    const num = numerado(t);
    if (top && top.nivel === w) {
      if (num && top.delim === num.delim) { top.items.push({ n: i, num: num.numero }); continue; }
      pila.pop();
    }
    if (num) { const s = { nivel: w, delim: num.delim, items: [{ n: i, num: num.numero }] }; series.push(s); pila.push(s); }
    else pila.push({ nivel: w, delim: null, items: [] }); // viñetas: solo ocupan el nivel
  }
  const cambios = [];
  for (const s of series) {
    const inicio = primeroManda(s.items[0].n) ? s.items[0].num : Math.min(...s.items.map((x) => x.num));
    s.items.forEach((it, k) => {
      const quiero = inicio + k;
      if (it.num === quiero) return;
      const t = lineas[it.n - 1];
      const d = numerado(t);
      cambios.push({ linea: it.n, desde: d.desde, hasta: d.hasta, texto: String(quiero) });
    });
  }
  return cambios;
}

const renumeracionPropia = Annotation.define();
export const renumerarActivo = () => settings.get('renumerarListas', true) !== false;

// Filtro de transacciones: tras cada cambio del documento, renumera las listas que toca (en el mismo paso de deshacer).
export const renumeracionAutomatica = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.annotation(renumeracionPropia) || !renumerarActivo() || !enProsa(tr.startState)) return tr;
  if (tr.isUserEvent('undo') || tr.isUserEvent('redo') || tr.isUserEvent('input.type.compose')) return tr;
  const doc = tr.newDoc;
  const tocadas = [];
  tr.changes.iterChangedRanges((_fa, _ta, fb, tb) => { tocadas.push([doc.lineAt(fb).number, doc.lineAt(Math.min(tb, doc.length)).number]); });
  if (!tocadas.length) return tr;
  // Solo se mira cerca de lo cambiado: se pasa a renumerar() un trozo de líneas, no el documento entero.
  const leer = (n) => (n >= 1 && n <= doc.lines ? doc.line(n).text : undefined);
  const lineas = new Proxy([], { get: (_o, k) => (k === 'length' ? doc.lines : typeof k === 'string' && /^\d+$/.test(k) ? leer(Number(k) + 1) : undefined) });
  // Cifras tecleadas o borradas a mano en esta transacción (para respetar el número con el que empieza una lista).
  const escritos = [];
  tr.changes.iterChanges((_fa, _ta, fb, tb, ins) => { if (/^\d*$/.test(ins.toString())) escritos.push([fb, tb]); });
  const primeroManda = (n) => {
    const l = doc.line(n); const d = numerado(l.text);
    return !!d && escritos.some(([f, t]) => f <= l.from + d.hasta && t >= l.from + d.desde);
  };
  const hechas = new Set();
  const cambios = [];
  for (const [p, u] of tocadas) {
    // Una línea por encima y por debajo: al borrar o mover un elemento, la lista puede quedar justo al lado.
    for (const n of new Set([p - 1, p, u, u + 1])) {
      if (n < 1 || n > doc.lines) continue;
      const zona = zonaLista(lineas, n) || null;
      if (!zona || hechas.has(zona[0])) continue;
      hechas.add(zona[0]);
      if (enCodigo(tr.state, doc.line(zona[0]).from)) continue;
      for (const c of renumerar(lineas, zona[0], zona[1], { primeroManda })) {
        const l = doc.line(c.linea);
        cambios.push({ from: l.from + c.desde, to: l.from + c.hasta, insert: c.texto });
      }
    }
  }
  if (!cambios.length) return tr;
  return [tr, { changes: cambios, sequential: true, annotations: renumeracionPropia.of(true) }];
});

function enCodigo(state, pos) {
  try { return /^(?:FencedCode|CodeBlock|CodeText)$/.test(syntaxTree(state).resolveInner(pos, 1).name); } catch { return false; }
}

// ---------- Sangría colgante ----------
// La primera línea empieza en su sitio y las que salen al ajustar el texto se alinean con el texto del elemento.

let lienzo = null;
const cache = new Map();
function medir(texto, fuente, tab) {
  const clave = `${fuente}|${tab}|${texto}`;
  let w = cache.get(clave);
  if (w != null) return w;
  lienzo ||= document.createElement('canvas').getContext('2d');
  lienzo.font = fuente;
  const espacio = lienzo.measureText(' ').width;
  let x = 0, col = 0;
  for (const c of texto) {
    if (c === '\t') { const n = tab - (col % tab); x += n * espacio; col += n; }
    else { x += lienzo.measureText(c).width; col += 1; }
  }
  if (cache.size > 2000) cache.clear();
  cache.set(clave, (w = x));
  return w;
}

// Lo que va antes del texto de la línea: la marca del elemento o, en texto sangrado, la sangría.
export function prefijoColgante(texto) {
  const m = RE_MARCA.exec(texto);
  if (m) return m[0];
  const s = /^[ \t]+/.exec(texto);
  return s && !vacia(texto) ? s[0] : '';
}

function decorarColgantes(view) {
  const b = new RangeSetBuilder();
  const estilo = getComputedStyle(view.contentDOM);
  const fuente = `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
  const tab = view.state.tabSize;
  let base = null;
  const tree = syntaxTree(view.state);
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const l = view.state.doc.lineAt(pos);
      const pre = prefijoColgante(l.text);
      if (pre && pre.length < l.text.length) {
        const nodo = tree.resolveInner(l.from, 1).name;
        if (!/^(?:FencedCode|CodeBlock|CodeText|Table)/.test(nodo)) {
          if (base == null) {
            // Margen propio de las líneas, sin la sangría que esta misma función ya puso (padding = base + w, text-indent = -w).
            // Antes se leía el margen tal cual y, si la primera línea visible era de lista, cada tecla lo volvía a sumar.
            const linea = view.contentDOM.querySelector('.cm-line');
            const st = linea && getComputedStyle(linea);
            base = st ? (parseFloat(st.paddingLeft) || 0) + Math.min(0, parseFloat(st.textIndent) || 0) : 6;
          }
          const w = Math.round(medir(pre, fuente, tab) * 100) / 100;
          b.add(l.from, l.from, Decoration.line({ attributes: { style: `padding-left:${base + w}px;text-indent:-${w}px`, class: 'cm-colgante' } }));
        }
      }
      pos = l.to + 1;
    }
  }
  return b.finish();
}

export const sangriaColgante = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = decorarColgantes(view); }
  update(u) { if (u.docChanged || u.viewportChanged || u.geometryChanged) this.decorations = decorarColgantes(u.view); }
}, { decorations: (v) => v.decorations });

// ---------- Mayús+Intro: nueva línea dentro del mismo elemento ----------

export function saltoEnElemento(view) {
  const { state } = view;
  const r = state.selection.main;
  const l = state.doc.lineAt(r.head);
  const pre = prefijoColgante(l.text);
  if (!pre || !enProsa(state) || enCodigo(state, l.from)) return false;
  const sangria = ' '.repeat(ancho(pre.replace(/\S/g, ' ')));
  view.dispatch(state.changeByRange((x) => ({
    changes: { from: x.from, to: x.to, insert: `\n${sangria}` },
    range: EditorSelection.cursor(x.from + 1 + sangria.length),
  }), { scrollIntoView: true, userEvent: 'input' }));
  return true;
}

// ---------- Intro en un elemento vacío ----------
// Si está anidado, sube un nivel (toma la marca de su padre); si ya está en el primer nivel, quita la marca y sale de la lista.
export function introEnVacio(view) {
  const { state } = view;
  if (state.selection.ranges.length > 1 || !enProsa(state)) return false;
  const r = state.selection.main;
  if (!r.empty) return false;
  const l = state.doc.lineAt(r.head);
  const m = RE_MARCA.exec(l.text);
  if (!m || m[0].length !== l.text.length || r.head !== l.to || enCodigo(state, l.from)) return false;
  const w = ancho(m[1]);
  let nuevo = '';
  if (w > 0) {
    nuevo = m[1].replace(/^(?:\t| {1,4})/, '') ; // por si no hay padre: quita un nivel
    for (let n = l.number - 1; n >= 1; n--) {
      const t = state.doc.line(n).text;
      if (vacia(t)) continue;
      const p = RE_MARCA.exec(t);
      const wp = ancho(t);
      if (p && wp < w) {
        const marca = p[3] != null ? `${Number(p[3]) + 1}${p[4]}` : p[2];
        nuevo = `${p[1]}${marca}${p[5]}${m[6] ? '[ ] ' : ''}`;
        break;
      }
      if (wp === 0) break;
    }
  }
  view.dispatch({ changes: { from: l.from, to: l.to, insert: nuevo }, selection: EditorSelection.cursor(l.from + nuevo.length), userEvent: 'delete.dedent', scrollIntoView: true });
  return true;
}

// ---------- Numerar por niveles (botón de lista numerada) ----------
// Recibe las líneas seleccionadas y devuelve el número que toca a cada una según su sangría.
export function numerosPorNivel(textos) {
  const contadores = [];
  return textos.map((t) => {
    const w = ancho(t);
    while (contadores.length && contadores[contadores.length - 1].nivel > w) contadores.pop();
    const top = contadores[contadores.length - 1];
    if (top && top.nivel === w) return ++top.n;
    contadores.push({ nivel: w, n: 1 });
    return 1;
  });
}

export const listasExtension = [
  renumeracionAutomatica, sangriaColgante,
  // Antes que el Intro de Markdown (que tiene prioridad alta).
  Prec.highest(keymap.of([{ key: 'Enter', run: introEnVacio }, { key: 'Shift-Enter', run: saltoEnElemento }])),
];
