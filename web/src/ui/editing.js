import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { startCompletion } from '@codemirror/autocomplete';
import { numerosPorNivel } from './listas.js';

// Comandos de edición de Markdown. Todos reciben el EditorView y devuelven true.

// Líneas afectadas por la selección (sin repetir).
function lineasSeleccionadas(state) {
  const vistas = new Set();
  const out = [];
  for (const r of state.selection.ranges) {
    for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) {
      if (!vistas.has(n)) { vistas.add(n); out.push(state.doc.line(n)); }
    }
  }
  return out;
}

const RE_LISTA = /^(\s*)([-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)?/;

// Pone o quita un prefijo de línea: 'bullet' (- ), 'number' (1. ), 'quote' (> ).
// Si todas las líneas seleccionadas ya lo tienen, lo quita.
export function toggleLinePrefix(tipo) {
  const prueba = { bullet: /^\s*[-*+]\s+(?!\[[ xX]\])/, number: /^\s*\d+[.)]\s+/, quote: /^\s*>/ }[tipo];
  return (view) => {
    const lineas = lineasSeleccionadas(view.state);
    const todas = lineas.every((l) => prueba.test(l.text));
    const numeros = numerosPorNivel(lineas.map((l) => l.text));
    const changes = lineas.map((l) => {
      if (tipo === 'quote') {
        const m = /^(\s*)>\s?/.exec(l.text);
        return todas ? { from: l.from, to: l.from + m[0].length, insert: m[1] } : { from: l.from, insert: '> ' };
      }
      const [todo, sangria] = RE_LISTA.exec(l.text);
      const prefijo = todas ? '' : tipo === 'bullet' ? '- ' : `${numeros[lineas.indexOf(l)]}. `;
      return { from: l.from, to: l.from + todo.length, insert: sangria + prefijo };
    });
    view.dispatch({ changes });
    view.focus();
    return true;
  };
}

// Encabezado de nivel 1–6, o 0 para texto normal. Si la línea ya tiene ese nivel, lo quita.
export function setHeading(nivel) {
  return (view) => {
    const changes = lineasSeleccionadas(view.state).map((l) => {
      const m = /^(\s*)(#{1,6})\s+/.exec(l.text);
      const actual = m ? m[2].length : 0;
      const nuevo = actual === nivel ? 0 : nivel;
      return { from: l.from, to: l.from + (m ? m[0].length : 0), insert: nuevo ? `${'#'.repeat(nuevo)} ` : '' };
    });
    view.dispatch({ changes });
    view.focus();
    return true;
  };
}

// Ctrl+K: con selección → [texto](|); sin selección → [[|]] y abre el autocompletado de notas.
export function insertLink(view) {
  const { state } = view;
  const r = state.selection.main;
  if (r.empty) {
    view.dispatch({ changes: { from: r.from, insert: '[[]]' }, selection: { anchor: r.from + 2 } });
    view.focus();
    startCompletion(view);
    return true;
  }
  const texto = state.sliceDoc(r.from, r.to);
  const esUrl = /^https?:\/\/\S+$/.test(texto);
  const insert = esUrl ? `[](${texto})` : `[${texto}]()`;
  view.dispatch({ changes: { from: r.from, to: r.to, insert }, selection: { anchor: esUrl ? r.from + 1 : r.from + insert.length - 1 } });
  view.focus();
  return true;
}

export function insertTable(view) {
  const { state } = view;
  const linea = state.doc.lineAt(state.selection.main.head);
  const plantilla = '| Columna 1 | Columna 2 | Columna 3 |\n| --- | --- | --- |\n|  |  |  |\n';
  const antes = linea.text.trim() ? '\n\n' : '';
  const pos = linea.text.trim() ? linea.to : linea.from;
  const inicio = pos + antes.length;
  view.dispatch({
    changes: { from: pos, insert: antes + plantilla },
    selection: EditorSelection.range(inicio + 2, inicio + 11),
    effects: EditorView.scrollIntoView(inicio),
  });
  view.focus();
  return true;
}

// Alinea las columnas de la tabla en la que está el cursor.
export { ops as tableOps } from './tables.js';

// [[…]]: envuelve la selección (o deja el cursor entre los corchetes) y abre las sugerencias de notas.
export function insertWikilink(view) {
  const { state } = view;
  const cambios = [];
  const rangos = [];
  let delta = 0;
  for (const r of state.selection.ranges) {
    const t = state.sliceDoc(r.from, r.to);
    cambios.push({ from: r.from, to: r.to, insert: `[[${t}]]` });
    const pos = r.from + delta + 2;
    rangos.push(EditorSelection.range(pos, pos + t.length));
    delta += 4;
  }
  view.dispatch({ changes: cambios, selection: EditorSelection.create(rangos, state.selection.mainIndex) });
  view.focus();
  if (state.selection.main.empty) startCompletion(view);
  return true;
}

// Inserta «#» y abre las sugerencias de etiquetas.
export function insertTag(view) {
  view.dispatch(view.state.replaceSelection('#'));
  view.focus();
  startCompletion(view);
  return true;
}
