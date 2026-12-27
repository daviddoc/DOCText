import C from './agenda-core.js';

// Ediciones del .md de la agenda línea a línea, copiadas del calendario del plugin de Acode (1.18.0):
// cada acción calcula el archivo nuevo a partir del que se ve y se envía solo la parte que cambia.
// Las funciones originales usan S.doc, Archivo.texto y FEST; aquí se rellenan antes de cada llamada.
const S = { doc: null };
const Archivo = { texto: '' };
let FEST = new Set();
const today = () => C.todayISO();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function preparar(texto, doc) {
  Archivo.texto = texto;
  S.doc = doc || C.parseDoc(texto, today());
  FEST = C.festivosSet((S.doc.yaml.data || {}).festivos);
  return S.doc;
}

function insercion(it, L0, notas = []) {
  const L = L0 || Archivo.texto.split('\n');
  const e = insercionBase(it, L);
  const k = e.nuevas.findIndex(x => x.trim() === e.linea.trim());
  if (notas.length && k >= 0) { const ni = e.nuevas[k].match(/^ */)[0]; e.nuevas.splice(k + 1, 0, ...notas.map(l => l.trim() ? ni + l : l)); }
  e.ir = e.l0 + Math.max(0, k); // línea de la tarea o el evento en el archivo ya cambiado
  return e;
}
function insercionBase(it, L) {
  const linea = C.formatItem(it);
  const secs = [];
  L.forEach((l, i) => { if (/^##\s/.test(l)) { const t = l.replace(/^##\s+/, '').replace(/\s+#+\s*$/, ''); secs.push({ k: C.sectionKind(t), t: C.fold(t.trim()), i }); } });
  const finTexto = L.length && L[L.length - 1] === '' ? L.length - 1 : L.length;
  const finSec = i => { const n = secs.find(x => x.i > i); return n ? n.i : finTexto; };
  const sinBlancosAl = (desde, hasta) => { let e = hasta; while (e - 1 > desde && !L[e - 1].trim()) e--; return e; };
  // total y vecinas: para comprobar que el archivo sigue como el panel lo ve antes de escribir
  const ed = (l0, l1, nuevas) => ({ l0, l1, antes: L.slice(l0, l1), nuevas, linea, total: L.length, previa: l0 > 0 ? L[l0 - 1] : null, siguiente: l1 < L.length ? L[l1] : null });
  if (it.kind !== 'evento') {
    const key = { tarea: 'tareas', espera: 'espera', difusion: 'difusion' }[it.kind] || 'tareas';
    const cat = it.kind === 'tarea' && it.cat ? C.catsDe(S.doc.yaml).find(c => C.fold(c) === C.fold(it.cat)) : null;
    const s = cat ? secs.find(x => !x.k && x.t === C.fold(cat)) : secs.find(x => x.k === key);
    if (!s) {
      const sig = secs.find(x => x.k === 'calendario' || x.k === 'hecho' || x.k === 'pasado');
      const at = sig ? sig.i : finTexto;
      const pre = at > 0 && L[at - 1].trim() ? [''] : [];
      return ed(at, at, [...pre, '## ' + (cat || { tareas: 'Tareas', espera: 'En espera', difusion: 'Difusión' }[key]), '', linea, '']);
    }
    const end = finSec(s.i);
    let last = -1;
    for (let i = s.i + 1; i < end; i++) if (L[i].trim()) last = i;
    if (last >= 0) return ed(last + 1, last + 1, [linea]);
    let l1 = s.i + 1; while (l1 < end && !L[l1].trim()) l1++;
    return ed(s.i + 1, l1, ['', linea, '']);
  }
  // Evento: debajo de su día, en su semana del Calendario
  const D = it.date, mon = C.monday(D), k = (C.dow(D) + 6) % 7;
  const ind = '    ' + linea;
  const dia = cap(C.DIAS[C.dow(D)]) + (FEST.has(D) ? ' (festivo)' : '');
  const cal = secs.find(x => x.k === 'calendario');
  if (!cal) {
    const sig = secs.find(x => x.k === 'hecho' || x.k === 'pasado');
    const at = sig ? sig.i : finTexto;
    const pre = at > 0 && L[at - 1].trim() ? [''] : [];
    return ed(at, at, [...pre, '## Calendario', '', C.weekHeading(mon), '', dia, ind, '']);
  }
  const end = finSec(cal.i);
  const weeks = [];
  for (let i = cal.i + 1; i < end; i++) if (/^#{3,6}\s/.test(L[i])) weeks.push({ i, mon: C.weekHeadingMonday(L[i]) });
  const w = weeks.find(x => x.mon === mon);
  if (!w) {
    const sig = weeks.find(x => x.mon && x.mon > mon);
    const at = sig ? sig.i : sinBlancosAl(cal.i, end);
    const pre = L[at - 1] && L[at - 1].trim() ? [''] : [];
    return ed(at, at, [...pre, C.weekHeading(mon), '', dia, ind, ...(sig ? [''] : [])]);
  }
  const wEnd = (weeks.find(x => x.i > w.i) || { i: end }).i;
  const dias = [];
  for (let i = w.i + 1; i < wEnd; i++) { if (/^\s/.test(L[i])) continue; const kk = C.dayLabelIndex(L[i]); if (kk >= 0) dias.push({ i, k: kk }); }
  const dl = dias.find(x => x.k === k);
  if (!dl) {
    const sig = dias.find(x => x.k > k);
    const at = sig ? sig.i : sinBlancosAl(w.i, wEnd);
    return ed(at, at, [dia, ind]);
  }
  const dEnd = sinBlancosAl(dl.i, (dias.find(x => x.i > dl.i) || { i: wEnd }).i);
  const items = [];
  for (let i = dl.i + 1; i < dEnd; i++) if (/^ {0,5}[-*+]\s/.test(L[i])) items.push(i);
  // El día vacío («    - 2026-11-05») se sustituye por el evento
  if (items.length === 1 && new RegExp('^\\s*[-*+]\\s+' + D + '\\s*$').test(L[items[0]])) return ed(items[0], items[0] + 1, [ind]);
  // Orden como la agenda: periodos, luego sin hora, luego por hora
  const clave = x => (/^\s*[-*+]\s+\d{4}-\d{2}-\d{2}--\d{4}-\d{2}-\d{2}/.test(x) ? '0' : '1') + ((/^\s*[-*+]\s+(?:\d{4}-\d{2}-\d{2}(?:--\d{4}-\d{2}-\d{2})?\s+)?(\d{1,2}:\d{2})/.exec(x) || [])[1] || '').padStart(5, '0').replace(/^0+$/, '');
  const mia = clave(ind);
  const antesDe = items.find(i => !new RegExp('^\\s*[-*+]\\s+' + D + '\\s*$').test(L[i]) && clave(L[i]) > mia);
  return ed(antesDe ?? dEnd, antesDe ?? dEnd, [ind]);
}
const indentDe = l => l.replace(/\t/g, '    ').match(/^ */)[0].length;
const aplicarEd = (L, e) => L.slice(0, e.l0).concat(e.nuevas, L.slice(e.l1));
const secDe = l => C.sectionKind(l.replace(/^##\s+/, '').replace(/\s+#+\s*$/, ''));
/** Líneas del elemento: la suya y sus notas (las de debajo, más adentro). */
function bloqueDe(L, ln) {
  const ind = indentDe(L[ln]);
  let e = ln + 1, ult = ln;
  while (e < L.length) {
    const l = L[e];
    if (!l.trim()) { e++; continue; }
    if (indentDe(l) > ind && !/^#{1,6}\s/.test(l)) { ult = e; e++; } else break;
  }
  return [ln, ult + 1];
}
/* ───────────── Subtareas: casillas sangradas bajo la tarea (4 espacios por nivel) ─────────────
   En el .md son líneas «- [ ] texto» más adentro que su tarea; para la agenda viajan con ella, como sus notas. */
const RE_SUB = /^(\s*)[-*+]\s+\[([ xX])\]\s?(.*)$/;
/** Subtareas de unas líneas (las de debajo de la tarea): [{ i, ind, nivel, done, text }] */
function subsDe(lineas) {
  const out = [], pila = [];
  lineas.forEach((l, i) => {
    const m = RE_SUB.exec(String(l).replace(/\t/g, '    '));
    if (!m) return;
    const ind = m[1].length;
    while (pila.length && pila[pila.length - 1] >= ind) pila.pop();
    pila.push(ind);
    out.push({ i, ind, nivel: pila.length, done: m[2] !== ' ', text: m[3].trim() });
  });
  return out;
}
/** Las de una tarea en el archivo, con su línea (ln) y dónde acaba cada una con las que cuelgan de ella (fin) */
function subsEnArchivo(L, it) {
  if (it.ln == null || L[it.ln] == null) return [];
  const [a, b] = bloqueDe(L, it.ln);
  const subs = subsDe(L.slice(a + 1, b));
  subs.forEach((s, k) => {
    s.ln = a + 1 + s.i;
    let j = k + 1; while (j < subs.length && subs[j].ind > s.ind) j++;
    s.fin = a + 1 + subs[j - 1].i + 1;
  });
  return subs;
}
function enCalendario(L, i) {
  for (let j = i; j >= 0; j--) if (/^##\s/.test(L[j])) { const k = secDe(L[j]); return k === 'calendario' || k === 'pasado'; }
  return false;
}
/** Día del calendario al que pertenece la línea i: { i: línea de «Lunes»…, d: fecha } */
function diaDeLinea(L, i) {
  for (let j = i; j >= 0; j--) {
    const l = L[j];
    if (/^#/.test(l)) return null;
    if (!l.trim() || /^\s/.test(l)) continue;
    const k = C.dayLabelIndex(l);
    if (k < 0) return null;
    for (let h = j - 1; h >= 0; h--) {
      if (/^#{3,6}\s/.test(L[h])) { const mon = C.weekHeadingMonday(L[h]); return mon ? { i: j, d: C.addDays(mon, k) } : null; }
      if (/^##\s/.test(L[h])) return null;
    }
    return null;
  }
  return null;
}
function laborable(d) {
  const T = today(), cr = C.cursoRange(S.doc.yaml, T), k = (C.dow(d) + 6) % 7;
  return k < 5 && !FEST.has(d) && d >= C.monday(T) && d <= cr.end;
}
/** Las notas de un elemento con su sangría relativa: al mover o copiar, se recolocan bajo la línea nueva */
function notasRel(L, a, b) {
  const ind = indentDe(L[a]);
  return L.slice(a + 1, b).map(l => l.trim() ? l.replace(/\t/g, '    ').slice(Math.min(ind, indentDe(l))) : l);
}
/** Quita el elemento (con sus notas). Si un día laborable se queda sin eventos, vuelve su línea vacía. */
function quitar(L, it) {
  const [a, b] = bloqueDe(L, it.ln);
  const notas = notasRel(L, a, b);
  const L2 = L.slice(0, a).concat(L.slice(b));
  let dia = null;
  if (it.kind === 'evento' && enCalendario(L, a)) {
    dia = diaDeLinea(L, a);
    if (dia && !/^\s+\S/.test(L2[dia.i + 1] || '')) {
      if (laborable(dia.d)) L2.splice(dia.i + 1, 0, '    - ' + dia.d);
      else { L2.splice(dia.i, 1); dia.borrado = true; }
    }
  }
  return { L2, a, notas, dia };
}
function diffLineas(L, L2) {
  let i = 0;
  while (i < L.length && i < L2.length && L[i] === L2[i]) i++;
  let j = 0;
  while (j < L.length - i && j < L2.length - i && L[L.length - 1 - j] === L2[L2.length - 1 - j]) j++;
  const l1 = L.length - j;
  if (i === l1 && i === L2.length - j) return null;
  return { l0: i, l1, antes: L.slice(i, l1), nuevas: L2.slice(i, L2.length - j), total: L.length, previa: i > 0 ? L[i - 1] : null, siguiente: l1 < L.length ? L[l1] : null };
}
/** Archivo nuevo tras la acción: { L2, ir }. Los cambios son los mismos que hace la agenda completa
    (moveTo, setKind, shiftEvent); aquí solo se decide qué líneas cambian. */
function editarVisor(it, a, v) {
  const L = Archivo.texto.split('\n'), T = today();
  if (it.ln == null || L[it.ln] == null) return null;
  const x = Object.assign(C.mkItem({}), it);
  const mover = () => { const q = quitar(L, it); const e = insercion(x, q.L2, q.notas); return { L2: aplicarEd(q.L2, e), ir: e.ir }; };
  if (a === 'subt' || a === 'subdel' || a === 'subadd' || a === 'subtxt') {
    const [b0, b1] = bloqueDe(L, it.ln), subs = subsEnArchivo(L, it), L2 = L.slice();
    const s = v && v.ln != null ? subs.find(z => z.ln === v.ln) : null;
    const limpio = t => String(t || '').replace(/\s*\n\s*/g, ' ').trim();
    if (a === 'subadd') {
      const txt = limpio(v.text); if (!txt) return null;
      if (v.ln != null && !s) return null;
      const ind = s ? s.ind + 4 : subs.length ? Math.min(...subs.map(z => z.ind)) : indentDe(L[b0]) + 4;
      const at = s ? s.fin : subs.length ? subs[subs.length - 1].ln + 1 : b0 + 1;
      L2.splice(at, 0, ' '.repeat(ind) + '- [ ] ' + txt);
      return { L2, ir: at };
    }
    if (!s) return null;
    if (a === 'subdel') { L2.splice(s.ln, s.fin - s.ln); return { L2, ir: it.ln }; }
    if (a === 'subtxt') { const txt = limpio(v.text); if (!txt) return null; L2[s.ln] = L[s.ln].replace(RE_SUB, (m, sp, x) => `${sp}- [${x}] ${txt}`); return { L2, ir: s.ln }; }
    // Marcar una subtarea marca las que cuelgan de ella; desmarcarla no toca las demás
    const hecha = !s.done;
    for (const z of subs) if (z.ln === s.ln || (hecha && z.ln > s.ln && z.ln < s.fin)) L2[z.ln] = L[z.ln].replace(/\[[ xX]\]/, hecha ? '[x]' : '[ ]');
    return { L2, ir: s.ln };
  }
  switch (a) {
    case 'hoy': case 'manana': case 'lunes': case 'semana': case 'fecha': {
      const nd = a === 'hoy' ? T : a === 'manana' ? C.addDays(T, 1) : a === 'lunes' ? nextMonday() : a === 'semana' ? C.addDays(it.date && it.date > T ? it.date : T, 7) : v;
      if (!nd) return null;
      if (x.kind === 'evento') shiftEvent(x, nd);
      else { if (x.kind === 'espera') x.kind = 'tarea'; x.date = nd; x.done = false; x.doneDate = null; }
      break;
    }
    case 'sinfecha': if (x.kind === 'evento') return null; x.date = null; x.start = null; x.endTime = null; if (x.kind === 'espera') x.kind = 'tarea'; break;
    case 'hora': x.start = v.start || null; x.endTime = v.start ? v.end || null : null; break;
    case 'tipo': // «cat:Nombre»: a una categoría propia
      if (String(v).startsWith('cat:')) { setKind(x, 'tarea'); x.cat = v.slice(4); } else { setKind(x, v); delete x.cat; }
      break;
    case 'evento': setKind(x, 'evento'); break;
    case 'desmarcar': x.done = false; x.doneDate = null; break;
    case 'texto': Object.assign(x, v); break;
    case 'cuenta': { // cuenta atrás: la etiqueta #countdown en el texto y el periodo inicio--fin
      const sin = String(x.text || '').replace(/(^|\s)#countdown(?=\s|$)/gi, ' ').replace(/\s{2,}/g, ' ').trim();
      if (v.on) { x.date = v.date; x.end = v.end; x.text = (sin + ' #countdown').trim(); } else x.text = sin;
      break;
    }
    case 'hecha': {
      x.done = true; x.doneDate = T;
      const q = quitar(L, it), L1 = q.L2, linea = C.formatItem(x);
      const h = L1.findIndex(l => /^##\s/.test(l) && secDe(l) === 'hecho');
      if (h < 0) {
        const p = L1.findIndex(l => /^##\s/.test(l) && secDe(l) === 'pasado');
        const at = p >= 0 ? p : (L1[L1.length - 1] === '' ? L1.length - 1 : L1.length);
        const pre = at > 0 && L1[at - 1].trim() ? [''] : [];
        return { L2: L1.slice(0, at).concat(pre, ['## Hecho', '', linea, ...q.notas, ''], L1.slice(at)), ir: at + pre.length + 2 };
      }
      let p = h + 1; while (p < L1.length && !L1[p].trim()) p++;
      if (p >= L1.length || /^##\s/.test(L1[p])) return { L2: L1.slice(0, h + 1).concat(['', linea, ...q.notas, ''], L1.slice(p)), ir: h + 2 };
      return { L2: L1.slice(0, p).concat([linea, ...q.notas], L1.slice(p)), ir: p }; // la más reciente, arriba
    }
    case 'duplicar': { const [d0, d1] = bloqueDe(L, it.ln); return { L2: L.slice(0, d1).concat(L.slice(d0, d1), L.slice(d1)), ir: d1 }; }
    case 'duplicaren': { // una copia en otra fecha (las sesiones 1/4, 2/4…): va a su sitio, como al añadirla
      if (!v) return null;
      const [d0, d1] = bloqueDe(L, it.ln);
      if (x.kind === 'evento') shiftEvent(x, v); else x.date = v;
      x.done = false; x.doneDate = null;
      const e = insercion(x, L, notasRel(L, d0, d1));
      return { L2: aplicarEd(L, e), ir: e.ir };
    }
    case 'eliminar': {
      const q = quitar(L, it);
      if (q.dia) return { L2: q.L2, ir: Math.min(q.dia.i, q.L2.length - 1) };
      return { L2: q.L2, ir: q.a < q.L2.length && q.L2[q.a].trim() ? q.a : Math.max(0, q.a - 1) };
    }
    default: return null;
  }
  // Tareas, En espera y Difusión que siguen en su sección: se cambia su línea, donde está.
  // Lo demás (eventos, cambios de sección, desmarcar) va a su sitio, como al añadirlo.
  if (a === 'texto' || (x.kind === it.kind && x.kind !== 'evento' && x.done === it.done && (x.cat || '') === (it.cat || ''))) {
    const L2 = L.slice(); L2[it.ln] = L[it.ln].match(/^\s*/)[0] + C.formatItem(x);
    return { L2, ir: it.ln };
  }
  return mover();
}
function editarVarias(its, a, v) {
  const t0 = Archivo.texto, d0 = S.doc, claves = its.map(it => C.itemKey(it));
  let txt = t0, n = 0;
  try {
    for (const k of claves) {
      const d = C.parseDoc(txt, today());
      const x = d.items.find(i => C.itemKey(i) === k);
      if (!x) continue;
      Archivo.texto = txt; S.doc = d;
      const r = editarVisor(x, a, v);
      if (!r) continue;
      txt = r.L2.join('\n'); n++;
    }
  } finally { Archivo.texto = t0; S.doc = d0; }
  return n ? { L2: txt.split('\n'), n } : null;
}
const nextMonday = () => C.addDays(C.monday(today()), 7);
function shiftEvent(it, d) { if (it.end) { const n = C.diffDays(it.date, it.end); it.date = d; it.end = C.addDays(d, n); } else it.date = d; }
function setKind(it, k) {
  if (k === it.kind) return;
  if (k === 'evento') { it.date = it.date || today(); it.done = false; it.doneDate = null; }
  if (it.kind === 'evento') it.end = null;
  if (k === 'espera') it.date = it.date || today();
  if (k !== 'difusion') it.nets = null;
  it.kind = k;
}
function lineaEditable(it) {
  const meta = [...it.projects, ...it.persons.map(p => '@' + p)];
  let t = meta.length ? meta.join(' ') + ' | ' + (it.text || '') : it.text || '';
  if (it.nets) t += ' 📣' + (it.nets.length ? ' ' + it.nets.join(', ') : '');
  return t.trim();
}
/** Lee lo escrito con el mismo analizador que el .md, delante de la fecha y la hora que ya tiene */
function leerEditable(it, v) {
  const ft = C.formatItem(Object.assign(C.mkItem({}), it, { projects: [], persons: [], text: '', nets: null, done: false, doneDate: null }));
  const pre = ft.replace(/^-\s*(\[[ xX]\]\s*)?/, '').replace(/\s*\|\s*$/, '').trim(); // «2026-11-12 16:30» o nada
  const r = C.parseItemLine((pre ? pre + ' ' : '') + v.replace(/\s*\n\s*/g, ' ').trim());
  return { projects: r.projects, persons: r.persons, text: r.text, nets: r.nets };
}

// ---------- API del módulo ----------
// Cada función devuelve el cambio como { l0, l1, antes, nuevas, total, previa, siguiente, ir } o null.
export function accion(texto, doc, it, a, v) {
  preparar(texto, doc);
  const L = texto.split('\n');
  const r = editarVisor(it, a, v);
  if (!r) return null;
  const d = diffLineas(L, r.L2);
  if (d) d.ir = r.ir;
  return d;
}
export function acciones(texto, doc, its, a, v) {
  preparar(texto, doc);
  const L = texto.split('\n');
  const r = editarVarias(its, a, v);
  const d = r && diffLineas(L, r.L2);
  if (d) d.ir = d.l0;
  return d;
}
export function insertar(texto, doc, it, notas = []) {
  preparar(texto, doc);
  const e = insercion(it, null, notas);
  return e;
}
export function subtareas(texto, doc, it) { preparar(texto, doc); return subsEnArchivo(texto.split('\n'), it); }
export function editable(it) { return lineaEditable(it); }
export function leerTexto(it, v) { return leerEditable(it, v); }
export function aplicar(texto, d) {
  const L = texto.split('\n');
  return L.slice(0, d.l0).concat(d.nuevas, L.slice(d.l1)).join('\n');
}
// ---------- Categorías propias: la lista «categorias:» del YAML y su sección «## Nombre» ----------
// La lista puede llevar también las tres de siempre (el plugin de Acode guarda ahí el orden de las columnas): se conservan.
const yCat = (n) => (/^[\s\-?#&*!|>'"%@`\[{]|[:#]\s|[:\s]$|^$/.test(n) ? JSON.stringify(n) : n);
function textoConCategorias(L, lista, ren, borrar) {
  const L2 = L.slice();
  const idxSec = (n) => L2.findIndex((l) => /^##\s/.test(l) && !secDe(l) && C.fold(l.replace(/^##\s+/, '').replace(/\s+#+\s*$/, '').trim()) === C.fold(n));
  if (ren) { const i = idxSec(ren[0]); if (i >= 0) L2[i] = '## ' + ren[1]; }
  if (borrar) {
    const i = idxSec(borrar);
    if (i >= 0) { let j = i + 1; while (j < L2.length && !L2[j].trim()) j++; if (j < L2.length && !/^##\s/.test(L2[j])) return null; L2.splice(i, j - i); }
  }
  const bloque = lista.length ? ['categorias:', ...lista.map((n) => '  - ' + yCat(n))] : [];
  if (L2[0] !== '---' || L2.indexOf('---', 1) < 0) return lista.length ? ['---', ...bloque, '---', ''].concat(L2) : L2;
  const fin = L2.indexOf('---', 1);
  let k = -1;
  for (let i = 1; i < fin; i++) if (/^categorias\s*:/.test(L2[i])) { k = i; break; }
  if (k < 0) L2.splice(fin, 0, ...bloque);
  else { let e = k + 1; while (e < fin && /^\s+\S/.test(L2[e])) e++; L2.splice(k, e - k, ...bloque); }
  return L2;
}

/** op: { tipo: 'crear' | 'renombrar' | 'borrar' | 'mover', nombre, nuevo, paso }. Devuelve el cambio o { error }. */
export function categorias(texto, doc, op) {
  preparar(texto, doc);
  const y = S.doc.yaml?.data || {};
  const crudo = Array.isArray(y.categorias) ? y.categorias.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
  const propias = C.catsDe(S.doc.yaml);
  // Las propias que aún no estén en la lista (secciones creadas a mano) se añaden al final, para no perderlas.
  let lista = crudo.slice();
  for (const c of propias) if (!lista.some((x) => C.fold(x) === C.fold(c))) lista.push(c);
  const igual = (a, b) => C.fold(a) === C.fold(b);
  let ren = null, borrar = null;
  if (op.tipo === 'crear') lista.push(op.nombre);
  else if (op.tipo === 'renombrar') { lista = lista.map((x) => (igual(x, op.nombre) ? op.nuevo : x)); ren = [op.nombre, op.nuevo]; }
  else if (op.tipo === 'borrar') { lista = lista.filter((x) => !igual(x, op.nombre)); borrar = op.nombre; }
  else if (op.tipo === 'mover') {
    const i = lista.findIndex((x) => igual(x, op.nombre));
    let j = i + op.paso;
    while (j >= 0 && j < lista.length && C.sectionKind(lista[j])) j += op.paso; // salta las de siempre
    if (i < 0 || j < 0 || j >= lista.length) return { error: 'Ya está en el extremo.' };
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  const L = texto.split('\n');
  const L2 = textoConCategorias(L, lista, ren, borrar);
  if (!L2) return { error: 'Esa sección tiene líneas en el .md: vacíala antes de borrarla.' };
  const d = diffLineas(L, L2);
  if (d) d.ir = d.l0;
  return d;
}

export { diffLineas, RE_SUB };
