import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { foldService, foldGutter, foldEffect, unfoldEffect, foldedRanges, syntaxTree, indentUnit } from '@codemirror/language';
import { settings } from '../core/settings.js';
import { fuzzyScore } from './switcher.js';

// ---------- Plegado de encabezados y de elementos de lista ----------

const RE_ENCABEZADO = /^(#{1,6})\s+\S/;
const RE_ITEM = /^(\s*)([-*+]|\d+[.)])\s/;

const anchoSangria = (txt) => {
  let n = 0;
  for (const c of txt) { if (c === ' ') n += 1; else if (c === '\t') n += 4; else break; }
  return n;
};
const vacia = (t) => !t.trim();

// Rango plegable que empieza en la línea dada (o null). Se pliega desde el final de esa línea.
function rangoPlegable(state, linea) {
  const doc = state.doc;
  const texto = linea.text;
  let fin = null;
  const h = RE_ENCABEZADO.exec(texto);
  if (h && !/^(?:Fenced|Code)/.test(syntaxTree(state).resolveInner(linea.from, 1).name)) {
    const nivel = h[1].length;
    let ult = linea.number;
    for (let n = linea.number + 1; n <= doc.lines; n++) {
      const t = doc.line(n).text;
      const m = RE_ENCABEZADO.exec(t);
      if (m && m[1].length <= nivel && !/^(?:Fenced|Code)/.test(syntaxTree(state).resolveInner(doc.line(n).from, 1).name)) break;
      if (!vacia(t)) ult = n;
    }
    if (ult > linea.number) fin = doc.line(ult).to;
  } else if (RE_ITEM.test(texto)) {
    const nivel = anchoSangria(texto);
    let ult = linea.number;
    for (let n = linea.number + 1; n <= doc.lines; n++) {
      const t = doc.line(n).text;
      if (vacia(t) || anchoSangria(t) <= nivel) break;
      ult = n;
    }
    if (ult > linea.number) fin = doc.line(ult).to;
  }
  return fin == null ? null : { from: linea.to, to: fin };
}

export const servicioPlegado = foldService.of((state, desde) => rangoPlegable(state, state.doc.lineAt(desde)));

const marcador = (abierto) => {
  const el = document.createElement('span');
  el.className = `plegar-marca ${abierto ? 'abierto' : 'cerrado'}`;
  el.textContent = abierto ? '▾' : '▸';
  return el;
};

// Flechas en el margen. En móvil están ocultas por defecto (se pliega con comandos o tocando «…»).
export const plegadoExtension = (activo) => [
  servicioPlegado,
  ...(activo ? [foldGutter({ markerDOM: marcador })] : []),
];
export const plegadoPorDefecto = () => !matchMedia('(pointer: coarse)').matches;

function plegadoEn(view, pos) {
  let hallado = null;
  foldedRanges(view.state).between(pos, pos, (from, to) => { if (!hallado) hallado = { from, to }; });
  return hallado;
}

// Pliega o despliega el bloque de la línea del cursor (o el del encabezado/elemento padre más cercano).
export function alternarPlegado(view) {
  const { state } = view;
  const linea = state.doc.lineAt(state.selection.main.head);
  const plegado = plegadoEn(view, linea.to);
  if (plegado && plegado.from === linea.to) { view.dispatch({ effects: unfoldEffect.of(plegado) }); return true; }
  // La propia línea o, si no se puede, el elemento que la contiene.
  for (let n = linea.number; n >= 1; n--) {
    const l = state.doc.line(n);
    const r = rangoPlegable(state, l);
    if (r && r.to >= linea.from) {
      const ya = plegadoEn(view, r.from);
      view.dispatch(ya && ya.from === r.from
        ? { effects: unfoldEffect.of(ya) }
        : { effects: foldEffect.of(r), selection: EditorSelection.cursor(Math.min(state.selection.main.head, r.from)) });
      return true;
    }
    if (RE_ENCABEZADO.test(l.text)) break;
  }
  return false;
}

// Pliega (o despliega) todo lo plegable de un nivel: encabezados y elementos de lista con hijos.
export function plegarTodo(view, plegar = true) {
  const { state } = view;
  const efectos = [];
  if (plegar) {
    for (let n = 1; n <= state.doc.lines; n++) {
      const r = rangoPlegable(state, state.doc.line(n));
      if (r) efectos.push(foldEffect.of(r));
    }
  } else {
    foldedRanges(state).between(0, state.doc.length, (from, to) => { efectos.push(unfoldEffect.of({ from, to })); });
  }
  if (efectos.length) view.dispatch({ effects: efectos });
  return true;
}

// ---------- Elementos de lista con sus hijos (como el plugin Outliner) ----------

// Líneas del elemento de lista de la línea n: [primera, última]. null si no es un elemento.
function bloqueItem(doc, n) {
  const l = doc.line(n);
  if (!RE_ITEM.test(l.text)) return null;
  const nivel = anchoSangria(l.text);
  let ult = n;
  for (let i = n + 1; i <= doc.lines; i++) {
    const t = doc.line(i).text;
    if (vacia(t) || anchoSangria(t) <= nivel) break;
    ult = i;
  }
  return { primera: n, ultima: ult, nivel };
}

// Elemento «hermano» anterior o siguiente (mismo nivel, mismo padre).
function hermano(doc, b, dir) {
  if (dir < 0) {
    for (let i = b.primera - 1; i >= 1; i--) {
      const t = doc.line(i).text;
      if (vacia(t) || !RE_ITEM.test(t) && anchoSangria(t) === 0) return null;
      const a = anchoSangria(t);
      if (a < b.nivel) return null;
      if (a === b.nivel && RE_ITEM.test(t)) return bloqueItem(doc, i);
    }
    return null;
  }
  const i = b.ultima + 1;
  if (i > doc.lines) return null;
  const t = doc.line(i).text;
  if (!RE_ITEM.test(t) || anchoSangria(t) !== b.nivel) return null;
  return bloqueItem(doc, i);
}

// Alt+↑/↓ sobre un elemento de lista: lo mueve con sus hijos. Si no es lista, devuelve false (se mueve la línea).
export function moverItem(view, dir) {
  const { state } = view;
  const doc = state.doc;
  const sel = state.selection.main;
  const n = doc.lineAt(sel.head).number;
  const b = bloqueItem(doc, n);
  if (!b) return false;
  const otro = hermano(doc, b, dir);
  if (!otro) return true; // es lista pero no hay dónde ir: no hace nada (no rompe la lista)
  const a = dir < 0 ? otro : b;
  const z = dir < 0 ? b : otro;
  const desde = doc.line(a.primera).from;
  const hasta = doc.line(z.ultima).to;
  const textoA = doc.sliceString(doc.line(a.primera).from, doc.line(a.ultima).to);
  const textoZ = doc.sliceString(doc.line(z.primera).from, doc.line(z.ultima).to);
  const nuevo = `${textoZ}\n${textoA}`;
  const mover = dir < 0 ? -(textoA.length + 1) : (textoZ.length + 1); // lo que se desplaza el elemento movido
  const sigue = (p) => p + mover;
  view.dispatch({
    changes: { from: desde, to: hasta, insert: nuevo },
    selection: EditorSelection.range(sigue(sel.anchor), sigue(sel.head)),
    scrollIntoView: true,
    userEvent: 'move.line',
  });
  return true;
}

// Tab / Mayús+Tab sobre un elemento de lista: sangra o quita la sangría de él y de todos sus hijos.
// La sangría elegida (2, 4 espacios o tabulador) se ajusta para que la lista siga siendo lista en Markdown:
// el hijo se alinea, como mínimo, con el texto del elemento de arriba (bajo «1. » hacen falta 3 espacios).
// Mayús+Tab lo devuelve al nivel de su padre.
export function sangrarItem(view, dentro) {
  const { state } = view;
  const doc = state.doc;
  const unidad = state.facet(indentUnit);
  const conTab = unidad === '\t';
  const paso = conTab ? 4 : unidad.length;
  const escribir = (w) => (conTab ? '\t'.repeat(Math.floor(w / 4)) + ' '.repeat(w % 4) : ' '.repeat(w));
  const hechas = new Set();
  const cambios = [];
  for (const r of state.selection.ranges) {
    for (let n = doc.lineAt(r.from).number; n <= doc.lineAt(r.to).number; n++) {
      if (hechas.has(n)) continue;
      const b = bloqueItem(doc, n);
      if (!b) return false;
      let delta;
      if (dentro) {
        const previo = hermano(doc, b, -1);
        const textoPrevio = previo ? RE_ITEM_TEXTO.exec(doc.line(previo.primera).text) : null;
        delta = textoPrevio ? Math.max(paso, previo.nivel + textoPrevio[0].replace(/^[ \t]*/, '').length - b.nivel) : paso;
      } else {
        const padre = padreDe(doc, b);
        delta = (padre ? padre.nivel : Math.max(0, b.nivel - paso)) - b.nivel;
      }
      for (let i = b.primera; i <= b.ultima; i++) {
        if (hechas.has(i)) continue;
        hechas.add(i);
        if (!delta) continue;
        const l = doc.line(i);
        const inicial = /^[ \t]*/.exec(l.text)[0];
        const ancho = Math.max(0, anchoSangria(l.text) + delta);
        const nuevo = escribir(ancho);
        if (nuevo !== inicial) cambios.push({ from: l.from, to: l.from + inicial.length, insert: nuevo });
        // Un elemento numerado que entra en una sublista toma el número siguiente al de su hermano de arriba (o 1).
        const num = dentro && i === b.primera ? /^[ \t]*(\d+)[.)][ \t]/.exec(l.text) : null;
        if (num) {
          let siguiente = 1;
          for (let k = i - 1; k >= 1; k--) {
            const t = doc.line(k).text;
            if (vacia(t)) continue;
            const a = anchoSangria(t);
            if (a < ancho) break;
            const h = a === ancho && /^[ \t]*(\d+)[.)][ \t]/.exec(t);
            if (h) { siguiente = Number(h[1]) + 1; break; }
          }
          const desde = l.from + inicial.length;
          if (String(siguiente) !== num[1]) cambios.push({ from: desde, to: desde + num[1].length, insert: String(siguiente) });
        }
      }
    }
  }
  if (!cambios.length) return true;
  view.dispatch({ changes: cambios, userEvent: dentro ? 'input.indent' : 'delete.dedent' });
  return true;
}

// Hasta dónde empieza el texto de un elemento: «  - », «1. », «- [ ] »…
const RE_ITEM_TEXTO = /^\s*(?:[-*+]|\d+[.)])[ \t]+/;

// Elemento del que cuelga b (el anterior con menos sangría), o null.
function padreDe(doc, b) {
  for (let i = b.primera - 1; i >= 1; i--) {
    const t = doc.line(i).text;
    if (vacia(t)) continue;
    const a = anchoSangria(t);
    if (a < b.nivel) return RE_ITEM.test(t) ? bloqueItem(doc, i) : null;
    if (a === 0) return null;
  }
  return null;
}

export const teclasLista = [
  { key: 'Tab', run: (v) => sangrarItem(v, true) },
  { key: 'Shift-Tab', run: (v) => sangrarItem(v, false) },
];

// ---------- Pegar una URL sobre texto seleccionado → [texto](url) ----------

const RE_URL = /^(?:https?:\/\/|www\.)[^\s<>]+$/i;

// Ctrl/Cmd+Mayús+V pega como texto plano: el navegador no dice si se usó Mayús, así que se anota al pulsar la tecla.
let pegarPlanoHasta = 0;

export const pegarUrl = EditorView.domEventHandlers({
  keydown(e) {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key?.toLowerCase() === 'v') pegarPlanoHasta = Date.now() + 1500;
    return false;
  },
  paste(e, view) {
    if (Date.now() < pegarPlanoHasta) { pegarPlanoHasta = 0; return false; }
    if (!settings.get('pegarUrlEnlace', true)) return false;
    const sel = view.state.selection.main;
    if (sel.empty || view.state.selection.ranges.length > 1) return false;
    const txt = (e.clipboardData?.getData('text/plain') || '').trim();
    if (!RE_URL.test(txt)) return false;
    const elegido = view.state.sliceDoc(sel.from, sel.to);
    if (elegido.includes('\n') || /^\[.*\]\(.*\)$/.test(elegido)) return false;
    e.preventDefault();
    const url = /^www\./i.test(txt) ? `https://${txt}` : txt;
    const insert = `[${elegido}](${url})`;
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert },
      selection: EditorSelection.cursor(sel.from + insert.length),
      userEvent: 'input.paste',
    });
    return true;
  },
});

// ---------- Fechas en lenguaje natural con «@» ----------

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const dosDigitos = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`;
const sumarDias = (d, n) => { const r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return r; };
const sumarMeses = (d, n) => {
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  r.setDate(Math.min(d.getDate(), new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()));
  return r;
};
const proximoDia = (hoy, dia) => sumarDias(hoy, ((dia - hoy.getDay() + 6) % 7) + 1);

// Candidatos: [etiqueta que se escribe, fecha]. «alias» sirve para filtrar sin tildes.
export function candidatosFecha(q, hoy = new Date()) {
  const lista = [
    ['hoy', hoy, ['today']],
    ['mañana', sumarDias(hoy, 1), ['manana', 'tomorrow']],
    ['pasado mañana', sumarDias(hoy, 2), ['pasado manana']],
    ['ayer', sumarDias(hoy, -1), ['yesterday']],
    ['anteayer', sumarDias(hoy, -2), []],
    ['semana que viene', sumarDias(hoy, 7), ['proxima semana', 'next week', 'en una semana']],
    ['mes que viene', sumarMeses(hoy, 1), ['proximo mes', 'next month']],
    ['fin de mes', new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0), ['final de mes', 'end of month']],
  ];
  DIAS.forEach((d, i) => lista.push([d, proximoDia(hoy, i), [sinTildes(d), DIAS_EN[i], `proximo ${sinTildes(d)}`, `el ${sinTildes(d)}`]]));
  const n = sinTildes(q).trim();
  const m = /^(?:en\s+)?(-?\d{1,3})\s*(d|di|dia|dias|s|sem|semana|semanas|m|mes|meses)?$/.exec(n);
  const dinamicos = [];
  if (m) {
    const cant = Number(m[1]);
    const u = m[2] || 'd';
    const unidad = u.startsWith('s') ? 'semanas' : u.startsWith('m') ? 'meses' : 'días';
    const fecha = unidad === 'semanas' ? sumarDias(hoy, cant * 7) : unidad === 'meses' ? sumarMeses(hoy, cant) : sumarDias(hoy, cant);
    dinamicos.push([`en ${cant} ${unidad}`, fecha, []]);
  }
  const mdia = /^(?:en\s+)?(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(n);
  if (mdia) {
    const dd = Number(mdia[1]); const mm = Number(mdia[2]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      let f = new Date(hoy.getFullYear(), mm - 1, dd);
      if (f < sumarDias(hoy, -180)) f = new Date(hoy.getFullYear() + 1, mm - 1, dd);
      dinamicos.push([`${dd}/${mm}`, f, []]);
    }
  }
  const todos = [...dinamicos, ...lista];
  if (!n) return lista.slice(0, 8);
  return todos.filter(([et, , al]) => dinamicos.some((d) => d[0] === et) || sinTildes(et).startsWith(n) || al.some((a) => a.startsWith(n)));
}

const nombreDia = (d) => DIAS[d.getDay()].slice(0, 3);

export function formatoFecha(d) {
  const f = settings.get('fechaFormato', 'iso');
  const s = iso(d);
  return f === 'wiki' ? `[[${s}]]` : s;
}

// «@» en medio de una línea (o con texto después de «@» al principio): fecha en lenguaje natural.
export function fechaSource(app) {
  return (context) => {
    const antes = context.matchBefore(/(?:^|[\s(])@[\p{L}\p{N}\/ ]{0,24}$/u);
    if (!antes) return null;
    const arroba = antes.text.lastIndexOf('@');
    const q = antes.text.slice(arroba + 1);
    const enInicio = /^[ \t]*(?:>[ \t]*)*$/.test(context.state.doc.lineAt(context.pos).text.slice(0, context.pos - context.state.doc.lineAt(context.pos).from - q.length - 1));
    if (enInicio && !q.trim()) return null; // al principio de línea «@» solo ofrece llamadas
    const opciones = candidatosFecha(q).map(([et, fecha]) => ({
      label: et,
      detail: `${nombreDia(fecha)} ${iso(fecha)}`,
      type: 'fecha',
      apply: (view, _c, from, to) => {
        const txt = formatoFecha(fecha);
        view.dispatch({ changes: { from, to, insert: txt }, selection: EditorSelection.cursor(from + txt.length), userEvent: 'input.complete' });
      },
    }));
    // Personas: las de personas.md (perfil) y las que aportan los plugins (la Agenda). Tras las fechas, por parecido.
    // Se escribe solo el nombre (o «Nombre (Centro)» si hay dos con el mismo nombre).
    const gente = (app?.perfil?.personasArroba() || []).map((p) => ({ name: p.insertar, label: p.nombre, detail: p.detalle || 'persona' }));
    for (const r of app?.plugins?.registros('personas') || []) for (const p of r.items) if (!gente.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) gente.push(p);
    const personas = gente
      .map((p) => ({ p, s: q.trim() ? Math.max(fuzzyScore(q.trim(), p.name), ...p.name.split(/[\s·/()]+/).filter(Boolean).map((w) => fuzzyScore(q.trim(), w))) : 1 }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map(({ p }) => ({
        label: `@${p.label || p.name}`,
        detail: p.detail || 'persona',
        type: 'persona',
        apply: (view, _c, from, to) => {
          const txt = `@${p.name}`;
          const resto = view.state.sliceDoc(to, to + 1);
          const ins = /\s|^$/.test(resto) ? txt : `${txt} `;
          view.dispatch({ changes: { from, to, insert: ins }, selection: EditorSelection.cursor(from + ins.length), userEvent: 'input.complete' });
        },
      }));
    const todas = [...opciones, ...personas];
    if (!todas.length) return null;
    return { from: antes.from + antes.text.lastIndexOf('@'), options: todas, filter: false };
  };
}

// ---------- Recuento de la selección ----------

export function contarTexto(texto) {
  return {
    palabras: (texto.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length,
    caracteres: texto.length,
  };
}

// Pega el portapapeles como texto plano, tal cual (sin convertir URLs ni adjuntos).
export async function pegarTextoPlano(view) {
  const texto = await navigator.clipboard.readText();
  if (!texto) return false;
  const sel = view.state.selection.main;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: texto },
    selection: EditorSelection.cursor(sel.from + texto.length),
    scrollIntoView: true,
    userEvent: 'input.paste',
  });
  view.focus();
  return true;
}
