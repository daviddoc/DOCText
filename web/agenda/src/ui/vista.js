import C from '../agenda-core.js';
import { esc, filaHTML, grupoHTML } from './filas.js';
import { hoy, dayItems, listas, coincide, byDate, isPeriod, cap, fechaRel, unicosPer, aFecha, shortCode, dudosa } from '../modelo.js';
import { abrirCategorias } from './categorias.js';
import { abrirFicha, cerrarFicha, fichaAbierta } from './ficha.js';
import { montarRapido } from './rapido.js';
import { activarArrastre, activarDeslizar } from './arrastre.js';
import { toast } from './toast.js';

const VISTAS = [['tareas', 'Tareas'], ['agenda', 'Agenda'], ['semana', 'Semana'], ['mes', 'Mes'], ['ano', 'Año']];
const CON_TABLERO = new Set(['tareas', 'semana']);
const ACCIONES_DESLIZ = { hoy: 'Para hoy', manana: 'Mañana', semana: '+1 semana', sinfecha: 'Sin fecha', hecha: 'Hecha', eliminar: 'Borrar', duplicar: 'Duplicar', nada: '' };
const ICO = {
  izq: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  der: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  buscar: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  tablero: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  puntos: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
};

export function montarVista(el, store, folio) {
  const S = {
    vista: store.ajustes.vista || 'tareas',
    ancla: hoy(),
    selDia: hoy(),
    q: '',
    sel: new Set(),
    foco: null,
    scroll: {},
  };
  el.classList.add('ag-app');
  el.tabIndex = -1;
  el.innerHTML = `
    <header class="ag-cab">
      <nav class="ag-vistas" role="tablist">${VISTAS.map(([k, n]) => `<button data-v="${k}" role="tab">${n}</button>`).join('')}</nav>
      <div class="ag-nav">
        <button class="ag-ib" data-a="prev" aria-label="Anterior">${ICO.izq}</button>
        <button class="ag-hoy" data-a="hoy">Hoy</button>
        <button class="ag-ib" data-a="next" aria-label="Siguiente">${ICO.der}</button>
        <span class="ag-titulo"></span>
      </div>
      <span class="grow"></span>
      <label class="ag-busca">${ICO.buscar}<input type="search" placeholder="Buscar  # @" aria-label="Buscar en la agenda"></label>
      <button class="ag-ib ag-md" data-a="md" title="Ver el .md" aria-label="Ver el .md">.md</button>
      <div class="ag-modo" role="group" aria-label="Lista o tablero">
        <button data-a="lista" title="Lista (b)">${ICO.lista}</button><button data-a="tablero" title="Tablero (b)">${ICO.tablero}</button>
      </div>
    </header>
    <div class="ag-rap"></div>
    <div class="ag-aviso" hidden></div>
    <main class="ag-cuerpo-vista ag-scroll"></main>
    <div class="ag-varias" hidden></div>`;
  const $ = (s) => el.querySelector(s);
  const cuerpo = $('.ag-cuerpo-vista');
  const busca = $('.ag-busca input');
  const rapido = montarRapido($('.ag-rap'), store);

  const tablero = () => CON_TABLERO.has(S.vista) && !!store.ajustes.tableros?.[S.vista];
  const ctx = () => ({ T: hoy(), tipos: store.doc?.yaml.data.tipos || {}, sel: S.sel, foco: S.foco, aviso: +store.doc?.yaml.data.espera_aviso_dias || 7, arrastrar: true });
  const vis = () => (store.doc ? store.doc.items.filter((i) => !S.q || coincide(i, S.q)) : []);

  // ---------- Pintar ----------
  function pintar() {
    const clave = `${S.vista}:${tablero()}`;
    const antes = { y: cuerpo.scrollTop, x: cuerpo.querySelector('.ag-scroll-x')?.scrollLeft || 0 };
    el.querySelectorAll('.ag-vistas button').forEach((b) => b.setAttribute('aria-selected', b.dataset.v === S.vista));
    $('.ag-modo').hidden = !CON_TABLERO.has(S.vista) || !!S.q;
    el.querySelectorAll('.ag-modo button').forEach((b) => b.classList.toggle('on', (b.dataset.a === 'tablero') === tablero()));
    $('.ag-nav').hidden = S.vista === 'tareas' || !!S.q;
    el.dataset.vista = S.vista;
    el.classList.toggle('con-tablero', tablero());
    $('.ag-titulo').textContent = titulo();
    const aviso = $('.ag-aviso');
    if (store.filtroPedido != null) { S.q = store.filtroPedido; busca.value = S.q; store.filtroPedido = null; }
    if (!store.path || !store.doc) { cuerpo.innerHTML = sinArchivo(); aviso.hidden = true; return; }
    pintarAviso(aviso);
    const c = ctx();
    let h;
    if (S.q) h = resultados(c);
    else if (S.vista === 'tareas') h = tablero() ? tareasTablero(c) : tareasLista(c);
    else if (S.vista === 'agenda') h = agenda(c);
    else if (S.vista === 'semana') h = tablero() ? semanaTablero(c) : semana(c);
    else if (S.vista === 'mes') h = mes(c);
    else h = ano(c);
    const teniaFoco = el.contains(document.activeElement) || document.activeElement === document.body;
    cuerpo.innerHTML = h;
    // Al repintar, el botón tocado desaparece: el foco vuelve a la vista para que sigan funcionando las teclas.
    if (teniaFoco && (!document.activeElement || document.activeElement === document.body) && !fichaAbierta()) el.focus({ preventScroll: true });
    if (S.scroll.clave === clave) { cuerpo.scrollTop = antes.y; const sx = cuerpo.querySelector('.ag-scroll-x'); if (sx) sx.scrollLeft = antes.x; }
    S.scroll.clave = clave;
    pintarVarias();
  }

  // Aviso de lectura fallida o de líneas que la agenda no entiende bien (con la lista para ir a cada una).
  function pintarAviso(aviso) {
    if (store.error) { aviso.hidden = false; aviso.className = 'ag-aviso'; aviso.textContent = `No se ha podido leer: ${store.error}`; return; }
    const raras = store.doc.items.map((it) => ({ it, motivo: dudosa(it) })).filter((x) => x.motivo).sort((a, b) => a.it.ln - b.it.ln);
    aviso.hidden = !raras.length;
    aviso.className = 'ag-aviso ag-raras';
    if (!raras.length) { aviso.innerHTML = ''; S.verRaras = false; return; }
    aviso.innerHTML = `<button class="ag-raras-b" data-a="raras" aria-expanded="${!!S.verRaras}">⚠ ${raras.length === 1 ? '1 línea' : `${raras.length} líneas`} que la agenda no entiende bien <span>${S.verRaras ? 'Ocultar' : 'Ver'}</span></button>
      ${S.verRaras ? `<ul class="ag-raras-l">${raras.map(({ it, motivo }) => `<li><button data-ln="${it.ln}" title="Ir a la línea ${it.ln + 1} del .md"><b>${esc(it.date ? fechaRel(it.date, hoy()) : '')}</b> ${esc((it.text || '').slice(0, 90))}<small>${esc(motivo)}</small></button></li>`).join('')}</ul>` : ''}`;
  }

  function titulo() {
    const [y, m] = C.parts(S.ancla);
    if (S.vista === 'semana') { const mon = C.monday(S.ancla); const sun = C.addDays(mon, 6); const [, m1, d1] = C.parts(mon), [, m2, d2] = C.parts(sun); return m1 === m2 ? `${d1}–${d2} ${C.MESES[m1 - 1]}` : `${d1} ${C.MESES_C[m1 - 1]} – ${d2} ${C.MESES_C[m2 - 1]}`; }
    if (S.vista === 'mes') return `${cap(C.MESES[m - 1])} ${y}`;
    if (S.vista === 'ano') { if (!store.doc) return String(y); const i = inicioAno(), [yi, mi] = C.parts(i); return mi === 1 ? String(yi) : `Curso ${yi}-${String(yi + 1).slice(2)}`; }
    if (S.vista === 'agenda') return S.ancla === hoy() ? 'Desde hoy' : `Desde el ${fechaRel(S.ancla)}`;
    return '';
  }

  function sinArchivo() {
    const mds = folio.vault.files().filter((f) => /\.md$/i.test(f));
    return `<div class="ag-vacio-app"><h2>No encuentro tu agenda</h2>
      <p>Elige el .md de la agenda (con «proyectos:» en el YAML y una sección «## Calendario»).</p>
      <select class="ag-elige"><option value="">Elegir archivo…</option>${mds.map((f) => `<option>${esc(f)}</option>`).join('')}</select></div>`;
  }

  // Tareas: Para hoy (con las atrasadas), Próximas, Sin fecha, categorías propias, En espera y Difusión.
  function tareasLista(c) {
    const L = listas({ ...store.doc, items: vis() }, c.T);
    const atr = L.hoy.filter((i) => i.date < c.T).length;
    const extraHoy = atr ? `<button class="ag-pill mal" data-a="todashoy">${atr} ${atr === 1 ? 'atrasada' : 'atrasadas'} · todas para hoy</button>` : '';
    return `<div class="ag-lista">
      ${grupoHTML('Para hoy', L.hoy, c, { fecha: true, siempre: true, vacio: 'Nada para hoy.', extra: extraHoy, drop: 'col:hoy', cls: 'g-hoy' })}
      ${grupoHTML('Próximas', L.proximas, c, { fecha: true, drop: 'col:tarea' })}
      ${grupoHTML('Sin fecha', L.sinFecha, c, { drop: 'col:tarea' })}
      ${L.cats.map((k) => grupoHTML(k.nombre, k.items, c, { fecha: true, siempre: true, drop: `col:cat:${k.nombre}`, extra: botonCat(k.nombre) })).join('')}
      ${grupoHTML('En espera', L.espera, c, { drop: 'col:espera' })}
      ${grupoHTML('Difusión', L.difusion, c, { drop: 'col:difusion' })}
      <button class="ag-nueva-cat" data-a="nuevacat">${ICO.mas}Nueva categoría</button>
    </div>`;
  }

  const botonCat = (nombre) => `<button class="ag-ib mini ag-cat-b" data-cat="${esc(nombre)}" title="Renombrar, mover o borrar la categoría" aria-label="Opciones de la categoría ${esc(nombre)}">${ICO.puntos}</button>`;

  function columna(titulo, items, c, drop, opts = {}) {
    return `<section class="ag-col${opts.cls ? ` ${opts.cls}` : ''}" data-drop="${esc(drop)}">
      <header class="ag-colh"><span>${esc(titulo)}</span><span class="ag-n">${items.length}</span>${opts.extra || ''}${opts.mas ? `<button class="ag-ib mini" data-mas="${esc(opts.mas)}" aria-label="Añadir aquí">${ICO.mas}</button>` : ''}</header>
      <div class="ag-colb">${items.map((i) => filaHTML(i, c, { fecha: opts.fecha })).join('') || '<p class="ag-nada">—</p>'}</div>
    </section>`;
  }

  function tareasTablero(c) {
    const L = listas({ ...store.doc, items: vis() }, c.T);
    return `<div class="ag-tablero ag-scroll-x">
      ${columna('Hoy', L.hoy, c, 'col:hoy', { fecha: true, cls: 'g-hoy' })}
      ${columna('Tareas', [...L.proximas, ...L.sinFecha], c, 'col:tarea', { fecha: true })}
      ${L.cats.map((k) => columna(k.nombre, k.items, c, `col:cat:${k.nombre}`, { fecha: true, extra: botonCat(k.nombre) })).join('')}
      ${columna('En espera', L.espera, c, 'col:espera')}
      ${columna('Difusión', L.difusion, c, 'col:difusion')}
      <button class="ag-col ag-col-nueva" data-a="nuevacat">${ICO.mas}<span>Nueva categoría</span></button>
    </div>`;
  }

  function diaHTML(d, c, { siempre = false, compacto = false } = {}) {
    const x = dayItems(d, vis(), c.T);
    const filas = [...x.per.map((p) => filaHTML(p, c)), ...x.ev.map((i) => filaHTML(i, c)), ...x.tasks.map((i) => filaHTML(i, c, { fecha: i.date && i.date < c.T }))];
    if (!filas.length && !siempre) return '';
    const k = (C.dow(d) + 6) % 7, fest = store.fest?.has(d);
    const [, m, dd] = C.parts(d);
    const cls = ['ag-dia', d === c.T ? 'hoy' : '', k >= 5 ? 'finde' : '', fest ? 'fest' : '', d < c.T ? 'pasado' : ''].filter(Boolean).join(' ');
    return `<section class="${cls}" data-drop="dia:${d}" data-dia="${d}">
      <header class="ag-diah"><span class="ag-dn">${dd}</span><span class="ag-dd">${cap(C.DIAS[C.dow(d)])}<small>${C.MESES_C[m - 1]}${d === c.T ? ' · hoy' : fest ? ' · festivo' : ''}</small></span><span class="grow"></span><button class="ag-ib mini" data-mas="${d}" aria-label="Añadir este día">${ICO.mas}</button></header>
      ${filas.join('') || `<p class="ag-nada">${compacto ? '' : 'Nada.'}</p>`}
    </section>`;
  }

  // Agenda: los próximos días con algo (hoy siempre), seis semanas desde el ancla.
  function agenda(c) {
    let h = '';
    for (let i = 0; i < 42; i++) { const d = C.addDays(S.ancla, i); h += diaHTML(d, c, { siempre: d === c.T }); }
    return `<div class="ag-agenda">${h || '<p class="ag-nada">Nada en estas semanas.</p>'}<button class="ag-mas-dias" data-a="next">Más días ›</button></div>`;
  }

  function semana(c) {
    const mon = C.monday(S.ancla);
    let h = '';
    for (let k = 0; k < 7; k++) { const d = C.addDays(mon, k); const lab = k < 5 && !store.fest?.has(d); h += diaHTML(d, c, { siempre: lab || d === c.T }); }
    return `<div class="ag-semana">${h}</div>`;
  }

  function semanaTablero(c) {
    const mon = C.monday(S.ancla);
    let h = '';
    for (let k = 0; k < 7; k++) {
      const d = C.addDays(mon, k), x = dayItems(d, vis(), c.T);
      const items = [...x.per, ...x.ev, ...x.tasks];
      if (k >= 5 && !items.length && d !== c.T) continue;
      const [, m, dd] = C.parts(d);
      h += `<section class="ag-col${d === c.T ? ' g-hoy' : ''}${store.fest?.has(d) ? ' fest' : ''}" data-drop="dia:${d}">
        <header class="ag-colh"><span>${cap(C.DIAS_C[C.dow(d)])} ${dd} <small>${C.MESES_C[m - 1]}</small></span><span class="ag-n">${items.length}</span><button class="ag-ib mini" data-mas="${d}" aria-label="Añadir este día">${ICO.mas}</button></header>
        <div class="ag-colb">${items.map((i) => filaHTML(i, c)).join('') || '<p class="ag-nada">—</p>'}</div></section>`;
    }
    return `<div class="ag-tablero ag-scroll-x">${h}</div>`;
  }

  // Mes: la cuadrícula arriba (con lo de cada día) y debajo el día elegido.
  function mes(c) {
    const [y, m] = C.parts(S.ancla);
    const primero = C.ymd(y, m, 1), ini = C.monday(primero);
    const sel = S.selDia && S.selDia.slice(0, 7) === primero.slice(0, 7) ? S.selDia : c.T.slice(0, 7) === primero.slice(0, 7) ? c.T : primero;
    S.selDia = sel;
    const todos = vis();
    let celdas = '';
    for (let i = 0; i < 42; i++) {
      const d = C.addDays(ini, i);
      if (i === 35 && d.slice(0, 7) !== primero.slice(0, 7)) break;
      const x = dayItems(d, todos, c.T);
      const evs = [...x.per, ...x.ev], n = evs.length + x.tasks.length;
      const fuera = d.slice(0, 7) !== primero.slice(0, 7);
      const k = (C.dow(d) + 6) % 7;
      const cls = ['ag-cel', fuera ? 'fuera' : '', d === c.T ? 'hoy' : '', d === sel ? 'sel' : '', k >= 5 ? 'finde' : '', store.fest?.has(d) ? 'fest' : ''].filter(Boolean).join(' ');
      // Periodos: una raya fina (el detalle está en el día); eventos: hora y asunto (o el código si no hay asunto).
      const rayas = x.per.slice(0, 3).map((i) => `<span class="ag-raya" title="${esc(shortCode(i.projects[0] || ''))} ${esc(i.text)}"></span>`).join('');
      const asunto = (i) => i.text.replace(/==|#[A-ZÁÉÍÓÚÑ]+\b|\[|\]/g, '').replace(/\s+/g, ' ').trim() || shortCode(i.projects[0] || '');
      const barras = x.ev.slice(0, 3).map((i) => `<span class="ag-barra">${i.start ? `<b>${esc(i.start)}</b> ` : ''}${esc(asunto(i))}</span>`).join('');
      const resto = x.ev.length - 3;
      celdas += `<button class="${cls}" data-dia="${d}" data-drop="dia:${d}"><span class="ag-celn">${C.parts(d)[2]}</span>${rayas ? `<span class="ag-rayas">${rayas}</span>` : ''}${barras}${resto > 0 ? `<span class="ag-celmas">+${resto}</span>` : ''}${x.tasks.length ? `<span class="ag-puntos t" title="${x.tasks.length} ${x.tasks.length === 1 ? 'tarea' : 'tareas'}">${'•'.repeat(Math.min(3, x.tasks.length))}</span>` : ''}</button>`;
    }
    return `<div class="ag-mes"><div class="ag-rejilla">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span class="ag-semh">${d}</span>`).join('')}${celdas}</div>
      <div class="ag-mes-dia">${diaHTML(sel, c, { siempre: true })}</div></div>`;
  }

  // Año: doce meses en miniatura; el color de cada día dice cuánto tiene. Tocar un día lleva a su mes.
  // El año que se ve es el del curso del YAML («curso: 2026-09-01--2027-07-31»): de su primer mes en adelante.
  function inicioAno() {
    const cr = C.cursoRange(store.doc.yaml, hoy());
    const mesIni = cr?.date ? C.parts(cr.date)[1] : 1;
    const [y, m] = C.parts(S.ancla);
    return C.ymd(m >= mesIni ? y : y - 1, mesIni, 1);
  }
  function ano(c) {
    const ini0 = inicioAno(), todos = vis();
    const cuenta = new Map();
    for (const it of todos) {
      if (it.done || !it.date) continue;
      if (isPeriod(it)) continue;
      cuenta.set(it.date, (cuenta.get(it.date) || 0) + 1);
    }
    let h = '';
    for (let k = 0; k < 12; k++) {
      const [y0, m0] = C.parts(ini0), mm = m0 - 1 + k, y = y0 + Math.floor(mm / 12), m = (mm % 12) + 1;
      const primero = C.ymd(y, m, 1), ini = C.monday(primero);
      let dias = '';
      for (let i = 0; i < 42; i++) {
        const d = C.addDays(ini, i);
        if (d.slice(0, 7) !== primero.slice(0, 7)) { dias += '<span class="ag-ad vacio"></span>'; continue; }
        const n = cuenta.get(d) || 0, k = (C.dow(d) + 6) % 7;
        const niv = n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4;
        dias += `<button class="ag-ad n${niv}${d === c.T ? ' hoy' : ''}${k >= 5 ? ' finde' : ''}${store.fest?.has(d) ? ' fest' : ''}" data-dia="${d}" data-ir="mes" title="${C.parts(d)[2]} ${C.MESES_C[m - 1]}: ${n} ${n === 1 ? 'cosa' : 'cosas'}">${C.parts(d)[2]}</button>`;
      }
      h += `<section class="ag-am"><header>${cap(C.MESES[m - 1])}${m === 1 || k === 0 ? ` <small>${y}</small>` : ''}</header><div class="ag-amg">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span class="ag-semh">${d}</span>`).join('')}${dias}</div></section>`;
    }
    return `<div class="ag-ano">${h}</div>`;
  }

  // Búsqueda: primero las tareas sin fecha; después todo lo fechado por orden.
  function resultados(c) {
    const items = vis();
    const sinF = items.filter((i) => !i.date && !i.done);
    const conF = unicosPer(items.filter(isPeriod)).concat(items.filter((i) => i.date && !isPeriod(i) && !i.done)).sort(byDate);
    const futuras = conF.filter((i) => (i.end || i.date) >= c.T), pasadas = conF.filter((i) => (i.end || i.date) < c.T).reverse();
    if (!sinF.length && !conF.length) return `<p class="ag-nada grande">Nada coincide con «${esc(S.q)}».</p>`;
    return `<div class="ag-lista">${grupoHTML('Sin fecha', sinF, c)}${grupoHTML('Desde hoy', futuras, c, { fecha: true })}${grupoHTML('Antes', pasadas, c, { fecha: true })}</div>`;
  }

  // ---------- Varias a la vez ----------
  function pintarVarias() {
    const b = $('.ag-varias');
    const n = [...S.sel].filter((id) => store.byId(id)).length;
    b.hidden = !n;
    if (!n) return;
    b.innerHTML = `<span><b>${n}</b> ${n === 1 ? 'elegida' : 'elegidas'}</span>
      <button data-va="hoy">Hoy</button><button data-va="manana">Mañana</button><button data-va="lunes">Lunes</button>
      <label class="ag-vf">Fecha…<input type="date" data-va="fecha"></label><button data-va="sinfecha">Sin fecha</button>
      <button data-va="eliminar" class="peligro">Borrar</button><button data-va="fin" aria-label="Terminar">✕</button>`;
  }
  const elegidas = () => [...S.sel].map((id) => store.byId(id)).filter(Boolean);
  async function enVarias(a, v) {
    const its = elegidas();
    if (a === 'fin') { S.sel.clear(); pintar(); return; }
    const msg = { hoy: 'para hoy', manana: 'para mañana', lunes: 'para el lunes', fecha: v ? aFecha(v) : '', sinfecha: 'sin fecha', eliminar: 'borradas' }[a];
    S.sel.clear();
    await store.acciones(its, a, v, `${its.length} ${msg}.`);
  }

  // ---------- Acciones ----------
  async function soltar(id, destino) {
    const it = store.byId(id); if (!it) return;
    const grupo = S.sel.has(id) && S.sel.size > 1 ? elegidas() : [it];
    const hacer = (a, v, msg) => (grupo.length > 1 ? store.acciones(grupo, a, v, `${grupo.length} · ${msg}`) : store.accion(it, a, v, msg));
    if (destino.startsWith('dia:')) {
      const d = destino.slice(4);
      if (grupo.length === 1 && it.date === d) return;
      return hacer('fecha', d, `${cap(aFecha(d))}.`);
    }
    const col = destino.slice(4);
    if (col === 'hoy') return hacer('hoy', null, 'Para hoy.');
    if (col === 'tarea') {
      if (it.kind === 'tarea' && !it.cat) return it.date && it.date <= hoy() ? hacer('sinfecha', null, 'Sin fecha.') : null;
      return hacer('tipo', 'tarea', 'A Tareas.');
    }
    if (col === 'espera' || col === 'difusion') return it.kind === col ? null : hacer('tipo', col, col === 'espera' ? 'A En espera.' : 'A Difusión.');
    if (col.startsWith('cat:')) return hacer('tipo', col, `A ${col.slice(4)}.`);
  }

  function irVista(v) {
    if (!VISTAS.some(([k]) => k === v)) return;
    S.vista = v;
    store.guardarAjustes({ vista: v });
    pintar();
  }
  function navegar(n) {
    if (S.vista === 'semana' || S.vista === 'agenda') S.ancla = C.addDays(S.ancla, n * (S.vista === 'agenda' ? 28 : 7));
    else if (S.vista === 'mes') { const [y, m] = C.parts(S.ancla), nm = m + n; S.ancla = C.ymd(y + Math.floor((nm - 1) / 12), ((nm - 1) % 12 + 12) % 12 + 1, 1); S.selDia = null; }
    else if (S.vista === 'ano') { const [y] = C.parts(S.ancla); S.ancla = C.ymd(y + n, 1, 1); }
    pintar();
    cuerpo.scrollTop = 0;
  }

  el.addEventListener('click', async (e) => {
    const t = e.target;
    const vb = t.closest('.ag-vistas button'); if (vb) return irVista(vb.dataset.v);
    const a = t.closest('[data-a]')?.dataset.a;
    if (a === 'prev' || a === 'next') return navegar(a === 'prev' ? -1 : 1);
    if (a === 'hoy') { S.ancla = hoy(); S.selDia = hoy(); pintar(); cuerpo.scrollTop = 0; return; }
    if (a === 'md') { store.abrirMd(); return; }
    if (a === 'lista' || a === 'tablero') { await store.guardarAjustes({ tableros: { ...store.ajustes.tableros, [S.vista]: a === 'tablero' } }); pintar(); return; }
    if (a === 'raras') { S.verRaras = !S.verRaras; pintarAviso($('.ag-aviso')); return; }
    const raraLn = t.closest('.ag-raras-l [data-ln]'); if (raraLn) { store.abrirMd(Number(raraLn.dataset.ln)); return; }
    if (a === 'nuevacat') { abrirCategorias(store, { nueva: true, alCerrar: () => el.focus({ preventScroll: true }) }); return; }
    const cb = t.closest('[data-cat]'); if (cb) { abrirCategorias(store, { foco: cb.dataset.cat, alCerrar: () => el.focus({ preventScroll: true }) }); return; }
    if (a === 'todashoy') { const its = listas(store.doc, hoy()).hoy.filter((i) => i.date < hoy()); return store.acciones(its, 'hoy', null, `${its.length} para hoy.`); }
    const mas = t.closest('[data-mas]'); if (mas) { const v = mas.dataset.mas; if (/^\d{4}-/.test(v)) rapido.ponerFecha(v); else rapido.foco(); return; }
    const va = t.closest('[data-va]'); if (va && va.tagName !== 'INPUT' && !va.closest('label')) return enVarias(va.dataset.va);
    const fila = t.closest('.ag-row');
    if (fila && !t.closest('a')) {
      const id = fila.dataset.id;
      if (e.ctrlKey || e.metaKey || S.sel.size) { S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); pintar(); return; }
      S.foco = id;
      abrirFicha(store, folio, id, { alCerrar: () => el.focus({ preventScroll: true }) });
      return;
    }
    const dia = t.closest('[data-dia]');
    if (dia && !t.closest('.ag-dia')) {
      S.selDia = dia.dataset.dia;
      if (dia.dataset.ir === 'mes') { S.ancla = C.ymd(...C.parts(S.selDia).slice(0, 2), 1); S.vista = 'mes'; store.guardarAjustes({ vista: 'mes' }); }
      pintar();
    }
  });
  el.addEventListener('change', async (e) => {
    if (e.target.matches('.ag-elige') && e.target.value) { await store.guardarAjustes({ archivo: e.target.value }); await store.elegirArchivo(); }
    if (e.target.matches('[data-va=fecha]') && e.target.value) enVarias('fecha', e.target.value);
  });
  // Pulsación larga en el móvil (sin arrastrar): elegir varias.
  let largo = null;
  el.addEventListener('pointerdown', (e) => {
    const fila = e.target.closest('.ag-row');
    if (!fila || e.pointerType === 'mouse' || tablero()) return;
    largo = setTimeout(() => { S.sel.add(fila.dataset.id); navigator.vibrate?.(15); pintar(); largo = null; }, 520);
  });
  ['pointerup', 'pointermove', 'pointercancel'].forEach((ev) => el.addEventListener(ev, (e) => { if (largo && (ev !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6)) { clearTimeout(largo); largo = null; } }));

  busca.addEventListener('input', () => { S.q = busca.value.trim(); pintar(); });
  busca.addEventListener('keydown', (e) => { if (e.key === 'Escape') { busca.value = ''; S.q = ''; pintar(); el.focus(); } });

  // Teclado: 1–5 vistas, n añadir, / buscar, b lista o tablero, t hoy, ← → cambiar de fecha, j k moverse, Intro abrir, Supr borrar.
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey || fichaAbierta()) return;
    const k = e.key;
    if (/^[1-5]$/.test(k)) { irVista(VISTAS[Number(k) - 1][0]); e.preventDefault(); return; }
    if (k === 'n') { rapido.foco(); e.preventDefault(); return; }
    if (k === '/') { busca.focus(); e.preventDefault(); return; }
    if (k === 'b' && CON_TABLERO.has(S.vista)) { el.querySelector(`[data-a=${tablero() ? 'lista' : 'tablero'}]`).click(); return; }
    if (k === 't') { el.querySelector('[data-a=hoy]').click(); return; }
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && S.vista !== 'tareas') { navegar(k === 'ArrowLeft' ? -1 : 1); e.preventDefault(); return; }
    if (k === 'Escape' && S.sel.size) { S.sel.clear(); pintar(); return; }
    const filas = [...cuerpo.querySelectorAll('.ag-row')];
    if (k === 'j' || k === 'k' || k === 'ArrowDown' || k === 'ArrowUp') {
      if (!filas.length) return;
      e.preventDefault();
      let i = filas.findIndex((f) => f.dataset.id === S.foco);
      i = i < 0 ? 0 : Math.max(0, Math.min(filas.length - 1, i + (k === 'j' || k === 'ArrowDown' ? 1 : -1)));
      S.foco = filas[i].dataset.id;
      filas.forEach((f) => f.classList.toggle('foco', f.dataset.id === S.foco));
      filas[i].scrollIntoView({ block: 'nearest' });
      return;
    }
    const it = S.foco && store.byId(S.foco);
    if (!it) return;
    if (k === 'Enter') { abrirFicha(store, folio, it.id, { alCerrar: () => el.focus({ preventScroll: true }) }); e.preventDefault(); }
    if (k === 'Delete' || k === 'Backspace') { store.accion(it, 'eliminar', null, it.kind === 'evento' ? 'Eliminado.' : 'Borrada.'); e.preventDefault(); }
  });

  const quitarArrastre = activarArrastre(el, { contenedor: () => cuerpo.querySelector('.ag-scroll-x') || cuerpo, alSoltar: soltar });
  activarDeslizar(cuerpo, {
    etiqueta: (lado) => ACCIONES_DESLIZ[lado === 'der' ? store.ajustes.deslizarDer : store.ajustes.deslizarIzq] || '',
    accion: (id, lado) => {
      const a = lado === 'der' ? store.ajustes.deslizarDer : store.ajustes.deslizarIzq;
      const it = store.byId(id);
      if (!it || a === 'nada') return;
      store.accion(it, a, null, `${ACCIONES_DESLIZ[a]}.`);
    },
  });

  const quitar = store.on(pintar);
  pintar();
  return {
    destruir() { quitar(); quitarArrastre(); cerrarFicha(); },
    mostrar() { pintar(); },
    foco() { el.focus({ preventScroll: true }); },
    rapido,
  };
}
