import { parseNote } from './indexer.js';

// Sección de un encabezado: desde su línea hasta justo antes del siguiente encabezado del mismo nivel o superior
// (así incluye sus subencabezados). `linea` (desde 0) puede ser la del encabezado o cualquiera de su contenido.
// Devuelve { from, to, titulo, nivel, lineas } con posiciones del texto, o null si no hay encabezado antes.
export function rangoSeccion(texto, linea) {
  const hs = parseNote(texto).headings;
  let i = -1;
  for (let k = 0; k < hs.length; k++) { if (hs[k].line <= linea) i = k; else break; }
  if (i < 0) return null;
  const h = hs[i];
  let fin = null;
  for (let k = i + 1; k < hs.length; k++) if (hs[k].level <= h.level) { fin = hs[k].line; break; }
  const inicios = [0];
  for (let p = texto.indexOf('\n'); p >= 0; p = texto.indexOf('\n', p + 1)) inicios.push(p + 1);
  const from = inicios[h.line];
  const to = fin === null ? texto.length : inicios[fin];
  return { from, to, titulo: h.text, nivel: h.level, lineas: texto.slice(from, to).replace(/\n$/, '').split('\n').length };
}
