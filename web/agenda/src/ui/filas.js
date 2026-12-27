import C from '../agenda-core.js';
import { shortCode, atrasada, fechaRel, hoy, isPeriod, dudosa } from '../modelo.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Texto de una fila: ==resaltado==, #TIPO con su color del YAML, enlaces y @personas escritas dentro.
export function textoHTML(t, tipos = {}) {
  let h = esc(t || '');
  h = h.replace(/==([^=]+?)==/g, '<mark>$1</mark>');
  h = h.replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener" class="ag-url">${u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42)}${u.length > 52 ? '…' : ''}</a>`);
  h = h.replace(/(^|\s)#([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9_-]*)/g, (m, sp, tipo) => {
    const col = tipos[tipo];
    return `${sp}<span class="ag-tipo"${col ? ` style="--c:${esc(col)}"` : ''}>${tipo}</span>`;
  });
  return h;
}

const ICO = {
  sub: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 12h10M9 17h10M5 12v5"/></svg>',
  nota: '<svg viewBox="0 0 24 24"><path d="M6 4h9l4 4v12H6z"/><path d="M14 4v5h5"/></svg>',
};

// Una fila (tarea, evento o periodo). opts: { fecha: enseñar la fecha, dia: el día en que se pinta }
export function filaHTML(it, ctx, opts = {}) {
  const T = ctx.T || hoy();
  const per = isPeriod(it);
  const k = it.done ? 'hecha' : per ? 'periodo' : it.kind;
  const clases = ['ag-row', `k-${k}`];
  if (atrasada(it, T)) clases.push('vencida');
  if (ctx.sel?.has(it.id)) clases.push('sel');
  if (ctx.foco === it.id) clases.push('foco');
  const rara = dudosa(it);
  if (rara) clases.push('dudosa');
  let hora = '';
  if (it.start) hora = `${it.start}${it.endTime ? `<small>${it.endTime}</small>` : ''}`;
  else if (per) hora = '<span class="ag-per-i">━</span>';
  let meta = '';
  if (opts.fecha && it.date) meta += `<span class="ag-fecha${atrasada(it, T) ? ' mal' : ''}">${esc(fechaRel(it.date, T))}</span>`;
  if (per) meta += `<span class="ag-fecha">hasta ${esc(C.fechaCorta ? C.fechaCorta(it.end, T) : it.end)}</span>`;
  if (it.kind === 'espera' && it.date) {
    const n = C.diffDays(it.date, T);
    if (n > 0) meta += `<span class="ag-fecha${n >= (ctx.aviso || 7) ? ' mal' : ''}">hace ${n} ${n === 1 ? 'día' : 'días'}</span>`;
  }
  for (const p of it.projects) meta += `<span class="ag-pro" title="${esc(p)}">${esc(shortCode(p))}</span>`;
  for (const p of it.persons) meta += `<span class="ag-per">@${esc(p)}</span>`;
  const subs = (it.notes || []).filter((n) => /^\s*[-*+]\s+\[[ xX]\]/.test(n));
  if (subs.length) meta += `<span class="ag-subs">${ICO.sub}${subs.filter((n) => /\[[xX]\]/.test(n)).length}/${subs.length}</span>`;
  else if ((it.notes || []).some((n) => n.trim())) meta += `<span class="ag-subs">${ICO.nota}</span>`;
  const arrastrable = ctx.arrastrar && !it.done && !per;
  return `<div class="${clases.join(' ')}" data-id="${it.id}"${arrastrable ? ' data-drag="1"' : ''}${rara ? ` title="${esc(rara)}"` : ''} tabindex="-1">
    <span class="ag-hora">${hora}</span>
    <div class="ag-cuerpo"><div class="ag-txt">${textoHTML(it.text, ctx.tipos) || '<i class="ag-vacio">(sin asunto)</i>'}</div>${meta ? `<div class="ag-meta">${meta}</div>` : ''}</div>
  </div>`;
}

export function grupoHTML(titulo, items, ctx, opts = {}) {
  if (!items.length && !opts.siempre) return '';
  const extra = opts.extra || '';
  return `<section class="ag-grupo${opts.cls ? ` ${opts.cls}` : ''}"${opts.drop ? ` data-drop="${esc(opts.drop)}"` : ''}>
    <header class="ag-gh"><span>${esc(titulo)}</span><span class="ag-n">${items.length}</span>${extra}</header>
    ${items.map((i) => filaHTML(i, ctx, opts)).join('') || `<p class="ag-nada">${esc(opts.vacio || 'Nada.')}</p>`}
  </section>`;
}
