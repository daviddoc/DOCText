// Tarjetas de estudio para DOCText (API 1.9).
//
// Un .csv con columnas de pregunta y respuesta (por ejemplo el de NotebookLM: Question, Options, Correct answer, Rationale,
// Hint, Type, Also accepted, Key points; o Pregunta/Respuesta, Anverso/Reverso…) se abre en la vista «Tarjetas»:
//  · Estudiar: repetición espaciada como Anki (Otra vez, Difícil, Bien, Fácil), con nuevas por día y orden aleatorio.
//  · Test: opción múltiple (o respuesta escrita), preguntas y opciones barajadas, pista, explicación y nota final.
//  · Editar: las tarjetas en fichas (añadir, duplicar, borrar); se guarda en el mismo CSV, sin cambiar su formato.
// El progreso va aparte, en .doctext/plugins/tarjetas/data.json (sin bóveda, en los ajustes del programa).

// ---------- CSV ----------

export function detectarSeparador(texto) {
  const linea = String(texto).split(/\r?\n/)[0] || '';
  let mejor = ',', n = -1;
  for (const s of [',', ';', '\t']) {
    let c = 0, dentro = false;
    for (const ch of linea) { if (ch === '"') dentro = !dentro; else if (ch === s && !dentro) c++; }
    if (c > n) { n = c; mejor = s; }
  }
  return mejor;
}

export function leerCSV(texto, sep = detectarSeparador(texto)) {
  const t = String(texto).replace(/^﻿/, '');
  const filas = [];
  let fila = [], campo = '', dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dentro) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else dentro = false; }
      else campo += c;
    } else if (c === '"' && campo === '') dentro = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo); filas.push(fila); fila = []; campo = '';
    } else campo += c;
  }
  if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter((f) => f.some((x) => x.trim() !== ''));
}

// formato: { bom, eol, final } del archivo original, para devolverlo igual (Excel y NotebookLM ponen BOM).
export function escribirCSV(filas, sep = ',', { bom = false, eol = '\n', final = true } = {}) {
  const celda = (v) => {
    const s = String(v ?? '');
    return /["\r\n]/.test(s) || s.includes(sep) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `${bom ? '\uFEFF' : ''}${filas.map((f) => f.map(celda).join(sep)).join(eol)}${final ? eol : ''}`;
}

// ---------- Exportación de Anki / NotebookLM (líneas «#», sin cabecera, HTML) ----------
// Las primeras líneas empiezan por «#» (#separator:Comma, #html:true, #notetype:…, #deck:…) y las filas no llevan
// nombres de columna: la 1.ª es la pregunta (con las opciones A-D en <ol> y la pista en <details>) y la 2.ª la respuesta
// (<b>B. texto</b> y, tras ella, la explicación). Se lee como un mazo normal y se escribe de vuelta con las mismas líneas «#»;
// las tarjetas que no se tocan se devuelven tal cual estaban.
const SEPARADORES_ANKI = { comma: ',', semicolon: ';', tab: '\t', pipe: '|', space: ' ', colon: ':' };
const CAB_ANKI = ['Pregunta', 'Opciones', 'Respuesta correcta', 'Explicación', 'Pista'];
const crudas = new WeakMap(); // fila virtual -> { raw: fila del archivo, v: su contenido al leerla }

export function partirAnki(texto) {
  const t = String(texto).replace(/^\uFEFF/, '');
  const m = t.match(/^(?:#[^\r\n]*(?:\r\n|\n|\r|$))+/);
  if (!m) return null;
  const cabecera = m[0].split(/\r\n|\n|\r/).filter((l) => l !== '');
  if (!cabecera.some((l) => /^#(separator|html|notetype|deck|tags|columns)\b/i.test(l))) return null;
  const dir = (nombre) => { const l = cabecera.find((x) => x.toLowerCase().startsWith(`#${nombre}:`)); return l ? l.slice(nombre.length + 2).trim() : null; };
  const nombreSep = dir('separator');
  const cuerpo = t.slice(m[0].length);
  const sep = nombreSep == null ? detectarSeparador(cuerpo) : (SEPARADORES_ANKI[nombreSep.toLowerCase()] ?? (nombreSep.length === 1 ? nombreSep : detectarSeparador(cuerpo)));
  const crudo = leerCSV(cuerpo, sep);
  if (!crudo.some((f) => f.length >= 2)) return null;
  return { cabecera, sep, filas: crudo, html: (dir('html') || '').toLowerCase() === 'true' };
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function htmlATexto(h) {
  return String(h ?? '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (x, d, hx, n) => (d ? String.fromCodePoint(+d) : hx ? String.fromCodePoint(parseInt(hx, 16)) : (ENTIDADES[n.toLowerCase()] ?? x)))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
const aHtml = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');
const LETRAS_ANKI = 'ABCDEFGH';

// Fila del archivo -> fila editable [Pregunta, Opciones, Respuesta correcta, Explicación, Pista]
export function filaDeAnki(f) {
  let q = String(f[0] ?? ''), a = String(f[1] ?? '');
  let opciones = [], pista = '';
  q = q.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/i, (_, dentro) => { opciones = [...dentro.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((x) => htmlATexto(x[1])); return ''; });
  q = q.replace(/<details[^>]*>\s*<summary[^>]*>[\s\S]*?<\/summary>([\s\S]*?)<\/details>/i, (_, h) => { pista = htmlATexto(h); return ''; });
  let correcta = '', explicacion = '';
  const b = a.match(/<b>([\s\S]*?)<\/b>/i);
  if (b) {
    correcta = htmlATexto(b[1]).replace(/^[A-H][.)]\s+/, '');
    explicacion = htmlATexto(a.slice(a.indexOf(b[0]) + b[0].length));
  } else correcta = htmlATexto(a);
  const v = [htmlATexto(q), unirOpciones(opciones), correcta, explicacion, pista];
  crudas.set(v, { raw: f, v: JSON.stringify(v) });
  return v;
}

// Fila editable -> fila del archivo (la tarjeta sin cambios devuelve su fila original)
export function filaAAnki(v) {
  const c = crudas.get(v);
  if (c && c.v === JSON.stringify(v)) return c.raw;
  const [q, ops, correcta, expl, pista] = v;
  const l = partirOpciones(ops);
  const i = l.findIndex((o) => normal(o) === normal(correcta));
  const preg = aHtml(q)
    + (l.length ? `<br><ol type="A" style="display:inline-block;text-align:left">${l.map((o) => `<li>${aHtml(o)}</li>`).join('')}</ol>` : '')
    + (pista ? `<br><details><summary>Hint</summary>${aHtml(pista)}</details>` : '');
  const resp = l.length ? `<b>${i >= 0 ? `${LETRAS_ANKI[i]}. ` : ''}${aHtml(correcta)}</b>` : aHtml(correcta);
  return [preg, resp + (expl ? `<br><br>${aHtml(expl)}` : '')];
}

export function textoAnki(m) {
  const cuerpo = escribirCSV(m.anki.filas ? m.filas.slice(1).map(filaAAnki) : [], m.sep, { ...m.formato, bom: false });
  return `${m.formato.bom ? '\uFEFF' : ''}${m.anki.cabecera.join(m.formato.eol)}${m.formato.eol}${cuerpo}`;
}

// ---------- Mazo ----------

const COLUMNAS = {
  pregunta: /^(question|pregunta|front|anverso|frente|term|t[eé]rmino|concepto)$/i,
  opciones: /^(options|opciones|choices|alternativas)$/i,
  correcta: /^(correct answer|correct|respuesta correcta|answer|respuesta|back|reverso|definition|definici[oó]n|soluci[oó]n)$/i,
  explicacion: /^(rationale|explanation|explicaci[oó]n|justificaci[oó]n|comentario)$/i,
  pista: /^(hint|pista|ayuda)$/i,
  tipo: /^(type|tipo)$/i,
  tambien: /^(also accepted|tambi[eé]n v[aá]lid[ao]s?|otras respuestas|alternativas v[aá]lidas)$/i,
  clave: /^(key points|puntos clave|ideas clave|claves)$/i,
};
export const NOMBRES_CAMPO = { pregunta: 'Pregunta', opciones: 'Opciones (una por línea)', correcta: 'Respuesta correcta', explicacion: 'Explicación', pista: 'Pista', tipo: 'Tipo', tambien: 'También válidas', clave: 'Puntos clave' };

export function columnas(cabecera) {
  const col = {};
  cabecera.forEach((c, i) => { for (const [k, re] of Object.entries(COLUMNAS)) if (col[k] == null && re.test(String(c).trim())) col[k] = i; });
  return col;
}
export const esMazo = (filas) => { if (!filas.length) return false; const c = columnas(filas[0]); return c.pregunta != null && c.correcta != null; };

// Opciones: una por línea, sin «1.», «a)», «- ».
export const partirOpciones = (t) => String(t || '').split(/\r?\n/).map((l) => l.replace(/^\s*(?:\d{1,2}[.)]|[a-hA-H][.)]|[-*•])\s+/, '').trim()).filter(Boolean);
export const unirOpciones = (l) => l.map((x, i) => `${i + 1}. ${x}`).join('\n');
export const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[«»"“”'’.,;:¡!¿?()]/g, '').replace(/\s+/g, ' ').trim();

// Identificador estable de una tarjeta: por el texto de su pregunta (si se reescribe la pregunta, empieza de cero).
export function idTarjeta(pregunta) {
  let h = 2166136261;
  for (const ch of normal(pregunta)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
}

export function mazoDe(texto) {
  const anki = partirAnki(texto);
  const sep = anki ? anki.sep : detectarSeparador(texto);
  const filas = anki ? [CAB_ANKI, ...anki.filas.map(filaDeAnki)] : leerCSV(texto, sep);
  if (!esMazo(filas)) return null;
  const formato = { bom: String(texto).startsWith('\uFEFF'), eol: /\r\n/.test(texto) ? '\r\n' : '\n', final: /\n$/.test(texto) };
  const col = columnas(filas[0]);
  const v = (f, k) => (col[k] == null ? '' : String(f[col[k]] ?? '').trim());
  const tarjetas = filas.slice(1).map((f, i) => {
    const pregunta = v(f, 'pregunta');
    const opciones = partirOpciones(v(f, 'opciones'));
    const correcta = v(f, 'correcta');
    let indice = opciones.findIndex((o) => normal(o) === normal(correcta));
    if (indice < 0 && /^\d{1,2}$/.test(correcta)) indice = Number(correcta) - 1;
    if (indice < 0 && /^[a-h]$/i.test(correcta)) indice = correcta.toLowerCase().charCodeAt(0) - 97;
    if (indice >= opciones.length) indice = -1;
    return {
      fila: i + 1, id: idTarjeta(pregunta), pregunta, opciones, correcta, indice,
      explicacion: v(f, 'explicacion'), pista: v(f, 'pista'), tipo: v(f, 'tipo'), clave: v(f, 'clave'),
      tambien: v(f, 'tambien').split(/\s*[;|\n]\s*/).filter(Boolean),
    };
  }).filter((t) => t.pregunta);
  return { sep, filas, col, tarjetas, formato, anki: anki ? { cabecera: anki.cabecera, filas: true } : null };
}

export function respuestaValida(t, escrita) {
  const r = normal(escrita);
  if (!r) return false;
  return [t.correcta, ...t.tambien, t.indice >= 0 ? t.opciones[t.indice] : ''].filter(Boolean).some((x) => normal(x) === r);
}

// ---------- Repetición espaciada (SM-2 simplificado, como Anki) ----------
// Estado por tarjeta: { e: facilidad, i: intervalo (días), r: repasos seguidos bien, l: fallos, d: cuándo toca (ms), v: última vez }
const MIN = 60000, DIA = 86400000;
export const inicioDia = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function calificar(estado, nota, ahora = Date.now()) {
  const s = { e: 2.5, i: 0, r: 0, l: 0, ...(estado || {}) };
  if (nota === 1) {
    if (s.r > 0) s.l++;
    s.r = 0; s.i = 0; s.e = Math.max(1.3, s.e - 0.2); s.d = ahora + MIN;
  } else {
    if (nota === 2) { s.i = s.r === 0 ? 1 : Math.max(s.i + 1, Math.round(s.i * 1.2)); s.e = Math.max(1.3, s.e - 0.15); }
    if (nota === 3) s.i = s.r === 0 ? 1 : s.r === 1 ? 3 : Math.max(s.i + 1, Math.round(s.i * s.e));
    if (nota === 4) { s.i = s.r === 0 ? 4 : Math.max(s.i + 2, Math.round(s.i * s.e * 1.3)); s.e += 0.15; }
    s.r++;
    s.d = inicioDia(ahora) + s.i * DIA;
  }
  s.v = ahora;
  return s;
}

export function textoIntervalo(estado, nota, ahora = Date.now()) {
  const s = calificar(estado, nota, ahora);
  if (nota === 1) return '<1 min';
  const d = s.i;
  if (d < 30) return `${d} d`;
  if (d < 365) return `${(d / 30).toFixed(d < 60 ? 1 : 0).replace('.', ',').replace(',0', '')} mes`;
  return `${(d / 365).toFixed(1).replace('.', ',').replace(',0', '')} a`;
}

// Resumen del mazo: nuevas, aprendiendo (falladas hoy), por repasar hoy, aprendidas (no tocan hoy).
export function resumen(tarjetas, estados, ahora = Date.now()) {
  const fin = inicioDia(ahora) + DIA;
  const r = { total: tarjetas.length, nuevas: 0, aprendiendo: 0, repasar: 0, aprendidas: 0 };
  for (const t of tarjetas) {
    const s = estados[t.id];
    if (!s) r.nuevas++;
    else if (s.r === 0) r.aprendiendo++;
    else if (s.d < fin) r.repasar++;
    else r.aprendidas++;
  }
  return r;
}

export function barajar(l) {
  const a = [...l];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Cola de una sesión de estudio: primero las que se están aprendiendo, luego las de repaso de hoy y por último nuevas.
export function colaEstudio(tarjetas, estados, { nuevas = 20, aleatorio = false, ahora = Date.now(), extra = false } = {}) {
  const fin = inicioDia(ahora) + DIA;
  const ap = [], rep = [], nu = [], resto = [];
  for (const t of tarjetas) {
    const s = estados[t.id];
    if (!s) nu.push(t);
    else if (s.r === 0) ap.push(t);
    else if (s.d < fin) rep.push(t);
    else resto.push(t);
  }
  const ord = (l) => (aleatorio ? barajar(l) : l);
  const cola = [...ap, ...ord(rep), ...ord(nu).slice(0, Math.max(0, nuevas))];
  if (extra && !cola.length) return ord(resto).sort((a, b) => (aleatorio ? 0 : estados[a.id].d - estados[b.id].d)).slice(0, 20);
  return cola;
}

// ---------- Vista ----------

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const parrafos = (s) => esc(s).replace(/\n/g, '<br>');
const LETRAS = 'ABCDEFGH';
const nombreArchivo = (p) => String(p || '').replace(/^ext:/, '').split('/').pop().replace(/\.(csv|tsv)$/i, '');
const fechaCorta = (ms) => new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

const CSS = `
.tj { height: 100%; overflow-y: auto; padding: 1.1429rem 1.1429rem 3rem; }
.tj-c { max-width: 46rem; margin: 0 auto; display: flex; flex-direction: column; gap: 0.8571rem; }
.tj-cab { display: flex; align-items: center; gap: 0.5714rem; flex-wrap: wrap; }
.tj-cab h2 { margin: 0; font-size: 1.2857rem; flex: 1; min-width: 10rem; overflow-wrap: anywhere; }
.tj-volver { color: var(--text-muted); padding: 0.2143rem 0.4286rem; border-radius: 0.4286rem; }
.tj-volver:hover { background: var(--bg-hover); color: var(--text); }
.tj-mazo { padding: 0.2857rem 0.5rem; border-radius: 0.4286rem; border: 1px solid var(--border); background: var(--bg-2); color: var(--text); font: inherit; max-width: 100%; }
.tj-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5714rem; }
.tj-stat { padding: 0.7143rem; border-radius: 0.7143rem; background: var(--bg-2); border: 1px solid var(--border); text-align: center; }
.tj-stat b { display: block; font-size: 1.5714rem; font-variant-numeric: tabular-nums; }
.tj-stat span { font-size: 0.8214rem; color: var(--text-muted); }
.tj-stat.nueva b { color: #5b8def; } .tj-stat.apr b { color: #e0823d; } .tj-stat.rep b { color: #3aa56b; } .tj-stat.ok b { color: var(--text-muted); }
.tj-barra { height: 0.5rem; border-radius: 999px; background: var(--bg-3); overflow: hidden; display: flex; }
.tj-barra i { display: block; height: 100%; background: var(--accent); }
.tj-barra i.b2 { background: #3aa56b; }
.tj-nota { font-size: 0.8571rem; color: var(--text-muted); }
.tj-botones { display: flex; flex-wrap: wrap; gap: 0.5714rem; }
.tj-btn { padding: 0.5714rem 1.1429rem; border-radius: 0.5714rem; border: 1px solid var(--border); background: var(--bg-2); color: var(--text); font-weight: 600; }
.tj-btn:hover { border-color: var(--accent); }
.tj-btn.pri { background: var(--accent); border-color: var(--accent); color: #fff; }
.tj-btn.pri:hover { background: var(--accent-strong); }
.tj-btn:disabled { opacity: .45; cursor: default; }
.tj-ops { display: flex; flex-wrap: wrap; gap: 0.5714rem 1.1429rem; align-items: center; font-size: 0.9286rem; color: var(--text-muted); }
.tj-ops input[type=number] { width: 4.2857rem; padding: 0.2143rem 0.3571rem; border-radius: 0.3571rem; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; }
.tj-ops select { padding: 0.2143rem 0.3571rem; border-radius: 0.3571rem; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; }
.tj-ops label { display: flex; gap: 0.4286rem; align-items: center; }
.tj-link { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; font-size: 0.8571rem; }
.tj-link.peligro { color: var(--danger); }
.tj-tarjeta { padding: 1.4286rem; border-radius: 1rem; background: var(--bg-2); border: 1px solid var(--border); display: flex; flex-direction: column; gap: 0.8571rem; }
.tj-preg { font-size: 1.2143rem; font-weight: 600; line-height: 1.45; }
.tj-opciones { display: flex; flex-direction: column; gap: 0.4286rem; }
.tj-op { display: flex; gap: 0.7143rem; align-items: flex-start; text-align: left; padding: 0.6429rem 0.8571rem; border-radius: 0.6429rem; border: 1.5px solid var(--border); background: var(--bg); color: var(--text); line-height: 1.4; }
.tj-op b { flex: none; width: 1.5714rem; height: 1.5714rem; display: grid; place-items: center; border-radius: 50%; background: var(--bg-3); font-size: 0.8571rem; }
button.tj-op:hover:not(:disabled) { border-color: var(--accent); }
.tj-op.bien { border-color: #3aa56b; background: color-mix(in srgb, #3aa56b 14%, var(--bg)); }
.tj-op.bien b { background: #3aa56b; color: #fff; }
.tj-op.mal { border-color: var(--danger); background: color-mix(in srgb, var(--danger) 12%, var(--bg)); }
.tj-op.mal b { background: var(--danger); color: #fff; }
.tj-op:disabled { cursor: default; }
.tj-resp { padding-top: 0.8571rem; border-top: 1px dashed var(--border); display: flex; flex-direction: column; gap: 0.5714rem; line-height: 1.5; }
.tj-resp .tj-correcta { font-weight: 600; color: #3aa56b; }
.tj-resp .tj-expl { color: var(--text); }
.tj-pista { padding: 0.5714rem 0.8571rem; border-radius: 0.5714rem; background: var(--accent-soft); font-size: 0.9286rem; }
.tj-escribir { display: flex; gap: 0.5714rem; }
.tj-escribir input { flex: 1; padding: 0.5rem 0.7143rem; border-radius: 0.5rem; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; }
.tj-notas { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; }
.tj-notas button { padding: 0.5714rem 0.2857rem; border-radius: 0.6429rem; border: 1px solid var(--border); background: var(--bg-2); color: var(--text); font-weight: 650; display: flex; flex-direction: column; align-items: center; gap: 0.1429rem; }
.tj-notas button small { font-weight: 400; color: var(--text-muted); font-size: 0.7857rem; }
.tj-notas button:hover { border-color: var(--accent); }
.tj-notas .n1 { color: var(--danger); } .tj-notas .n2 { color: #e0823d; } .tj-notas .n3 { color: #3aa56b; } .tj-notas .n4 { color: #5b8def; }
.tj-progreso { display: flex; align-items: center; gap: 0.7143rem; font-size: 0.8571rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.tj-progreso .tj-barra { flex: 1; }
.tj-acc { display: flex; gap: 0.5714rem; justify-content: space-between; align-items: center; flex-wrap: wrap; }
.tj-teclas { font-size: 0.7857rem; color: var(--text-faint); }
.tj-fin { text-align: center; padding: 1.7143rem 1rem; border-radius: 1rem; background: var(--bg-2); border: 1px solid var(--border); }
.tj-fin .tj-grande { font-size: 2.5714rem; font-weight: 750; }
.tj-falladas { display: flex; flex-direction: column; gap: 0.5714rem; text-align: left; }
.tj-falladas > div { padding: 0.5714rem 0.8571rem; border-left: 3px solid var(--danger); background: var(--bg-2); border-radius: 0.3571rem; font-size: 0.9286rem; }
.tj-falladas small { display: block; color: #3aa56b; margin-top: 0.2143rem; }
.tj-buscar { width: 100%; padding: 0.4286rem 0.7143rem; border-radius: 0.5rem; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; }
.tj-lista { display: flex; flex-direction: column; gap: 0.2857rem; }
.tj-item { display: flex; gap: 0.7143rem; text-align: left; padding: 0.5rem 0.7143rem; border-radius: 0.5rem; color: var(--text); align-items: baseline; }
.tj-item:hover { background: var(--bg-hover); }
.tj-item span { flex: none; color: var(--text-faint); font-size: 0.7857rem; font-variant-numeric: tabular-nums; width: 2rem; }
.tj-item em { font-style: normal; flex: 1; }
.tj-item small { flex: none; font-size: 0.7143rem; padding: 0.0714rem 0.4286rem; border-radius: 999px; background: var(--bg-3); color: var(--text-muted); }
.tj-form { display: flex; flex-direction: column; gap: 0.7143rem; }
.tj-form label { display: flex; flex-direction: column; gap: 0.2143rem; font-size: 0.7857rem; color: var(--text-faint); text-transform: uppercase; letter-spacing: .03em; }
.tj-form textarea, .tj-form input, .tj-form select { padding: 0.4286rem 0.5714rem; border-radius: 0.5rem; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; font-size: 0.9643rem; text-transform: none; letter-spacing: 0; resize: vertical; }
.tj-form textarea:focus, .tj-form input:focus { outline: none; border-color: var(--accent); }
.tj-aviso { padding: 1.1429rem; border-radius: 0.7143rem; background: var(--bg-2); color: var(--text-muted); }
@media (pointer: coarse) { .tj-teclas { display: none; } }
@media (max-width: 560px) { .tj { padding: 0.7143rem 0.5714rem 3rem; } .tj-stats { grid-template-columns: repeat(2, 1fr); } .tj-tarjeta { padding: 1rem; } .tj-preg { font-size: 1.0714rem; } }
`;

class Tarjetas {
  constructor(folio) {
    this.folio = folio;
    this.path = null;
    this.mazo = null;
    this.datos = { v: 1, mazos: {}, ajustes: { nuevasDia: 20, aleatorio: true }, hoy: {} };
    this.vistas = new Set();
    this.verTexto = null;
  }
  async cargarDatos() {
    const d = await this.folio.loadData().catch(() => null);
    if (d && typeof d === 'object') this.datos = { ...this.datos, ...d, ajustes: { ...this.datos.ajustes, ...(d.ajustes || {}) } };
  }
  guardarPronto() { clearTimeout(this.t); this.t = setTimeout(() => this.folio.saveData(this.datos).catch((e) => this.folio.ui.notice(`Tarjetas: no se pudo guardar el progreso (${e.message})`)), 600); }
  estados(path = this.path) { return (this.datos.mazos[path] ||= { tarjetas: {} }).tarjetas; }
  infoMazo(path = this.path) { return (this.datos.mazos[path] ||= { tarjetas: {} }); }
  nuevasHoy() {
    const hoy = new Date().toDateString();
    if (this.datos.hoy?.fecha !== hoy) this.datos.hoy = { fecha: hoy, nuevas: {} };
    return this.datos.hoy.nuevas;
  }

  async abrir(path, { vista = true } = {}) {
    let texto;
    try { texto = await this.folio.vault.read(path); } catch (e) { this.folio.ui.notice(`No se pudo leer ${nombreArchivo(path)}: ${e.message}`); return false; }
    const m = mazoDe(texto);
    if (!m) { if (vista) this.folio.ui.notice(`«${nombreArchivo(path)}» no tiene columnas de pregunta y respuesta`, 5000); return false; }
    this.path = path;
    this.mazo = m;
    this.texto = texto;
    this.avisar();
    if (vista) this.folio.openView('estudio');
    return true;
  }

  async recargarSiCambia(path) {
    if (path !== this.path || this.guardando) return;
    let texto;
    try { texto = await this.folio.vault.read(path); } catch { return; }
    if (texto === this.texto) return;
    const m = mazoDe(texto);
    if (!m) return;
    this.mazo = m; this.texto = texto;
    this.avisar();
  }

  avisar() { for (const v of this.vistas) v.alCambiar(); }

  async guardarCSV() {
    const m = this.mazo;
    const texto = m.anki ? textoAnki(m) : escribirCSV(m.filas, m.sep, m.formato);
    this.guardando = true;
    try { await this.folio.vault.write(this.path, texto); this.texto = texto; }
    catch (e) { this.folio.ui.notice(`No se pudo guardar ${nombreArchivo(this.path)}: ${e.message}`, 5000); }
    finally { this.guardando = false; }
    this.mazo = mazoDe(texto) || m;
  }

  mazosDisponibles() {
    return this.folio.vault.textFiles().filter((p) => /\.(csv|tsv)$/i.test(p)).sort((a, b) => a.localeCompare(b, 'es'));
  }
}

function montarVista(el, T, folio) {
  el.classList.add('tj');
  el.tabIndex = -1;
  // Si el CSV cambia (a mano o desde otra pestaña), se repinta el inicio y la lista; nunca una ficha o una sesión en curso.
  const vista = { modo: 'inicio' };
  vista.alCambiar = () => { if (vista.modo === 'inicio' || (vista.modo === 'editar' && vista.ficha == null)) pintar(); };
  T.vistas.add(vista);
  let sesion = null; // estudio
  let test = null;

  const cab = (titulo, volver = true) => `<div class="tj-cab">${volver ? '<button class="tj-volver" data-a="inicio">← Inicio</button>' : ''}<h2>${esc(titulo)}</h2>${volver ? '' : selectorMazo()}</div>`;
  const selectorMazo = () => {
    const l = T.mazosDisponibles();
    if (!l.length) return '';
    const vals = l.includes(T.path) ? l : [T.path, ...l];
    return `<select class="tj-mazo" data-a="mazo" aria-label="Mazo">${vals.map((p) => `<option value="${esc(p)}"${p === T.path ? ' selected' : ''}>${esc(nombreArchivo(p))}</option>`).join('')}</select>`;
  };

  function pintar() {
    if (!T.mazo) {
      const l = T.mazosDisponibles();
      el.innerHTML = `<div class="tj-c">${cab('Tarjetas', false)}<div class="tj-aviso">Abre un .csv con columnas de pregunta y respuesta (por ejemplo Question / Options / Correct answer, o Pregunta / Respuesta).${l.length ? ' Elige uno arriba.' : ''}</div></div>`;
      return;
    }
    const tenia = el.contains(document.activeElement) || document.activeElement === document.body;
    ({ inicio: pintarInicio, estudiar: pintarEstudio, test: pintarTest, editar: pintarEditar })[vista.modo]();
    // Al repintar se pierde el botón pulsado: el foco vuelve a la vista para que sigan funcionando las teclas.
    if (tenia && (!document.activeElement || document.activeElement === document.body) && el.isConnected) el.focus({ preventScroll: true });
  }

  // ---------- Inicio ----------
  function pintarInicio() {
    const m = T.mazo, est = T.estados(), aj = T.datos.ajustes;
    const r = resumen(m.tarjetas, est);
    const hechasHoy = T.nuevasHoy()[T.path] || 0;
    const quedanNuevas = Math.max(0, aj.nuevasDia - hechasHoy);
    const cola = colaEstudio(m.tarjetas, est, { nuevas: quedanNuevas });
    const pct = (n) => (r.total ? (n / r.total) * 100 : 0);
    const ult = T.infoMazo().test;
    el.innerHTML = `<div class="tj-c">
      ${cab(nombreArchivo(T.path), false)}
      <div class="tj-stats">
        <div class="tj-stat nueva"><b>${r.nuevas}</b><span>Nuevas</span></div>
        <div class="tj-stat apr"><b>${r.aprendiendo}</b><span>Aprendiendo</span></div>
        <div class="tj-stat rep"><b>${r.repasar}</b><span>Por repasar hoy</span></div>
        <div class="tj-stat ok"><b>${r.aprendidas}</b><span>Aprendidas</span></div>
      </div>
      <div class="tj-barra" title="Aprendidas y en repaso"><i class="b2" style="width:${pct(r.aprendidas)}%"></i><i style="width:${pct(r.repasar)}%"></i></div>
      <div class="tj-nota">${r.total} tarjetas · ${Math.round(pct(r.aprendidas + r.repasar))} % vistas con éxito${hechasHoy ? ` · hoy ${hechasHoy} nuevas` : ''}</div>
      <div class="tj-botones">
        <button class="tj-btn pri" data-a="estudiar"${cola.length ? '' : ' disabled'}>Estudiar${cola.length ? ` (${cola.length})` : ''}</button>
        ${!cola.length ? '<button class="tj-btn" data-a="extra">Repasar por adelantado</button>' : ''}
        <button class="tj-btn" data-a="test">Test</button>
        <button class="tj-btn" data-a="editar">Editar tarjetas</button>
        <button class="tj-btn" data-a="texto">Ver el CSV como texto</button>
      </div>
      ${!cola.length ? '<div class="tj-nota">¡Al día! No quedan tarjetas para hoy.</div>' : ''}
      <div class="tj-ops">
        <label>Nuevas por día <input type="number" min="0" max="999" data-k="nuevasDia" value="${aj.nuevasDia}"></label>
        <label><input type="checkbox" data-k="aleatorio"${aj.aleatorio ? ' checked' : ''}> Orden aleatorio</label>
      </div>
      ${ult ? `<div class="tj-nota">Último test: ${ult.aciertos}/${ult.total} (${Math.round((ult.aciertos / ult.total) * 100)} %) el ${fechaCorta(ult.fecha)}${ult.falladas?.length ? ` · <button class="tj-link" data-a="test-falladas">Repetir las ${ult.falladas.length} falladas</button>` : ''}</div>` : ''}
      <div><button class="tj-link peligro" data-a="reiniciar">Borrar el progreso de este mazo</button></div>
    </div>`;
  }

  // ---------- Estudiar ----------
  function empezarEstudio(extra = false) {
    const aj = T.datos.ajustes;
    const quedan = Math.max(0, aj.nuevasDia - (T.nuevasHoy()[T.path] || 0));
    const cola = colaEstudio(T.mazo.tarjetas, T.estados(), { nuevas: quedan, aleatorio: aj.aleatorio, extra });
    if (!cola.length) { folio.ui.notice('No hay tarjetas para estudiar ahora'); return; }
    sesion = { cola, total: cola.length, hechas: 0, vista: false, pista: false, notas: { 1: 0, 2: 0, 3: 0, 4: 0 } };
    vista.modo = 'estudiar';
    pintar();
    el.focus();
  }

  function pintarEstudio() {
    const s = sesion;
    const t = s.cola[0];
    if (!t) {
      el.innerHTML = `<div class="tj-c">${cab('Sesión terminada')}<div class="tj-fin"><div class="tj-grande">🎉</div><p>${s.hechas} respuestas: ${s.notas[1]} otra vez · ${s.notas[2]} difícil · ${s.notas[3]} bien · ${s.notas[4]} fácil</p><div class="tj-botones" style="justify-content:center"><button class="tj-btn pri" data-a="inicio">Volver al inicio</button></div></div></div>`;
      return;
    }
    const est = T.estados()[t.id];
    const pend = s.cola.length;
    el.innerHTML = `<div class="tj-c">
      ${cab(nombreArchivo(T.path))}
      <div class="tj-progreso"><span>${s.hechas} hechas</span><div class="tj-barra"><i style="width:${(s.hechas / Math.max(1, s.hechas + pend)) * 100}%"></i></div><span>quedan ${pend}</span></div>
      <div class="tj-tarjeta">
        <div class="tj-preg">${parrafos(t.pregunta)}</div>
        ${t.opciones.length ? `<div class="tj-opciones">${t.opciones.map((o, i) => `<div class="tj-op${s.vista && i === t.indice ? ' bien' : ''}"><b>${LETRAS[i]}</b><span>${esc(o)}</span></div>`).join('')}</div>` : ''}
        ${s.pista && t.pista && !s.vista ? `<div class="tj-pista">💡 ${parrafos(t.pista)}</div>` : ''}
        ${s.vista ? `<div class="tj-resp">${t.indice < 0 || !t.opciones.length ? `<div class="tj-correcta">${parrafos(t.correcta)}</div>` : ''}${t.explicacion ? `<div class="tj-expl">${parrafos(t.explicacion)}</div>` : ''}${t.clave ? `<div class="tj-nota">${parrafos(t.clave)}</div>` : ''}${t.tambien.length ? `<div class="tj-nota">También válido: ${esc(t.tambien.join(' · '))}</div>` : ''}</div>` : ''}
      </div>
      ${s.vista
        ? `<div class="tj-notas">${[[1, 'Otra vez'], [2, 'Difícil'], [3, 'Bien'], [4, 'Fácil']].map(([n, txt]) => `<button class="n${n}" data-nota="${n}">${txt}<small>${textoIntervalo(est, n)}</small></button>`).join('')}</div>
           <div class="tj-teclas">Teclas: 1 Otra vez · 2 Difícil · 3 Bien · 4 Fácil</div>`
        : `<div class="tj-acc"><button class="tj-btn pri" data-a="mostrar">Mostrar respuesta</button>${t.pista && !s.pista ? '<button class="tj-btn" data-a="pista">Pista</button>' : ''}</div>
           <div class="tj-teclas">Espacio o Intro: mostrar · H: pista · E: editar esta tarjeta · Esc: inicio</div>`}
    </div>`;
  }

  function calificarActual(nota) {
    const s = sesion, t = s.cola.shift();
    if (!t) return;
    const est = T.estados();
    const nueva = !est[t.id];
    est[t.id] = calificar(est[t.id], nota);
    if (nueva) { const n = T.nuevasHoy(); n[T.path] = (n[T.path] || 0) + 1; }
    s.hechas++; s.notas[nota]++;
    if (nota === 1) s.cola.splice(Math.min(s.cola.length, 3), 0, t); // vuelve dentro de un rato
    s.vista = false; s.pista = false;
    T.guardarPronto();
    pintar();
  }

  // ---------- Test ----------
  function prepararTest(soloFalladas = false) {
    const aj = T.datos.ajustes;
    test = { fase: 'config', cuantas: aj.testCuantas || 'todas', barajarP: aj.testBarajarP !== false, barajarO: aj.testBarajarO !== false, soloFalladas };
    vista.modo = 'test';
    if (soloFalladas) return empezarTest();
    pintar();
  }

  function empezarTest() {
    const aj = T.datos.ajustes;
    aj.testCuantas = test.cuantas; aj.testBarajarP = test.barajarP; aj.testBarajarO = test.barajarO;
    T.guardarPronto();
    let l = T.mazo.tarjetas;
    if (test.soloFalladas) { const f = new Set(T.infoMazo().test?.falladas || []); l = l.filter((t) => f.has(t.id)); }
    if (test.barajarP) l = barajar(l);
    if (test.cuantas !== 'todas') l = l.slice(0, Number(test.cuantas));
    if (!l.length) { folio.ui.notice('No hay preguntas para el test'); vista.modo = 'inicio'; pintar(); return; }
    test.preguntas = l.map((t) => {
      const orden = t.opciones.map((_, i) => i);
      return { t, orden: test.barajarO ? barajar(orden) : orden };
    });
    test.i = 0; test.aciertos = 0; test.falladas = []; test.respuesta = null; test.pista = false; test.fase = 'pregunta';
    pintar();
    el.focus();
  }

  function pintarTest() {
    if (test.fase === 'config') {
      el.innerHTML = `<div class="tj-c">${cab(`Test · ${nombreArchivo(T.path)}`)}
        <div class="tj-tarjeta"><div class="tj-ops" style="flex-direction:column;align-items:flex-start">
          <label>Preguntas <select data-t="cuantas">${['todas', 10, 20, 30, 50].map((n) => `<option value="${n}"${String(test.cuantas) === String(n) ? ' selected' : ''}>${n === 'todas' ? `Todas (${T.mazo.tarjetas.length})` : n}</option>`).join('')}</select></label>
          <label><input type="checkbox" data-t="barajarP"${test.barajarP ? ' checked' : ''}> Barajar las preguntas</label>
          <label><input type="checkbox" data-t="barajarO"${test.barajarO ? ' checked' : ''}> Barajar las opciones</label>
        </div><div class="tj-botones"><button class="tj-btn pri" data-a="empezar-test">Empezar</button></div></div></div>`;
      return;
    }
    if (test.fase === 'fin') {
      const n = test.preguntas.length, pct = Math.round((test.aciertos / n) * 100);
      el.innerHTML = `<div class="tj-c">${cab('Resultado del test')}
        <div class="tj-fin"><div class="tj-grande">${test.aciertos}/${n}</div><p>${pct} % de aciertos${pct >= 90 ? ' 🎉' : pct >= 50 ? ' 👍' : ''}</p>
          <div class="tj-botones" style="justify-content:center">${test.falladas.length ? '<button class="tj-btn pri" data-a="test-falladas">Repetir las falladas</button>' : ''}<button class="tj-btn" data-a="test">Otro test</button><button class="tj-btn" data-a="inicio">Inicio</button></div></div>
        ${test.falladas.length ? `<h3 style="margin:0.5714rem 0 0">Falladas</h3><div class="tj-falladas">${test.falladas.map((id) => { const t = T.mazo.tarjetas.find((x) => x.id === id); return t ? `<div>${esc(t.pregunta)}<small>✓ ${esc(t.indice >= 0 ? t.opciones[t.indice] : t.correcta)}</small></div>` : ''; }).join('')}</div>` : ''}
      </div>`;
      return;
    }
    const { t, orden } = test.preguntas[test.i];
    const r = test.respuesta;
    const n = test.preguntas.length;
    const opciones = t.opciones.length ? orden.map((oi, k) => {
      let cls = '';
      if (r) { if (oi === t.indice) cls = ' bien'; else if (r.elegida === oi) cls = ' mal'; }
      return `<button class="tj-op${cls}" data-op="${oi}"${r ? ' disabled' : ''}><b>${LETRAS[k]}</b><span>${esc(t.opciones[oi])}</span></button>`;
    }).join('') : '';
    el.innerHTML = `<div class="tj-c">
      ${cab(`Test · ${nombreArchivo(T.path)}`)}
      <div class="tj-progreso"><span>${test.i + 1}/${n}</span><div class="tj-barra"><i style="width:${((test.i + (r ? 1 : 0)) / n) * 100}%"></i></div><span>✓ ${test.aciertos} · ✗ ${test.falladas.length}</span></div>
      <div class="tj-tarjeta">
        <div class="tj-preg">${parrafos(t.pregunta)}</div>
        ${t.opciones.length ? `<div class="tj-opciones">${opciones}</div>` : `<div class="tj-escribir"><input class="tj-in" placeholder="Escribe la respuesta…" value="${esc(r?.escrita || '')}"${r ? ' disabled' : ''} aria-label="Respuesta"><button class="tj-btn" data-a="comprobar"${r ? ' disabled' : ''}>Comprobar</button></div>`}
        ${test.pista && t.pista && !r ? `<div class="tj-pista">💡 ${parrafos(t.pista)}</div>` : ''}
        ${r ? `<div class="tj-resp"><div class="${r.ok ? 'tj-correcta' : ''}" style="${r.ok ? '' : 'color:var(--danger);font-weight:600'}">${r.ok ? '✓ Correcto' : `✗ La respuesta correcta es: ${esc(t.indice >= 0 ? t.opciones[t.indice] : t.correcta)}`}</div>${t.explicacion ? `<div class="tj-expl">${parrafos(t.explicacion)}</div>` : ''}${t.clave ? `<div class="tj-nota">${parrafos(t.clave)}</div>` : ''}</div>` : ''}
      </div>
      <div class="tj-acc">${r ? `<button class="tj-btn pri" data-a="siguiente">${test.i + 1 < n ? 'Siguiente' : 'Ver resultado'}</button>` : (t.pista && !test.pista ? '<button class="tj-btn" data-a="pista-test">Pista</button>' : '<span></span>')}<span class="tj-teclas">${t.opciones.length ? `1–${t.opciones.length} o A–${LETRAS[t.opciones.length - 1]}: responder · ` : ''}H: pista · Intro: siguiente · Esc: inicio</span></div>
    </div>`;
    if (!t.opciones.length && !r) setTimeout(() => el.querySelector('.tj-in')?.focus(), 0);
  }

  function responder(elegida, escrita) {
    const { t } = test.preguntas[test.i];
    if (test.respuesta) return;
    const ok = t.opciones.length && t.indice >= 0 ? elegida === t.indice : respuestaValida(t, escrita ?? (elegida != null ? t.opciones[elegida] : ''));
    test.respuesta = { elegida, escrita, ok };
    if (ok) test.aciertos++; else test.falladas.push(t.id);
    pintar();
  }

  function siguienteTest() {
    test.i++; test.respuesta = null; test.pista = false;
    if (test.i >= test.preguntas.length) {
      test.fase = 'fin';
      T.infoMazo().test = { fecha: Date.now(), aciertos: test.aciertos, total: test.preguntas.length, falladas: test.falladas };
      T.guardarPronto();
    }
    pintar();
  }

  // ---------- Editar ----------
  function pintarEditar() {
    if (vista.ficha != null) return pintarFicha();
    const q = normal(vista.q || '');
    const l = T.mazo.tarjetas.filter((t) => !q || normal(`${t.pregunta} ${t.correcta} ${t.opciones.join(' ')}`).includes(q));
    const est = T.estados();
    el.innerHTML = `<div class="tj-c">
      ${cab(`Editar · ${nombreArchivo(T.path)}`)}
      <div class="tj-botones"><button class="tj-btn pri" data-a="nueva">+ Nueva tarjeta</button><button class="tj-btn" data-a="texto">Ver el CSV como texto</button></div>
      <input class="tj-buscar" type="search" placeholder="Buscar en las tarjetas…" value="${esc(vista.q || '')}" aria-label="Buscar en las tarjetas">
      <div class="tj-lista">${l.map((t) => `<button class="tj-item" data-fila="${t.fila}"><span>${t.fila}</span><em>${esc(t.pregunta)}</em>${est[t.id] ? `<small>${est[t.id].r ? `cada ${est[t.id].i} d` : 'aprendiendo'}</small>` : '<small>nueva</small>'}</button>`).join('') || '<div class="tj-nota">Sin resultados.</div>'}</div>
    </div>`;
  }

  function pintarFicha() {
    const m = T.mazo, f = m.filas[vista.ficha];
    if (!f) { vista.ficha = null; return pintarEditar(); }
    const col = m.col;
    const campo = (k) => {
      if (col[k] == null) return '';
      const v = String(f[col[k]] ?? '');
      if (k === 'opciones') return `<label>${NOMBRES_CAMPO[k]}<textarea data-c="${col[k]}" data-k="opciones" rows="5">${esc(partirOpciones(v).join('\n'))}</textarea></label>`;
      if (k === 'correcta' && col.opciones != null) {
        const ops = partirOpciones(f[col.opciones]);
        const dentro = ops.some((o) => normal(o) === normal(v));
        return `<label>${NOMBRES_CAMPO[k]}<select data-c="${col[k]}">${!dentro ? `<option value="${esc(v)}" selected>${esc(v || '(elige una)')}</option>` : ''}${ops.map((o) => `<option value="${esc(o)}"${normal(o) === normal(v) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
      }
      const largo = ['pregunta', 'explicacion', 'clave', 'pista', 'correcta'].includes(k);
      return `<label>${NOMBRES_CAMPO[k]}${largo ? `<textarea data-c="${col[k]}" rows="${k === 'pregunta' || k === 'explicacion' ? 3 : 2}">${esc(v)}</textarea>` : `<input data-c="${col[k]}" value="${esc(v)}">`}</label>`;
    };
    const conocidas = new Set(Object.values(col));
    const otras = m.filas[0].map((c, i) => (conocidas.has(i) ? '' : `<label>${esc(c)}<textarea data-c="${i}" rows="2">${esc(f[i] ?? '')}</textarea></label>`)).join('');
    el.innerHTML = `<div class="tj-c">
      <div class="tj-cab"><button class="tj-volver" data-a="lista">← Tarjetas</button><h2>Tarjeta ${vista.ficha}</h2></div>
      <div class="tj-form">${['pregunta', 'opciones', 'correcta', 'explicacion', 'pista', 'clave', 'tambien', 'tipo'].map(campo).join('')}${otras}</div>
      <div class="tj-botones"><button class="tj-btn" data-a="duplicar">Duplicar</button><button class="tj-btn" data-a="borrar" style="color:var(--danger)">Borrar</button></div>
      <div class="tj-nota">Los cambios se guardan solos en el CSV.</div>
    </div>`;
  }

  let tGuardar;
  const guardarPronto = () => { clearTimeout(tGuardar); tGuardar = setTimeout(() => T.guardarCSV(), 600); };

  // ---------- Eventos ----------
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (b.dataset.nota) return calificarActual(Number(b.dataset.nota));
    if (b.dataset.op != null) return responder(Number(b.dataset.op));
    if (b.dataset.fila) { vista.ficha = Number(b.dataset.fila); pintar(); setTimeout(() => el.querySelector('.tj-form textarea')?.focus(), 0); return; }
    if (a === 'inicio') { vista.modo = 'inicio'; vista.ficha = null; pintar(); el.focus(); }
    else if (a === 'estudiar') empezarEstudio();
    else if (a === 'extra') empezarEstudio(true);
    else if (a === 'mostrar') { sesion.vista = true; pintar(); }
    else if (a === 'pista') { sesion.pista = true; pintar(); }
    else if (a === 'test') prepararTest();
    else if (a === 'test-falladas') prepararTest(true);
    else if (a === 'empezar-test') empezarTest();
    else if (a === 'pista-test') { test.pista = true; pintar(); }
    else if (a === 'comprobar') responder(null, el.querySelector('.tj-in')?.value || '');
    else if (a === 'siguiente') siguienteTest();
    else if (a === 'editar') { vista.modo = 'editar'; vista.ficha = null; pintar(); }
    else if (a === 'lista') { clearTimeout(tGuardar); await T.guardarCSV(); vista.ficha = null; pintar(); }
    else if (a === 'texto') { T.verTexto = T.path; folio.vault.open(T.path); }
    else if (a === 'nueva') {
      const m = T.mazo;
      const f = m.filas[0].map(() => '');
      if (m.col.tipo != null) f[m.col.tipo] = 'Multiple choice';
      m.filas.push(f);
      vista.ficha = m.filas.length - 1;
      pintar();
      setTimeout(() => el.querySelector('.tj-form textarea')?.focus(), 0);
    } else if (a === 'duplicar') {
      const m = T.mazo;
      m.filas.splice(vista.ficha + 1, 0, [...m.filas[vista.ficha]]);
      vista.ficha++;
      await T.guardarCSV();
      pintar();
      folio.ui.notice('Tarjeta duplicada (cambia la pregunta: es lo que la distingue)');
    } else if (a === 'borrar') {
      if (!(await folio.ui.confirm('¿Borrar esta tarjeta del CSV?', { aceptar: 'Borrar', peligro: true }))) return;
      T.mazo.filas.splice(vista.ficha, 1);
      vista.ficha = null;
      await T.guardarCSV();
      pintar();
    } else if (a === 'reiniciar') {
      if (!(await folio.ui.confirm(`¿Borrar el progreso de «${nombreArchivo(T.path)}»? Las tarjetas no cambian.`, { aceptar: 'Borrar progreso', peligro: true }))) return;
      delete T.datos.mazos[T.path];
      T.guardarPronto();
      pintar();
    }
  });
  el.addEventListener('change', async (e) => {
    const x = e.target;
    if (x.dataset.a === 'mazo') { await T.abrir(x.value, { vista: false }); vista.modo = 'inicio'; pintar(); return; }
    if (x.dataset.k === 'nuevasDia') { T.datos.ajustes.nuevasDia = Math.max(0, Number(x.value) || 0); T.guardarPronto(); pintar(); }
    if (x.dataset.k === 'aleatorio') { T.datos.ajustes.aleatorio = x.checked; T.guardarPronto(); }
    if (x.dataset.t) { test[x.dataset.t] = x.type === 'checkbox' ? x.checked : x.value; }
    if (x.dataset.c != null && x.tagName === 'SELECT') { T.mazo.filas[vista.ficha][Number(x.dataset.c)] = x.value; guardarPronto(); }
  });
  el.addEventListener('input', (e) => {
    const x = e.target;
    if (x.classList.contains('tj-buscar')) { vista.q = x.value; const pos = x.selectionStart; pintar(); const n = el.querySelector('.tj-buscar'); n.focus(); n.setSelectionRange(pos, pos); return; }
    if (x.dataset.c == null || vista.ficha == null) return;
    const m = T.mazo;
    const c = Number(x.dataset.c);
    m.filas[vista.ficha][c] = x.dataset.k === 'opciones' ? unirOpciones(partirOpciones(x.value)) : x.value;
    if (x.dataset.k === 'opciones' && m.col.correcta != null) {
      // Al cambiar las opciones, la lista de la respuesta correcta se pone al día (sin perder el foco).
      const sel = el.querySelector(`select[data-c="${m.col.correcta}"]`);
      if (sel) {
        const v = m.filas[vista.ficha][m.col.correcta];
        const ops = partirOpciones(x.value);
        sel.innerHTML = `${!ops.some((o) => normal(o) === normal(v)) ? `<option value="${esc(v)}" selected>${esc(v || '(elige una)')}</option>` : ''}${ops.map((o) => `<option value="${esc(o)}"${normal(o) === normal(v) ? ' selected' : ''}>${esc(o)}</option>`).join('')}`;
      }
    }
    guardarPronto();
  });
  el.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const enCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    const k = e.key;
    if (k === 'Escape' && vista.modo !== 'inicio') {
      e.preventDefault();
      if (vista.modo === 'editar' && vista.ficha != null) { clearTimeout(tGuardar); T.guardarCSV(); vista.ficha = null; }
      else { vista.modo = 'inicio'; }
      pintar(); el.focus();
      return;
    }
    if (vista.modo === 'estudiar' && sesion?.cola.length && !enCampo) {
      if (!sesion.vista && (k === ' ' || k === 'Enter')) { e.preventDefault(); sesion.vista = true; pintar(); }
      else if (sesion.vista && /^[1-4]$/.test(k)) { e.preventDefault(); calificarActual(Number(k)); }
      else if (k.toLowerCase() === 'h' && !sesion.vista) { e.preventDefault(); sesion.pista = true; pintar(); }
      else if (k.toLowerCase() === 'e') { e.preventDefault(); vista.modo = 'editar'; vista.ficha = sesion.cola[0].fila; pintar(); }
      return;
    }
    if (vista.modo === 'test' && test?.fase === 'pregunta') {
      const { t, orden } = test.preguntas[test.i];
      if (test.respuesta && k === 'Enter') { e.preventDefault(); siguienteTest(); return; }
      if (enCampo) { if (k === 'Enter' && e.target.classList.contains('tj-in')) { e.preventDefault(); responder(null, e.target.value); } return; }
      if (!test.respuesta && t.opciones.length) {
        let pos = -1;
        if (/^[1-8]$/.test(k)) pos = Number(k) - 1;
        else if (/^[a-h]$/i.test(k) && k.toLowerCase() !== 'h') pos = k.toLowerCase().charCodeAt(0) - 97;
        if (pos >= 0 && pos < orden.length) { e.preventDefault(); responder(orden[pos]); return; }
      }
      if (k.toLowerCase() === 'h' && !test.respuesta) { e.preventDefault(); test.pista = true; pintar(); }
    }
  });

  pintar();
  return {
    destruir() { T.vistas.delete(vista); clearTimeout(tGuardar); },
    mostrar() { if (vista.modo === 'inicio') pintar(); },
    foco() { el.focus(); },
  };
}

export default {
  async onload(folio) {
    const estilo = document.createElement('style');
    estilo.textContent = CSS;
    document.head.appendChild(estilo);
    folio.register(() => estilo.remove());
    const T = new Tarjetas(folio);
    await T.cargarDatos();
    window.__tarjetasFolio = T;

    folio.addView({ id: 'estudio', title: 'Tarjetas', render: (el) => montarVista(el, T, folio) });
    folio.addCommand({ id: 'abrir', name: 'Abrir un mazo…', run: async () => {
      const l = T.mazosDisponibles();
      if (!l.length) { folio.ui.notice('No hay archivos .csv en la bóveda'); return; }
      const p = await folio.ui.suggest(l, { placeholder: 'Mazo de tarjetas (.csv)…', label: (x) => x.replace(/^ext:/, '') });
      if (p) T.abrir(p);
    } });
    folio.addCommand({ id: 'estudiar', name: 'Estudiar el mazo actual', run: () => { if (T.path) folio.openView('estudio'); else folio.ui.notice('Abre antes un .csv de tarjetas'); } });
    folio.addCommand({ id: 'texto', name: 'Ver el CSV como texto', run: () => { if (T.path) { T.verTexto = T.path; folio.vault.open(T.path); } } });

    // Al abrir a propósito un .csv con columnas de pregunta y respuesta, se muestra la vista de tarjetas.
    folio.on('file-open', (p, info) => {
      if (!p || !/\.(csv|tsv)$/i.test(p) || !info?.abierta) return;
      if (T.verTexto === p) { T.verTexto = null; return; }
      T.abrir(p, { vista: false }).then((ok) => { if (ok) setTimeout(() => folio.openView('estudio'), 0); });
    });
    folio.on('editor-change', (p) => { if (p && p === T.path) { clearTimeout(T.tCambio); T.tCambio = setTimeout(() => T.recargarSiCambia(p), 800); } });
    folio.on('modify', (p) => T.recargarSiCambia(p));
    folio.on('rename', (de, a) => {
      if (T.datos.mazos[de]) { T.datos.mazos[a] = T.datos.mazos[de]; delete T.datos.mazos[de]; T.guardarPronto(); }
      if (T.path === de) { T.path = a; T.avisar(); }
    });
  },
};
