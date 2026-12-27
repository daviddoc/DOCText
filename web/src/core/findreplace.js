import { settings } from './settings.js';

// Motor de buscar y reemplazar (sin DOM): lo usan el panel de la nota y el reemplazo global.

// Opciones compartidas por todos los paneles de búsqueda; se recuerdan entre sesiones.
export const opciones = { caso: false, palabra: false, regex: false, ...settings.get('buscarOpciones', {}) };
export const guardarOpciones = () => settings.set('buscarOpciones', { caso: opciones.caso, palabra: opciones.palabra, regex: opciones.regex });

const PAL = '[\\p{L}\\p{N}_]';
const ESCAPAR = /[.*+?^${}()|[\]\\]/g;

// Crea la expresión regular. Devuelve { re } o { error } o {} si la consulta está vacía.
export function construirRegex({ q, caso = false, palabra = false, regex = false }) {
  if (!q) return {};
  let src = regex ? q : q.replace(ESCAPAR, '\\$&');
  if (palabra) src = `(?<!${PAL})(?:${src})(?!${PAL})`;
  const flags = `gm${caso ? '' : 'i'}`;
  try { return { re: new RegExp(src, `${flags}u`) }; } catch (e1) {
    // Algunas expresiones «sueltas» (p. ej. \- fuera de una clase) no valen con el modo Unicode.
    if (regex && !palabra) { try { return { re: new RegExp(src, flags) }; } catch { /* error real */ } }
    return { error: e1.message.replace(/^Invalid regular expression: /, '') };
  }
}

// Todas las coincidencias de `re` en `texto` (incluidas las de longitud 0, p. ej. «^»).
export function buscarTodo(texto, re, { limite = 20000 } = {}) {
  const out = [];
  re.lastIndex = 0;
  let m;
  while (out.length < limite && (m = re.exec(texto))) {
    out.push({ from: m.index, to: m.index + m[0].length, m });
    if (m[0].length === 0) re.lastIndex = m.index + (texto.codePointAt(m.index) > 0xffff ? 2 : 1);
  }
  return out;
}

// Texto de sustitución. En modo regex: $1…$99, $&, $<nombre>, $$, \n, \t y \\.
export function expandir(repl, m, regex) {
  if (!regex) return repl;
  return repl.replace(/\\([nt\\])|\$(\$|&|\d{1,2}|<[^>]+>)/g, (t, esc, d) => {
    if (esc) return esc === 'n' ? '\n' : esc === 't' ? '\t' : '\\';
    if (d === '$') return '$';
    if (d === '&') return m[0];
    if (d[0] === '<') return m.groups?.[d.slice(1, -1)] ?? '';
    return m[Number(d)] ?? '';
  });
}

// Aplica cambios {from,to,insert} (ordenados, sin solaparse) a un texto.
export function aplicarCambios(texto, cambios) {
  let out = '', pos = 0;
  for (const c of cambios) { out += texto.slice(pos, c.from) + c.insert; pos = c.to; }
  return out + texto.slice(pos);
}

// Línea (desde 0) de cada posición: precalcula dónde empieza cada línea.
export function indiceDeLineas(texto) {
  const starts = [0];
  for (let i = texto.indexOf('\n'); i >= 0; i = texto.indexOf('\n', i + 1)) starts.push(i + 1);
  return {
    starts,
    de(pos) { let a = 0, b = starts.length - 1; while (a < b) { const mid = (a + b + 1) >> 1; if (starts[mid] <= pos) a = mid; else b = mid - 1; } return a; },
    texto(n) { const fin = n + 1 < starts.length ? starts[n + 1] - 1 : texto.length; return texto.slice(starts[n], fin); },
  };
}
