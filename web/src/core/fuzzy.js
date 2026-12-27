// Búsqueda difusa «a medida que escribes»: las letras de la consulta deben aparecer en orden en el texto, no seguidas.
// Sin mayúsculas ni acentos. Varias palabras: cada una debe coincidir. Devuelve null si no coincide, o
// { puntos, indices } (más puntos = mejor; indices = posiciones del texto original para resaltar).

const base = (c) => { const n = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return n.length ? [...n][0] : c.toLowerCase(); };
const esLetra = (c) => /[\p{L}\p{N}]/u.test(c);

function una(q, cs, t) { // cs: el texto como lista de caracteres (un emoji cuenta como uno); t: lo mismo sin mayúsculas ni acentos
  if (!q.length) return { puntos: 0, indices: [] };
  let mejor = null;
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== q[0]) continue;
    const idx = [i];
    let j = i + 1;
    for (let k = 1; k < q.length; k++) {
      while (j < t.length && t[j] !== q[k]) j++;
      if (j >= t.length) { idx.length = 0; break; }
      idx.push(j++);
    }
    if (!idx.length) break; // si desde este inicio no cabe, desde uno posterior tampoco
    let p = 0;
    for (let k = 0; k < idx.length; k++) {
      const pos = idx[k];
      if (k > 0 && pos === idx[k - 1] + 1) p += 12;                      // seguidas
      else if (k > 0) p -= Math.min(6, pos - idx[k - 1] - 1);            // hueco
      if (pos === 0 || !esLetra(cs[pos - 1])) p += 9;                 // empieza palabra
    }
    p += 10 - Math.min(10, idx[0] / 2);                                  // cuanto antes, mejor
    if (idx.length === q.length && idx[idx.length - 1] - idx[0] === q.length - 1) p += 25; // subcadena exacta
    if (!mejor || p > mejor.puntos) mejor = { puntos: p, indices: idx };
  }
  return mejor;
}

export function fuzzy(consulta, texto) {
  const palabras = String(consulta).split(/\s+/).filter(Boolean);
  if (!palabras.length) return { puntos: 0, indices: [] };
  const cs = [...texto]; // por caracteres, no por unidades UTF-16: así un emoji («📄 CONVOCATORIA») no descarta la búsqueda
  const t = cs.map(base);
  let puntos = 0;
  const indices = new Set();
  for (const w of palabras) {
    const r = una([...w].map(base), cs, t);
    if (!r) return null;
    puntos += r.puntos;
    r.indices.forEach((i) => indices.add(i));
  }
  return { puntos, indices: [...indices].sort((a, b) => a - b) };
}

// Texto HTML escapado con las letras que coinciden dentro de <mark>.
export function resaltar(texto, indices) {
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  if (!indices?.length) return esc(texto);
  const set = new Set(indices);
  let out = '', dentro = false;
  [...texto].forEach((c, i) => {
    const m = set.has(i);
    if (m && !dentro) out += '<mark>';
    if (!m && dentro) out += '</mark>';
    dentro = m;
    out += esc(c);
  });
  return out + (dentro ? '</mark>' : '');
}
