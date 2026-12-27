// Órdenes de texto puras (sin editor): unir, ordenar, quitar líneas en blanco, comillas y limpieza de texto copiado de PDF.

const ES = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

// Marca de lista o tarea al principio de la línea («- », «* », «1. », «- [ ] », «> »…): se respeta al comparar.
const MARCA = /^(\s*(?:>\s*)*(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)?)/;

// ---------- Unir ----------
// Todas las líneas en una (las vacías se saltan).
export function unirLineas(texto) {
  const ls = texto.split('\n');
  return ls.map((l, i) => (i ? l.trim() : l.replace(/\s+$/, ''))).filter((l, i) => i === 0 || l).join(' ');
}

// Cada párrafo en una sola línea, manteniendo la línea en blanco que los separa.
export function unirParrafos(texto) {
  return bloques(texto).map((b) => (b.vacio ? b.lineas.join('\n') : unirLineas(b.lineas.join('\n')))).join('\n');
}

export function quitarLineasEnBlanco(texto) {
  return texto.split('\n').filter((l) => l.trim()).join('\n');
}

// Trozos de líneas no vacías separados por líneas vacías.
function bloques(texto) {
  const out = [];
  for (const l of texto.split('\n')) {
    const vacio = !l.trim();
    const ult = out[out.length - 1];
    if (ult && ult.vacio === vacio) ult.lineas.push(l);
    else out.push({ vacio, lineas: [l] });
  }
  return out;
}

// ---------- Ordenar ----------
// Fecha al principio de la línea (tras la marca de lista): 2026-11-15, 15/11/2026, 15/11 (año actual). Devuelve AAAAMMDD o null.
export function fechaInicial(linea, anio = new Date().getFullYear()) {
  const resto = linea.slice(linea.match(MARCA)[1].length);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(resto);
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?(?![\d/])/.exec(resto);
  if (m) { let y = m[3] ? +m[3] : anio; if (y < 100) y += 2000; return valida(y, +m[2], +m[1]); }
  return null;
}
const valida = (y, mo, d) => (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? y * 10000 + mo * 100 + d : null);

// Elementos: una línea más las que van debajo con más sangría (subtareas, continuaciones), que viajan con ella.
function elementos(lineas) {
  const sangria = (l) => l.match(/^\s*/)[0].replace(/\t/g, '    ').length;
  const base = Math.min(...lineas.map(sangria));
  const out = [];
  for (const l of lineas) {
    if (out.length && sangria(l) > base) out[out.length - 1].push(l);
    else out.push([l]);
  }
  return out;
}

// modo: 'az' | 'za' | 'fecha' | 'fecha-desc'. Se ordena cada bloque por separado (las líneas en blanco hacen de frontera).
// Por fecha, las líneas sin fecha quedan al final, en el orden en que estaban. El orden es estable.
export function ordenarLineas(texto, modo = 'az') {
  return bloques(texto).map((b) => {
    if (b.vacio) return b.lineas.join('\n');
    const els = elementos(b.lineas).map((e, i) => ({ e, i, clave: e[0].slice(e[0].match(MARCA)[1].length).trim(), f: fechaInicial(e[0]) }));
    let orden;
    if (modo === 'fecha' || modo === 'fecha-desc') {
      const s = modo === 'fecha' ? 1 : -1;
      orden = [...els].sort((x, y) => (x.f == null) - (y.f == null) || (x.f != null && y.f != null ? (x.f - y.f) * s : 0) || x.i - y.i);
    } else {
      const s = modo === 'za' ? -1 : 1;
      orden = [...els].sort((x, y) => ES.compare(x.clave, y.clave) * s || x.i - y.i);
    }
    return orden.map((x) => x.e.join('\n')).join('\n');
  }).join('\n');
}

// ---------- Comillas ----------
// Partes que no se tocan: código (bloques y en línea), el YAML inicial, enlaces [[…]] y direcciones (…).
function porTramos(texto, fn) {
  const yaml = /^---\n[\s\S]*?\n---(?=\n|$)/.exec(texto);
  const inicio = yaml ? yaml[0] : '';
  const cuerpo = texto.slice(inicio.length);
  const re = /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n\1[^\n]*|$)|`[^`\n]+`|\[\[[^\]\n]*\]\]|\]\([^)\n]*\)|<[^>\n]+>|https?:\/\/\S+/gm;
  let out = '', ult = 0, m;
  while ((m = re.exec(cuerpo))) {
    out += fn(cuerpo.slice(ult, m.index)) + m[0];
    ult = m.index + m[0].length;
  }
  return inicio + out + fn(cuerpo.slice(ult));
}

// a: '«»' (españolas) o '""' (rectas). Convierte las parejas "…", “…” y «…» de cada línea.
export function normalizarComillas(texto, a = '«»') {
  const [ab, ce] = a === '«»' ? ['«', '»'] : ['"', '"'];
  return porTramos(texto, (t) => t
    .replace(/“([^”\n]*)”/g, `${ab}$1${ce}`)
    .replace(/«([^»\n]*)»/g, `${ab}$1${ce}`)
    .replace(/(^|[\s(\[¿¡—–-])"([^"\n]+?)"(?=$|[\s.,;:!?)\]…—–-])/gm, `$1${ab}$2${ce}`));
}

// ---------- Texto copiado de un PDF ----------
// ¿Parece texto de un PDF? Palabras partidas con guion a final de línea, o varias líneas seguidas cortadas a mitad de frase.
export function pareceDePDF(texto) {
  const ls = texto.split('\n').map((l) => l.trimEnd());
  if (ls.length < 3) return false;
  if (/[\p{Ll}]{2,}-\n\s*\p{Ll}/u.test(texto)) return true;
  if (/^\s*(?:[-*+]\s|\d+[.)]\s|#|\||>|```)/m.test(texto) && ls.filter((l) => /^\s*(?:[-*+]\s|\d+[.)]\s|#|\|)/.test(l)).length > ls.length / 3) return false; // Markdown de verdad
  let cortadas = 0, llenas = 0;
  for (let i = 0; i < ls.length - 1; i++) {
    if (!ls[i].trim() || !ls[i + 1].trim()) continue;
    llenas++;
    if (!/[.?!:;…»")\]]$/.test(ls[i]) && /^\s*\p{Ll}/u.test(ls[i + 1])) cortadas++;
  }
  return llenas >= 2 && cortadas / llenas >= 0.5;
}

const LIGADURAS = { 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬀ': 'ff', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' };
const MARCA_BLOQUE = /^\s*(?:[-*+•▪◦]\s|\d+[.)]\s|[a-z][.)]\s|#{1,6}\s|>|\||```)/;

// Devuelve { texto, dudas }. dudas: [{ id, palabra, conGuion, sinGuion, unir }], las uniones con guion que pueden ser
// palabras compuestas («teórico-práctico»). `decisiones` (id → true = unir sin guion) cambia lo que se hace con ellas.
export function limpiarPDF(original, { quitarPaginas = true, decisiones = {} } = {}) {
  let t = original.replace(/\r\n?/g, '\n').replace(/[   ]/g, ' ').replace(/[ﬁﬂﬀﬃﬄﬅﬆ]/g, (c) => LIGADURAS[c]).replace(/­/g, '');
  let ls = t.split('\n').map((l) => l.replace(/[ \t]+$/, ''));
  if (quitarPaginas) ls = ls.filter((l) => !/^\s*(?:[-–—]\s*)?\d{1,4}(?:\s*[-–—])?\s*$/.test(l));
  const largos = ls.filter((l) => l.trim()).map((l) => l.length).sort((a, b) => a - b);
  const tipico = largos.length ? largos[Math.floor(largos.length * 0.75)] : 80;
  const dudas = [];
  const compuestas = new Set((t.match(/\p{L}+-\p{L}+/gu) || []).map((w) => w.toLowerCase()));
  let out = ls[0] ?? '';
  for (let i = 1; i < ls.length; i++) {
    const a = ls[i - 1], b = ls[i];
    if (!a.trim() || !b.trim()) { out += '\n' + b; continue; }
    if (MARCA_BLOQUE.test(b)) { out += '\n' + b; continue; }
    const bt = b.trim();
    const guion = /(\p{L}+)-$/u.exec(a);
    if (guion && /^\p{L}/u.test(bt)) {
      const despues = /^\p{L}+/u.exec(bt)[0];
      const conGuion = `${guion[1]}-${despues}`;
      const dudosa = /^\p{Lu}/u.test(bt) || compuestas.has(conGuion.toLowerCase());
      let unir = !/^\p{Lu}/u.test(bt); // con mayúscula detrás, lo normal es que el guion sea de verdad
      if (dudosa) {
        const id = `g${dudas.length}`;
        if (id in decisiones) unir = !!decisiones[id];
        dudas.push({ id, conGuion, sinGuion: guion[1] + despues, unir });
      }
      out = out.slice(0, -1) + (unir ? '' : '-') + bt;
      continue;
    }
    // Fin de párrafo: la línea acaba la frase, es claramente más corta que las demás y la siguiente empieza en mayúscula.
    const finFrase = /[.?!:…»")]$/.test(a);
    const corta = a.length < tipico * 0.8;
    if (finFrase && corta && /^[\p{Lu}¿¡«"“(\d]/u.test(bt)) { out += '\n\n' + b; continue; }
    out += ' ' + bt;
  }
  out = out
    .replace(/([^\s]) {2,}/g, '$1 ')
    .replace(/ +([,.;:!?)\]»…])/g, '$1')
    .replace(/([(¿¡«\[]) +/g, '$1')
    .replace(/\n{3,}/g, '\n\n');
  return { texto: out, dudas };
}
