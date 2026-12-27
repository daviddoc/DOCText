import { Decoration, ViewPlugin, EditorView } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { normalize } from '../core/paths.js';
import { fuzzyScore } from './switcher.js';

// Llamadas (> [!tipo] Título) y resaltado (==texto==): datos comunes, extensiones del editor
// y la fuente de autocompletado «@» para elegir una llamada.

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

// Tipos de Obsidian (el identificador se guarda siempre en inglés, para que la nota se vea igual allí) con su nombre en español.
export const LLAMADAS = [
  { id: 'note', nombre: 'Nota', color: '68, 138, 255', alias: ['nota'], icono: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>') },
  { id: 'abstract', nombre: 'Resumen', color: '0, 176, 255', alias: ['summary', 'tldr', 'resumen'], icono: svg('<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>') },
  { id: 'info', nombre: 'Información', color: '0, 184, 212', alias: ['informacion', 'información'], icono: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>') },
  { id: 'todo', nombre: 'Por hacer', color: '68, 138, 255', alias: ['pendiente', 'tarea'], icono: svg('<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>') },
  { id: 'tip', nombre: 'Consejo', color: '0, 191, 165', alias: ['hint', 'important', 'consejo', 'importante'], icono: svg('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>') },
  { id: 'success', nombre: 'Éxito', color: '0, 200, 83', alias: ['check', 'done', 'exito', 'éxito', 'hecho'], icono: svg('<path d="M20 6 9 17l-5-5"/>') },
  { id: 'question', nombre: 'Pregunta', color: '255, 145, 0', alias: ['help', 'faq', 'pregunta', 'ayuda'], icono: svg('<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>') },
  { id: 'warning', nombre: 'Aviso', color: '255, 145, 0', alias: ['caution', 'attention', 'aviso', 'cuidado'], icono: svg('<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z"/><path d="M12 9v4M12 17h.01"/>') },
  { id: 'failure', nombre: 'Fallo', color: '255, 82, 82', alias: ['fail', 'missing', 'fallo'], icono: svg('<path d="M18 6 6 18M6 6l12 12"/>') },
  { id: 'danger', nombre: 'Peligro', color: '255, 23, 68', alias: ['error', 'peligro'], icono: svg('<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>') },
  { id: 'bug', nombre: 'Error de programa', color: '245, 0, 87', alias: ['bug', 'fallo de programa'], icono: svg('<path d="m8 2 1.9 1.9M14.1 3.9 16 2M9 7.1v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6zM12 20v-9M6.5 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.9 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4"/>') },
  { id: 'example', nombre: 'Ejemplo', color: '124, 77, 255', alias: ['ejemplo'], icono: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>') },
  { id: 'quote', nombre: 'Cita', color: '158, 158, 158', alias: ['cite', 'cita'], icono: svg('<path d="M3 21c3 0 7-1 7-8V5c0-1.3-.8-2-2-2H4c-1.3 0-2 .8-2 2v6c0 1.3.8 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 0-1 1v3c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.3-.8-2-2-2h-4c-1.3 0-2 .8-2 2v6c0 1.3.8 2 2 2h.8c0 2.3.2 4-2.8 4v3c0 1 0 1 1 1z"/>') },
];

const POR_ID = new Map();
for (const l of LLAMADAS) { POR_ID.set(l.id, l); for (const a of l.alias) POR_ID.set(normalize(a), l); }

// Tipo de llamada por su nombre o alias. Si no se conoce, se ve como una nota (como en Obsidian).
export const tipoLlamada = (id) => POR_ID.get(normalize(id || '')) || LLAMADAS[0];
export const RE_LLAMADA = /^[ \t]*(?:>[ \t]*)+\[!([^\]\s]+)\]([+-]?)[ \t]*(.*)$/;

// ---------- Editor: las llamadas se colorean (borde y fondo) también al escribir ----------
const decoLinea = new Map();
const lineaLlamada = (id, pos) => {
  const clave = `${id}:${pos}`;
  if (!decoLinea.has(clave)) {
    const t = tipoLlamada(id);
    decoLinea.set(clave, Decoration.line({ class: `cm-llamada cm-llamada-${pos}`, attributes: { style: `--co: ${t.color}` } }));
  }
  return decoLinea.get(clave);
};

function decorarLlamadas(view) {
  const b = [];
  const doc = view.state.doc;
  const { from, to } = view.viewport;
  let n = doc.lineAt(from).number;
  // Si el trozo visible empieza en mitad de una llamada, se retrocede hasta su primera línea.
  let tope = 0;
  while (n > 1 && tope++ < 300 && /^[ \t]*>/.test(doc.line(n).text) && !RE_LLAMADA.test(doc.line(n).text)) n--;
  const fin = doc.lineAt(to).number;
  let actual = null;
  for (; n <= fin; n++) {
    const l = doc.line(n);
    const m = RE_LLAMADA.exec(l.text);
    const cita = /^[ \t]*>/.test(l.text);
    if (m && l.text.replace(/^[ \t]*/, '').startsWith('>')) { actual = m[1]; b.push(lineaLlamada(actual, 'primera').range(l.from)); continue; }
    if (actual && cita) {
      const sig = n < doc.lines ? doc.line(n + 1).text : '';
      b.push(lineaLlamada(actual, /^[ \t]*>/.test(sig) && !RE_LLAMADA.test(sig) ? 'medio' : 'ultima').range(l.from));
    } else actual = null;
  }
  return Decoration.set(b);
}

export const llamadasEditor = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = decorarLlamadas(view); }
  update(u) { if (u.docChanged || u.viewportChanged) this.decorations = decorarLlamadas(u.view); }
}, { decorations: (v) => v.decorations });

// ---------- Editor: ==resaltado== (no dentro de código) ----------
const marca = Decoration.mark({ class: 'cm-resaltado' });
const marcaSig = Decoration.mark({ class: 'cm-resaltado-sig' });
const RE_MARCA = /==(?=\S)([^=\n]+?)(?<=\S)==/g;
const CODIGO = new Set(['InlineCode', 'CodeText', 'FencedCode', 'CodeBlock', 'CodeMark', 'CodeInfo']);

function decorarMarcas(view) {
  const b = [];
  const tree = syntaxTree(view.state);
  for (const { from, to } of view.visibleRanges) {
    const ini = view.state.doc.lineAt(from).from;
    const texto = view.state.sliceDoc(ini, to);
    RE_MARCA.lastIndex = 0;
    for (let m = RE_MARCA.exec(texto); m; m = RE_MARCA.exec(texto)) {
      const a = ini + m.index;
      const nodo = tree.resolveInner(a, 1).name;
      if (CODIGO.has(nodo)) continue;
      const z = a + m[0].length;
      b.push(marcaSig.range(a, a + 2), marca.range(a + 2, z - 2), marcaSig.range(z - 2, z));
    }
  }
  return Decoration.set(b, true);
}

export const marcasEditor = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = decorarMarcas(view); }
  update(u) { if (u.docChanged || u.viewportChanged || u.selectionSet) this.decorations = decorarMarcas(u.view); }
}, { decorations: (v) => v.decorations });

export const temaExtras = EditorView.baseTheme({
  '.cm-llamada': { borderLeft: '3px solid rgb(var(--co))', backgroundColor: 'rgba(var(--co), 0.09)', paddingLeft: '0.6em !important' },
  '.cm-llamada-primera': { fontWeight: '600', borderTopRightRadius: '6px' },
  '.cm-llamada-ultima': { borderBottomRightRadius: '6px' },
  '.cm-resaltado': { backgroundColor: 'rgba(255, 208, 0, 0.35)', borderRadius: '2px' },
  '.cm-resaltado-sig': { color: 'var(--text-faint)' },
});

// ---------- Autocompletado «@»: elegir una llamada al principio de una línea ----------
// Se puede usar tal cual («@aviso») o dentro de una cita («> @aviso»). El resultado es «> [!warning] Aviso» y
// el cursor queda en la línea siguiente, dentro de la llamada.
export function llamadaSource() {
  return (context) => {
    const antes = context.matchBefore(/^[ \t]*(?:>[ \t]*)*@[^\s@]*$/u);
    if (!antes) return null;
    const arroba = antes.text.lastIndexOf('@');
    const q = antes.text.slice(arroba + 1);
    const prefijo = antes.text.slice(0, arroba);
    const dentroDeCita = prefijo.includes('>');
    const opciones = LLAMADAS
      .map((l) => ({ l, s: q ? Math.max(fuzzyScore(q, l.nombre), fuzzyScore(q, l.id), ...l.alias.map((a) => fuzzyScore(q, a))) : 1 }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => (q ? b.s - a.s : 0))
      .map(({ l }) => ({
        label: l.nombre,
        detail: `[!${l.id}]`,
        type: 'callout',
        apply: (view, _c, from, to) => {
          const marcaCita = prefijo.trimStart().replace(/\s*$/, ' ');
          const cuerpo = dentroDeCita ? `[!${l.id}] ${l.nombre}\n${marcaCita}` : `> [!${l.id}] ${l.nombre}\n> `;
          view.dispatch({
            changes: { from, to, insert: cuerpo },
            selection: { anchor: from + cuerpo.length },
            userEvent: 'input.complete',
          });
        },
      }));
    if (!opciones.length) return null;
    return { from: antes.from + arroba, options: opciones, filter: false };
  };
}

// Abre el menú de llamadas en la línea actual: escribe «@» (o lo aprovecha) y pide la lista.
export function pedirLlamada(view, startCompletion) {
  const linea = view.state.doc.lineAt(view.state.selection.main.head);
  const vacia = linea.text.trim() === '' || /^[ \t]*(?:>[ \t]*)+$/.test(linea.text);
  if (!vacia) {
    // En mitad de una línea con texto: la llamada empieza en una línea nueva debajo.
    view.dispatch({ changes: { from: linea.to, insert: '\n' }, selection: { anchor: linea.to + 1 } });
  }
  const pos = view.state.selection.main.head;
  view.dispatch({ changes: { from: pos, insert: '@' }, selection: { anchor: pos + 1 } });
  view.focus();
  startCompletion(view);
}
