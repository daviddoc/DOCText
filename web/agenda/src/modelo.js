import C from './agenda-core.js';

// Consultas sobre el documento ya leído (las mismas reglas que el calendario del plugin de Acode).
export const hoy = () => C.todayISO();
export const covers = (it, d) => it.date && it.date <= d && (it.end || it.date) >= d;
export const isPeriod = (it) => it.kind === 'evento' && it.end && !it.start && !it.endTime;
const plain = (t) => String(t || '').replace(/==/g, '').replace(/\s+/g, ' ').trim();
export const byTime = (a, b) => ((a.start || '') < (b.start || '') ? -1 : (a.start || '') > (b.start || '') ? 1 : 0);
export const byDate = (a, b) => ((a.date || '9') < (b.date || '9') ? -1 : (a.date || '9') > (b.date || '9') ? 1 : byTime(a, b));
export const shortCode = (c) => c.replace(/^#[-━]/, '').replace(/[·\-━_]+$/, '') || c;
export const centroDe = (c) => (/^#-([^·\-]+)/.exec(c) || [])[1] || null;

// Un periodo escrito bajo cada uno de sus días sale una sola vez por día.
const clavePer = (p) => [C.fold(plain(p.text)), p.projects.join(' '), p.persons.join(' '), p.end].join('|');
export function unicosPer(list, d) {
  const g = new Map();
  for (const p of list) { const k = clavePer(p); if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
  const out = [];
  for (const copias of g.values()) {
    if (copias.length === 1) { out.push(copias[0]); continue; }
    const inicio = copias.reduce((m, p) => (p.date < m ? p.date : m), copias[0].date);
    const elegida = d ? copias.filter((p) => p.date <= d).sort((a, b) => (a.date < b.date ? 1 : -1))[0] || copias[0] : copias.find((p) => p.date === inicio);
    out.push(Object.assign(Object.create(elegida), { inicio }));
  }
  return out;
}

// Lo de un día: periodos, eventos (sin hora primero) y tareas (las atrasadas se ven en hoy).
export function dayItems(d, all, T = hoy()) {
  const evs = all.filter((i) => i.kind === 'evento' && covers(i, d));
  const pend = (i) => (d === T ? i.date && i.date <= T : d > T && i.date === d);
  const tasks = all.filter((i) => i.kind !== 'evento' && i.kind !== 'espera' && ((!i.done && pend(i)) || (i.done && i.doneDate === d)));
  return {
    per: unicosPer(evs.filter(isPeriod), d),
    ev: evs.filter((i) => !isPeriod(i)).sort((a, b) => (a.start ? 1 : 0) - (b.start ? 1 : 0) || byTime(a, b)),
    tasks: tasks.sort(byTime),
  };
}

// Las listas de la vista Tareas.
export function listas(doc, T = hoy()) {
  const open = doc.items.filter((i) => !i.done && i.kind !== 'evento');
  const cats = C.catsDe(doc.yaml);
  const enCat = (i) => i.kind === 'tarea' && i.cat && cats.some((c) => C.fold(c) === C.fold(i.cat));
  return {
    hoy: open.filter((i) => i.kind !== 'espera' && i.date && i.date <= T).sort(byDate),
    proximas: open.filter((i) => i.kind === 'tarea' && !enCat(i) && i.date && i.date > T).sort(byDate),
    sinFecha: open.filter((i) => i.kind === 'tarea' && !enCat(i) && !i.date),
    espera: open.filter((i) => i.kind === 'espera').sort(byDate),
    difusion: open.filter((i) => i.kind === 'difusion' && (!i.date || i.date > T)),
    cats: cats.map((c) => ({ nombre: c, items: open.filter((i) => enCat(i) && C.fold(i.cat) === C.fold(c) && !(i.date && i.date <= T)) })),
  };
}

export const atrasada = (it, T = hoy()) => !it.done && it.kind !== 'evento' && it.date && it.date < T;

// Personas del YAML: lista plana (los roles con sus personas o una lista simple).
// Personas de personas.md (perfil de DOCA MarkDocs, API 1.8): se suman a las del YAML de la agenda.
let personasPerfil = [];
export function setPersonasPerfil(l) { personasPerfil = Array.isArray(l) ? l.map(String).filter(Boolean) : []; }

export function personasDe(doc, { soloAgenda = false } = {}) {
  const p = doc.yaml.data.personas;
  const out = [];
  const add = (x) => { const n = String(x || '').trim(); if (n && !out.includes(n)) out.push(n); };
  if (Array.isArray(p)) p.forEach(add);
  else if (p && typeof p === 'object') Object.values(p).forEach((l) => (Array.isArray(l) ? l.forEach(add) : null));
  const roles = new Set(doc.yaml.roles || []);
  const propias = out.filter((x) => !roles.has(x));
  if (soloAgenda) return propias;
  const vistas = new Set(propias.map((x) => x.toLowerCase()));
  return [...propias, ...personasPerfil.filter((x) => !vistas.has(x.toLowerCase()))];
}
export const proyectosDe = (doc) => (Array.isArray(doc.yaml.data.proyectos) ? doc.yaml.data.proyectos.map(String) : []);

// Búsqueda: palabras (sin tildes), #proyecto y @persona. Todas deben aparecer.
export function coincide(it, q) {
  const toks = C.fold(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return true;
  const hay = C.fold([it.text, ...it.projects, ...it.persons.map((p) => `@${p}`), it.date || '', (it.notes || []).join(' ')].join(' '));
  return toks.every((t) => hay.includes(t.replace(/^#/, '')));
}

export const fechaRel = (d, T = hoy()) => {
  const n = C.diffDays(T, d);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  if (n > 1 && n < 7) return cap(C.DIAS[C.dow(d)]);
  return C.fechaCorta ? C.fechaCorta(d, T) : d;
};
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// «para hoy», «para mañana», «al lunes», «al 21 dic» (para los avisos).
export function aFecha(d, T = hoy()) {
  const n = C.diffDays(T, d);
  if (n === 0) return 'para hoy';
  if (n === 1) return 'para mañana';
  if (n > 1 && n < 7) return `al ${C.DIAS[C.dow(d)]}`;
  const [, m, dd] = C.parts(d);
  return `al ${dd} ${C.MESES_C[m - 1]}${d.slice(0, 4) !== T.slice(0, 4) ? ` ${d.slice(0, 4)}` : ''}`;
}

// Líneas del calendario que la agenda no entiende bien (lo mismo que avisa el plugin de Acode):
// una hora mal escrita que se queda en el texto, un «|» fuera de sitio o un periodo que acaba antes de empezar.
export function dudosa(it) {
  if (it.kind !== 'evento') return null;
  const t = it.text || '';
  if (it.end && it.date && it.end < it.date) return 'El periodo acaba antes de empezar.';
  if (/^\d{1,2}[:·h]\d{2}(\s|[-–·]|$)/.test(t)) return 'La hora no se ha entendido: ha quedado en el texto.';
  if (/^\d{1,2}\.\d{2}\s*[-–]\s*\d{1,2}\.\d{2}(\s|$)/.test(t)) return 'La hora no se ha entendido: ha quedado en el texto.';
  if (/^[-–]\s*\d{1,2}[:.h]\d{2}(\s|$)/.test(t)) return 'La hora de fin no se ha entendido (¿espacios alrededor del guion?).';
  const m = /^(.*?)\s\|(\s|$)/.exec(t);
  if (m && (/(^|\s)[#@]\S/.test(m[1]) || /^[\s\d:.\-–·h]+$/.test(m[1]))) return 'El «|» está fuera de sitio: lo de delante no se ha leído como etiquetas.';
  return null;
}

// Cuentas atrás: cualquier línea (tarea, evento…, hecha o no) con la etiqueta #countdown en cualquier parte de la línea y un periodo «inicio--fin» (los dos son necesarios).
export const ETIQUETA_CUENTA = /(^|\s)#countdown(?=\s|$)/i;
export const tieneCuenta = (it) => ETIQUETA_CUENTA.test(it.text || '');
export function cuentasAtras(doc) {
  if (!doc) return [];
  return doc.items.filter((it) => tieneCuenta(it) && it.date && it.end && it.end > it.date)
    .map((it) => ({ id: String(it.ln), ln: it.ln, text: textoCuenta(it), start: it.date, end: it.end }));
}

// Lo que se ve en el panel: la línea sin fecha ni hora ni la etiqueta #countdown, o sea «#-PROYECTO @persona | texto».
export function textoCuenta(it) {
  const cuerpo = plain(it.text).replace(/(^|\s)#countdown(?=\s|$)/gi, ' ').replace(/\s{2,}/g, ' ').replace(/^\|\s*/, '').trim();
  const cabeza = [...(it.projects || []), ...(it.persons || [])].join(' ');
  return cabeza ? (cuerpo ? `${cabeza} | ${cuerpo}` : cabeza) : cuerpo;
}
