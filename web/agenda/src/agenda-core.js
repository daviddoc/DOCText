// Núcleo de la Agenda, copiado sin cambios de agenda.html (plugin de Acode 1.18.0).
const __raiz = {};
/* Agenda · núcleo: fechas, YAML, lectura y escritura del .md, combinación de cambios, añadido rápido.
   Sin dependencias; funciona en el navegador y en Node. */
(function (root) {
'use strict';

/* ───────────── Fechas (cadenas AAAA-MM-DD, aritmética en UTC) ───────────── */
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_C = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const pad = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const toUTC = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUTC = t => { const d = new Date(t); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
const addDays = (s, n) => fromUTC(toUTC(s) + n * 86400000);
const diffDays = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
const dow = s => new Date(toUTC(s)).getUTCDay();
const monday = s => { const w = dow(s); return addDays(s, w === 0 ? -6 : 1 - w); };
const todayISO = (d = new Date()) => ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
const parts = s => s.split('-').map(Number);
function validDate(y, m, d) {
  if (!(y > 1900 && y < 3000) || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}
function normDate(s) {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  return validDate(y, mo, d) ? ymd(y, mo, d) : null;
}
function parseDateField(tok) {
  const i = tok.indexOf('--');
  if (i > 0) {
    const a = normDate(tok.slice(0, i)), b = normDate(tok.slice(i + 2));
    return a && b ? { date: a, end: b } : null;
  }
  const a = normDate(tok);
  return a ? { date: a, end: null } : null;
}
function normHM(s) {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(s);
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h > 23 || mi > 59 ? null : pad(h) + ':' + pad(mi);
}
/* Campo de hora del formato: 14:00-16:00 · 16:30------ · ----------- · ?????-????? · 10:00-????? */
function parseTimeField(tok) {
  if (!/^[\d:?_-]+$/.test(tok)) return null;
  const hms = tok.match(/\d{1,2}:\d{2}/g) || [];
  const rest = tok.replace(/\d{1,2}:\d{2}/g, '');
  if (/[\d:]/.test(rest) || hms.length > 2) return null;
  if (!hms.length && rest.length < 3) return null;
  let s = hms[0] ? normHM(hms[0]) : null, e = hms[1] ? normHM(hms[1]) : null;
  if ((hms[0] && !s) || (hms[1] && !e)) return null;
  if (hms.length === 1 && tok.indexOf(hms[0]) > 0) { e = s; s = null; }
  return { start: s, endTime: e, tu: tok.includes('?') };
}
function fechaLarga(s, conAno) {
  const [y, m, d] = parts(s);
  return `${DIAS[dow(s)]} ${d} de ${MESES[m - 1]}${conAno ? ' de ' + y : ''}`;
}
function fechaCorta(s, today) {
  if (today) {
    const n = diffDays(today, s);
    if (n === 0) return 'hoy';
    if (n === 1) return 'mañana';
    if (n === -1) return 'ayer';
  }
  const [y, m, d] = parts(s);
  const anoHoy = today ? parts(today)[0] : y;
  return `${DIAS_C[dow(s)]} ${d} ${MESES_C[m - 1]}${y !== anoHoy && today && Math.abs(diffDays(today, s)) > 150 ? ' ' + y : ''}`;
}

/* ───────────── Texto sin tildes conservando la longitud ───────────── */
const FOLD = { á: 'a', à: 'a', ä: 'a', â: 'a', é: 'e', è: 'e', ë: 'e', ê: 'e', í: 'i', ì: 'i', ï: 'i', î: 'i', ó: 'o', ò: 'o', ö: 'o', ô: 'o', ú: 'u', ù: 'u', ü: 'u', û: 'u', ñ: 'n', ç: 'c' };
function fold(s) {
  let o = '';
  for (const ch of s.toLowerCase()) { const f = FOLD[ch] || ch; o += f.length === ch.length ? f : ch; }
  return o;
}
const foldKey = s => fold(s).replace(/[#@\-━·_.\s/]+/g, '');

/* ───────────── YAML (el subconjunto que usa la cabecera) ───────────── */
function yScalar(v) {
  v = v.trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); } }
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  if (/^\[.*\]$/.test(v)) return splitInline(v.slice(1, -1)).map(yScalar);
  if (!v.startsWith('#')) v = v.replace(/\s+#.*$/, '');
  if (/^-?\d+$/.test(v)) return Number(v);
  if (/^(true|false)$/i.test(v)) return /^true$/i.test(v);
  if (/^(null|~)$/i.test(v)) return null;
  return v;
}
function splitInline(s) {
  const out = []; let cur = '', q = null;
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === ',') { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function yamlParse(src) {
  const res = { order: [], raw: {}, data: {}, roles: [], grp: {} }; // roles: grupos de «personas»; grp: persona → su rol
  let key = null, rol = null;
  for (const line of src.split('\n')) {
    if (/^[^\s#-][^:]*:(\s|$)/.test(line)) {
      const m = /^([^:]+):\s*(.*)$/.exec(line);
      key = m[1].trim(); rol = null;
      if (!res.raw[key]) res.order.push(key);
      res.raw[key] = [line];
      res.data[key] = m[2].trim() === '' ? null : yScalar(m[2]);
      continue;
    }
    if (!key) continue;
    res.raw[key].push(line);
    if (/^\s*$/.test(line) || /^\s*#/.test(line) && !/^\s*-/.test(line)) continue;
    if (key === 'personas') {
      // «  Ponente:» abre un rol; «    - Nombre» es una persona (del rol abierto, si está más adentro)
      const pl = /^(\s*)-\s?(.*)$/.exec(line), pr = !pl && /^\s+(.+?):\s*$/.exec(line);
      if (pl || pr) {
        const P = Array.isArray(res.data.personas) ? res.data.personas : (res.data.personas = []);
        const nom = String(yScalar(pr ? pr[1].trim() : pl[2]) ?? '').trim();
        if (pr) { rol = nom; if (nom && nom !== SIN_GRUPO && !P.includes(nom)) { P.push(nom); res.roles.push(nom); } }
        else if (nom && !P.includes(nom)) { P.push(nom); if (rol && rol !== SIN_GRUPO && pl[1].length > 2) res.grp[nom] = rol; }
        continue;
      }
    }
    const li = /^\s*-\s?(.*)$/.exec(line);
    if (li) {
      if (!Array.isArray(res.data[key])) res.data[key] = [];
      res.data[key].push(yScalar(li[1]));
      continue;
    }
    const mi = /^\s+([^:]+?):\s*(.*)$/.exec(line);
    if (mi) {
      if (!res.data[key] || typeof res.data[key] !== 'object' || Array.isArray(res.data[key])) res.data[key] = {};
      res.data[key][mi[1].trim()] = yScalar(mi[2]);
    }
  }
  for (const k of res.order) {
    const r = res.raw[k];
    while (r.length > 1 && /^\s*$/.test(r[r.length - 1])) r.pop();
  }
  return res;
}
function yQuote(v) {
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  v = String(v ?? '');
  if (v === '' || /^\s|\s$|^[-?:,[\]{}#&*!|>'"%@`]|: |\s#|:$/.test(v) || /^(true|false|null|yes|no|on|off|~)$/i.test(v) || /^[-+]?[\d.]+$/.test(v))
    return JSON.stringify(v);
  return v;
}
const SIN_GRUPO = 'Sin grupo'; // en «personas», con roles, las que no son de ninguno
/** «personas» en el YAML: con roles, cada rol con sus personas debajo; sin roles, la lista de siempre. */
function personasYaml(y) {
  const v = Array.isArray(y.data.personas) ? y.data.personas : null;
  const roles = v ? (y.roles || []).filter(r => v.includes(r)) : [];
  if (!roles.length) return yamlKey('personas', y.data.personas);
  const g = y.grp || {}, out = ['personas:'];
  for (const r of roles) out.push(`  ${yQuote(r)}:`, ...v.filter(p => !roles.includes(p) && g[p] === r).map(p => `    - ${yQuote(p)}`));
  const sueltas = v.filter(p => !roles.includes(p) && !roles.includes(g[p]));
  if (sueltas.length) out.push(`  ${SIN_GRUPO}:`, ...sueltas.map(p => `    - ${yQuote(p)}`));
  return out;
}
const MANAGED = ['colores', 'tipos', 'proyectos', 'personas', 'festivos', 'redes', 'espera_aviso_dias', 'curso', 'categorias'];
function yamlKey(k, v) {
  if (v == null) return [`${k}:`];
  if (Array.isArray(v)) return v.length ? [`${k}:`, ...v.map(x => `  - ${yQuote(x)}`)] : [`${k}: []`];
  if (typeof v === 'object') {
    const ks = Object.keys(v);
    return ks.length ? [`${k}:`, ...ks.map(x => `  ${yQuote(x)}: ${yQuote(v[x])}`)] : [`${k}: {}`];
  }
  return [`${k}: ${yQuote(v)}`];
}
function yamlSerialize(y) {
  const keys = [...y.order];
  for (const k of MANAGED) if (!keys.includes(k) && y.data[k] != null) keys.push(k);
  const out = [];
  for (const k of keys) {
    if (MANAGED.includes(k)) { if (y.data[k] != null || y.raw[k]) out.push(...(k === 'personas' ? personasYaml(y) : yamlKey(k, y.data[k]))); }
    else if (y.raw[k]) out.push(...y.raw[k]);
  }
  return out.join('\n');
}

/* ───────────── Líneas de elemento ───────────── */
const isProj = t => /^#[-━]\S/.test(t);
function scanMeta(str, mode) {
  // mode: 'strict' (todo lo previo a | debe ser metadato), 'lenient', 'lead' (solo prefijo)
  const meta = { date: null, end: null, start: null, endTime: null, tu: false, projects: [], persons: [] };
  const toks = []; const re = /\S+/g; let m;
  while ((m = re.exec(str))) toks.push({ t: m[0], i: m.index });
  let k = 0, found = false; const left = [];
  const metaStart = t => t[0] === '@' || isProj(t) || parseDateField(t) || parseTimeField(t);
  while (k < toks.length) {
    const t = toks[k].t; let d, tm;
    if (!meta.date && (d = parseDateField(t))) { meta.date = d.date; meta.end = d.end; found = true; k++; continue; }
    if (!meta.start && !meta.endTime && !meta.tu && (tm = parseTimeField(t))) { Object.assign(meta, tm); found = true; k++; continue; }
    if (isProj(t)) { meta.projects.push(t); found = true; k++; continue; }
    if (t[0] === '@' && t.length > 1) {
      if (mode === 'lead') { meta.persons.push(t.slice(1).replace(/[.,;:]+$/, '')); found = true; k++; continue; }
      const name = [t.slice(1)]; k++;
      while (k < toks.length && !metaStart(toks[k].t)) { name.push(toks[k].t); k++; }
      meta.persons.push(name.join(' ')); found = true; continue;
    }
    if (mode === 'lenient') { left.push(t); k++; continue; }
    break;
  }
  return { meta, found, allMeta: k >= toks.length && !left.length, leftover: left.join(' '), restIndex: k < toks.length ? toks[k].i : str.length };
}
function parseItemLine(body, lenient) {
  let rest = body, check = null;
  const cm = /^\[([ xX/>-])\]\s?/.exec(rest);
  if (cm) { check = /[xX]/.test(cm[1]); rest = rest.slice(cm[0].length); }
  let doneDate = null, nets = null;
  const dm = /\s*✅\s*(\d{4}-\d{2}-\d{2})\s*$/.exec(rest);
  if (dm) { doneDate = dm[1]; rest = rest.slice(0, dm.index); }
  const nm = /\s*📣([^|]*)$/u.exec(rest);
  if (nm) { nets = nm[1].split(',').map(s => s.trim()).filter(Boolean); rest = rest.slice(0, nm.index); }
  let meta = null, text = '';
  const bar = rest.indexOf('|');
  if (bar >= 0) {
    const r = scanMeta(rest.slice(0, bar), lenient ? 'lenient' : 'strict');
    if (r.found && (r.allMeta || lenient)) { meta = r.meta; text = ((r.leftover ? r.leftover + ' ' : '') + rest.slice(bar + 1).trim()).trim(); }
  }
  if (!meta) { const r = scanMeta(rest, 'lead'); meta = r.meta; text = rest.slice(r.restIndex).trim(); }
  return Object.assign(meta, { check, doneDate, nets, text });
}
let seq = 0;
const newId = () => 'i' + (++seq).toString(36);
function mkItem(o) {
  return Object.assign({ id: newId(), kind: 'tarea', done: false, doneDate: null, date: null, end: null, start: null, endTime: null, tu: false, projects: [], persons: [], text: '', nets: null, notes: [] }, o);
}
function fmtTimeEvent(it) {
  const s = it.start, e = it.endTime;
  if (s && e) return `${s}-${e}`;
  if (s) return it.tu ? `${s}-?????` : `${s}------`;
  if (e) return `?????-${e}`;
  return it.tu ? '?????-?????' : '-----------';
}
function formatItem(it) {
  const meta = [];
  if (it.date) meta.push(it.end ? `${it.date}--${it.end}` : it.date);
  if (it.kind === 'evento') meta.push(fmtTimeEvent(it));
  else if (it.start || it.endTime) meta.push(it.start && it.endTime ? `${it.start}-${it.endTime}` : it.start || `?????-${it.endTime}`);
  meta.push(...it.projects);
  for (const p of it.persons) meta.push('@' + p);
  let s = '- ' + (it.kind === 'evento' ? '' : it.done ? '[x] ' : '[ ] ');
  const text = (it.text || '').replace(/\s*\n\s*/g, ' ');
  s += meta.length ? meta.join(' ') + ' | ' + text : text;
  if (it.nets) s += ' 📣' + (it.nets.length ? ' ' + it.nets.join(', ') : '');
  if (it.done && it.doneDate) s += ' ✅ ' + it.doneDate;
  return s.replace(/\s+$/, '');
}

/* ───────────── Documento ───────────── */
const SECCIONES = { tareas: 'tareas', 'en espera': 'espera', espera: 'espera', difusion: 'difusion', calendario: 'calendario', 'calendario pasado': 'pasado', pasado: 'pasado', hecho: 'hecho', hechas: 'hecho' };
const sectionKind = t => SECCIONES[fold(t).replace(/[^a-z ]/g, '').trim()] || null;
/** Categorías propias del YAML («categorias:»): secciones de tareas con otro nombre. Las tres de siempre no cuentan. */
function catsDe(y) {
  const l = y && y.data && Array.isArray(y.data.categorias) ? y.data.categorias : [];
  const out = [];
  for (const c of l) { const n = String(c == null ? '' : c).trim(); if (n && !sectionKind(n) && !out.some(x => fold(x) === fold(n))) out.push(n); }
  return out;
}
/* Nombre de día suelto («Lunes», «LUNES 26», «Viernes (festivo)», «==Lunes 12==»): devuelve 0 (lunes) … 6 (domingo) o -1 */
const DIA_IDX = { lunes: 0, martes: 1, miercoles: 2, jueves: 3, viernes: 4, sabado: 5, domingo: 6 };
function dayLabelIndex(line) {
  const m = /^\s*=*\s*([a-záéíóúñ]+)(?:\s+\d{1,2})?\s*(?:\([^)]*\))?\s*=*\s*$/i.exec(line);
  if (!m) return -1;
  const k = DIA_IDX[fold(m[1])];
  return k === undefined ? -1 : k;
}
/* «### Octubre 2026 · semana del 26 - 30» → lunes 2026-10-26 */
function weekHeadingMonday(line) {
  const m = /^#{2,6}\s+(.+?)\s*·\s*semana del\s+(\d{1,2})\b/i.exec(line);
  if (!m) return null;
  const mes = MESES.indexOf(fold(m[1].split(/[\s-]/)[0]).replace('setiembre', 'septiembre')) + 1;
  const y = /(\d{4})/.exec(m[1]);
  if (!mes || !y || !validDate(+y[1], mes, +m[2])) return null;
  const d = ymd(+y[1], mes, +m[2]);
  return dow(d) === 1 ? d : null;
}

function itemFromBody(body, sec, today, ctxDate) {
  const p = parseItemLine(body);
  const cal = sec === 'calendario' || sec === 'pasado';
  if (cal && !p.date && ctxDate) p.date = ctxDate;
  // «- 2026-10-30» sola: hueco para escribir, no es un elemento
  if (cal && p.check === null && p.date && !p.text && !p.projects.length && !p.persons.length && !p.start && !p.endTime && !p.nets) return null;
  const o = { date: p.date, end: p.end, start: p.start, endTime: p.endTime, tu: p.tu, projects: p.projects, persons: p.persons, text: p.text, nets: p.nets, doneDate: p.doneDate };
  if (sec === 'tareas') o.kind = 'tarea';
  else if (sec === 'espera') o.kind = 'espera';
  else if (sec === 'difusion') o.kind = 'difusion';
  else if (sec === 'calendario' || sec === 'pasado') o.kind = p.check === null && p.date ? 'evento' : 'tarea';
  else if (sec === 'hecho') o.kind = p.nets ? 'difusion' : 'tarea';
  if (o.kind === 'evento') { o.doneDate = null; }
  else {
    o.done = sec === 'hecho' ? p.check !== false : p.check === true;
    if (o.done && !o.doneDate) o.doneDate = today;
    if (!o.done) o.doneDate = null;
  }
  return mkItem(o);
}

function parseDoc(src, today) {
  today = today || todayISO();
  src = String(src || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  let fm = '', body = src, l0 = 0;
  if (/^---\n/.test(src)) {
    const m = /\n---[ \t]*(\n|$)/.exec(src.slice(3));
    if (m) { fm = src.slice(4, 3 + m.index); body = src.slice(3 + m.index + m[0].length); l0 = src.slice(0, 3 + m.index + m[0].length).split('\n').length - 1; }
  }
  // ln: línea del elemento en el archivo (desde 0). No se enumera: no cuenta al comparar ni al copiar.
  const conLinea = (it, n) => { if (it) Object.defineProperty(it, 'ln', { value: l0 + n, writable: true, configurable: true }); return it; };
  const doc = { yaml: yamlParse(fm), preamble: [], extra: [], items: [] };
  let sec = null, cur = null, curInd = 0, ctxMon = null, ctxDate = null;
  const indent = l => l.replace(/\t/g, '    ').match(/^ */)[0].length;
  const close = () => { if (cur) { while (cur.notes.length && cur.notes[cur.notes.length - 1] === '') cur.notes.pop(); } cur = null; };
  const lines = body.split('\n');
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    if (/^##\s/.test(line)) {
      close();
      const title = line.replace(/^##\s+/, '').replace(/\s+#+\s*$/, '');
      const k = sectionKind(title);
      const cat = k ? null : catsDe(doc.yaml).find(c => fold(c) === fold(title.trim()));
      sec = k ? { kind: k } : cat ? { kind: 'tareas', cat } : { raw: true, title: line, lines: [] };
      ctxMon = null; ctxDate = null;
      if (!k && !cat) doc.extra.push(sec);
      continue;
    }
    if (!sec) { doc.preamble.push(line); continue; }
    if (sec.raw) { sec.lines.push(line); continue; }
    if (/^\s*$/.test(line)) { if (cur) cur.notes.push(''); continue; }
    const cal = sec.kind === 'calendario' || sec.kind === 'pasado';
    if (/^#{1,6}\s/.test(line)) { close(); if (cal) { ctxMon = weekHeadingMonday(line); ctxDate = null; } continue; }
    const bm = /^(\s*)[-*+]\s+(.*)$/.exec(line);
    // Un guion al mismo nivel (o casi) que el elemento anterior es otro elemento; más adentro, es una nota
    if (bm && (!cur || indent(line) <= curInd + 1)) {
      close(); cur = conLinea(itemFromBody(bm[2], sec.kind, today, ctxDate), n); curInd = indent(line); if (cur) { if (sec.cat && cur.kind === 'tarea') cur.cat = sec.cat; doc.items.push(cur); } continue;
    }
    if (cur && /^\s+\S/.test(line)) {
      if (cur.notes.length && cur.notes[cur.notes.length - 1] === '' && !cur.notes.some(n => n !== '')) cur.notes = [];
      const ex = line.replace(/\t/g, '    ');
      cur.notes.push(ex.slice(Math.min(indent(ex), curInd + 2))); continue;
    }
    if (cal) { const k = dayLabelIndex(line); if (k >= 0) { close(); ctxDate = ctxMon ? addDays(ctxMon, k) : null; continue; } }
    close(); cur = conLinea(itemFromBody(line.trim(), sec.kind, today, cal ? ctxDate : null), n); if (cur) { if (sec.cat && cur.kind === 'tarea') cur.cat = sec.cat; doc.items.push(cur); }
  }
  close();
  for (const it of doc.items) while (it.notes.length && it.notes[0] === '') it.notes.shift();
  while (doc.preamble.length && /^\s*$/.test(doc.preamble[doc.preamble.length - 1])) doc.preamble.pop();
  while (doc.preamble.length && /^\s*$/.test(doc.preamble[0])) doc.preamble.shift();
  for (const e of doc.extra) {
    while (e.lines.length && /^\s*$/.test(e.lines[e.lines.length - 1])) e.lines.pop();
    while (e.lines.length && /^\s*$/.test(e.lines[0])) e.lines.shift();
  }
  return doc;
}

const NOMBRE_MES = m => MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1);
function weekHeading(mon) {
  const fri = addDays(mon, 4);
  const [y1, m1, d1] = parts(mon), [y2, m2, d2] = parts(fri);
  let label;
  if (y1 !== y2) label = `${NOMBRE_MES(m1)} ${y1}-${NOMBRE_MES(m2)} ${y2}`;
  else if (m1 !== m2) label = `${NOMBRE_MES(m1)}-${NOMBRE_MES(m2)} ${y1}`;
  else label = `${NOMBRE_MES(m1)} ${y1}`;
  return `### ${label} · semana del ${pad(d1)} - ${pad(d2)}`;
}
const byIndex = items => { const m = new Map(); items.forEach((it, i) => m.set(it, i)); return m; };
function sortDated(list, idx) {
  return list.slice().sort((a, b) => {
    if (a.date && b.date) return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || '') < (b.start || '') ? -1 : (a.start || '') > (b.start || '') ? 1 : idx.get(a) - idx.get(b);
    if (a.date) return -1;
    if (b.date) return 1;
    return idx.get(a) - idx.get(b);
  });
}
function eventPlace(ev, curMon) { return ev.end && ev.end >= curMon && ev.date < curMon ? curMon : ev.date; }
function sortEvents(list, idx, curMon) {
  return list.slice().sort((a, b) => {
    const pa = eventPlace(a, curMon), pb = eventPlace(b, curMon);
    if (pa !== pb) return pa < pb ? -1 : 1;
    const ra = a.end ? 0 : 1, rb = b.end ? 0 : 1;
    if (ra !== rb) return ra - rb;
    const sa = a.start || '', sb = b.start || '';
    if (sa !== sb) return sa < sb ? -1 : 1;
    return idx.get(a) - idx.get(b);
  });
}
function writeItem(out, it, pre = '') {
  out.push(pre + formatItem(it));
  for (const n of it.notes) out.push(n === '' ? '' : pre + '  ' + n);
}
const NOMBRE_DIA = d => { const n = DIAS[dow(d)]; return n[0].toUpperCase() + n.slice(1); };
function cursoRange(yaml, today) {
  const c = parseDateField(String((yaml.data || {}).curso || '').trim());
  if (c && c.end && c.end >= c.date) return c;
  const [y, m] = parts(today); const a = m >= 9 ? y : y - 1;
  return { date: ymd(a, 9, 1), end: ymd(a + 1, 7, 31) };
}
/* Semanas con un renglón por día. Con «hueco», los días laborables sin nada llevan «- AAAA-MM-DD» para escribir detrás. */
function writeWeeks(out, list, curMon, fest, hueco) {
  const byDay = new Map();
  for (const ev of list) { const d = eventPlace(ev, curMon); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(ev); }
  const dias = [...byDay.keys()].sort();
  if (!dias.length && !hueco) return;
  const first = hueco ? hueco.from : monday(dias[0]);
  let last = dias.length ? dias[dias.length - 1] : first;
  if (hueco && hueco.to > last) last = hueco.to;
  for (let w = monday(first); w <= last; w = addDays(w, 7)) {
    const lines = [];
    for (let k = 0; k < 7; k++) {
      const d = addDays(w, k), evs = byDay.get(d) || [];
      const laborable = hueco && k < 5 && !fest.has(d) && d >= hueco.from && d <= hueco.to;
      if (!evs.length && !laborable) continue;
      lines.push(NOMBRE_DIA(d) + (fest.has(d) ? ' (festivo)' : ''));
      if (evs.length) for (const ev of evs) writeItem(lines, ev, '    ');
      else lines.push('    - ' + d);
    }
    if (lines.length) out.push(weekHeading(w), '', ...lines, '');
  }
}
function serializeDoc(doc, today) {
  today = today || todayISO();
  const curMon = monday(today);
  const idx = byIndex(doc.items);
  const out = ['---', yamlSerialize(doc.yaml), '---', ''];
  out.push(...(doc.preamble.length ? doc.preamble : ['# Agenda']), '');
  const open = doc.items.filter(i => !i.done && i.kind !== 'evento');
  const sec = (title, list) => { out.push(`## ${title}`, ''); for (const it of list) writeItem(out, it); if (list.length) out.push(''); };
  const cats = catsDe(doc.yaml), catDe = i => i.kind === 'tarea' && i.cat ? cats.find(c => fold(c) === fold(i.cat)) : null;
  sec('Tareas', sortDated(open.filter(i => i.kind === 'tarea' && !catDe(i)), idx));
  sec('En espera', sortDated(open.filter(i => i.kind === 'espera'), idx));
  sec('Difusión', sortDated(open.filter(i => i.kind === 'difusion'), idx));
  for (const c of cats) sec(c, sortDated(open.filter(i => catDe(i) === c), idx));
  const evs = doc.items.filter(i => i.kind === 'evento');
  const fut = evs.filter(e => (e.end || e.date) >= curMon), past = evs.filter(e => (e.end || e.date) < curMon);
  const fest = festivosSet((doc.yaml.data || {}).festivos);
  const curso = cursoRange(doc.yaml, today);
  out.push('## Calendario', '');
  writeWeeks(out, sortEvents(fut, idx, curMon), curMon, fest, curso.end >= curMon ? { from: curMon, to: curso.end } : null);
  for (const e of doc.extra) { out.push(e.title, ''); if (e.lines.length) out.push(...e.lines, ''); }
  const done = doc.items.filter(i => i.done && i.kind !== 'evento').sort((a, b) => (a.doneDate || '') > (b.doneDate || '') ? -1 : (a.doneDate || '') < (b.doneDate || '') ? 1 : idx.get(a) - idx.get(b));
  sec('Hecho', done);
  out.push('## Calendario pasado', '');
  writeWeeks(out, sortEvents(past, idx, '0000-00-00'), '0000-00-00', fest, null);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '') + '\n';
}

/* Festivos: lista de fechas o rangos AAAA-MM-DD--AAAA-MM-DD */
function festivosSet(list) {
  const s = new Set();
  for (const f of list || []) {
    const d = parseDateField(String(f).trim());
    if (!d) continue;
    if (!d.end) { s.add(d.date); continue; }
    for (let x = d.date, n = 0; x <= d.end && n < 400; x = addDays(x, 1), n++) s.add(x);
  }
  return s;
}

/* ───────────── Combinar cambios propios con los hechos fuera (a tres bandas) ───────────── */
const itemKey = it => it.kind + '\u0001' + formatItem(it) + '\u0001' + it.notes.join('\n');
function mergeDocs(baseText, oursText, theirsText, today) {
  const B = parseDoc(baseText, today), O = parseDoc(oursText, today), T = parseDoc(theirsText, today);
  /* Por cada elemento (identificado por su contenido) se cuentan sus copias en base, mío y fuera.
     Lo añadido en los dos lados no se duplica; lo quitado en uno de ellos desaparece. */
  const count = list => { const m = new Map(); for (const it of list) { const k = itemKey(it); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const cb = count(B.items), co = count(O.items), ct = count(T.items);
  const want = new Map();
  for (const k of new Set([...cb.keys(), ...co.keys(), ...ct.keys()])) {
    const b = cb.get(k) || 0, dO = (co.get(k) || 0) - b, dT = (ct.get(k) || 0) - b;
    const r = dO > 0 && dT > 0 ? b + Math.max(dO, dT) : dO < 0 && dT < 0 ? b + Math.min(dO, dT) : b + dO + dT;
    want.set(k, Math.max(0, r));
  }
  const items = [], used = new Map();
  for (const list of [T.items, O.items]) {
    for (const it of list) {
      const k = itemKey(it), n = used.get(k) || 0;
      if (n < want.get(k)) { items.push(it); used.set(k, n + 1); }
    }
  }
  const gen = (y, k) => JSON.stringify(y.data[k] ?? null) + (MANAGED.includes(k) ? '' : (y.raw[k] || []).join('\n'));
  const yaml = T.yaml;
  const keys = new Set([...B.yaml.order, ...O.yaml.order, ...T.yaml.order, ...MANAGED]);
  for (const k of keys) {
    if (gen(O.yaml, k) !== gen(B.yaml, k)) {
      if (!yaml.order.includes(k)) yaml.order.push(k);
      yaml.data[k] = O.yaml.data[k]; yaml.raw[k] = O.yaml.raw[k];
    }
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const merged = { yaml, items, preamble: same(O.preamble, B.preamble) ? T.preamble : O.preamble, extra: same(O.extra, B.extra) ? T.extra : O.extra };
  return serializeDoc(merged, today);
}

/* ───────────── Añadido rápido: fechas, horas y marcas en castellano ───────────── */
const WD = { lunes: 1, lun: 1, martes: 2, miercoles: 3, mie: 3, jueves: 4, jue: 4, viernes: 5, vie: 5, sabado: 6, sab: 6, domingo: 0, dom: 0 };
const MON = { ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, sep: 9, sept: 9, septiembre: 9, setiembre: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12 };
const R_MES = '(ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sept?(?:iembre)?|setiembre|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)';
const R_WD = '(lunes|lun|martes|miercoles|mie|jueves|jue|viernes|vie|sabado|sab|domingo|dom)';
const NO_FECHA_ANTES = /(?:^|[^a-z0-9])(sesion|sesiones|modulo|parte|fase|grupo|nivel|tema|unidad|pagina|pag|ej|ejercicio|curso|n[º°o]?|num)\.?\s*$/;

function nextFrom(today, y, m, d) {
  // dd/mm sin año: la próxima vez que llegue (o este curso si ya pasó hace poco)
  if (y) { if (y < 100) y += 2000; return validDate(y, m, d) ? ymd(y, m, d) : null; }
  const [ty] = parts(today);
  for (const yy of [ty, ty + 1]) {
    if (!validDate(yy, m, d)) continue;
    const c = ymd(yy, m, d);
    if (diffDays(today, c) >= -60) return c;
  }
  return validDate(ty + 1, m, d) ? ymd(ty + 1, m, d) : null;
}
function findDate(f, today) {
  const cands = [];
  const add = (re, fn) => { re.lastIndex = 0; let m; while ((m = re.exec(f))) { const r = fn(m); if (r) cands.push(Object.assign({ from: m.index, to: m.index + m[0].length }, r)); if (!re.global) break; } };
  const B = '(?<![\\w/])', E = '(?![\\w/])';
  // rangos
  add(new RegExp(`${B}(?:del?\\s+)?(\\d{1,2})\\s*(?:-|al|a)\\s*(\\d{1,2})\\s+(?:de\\s+)?${R_MES}${E}`, 'g'), m => {
    const mo = MON[m[3]]; const a = nextFrom(today, 0, mo, +m[1]); const b = a && nextFrom(a, 0, mo, +m[2]);
    return a && b && b >= a ? { date: a, end: b, rank: 3 } : null;
  });
  add(new RegExp(`${B}(?:del?\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\s*(?:-|al|a|hasta)\\s*(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?${E}`, 'g'), m => {
    const a = nextFrom(today, m[3] && +m[3], +m[2], +m[1]); const b = a && nextFrom(a, m[6] && +m[6], +m[5], +m[4]);
    return a && b && b >= a ? { date: a, end: b, rank: 3 } : null;
  });
  // fechas sueltas
  add(new RegExp(`${B}(\\d{4})-(\\d{2})-(\\d{2})${E}`, 'g'), m => { const d = normDate(m[0]); return d ? { date: d, rank: 2 } : null; });
  add(new RegExp(`${B}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?${E}`, 'g'), m => {
    if (NO_FECHA_ANTES.test(f.slice(0, m.index))) return null;
    const d = nextFrom(today, m[3] && +m[3], +m[2], +m[1]); return d ? { date: d, rank: 2 } : null;
  });
  add(new RegExp(`${B}(?:el\\s+)?(\\d{1,2})\\s+(?:de\\s+)?${R_MES}(?:\\s+(?:de\\s+)?(\\d{4}))?${E}`, 'g'), m => {
    const d = nextFrom(today, m[3] && +m[3], MON[m[2]], +m[1]); return d ? { date: d, rank: 2 } : null;
  });
  add(/(?<![\w])pasado\s+manana(?![\w])/g, () => ({ date: addDays(today, 2), rank: 2 }));
  add(/(?<![\w])(?<!la\s)(?<!esta\s)(?<!pasado\s)manana(?![\w])/g, () => ({ date: addDays(today, 1), rank: 1 }));
  add(/(?<![\w])hoy(?![\w])/g, () => ({ date: today, rank: 1 }));
  add(/(?<![\w])en\s+(\d{1,3})\s+(dias?|semanas?)(?![\w])/g, m => ({ date: addDays(today, +m[1] * (m[2][0] === 's' ? 7 : 1)), rank: 1 }));
  add(/(?<![\w])(?:la\s+)?(?:proxima\s+semana|semana\s+que\s+viene)(?![\w])/g, () => ({ date: addDays(monday(today), 7), rank: 1 }));
  add(new RegExp(`(?<![\\w])(?:(?:el|este|esta|proximo|proxima)\\s+)?${R_WD}(?:\\s+que\\s+viene)?(?![\\w])`, 'g'), m => {
    const w = WD[m[1]]; let n = (w - dow(today) + 7) % 7; if (n === 0) n = 7;
    return { date: addDays(today, n), rank: 1 };
  });
  if (!cands.length) return null;
  cands.sort((a, b) => b.rank - a.rank || a.from - b.from || (b.to - b.from) - (a.to - a.from));
  return cands[0];
}
function findTime(f) {
  const tries = [
    [/(?<![\w:])(?:de\s+)?(\d{1,2}):(\d{2})\s*(?:-|a|hasta)\s*(\d{1,2})(?::(\d{2}))?\s*h?(?![\w:])/g, m => ({ start: normHM(`${m[1]}:${m[2]}`), endTime: normHM(`${m[3]}:${m[4] || '00'}`) })],
    [/(?<![\w:])(\d{1,2})h\s*(?:-|a)\s*(\d{1,2})h(?![\w])/g, m => ({ start: normHM(`${m[1]}:00`), endTime: normHM(`${m[2]}:00`) })],
    [/(?<![\w:])(?:a\s+las\s+)?(\d{1,2}):(\d{2})(?![\w:])/g, m => ({ start: normHM(`${m[1]}:${m[2]}`) })],
    [/(?<![\w:])a\s+las\s+(\d{1,2})h(?![\w])/g, m => ({ start: normHM(`${m[1]}:00`) })],
    [/(?<![\w])a\s+las\s+(\d{1,2})(?![\w:])/g, m => ({ start: normHM(`${m[1]}:00`) })],
  ];
  for (const [re, fn] of tries) {
    re.lastIndex = 0; const m = re.exec(f);
    if (m) { const r = fn(m); if (r.start && (r.endTime !== null || !('endTime' in r))) return Object.assign({ from: m.index, to: m.index + m[0].length }, r); }
  }
  return null;
}
function cut(s, spans) {
  spans = spans.filter(Boolean).sort((a, b) => b.from - a.from);
  for (const sp of spans) s = s.slice(0, sp.from) + ' ' + s.slice(sp.to);
  return s.replace(/\s{2,}/g, ' ').trim();
}
function extendBack(f, sp) {
  const m = /(?:^|\s)(para\s+el|para\s+la|para|antes\s+del|antes\s+de|hasta\s+el|desde\s+el|el|la|del|de)\s*$/.exec(f.slice(0, sp.from));
  if (m) sp.from = m.index + (m[0][0] === ' ' ? 1 : 0);
  return sp;
}
const uniqTags = a => [...new Set(a)];
function parseQuick(input, ctx) {
  ctx = ctx || {};
  const today = ctx.today || todayISO();
  const out = { text: '', date: null, end: null, start: null, endTime: null, projects: [], persons: [], destacado: false, url: null, spans: [] };
  let s = String(input || '');
  // proyectos escritos completos y personas con @
  s = s.replace(/(^|\s)(#[-━][^\s,;]+)/g, (m0, sp, code) => { out.projects.push(code); return sp; });
  const pers = ctx.persons || [];
  s = s.replace(/(^|\s)@([^\s@#,;:]+)/g, (m0, sp, w) => {
    const fw = fold(w);
    const hits = pers.filter(p => fold(p).split(/[\s·/]+/).some(x => x.startsWith(fw)) || foldKey(p).startsWith(foldKey(w)));
    out.persons.push(hits.length === 1 ? hits[0] : w);
    return sp;
  });
  s = s.replace(/(^|\s)!(?=\s|$)/g, (m0, sp) => { out.destacado = true; return sp; });
  const um = /https?:\/\/\S+/.exec(s);
  if (um) out.url = um[0];
  const f = fold(s);
  const spans = [];
  if (!ctx.ignoreDate) {
    const d = findDate(f, today);
    if (d) { out.date = d.date; out.end = d.end || null; spans.push(extendBack(f, d)); out.spans.push({ type: 'fecha', text: s.slice(d.from, d.to).trim() }); }
  }
  if (!ctx.ignoreTime) {
    let fT = f;
    if (spans.length) { const sp = spans[0]; fT = f.slice(0, sp.from) + ' '.repeat(sp.to - sp.from) + f.slice(sp.to); }
    const t = findTime(fT);
    if (t) { out.start = t.start; out.endTime = t.endTime || null; spans.push(t); out.spans.push({ type: 'hora', text: s.slice(t.from, t.to).trim() }); }
  }
  out.text = cut(s, spans).replace(/\s+([,.;:])/g, '$1');
  const tiposCfg = new Map(Object.keys(ctx.tipos || {}).map(k => [fold(k), k]));
  const tags = [];
  out.text = out.text.replace(/(^|\s)#([^\s#\-━][^\s#]*)/g, (m0, sp, t) => { const k = tiposCfg.get(fold(t)); if (!k) return m0; tags.push('#' + k); return sp; }).replace(/\s{2,}/g, ' ').trim();
  const tieneTipo = tags.length > 0;
  let kind = ctx.kind || null;
  if (!kind) {
    const empiezaUrl = /^\s*https?:\/\//.test(String(input));
    if (out.end || (out.start && out.endTime) || tieneTipo) kind = 'evento';
    else if (empiezaUrl && (!ctx.tabKind || ctx.tabKind === 'tarea')) kind = 'difusion';
    else kind = ctx.tabKind || 'tarea';
  }
  out.kind = kind;
  if (!out.date && (kind === 'evento' || ctx.forceDate || (out.start && kind !== 'espera'))) out.date = ctx.defaultDate || today;
  if (out.destacado && out.text && !/^==.*==$/.test(out.text)) out.text = `==${out.text}==`;
  if (tags.length) out.text = (uniqTags(tags).join(' ') + ' ' + out.text).trim();
  return out;
}

/* Búsqueda aproximada para el autocompletado (subsecuencia con puntuación) */
function fuzzyScore(q, target) {
  q = foldKey(q); const t = foldKey(target);
  if (!q) return 1;
  const i0 = t.indexOf(q);
  if (i0 === 0) return 1000 - t.length;
  if (i0 > 0) return 800 - i0 - t.length / 10;
  let ti = 0, score = 0, run = 0, first = -1;
  for (const ch of q) {
    const j = t.indexOf(ch, ti);
    if (j < 0) return 0;
    if (first < 0) first = j;
    run = j === ti ? run + 1 : 0;
    score += 10 + run * 6 - Math.min(j - ti, 8);
    ti = j + 1;
  }
  return Math.max(1, score - first * 2 - t.length / 10);
}

const Core = {
  DIAS, DIAS_C, MESES, MESES_C, pad, ymd, addDays, diffDays, dow, monday, todayISO, parts, validDate, normDate, normHM,
  parseDateField, parseTimeField, fechaLarga, fechaCorta, fold, foldKey, catsDe,
  yamlParse, yamlSerialize, yamlKey, yQuote, MANAGED,
  parseItemLine, formatItem, mkItem, newId, parseDoc, serializeDoc, weekHeading, weekHeadingMonday, dayLabelIndex, cursoRange, festivosSet,
  mergeDocs, itemKey, parseQuick, findDate, findTime, fuzzyScore, sectionKind,
};
root.Core = Core;

})(__raiz);
export const C = __raiz.Core;
export default C;
