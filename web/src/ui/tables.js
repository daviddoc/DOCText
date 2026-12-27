import { EditorSelection, StateEffect, StateField, Prec } from '@codemirror/state';
import { EditorView, Decoration, ViewPlugin, keymap } from '@codemirror/view';
import { isolateHistory } from '@codemirror/commands';
import { menuTeclado } from './menu-teclado.js';
import { normalize } from '../core/paths.js';

// ============================================================================
// Tablas Markdown en el editor: leer la tabla del cursor, operar con filas y
// columnas, escribirla alineada, Tab/Intro entre celdas, pegar desde Excel,
// barra flotante y filtro. La tabla del texto es lo único que existe: cada
// acción cambia ese texto (y se deshace con Ctrl+Z).
// ============================================================================

const esFila = (texto) => /^\s*\|/.test(texto);
const esSeparador = (celdas) => celdas.length > 0 && celdas.every((c) => /^:?-+:?$/.test(c.trim()));
const ancho = (s) => [...s].length;

// Divide una fila en celdas. Respeta \| y las barras dentro de `código`.
export function splitRow(linea) {
  let t = linea.trim();
  if (t.startsWith('|')) t = t.slice(1);
  const celdas = [];
  let actual = '', codigo = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '\\' && t[i + 1] === '|') { actual += '\\|'; i++; continue; }
    if (c === '`') codigo = !codigo;
    if (c === '|' && !codigo) { celdas.push(actual.trim()); actual = ''; continue; }
    actual += c;
  }
  if (actual.trim() || !t.trimEnd().endsWith('|')) celdas.push(actual.trim());
  return celdas;
}

// Columna en la que está una posición dentro de una línea de tabla.
function columnaEn(linea, ch) {
  const inicio = linea.search(/\|/);
  let col = -1, codigo = false;
  for (let i = inicio; i < ch && i < linea.length; i++) {
    const c = linea[i];
    if (c === '\\' && linea[i + 1] === '|') { i++; continue; }
    if (c === '`') codigo = !codigo;
    if (c === '|' && !codigo) col++;
  }
  return Math.max(0, col);
}

// Lee la tabla que contiene la posición `pos`. Devuelve null si no hay tabla.
//   rows: filas de celdas (la 0 es el encabezado; el separador no está), aligns: '' | 'l' | 'c' | 'r'
//   row/col: celda del cursor; from/to: posiciones de la tabla en el documento
export function tableAt(state, pos) {
  const doc = state.doc;
  const linea = doc.lineAt(pos);
  if (!esFila(linea.text)) return null;
  let a = linea.number, b = linea.number;
  while (a > 1 && esFila(doc.line(a - 1).text)) a--;
  while (b < doc.lines && esFila(doc.line(b + 1).text)) b++;
  const lineas = [];
  for (let n = a; n <= b; n++) lineas.push(doc.line(n));
  const filas = lineas.map((l) => splitRow(l.text));
  const sep = filas.findIndex(esSeparador);
  if (sep !== 1) return null; // una tabla Markdown necesita encabezado + separador
  const cols = Math.max(...filas.map((f) => f.length));
  const aligns = Array.from({ length: cols }, (_, i) => {
    const c = (filas[1][i] || '').trim();
    return c.startsWith(':') && c.endsWith(':') ? 'c' : c.endsWith(':') ? 'r' : c.startsWith(':') ? 'l' : '';
  });
  const rows = filas.filter((_, k) => k !== 1).map((f) => Array.from({ length: cols }, (_, i) => f[i] ?? ''));
  const k = linea.number - a; // índice de línea dentro de la tabla
  const row = k <= 1 ? 0 : k - 1;
  const col = Math.min(cols - 1, columnaEn(linea.text, pos - linea.from));
  return {
    from: lineas[0].from, to: lineas.at(-1).to, firstLine: a, lastLine: b,
    rows, aligns, cols, row, col, lineRows: lineas.map((_, i) => (i === 0 ? 0 : i === 1 ? -1 : i - 1)),
  };
}

// Escribe la tabla con las columnas alineadas. Devuelve el texto y la posición de cada celda.
export function serialize(rows, aligns) {
  const cols = aligns.length;
  const anchos = Array.from({ length: cols }, (_, i) => Math.max(3, ...rows.map((r) => ancho(r[i] || ''))));
  const rellenar = (s, w, al) => {
    const falta = w - ancho(s);
    if (al === 'r') return ' '.repeat(falta) + s;
    if (al === 'c') return ' '.repeat(Math.floor(falta / 2)) + s + ' '.repeat(Math.ceil(falta / 2));
    return s + ' '.repeat(falta);
  };
  const lineas = [];
  const celdas = []; // celdas[fila][col] = { off, len } relativo al inicio del texto
  let off = 0;
  const fila = (r, k) => {
    let linea = '|';
    const pos = [];
    for (let i = 0; i < cols; i++) {
      const s = r[i] || '';
      const relleno = rellenar(s, anchos[i], aligns[i]);
      const dentro = relleno.indexOf(s);
      pos.push({ off: off + linea.length + 1 + (s ? dentro : 0), len: s.length });
      linea += ` ${relleno} |`;
    }
    celdas[k] = pos;
    lineas.push(linea);
    off += linea.length + 1;
  };
  fila(rows[0], 0);
  const sep = `| ${anchos.map((w, i) => {
    const al = aligns[i];
    const g = '-'.repeat(w - (al === 'c' ? 2 : al ? 1 : 0));
    return al === 'c' ? `:${g}:` : al === 'r' ? `${g}:` : al === 'l' ? `:${g}` : g;
  }).join(' | ')} |`;
  lineas.push(sep);
  off += sep.length + 1;
  rows.slice(1).forEach((r, k) => fila(r, k + 1));
  return { text: lineas.join('\n'), cells: celdas };
}

// Reescribe la tabla y deja el cursor en la celda (row, col). select: seleccionar su contenido.
function escribir(view, t, rows, aligns, row, col, { select = false, extra = {} } = {}) {
  const { text, cells } = serialize(rows, aligns);
  const r = Math.max(0, Math.min(row, rows.length - 1));
  const c = Math.max(0, Math.min(col, aligns.length - 1));
  const celda = cells[r][c];
  const anchor = t.from + celda.off;
  const sel = select && celda.len ? EditorSelection.range(anchor, anchor + celda.len) : EditorSelection.cursor(anchor + celda.len);
  view.dispatch({
    changes: { from: t.from, to: t.to, insert: text },
    selection: sel,
    scrollIntoView: true,
    userEvent: 'input.table',
    ...extra,
  });
  return true;
}

const vacia = (n) => Array.from({ length: n }, () => '');

// Filas afectadas por la selección (para borrar o duplicar varias a la vez). Nunca el encabezado.
function filasSeleccionadas(state, t) {
  const set = new Set();
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number, b = state.doc.lineAt(r.to).number;
    for (let n = Math.max(a, t.firstLine); n <= Math.min(b, t.lastLine); n++) {
      const fila = t.lineRows[n - t.firstLine];
      if (fila > 0) set.add(fila);
    }
  }
  if (!set.size && t.row > 0) set.add(t.row);
  return [...set].sort((x, y) => x - y);
}

const ordenador = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const numero = (s) => {
  const limpio = s.replace(/[€$%\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(limpio) ? parseFloat(limpio) : null;
};

// ---- Operaciones (cada una recibe el view y devuelve true si actuó) ----
const con = (fn) => (view) => {
  const t = tableAt(view.state, view.state.selection.main.head);
  if (!t) return false;
  return fn(view, t) ?? true;
};

export const ops = {
  align: con((v, t) => escribir(v, t, t.rows, t.aligns, t.row, t.col)),
  // Filas ↔ columnas. La primera columna pasa a ser la cabecera; las columnas que quedan con solo números van a la derecha.
  transpose: con((v, t) => {
    const rows = Array.from({ length: t.cols }, (_, j) => t.rows.map((r) => r[j] ?? ''));
    const n = rows[0].length;
    const aligns = Array.from({ length: n }, (_, i) => (i === 0 ? t.aligns[0] || '' : rows.slice(1).every((r) => !r[i].trim() || numero(r[i]) !== null) && rows.slice(1).some((r) => r[i].trim()) ? 'r' : ''));
    return escribir(v, t, rows, aligns, Math.min(t.col, rows.length - 1), Math.min(t.row, n - 1));
  }),
  rowBelow: con((v, t) => {
    const filtro = v.state.field(filtroField, false);
    const rows = t.rows.map((r) => [...r]);
    // Con un filtro activo, la fila nueva va al final de la tabla real.
    const en = filtro ? rows.length : t.row + 1;
    rows.splice(en, 0, vacia(t.cols));
    return escribir(v, t, rows, t.aligns, en, t.col);
  }),
  rowAbove: con((v, t) => {
    const filtro = v.state.field(filtroField, false);
    const rows = t.rows.map((r) => [...r]);
    const en = filtro ? rows.length : Math.max(1, t.row);
    rows.splice(en, 0, vacia(t.cols));
    return escribir(v, t, rows, t.aligns, en, t.col);
  }),
  colLeft: con((v, t) => {
    const rows = t.rows.map((r) => { const x = [...r]; x.splice(t.col, 0, ''); return x; });
    const al = [...t.aligns]; al.splice(t.col, 0, '');
    return escribir(v, t, rows, al, t.row, t.col);
  }),
  colRight: con((v, t) => {
    const rows = t.rows.map((r) => { const x = [...r]; x.splice(t.col + 1, 0, ''); return x; });
    const al = [...t.aligns]; al.splice(t.col + 1, 0, '');
    return escribir(v, t, rows, al, t.row, t.col + 1);
  }),
  duplicateRow: con((v, t) => {
    const sel = filasSeleccionadas(v.state, t);
    if (!sel.length) return false;
    const rows = t.rows.map((r) => [...r]);
    const copia = sel.map((i) => [...rows[i]]);
    rows.splice(sel.at(-1) + 1, 0, ...copia);
    return escribir(v, t, rows, t.aligns, sel.at(-1) + copia.length, t.col);
  }),
  deleteRow: con((v, t) => {
    let sel = filasSeleccionadas(v.state, t);
    if (!sel.length) {
      // En el encabezado: la primera fila pasa a ser el encabezado.
      if (t.rows.length < 2) return false;
      sel = [0];
    }
    const rows = t.rows.filter((_, i) => !sel.includes(i));
    if (!rows.length) return false;
    if (rows.length === 1 && sel[0] !== 0) rows.push(vacia(t.cols)); // que quede al menos una fila de datos
    return escribir(v, t, rows, t.aligns, Math.min(sel[0], rows.length - 1), t.col);
  }),
  deleteCol: con((v, t) => {
    if (t.cols < 2) return false;
    const rows = t.rows.map((r) => r.filter((_, i) => i !== t.col));
    const al = t.aligns.filter((_, i) => i !== t.col);
    return escribir(v, t, rows, al, t.row, Math.min(t.col, al.length - 1));
  }),
  moveRowUp: con((v, t) => {
    if (t.row < 2) return false;
    const rows = t.rows.map((r) => [...r]);
    [rows[t.row - 1], rows[t.row]] = [rows[t.row], rows[t.row - 1]];
    return escribir(v, t, rows, t.aligns, t.row - 1, t.col);
  }),
  moveRowDown: con((v, t) => {
    if (t.row < 1 || t.row >= t.rows.length - 1) return false;
    const rows = t.rows.map((r) => [...r]);
    [rows[t.row + 1], rows[t.row]] = [rows[t.row], rows[t.row + 1]];
    return escribir(v, t, rows, t.aligns, t.row + 1, t.col);
  }),
  moveColLeft: con((v, t) => {
    if (t.col < 1) return false;
    const cambia = (a) => { const x = [...a]; [x[t.col - 1], x[t.col]] = [x[t.col], x[t.col - 1]]; return x; };
    return escribir(v, t, t.rows.map(cambia), cambia(t.aligns), t.row, t.col - 1);
  }),
  moveColRight: con((v, t) => {
    if (t.col >= t.cols - 1) return false;
    const cambia = (a) => { const x = [...a]; [x[t.col + 1], x[t.col]] = [x[t.col], x[t.col + 1]]; return x; };
    return escribir(v, t, t.rows.map(cambia), cambia(t.aligns), t.row, t.col + 1);
  }),
  sortAsc: con((v, t) => ordenar(v, t, 1)),
  sortDesc: con((v, t) => ordenar(v, t, -1)),
  // Un solo botón: A→Z; si la columna ya está de A a Z, Z→A.
  sortToggle: con((v, t) => {
    const datos = t.rows.slice(1).map((r) => r[t.col]);
    const asc = [...datos].sort(comparar);
    const yaAsc = datos.length > 1 && datos.every((x, i) => x === asc[i]);
    return ordenar(v, t, yaAsc ? -1 : 1);
  }),
  alignLeft: con((v, t) => alinearCol(v, t, 'l')),
  alignCenter: con((v, t) => alinearCol(v, t, 'c')),
  alignRight: con((v, t) => alinearCol(v, t, 'r')),
  alignNone: con((v, t) => alinearCol(v, t, '')),
  copyTSV: con((v, t) => {
    const tsv = t.rows.map((r) => r.map((c) => c.replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n')).map((c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n');
    navigator.clipboard?.writeText(tsv).catch(() => {});
    return true;
  }),
  filter: (view) => {
    const t = tableAt(view.state, view.state.selection.main.head);
    if (!t) return false;
    view.dom.querySelector('.cm-table-toolbar')?.dispatchEvent(new CustomEvent('abrir-filtro'));
    return true;
  },
};

// Fechas en las celdas: 15/11/2026, 15-11-26, 2026-11-15 (también con hora detrás). Devuelve AAAAMMDD o null.
const fecha = (s) => {
  const t = s.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]\d{1,2}:\d{2}.*)?$/.exec(t);
  if (m) return +m[1] * 10000 + +m[2] * 100 + +m[3];
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s+\d{1,2}:\d{2}.*)?$/.exec(t);
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return y * 10000 + +m[2] * 100 + +m[1]; }
  return null;
};

function comparar(a, b) {
  const fa = fecha(a), fb = fecha(b);
  if (fa !== null && fb !== null) return fa - fb;
  const na = numero(a), nb = numero(b);
  if (na !== null && nb !== null) return na - nb;
  if (!a && b) return 1; // vacías al final
  if (a && !b) return -1;
  return ordenador.compare(a, b);
}

function ordenar(v, t, dir) {
  if (t.rows.length < 3) return false;
  const actual = t.rows[t.row];
  // Las celdas vacías van siempre al final, en los dos sentidos.
  const cuerpo = t.rows.slice(1).sort((a, b) => {
    const va = !a[t.col].trim(), vb = !b[t.col].trim();
    if (va !== vb) return va ? 1 : -1;
    return comparar(a[t.col], b[t.col]) * dir;
  });
  const rows = [t.rows[0], ...cuerpo];
  return escribir(v, t, rows, t.aligns, t.row === 0 ? 0 : rows.indexOf(actual), t.col);
}

function alinearCol(v, t, al) {
  const aligns = [...t.aligns];
  aligns[t.col] = al;
  return escribir(v, t, t.rows, aligns, t.row, t.col);
}

// ---- Teclado: Tab, Shift+Tab, Intro ----
function siguienteCelda(view, paso) {
  const t = tableAt(view.state, view.state.selection.main.head);
  if (!t || view.state.selection.ranges.length > 1) return false;
  let r = t.row, c = t.col + paso;
  const rows = t.rows.map((x) => [...x]);
  if (c >= t.cols) { c = 0; r++; }
  if (c < 0) { c = t.cols - 1; r--; }
  if (r < 0) return escribir(view, t, rows, t.aligns, 0, 0, { select: true });
  if (r >= rows.length) rows.push(vacia(t.cols)); // Tab en la última celda: fila nueva
  return escribir(view, t, rows, t.aligns, r, c, { select: true });
}

function intro(view) {
  const t = tableAt(view.state, view.state.selection.main.head);
  if (!t || view.state.selection.ranges.length > 1) return false;
  const rows = t.rows.map((x) => [...x]);
  const ultima = t.row === rows.length - 1;
  // Intro en una última fila vacía: se quita y se sale de la tabla.
  if (ultima && t.row > 0 && rows[t.row].every((c) => !c.trim())) {
    rows.pop();
    const { text } = serialize(rows, t.aligns);
    view.dispatch({ changes: { from: t.from, to: t.to, insert: `${text}\n` }, selection: { anchor: t.from + text.length + 1 }, scrollIntoView: true });
    return true;
  }
  if (ultima) rows.push(vacia(t.cols));
  return escribir(view, t, rows, t.aligns, t.row + 1, t.col);
}

const tecladoTablas = Prec.high(keymap.of([
  { key: 'Tab', run: (v) => siguienteCelda(v, 1) },
  { key: 'Shift-Tab', run: (v) => siguienteCelda(v, -1) },
  { key: 'Enter', run: intro },
]));

// ---- Pegar desde Excel, Calc, Google Sheets o una tabla de una web ----
function leerTSV(texto, sep = '\t') {
  const filas = [];
  let fila = [], celda = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"' && celda === '') comillas = true;
    else if (c === sep) { fila.push(celda); celda = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(celda); filas.push(fila); fila = []; celda = '';
    } else celda += c;
  }
  if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila); }
  return filas;
}

// ¿Es CSV? Dos o más líneas con el mismo número de separadores (fuera de comillas). Se prueba «;», tabulador y «,».
// Con comas, además, casi ninguna puede ir seguida de espacio: así una frase con comas no se toma por CSV.
export function detectarCSV(texto) {
  const plano = texto.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!plano.includes('\n') || /^\s*\|/.test(plano) || /^\s*(?:```|~~~|#|[-*+]\s|>)/m.test(plano)) return null;
  for (const sep of [';', '\t', ',']) {
    const filas = leerTSV(plano, sep);
    if (filas.length < 2) continue;
    const n = filas[0].length;
    if (n < 2 || !filas.every((f) => f.length === n)) continue;
    if (sep === ',') {
      const total = (plano.match(/,/g) || []).length, conEspacio = (plano.match(/, /g) || []).length;
      if (conEspacio > total * 0.3) continue;
    }
    return filas;
  }
  return null;
}

// Texto CSV → tabla Markdown (o null si no lo parece). Para la orden «Convertir CSV en tabla».
export function csvATabla(texto) {
  const filas = detectarCSV(texto);
  if (!filas) return null;
  const rows = filas.map((f) => f.map(limpiarCelda));
  return serialize(rows, vacia(rows[0].length)).text;
}

function enCodigo(state, pos) {
  const n = state.doc.lineAt(pos).number;
  let abierto = false;
  for (let i = 1; i < n; i++) if (/^\s{0,3}(`{3,}|~{3,})/.test(state.doc.line(i).text)) abierto = !abierto;
  return abierto;
}

function leerHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tabla = doc.querySelector('table');
  if (!tabla) return null;
  return [...tabla.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('th, td')].map((td) => td.innerText ?? td.textContent));
}

const limpiarCelda = (s) => String(s ?? '').trim().replace(/\r?\n/g, '<br>').replace(/(?<!\\)\|/g, '\\|');

function pegar(e, view) {
  const html = e.clipboardData?.getData('text/html') || '';
  const plano = e.clipboardData?.getData('text/plain') || '';
  let filas = null, csv = false;
  if (enCodigo(view.state, view.state.selection.main.from)) return false;
  if (/<table/i.test(html)) filas = leerHTML(html);
  if (!filas && plano.includes('\t')) filas = leerTSV(plano.replace(/\r?\n$/, ''));
  if (!filas) { filas = detectarCSV(plano); csv = !!filas; }
  if (!filas || !filas.length) return false;
  filas = filas.map((f) => f.map(limpiarCelda)).filter((f) => f.length);
  const nCols = Math.max(...filas.map((f) => f.length));
  if (nCols < 2 && filas.length < 2) return false; // una sola celda: pegado normal
  e.preventDefault();
  const state = view.state;
  const t = tableAt(state, state.selection.main.head);
  if (t) {
    // Dentro de una tabla: se rellenan las celdas desde la del cursor, ampliando si hace falta.
    const fila0 = t.row, col0 = t.col;
    const cols = Math.max(t.cols, col0 + nCols);
    const rows = t.rows.map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ''));
    const aligns = Array.from({ length: cols }, (_, i) => t.aligns[i] ?? '');
    filas.forEach((f, i) => {
      const r = fila0 + i;
      if (!rows[r]) rows[r] = vacia(cols);
      f.forEach((c, j) => { rows[r][col0 + j] = c; });
    });
    return escribir(view, t, rows, aligns, fila0 + filas.length - 1, col0 + nCols - 1);
  }
  // Fuera de una tabla: tabla nueva, con la primera fila como encabezado.
  const rows = filas.map((f) => Array.from({ length: nCols }, (_, i) => f[i] ?? ''));
  if (rows.length === 1) rows.push(vacia(nCols));
  const { text } = serialize(rows, vacia(nCols));
  const r = state.selection.main;
  const linea = state.doc.lineAt(r.from);
  const antes = r.from === linea.from ? (linea.number > 1 && state.doc.line(linea.number - 1).text.trim() ? '\n' : '') : '\n\n';
  const despues = r.to === state.doc.lineAt(r.to).to && r.to === state.doc.length ? '\n' : '\n\n';
  if (csv) {
    // El CSV se pega primero tal cual y luego se convierte, en otro paso del historial: Ctrl+Z devuelve el CSV.
    view.dispatch({ changes: { from: r.from, to: r.to, insert: plano }, userEvent: 'input.paste' });
    view.dispatch({
      changes: { from: r.from, to: r.from + plano.length, insert: antes + text + despues },
      selection: { anchor: r.from + antes.length + text.length },
      scrollIntoView: true,
      annotations: isolateHistory.of('full'),
      userEvent: 'input',
    });
    return true;
  }
  view.dispatch({
    changes: { from: r.from, to: r.to, insert: antes + text + despues },
    selection: { anchor: r.from + antes.length + text.length },
    scrollIntoView: true,
    userEvent: 'input.paste',
  });
  return true;
}

// ---- Filtro: oculta filas sin borrar nada ----
const ponerFiltro = StateEffect.define();
const filtroField = StateField.define({
  create: () => null,
  update(valor, tr) {
    for (const e of tr.effects) if (e.is(ponerFiltro)) return e.value;
    if (!valor) return valor;
    return { ...valor, from: tr.changes.mapPos(valor.from) };
  },
});

function filasOcultas(state, filtro) {
  if (!filtro?.query) return { decos: Decoration.none, visibles: 0, total: 0 };
  const t = tableAt(state, filtro.from);
  if (!t) return { decos: Decoration.none, visibles: 0, total: 0 };
  const q = normalize(filtro.query);
  const rangos = [];
  let visibles = 0;
  for (let n = t.firstLine + 2; n <= t.lastLine; n++) {
    const linea = state.doc.line(n);
    const celdas = splitRow(linea.text);
    const ver = celdas.every((c) => !c.trim()) || normalize(celdas.join(' ')).includes(q);
    if (ver) visibles++;
    else if (rangos.length && rangos.at(-1).to === linea.from - 1) rangos.at(-1).to = linea.to; // une filas seguidas
    else rangos.push({ from: linea.from - 1, to: linea.to });
  }
  const oculto = Decoration.replace({});
  return { decos: Decoration.set(rangos.map((r) => oculto.range(r.from, r.to))), visibles, total: t.lastLine - t.firstLine - 1 };
}

const filtroDecos = StateField.define({
  create: () => Decoration.none,
  update(_, tr) { return filasOcultas(tr.state, tr.state.field(filtroField)).decos; },
  provide: (f) => EditorView.decorations.from(f),
});

// ---- Barra flotante ----
const ICONOS = {
  rowAbove: '<path d="M3 11.5h14v5H3z M10 2.5v6 M7 5.5h6"/>',
  rowBelow: '<path d="M3 3.5h14v5H3z M10 11.5v6 M7 14.5h6"/>',
  colLeft: '<path d="M11.5 3h5v14h-5z M2.5 10h6 M5.5 7v6"/>',
  colRight: '<path d="M3.5 3h5v14h-5z M11.5 10h6 M14.5 7v6"/>',
  duplicateRow: '<path d="M3 4h11v4H3z M6 11h11v4H6z"/>',
  deleteRow: '<path d="M2.5 7.5h10v5h-10z M15 8.5l3 3M18 8.5l-3 3"/>',
  deleteCol: '<path d="M7.5 2.5h5v10h-5z M8.5 15l3 3M11.5 15l-3 3"/>',
  sortToggle: '<path d="M6 3.5v13M3 13.5l3 3 3-3 M12 5h5M12 9h4M12 13h3"/>',
  filter: '<path d="M3 4h14l-5.5 6.5V16l-3-1.5v-4z"/>',
  align: '<path d="M3 4h14M3 8h14M3 12h14M3 16h14 M8 4v12M13 4v12"/>',
  more: '<circle cx="5" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/>',
};

const BOTONES = [
  ['rowAbove', 'Insertar fila arriba', 'tabla-fila-arriba'],
  ['rowBelow', 'Insertar fila abajo', 'tabla-fila-abajo'],
  ['colLeft', 'Insertar columna a la izquierda', 'tabla-col-izq'],
  ['colRight', 'Insertar columna a la derecha', 'tabla-col-der'],
  ['duplicateRow', 'Duplicar fila', 'tabla-duplicar-fila'],
  ['deleteRow', 'Eliminar fila', 'tabla-borrar-fila'],
  ['deleteCol', 'Eliminar columna', 'tabla-borrar-col'],
  ['sortToggle', 'Ordenar por esta columna (A→Z, otra vez Z→A)', 'tabla-ordenar'],
  ['filter', 'Filtrar filas', 'tabla-filtrar'],
  ['align', 'Alinear la tabla', 'alinear-tabla'],
];

const MENU = [
  ['moveRowUp', 'Mover fila arriba', 'tabla-mover-fila-arriba'],
  ['moveRowDown', 'Mover fila abajo', 'tabla-mover-fila-abajo'],
  ['moveColLeft', 'Mover columna a la izquierda', 'tabla-mover-col-izq'],
  ['moveColRight', 'Mover columna a la derecha', 'tabla-mover-col-der'],
  '-',
  ['sortAsc', 'Ordenar A→Z', 'tabla-ordenar-asc'],
  ['sortDesc', 'Ordenar Z→A', 'tabla-ordenar-desc'],
  ['transpose', 'Transponer (filas ↔ columnas)', 'tabla-transponer'],
  '-',
  ['alignLeft', 'Alinear columna a la izquierda', 'tabla-alinear-izq'],
  ['alignCenter', 'Centrar columna', 'tabla-alinear-centro'],
  ['alignRight', 'Alinear columna a la derecha', 'tabla-alinear-der'],
  ['alignNone', 'Quitar alineación de la columna', 'tabla-alinear-quitar'],
  '-',
  ['copyTSV', 'Copiar la tabla para Excel', 'tabla-copiar-excel'],
];

// Comandos para la paleta y los atajos: [idComando, nombre, op, atajos por defecto]
export const TABLE_COMMANDS = [
  ...BOTONES.filter(([op]) => op !== 'align').map(([op, nombre, id]) => [id, nombre.replace(' (A→Z, otra vez Z→A)', ''), op]),
  ...MENU.filter((x) => x !== '-').map(([op, nombre, id]) => [id, nombre, op]),
].map(([id, nombre, op]) => [id, `Tabla: ${nombre}`, op, {
  'tabla-fila-abajo': ['Mod+Enter'],
  'tabla-fila-arriba': ['Mod+Shift+Enter'],
  'tabla-mover-col-izq': ['Alt+Shift+ArrowLeft'],
  'tabla-mover-col-der': ['Alt+Shift+ArrowRight'],
}[id] || []]);

function barra({ hint }) {
  return ViewPlugin.fromClass(class {
    constructor(view) {
      this.view = view;
      this.el = document.createElement('div');
      this.el.className = 'cm-table-toolbar';
      this.el.setAttribute('role', 'toolbar');
      this.el.setAttribute('aria-label', 'Herramientas de tabla');
      this.el.innerHTML = `${BOTONES.map(([op, nombre]) => `<button data-op="${op}" aria-label="${nombre}"><svg viewBox="0 0 20 20">${ICONOS[op]}</svg></button>`).join('')}
        <button data-op="more" aria-label="Más acciones de tabla"><svg viewBox="0 0 20 20">${ICONOS.more}</svg></button>
        <span class="tt-filter"><input type="search" placeholder="Filtrar filas…" aria-label="Filtrar filas"><span class="tt-count"></span></span>`;
      this.input = this.el.querySelector('input');
      this.count = this.el.querySelector('.tt-count');
      view.dom.appendChild(this.el);
      // Los botones no quitan el foco al editor.
      this.el.addEventListener('mousedown', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
      this.el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.op === 'more') { this.menu(b); return; }
        if (b.dataset.op === 'filter') { this.abrirFiltro(); return; }
        ops[b.dataset.op](view);
        view.focus();
      });
      this.el.addEventListener('abrir-filtro', () => this.abrirFiltro());
      this.input.addEventListener('input', () => this.aplicarFiltro());
      this.input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); this.quitarFiltro(); view.focus(); }
        if (e.key === 'Enter') { e.preventDefault(); view.focus(); }
      });
      this.input.addEventListener('blur', () => setTimeout(() => this.update({ view }), 0));
      this.onScroll = () => this.colocar();
      view.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true });
      this.update({ view, docChanged: true });
    }

    titulos() {
      this.el.querySelectorAll('button[data-op]').forEach((b) => {
        const def = BOTONES.find((x) => x[0] === b.dataset.op);
        const hk = def && hint?.(def[2]);
        b.title = def ? `${def[1]}${hk ? ` (${hk})` : ''}` : 'Más acciones';
      });
    }

    abrirFiltro() {
      const t = tableAt(this.view.state, this.view.state.selection.main.head);
      if (!t) return;
      this.el.classList.add('filtering');
      this.colocar();
      this.input.focus();
      this.input.select();
      this.aplicarFiltro();
    }

    aplicarFiltro() {
      const filtro = this.view.state.field(filtroField);
      const t = tableAt(this.view.state, filtro?.from ?? this.view.state.selection.main.head);
      if (!t) return;
      this.view.dispatch({ effects: ponerFiltro.of(this.input.value.trim() ? { from: t.from, query: this.input.value.trim() } : null) });
      this.contar();
    }

    quitarFiltro() {
      this.input.value = '';
      this.el.classList.remove('filtering', 'filtered');
      if (this.view.state.field(filtroField)) this.view.dispatch({ effects: ponerFiltro.of(null) });
      this.count.textContent = '';
    }

    contar() {
      const f = this.view.state.field(filtroField);
      const { visibles, total } = filasOcultas(this.view.state, f);
      this.count.textContent = f ? `${visibles} de ${total} filas` : '';
      this.el.classList.toggle('filtered', !!f);
    }

    menu(boton) {
      document.querySelector('.cm-table-menu')?.remove();
      const m = document.createElement('div');
      m.className = 'menu cm-table-menu';
      for (const it of MENU) {
        if (it === '-') { m.appendChild(Object.assign(document.createElement('div'), { className: 'menu-sep' })); continue; }
        const [op, nombre, id] = it;
        const b = document.createElement('button');
        b.className = 'menu-item';
        b.innerHTML = '<span></span><kbd></kbd>';
        b.firstChild.textContent = nombre;
        const hk = hint?.(id);
        if (hk) b.lastChild.textContent = hk; else b.lastChild.remove();
        b.addEventListener('mousedown', (e) => e.preventDefault());
        b.addEventListener('click', () => { m.remove(); ops[op](this.view); this.view.focus(); });
        m.appendChild(b);
      }
      document.body.appendChild(m);
      const r = boton.getBoundingClientRect();
      const mr = m.getBoundingClientRect();
      m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - mr.width - 8))}px`;
      m.style.top = `${Math.min(r.bottom + 4, innerHeight - mr.height - 8)}px`;
      const quitarTecla = menuTeclado(m, { cerrar: () => { m.remove(); this.view.focus(); } });
      const cerrar = (e) => { if (!m.contains(e.target)) { m.remove(); quitarTecla(); document.removeEventListener('mousedown', cerrar, true); } };
      document.addEventListener('mousedown', cerrar, true);
      m.addEventListener('click', () => quitarTecla());
    }

    update(u) {
      const { view } = this;
      const sel = view.state.selection.main;
      const filtro = view.state.field(filtroField);
      let t = tableAt(view.state, sel.head);
      // Si el cursor sale de la tabla filtrada, el filtro se quita (vuelve a verse todo).
      if (filtro && (!t || t.from !== filtro.from) && document.activeElement !== this.input) {
        queueMicrotask(() => { if (view.state.field(filtroField)) { this.quitarFiltro(); } });
      }
      const conFoco = view.hasFocus || this.el.contains(document.activeElement);
      if (!t && filtro && document.activeElement === this.input) t = tableAt(view.state, filtro.from);
      const antes = !!this.tabla;
      this.tabla = t && conFoco ? t : null;
      this.el.classList.toggle('visible', !!this.tabla);
      if (!this.tabla) { this.el.classList.remove('filtering'); return; }
      if (!antes) this.titulos();
      if (filtro) this.contar();
      this.colocar();
    }

    // Coloca la barra sobre la primera línea de la tabla; en tablas largas se queda arriba.
    colocar() {
      if (!this.tabla) return;
      const { view } = this;
      view.requestMeasure({
        read: () => {
          const t = this.tabla;
          if (!t) return null;
          const dom = view.dom.getBoundingClientRect();
          const scroller = view.scrollDOM.getBoundingClientRect();
          const arriba = view.coordsAtPos(t.from);
          const abajo = view.coordsAtPos(t.to);
          const alto = this.el.offsetHeight || 34;
          let top = (arriba ? arriba.top : scroller.top) - dom.top - alto - 6;
          const minimo = scroller.top - dom.top + 4;
          if (top < minimo) top = Math.min(minimo, (abajo ? abajo.bottom - dom.top : minimo) - alto);
          const left = (arriba ? arriba.left : view.contentDOM.getBoundingClientRect().left) - dom.left;
          // ¿Tapa texto de la línea de encima? Entonces se vuelve casi transparente hasta pasar el ratón.
          let tapa = false;
          const yDoc = top + dom.top - view.documentTop;
          if (yDoc >= 0) {
            for (const y of [yDoc + 3, yDoc + alto / 2, yDoc + alto - 3]) {
              const bloque = view.lineBlockAtHeight(y);
              if (bloque.from < t.from && view.state.doc.sliceString(bloque.from, bloque.to).trim()) tapa = true;
            }
          }
          return { top, tapa, left: Math.max(4, Math.min(left, dom.width - this.el.offsetWidth - 8)) };
        },
        write: (pos) => {
          if (!pos) return;
          this.el.style.top = `${pos.top}px`;
          this.el.style.left = `${pos.left}px`;
          this.el.classList.toggle('overlaps', pos.tapa);
        },
      });
    }

    destroy() {
      this.view.scrollDOM.removeEventListener('scroll', this.onScroll);
      this.el.remove();
    }
  });
}

// Extensión completa. hint(idComando) → texto del atajo actual (para los títulos de los botones).
export function tablesExtension({ hint } = {}) {
  return [
    tecladoTablas,
    filtroField,
    filtroDecos,
    EditorView.domEventHandlers({ paste: pegar }),
    barra({ hint }),
  ];
}

export const inTable = (view) => !!tableAt(view.state, view.state.selection.main.head);
