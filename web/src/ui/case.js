import { EditorSelection } from '@codemirror/state';

// Transformaciones de mayúsculas y minúsculas. Funcionan con varios cursores a la vez; si un cursor
// no tiene selección, se aplican a la palabra que tiene debajo.

const palabras = (s) => s.match(/[\p{L}\p{N}]+/gu) || [];
const cap = (w) => w.charAt(0).toLocaleUpperCase('es') + w.slice(1);

export const TRANSFORMACIONES = {
  mayusculas: (s) => s.toLocaleUpperCase('es'),
  minusculas: (s) => s.toLocaleLowerCase('es'),
  // «Oración»: todo en minúsculas salvo la primera letra de cada frase (tras . ! ? ¿ ¡ o un salto de línea).
  oracion: (s) => {
    const bajo = s.toLocaleLowerCase('es');
    return bajo.replace(/(^\s*|[.!?]\s+|\n\s*)([¡¿]?)(\p{L})/gu, (_, pre, signo, l) => pre + signo + l.toLocaleUpperCase('es'));
  },
  // camelCase: «hola mundo-cruel» → «holaMundoCruel».
  camel: (s) => palabras(s).map((w, i) => (i ? cap(w.toLocaleLowerCase('es')) : w.toLocaleLowerCase('es'))).join(''),
};

export function transformarTexto(tipo) {
  const f = TRANSFORMACIONES[tipo];
  return (view) => {
    const { state } = view;
    const cambios = [];
    const rangos = [];
    let delta = 0;
    let hay = false;
    for (const r of state.selection.ranges) {
      let from = r.from, to = r.to;
      if (r.empty) {
        const w = state.wordAt(r.head);
        if (!w) { rangos.push(EditorSelection.range(r.anchor + delta, r.head + delta)); continue; }
        from = w.from; to = w.to;
      }
      const viejo = state.sliceDoc(from, to);
      const nuevo = f(viejo);
      if (nuevo !== viejo) { cambios.push({ from, to, insert: nuevo }); hay = true; }
      const d = nuevo.length - viejo.length;
      if (r.empty) {
        const pos = Math.min(r.head + delta + d, to + delta + d);
        rangos.push(EditorSelection.cursor(Math.max(from + delta, pos)));
      } else {
        rangos.push(EditorSelection.range(from + delta, to + delta + d));
      }
      delta += d;
    }
    if (!hay) return true;
    view.dispatch({ changes: cambios, selection: EditorSelection.create(rangos, state.selection.mainIndex) });
    view.focus();
    return true;
  };
}
