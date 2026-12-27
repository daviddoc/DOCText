// Las notas de una versión (Markdown de CHANGELOG.md) a HTML sencillo: títulos, listas, párrafos, negrita y código.
// Se escapa todo el HTML: el texto viene de GitHub.
const escapar = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const enLinea = (s) => s.split(/(`[^`]+`)/).map((t) => (/^`[^`]+`$/.test(t)
  ? `<code>${escapar(t.slice(1, -1))}</code>`
  : escapar(t.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'))).join('');

export function notasHtml(md) {
  const out = [];
  let lista = false;
  let parrafo = [];
  const soltar = () => { if (parrafo.length) { out.push(`<p>${enLinea(parrafo.join(' '))}</p>`); parrafo = []; } };
  const cerrar = () => { if (lista) { out.push('</ul>'); lista = false; } };
  for (const linea of String(md || '').replace(/\r/g, '').split('\n')) {
    const titulo = /^#{1,6}\s+(.+)/.exec(linea);
    const punto = /^\s*[-*]\s+(.+)/.exec(linea);
    if (titulo) { soltar(); cerrar(); out.push(`<h4>${enLinea(titulo[1])}</h4>`); }
    else if (punto) { soltar(); if (!lista) { out.push('<ul>'); lista = true; } out.push(`<li>${enLinea(punto[1])}</li>`); }
    else if (!linea.trim()) { soltar(); cerrar(); }
    else parrafo.push(linea.trim());
  }
  soltar(); cerrar();
  return out.join('');
}

export const fechaLarga = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }); };
export const megas = (bytes) => `${(bytes / 1e6).toFixed(1).replace('.', ',')} MB`;
