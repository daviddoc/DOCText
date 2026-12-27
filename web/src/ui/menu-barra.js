import { syntaxTree } from '@codemirror/language';
import { EditorSelection } from '@codemirror/state';
import { startCompletion } from '@codemirror/autocomplete';
import { settings } from '../core/settings.js';
import { setHeading, toggleLinePrefix, insertTable, insertWikilink, insertTag } from './editing.js';
import { pedirLlamada } from './extras-md.js';
import { formatoFecha } from './esquema.js';
import { expandirSnippet } from '../core/perfil-formato.js';

// Menú «/»: bloques y elementos que se insertan escribiendo «/» y unas letras (como en Notion).
//  · Al principio de una línea (con sangría) se abre con solo «/» y ofrece bloques y elementos.
//  · En medio de una línea hay que escribir al menos una letra tras «/», y solo ofrece elementos de línea.
//  · No se abre en código, tablas, cabecera YAML, enlaces ni direcciones web.
//  · Esc deja la «/» tal cual.

const NODOS_NO = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'CodeMark', 'CodeInfo', 'URL', 'Autolink', 'Image', 'HTMLBlock', 'HTMLTag', 'CommentBlock', 'Comment']);

// ¿La posición `pos` está en una cabecera YAML (--- … ---) al principio del documento?
export function enYaml(state, pos) {
  const doc = state.doc;
  if (doc.lines < 2 || doc.line(1).text.trim() !== '---') return false;
  const n = doc.lineAt(pos).number;
  if (n === 1) return true;
  for (let i = 2; i <= doc.lines; i++) {
    const t = doc.line(i).text.trim();
    if (t === '---' || t === '...') return n <= i;
  }
  return false;
}

/**
 * Contexto de la «/» que se está escribiendo justo antes de `pos`, o null si aquí no toca.
 * { desde (posición de la «/»), q (lo escrito tras ella), inicio (solo sangría delante), vineta (solo una viñeta delante) }
 */
export function contextoBarra(state, pos, explicito = false) {
  const linea = state.doc.lineAt(pos);
  const antes = linea.text.slice(0, pos - linea.from);
  const m = /(^|\s)\/([\p{L}\p{N}]*)$/u.exec(antes);
  if (!m) return null;
  const q = m[2];
  const previo = antes.slice(0, antes.length - q.length - 1); // lo que hay delante de la «/»
  const inicio = /^\s*$/.test(previo);
  const vineta = /^\s*[-*+]\s+$/.test(previo);
  if (!q && !explicito && !inicio) return null; // en medio de una línea hace falta una letra
  if (/^\s*\|/.test(linea.text)) return null; // tabla
  if (enYaml(state, pos)) return null;
  // Enlaces: «[[nota/…», «](destino/…», «[texto](url /…»
  if (previo.lastIndexOf('[[') > previo.lastIndexOf(']]')) return null;
  if (previo.lastIndexOf('](') > previo.lastIndexOf(')')) return null;
  // Código y otros nodos donde escribir «/» es normal
  let nodo = syntaxTree(state).resolveInner(Math.max(0, pos - q.length - 1), 1);
  for (let n = nodo; n; n = n.parent) if (NODOS_NO.has(n.name)) return null;
  if (/^\s*(?:`{3,}|~{3,})/.test(linea.text)) return null; // línea de apertura de un bloque de código
  return { desde: pos - q.length - 1, q, inicio, vineta };
}

const plano = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Coincidencia estricta (sin tolerancia de letras sueltas, para que «/usr» o «/etc» no abran un menú de resultados raros):
// 3 = el nombre empieza así, 2 = una palabra del nombre o de sus sinónimos empieza así, 1 = lo contiene, -1 = no encaja.
export function puntuar(q, e) {
  const n = plano(q);
  if (!n) return 1;
  const label = plano(e.label);
  if (label.startsWith(n)) return 3;
  if (`${label} ${plano(e.claves || '')}`.split(/[^a-z0-9]+/).some((w) => w.startsWith(n))) return 2;
  return label.includes(n) ? 1 : -1;
}

const hora = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Elementos del menú. `donde`: 'inicio' (solo al principio de una línea), 'vineta' (también tras «- »), 'linea' (en cualquier sitio).
// `ejecutar(view, app)` se llama cuando ya se ha quitado la «/» y lo escrito tras ella.
function elementos(app) {
  const B = { name: 'Bloques', rank: 0 };
  const E = { name: 'Insertar', rank: 1 };
  const P = { name: 'Bloques de plugins', rank: 3 };
  const lista = [
    { id: 'h1', label: 'Encabezado 1', detail: '#', claves: 'titulo h1 encabezado', section: B, donde: 'inicio', ejecutar: (v) => setHeading(1)(v) },
    { id: 'h2', label: 'Encabezado 2', detail: '##', claves: 'titulo h2 encabezado', section: B, donde: 'inicio', ejecutar: (v) => setHeading(2)(v) },
    { id: 'h3', label: 'Encabezado 3', detail: '###', claves: 'titulo h3 encabezado', section: B, donde: 'inicio', ejecutar: (v) => setHeading(3)(v) },
    { id: 'tarea', label: 'Tarea', detail: '- [ ]', claves: 'casilla pendiente todo checkbox', section: B, donde: 'vineta', ejecutar: (v) => insertarPrefijo(v, '- [ ] ') },
    { id: 'lista', label: 'Lista con viñetas', detail: '-', claves: 'vinetas bullet', section: B, donde: 'inicio', ejecutar: (v) => toggleLinePrefix('bullet')(v) },
    { id: 'numerada', label: 'Lista numerada', detail: '1.', claves: 'numeros ordenada', section: B, donde: 'inicio', ejecutar: (v) => toggleLinePrefix('number')(v) },
    { id: 'cita', label: 'Cita', detail: '>', claves: 'quote bloque', section: B, donde: 'inicio', ejecutar: (v) => toggleLinePrefix('quote')(v) },
    { id: 'llamada', label: 'Llamada…', detail: '[!aviso]', claves: 'callout nota aviso info', section: B, donde: 'inicio', ejecutar: (v) => pedirLlamada(v, startCompletion) },
    { id: 'tabla', label: 'Tabla', detail: '| a | b |', claves: 'columnas filas', section: B, donde: 'inicio', ejecutar: (v) => insertTable(v) },
    { id: 'codigo', label: 'Bloque de código', detail: '```', claves: 'code programacion', section: B, donde: 'inicio', ejecutar: (v) => insertarBloque(v, '') },
    { id: 'separador', label: 'Separador', detail: '---', claves: 'linea horizontal regla', section: B, donde: 'inicio', ejecutar: (v) => insertarSeparador(v) },
    { id: 'fecha', label: 'Fecha de hoy', detail: formatoFecha(new Date()), claves: 'hoy dia', section: E, donde: 'linea', ejecutar: (v) => insertarTexto(v, formatoFecha(new Date())) },
    { id: 'fecha-otra', label: 'Otra fecha…', detail: '@', claves: 'mañana lunes calendario', section: E, donde: 'linea', ejecutar: (v) => insertarTexto(v, '@', true) },
    { id: 'hora', label: 'Hora actual', detail: hora(), claves: 'reloj', section: E, donde: 'linea', ejecutar: (v) => insertarTexto(v, hora()) },
    { id: 'enlace', label: 'Enlace a una nota', detail: '[[ ]]', claves: 'wikilink nota link', section: E, donde: 'linea', ejecutar: (v) => insertWikilink(v) },
    { id: 'etiqueta', label: 'Etiqueta', detail: '#', claves: 'tag', section: E, donde: 'linea', ejecutar: (v) => insertTag(v) },
    { id: 'adjunto', label: 'Adjuntar archivo…', detail: 'imagen, audio, PDF', claves: 'imagen foto audio video pdf', section: E, donde: 'linea', ejecutar: () => app.elegirAdjuntos() },
  ];
  // Snippets del perfil (.doctext/snippets.md): se buscan por su nombre y se insertan donde estaba la «/».
  const S = { name: 'Snippets', rank: 2 };
  for (const [i, sn] of (app.perfil?.snippets || []).entries()) {
    const linea = sn.texto.split('\n').find((l) => l.trim()) || '';
    lista.push({ id: `snippet:${i}`, label: sn.nombre, detail: linea.length > 40 ? `${linea.slice(0, 40)}…` : linea, claves: '', section: S, donde: 'linea', ejecutar: (v) => insertarSnippet(v, sn.texto) });
  }
  // Bloques que ofrecen los plugins («```contador:280», etc.)
  const vistos = new Set();
  for (const b of app.plugins?.registros('bloques') || []) {
    if (!b.plantilla || vistos.has(b.lang)) continue;
    vistos.add(b.lang);
    const texto = typeof b.plantilla === 'function' ? String(b.plantilla()) : String(b.plantilla);
    lista.push({ id: `bloque:${b.lang}`, label: b.descripcion || b.lang, detail: `\`\`\`${texto}`, claves: b.lang, section: P, donde: 'inicio', ejecutar: (v) => insertarBloque(v, texto) });
  }
  return lista;
}

// ---------- Acciones (la «/» y lo escrito ya se han quitado) ----------

function insertarTexto(view, texto, pedirMas = false) {
  const p = view.state.selection.main.head;
  view.dispatch({ changes: { from: p, insert: texto }, selection: EditorSelection.cursor(p + texto.length), userEvent: 'input.complete' });
  view.focus();
  if (pedirMas) startCompletion(view);
}

// Inserta un snippet. «{{cursor}}» marca dónde queda el cursor.
function insertarSnippet(view, texto0) {
  const texto = expandirSnippet(texto0);
  const p = view.state.selection.main.head;
  const marca = texto.indexOf('{{cursor}}');
  const limpio = texto.replace('{{cursor}}', '');
  view.dispatch({ changes: { from: p, insert: limpio }, selection: EditorSelection.cursor(p + (marca >= 0 ? marca : limpio.length)), scrollIntoView: true, userEvent: 'input.complete' });
  view.focus();
}

// Convierte la línea en «- [ ] » (quitando una viñeta que hubiera).
function insertarPrefijo(view, prefijo) {
  const l = view.state.doc.lineAt(view.state.selection.main.head);
  const m = /^(\s*)(?:[-*+]\s+)?/.exec(l.text);
  view.dispatch({ changes: { from: l.from, to: l.from + m[0].length, insert: m[1] + prefijo }, selection: EditorSelection.cursor(l.from + m[1].length + prefijo.length), userEvent: 'input.complete' });
  view.focus();
}

function insertarBloque(view, texto) {
  const l = view.state.doc.lineAt(view.state.selection.main.head);
  const sangria = /^\s*/.exec(l.text)[0];
  const abre = `${sangria}\`\`\`${texto}\n`;
  const resto = l.text.trim() ? l.text.slice(sangria.length) : '';
  view.dispatch({
    changes: { from: l.from, to: l.to, insert: `${abre}${sangria}${resto}\n${sangria}\`\`\`` },
    selection: EditorSelection.cursor(l.from + abre.length + sangria.length + resto.length),
    userEvent: 'input.complete',
  });
  view.focus();
}

function insertarSeparador(view) {
  const l = view.state.doc.lineAt(view.state.selection.main.head);
  const sangria = /^\s*/.exec(l.text)[0];
  const sig = l.number < view.state.doc.lines;
  view.dispatch({
    changes: { from: l.from, to: l.to, insert: `${sangria}---${sig ? '' : '\n'}` },
    selection: EditorSelection.cursor(sig ? l.to : l.from + sangria.length + 4),
    userEvent: 'input.complete',
  });
  view.focus();
}

// ---------- Fuente de autocompletado ----------

export function barraSource(app) {
  return (context) => {
    if (settings.get('menuBarra', true) === false) return null;
    if (app.esPlano?.(app.current?.doc)) return null;
    const ctx = contextoBarra(context.state, context.pos, context.explicit);
    if (!ctx) return null;
    const { q, inicio, vineta } = ctx;
    const puntuadas = elementos(app)
      .filter((e) => e.donde === 'linea' || (e.donde === 'inicio' && inicio) || (e.donde === 'vineta' && (inicio || vineta)))
      .map((e) => ({ e, s: puntuar(q, e) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s);
    // Con algo escrito, la sección con la mejor coincidencia va primero («/act» → el snippet «Acta» antes que «Hora actual»).
    const secciones = new Map();
    for (const { e, s } of puntuadas) {
      const sec = secciones.get(e.section) || { name: e.section.name, rank: e.section.rank, mejor: -1 };
      sec.mejor = Math.max(sec.mejor, s);
      secciones.set(e.section, sec);
    }
    if (q) for (const sec of secciones.values()) sec.rank = (3 - sec.mejor) * 10 + sec.rank;
    const opciones = puntuadas
      .map(({ e }) => ({
        label: e.label,
        detail: e.detail,
        type: 'bloque-barra',
        section: secciones.get(e.section),
        apply: (view, _c, from, to) => {
          view.dispatch({ changes: { from, to, insert: '' }, selection: EditorSelection.cursor(from), userEvent: 'input.complete' });
          e.ejecutar(view, app);
        },
      }));
    if (!opciones.length) return null;
    return { from: ctx.desde, options: opciones, filter: false };
  };
}

// Botón de la barra móvil y comando: escribe «/» (con un espacio delante si hace falta) y abre el menú.
export function pedirBarra(view) {
  const p = view.state.selection.main.head;
  const l = view.state.doc.lineAt(p);
  const antes = l.text.slice(0, p - l.from);
  const insert = antes && !/\s$/.test(antes) ? ' /' : '/';
  view.dispatch({ changes: { from: p, insert }, selection: EditorSelection.cursor(p + insert.length) });
  view.focus();
  startCompletion(view);
}
