import { sinCodigo } from './indexer.js';
import { basename, dirname, isAdjunto, join, normalize, stem } from './paths.js';

// Enlaces de una nota con su posición exacta (solo la parte del destino), fuera del código.
//   [[destino#encabezado|alias]] → kind 'wiki'      [texto](ruta.md#ancla) → kind 'md'
export function findLinks(texto) {
  const limpio = sinCodigo(texto);
  const out = [];
  for (const m of limpio.matchAll(/!?\[\[([^\]\n]+?)\]\]/g)) {
    const inicio = m.index + m[0].indexOf('[[') + 2;
    const dentro = m[1];
    const corte = dentro.search(/[|#]/);
    const parte = corte < 0 ? dentro : dentro.slice(0, corte);
    const target = parte.trim();
    const crudo = dentro.split('|')[0].trim(); // con «#…»: el nombre de la nota puede llevar «#»
    if (!target && !crudo.slice(1).trim()) continue;
    const from = inicio + (dentro.length - dentro.trimStart().length);
    out.push({ kind: 'wiki', from, to: from + target.length, target, crudo });
  }
  for (const m of limpio.matchAll(/!?\[[^\]\n]*\]\(([^)\s]+?\.(?:md|markdown|png|jpe?g|gif|svg|webp|bmp|avif|ico|mp3|wav|m4a|og[ga]|flac|aac|opus|mp4|webm|ogv|mov|mkv|m4v|pdf))(?:#[^)]*)?\)/gi)) {
    if (/^[a-z]+:/i.test(m[1])) continue;
    const from = m.index + m[0].indexOf('](') + 2;
    let target;
    try { target = decodeURIComponent(m[1]); } catch { target = m[1]; }
    out.push({ kind: 'md', from, to: from + m[1].length, target });
  }
  return out;
}

// Ruta relativa de una carpeta a un archivo: ("A/B", "A/C/x.md") → "../C/x.md"
function relativa(desde, hasta) {
  const a = desde ? desde.split('/') : [];
  const b = hasta.split('/');
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return [...Array(a.length - i).fill('..'), ...b.slice(i)].join('/');
}

const sinExt = (p) => p.replace(/\.(md|markdown)$/i, '');

// Calcula qué enlaces hay que cambiar cuando unas notas se mueven o renombran.
// `movidos`: Map rutaVieja → rutaNueva. Se llama ANTES de renombrar (los enlaces se resuelven con
// los nombres viejos). Devuelve Map rutaDeLaNota → { text, changes: [{ from, to, insert }] }.
export function planLinkUpdates(index, vault, movidos) {
  const despues = vault.files.map((f) => movidos.get(f) ?? f);
  const cuenta = new Map();
  for (const f of despues) { const n = normalize(stem(f)); cuenta.set(n, (cuenta.get(n) || 0) + 1); }
  const nombreUnico = (p) => cuenta.get(normalize(stem(p))) === 1;
  const cuentaAdj = new Map();
  for (const a of vault.attachments) { const n = normalize(basename(movidos.get(a) ?? a)); cuentaAdj.set(n, (cuentaAdj.get(n) || 0) + 1); }
  const adjUnico = (p) => cuentaAdj.get(normalize(basename(p))) === 1;

  const plan = new Map();
  for (const [ruta, nota] of index.notes) {
    const changes = [];
    for (const l of findLinks(nota.text)) {
      let destino = l.kind === 'md' ? l.target.replace(/^\.\//, '') : l.target;
      if (l.kind === 'wiki' && l.crudo && l.crudo !== l.target && vault.partirEnlace) {
        const p = vault.partirEnlace(l.crudo, ruta);
        if (p.ruta) { destino = p.archivo; l.to = l.from + p.archivo.length; }
      }
      const viejo = vault.resolveAny(destino, ruta);
      if (!viejo || !movidos.has(viejo)) continue;
      const nuevo = movidos.get(viejo);
      let texto;
      if (l.kind === 'wiki' && isAdjunto(nuevo)) {
        // Los adjuntos se enlazan con su extensión: por nombre si es único y, si no (o si el enlace ya llevaba ruta), por ruta.
        texto = destino.includes('/') || !adjUnico(nuevo) ? nuevo : basename(nuevo);
      } else if (l.kind === 'wiki') {
        // Se respeta el estilo: por ruta si lo era (o si el nombre deja de ser único), si no por nombre.
        texto = destino.includes('/') || !nombreUnico(nuevo) ? sinExt(nuevo) : stem(nuevo);
        if (/\.(md|markdown)$/i.test(destino)) texto += nuevo.slice(sinExt(nuevo).length);
      } else {
        const rutaNota = movidos.get(ruta) ?? ruta;
        const eraRelativa = normalize(sinExt(join(dirname(ruta), destino))) === normalize(sinExt(viejo)) && dirname(ruta) !== '';
        texto = (eraRelativa ? relativa(dirname(rutaNota), nuevo) : nuevo).replace(/ /g, '%20');
      }
      if (texto !== nota.text.slice(l.from, l.to)) changes.push({ from: l.from, to: l.to, insert: texto });
    }
    if (changes.length) plan.set(ruta, { text: nota.text, changes });
  }
  return plan;
}

// Aplica cambios (posiciones sobre el texto original) a un texto.
export function applyChanges(texto, changes) {
  let out = texto;
  for (const c of [...changes].sort((a, b) => b.from - a.from)) out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  return out;
}
