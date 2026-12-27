import { StateField, StateEffect, EditorSelection } from '@codemirror/state';
import { EditorView, Decoration, ViewPlugin, showPanel } from '@codemirror/view';
import { opciones, guardarOpciones, construirRegex, buscarTodo, expandir } from '../core/findreplace.js';

// Buscar y reemplazar dentro de la nota: panel propio pegado arriba del editor.
// El texto buscado y las opciones son globales (los comparten todas las pestañas y paneles).

const cfg = { q: '', reemplazo: '', ver: 0, verReemplazo: false };
let ultimaSel = null;   // la selección que había al abrir el panel (la búsqueda incremental la va cambiando)
const abrirEf = StateEffect.define();
const rangoEf = StateEffect.define();
const refrescarEf = StateEffect.define();

const campo = StateField.define({
  create: () => ({ abierto: false, rango: null }),
  update(v, tr) {
    let { abierto, rango } = v;
    if (tr.docChanged && rango) rango = { from: tr.changes.mapPos(rango.from, 1), to: tr.changes.mapPos(rango.to, -1) };
    for (const e of tr.effects) { if (e.is(abrirEf)) { abierto = e.value; if (!abierto) rango = null; } if (e.is(rangoEf)) rango = e.value; }
    return abierto === v.abierto && rango === v.rango ? v : { abierto, rango };
  },
  provide: (f) => showPanel.from(f, (v) => (v.abierto ? crearPanel : null)),
});

// ---------- Coincidencias (con caché por documento) ----------
let cache = { doc: null, ver: -1, rango: null, res: null };
export function calcular(state) {
  const { rango } = state.field(campo);
  if (cache.doc === state.doc && cache.ver === cfg.ver && cache.rango === rango) return cache.res;
  const { re, error } = construirRegex({ q: cfg.q, ...opciones });
  let matches = [];
  if (re) {
    matches = buscarTodo(state.doc.toString(), re);
    if (rango) matches = matches.filter((x) => x.from >= rango.from && x.to <= rango.to);
  }
  const res = { matches, error, hay: !!re };
  cache = { doc: state.doc, ver: cfg.ver, rango, res };
  return res;
}

const marcaNormal = Decoration.mark({ class: 'cm-find-match' });
const marcaActual = Decoration.mark({ class: 'cm-find-match cm-find-actual' });
const resaltar = ViewPlugin.fromClass(class {
  constructor(view) { this.decos = this.construir(view.state); }
  update(u) {
    if (u.docChanged || u.selectionSet || u.transactions.some((t) => t.effects.some((e) => e.is(refrescarEf) || e.is(abrirEf) || e.is(rangoEf)))) this.decos = this.construir(u.state);
  }
  construir(state) {
    if (!state.field(campo).abierto) return Decoration.none;
    const sel = state.selection.main;
    const b = [];
    for (const x of calcular(state).matches) if (x.to > x.from) b.push((x.from === sel.from && x.to === sel.to ? marcaActual : marcaNormal).range(x.from, x.to));
    return Decoration.set(b);
  }
}, { decorations: (v) => v.decos });

// ---------- Acciones ----------
const refrescar = (view) => { cfg.ver++; view.dispatch({ effects: refrescarEf.of(null) }); };

export function irA(view, x, { foco = false } = {}) {
  view.dispatch({ selection: EditorSelection.single(x.from, x.to), effects: EditorView.scrollIntoView(x.from, { y: 'center' }), userEvent: 'select' });
  if (foco) view.focus();
}

// dir 1 = siguiente, -1 = anterior. Da la vuelta al llegar al final.
export function siguiente(view, dir = 1, desdeInicioSel = false) {
  const ms = calcular(view.state).matches.filter((x) => x.to > x.from);
  if (!ms.length) return false;
  const sel = view.state.selection.main;
  const t = dir > 0
    ? ms.find((x) => x.from >= (desdeInicioSel ? sel.from : sel.to)) ?? ms[0]
    : [...ms].reverse().find((x) => x.to <= sel.from) ?? ms[ms.length - 1];
  irA(view, t);
  return true;
}

export function reemplazarActual(view) {
  const sel = view.state.selection.main;
  const k = calcular(view.state).matches.find((x) => x.from === sel.from && x.to === sel.to && x.to > x.from);
  if (!k) return siguiente(view, 1);
  const ins = expandir(cfg.reemplazo, k.m, opciones.regex);
  view.dispatch({ changes: { from: k.from, to: k.to, insert: ins }, selection: EditorSelection.cursor(k.from + ins.length), userEvent: 'input.replace' });
  siguiente(view, 1);
  return true;
}

// Todos de una vez, en una sola acción de deshacer. Devuelve cuántos se han cambiado.
export function reemplazarTodo(view) {
  const ms = calcular(view.state).matches;
  if (!ms.length) return 0;
  view.dispatch({ changes: ms.map((x) => ({ from: x.from, to: x.to, insert: expandir(cfg.reemplazo, x.m, opciones.regex) })), userEvent: 'input.replace.all' });
  return ms.length;
}

// Abre el panel (o le devuelve el foco). Si hay texto de una sola línea seleccionado, lo usa como búsqueda.
export function abrirBuscar(view, { reemplazar = false } = {}) {
  const sel = view.state.selection.main;
  const txt = sel.empty ? '' : view.state.sliceDoc(sel.from, sel.to);
  if (!sel.empty) ultimaSel = { from: sel.from, to: sel.to };
  if (txt && !txt.includes('\n')) { cfg.q = txt; cfg.ver++; }
  if (reemplazar) cfg.verReemplazo = true;
  const ya = view.state.field(campo).abierto;
  view.dispatch({ effects: [abrirEf.of(true), refrescarEf.of(null)] });
  const dom = view.dom.querySelector('.cm-find');
  if (dom) { dom.classList.toggle('con-reemplazo', cfg.verReemplazo); }
  const entrada = view.dom.querySelector(reemplazar && cfg.q && ya !== undefined ? '.cmf-r' : '.cmf-q');
  entrada?.focus(); entrada?.select();
  return true;
}
export function cerrarBuscar(view) { view.dispatch({ effects: abrirEf.of(false) }); view.focus(); return true; }
export const buscarAbierto = (view) => view.state.field(campo).abierto;

// ---------- Panel ----------
function crearPanel(view) {
  const dom = document.createElement('div');
  dom.className = 'cm-find';
  dom.innerHTML = `
    <div class="cmf-row">
      <button class="cmf-btn cmf-toggle" title="Mostrar u ocultar el reemplazo" aria-label="Mostrar u ocultar el reemplazo">›</button>
      <input class="cmf-q" placeholder="Buscar" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Buscar">
      <span class="cmf-count" aria-live="polite"></span>
      <button class="cmf-btn cmf-prev" title="Anterior (Mayús+Enter)" aria-label="Anterior">↑</button>
      <button class="cmf-btn cmf-next" title="Siguiente (Enter)" aria-label="Siguiente">↓</button>
      <button class="cmf-btn cmf-close" title="Cerrar (Esc)" aria-label="Cerrar">×</button>
    </div>
    <div class="cmf-row cmf-opts">
      <button class="cmf-btn cmf-opt" data-o="caso" title="Distinguir mayúsculas y minúsculas">Aa</button>
      <button class="cmf-btn cmf-opt" data-o="palabra" title="Palabra completa"><u>ab</u></button>
      <button class="cmf-btn cmf-opt" data-o="regex" title="Expresión regular">.*</button>
      <button class="cmf-btn cmf-opt" data-o="sel" title="Buscar solo dentro de la selección">Sel</button>
    </div>
    <div class="cmf-row cmf-rep">
      <input class="cmf-r" placeholder="Reemplazar con" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Reemplazar con">
      <button class="cmf-btn cmf-txt cmf-one" title="Reemplazar la coincidencia actual (Enter)">Reemplazar</button>
      <button class="cmf-btn cmf-txt cmf-all" title="Reemplazar todas (Alt+Enter)">Todo</button>
    </div>`;
  const $ = (s) => dom.querySelector(s);
  const q = $('.cmf-q'), r = $('.cmf-r'), cuenta = $('.cmf-count');
  q.value = cfg.q; r.value = cfg.reemplazo;
  dom.classList.toggle('con-reemplazo', cfg.verReemplazo);

  const pintar = (state) => {
    const { matches, error, hay } = calcular(state);
    const sel = state.selection.main;
    const idx = matches.findIndex((x) => x.from === sel.from && x.to === sel.to);
    q.classList.toggle('mal', !!error || (hay && !matches.length));
    cuenta.textContent = error ? 'regex no válida' : !hay ? '' : !matches.length ? 'Sin resultados' : `${idx >= 0 ? idx + 1 : '–'} de ${matches.length}`;
    cuenta.title = error || '';
    dom.querySelectorAll('.cmf-opt').forEach((b) => b.classList.toggle('on', b.dataset.o === 'sel' ? !!state.field(campo).rango : opciones[b.dataset.o]));
  };

  q.addEventListener('input', () => {
    cfg.q = q.value; refrescar(view);
    if (cfg.q) siguiente(view, 1, true);            // búsqueda incremental: salta a la primera desde el cursor
  });
  r.addEventListener('input', () => { cfg.reemplazo = r.value; });
  const teclas = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); cerrarBuscar(view); }
  };
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); siguiente(view, e.shiftKey ? -1 : 1); }
    else teclas(e);
  });
  r.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (e.altKey || e.ctrlKey || e.metaKey) reemplazarTodo(view); else reemplazarActual(view); }
    else teclas(e);
  });
  $('.cmf-next').addEventListener('click', () => siguiente(view, 1));
  $('.cmf-prev').addEventListener('click', () => siguiente(view, -1));
  $('.cmf-close').addEventListener('click', () => cerrarBuscar(view));
  $('.cmf-one').addEventListener('click', () => reemplazarActual(view));
  $('.cmf-all').addEventListener('click', () => {
    const n = reemplazarTodo(view);
    cuenta.textContent = n ? `${n} reemplazadas` : 'Sin resultados';
  });
  $('.cmf-toggle').addEventListener('click', () => { cfg.verReemplazo = !cfg.verReemplazo; dom.classList.toggle('con-reemplazo', cfg.verReemplazo); (cfg.verReemplazo ? r : q).focus(); });
  dom.querySelectorAll('.cmf-opt').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.o === 'sel') {
      const s = view.state.selection.main;
      const esCoincidencia = calcular(view.state).matches.some((x) => x.from === s.from && x.to === s.to);
      const n = view.state.doc.length;
      const base = !s.empty && !esCoincidencia ? s : ultimaSel;
      const nuevo = base && base.to <= n && base.to > base.from ? { from: base.from, to: base.to } : null;
      view.dispatch({ effects: rangoEf.of(view.state.field(campo).rango ? null : nuevo) });
    } else { opciones[b.dataset.o] = !opciones[b.dataset.o]; guardarOpciones(); }
    refrescar(view); q.focus();
  }));
  // Evita que pulsar un botón le quite el foco al campo (en móvil cerraría el teclado).
  dom.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  pintar(view.state);
  return {
    dom, top: true,
    update(u) { pintar(u.state); if (cfg.q !== q.value && document.activeElement !== q) q.value = cfg.q; },
    mount() { if (!view.hasFocus) { q.focus(); q.select(); } },
  };
}

export const findExtension = [campo, resaltar];
