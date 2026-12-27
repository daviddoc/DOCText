// Resaltado de sintaxis para los archivos de texto que no son Markdown (según la extensión).
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';
import { python } from '@codemirror/lang-python';
import { StreamLanguage, HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Tag, tags as t } from '@lezer/highlight';
import { extension } from '../core/paths.js';

// ---------- CSV / TSV: cada columna de un color (como «Rainbow CSV»), la cabecera en negrita ----------
const COLUMNAS = 6;
const tagsColumna = Array.from({ length: COLUMNAS }, () => Tag.define());
const tagCabecera = Tag.define();

// Separador más frecuente fuera de comillas en la primera línea: coma, punto y coma o tabulador.
export function detectarSeparador(linea) {
  const n = { ',': 0, ';': 0, '\t': 0 };
  let comillas = false;
  for (const c of linea) {
    if (c === '"') comillas = !comillas;
    else if (!comillas && c in n) n[c]++;
  }
  const [mejor, cuantos] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return cuantos ? mejor : ',';
}

const csvParser = {
  name: 'csv',
  startState: () => ({ linea: -1, col: 0, sep: null, comillas: false }),
  copyState: (s) => ({ ...s }),
  blankLine(s) { if (!s.comillas) { s.linea++; s.col = 0; } },
  token(stream, s) {
    if (stream.sol() && !s.comillas) {
      s.linea++;
      s.col = 0;
      if (s.sep == null) s.sep = detectarSeparador(stream.string);
    }
    const nombre = () => `col${s.col % COLUMNAS}${s.linea === 0 ? ' cabecera' : ''}`;
    const cerrarComillas = () => {
      while (!stream.eol()) {
        const c = stream.next();
        if (c === '"') { if (stream.peek() === '"') stream.next(); else { s.comillas = false; return; } }
      }
    };
    if (s.comillas) { cerrarComillas(); return nombre(); }
    if (stream.peek() === s.sep) { stream.next(); s.col++; return 'sep'; }
    if (stream.peek() === '"') { stream.next(); s.comillas = true; cerrarComillas(); }
    while (!stream.eol() && stream.peek() !== s.sep) stream.next();
    return nombre();
  },
  tokenTable: {
    ...Object.fromEntries(tagsColumna.map((tag, i) => [`col${i}`, tag])),
    cabecera: tagCabecera,
    sep: t.separator,
  },
};
export const csvLanguage = StreamLanguage.define(csvParser);

// Colores del código, a partir de los del tema (claro u oscuro). Las palabras clave, textos y comentarios
// ya tienen color en el estilo del editor.
const mezcla = (a, pct, b = 'var(--text)') => `color-mix(in srgb, ${a} ${pct}%, ${b})`;
const coloresColumna = ['#3b82f6', '#d9480f', '#2f9e44', '#9c36b5', '#c2255c', '#0c8599'];
const resaltadoCodigo = syntaxHighlighting(HighlightStyle.define([
  { tag: [t.tagName, t.heading], color: 'var(--accent)' },
  { tag: [t.attributeName, t.propertyName], color: mezcla('var(--accent)', 55) },
  { tag: t.attributeValue, color: 'var(--code)' },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.color], color: mezcla('var(--code)', 55, '#d9480f') },
  { tag: [t.typeName, t.className, t.namespace, t.function(t.variableName), t.function(t.propertyName), t.macroName], color: mezcla('var(--accent)', 60, 'var(--code)') },
  { tag: [t.angleBracket, t.bracket, t.separator, t.punctuation, t.derefOperator], color: 'var(--text-muted)' },
  { tag: [t.self, t.special(t.variableName), t.labelName], color: mezcla('var(--accent)', 70, 'var(--text-muted)') },
  { tag: [t.regexp, t.escape, t.character], color: mezcla('var(--code)', 70, '#c2255c') },
  { tag: t.invalid, textDecoration: 'underline wavy', textDecorationColor: '#e03131' },
  ...tagsColumna.map((tag, i) => ({ tag, color: mezcla(coloresColumna[i], 72) })),
  { tag: tagCabecera, fontWeight: '700' },
]));
// Extensión de idioma para el nombre de archivo, o [] si no hay resaltado para él.
// Los colores del código van con el idioma: así no cambian el aspecto del Markdown.
export function lenguajePara(nombre) {
  const l = idioma(nombre);
  return l ? [l, resaltadoCodigo] : [];
}

function idioma(nombre) {
  switch (extension(nombre || '')) {
    case 'html': case 'htm': return html();
    case 'xml': case 'svg': return xml();
    case 'css': return css();
    case 'json': case 'jsonc': case 'json5': return json();
    case 'csv': case 'tsv': return csvLanguage;
    case 'yaml': case 'yml': return yaml();
    case 'py': return python();
    default: return null;
  }
}

