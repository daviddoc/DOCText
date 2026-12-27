import C from '../agenda-core.js';
import { esc, textoHTML } from './filas.js';
import { hoy, isPeriod, shortCode, aFecha, cap, tieneCuenta } from '../modelo.js';
import { autocompletar } from './rapido.js';
import { toast } from './toast.js';

const NOMBRE = { tarea: 'Tarea', evento: 'Evento', espera: 'En espera', difusion: 'Difusión' };

// Ficha de una tarea o un evento: panel lateral (o hoja inferior en el móvil). Cada cambio se aplica al momento; el
// texto, al pulsar Intro, al salir del campo o al cerrar. Arriba se ve si está guardado; «Listo» guarda y cierra.
export function abrirFicha(store, folio, id, { alCerrar } = {}) {
  cerrarFicha();
  const fondo = document.createElement('div');
  fondo.className = 'ag-ficha-fondo';
  const caja = document.createElement('aside');
  caja.className = 'ag-ficha';
  caja.setAttribute('role', 'dialog');
  caja.setAttribute('aria-label', 'Ficha');
  fondo.appendChild(caja);
  document.body.appendChild(fondo);
  requestAnimationFrame(() => fondo.classList.add('ver'));
  let actualId = id;
  const it = () => store.byId(actualId);
  // Estado de guardado que se ve en la cabecera: ok (Guardado), pendiente (Sin guardar), guardando, error.
  let estado = 'ok';
  const TEXTO_ESTADO = { ok: 'Guardado', pendiente: 'Sin guardar', guardando: 'Guardando…', error: 'No se ha guardado' };
  const ponerEstado = (e) => {
    estado = e;
    const el = caja.querySelector('.agf-estado');
    if (!el) return;
    el.className = `agf-estado e-${e}`;
    el.textContent = TEXTO_ESTADO[e];
  };

  const pintar = () => {
    const x = it();
    if (!x) { cerrar(); return; }
    const T = hoy(), ev = x.kind === 'evento', per = isPeriod(x);
    const cats = C.catsDe(store.doc.yaml);
    const subs = store.subtareas(x);
    const destinos = [['tarea', 'Tareas'], ['espera', 'En espera'], ['difusion', 'Difusión'], ...cats.map((c) => [`cat:${c}`, c]), ['evento', 'Evento']]
      .filter(([k]) => k !== (x.kind === 'tarea' && x.cat ? `cat:${x.cat}` : x.kind));
    caja.innerHTML = `
      <header class="agf-cab">
        <span class="agf-tipo k-${x.done ? 'hecha' : per ? 'periodo' : x.kind}">${x.done ? 'Hecha' : per ? 'Periodo' : NOMBRE[x.kind] || 'Tarea'}${x.cat ? ` · ${esc(x.cat)}` : ''}</span>
        <span class="agf-estado e-${estado}" role="status" aria-live="polite">${TEXTO_ESTADO[estado]}</span>
        <span class="grow"></span>
        <button class="agf-ib" data-f="md" title="Ir a su línea del .md">.md</button>
        <button class="agf-ib" data-f="cerrar" aria-label="Cerrar">✕</button>
      </header>
      <div class="agf-cuerpo">
        <div class="agf-campo"><textarea class="agf-txt" rows="2" spellcheck="false" placeholder="#proyecto @persona | asunto">${esc(store.editable(x))}</textarea></div>
        <div class="agf-ayuda">Los cambios se guardan solos · # y @ sugieren</div>
        ${x.done ? '' : `
        <div class="agf-fila"><span class="agf-l">Fecha</span><div class="agf-c">
          <input type="date" class="agf-in" data-f="fecha" value="${x.date || ''}">
          <button class="agf-b" data-f="hoy"${x.date === T ? ' disabled' : ''}>Hoy</button>
          <button class="agf-b" data-f="manana">Mañana</button>
          <button class="agf-b" data-f="lunes">Lunes</button>
          ${ev ? '' : `<button class="agf-b" data-f="sinfecha"${x.date ? '' : ' disabled'}>Sin fecha</button>`}
        </div></div>
        ${per ? '' : `<div class="agf-fila"><span class="agf-l">Hora</span><div class="agf-c">
          <input type="time" class="agf-in" data-f="h1" value="${x.start || ''}"><span class="agf-g">–</span><input type="time" class="agf-in" data-f="h2" value="${x.endTime || ''}">
          ${x.start ? '<button class="agf-b" data-f="sinhora">Sin hora</button>' : ''}
        </div></div>`}
        <div class="agf-fila"><span class="agf-l">Pasar a</span><div class="agf-c">${destinos.map(([k, n]) => `<button class="agf-b" data-f="tipo" data-v="${esc(k)}">${esc(n)}</button>`).join('')}</div></div>`}
        <div class="agf-fila"><span class="agf-l">Cuenta atrás</span><div class="agf-c">
          <input type="date" class="agf-in" data-f="cinicio" aria-label="Inicio de la cuenta atrás" value="${x.end ? x.date || '' : x.date || T}">
          <span class="agf-g">→</span>
          <input type="date" class="agf-in" data-f="cfin" aria-label="Fin de la cuenta atrás" value="${x.end || ''}">
          ${tieneCuenta(x) ? '<button class="agf-b" data-f="cuenta-quitar">Quitar</button>' : '<button class="agf-b" data-f="cuenta-poner">Activar</button>'}
        </div></div>
        ${x.kind !== 'evento' ? `
        <div class="agf-subs">
          <div class="agf-l">Subtareas${subs.length ? ` · ${subs.filter((s) => s.done).length}/${subs.length}` : ''}</div>
          ${subs.map((s) => `<div class="agf-sub n${s.nivel}${s.done ? ' hecha' : ''}" data-ln="${s.ln}">
            <button class="agf-check" data-f="subt" aria-label="${s.done ? 'Desmarcar' : 'Marcar'}">${s.done ? '✓' : ''}</button>
            <span class="agf-subt">${textoHTML(s.text, {})}</span>
            ${s.nivel < 2 ? '<button class="agf-mini" data-f="subdentro" title="Añadir una dentro">+</button>' : ''}
            <button class="agf-mini" data-f="subdel" title="Quitar">✕</button></div>`).join('')}
          <input class="agf-in agf-nueva" placeholder="Subtarea nueva… (Intro)" data-dentro="">
        </div>` : ''}
        ${(x.notes || []).filter((n) => n.trim() && !/^\s*[-*+]\s+\[[ xX]\]/.test(n)).length ? `<div class="agf-notas">${x.notes.filter((n) => n.trim() && !/^\s*[-*+]\s+\[[ xX]\]/.test(n)).map((n) => textoHTML(n.trim(), {})).join('<br>')}</div>` : ''}
      </div>
      <footer class="agf-pie">
        ${x.done ? '<button class="agf-b" data-f="desmarcar">Volver a pendiente</button>' : ''}
        ${!x.done && !ev ? '<button class="agf-b" data-f="hecha">Hecha</button>' : ''}
        <button class="agf-b" data-f="duplicar">Duplicar</button>
        <button class="agf-b peligro" data-f="eliminar">${ev ? 'Eliminar' : 'Borrar'}</button>
        <span class="grow"></span>
        <button class="agf-b pri agf-listo" data-f="listo" title="Guardar y cerrar">Listo</button>
      </footer>`;
    if (!caja.contains(document.activeElement)) caja.focus({ preventScroll: true });
    const txt = caja.querySelector('.agf-txt');
    const crecer = () => { txt.style.height = 'auto'; txt.style.height = `${Math.min(txt.scrollHeight + 2, 220)}px`; };
    txt.addEventListener('input', () => { crecer(); ponerEstado(txt.value.trim() === store.editable(it() || x) ? 'ok' : 'pendiente'); });
    requestAnimationFrame(crecer);
    autocompletar(txt, store, 'linea');
    txt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !txt.dataset.sugiriendo) { e.preventDefault(); guardarTexto(); }
    });
    txt.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== txt) guardarTexto(); }, 120));
    const nueva = caja.querySelector('.agf-nueva');
    nueva?.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || !nueva.value.trim()) return;
      e.preventDefault();
      const dentro = nueva.dataset.dentro;
      const x = it();
      await store.accion(x, 'subadd', { text: nueva.value, ln: dentro ? Number(dentro) : undefined }, 'Subtarea añadida.');
      if (!it()) { const y = store.porLinea(x.ln); if (y) actualId = y.id; }
      pintar();
      caja.querySelector('.agf-nueva')?.focus();
    });
  };

  const guardarTexto = async () => {
    const x = it(), txt = caja.querySelector('.agf-txt');
    if (!x || !txt) return;
    const v = txt.value.trim();
    if (v === store.editable(x)) { if (estado === 'pendiente') ponerEstado('ok'); return; }
    const n = store.leerTexto(x, v);
    await tras(x, 'texto', n, 'Cambiado.');
  };
  // Cerrar sin perder el texto que se estaba escribiendo (✕, Esc, pulsar fuera, «Listo»).
  const cerrarGuardando = async () => {
    try { await guardarTexto(); } finally { if (estado !== 'error') cerrar(); }
  };

  // Tras un cambio, la ficha sigue al elemento cambiado (el store dice cuál es).
  const tras = async (x, a, v, msg, { cierra = false } = {}) => {
    ponerEstado('guardando');
    const r = await store.accion(x, a, v, msg);
    estado = r ? 'ok' : 'error';
    if (cierra && r) { cerrar(); return; }
    if (r && r !== true && r.id) actualId = r.id;
    pintar();
  };

  caja.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-f]');
    if (!b || b.tagName === 'INPUT') return;
    const x = it(); if (!x) return;
    const f = b.dataset.f;
    if (f === 'cerrar' || f === 'listo') return cerrarGuardando();
    if (f === 'md') { cerrar(); store.abrirMd(x.ln ?? 0); return; }
    if (f === 'subt' || f === 'subdel') { const ln = Number(b.closest('[data-ln]').dataset.ln); await store.accion(x, f, { ln }, f === 'subdel' ? 'Subtarea quitada.' : null); if (!it()) { const y = store.porLinea(x.ln); if (y) actualId = y.id; } pintar(); return; }
    if (f === 'subdentro') {
      const n = caja.querySelector('.agf-nueva');
      n.dataset.dentro = b.closest('[data-ln]').dataset.ln;
      n.placeholder = 'Dentro de esa subtarea… (Intro)';
      n.focus();
      return;
    }
    const msgs = { hoy: 'Para hoy.', manana: 'Para mañana.', lunes: 'Para el lunes.', sinfecha: 'Sin fecha.', hecha: 'Hecha.', duplicar: 'Duplicada.', eliminar: x.kind === 'evento' ? 'Eliminado.' : 'Borrada.', desmarcar: 'Pendiente otra vez.' };
    if (f === 'cuenta-poner' || f === 'cuenta-quitar') {
      if (f === 'cuenta-quitar') return tras(x, 'cuenta', { on: false }, 'Cuenta atrás quitada.');
      const date = caja.querySelector('[data-f=cinicio]').value, end = caja.querySelector('[data-f=cfin]').value;
      if (!date || !end || end <= date) { toast('Pon la fecha de inicio y una de fin posterior.', null, 4000); return; }
      return tras(x, 'cuenta', { on: true, date, end }, 'Cuenta atrás activada.');
    }
    if (f === 'tipo') return tras(x, 'tipo', b.dataset.v === 'evento' ? 'evento' : b.dataset.v, 'Cambiado de sitio.');
    if (f === 'sinhora') return tras(x, 'hora', { start: null, end: null }, 'Sin hora.');
    if (msgs[f]) return tras(x, f, null, msgs[f], { cierra: f === 'eliminar' || f === 'hecha' });
  });
  caja.addEventListener('change', async (e) => {
    const x = it(); if (!x) return;
    const f = e.target.dataset.f;
    if ((f === 'cinicio' || f === 'cfin') && tieneCuenta(x)) { // con la cuenta activa, cambiar una fecha la actualiza al momento
      const date = caja.querySelector('[data-f=cinicio]').value, end = caja.querySelector('[data-f=cfin]').value;
      if (!date || !end || end <= date) { toast('El fin tiene que ser posterior al inicio.', null, 4000); return; }
      return tras(x, 'cuenta', { on: true, date, end }, 'Cuenta atrás cambiada.');
    }
    if (f === 'fecha' && e.target.value) return tras(x, 'fecha', e.target.value, `${cap(aFecha(e.target.value))}.`);
    if (f === 'h1' || f === 'h2') {
      const h1 = caja.querySelector('[data-f=h1]').value || null, h2 = caja.querySelector('[data-f=h2]').value || null;
      return tras(x, 'hora', { start: h1, end: h1 ? h2 : null }, 'Hora cambiada.');
    }
  });
  // Esc cierra aunque el foco se haya quedado fuera (al repintar la ficha, el elemento enfocado desaparece).
  const tecla = (e) => { if (e.key === 'Escape' && !e.target.dataset?.sugiriendo) { e.stopPropagation(); e.preventDefault(); cerrarGuardando(); } };
  document.addEventListener('keydown', tecla, true);
  caja.tabIndex = -1;
  fondo.addEventListener('pointerdown', (e) => { if (e.target === fondo) cerrarGuardando(); });
  const quitar = store.on(() => { if (fondo.isConnected && !caja.contains(document.activeElement)) pintar(); });

  let cerrada = false;
  function cerrar() {
    if (cerrada) return;
    cerrada = true;
    quitar();
    document.removeEventListener('keydown', tecla, true);
    fondo.classList.remove('ver');
    setTimeout(() => fondo.remove(), 160);
    if (ABIERTA === cerrar) ABIERTA = null;
    alCerrar?.();
  }
  ABIERTA = cerrar;
  pintar();
  setTimeout(() => { if (!matchMedia('(pointer: coarse)').matches) caja.querySelector('.agf-txt')?.focus(); }, 60);
  return cerrar;
}
let ABIERTA = null;
export function cerrarFicha() { ABIERTA?.(); }
export const fichaAbierta = () => !!ABIERTA;
