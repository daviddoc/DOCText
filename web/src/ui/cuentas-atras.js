// Panel «Cuentas atrás» bajo el explorador: barras que se vacían desde el inicio hasta la fecha límite.
// Los datos los aportan los plugins (folio.countdowns.set). Aquí solo se pintan.
import { ordenar, hoyDia } from '../core/cuentaatras.js';
import { settings } from '../core/settings.js';
import { notice } from './dialog.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VISIBLES = 3;
const anchoRelleno = (c) => Math.max(0.5, +(c.fraccion * 100).toFixed(2));
const ALTO_MIN = 56;

export function montarCuentas(app) {
  const el = document.querySelector('#cuentas');
  const chip = document.querySelector('#st-cuentas');
  const lista = el.querySelector('.cuentas-lista');
  const cab = el.querySelector('.cuentas-cab');
  const sep = el.querySelector('.cuentas-sep');
  let todas = [];
  let desplegado = false;
  let firma = '';

  const visibleAjuste = () => settings.get('cuentasVisible', true) !== false;
  const fuente = () => app.plugins.registros('cuentas').flatMap((r) => r.items);

  function pintar(forzar = false) {
    todas = ordenar(fuente(), hoyDia());
    const hay = todas.length > 0 && visibleAjuste();
    el.hidden = !hay;
    chip.hidden = !hay;
    if (!hay) { firma = ''; return; }
    const f = JSON.stringify([todas.map((c) => [c.id, c.text, c.quedan, c.estado]), desplegado, settings.get('cuentasPlegado', false)]);
    if (!forzar && f === firma) return;
    firma = f;
    const plegado = !!settings.get('cuentasPlegado', false);
    el.classList.toggle('plegado', plegado);
    cab.setAttribute('aria-expanded', String(!plegado));
    el.querySelector('.cuentas-n').textContent = String(todas.length);
    const urgente = todas[0];
    chip.textContent = `⏳ ${urgente.quedan <= 0 ? '!' : urgente.quedan + ' d'}`;
    chip.dataset.estado = urgente.estado;
    chip.title = `${urgente.text}: ${urgente.texto}`;
    const mostradas = desplegado ? todas : todas.slice(0, VISIBLES);
    lista.replaceChildren(...mostradas.map(fila));
    if (todas.length > VISIBLES) {
      const m = document.createElement('button');
      m.type = 'button';
      m.className = 'ca-mas';
      m.textContent = desplegado ? 'Ver menos' : `+${todas.length - VISIBLES} más`;
      m.addEventListener('click', () => { desplegado = !desplegado; pintar(true); });
      lista.appendChild(m);
    }
    aplicarAlto();
  }

  function fila(c) {
    const d = document.createElement('div');
    d.className = 'ca-item';
    d.tabIndex = 0;
    d.setAttribute('role', 'button');
    d.dataset.id = c.id;
    d.title = c.open ? 'Abrir la tarea' : '';
    const etiqueta = `${c.text}. ${c.texto}. Límite ${c.limite}`;
    d.setAttribute('aria-label', etiqueta);
    const txt = esc(c.text).replace(/(^|\s)(#[^\s#]+)/g, '$1<span class="ca-tag">$2</span>');
    d.innerHTML = `<div class="ca-txt">${txt}</div>
      <div class="ca-linea"><div class="ca-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.porcentaje}" aria-label="${esc(c.texto)}" data-estado="${c.estado}"><span class="ca-relleno" style="width:${anchoRelleno(c)}%"><span class="ca-dias ca-dias-sobre" style="width:${10000 / anchoRelleno(c)}%" aria-hidden="true">${esc(c.texto)}</span></span><span class="ca-dias">${esc(c.texto)}</span></div><span class="ca-fecha" title="Fecha límite">${c.limite}</span></div>`;
    const abrir = () => { if (!c.open) return; app.closeSidebarOnMobile?.(); c.open(); };
    d.addEventListener('click', abrir);
    d.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
    return d;
  }

  // Altura del panel: automática hasta que se arrastra el separador (doble clic = vuelve a automática).
  function aplicarAlto() {
    const h = settings.get('cuentasAlto', null);
    lista.style.height = h ? `${h}px` : '';
    sep.setAttribute('aria-valuenow', String(h || lista.offsetHeight || 0));
  }
  const fijarAlto = (px) => {
    const max = Math.max(ALTO_MIN + 40, Math.round(document.querySelector('#sidebar').clientHeight * 0.7));
    settings.set('cuentasAlto', Math.min(max, Math.max(ALTO_MIN, Math.round(px))));
    aplicarAlto();
  };
  sep.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sep.setPointerCapture(e.pointerId);
    const y0 = e.clientY, h0 = lista.offsetHeight;
    const mueve = (ev) => fijarAlto(h0 + (y0 - ev.clientY));
    const fin = () => { sep.removeEventListener('pointermove', mueve); sep.removeEventListener('pointerup', fin); sep.removeEventListener('pointercancel', fin); };
    sep.addEventListener('pointermove', mueve); sep.addEventListener('pointerup', fin); sep.addEventListener('pointercancel', fin);
  });
  sep.addEventListener('dblclick', () => { settings.set('cuentasAlto', undefined); aplicarAlto(); });
  sep.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    fijarAlto(lista.offsetHeight + (e.key === 'ArrowUp' ? 16 : -16));
  });

  cab.addEventListener('click', () => { settings.set('cuentasPlegado', !settings.get('cuentasPlegado', false)); pintar(true); });
  chip.addEventListener('click', () => { app.toggleSidebar(false); if (settings.get('cuentasPlegado', false)) { settings.set('cuentasPlegado', false); pintar(true); } el.scrollIntoView({ block: 'nearest' }); });

  // Se recalcula al cambiar de día (cada minuto es suficiente) y al volver a la ventana.
  setInterval(() => pintar(), 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pintar(); });
  window.addEventListener('focus', () => pintar());

  return {
    actualizar: () => pintar(),
    alternar() {
      const ahora = !visibleAjuste();
      settings.set('cuentasVisible', ahora);
      pintar(true);
      if (ahora && !todas.length) notice('Aún no hay cuentas atrás. En la Agenda, pon #countdown a una tarea con fecha de inicio y de fin.', 4500);
      else notice(ahora ? 'Cuentas atrás visibles' : 'Cuentas atrás ocultas', 1500);
    },
  };
}
