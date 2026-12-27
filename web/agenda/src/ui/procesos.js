import P from '../procesos-core.js';
import { esc } from './filas.js';
import { toast } from './toast.js';

// Vista Procesos: centros y actividades del .md de procesos, con sus pasos.
// Pensada para ir rápido: buscador arriba, un toque (o espacio) marca, ⋯ para lo demás, todo con teclado.

const ICO = {
  buscar: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  ojo: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  ojoNo: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
  tabla: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></svg>',
  puntos: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  izq: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  der: '<svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  agenda: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  lapiz: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/></svg>',
  cruz: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  asa: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/></svg>',
  arr: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  abj: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  masIzq: '<svg viewBox="0 0 24 24"><path d="M10 12h10M15 7v10"/><path d="M5 7l-3 5 3 5"/></svg>',
  masDer: '<svg viewBox="0 0 24 24"><path d="M4 12h10M9 7v10"/><path d="M19 7l3 5-3 5"/></svg>',
  sep: '<svg viewBox="0 0 24 24"><path d="M12 3v3M12 10v4M12 18v3"/><path d="M4 9l-2 3 2 3M20 9l2 3-2 3"/></svg>',
};
// Botón pequeño de las cabeceras del modo edición.
const bt = (a, ico, titulo, extra = '') => `<button class="pr-b" data-a="${a}" title="${esc(titulo)}" aria-label="${esc(titulo)}"${extra}>${ICO[ico]}</button>`;
const SIGUIENTE = { pending: 'done', done: 'na', na: 'pending' };
const NOMBRE_DATO = { NUM_PLAN: 'Plan', INIC_FIN: 'Curso', NUM_REFO: 'REFO' };
const TABLAS = [['cen', 'Centros'], ['act', 'Actividades']];

// ---------- lectura de la tabla para la vista ----------
const colsDe = (e) => [e.col, ...e.extras];
const clave = (t, e) => (t.kind === 'act' ? nombreEnt(t, e) : e.name);
function nombreEnt(t, e) {
  if (t.kind !== 'act') return e.name;
  return `${e.name}·${(e.values[0] || {}).text || ''}·${((e.values[1] || {}).text || '').replace(/·+$/, '')}`;
}
function detalleEnt(t, e) {
  const filas = t.rows.filter((r) => r.kind === 'value');
  const con = (v, k) => { const c = filas[k] ? String(filas[k].code || '').replace(/^'/, '').toUpperCase() : ''; return NOMBRE_DATO[c] ? `${NOMBRE_DATO[c]} ${v.text}` : v.text; };
  return e.values.map((v, k) => ({ v, k })).filter((x) => x.v.text && (t.kind !== 'act' || x.k >= 2)).map((x) => con(x.v, x.k)).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
}
const cacheTexto = new WeakMap();
function tipoFila(t, i) {
  const k = P.rowType(t.rows[i]);
  if (k !== 'step') return k;
  let m = cacheTexto.get(t);
  if (!m) cacheTexto.set(t, (m = {}));
  if (!(i in m)) m[i] = t.cols.some((c) => c.kind === 'data' && P.state(t, i, c.idx).state === 'value');
  return m[i] ? 'texto' : 'step';
}
// ¿La celda ya no pide nada? (un importe con solo la previsión de horas aún pide cerrarse)
const cerrada = (s, tp) => s.state === 'done' || (s.state === 'value' && !(tp === 'ens' && P.parseEns(s.text)));
function progreso(t, e) {
  const p = { hechos: 0, total: 0 };
  t.rows.forEach((r, i) => {
    if (r.kind !== 'step') return;
    const tp = tipoFila(t, i);
    for (const c of colsDe(e)) {
      const s = P.state(t, i, c);
      if (s.state === 'none' || s.state === 'na') continue;
      p.total++;
      if (cerrada(s, tp)) p.hechos++;
    }
  });
  return p;
}
function bloques(t) {
  const out = [];
  let cur = null;
  t.rows.forEach((r, i) => {
    if (r.kind === 'process') out.push((cur = { i, name: r.name, items: [] }));
    else if (r.kind === 'sub' || r.kind === 'step') {
      if (!cur) out.push((cur = { i: -1, name: '', items: [] }));
      cur.items.push(i);
    }
  });
  return out;
}
function nombrePonente(t, b, c) {
  return b.items.filter((i) => t.rows[i].kind === 'step').slice(0, 2)
    .map((i) => P.state(t, i, c)).filter((s) => s.state === 'value').map((s) => s.text).join(' ');
}
function valorVisible(s, tp) {
  if (s.state === 'na') return tp === 'ens' ? 'no cobra' : tp === 'desp' ? 'sin desplaz.' : 'no aplica';
  if (tp === 'ens') return s.state === 'pending' ? '' : s.text;
  return s.state === 'value' ? s.text : '';
}
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Letras salteadas: «cdo» encuentra «CAÑODO»; cada palabra de la búsqueda tiene que estar.
function encaja(q, texto) {
  const t = norm(texto).replace(/[·\-_#]+/g, ' ');
  let total = 0;
  for (const tok of norm(q).replace(/[·\-_#]+/g, ' ').split(/\s+/).filter(Boolean)) {
    const i = t.indexOf(tok);
    if (i >= 0) { total += i === 0 || t[i - 1] === ' ' ? 3 : 2; continue; }
    let k = 0;
    for (const ch of t) if (ch === tok[k]) k++;
    if (k < tok.length) return 0;
    total += 1;
  }
  return total;
}

export function montarProcesos(el, ps, folio) {
  const aj = ps.aj;
  const S = { ti: aj.procTabla === 'act' ? 'act' : 'cen', q: '', res: [], act: 0, foco: null, scroll: {}, edit: false, sel: new Set(), ancla: null, arr: null };
  el.classList.add('ag-app', 'pr-app');
  el.tabIndex = -1;
  el.innerHTML = `
    <header class="pr-cab">
      <nav class="ag-vistas" role="tablist">${TABLAS.map(([k, n]) => `<button data-t="${k}" role="tab">${n}</button>`).join('')}</nav>
      <span class="pr-hueco"></span>
      <label class="ag-busca pr-busca">${ICO.buscar}<input type="search" placeholder="Centro, actividad, ponente o paso" aria-label="Buscar en procesos"><kbd>/</kbd></label>
      <button class="ag-ib" data-a="ocultar" aria-pressed="false"></button>
      <button class="ag-ib" data-a="editar" aria-pressed="false"></button>
      <div class="ag-modo" role="group" aria-label="Lista o tabla">
        <button data-a="lista" title="Lista">${ICO.lista}</button><button data-a="tabla" title="Tabla">${ICO.tabla}</button>
      </div>
      <button class="ag-ib" data-a="menu" title="Más" aria-label="Más opciones">${ICO.puntos}</button>
    </header>
    <div class="pr-res" role="listbox" hidden></div>
    <div class="ag-aviso pr-aviso" hidden></div>
    <main class="pr-cuerpo ag-scroll" tabindex="-1"></main>
    <div class="pr-selbar" role="toolbar" aria-label="Casillas elegidas" hidden>
      <span class="pr-sel-n"></span>
      <button class="agf-b pri" data-a="selCiclo" title="Pasa las casillas al siguiente estado (Espacio)">Cambiar</button>
      <button class="agf-b" data-a="selDone" title="Marcarlas como hechas (D)">Hecho</button>
      <button class="agf-b" data-a="selPending" title="Dejarlas pendientes (P)">Pendiente</button>
      <button class="agf-b" data-a="selNa" title="Marcarlas como no aplica (N)">No aplica</button>
      <button class="pr-b" data-a="selNada" title="Quitar la selección (Esc)" aria-label="Quitar la selección">${ICO.cruz}</button>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const cuerpo = $('.pr-cuerpo');
  const busca = $('.pr-busca input');
  const res = $('.pr-res');
  const selbar = $('.pr-selbar');

  const tabla = () => ps.tabla(S.ti) || ps.doc?.tables[0] || null;
  const ent = (t = tabla()) => (t ? t.entities.find((e) => clave(t, e) === aj.procSel?.[t.kind]) || t.entities[0] || null : null);
  const esTabla = () => aj.procVista === 'tabla' || (aj.procVista === 'auto' && el.clientWidth >= (+aj.procAncho || 900));
  const elegirEnt = (t, e) => { aj.procSel = { ...aj.procSel, [t.kind]: clave(t, e) }; ps.guardarAjustes({ procSel: aj.procSel }); };

  // ---------- pintar ----------
  function pintar() {
    const t = tabla();
    el.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-selected', String(t?.kind === b.dataset.t)));
    el.querySelectorAll('[data-t]').forEach((b) => { b.hidden = !ps.tabla(b.dataset.t); });
    const ojo = $('[data-a=ocultar]');
    ojo.innerHTML = aj.procOcultar ? ICO.ojoNo : ICO.ojo;
    ojo.setAttribute('aria-pressed', String(!!aj.procOcultar));
    ojo.title = aj.procOcultar ? 'Enseñar los pasos hechos' : 'Ocultar los pasos hechos';
    ojo.classList.toggle('on', !!aj.procOcultar);
    const lap = $('[data-a=editar]');
    lap.innerHTML = ICO.lapiz;
    lap.setAttribute('aria-pressed', String(S.edit));
    lap.title = S.edit ? 'Terminar el modo edición (E)' : 'Modo edición: columnas y filas (E)';
    lap.classList.toggle('on', S.edit);
    const tab = esTabla();
    $('[data-a=lista]').classList.toggle('on', !tab);
    $('[data-a=tabla]').classList.toggle('on', tab);
    const aviso = $('.pr-aviso');
    const graves = ps.avisos.filter((a) => a.grave);
    aviso.hidden = !ps.error && !ps.avisos.length;
    aviso.innerHTML = ps.error ? `No se ha podido leer: ${esc(ps.error)}`
      : ps.avisos.length ? `⚠ ${plural(ps.avisos.length, 'fila', 'filas')} de las tablas ${graves.length ? 'están rotas' : 'tienen celdas descuadradas'}: <button data-ln="${ps.avisos[0].line}">ir a la primera</button>` : '';
    if (!ps.path || !ps.doc || !t) { cuerpo.innerHTML = sinArchivo(); return; }
    const banda = !S.edit ? '' : tab
      ? `<div class="pr-banda"><b>Modo edición.</b> Cada columna y cada fila tiene sus botones: <i>‹ ›</i> las mueven, <i>⠿</i> se arrastra, <i>＋</i> añade, <i>✎</i> cambia el nombre o los datos, <i>‹¦›</i> añade una separación entre grupos y <i>✕</i> quita (también las separaciones). Todo se puede deshacer. <button class="agf-b" data-a="finFilas">Terminar</button></div>`
      : '<div class="pr-banda"><b>Modo edición.</b> Toca un paso, un proceso o un subproceso para añadir debajo, cambiarlo o quitarlo. Para las columnas, usa el ⋯ de arriba o la vista tabla. <button class="agf-b" data-a="finFilas">Terminar</button></div>';
    // Antes de redibujar se recuerda dónde estaba el foco y cuánto se había desplazado la tabla: si no, cada marca la devolvía arriba.
    const teniaFoco = el.contains(document.activeElement) && document.activeElement !== busca && !!document.activeElement.closest?.('main');
    const sc = cuerpo.scrollTop;
    const tc0 = cuerpo.querySelector('.pr-tabla-c');
    const tcPos = tc0 ? [tc0.scrollTop, tc0.scrollLeft] : null;
    cuerpo.innerHTML = banda + (tab ? vistaTabla(t) : vistaLista(t));
    cuerpo.classList.toggle('pr-modo-tabla', tab);
    cuerpo.classList.toggle('pr-edicion', S.edit);
    cuerpo.scrollTop = sc;
    const tc1 = cuerpo.querySelector('.pr-tabla-c');
    if (tc1 && tcPos) { tc1.scrollTop = tcPos[0]; tc1.scrollLeft = tcPos[1]; }
    if (S.foco) { const f = cuerpo.querySelector(`[data-r="${S.foco.r}"][data-c="${S.foco.c}"]`); if (f && teniaFoco) f.focus({ preventScroll: true }); }
    if (S.q) buscar();
    pintarSel();
  }

  function sinArchivo() {
    return `<div class="pr-vacio"><p>No encuentro el .md de procesos (el de las tablas de centros y de actividades).</p>
      <button class="agf-b" data-a="elegir">Elegir el archivo…</button></div>`;
  }

  // Lista: un centro o una actividad cada vez.
  function vistaLista(t) {
    const e = ent(t);
    if (!e) return '<p class="ag-nada grande">La tabla no tiene columnas.</p>';
    const pr = progreso(t, e);
    const pct = pr.total ? Math.round((pr.hechos / pr.total) * 100) : 100;
    const idx = t.entities.indexOf(e);
    let h = `<div class="pr-ents" role="tablist" aria-label="${t.kind === 'act' ? 'Actividades' : 'Centros'}">${t.entities.map((x) => {
      const p = progreso(t, x);
      const pc = p.total ? (p.hechos / p.total) * 100 : 100;
      return `<button class="pr-ent${x === e ? ' on' : ''}" data-k="${esc(clave(t, x))}" role="tab" aria-selected="${x === e}" title="${esc(nombreEnt(t, x))} · ${p.hechos} de ${p.total}"><span>${esc(t.kind === 'act' ? `${x.name}·${((x.values[1] || {}).text || '').replace(/·+$/, '')}` : x.name)}</span><i style="--p:${pc.toFixed(0)}%;--f:${(pc / 100).toFixed(3)}"></i></button>`;
    }).join('')}</div>
    <section class="pr-ficha">
      <div class="pr-ficha-l1">
        <button class="ag-ib" data-a="ant" aria-label="Anterior"${idx <= 0 ? ' disabled' : ''}>${ICO.izq}</button>
        <h2 class="pr-nombre">${esc(nombreEnt(t, e))}</h2>
        <button class="ag-ib" data-a="sig" aria-label="Siguiente"${idx >= t.entities.length - 1 ? ' disabled' : ''}>${ICO.der}</button>
        <span class="grow"></span>
        <button class="pr-tareas" data-a="tareas" title="Ver sus tareas y eventos en la agenda, al lado">${ICO.agenda}<span>En la agenda</span></button>
      </div>
      <div class="pr-ficha-l2"><span class="pr-det">${esc(detalleEnt(t, e))}</span><span class="grow"></span><span class="pr-cuenta">${pr.hechos} de ${pr.total}</span><span class="pr-pct${pct === 100 ? ' ok' : ''}">${pct}%</span></div>
      <div class="pr-barra"><i style="width:${pct}%"></i></div>
    </section>`;
    const eb = t.kind === 'act' ? P.extraBlockStart(t) : -1;
    let algo = false;
    for (const b of bloques(t)) {
      const esPon = b.i === eb && eb >= 0;
      const cols = esPon ? colsDe(e) : [e.col];
      let filas = '';
      let pend = 0;
      let tot = 0;
      cols.forEach((c, k) => {
        let sub = null;
        let primera = true;
        let parte = '';
        for (const i of b.items) {
          const r = t.rows[i];
          if (r.kind === 'sub') { sub = r.name || ''; if (S.edit && k === 0) { parte += `<div class="pr-sub pr-fila-ed" data-fila="${i}">${esc(sub || 'subproceso')}</div>`; sub = null; } continue; }
          const f = filaPaso(t, i, c);
          if (f.cuenta) tot++;
          if (f.pend) pend++;
          if (!f.html) continue;
          if (sub != null && !primera) parte += `<div class="pr-sub">${esc(sub)}</div>`;
          sub = null;
          primera = false;
          parte += f.html;
        }
        if (esPon && (parte || !aj.procOcultar)) {
          const nom = nombrePonente(t, b, c);
          filas += `<div class="pr-pon"><span>Ponente${cols.length > 1 ? ` ${k + 1}` : ''}${nom ? ` · <b>${esc(nom)}</b>` : ''}</span>${k > 0 ? `<button class="pr-link" data-a="quitarPonente" data-col="${c}">Quitar</button>` : ''}</div>`;
        }
        filas += parte;
      });
      if (esPon) filas += '<button class="pr-link pr-mas-pon" data-a="masPonente">+ Añadir ponente</button>';
      if (!filas && aj.procOcultar) continue;
      algo = true;
      h += `<section class="pr-bloque${pend ? '' : ' completo'}">
        <header${S.edit && b.i >= 0 ? ` class="pr-fila-ed" data-fila="${b.i}"` : ''}><b>${esc(b.name || 'Pasos')}</b><span>${pend ? plural(pend, 'pendiente', 'pendientes') : `${ICO.check} completo`}</span>${tot ? `<i style="--p:${(((tot - pend) / tot) * 100).toFixed(0)}%"></i>` : ''}</header>
        ${filas || '<p class="ag-nada">Todo hecho.</p>'}
      </section>`;
    }
    return algo ? h : `${h}<p class="ag-nada grande">Todo hecho. ${aj.procOcultar ? 'Pulsa el ojo para verlo.' : ''}</p>`;
  }

  function filaPaso(t, i, c) {
    const r = t.rows[i];
    const s = P.state(t, i, c);
    if (s.state === 'none') return { html: '' };
    const tp = tipoFila(t, i);
    const cer = cerrada(s, tp);
    const out = { cuenta: s.state !== 'na', pend: !cer && s.state !== 'na' };
    if (aj.procOcultar && (cer || (s.state === 'na' && aj.procOcultarNA))) return { ...out, html: '' };
    const v = tp === 'step' ? '' : valorVisible(s, tp);
    const cod = aj.procCodigo || !r.desc;
    const st = cer ? 'done' : s.state;
    out.html = `<div class="pr-paso st-${st}${r.dep ? ' dep' : ''}${tp !== 'step' ? ' valor' : ''}" data-r="${i}" data-c="${c}" tabindex="-1" role="checkbox" aria-checked="${cer}">
      <span class="pr-caja">${cer ? ICO.check : s.state === 'na' ? '–' : ''}</span>
      <span class="pr-txt">${esc(r.desc || r.code)}${cod || r.dep ? `<small>${cod ? esc(r.code.replace(/^'/, '')) : ''}${cod && r.dep ? ' · ' : ''}${r.dep ? 'depende de otros' : ''}</small>` : ''}</span>
      ${v ? `<span class="pr-v">${esc(v)}</span>` : ''}
      <button class="pr-mas" data-a="mas" tabindex="-1" aria-label="Más opciones">${ICO.puntos}</button>
    </div>`;
    return out;
  }

  // Tabla: todos los centros o actividades a la vez.
  // Botones de una fila (paso, subproceso o proceso) en el modo edición.
  const herrFila = (i, nombre) => `<div class="pr-fc"><span class="pr-herr"><span class="pr-asa" draggable="true" data-asa="fila" data-fila="${i}" title="Arrastra para mover" aria-label="Arrastrar para mover">${ICO.asa}</span>${bt('filaArr', 'arr', 'Subir', ` data-fila="${i}"`)}${bt('filaAbj', 'abj', 'Bajar', ` data-fila="${i}"`)}</span><span class="pr-fn">${nombre}</span><span class="pr-herr">${bt('filaNueva', 'mas', 'Añadir debajo…', ` data-fila="${i}"`)}${bt('filaEditar', 'lapiz', 'Cambiar el nombre o el código', ` data-fila="${i}"`)}${bt('filaQuitar', 'cruz', 'Quitar esta fila', ` data-fila="${i}"`)}</span></div>`;
  // Botones de una columna (centro o actividad) en el modo edición.
  const herrCol = (t, e) => `<div class="pr-cc"><span class="pr-herr" data-col="${e.col}">${bt('colIzq', 'izq', 'Mover a la izquierda')}<span class="pr-asa" draggable="true" data-asa="col" title="Arrastra para mover la columna" aria-label="Arrastrar para mover">${ICO.asa}</span>${bt('colDer', 'der', 'Mover a la derecha')}</span><span class="pr-cn">${esc(e.name)}</span><span class="pr-herr" data-col="${e.col}">${bt('colNuevaIzq', 'masIzq', `Añadir ${t.kind === 'act' ? 'una actividad' : 'un centro'} a la izquierda…`)}${bt('colEditar', 'lapiz', 'Cambiar el nombre y los datos…')}${bt('colQuitar', 'cruz', 'Quitar la columna…')}${bt('colNuevaDer', 'masDer', `Añadir ${t.kind === 'act' ? 'una actividad' : 'un centro'} a la derecha…`)}${t.kind === 'act' ? bt('colPonente', 'mas', 'Añadir un ponente a esta actividad') : ''}${bt('colSep', 'sep', 'Añadir una separación a la derecha')}</span></div>`;

  function vistaTabla(t) {
    const cols = t.cols.filter((c) => c.kind === 'data' || c.kind === 'gap');
    const sel = ent(t);
    const duenoDe = (c) => t.entities.find((e) => e.col === c || e.extras.includes(c));
    let h = `<div class="pr-tabla-c"><table class="pr-tabla${S.edit ? ' pr-ed' : ''}"><thead><tr><th class="pr-esq">${esc(t.kind === 'act' ? 'Actividades' : 'Centros')}${S.edit ? `<button class="agf-b pri pr-nueva" data-a="colNueva">${ICO.mas} ${t.kind === 'act' ? 'Actividad' : 'Centro'}</button>` : ''}</th>`;
    for (const c of cols) {
      if (c.kind === 'gap') {
        const final = c === cols.filter((x) => x.kind === 'gap').pop() && !cols.some((x) => x.kind === 'data' && x.idx > c.idx);
        h += S.edit && !final ? `<th class="pr-gap pr-gap-ed" data-gap="${c.idx}">${bt('sepQuitar', 'cruz', 'Quitar esta separación', ` data-gap="${c.idx}"`)}</th>` : '<th class="pr-gap"></th>';
        continue;
      }
      const e = duenoDe(c.idx);
      const ext = e && e.col !== c.idx;
      const dentro = ext ? `<small>ponente</small>${S.edit ? bt('quitarPonente', 'cruz', 'Quitar este ponente', ` data-col="${c.idx}"`) : ''}` : S.edit && e ? herrCol(t, e) : esc(c.name);
      h += `<th class="${e === sel ? 'sel' : ''}${ext ? ' ext' : ''}${S.edit ? ' pr-col-ed' : ''}" data-k="${e ? esc(clave(t, e)) : ''}" data-ci="${c.idx}" title="${e ? esc(nombreEnt(t, e)) : ''}">${dentro}</th>`;
    }
    h += '</tr></thead><tbody>';
    const eb = t.kind === 'act' ? P.extraBlockStart(t) : -1;
    t.rows.forEach((r, i) => {
      if (r.kind === 'header' || r.kind === 'md' || r.kind === 'rota') return;
      if (r.kind === 'process') { h += `<tr class="pr-tproc" data-ri="${i}"><th colspan="${cols.length + 1}">${S.edit ? herrFila(i, esc(r.name || 'proceso')) : esc(r.name || '')}</th></tr>`; return; }
      if (r.kind === 'sub') { h += `<tr class="pr-tsub${S.edit ? ' ed' : ''}" data-ri="${i}"><th colspan="${cols.length + 1}">${S.edit ? herrFila(i, esc(r.name || 'subproceso')) : esc(r.name || 'subproceso')}</th></tr>`; return; }
      const tp = r.kind === 'value' ? 'valor' : tipoFila(t, i);
      if (aj.procOcultar && r.kind === 'step' && cols.every((c) => c.kind === 'gap' || ['none', 'done'].includes(P.state(t, i, c.idx).state) || cerrada(P.state(t, i, c.idx), tp) || (aj.procOcultarNA && P.state(t, i, c.idx).state === 'na'))) return;
      const nom = `${esc(r.desc || r.code)}${r.dep ? ' <em>·dep</em>' : ''}`;
      h += `<tr class="${r.kind === 'value' ? 'pr-tval' : ''}" data-ri="${i}"><th title="${esc(r.code)}"${S.edit && r.kind === 'step' ? ' class="pr-fila-ed"' : ''}>${S.edit && r.kind === 'step' ? herrFila(i, nom) : nom}</th>`;
      for (const c of cols) {
        if (c.kind === 'gap') { h += '<td class="pr-gap"></td>'; continue; }
        const s = P.state(t, i, c.idx);
        if (s.state === 'none') { h += '<td></td>'; continue; }
        if (r.kind === 'value') { h += `<td class="v" data-r="${i}" data-c="${c.idx}" tabindex="-1">${esc(s.text)}</td>`; continue; }
        const cer = cerrada(s, tp);
        const txt = tp === 'step' ? '' : valorVisible(s, tp);
        h += `<td class="st-${cer ? 'done' : s.state}${i >= eb && eb >= 0 ? ' pon' : ''}" data-r="${i}" data-c="${c.idx}" tabindex="-1" title="${esc(r.code)}">${txt ? `<span>${esc(txt)}</span>` : cer ? '✓' : s.state === 'na' ? '–' : '<i></i>'}</td>`;
      }
      h += '</tr>';
    });
    return `${h}</tbody></table></div>`;
  }

  // ---------- cambios ----------
  const etiquetaCelda = (t, i, c) => { const e = t.entities.find((x) => x.col === c || x.extras.includes(c)); return e ? nombreEnt(t, e) + (e.col !== c ? ` · ponente ${e.extras.indexOf(c) + 2}` : '') : ''; };
  const marcar = (i, c, st) => ps.hacer((doc) => P.setCell(doc, tabla().index, i, c, { state: st }), st === 'done' ? 'Hecho.' : st === 'na' ? 'Marcado como no aplica.' : 'Pendiente.');
  const poner = (i, c, text, msg = 'Guardado.') => ps.hacer((doc) => P.setCell(doc, tabla().index, i, c, { text }), msg);

  function tocar(i, c) {
    const t = tabla();
    const r = t.rows[i];
    if (r.kind === 'value') { editor(i, c); return; }
    const s = P.state(t, i, c);
    if (s.state === 'none') return;
    S.foco = { r: i, c };
    const tp = tipoFila(t, i);
    if (tp === 'step') return marcar(i, c, SIGUIENTE[s.state] || 'done'); // pendiente → hecho → no aplica → pendiente
    editor(i, c);
  }

  // Menú de un paso (⋯, clic derecho, «m»).
  function menuPaso(i, c, ancla) {
    const t = tabla();
    const r = t.rows[i];
    const s = P.state(t, i, c);
    const tp = r.kind === 'value' ? 'valor' : tipoFila(t, i);
    const op = [];
    if (tp !== 'step') op.push(['Editar el valor…', () => editor(i, c)]);
    if (tp === 'step' && s.state !== 'done') op.push(['Hecho', () => marcar(i, c, 'done')]);
    if (r.kind === 'step' && s.state !== 'pending') op.push(['Pendiente', () => marcar(i, c, 'pending')]);
    if (r.kind === 'step' && s.state !== 'na') op.push([tp === 'ens' ? 'No cobra' : tp === 'desp' ? 'Sin desplazamiento' : 'No aplica', () => marcar(i, c, 'na')]);
    if (tp === 'step') op.push(['Escribir un valor…', () => editor(i, c)]);
    if (r.kind === 'step') op.push([`Este paso en todos ${t.kind === 'act' ? 'las actividades' : 'los centros'}…`, () => pasoTodos(i)]);
    op.push(['Ir a su línea del .md', () => ps.abrirMd(r.line)]);
    menu(op, ancla, `${r.desc || r.code} · ${etiquetaCelda(t, i, c)}`);
  }

  // Menú pequeño junto al elemento (en el móvil, abajo).
  let quitarMenu = null;
  function menu(opciones, ancla, titulo) {
    quitarMenu?.();
    const m = document.createElement('div');
    m.className = 'ag-app pr-menu';
    m.setAttribute('role', 'menu');
    m.innerHTML = `${titulo ? `<div class="pr-menu-t">${esc(titulo)}</div>` : ''}${opciones.map(([n], k) => (n === '-' ? '<hr>' : `<button role="menuitem" data-k="${k}">${esc(n)}</button>`)).join('')}`;
    document.body.appendChild(m);
    const r = (ancla || el).getBoundingClientRect();
    const w = m.offsetWidth;
    const hgt = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
    m.style.top = `${r.bottom + hgt + 8 > innerHeight ? Math.max(8, r.top - hgt - 4) : r.bottom + 4}px`;
    const fuera = (e) => { if (!m.contains(e.target)) cerrar(); };
    const tecla = (e) => {
      const bs = [...m.querySelectorAll('button')];
      const k = bs.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); el.focus({ preventScroll: true }); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); bs[e.key === 'Home' ? 0 : bs.length - 1]?.focus(); }
    };
    function cerrar() { m.remove(); document.removeEventListener('pointerdown', fuera, true); document.removeEventListener('keydown', tecla, true); quitarMenu = null; }
    m.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; cerrar(); opciones[+b.dataset.k][1](); });
    setTimeout(() => { document.addEventListener('pointerdown', fuera, true); document.addEventListener('keydown', tecla, true); m.querySelector('button')?.focus(); }, 0);
    quitarMenu = cerrar;
  }

  // Hoja lateral (en el móvil, abajo): valores, importes, «este paso en todos».
  let quitarHoja = null;
  function hoja(html, montar) {
    quitarHoja?.();
    const fondo = document.createElement('div');
    fondo.className = 'ag-ficha-fondo';
    fondo.innerHTML = `<aside class="ag-ficha ag-app pr-hoja" role="dialog">${html}</aside>`;
    document.body.appendChild(fondo);
    requestAnimationFrame(() => fondo.classList.add('ver'));
    const caja = fondo.firstElementChild;
    const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); } };
    function cerrar() { fondo.classList.remove('ver'); setTimeout(() => fondo.remove(), 160); document.removeEventListener('keydown', tecla, true); quitarHoja = null; el.focus({ preventScroll: true }); }
    fondo.addEventListener('pointerdown', (e) => { if (e.target === fondo) cerrar(); });
    caja.addEventListener('click', (e) => { if (e.target.closest('[data-h=cerrar]')) cerrar(); });
    document.addEventListener('keydown', tecla, true);
    quitarHoja = cerrar;
    montar?.(caja, cerrar);
    setTimeout(() => caja.querySelector('[autofocus]')?.focus(), 60);
    return cerrar;
  }
  const cabHoja = (titulo, sub) => `<header class="agf-cab"><span class="agf-tipo">${esc(titulo)}</span><span class="grow"></span><button class="agf-ib" data-h="cerrar" aria-label="Cerrar">✕</button></header>${sub ? `<p class="pr-hoja-sub">${esc(sub)}</p>` : ''}`;
  const importe = (v) => {
    const n = parseFloat(String(v).trim().replace(',', '.'));
    if (!isFinite(n) || n < 0) throw new Error('Escribe un importe, por ejemplo 42,93');
    return n.toFixed(2).replace('.', ',');
  };

  function editor(i, c) {
    const t = tabla();
    const r = t.rows[i];
    const s = P.state(t, i, c);
    const tp = r.kind === 'value' ? 'valor' : tipoFila(t, i);
    const w = t.cols[c].width;
    const sub = etiquetaCelda(t, i, c);
    if (tp === 'ens') {
      const e = P.parseEns(s.text) || P.parseEns(r.code) || { horas: '', tarifa: +aj.procTarifa || 60 };
      let tarifa = +e.tarifa || 60;
      const imp = s.state === 'value' && !P.parseEns(s.text) ? s.text : '';
      hoja(`${cabHoja(r.desc || 'Importe enseñanzas', sub)}<div class="agf-cuerpo">
        <label class="pr-et">Horas</label><input class="agf-in" data-h="horas" inputmode="decimal" autofocus value="${esc(String(e.horas).replace('.', ','))}">
        <label class="pr-et">Tarifa</label><div class="agr-tipos pr-seg">${[60, 48].map((v) => `<button data-tarifa="${v}" class="${v === tarifa ? 'on' : ''}">${v} €/h</button>`).join('')}</div>
        <p class="pr-res-ens" data-h="res"></p>
        <div class="pr-botones"><button class="agf-b" data-h="prev">Guardar previsión</button><button class="agf-b pri" data-h="cerrarImp">Cerrar con el importe</button></div>
        <label class="pr-et">O el importe a mano</label><input class="agf-in" data-h="imp" inputmode="decimal" value="${esc(imp)}">
        <div class="pr-botones"><button class="agf-b" data-h="impGuardar">Guardar importe</button><button class="agf-b" data-h="na">No cobra</button></div></div>`, (caja, cerrar) => {
        const horas = () => { const n = parseFloat((caja.querySelector('[data-h=horas]').value || '').trim().replace(',', '.')); if (!isFinite(n) || n <= 0) throw new Error('Escribe las horas, por ejemplo 2,5'); return n; };
        const res = () => { try { const txt = P.fmtEns(horas(), tarifa, w); caja.querySelector('[data-h=res]').textContent = `${txt} = ${P.calcEns(txt)} €`; } catch { caja.querySelector('[data-h=res]').textContent = ''; } };
        res();
        caja.addEventListener('input', res);
        caja.addEventListener('click', async (ev) => {
          const b = ev.target.closest('button');
          if (!b) return;
          if (b.dataset.tarifa) { tarifa = +b.dataset.tarifa; caja.querySelectorAll('[data-tarifa]').forEach((x) => x.classList.toggle('on', x === b)); res(); return; }
          try {
            if (b.dataset.h === 'prev') { const txt = P.fmtEns(horas(), tarifa, w); cerrar(); await poner(i, c, txt, `Previsión: ${txt}.`); }
            else if (b.dataset.h === 'cerrarImp') { const txt = P.calcEns(P.fmtEns(horas(), tarifa, w)); cerrar(); await poner(i, c, txt, `Importe: ${txt} €.`); }
            else if (b.dataset.h === 'impGuardar') { const v = importe(caja.querySelector('[data-h=imp]').value); cerrar(); await poner(i, c, v, `Importe: ${v} €.`); }
            else if (b.dataset.h === 'na') { cerrar(); await marcar(i, c, 'na'); }
          } catch (err) { toast(err.message, null, 4000); }
        });
        caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); caja.querySelector(ev.target.dataset.h === 'imp' ? '[data-h=impGuardar]' : '[data-h=prev]').click(); } });
      });
      return;
    }
    const esImporte = tp === 'desp' || tp === 'importe';
    hoja(`${cabHoja(r.desc || r.code, sub)}<div class="agf-cuerpo">
      <label class="pr-et">${esImporte ? 'Importe' : `Valor (hasta ${w} caracteres)`}</label>
      <input class="agf-in" data-h="val" autofocus ${esImporte ? 'inputmode="decimal"' : `maxlength="${w}"`} value="${esc(s.state === 'value' ? s.text : '')}">
      <div class="pr-botones"><button class="agf-b pri" data-h="guardar">Guardar</button>
      ${r.kind === 'step' ? `<button class="agf-b" data-h="pending">Pendiente</button><button class="agf-b" data-h="na">${tp === 'desp' ? 'Sin desplazamiento' : 'No aplica'}</button>` : ''}</div></div>`, (caja, cerrar) => {
      const guardar = async () => {
        try {
          const raw = caja.querySelector('[data-h=val]').value;
          const v = esImporte ? importe(raw) : raw.trim();
          if (!v && r.kind === 'step') throw new Error('Escribe un valor o marca el paso como pendiente.');
          cerrar();
          await poner(i, c, v);
        } catch (err) { toast(err.message, null, 4000); }
      };
      caja.addEventListener('click', async (ev) => {
        const h = ev.target.closest('button')?.dataset.h;
        if (h === 'guardar') guardar();
        else if (h === 'pending' || h === 'na') { cerrar(); await marcar(i, c, h); }
      });
      caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); guardar(); } });
    });
  }

  // Un paso en todos los centros (o actividades): cada toque marca sin salir.
  function pasoTodos(i) {
    const t = tabla();
    const r = t.rows[i];
    hoja(`${cabHoja(r.desc || r.code, `${r.code.replace(/^'/, '')} · en todos ${t.kind === 'act' ? 'las actividades' : 'los centros'}`)}<div class="agf-cuerpo pr-todos"></div>`, (caja) => {
      const pintarTodos = () => {
        const tt = tabla();
        const tp = tipoFila(tt, i);
        caja.querySelector('.pr-todos').innerHTML = tt.entities.flatMap((e) => colsDe(e).map((c, k) => ({ e, c, k }))).map(({ e, c, k }) => {
          const s = P.state(tt, i, c);
          if (s.state === 'none') return '';
          const cer = cerrada(s, tp);
          return `<button class="pr-paso st-${cer ? 'done' : s.state}" data-r="${i}" data-c="${c}"><span class="pr-caja">${cer ? ICO.check : s.state === 'na' ? '–' : ''}</span><span class="pr-txt">${esc(nombreEnt(tt, e))}${k ? ` · ponente ${k + 1}` : ''}</span>${tp !== 'step' ? `<span class="pr-v">${esc(valorVisible(s, tp))}</span>` : ''}</button>`;
        }).join('');
      };
      pintarTodos();
      const quitar = ps.on(() => { if (caja.isConnected) pintarTodos(); else quitar(); });
      caja.addEventListener('click', (ev) => { const b = ev.target.closest('.pr-paso'); if (b) tocar(+b.dataset.r, +b.dataset.c); });
    });
  }

  // ---------- buscador ----------
  function indice() {
    const out = [];
    for (const t of ps.doc?.tables || []) {
      for (const e of t.entities) out.push({ tipo: t.kind === 'act' ? 'Actividad' : 'Centro', t, e, texto: `${nombreEnt(t, e)} ${detalleEnt(t, e)}`, label: nombreEnt(t, e), det: detalleEnt(t, e) });
      const eb = t.kind === 'act' ? P.extraBlockStart(t) : -1;
      if (eb >= 0) {
        const b = bloques(t).find((x) => x.i === eb);
        for (const e of t.entities) colsDe(e).forEach((c) => { const n = nombrePonente(t, b, c); if (n && !/^ponente/i.test(n)) out.push({ tipo: 'Ponente', t, e, texto: n, label: n, det: nombreEnt(t, e) }); });
      }
      const vistos = new Set();
      t.rows.forEach((r, i) => {
        if (r.kind !== 'step' || vistos.has(r.code)) return;
        vistos.add(r.code);
        out.push({ tipo: 'Paso', t, i, texto: `${r.desc} ${r.code}`, label: r.desc || r.code, det: `${r.code.replace(/^'/, '')} · ${t.kind === 'act' ? 'actividades' : 'centros'}` });
      });
    }
    return out;
  }
  function buscar() {
    const q = S.q.trim();
    if (!q) { res.hidden = true; res.innerHTML = ''; S.res = []; return; }
    S.res = indice().map((x) => ({ x, p: encaja(q, x.texto) })).filter((y) => y.p > 0).sort((a, b) => b.p - a.p).slice(0, 30).map((y) => y.x);
    S.act = Math.min(S.act, Math.max(0, S.res.length - 1));
    res.hidden = false;
    const cab = $('.pr-cab');
    res.style.top = `${cab.offsetTop + cab.offsetHeight}px`;
    res.innerHTML = S.res.length ? S.res.map((x, k) => `<button role="option" class="pr-r${k === S.act ? ' on' : ''}" data-k="${k}"><em>${x.tipo}</em><span>${esc(x.label)}</span><small>${esc(x.det || '')}</small></button>`).join('')
      : `<p class="ag-nada">Nada coincide con «${esc(q)}».</p>`;
  }
  function ir(x) {
    limpiarBusca();
    S.ti = x.t.kind;
    ps.guardarAjustes({ procTabla: S.ti });
    if (x.tipo === 'Paso') {
      pintar();
      // En la tabla se va a la fila del paso y se resalta; en la lista se abre el paso en todos los centros.
      const fila = esTabla() ? cuerpo.querySelector(`.pr-tabla td[data-r="${x.i}"]`)?.closest('tr') : null;
      if (fila) destacar([fila.querySelector('th'), ...fila.querySelectorAll('td')], fila);
      else pasoTodos(x.i);
      return;
    }
    elegirEnt(x.t, x.e);
    pintar();
    if (esTabla()) {
      // Se va a la columna del centro / actividad (o de su ponente) y se resalta.
      const k = clave(x.t, x.e);
      const ths = [...cuerpo.querySelectorAll('.pr-tabla thead th[data-k]')].filter((h) => h.dataset.k === k);
      const th = (x.tipo === 'Ponente' ? ths.find((h) => h.classList.contains('ext')) : null) || ths.find((h) => !h.classList.contains('ext')) || ths[0];
      if (th) {
        const idx = th.cellIndex;
        const celdas = [th, ...[...cuerpo.querySelectorAll('.pr-tabla tbody tr')].map((tr) => tr.cells[idx]).filter((c) => c && c.colSpan <= 1)];
        destacar(celdas, th);
      }
      return;
    }
    cuerpo.scrollTop = 0;
    if (x.tipo === 'Ponente') cuerpo.querySelector('.pr-pon')?.scrollIntoView({ block: 'start' });
    primeraFila()?.focus({ preventScroll: true });
  }
  // Lleva a la vista un conjunto de celdas de la tabla y las resalta un par de segundos.
  function destacar(celdas, ancla) {
    const cs = celdas.filter(Boolean);
    ancla?.scrollIntoView({ block: 'center', inline: 'center' });
    cs.forEach((c) => c.classList.add('pr-flash'));
    setTimeout(() => cs.forEach((c) => c.classList.remove('pr-flash')), 2200);
  }
  function limpiarBusca() { busca.value = ''; S.q = ''; S.act = 0; buscar(); }
  busca.addEventListener('input', () => { S.q = busca.value; S.act = 0; buscar(); });
  busca.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!S.res.length) return;
      e.preventDefault();
      S.act = (S.act + (e.key === 'ArrowDown' ? 1 : -1) + S.res.length) % S.res.length;
      res.querySelectorAll('.pr-r').forEach((b, k) => b.classList.toggle('on', k === S.act));
      res.querySelector('.pr-r.on')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); if (S.res[S.act]) ir(S.res[S.act]); }
    else if (e.key === 'Escape') { e.preventDefault(); if (busca.value) limpiarBusca(); else { busca.blur(); primeraFila()?.focus(); } }
  });
  res.addEventListener('pointerdown', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => { if (!res.hidden && !res.contains(e.target) && !e.target.closest('.pr-busca')) res.hidden = true; });
  res.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) ir(S.res[+b.dataset.k]); });
  busca.addEventListener('blur', () => setTimeout(() => { if (!el.contains(document.activeElement) || document.activeElement !== busca) { res.hidden = true; } }, 120));
  busca.addEventListener('focus', () => { if (S.q) buscar(); });

  // ---------- teclado y clics ----------
  const filas = () => [...cuerpo.querySelectorAll('.pr-paso, .pr-tabla td[data-r]')];
  const primeraFila = () => cuerpo.querySelector('.pr-paso.st-pending') || filas()[0];
  const otraEnt = (d) => {
    const t = tabla();
    const e = ent(t);
    const k = t.entities.indexOf(e) + d;
    if (k < 0 || k >= t.entities.length) return;
    elegirEnt(t, t.entities[k]);
    S.foco = null;
    pintar();
    cuerpo.scrollTop = 0;
    cuerpo.querySelector('.pr-ent.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  };
  function menuGeneral(ancla) {
    const t = tabla();
    const e = ent(t);
    const op = [];
    if (e) op.push([`Ver ${t.kind === 'act' ? 'la actividad' : 'el centro'} en la agenda`, () => verEnAgenda(t, e)]);
    op.push(['Agenda y Procesos lado a lado', () => folio.openView('agenda', { split: 'right' })]);
    op.push(['Abrir el .md de procesos', () => ps.abrirMd(e ? t.rows[0].line : null)]);
    op.push(['-']);
    op.push([aj.procCodigo ? 'Ocultar el código de cada paso' : 'Enseñar el código de cada paso', async () => { await ps.guardarAjustes({ procCodigo: !aj.procCodigo }); pintar(); }]);
    op.push([aj.procOcultarNA ? 'Al ocultar, enseñar «no aplica»' : 'Al ocultar, ocultar también «no aplica»', async () => { await ps.guardarAjustes({ procOcultarNA: !aj.procOcultarNA }); pintar(); }]);
    op.push(['Elegir otro .md de procesos…', () => elegirArchivo()]);
    op.push(['-']);
    const que = t.kind === 'act' ? 'actividad' : 'centro';
    op.push([`Añadir ${que}…`, () => nuevaEnt()]);
    if (e) {
      op.push([`Datos de ${nombreEnt(t, e)}…`, () => datosEnt()]);
      op.push([`Mover ${nombreEnt(t, e)}…`, () => moverEnt()]);
      if (t.kind === 'act') op.push(['Añadir ponente a esta actividad', () => ps.hacer((doc) => P.addPonente(doc, e.col), 'Ponente añadido.')]);
    }
    op.push(['Reiniciar año formativo…', () => reiniciar()]);
    op.push([S.edit ? 'Terminar el modo edición' : 'Modo edición (columnas y filas)', () => { S.edit = !S.edit; S.sel.clear(); pintar(); }]);
    if (e) { op.push(['-']); op.push([`Quitar ${nombreEnt(t, e)}…`, () => quitarEnt()]); }
    menu(op, ancla);
  }

  // ---------- estructura: centros, actividades y ponentes ----------
  // Etiquetas de la agenda que aún no están en la tabla (para sugerir al añadir).
  function etiquetasAgenda(kind) {
    const ag = ps.agenda;
    const vistas = new Set();
    for (const x of ag.doc?.yaml?.data?.proyectos || []) vistas.add(String(x).trim());
    for (const m of (ag.texto || '').matchAll(/#-[^\s|,;]+/g)) vistas.add(m[0]);
    return [...vistas].filter((x) => { const p = P.parseTag(x); return p && !!p.tipo === (kind === 'act') && !P.findByTag(ps.doc, x); }).sort((a, b) => a.localeCompare(b, 'es'));
  }
  const opcionesSitio = (t, menos) => {
    const yo = menos != null ? t.entities.find((e) => e.col === menos) : null;
    return P.sitios(t).filter((x) => !yo || (x.antes !== yo && x.tras !== yo))
      .map((x) => `<option value="${x.at}">${esc(x.antes ? `Antes de ${nombreEnt(t, x.antes)}` : `Al final${x.tras ? `, después de ${nombreEnt(t, x.tras)}` : ''}`)}</option>`).join('');
  };

  function nuevaEnt(previo = null) {
    const t = tabla();
    const act = t.kind === 'act';
    const sug = etiquetasAgenda(t.kind);
    const vr = t.rows.filter((r) => r.kind === 'value');
    const campos = (act ? vr.slice(2) : vr).map((r, k) => `<label class="pr-et">${esc(r.code)} (opcional)</label><input class="agf-in" data-v="${act ? k + 2 : k}" maxlength="${t.width}">`).join('');
    hoja(`${cabHoja(act ? 'Añadir actividad' : 'Añadir centro', `Su etiqueta de la agenda, por ejemplo ${act ? '#-ESGUEV·sem·ESCUELA·' : '#-ESGUEV-------------'}`)}<div class="agf-cuerpo">
      <input class="agf-in" data-h="tag" autofocus autocomplete="off" autocapitalize="characters" spellcheck="false" value="#-" list="pr-sug-${t.kind}">
      <datalist id="pr-sug-${t.kind}">${sug.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      ${sug.length ? `<div class="pr-chips">${sug.slice(0, 12).map((x) => `<button class="agr-c" data-sug="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <p class="pr-hoja-sub" data-h="res"></p>
      ${campos}
      <label class="pr-et">Dónde</label>
      <select class="agf-in" data-h="at"><option value="">En su sitio habitual${act ? ' (junto a las de su centro)' : ' (al final)'}</option>${opcionesSitio(t).replace(`value="${previo}"`, `value="${previo}" selected`)}</select>
      <div class="pr-botones"><button class="agf-b pri" data-h="crear">Añadir</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja, cerrar) => {
      const inp = caja.querySelector('[data-h=tag]');
      const leer = () => { let v = inp.value.trim(); if (v && !v.startsWith('#')) v = `#-${v}`; return v; };
      const res = () => {
        const p = P.parseTag(leer());
        caja.querySelector('[data-h=res]').textContent = !p ? '' : act && !p.tipo ? 'Falta el tipo y el título: #-CENTRO·tipo·TÍTULO' : !act && p.tipo ? 'Esa etiqueta es de una actividad; aquí va la de un centro' : act ? `Centro ${p.centro} · tipo ${p.tipo} · título ${p.titulo}` : `Centro ${p.centro}`;
      };
      inp.addEventListener('input', res);
      const crear = async () => {
        const at = caja.querySelector('[data-h=at]').value;
        const vals = {};
        caja.querySelectorAll('[data-v]').forEach((x) => { vals[x.dataset.v] = x.value.trim(); });
        const tag = leer();
        const ok = await ps.hacer((doc) => {
          if (act) return P.addActivity(doc, { tag, refo: vals[2] || '', at: at === '' ? null : +at });
          const values = vr.map((_, k) => vals[k] || '');
          return P.addCenter(doc, { tag, values, at: at === '' ? null : +at });
        }, act ? 'Actividad añadida.' : 'Centro añadido.');
        if (!ok) return;
        cerrar();
        const tt = tabla();
        const x = tt && tt.entities.find((y) => y.tag && P.parseTag(y.tag) && P.findByTag(ps.doc, tag)?.col === y.col);
        if (x) { elegirEnt(tt, x); pintar(); }
      };
      caja.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.sug) { inp.value = b.dataset.sug; res(); inp.focus(); }
        else if (b.dataset.h === 'crear') crear();
        else if (b.dataset.h === 'cerrar') cerrar();
      });
      caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('input')) { ev.preventDefault(); crear(); } });
    });
  }

  function datosEnt(col = null) {
    const t = tabla();
    const e = col != null ? t.entities.find((x) => x.col === col) : ent(t);
    if (!e) return;
    const vr = t.rows.map((r, i) => ({ r, i })).filter((x) => x.r.kind === 'value');
    hoja(`${cabHoja(nombreEnt(t, e), e.tag)}<div class="agf-cuerpo">
      <label class="pr-et">${t.kind === 'act' ? 'Centro' : 'Nombre del centro'}</label><input class="agf-in" data-h="nombre" maxlength="${t.cols[e.col].width}" value="${esc(e.name)}" autocapitalize="characters" spellcheck="false">
      <p class="pr-hoja-sub">Al cambiar el nombre cambia también su etiqueta de la agenda; las tareas que ya la usen no se actualizan solas.</p>
      ${vr.map((x) => `<label class="pr-et">${esc(x.r.desc || x.r.code)}</label><input class="agf-in" data-r="${x.i}" maxlength="${t.cols[e.col].width}" value="${esc(P.state(t, x.i, e.col).text)}">`).join('')}
      <div class="pr-botones"><button class="agf-b pri" data-h="guardar">Guardar</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja, cerrar) => {
      const guardar = async () => {
        const cambios = [...caja.querySelectorAll('input[data-r]')].map((x) => ({ i: +x.dataset.r, v: x.value.trim() })).filter((x) => x.v !== P.state(t, x.i, e.col).text);
        const nombre = caja.querySelector('[data-h=nombre]').value.trim();
        const renombra = nombre !== e.name;
        if (!cambios.length && !renombra) { cerrar(); return; }
        const eraSel = ent(t) === e;
        const ok = await ps.hacer((doc) => {
          let d = doc;
          let out = null;
          if (renombra) { out = P.renameEntity(d, tabla().index, e.col, nombre); d = P.parse(out.text); }
          for (const c of cambios) { out = P.setCell(d, tabla().index, c.i, e.col, { text: c.v }); d = P.parse(out.text); }
          return out;
        }, renombra ? 'Cambiado.' : 'Datos guardados.');
        if (!ok) return;
        cerrar();
        if (renombra && eraSel) { const tt = tabla(); const x = tt?.entities.find((y) => y.col === e.col); if (x) { elegirEnt(tt, x); pintar(); } }
      };
      caja.addEventListener('click', (ev) => { const h = ev.target.closest('button')?.dataset.h; if (h === 'guardar') guardar(); else if (h === 'cerrar') cerrar(); });
      caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); guardar(); } });
    });
  }

  function moverEnt() {
    const t = tabla();
    const e = ent(t);
    hoja(`${cabHoja(`Mover ${nombreEnt(t, e)}`, 'Elige dónde ponerlo. Sus ponentes van con él.')}<div class="agf-cuerpo pr-todos">
      ${P.sitios(t).filter((x) => x.antes !== e && x.tras !== e).map((x) => `<button class="pr-op" data-at="${x.at}">${esc(x.antes ? `Antes de ${nombreEnt(t, x.antes)}` : `Al final${x.tras ? `, después de ${nombreEnt(t, x.tras)}` : ''}`)}</button>`).join('')}</div>`, (caja, cerrar) => {
      caja.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-at]');
        if (!b) return;
        cerrar();
        await ps.hacer((doc) => P.moveEntity(doc, tabla().index, e.col, +b.dataset.at), 'Movido.');
      });
    });
  }

  function quitarEnt(col = null) {
    const t = tabla();
    const e = col != null ? t.entities.find((x) => x.col === col) : ent(t);
    if (!e) return;
    const p = progreso(t, e);
    hoja(`${cabHoja(`Quitar ${nombreEnt(t, e)}`)}<div class="agf-cuerpo">
      <p>Se borra su columna de la tabla${e.extras.length ? ` y la de sus ${plural(e.extras.length, 'ponente más', 'ponentes más')}` : ''}. Tiene ${p.hechos} de ${p.total} pasos hechos. Se puede deshacer justo después.</p>
      <div class="pr-botones"><button class="agf-b pel" data-h="si">Quitar</button><button class="agf-b" data-h="cerrar" autofocus>Cancelar</button></div></div>`, (caja, cerrar) => {
      caja.addEventListener('click', async (ev) => {
        const h = ev.target.closest('button')?.dataset.h;
        if (h === 'cerrar') cerrar();
        if (h !== 'si') return;
        cerrar();
        await ps.hacer((doc) => P.removeEntity(doc, tabla().index, e.col), `${nombreEnt(t, e)} quitado.`);
      });
    });
  }

  // ---------- reiniciar el año formativo ----------
  function grupos(t) {
    const out = [];
    for (const b of bloques(t)) {
      let g = null;
      const abre = (n) => out.push((g = { proc: b.name, sub: n, rows: [] }));
      for (const i of b.items) {
        const r = t.rows[i];
        if (r.kind === 'sub') abre(r.name || '');
        else { if (!g) abre(''); g.rows.push(i); }
      }
    }
    return out.filter((g) => g.rows.length);
  }
  function reiniciar() {
    const t = tabla();
    const gs = grupos(t);
    const filasG = gs.map((g, k) => {
      let n = 0;
      g.rows.forEach((i) => t.cols.forEach((c) => { if (c.kind === 'data' && P.state(t, i, c.idx).state === 'done') n++; }));
      const a = t.rows[g.rows[0]];
      const z = t.rows[g.rows[g.rows.length - 1]];
      const nom = `${g.proc || 'Pasos'}${g.sub ? ` › ${g.sub}` : ''}`;
      return `<label class="pr-chk${n ? '' : ' vacio'}"><input type="checkbox" data-k="${k}"${n ? '' : ' disabled'}><span>${esc(nom)}<small>${esc(a.code.replace(/^'/, ''))}${z !== a ? ` … ${esc(z.code.replace(/^'/, ''))}` : ''} · ${plural(n, 'hecho', 'hechos')}</small></span></label>`;
    }).join('');
    hoja(`${cabHoja('Reiniciar año formativo', `Vuelve a pendiente los pasos hechos de los bloques que elijas, en todas las columnas de ${t.kind === 'act' ? 'Actividades' : 'Centros'}. Respeta «no aplica» y los importes.`)}<div class="agf-cuerpo">${filasG}
      <div class="pr-botones"><button class="agf-b pri" data-h="si">Desmarcar lo elegido</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja, cerrar) => {
      caja.addEventListener('click', async (ev) => {
        const h = ev.target.closest('button')?.dataset.h;
        if (h === 'cerrar') cerrar();
        if (h !== 'si') return;
        const filasR = [...caja.querySelectorAll('input[data-k]:checked')].flatMap((x) => gs[+x.dataset.k].rows);
        if (!filasR.length) { toast('Elige al menos un bloque.', null, 3000); return; }
        cerrar();
        await ps.hacer((doc) => P.resetRows(doc, tabla().index, filasR), 'Pasos desmarcados.');
      });
    });
  }

  // ---------- editar filas (con el ajuste «permitir añadir y quitar filas») ----------
  function menuFila(i, ancla) {
    const t = tabla();
    const r = t.rows[i];
    const nombre = r.kind === 'step' ? r.desc || r.code : r.name || (r.kind === 'sub' ? 'subproceso' : 'proceso');
    menu([
      ['Cambiar el nombre o el código…', () => editarFila(i)],
      ['-'],
      ['Añadir un paso debajo…', () => nuevaFila(i, 'step')],
      ['Añadir un subproceso debajo…', () => nuevaFila(i, 'sub')],
      ['Añadir un proceso debajo…', () => nuevaFila(i, 'process')],
      ['-'],
      [`Quitar esta fila (${r.kind === 'step' ? 'paso' : r.kind === 'sub' ? 'subproceso' : 'proceso'})…`, () => quitarFila(i)],
    ], ancla, nombre);
  }
  function nuevaFila(i, kind) {
    const t = tabla();
    const paso = kind === 'step';
    hoja(`${cabHoja(paso ? 'Paso nuevo' : kind === 'sub' ? 'Subproceso nuevo' : 'Proceso nuevo', `Debajo de «${t.rows[i].desc || t.rows[i].name || t.rows[i].code}»`)}<div class="agf-cuerpo">
      ${paso ? `<label class="pr-et">Código (hasta ${t.width} caracteres; con ' delante si depende de otros)</label><input class="agf-in" data-h="code" autofocus maxlength="${t.width}" autocapitalize="characters" spellcheck="false">
      <label class="pr-et">Descripción</label><input class="agf-in" data-h="desc">` : `<label class="pr-et">Nombre${kind === 'sub' ? ' (opcional)' : ''}</label><input class="agf-in" data-h="name" autofocus>`}
      <div class="pr-botones"><button class="agf-b pri" data-h="si">Añadir</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja, cerrar) => {
      const crear = async () => {
        const v = (k) => caja.querySelector(`[data-h=${k}]`)?.value || '';
        const ok = await ps.hacer((doc) => (paso ? P.addStep(doc, tabla().index, i, { code: v('code').trim(), desc: v('desc') }) : P.addSeparator(doc, tabla().index, i, kind, v('name'))), 'Fila añadida.');
        if (ok) cerrar();
      };
      caja.addEventListener('click', (ev) => { const h = ev.target.closest('button')?.dataset.h; if (h === 'si') crear(); else if (h === 'cerrar') cerrar(); });
      caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); crear(); } });
    });
  }
  function editarFila(i) {
    const t = tabla();
    const r = t.rows[i];
    const paso = r.kind === 'step';
    hoja(`${cabHoja(paso ? 'Cambiar el paso' : r.kind === 'sub' ? 'Cambiar el subproceso' : 'Cambiar el proceso', paso ? 'Si cambias el código, se cambia también en la leyenda y en las casillas pendientes.' : '')}<div class="agf-cuerpo">
      ${paso ? `<label class="pr-et">Código (hasta ${t.width} caracteres)</label><input class="agf-in" data-h="code" autofocus maxlength="${t.width}" autocapitalize="characters" spellcheck="false" value="${esc(r.code)}">
      <label class="pr-et">Descripción</label><input class="agf-in" data-h="desc" value="${esc(r.desc || '')}">` : `<label class="pr-et">Nombre</label><input class="agf-in" data-h="name" autofocus value="${esc(r.name || '')}">`}
      <div class="pr-botones"><button class="agf-b pri" data-h="si">Guardar</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja, cerrar) => {
      const guardar = async () => {
        const v = (k) => caja.querySelector(`[data-h=${k}]`)?.value || '';
        const ok = await ps.hacer((doc) => P.editRow(doc, tabla().index, i, paso ? { code: v('code').trim(), desc: v('desc') } : { name: v('name') }), 'Cambiado.');
        if (ok) cerrar();
      };
      caja.addEventListener('click', (ev) => { const h = ev.target.closest('button')?.dataset.h; if (h === 'si') guardar(); else if (h === 'cerrar') cerrar(); });
      caja.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); guardar(); } });
    });
  }
  function quitarFila(i) {
    const t = tabla();
    const r = t.rows[i];
    let hechos = 0;
    if (r.kind === 'step') t.cols.forEach((c) => { if (c.kind === 'data' && P.state(t, i, c.idx).state === 'done') hechos++; });
    hoja(`${cabHoja('Quitar fila', r.desc || r.name || r.code)}<div class="agf-cuerpo">
      <p>Se borra la fila entera del .md${r.kind === 'step' ? `, en todas las columnas (${plural(hechos, 'celda hecha', 'celdas hechas')})` : ''}. Se puede deshacer justo después.</p>
      <div class="pr-botones"><button class="agf-b pel" data-h="si">Quitar</button><button class="agf-b" data-h="cerrar" autofocus>Cancelar</button></div></div>`, (caja, cerrar) => {
      caja.addEventListener('click', async (ev) => {
        const h = ev.target.closest('button')?.dataset.h;
        if (h === 'cerrar') cerrar();
        if (h !== 'si') return;
        cerrar();
        await ps.hacer((doc) => P.removeRow(doc, tabla().index, i), 'Fila quitada.');
      });
    });
  }
  function verEnAgenda(t, e) {
    const tag = e.tag || P.tagOf(t.kind, e);
    folio.openView('agenda', { split: 'right' });
    ps.agenda.filtrar?.(tag.replace(/[-·]+$/, ''));
  }
  async function elegirArchivo() {
    const mds = folio.vault.files().filter((f) => /\.md$/i.test(f));
    const f = await folio.ui.suggest(mds, { placeholder: 'El .md de procesos…' });
    if (!f) return;
    await ps.guardarAjustes({ procArchivo: f });
    await ps.elegirArchivo();
  }


  // ---------- modo edición: columnas y filas ----------
  const sitioDe = (t, e) => P.sitios(t).findIndex((x) => x.antes === e);
  async function moverCol(col, dir) {
    const t = tabla();
    const e = t.entities.find((x) => x.col === col);
    const ss = P.sitios(t);
    const k = sitioDe(t, e);
    if (!e || k < 0) return;
    const a = ss[k + dir * (dir < 0 ? 1 : 1)];
    if (dir < 0) {
      if (k === 0) { toast('Ya está la primera.'); return; }
      await ps.hacer((doc) => P.moveEntity(doc, tabla().index, col, ss[k - 1].at), 'Columna movida.');
    } else if (a && a.antes) await ps.hacer((doc) => P.moveEntity(doc, tabla().index, a.antes.col, col), 'Columna movida.');
    else if (ss[k + 2]) await ps.hacer((doc) => P.moveEntity(doc, tabla().index, col, ss[k + 2].at), 'Columna movida.');
    else toast('Ya está la última.');
    S.foco = null;
  }
  async function accionEdicion(b, t) {
    const a = b.dataset.a;
    const tt = tabla();
    const col = b.closest('[data-col]') ? +b.closest('[data-col]').dataset.col : null;
    const fila = b.dataset.fila != null ? +b.dataset.fila : null;
    if (a === 'colIzq') await moverCol(col, -1);
    else if (a === 'colDer') await moverCol(col, 1);
    else if (a === 'colNuevaIzq') nuevaEnt(col);
    else if (a === 'colNuevaDer') {
      const e = tt.entities.find((x) => x.col === col);
      const sig = P.sitios(tt)[sitioDe(tt, e) + 1];
      nuevaEnt(sig ? sig.at : null);
    } else if (a === 'colNueva') nuevaEnt();
    else if (a === 'colEditar') datosEnt(col);
    else if (a === 'colQuitar') quitarEnt(col);
    else if (a === 'colPonente') await ps.hacer((doc) => P.addPonente(doc, col), 'Ponente añadido.');
    else if (a === 'colSep') {
      const e = tt.entities.find((x) => x.col === col);
      if (e) await ps.hacer((doc) => P.addGap(doc, tabla().index, Math.max(e.col, ...e.extras) + 1), 'Separación añadida.');
    } else if (a === 'sepQuitar') await ps.hacer((doc) => P.removeGap(doc, tabla().index, +b.dataset.gap), 'Separación quitada.');
    else if (a === 'quitarPonente') {
      const c = +b.dataset.col;
      if (await folio.ui.confirm('¿Quitar este ponente? Se borra su columna de la tabla.', { aceptar: 'Quitar', peligro: true })) await ps.hacer((doc) => P.removePonente(doc, c), 'Ponente quitado.');
    } else if (a === 'filaArr') await ps.hacer((doc) => P.moverFila(doc, tabla().index, fila, -1), 'Fila movida.');
    else if (a === 'filaAbj') await ps.hacer((doc) => P.moverFila(doc, tabla().index, fila, 1), 'Fila movida.');
    else if (a === 'filaNueva') menuFila(fila, b);
    else if (a === 'filaEditar') editarFila(fila);
    else if (a === 'filaQuitar') quitarFila(fila);
    else if (a === 'finFilas') { S.edit = false; pintar(); }
  }

  // Arrastrar columnas y filas por el asa ⠿.
  const entDeCol = (t, ci) => t.entities.find((e) => e.col === ci || e.extras.includes(ci));
  const limpiarDrop = () => cuerpo.querySelectorAll('.pr-drop-antes, .pr-drop-despues').forEach((x) => x.classList.remove('pr-drop-antes', 'pr-drop-despues'));
  cuerpo.addEventListener('dragstart', (e) => {
    const asa = e.target.closest?.('.pr-asa[draggable]');
    if (!asa || !S.edit) return;
    const col = asa.closest('[data-col]');
    S.arr = asa.dataset.asa === 'col' ? { tipo: 'col', id: +col.dataset.col } : { tipo: 'fila', id: +asa.dataset.fila };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'x');
  });
  cuerpo.addEventListener('dragend', () => { S.arr = null; limpiarDrop(); });
  cuerpo.addEventListener('dragover', (e) => {
    if (!S.arr) return;
    const x = S.arr.tipo === 'col' ? e.target.closest('thead th[data-ci]') : e.target.closest('tbody tr[data-ri]');
    if (!x) return;
    e.preventDefault();
    limpiarDrop();
    const r = x.getBoundingClientRect();
    const antes = S.arr.tipo === 'col' ? e.clientX < r.left + r.width / 2 : e.clientY < r.top + r.height / 2;
    x.classList.add(antes ? 'pr-drop-antes' : 'pr-drop-despues');
  });
  cuerpo.addEventListener('drop', async (e) => {
    if (!S.arr) return;
    const arr = S.arr;
    const x = arr.tipo === 'col' ? e.target.closest('thead th[data-ci]') : e.target.closest('tbody tr[data-ri]');
    if (!x) return;
    e.preventDefault();
    const antes = x.classList.contains('pr-drop-antes');
    limpiarDrop();
    S.arr = null;
    const t = tabla();
    if (arr.tipo === 'col') {
      const dest = entDeCol(t, +x.dataset.ci);
      const orig = t.entities.find((y) => y.col === arr.id);
      if (!dest || !orig || dest === orig) return;
      const ss = P.sitios(t);
      if (antes) await ps.hacer((doc) => P.moveEntity(doc, tabla().index, orig.col, dest.col), 'Columna movida.');
      else {
        const sig = ss[sitioDe(t, dest) + 1];
        if (!sig) { toast('Ahí al final no se puede soltar; mueve la otra columna hacia la izquierda.'); return; }
        await ps.hacer((doc) => P.moveEntity(doc, tabla().index, orig.col, sig.at), 'Columna movida.');
      }
    } else {
      const i2 = +x.dataset.ri;
      const orig = t.rows[arr.id];
      if (!orig || i2 === arr.id) return;
      const destino = antes ? i2 : t.rows[i2].kind !== 'step' && orig.kind === 'process' ? P.blockEnd(t, i2) : i2 + 1;
      await ps.hacer((doc) => P.moveRows(doc, tabla().index, arr.id, destino), 'Fila movida.');
    }
  });

  // ---------- teclado en la tabla y selección de varias casillas ----------
  const clv = (r, c) => `${r},${c}`;
  const esPaso = (td) => td && td.dataset.r != null && !td.classList.contains('v') && /\bst-(pending|done|na)\b/.test(td.className);
  function grid() {
    const rows = [];
    cuerpo.querySelectorAll('.pr-tabla tbody tr[data-ri]').forEach((tr) => {
      const m = new Map();
      tr.querySelectorAll('td[data-r]').forEach((td) => m.set(+td.dataset.c, td));
      if (m.size) rows.push({ r: +tr.dataset.ri, m });
    });
    const cs = [...new Set(rows.flatMap((x) => [...x.m.keys()]))].sort((a, b) => a - b);
    return { rows, cs };
  }
  function pintarSel() {
    cuerpo.querySelectorAll('td.sel-cel').forEach((x) => { x.classList.remove('sel-cel'); x.removeAttribute('aria-selected'); });
    const ok = new Set();
    for (const k of S.sel) {
      const [r, c] = k.split(',');
      const td = cuerpo.querySelector(`td[data-r="${r}"][data-c="${c}"]`);
      if (esPaso(td)) { td.classList.add('sel-cel'); td.setAttribute('aria-selected', 'true'); ok.add(k); }
    }
    S.sel = ok;
    selbar.hidden = !ok.size;
    selbar.querySelector('.pr-sel-n').textContent = plural(ok.size, 'casilla elegida', 'casillas elegidas');
  }
  function rect(a, b) {
    const { rows, cs } = grid();
    const ra = rows.findIndex((x) => x.r === a.r), rb = rows.findIndex((x) => x.r === b.r);
    const ca = cs.indexOf(a.c), cb = cs.indexOf(b.c);
    if (ra < 0 || rb < 0 || ca < 0 || cb < 0) return;
    S.sel = new Set();
    for (let i = Math.min(ra, rb); i <= Math.max(ra, rb); i++) for (let j = Math.min(ca, cb); j <= Math.max(ca, cb); j++) { const td = rows[i].m.get(cs[j]); if (esPaso(td)) S.sel.add(clv(rows[i].r, cs[j])); }
    pintarSel();
  }
  const ponerFoco = (td) => { if (!td) return; td.focus({ preventScroll: true }); td.scrollIntoView({ block: 'nearest', inline: 'nearest' }); S.foco = { r: +td.dataset.r, c: +td.dataset.c }; };
  const tdActual = () => document.activeElement?.closest?.('td[data-r][data-c]');
  function selColumna(ci, suma) {
    if (!suma) S.sel = new Set();
    cuerpo.querySelectorAll(`.pr-tabla td[data-c="${ci}"]`).forEach((td) => { if (esPaso(td)) S.sel.add(clv(td.dataset.r, ci)); });
    pintarSel();
  }
  function selFilaTh(tr, suma) {
    const t = tabla();
    const i = +tr.dataset.ri;
    const hasta = t.rows[i].kind === 'step' || t.rows[i].kind === 'value' ? i + 1 : P.blockEnd(t, i);
    if (!suma) S.sel = new Set();
    cuerpo.querySelectorAll('.pr-tabla tbody tr[data-ri]').forEach((x) => { const n = +x.dataset.ri; if (n >= i && n < hasta) x.querySelectorAll('td[data-r]').forEach((td) => { if (esPaso(td)) S.sel.add(clv(td.dataset.r, td.dataset.c)); }); });
    pintarSel();
  }
  function selTodo() {
    S.sel = new Set();
    cuerpo.querySelectorAll('.pr-tabla td[data-r]').forEach((td) => { if (esPaso(td)) S.sel.add(clv(td.dataset.r, td.dataset.c)); });
    pintarSel();
  }
  const estadoDe = (k) => { const [r, c] = k.split(',').map(Number); return P.state(tabla(), r, c).state; };
  // st: 'done' | 'pending' | 'na' | null (null = pasar al siguiente estado, a partir de la casilla de referencia)
  async function aplicarSel(st) {
    if (!S.sel.size) return;
    const lista = [...S.sel];
    const ref = tdActual() && S.sel.has(clv(tdActual().dataset.r, tdActual().dataset.c)) ? clv(tdActual().dataset.r, tdActual().dataset.c) : lista[0];
    const nuevo = st || SIGUIENTE[estadoDe(ref)] || 'done';
    const cambios = lista.map((k) => { const [r, c] = k.split(',').map(Number); return { r, c, state: nuevo }; });
    const n = cambios.length;
    await ps.hacer((doc) => P.setCells(doc, tabla().index, cambios), `${plural(n, 'casilla', 'casillas')} · ${nuevo === 'done' ? 'hecho' : nuevo === 'na' ? 'no aplica' : 'pendiente'}.`);
  }
  const accionSel = (a) => {
    if (a === 'selNada') { S.sel = new Set(); pintarSel(); return; }
    aplicarSel(a === 'selDone' ? 'done' : a === 'selPending' ? 'pending' : a === 'selNa' ? 'na' : null);
  };
  function clicCelda(e, td) {
    if (S.arrastrado) return;
    const r = +td.dataset.r, c = +td.dataset.c;
    if (td.classList.contains('v')) { S.sel = new Set(); pintarSel(); tocar(r, c); return; }
    S.foco = { r, c };
    if (e.shiftKey && S.ancla) { rect(S.ancla, { r, c }); return; }
    if (e.ctrlKey || e.metaKey || (S.sel.size && e.pointerType === 'touch') || (S.sel.size && S.tactil)) {
      const k = clv(r, c);
      if (S.sel.has(k)) S.sel.delete(k); else S.sel.add(k);
      S.ancla = { r, c };
      pintarSel();
      return;
    }
    S.ancla = { r, c };
    if (S.sel.size) { S.sel = new Set(); pintarSel(); }
    tocar(r, c);
  }
  // Arrastrar con el ratón elige un rectángulo; en el móvil, una pulsación larga empieza la selección.
  let pulsa = null;
  cuerpo.addEventListener('pointerdown', (e) => {
    const td = e.target.closest('td[data-r][data-c]');
    if (!td || !esTabla() || e.button !== 0 || td.classList.contains('v')) return;
    S.tactil = e.pointerType === 'touch';
    pulsa = { r: +td.dataset.r, c: +td.dataset.c, x: e.clientX, y: e.clientY, mov: false, td };
    if (S.tactil) pulsa.timer = setTimeout(() => { if (!pulsa || pulsa.mov) return; S.sel.add(clv(pulsa.r, pulsa.c)); S.ancla = { r: pulsa.r, c: pulsa.c }; S.arrastrado = true; pintarSel(); navigator.vibrate?.(15); }, 450);
  });
  cuerpo.addEventListener('pointermove', (e) => {
    if (!pulsa) return;
    if (Math.hypot(e.clientX - pulsa.x, e.clientY - pulsa.y) > 8) { pulsa.mov = true; clearTimeout(pulsa.timer); }
    if (S.tactil || !pulsa.mov || e.buttons !== 1) return;
    const td = document.elementFromPoint(e.clientX, e.clientY)?.closest('td[data-r][data-c]');
    if (!td || td.classList.contains('v')) return;
    S.ancla = { r: pulsa.r, c: pulsa.c };
    rect(S.ancla, { r: +td.dataset.r, c: +td.dataset.c });
    S.arrastrado = true;
  });
  const sueltaPuntero = () => { if (!pulsa) return; clearTimeout(pulsa.timer); pulsa = null; if (S.arrastrado) setTimeout(() => { S.arrastrado = false; }, 0); };
  cuerpo.addEventListener('pointerup', sueltaPuntero);
  cuerpo.addEventListener('pointercancel', sueltaPuntero);

  el.addEventListener('click', async (e) => {
    const t = e.target;
    const ln = t.closest('.pr-aviso [data-ln]');
    if (ln) { ps.abrirMd(+ln.dataset.ln); return; }
    const ac = t.closest('.pr-b[data-a], .pr-nueva[data-a]');
    if (ac && S.edit) { await accionEdicion(ac, t); return; }
    const tb = t.closest('[data-t]');
    if (tb) { S.ti = tb.dataset.t; S.foco = null; ps.guardarAjustes({ procTabla: S.ti }); pintar(); cuerpo.scrollTop = 0; return; }
    const cab = t.closest('.pr-tabla thead th[data-ci]');
    if (cab && !S.edit && (e.ctrlKey || e.metaKey || e.shiftKey)) { selColumna(+cab.dataset.ci, e.ctrlKey || e.metaKey); return; }
    const filaTh = t.closest('.pr-tabla tbody th');
    if (filaTh && !S.edit) { selFilaTh(filaTh.closest('tr'), e.ctrlKey || e.metaKey || e.shiftKey); return; }
    const entB = !S.edit && t.closest('.pr-ent, .pr-tabla th[data-k]');
    if (entB && entB.dataset.k) {
      const tt = tabla();
      const x = tt.entities.find((y) => clave(tt, y) === entB.dataset.k);
      if (x) { elegirEnt(tt, x); if (entB.matches('th')) { await ps.guardarAjustes({ procVista: 'lista' }); } pintar(); cuerpo.scrollTop = 0; }
      return;
    }
    const ed = S.edit && !esTabla() && t.closest('[data-fila], .pr-paso[data-r]');
    if (ed) { menuFila(+(ed.dataset.fila ?? ed.dataset.r), ed); return; }
    const a = t.closest('[data-a]')?.dataset.a;
    if (a === 'finFilas') { S.edit = false; pintar(); return; }
    if (a === 'editar') { S.edit = !S.edit; S.sel.clear(); pintar(); return; }
    if (a && a.startsWith('sel')) { accionSel(a); return; }
    if (a === 'masPonente') { const tt = tabla(); await ps.hacer((doc) => P.addPonente(doc, ent(tt).col), 'Ponente añadido.'); return; }
    if (a === 'quitarPonente') {
      const col = +t.closest('[data-col]').dataset.col;
      if (await folio.ui.confirm('¿Quitar este ponente? Se borra su columna de la tabla.', { aceptar: 'Quitar', peligro: true })) await ps.hacer((doc) => P.removePonente(doc, col), 'Ponente quitado.');
      return;
    }
    const fila = t.closest('[data-r][data-c]');
    if (a === 'mas' && fila) { menuPaso(+fila.dataset.r, +fila.dataset.c, t.closest('[data-a]')); return; }
    if (fila && fila.matches('td') && esTabla()) { clicCelda(e, fila); return; }
    if (fila) { tocar(+fila.dataset.r, +fila.dataset.c); return; }
    if (a === 'ocultar') { await ps.guardarAjustes({ procOcultar: !aj.procOcultar }); pintar(); return; }
    if (a === 'lista' || a === 'tabla') { await ps.guardarAjustes({ procVista: a }); pintar(); return; }
    if (a === 'menu') { menuGeneral(t.closest('[data-a]')); return; }
    if (a === 'ant' || a === 'sig') { otraEnt(a === 'ant' ? -1 : 1); return; }
    if (a === 'tareas') { const tt = tabla(); verEnAgenda(tt, ent(tt)); return; }
    if (a === 'elegir') { elegirArchivo(); }
  });
  el.addEventListener('contextmenu', (e) => {
    const fila = e.target.closest('[data-r][data-c]');
    if (!fila) return;
    e.preventDefault();
    menuPaso(+fila.dataset.r, +fila.dataset.c, fila);
  });
  el.addEventListener('keydown', (e) => {
    if (e.target === busca || e.target.closest('input, textarea, select')) return;
    const tab = esTabla();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a' && tab && !e.target.closest('.pr-res')) { e.preventDefault(); selTodo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === '/') { e.preventDefault(); busca.focus(); busca.select(); return; }
    if (k === 'e') { e.preventDefault(); S.edit = !S.edit; S.sel = new Set(); pintar(); return; }
    if (k === 'h') { e.preventDefault(); ps.guardarAjustes({ procOcultar: !aj.procOcultar }).then(pintar); return; }
    const act = document.activeElement?.closest?.('[data-r][data-c]');
    const estado = k === 'd' ? 'done' : k === 'p' ? 'pending' : k === 'n' ? 'na' : null;
    if (estado) {
      if (tab && S.sel.size) { e.preventDefault(); aplicarSel(estado); }
      else if (act && esPaso(act) || act?.classList.contains('pr-paso')) { e.preventDefault(); marcar(+act.dataset.r, +act.dataset.c, estado); }
      return;
    }
    if (k === 'Escape' && S.sel.size) { e.preventDefault(); S.sel = new Set(); pintarSel(); return; }
    if ((k === 'm' || k === 'ContextMenu') && act) { e.preventDefault(); menuPaso(+act.dataset.r, +act.dataset.c, act); return; }
    if (tab) {
      const { rows, cs } = grid();
      if (!rows.length) return;
      const nav = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'j', 'k', 'Home', 'End', 'PageDown', 'PageUp'].includes(k);
      if (nav) {
        e.preventDefault();
        const td0 = tdActual();
        let ri = td0 ? rows.findIndex((x) => x.r === +td0.dataset.r) : -1;
        let ci = td0 ? cs.indexOf(+td0.dataset.c) : -1;
        if (ri < 0 || ci < 0) {
          const f = S.foco ? rows.findIndex((x) => x.r === S.foco.r) : -1;
          const ini = f >= 0 ? f : rows.findIndex((x) => [...x.m.values()].some((td) => td.classList.contains('st-pending')));
          ri = ini >= 0 ? ini : 0;
          const cc = S.foco ? cs.indexOf(S.foco.c) : -1;
          ci = cc >= 0 && rows[ri].m.has(cs[cc]) ? cc : Math.max(0, cs.findIndex((c) => rows[ri].m.has(c)));
        } else {
          const vert = (d) => { let n = ri + d; while (n >= 0 && n < rows.length && !rows[n].m.has(cs[ci])) n += d; if (n >= 0 && n < rows.length) ri = n; };
          const horiz = (d) => { let n = ci + d; while (n >= 0 && n < cs.length && !rows[ri].m.has(cs[n])) n += d; if (n >= 0 && n < cs.length) ci = n; };
          if (k === 'ArrowDown' || k === 'j') vert(1);
          else if (k === 'ArrowUp' || k === 'k') vert(-1);
          else if (k === 'ArrowLeft') horiz(-1);
          else if (k === 'ArrowRight') horiz(1);
          else if (k === 'PageDown') for (let q = 0; q < 10; q++) vert(1);
          else if (k === 'PageUp') for (let q = 0; q < 10; q++) vert(-1);
          else if (k === 'Home') { ci = cs.findIndex((c) => rows[ri].m.has(c)); }
          else if (k === 'End') { for (let n = cs.length - 1; n >= 0; n--) if (rows[ri].m.has(cs[n])) { ci = n; break; } }
        }
        const td = rows[ri].m.get(cs[ci]);
        if (!td) return;
        const pos = { r: +td.dataset.r, c: +td.dataset.c };
        if (e.shiftKey) { if (!S.ancla) S.ancla = td0 ? { r: +td0.dataset.r, c: +td0.dataset.c } : pos; ponerFoco(td); rect(S.ancla, pos); }
        else { S.ancla = pos; if (S.sel.size) { S.sel = new Set(); pintarSel(); } ponerFoco(td); }
        return;
      }
      if ((k === ' ' || k === 'Enter') && (S.sel.size || act)) {
        e.preventDefault();
        if (S.sel.size) aplicarSel(null);
        else tocar(+act.dataset.r, +act.dataset.c);
      }
      return;
    }
    const fs = filas();
    const kk = act ? fs.indexOf(act) : -1;
    const foco = (n) => { const f = fs[Math.max(0, Math.min(fs.length - 1, n))]; if (f) { f.tabIndex = -1; f.focus(); f.scrollIntoView({ block: 'nearest' }); S.foco = { r: +f.dataset.r, c: +f.dataset.c }; } };
    if (k === 'ArrowDown' || k === 'j') { e.preventDefault(); foco(kk + 1); }
    else if (k === 'ArrowUp' || k === 'k') { e.preventDefault(); foco(kk < 0 ? 0 : kk - 1); }
    else if ((k === ' ' || k === 'Enter') && act) { e.preventDefault(); tocar(+act.dataset.r, +act.dataset.c); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); otraEnt(k === 'ArrowLeft' ? -1 : 1); }
  });

  const quitar = ps.on(pintar);
  const ro = new ResizeObserver(() => { if (aj.procVista === 'auto') { const ahora = esTabla(); if (ahora !== cuerpo.classList.contains('pr-modo-tabla')) pintar(); } });
  ro.observe(el);
  pintar();
  if (aj.procBuscadorFoco && !matchMedia('(pointer: coarse)').matches) setTimeout(() => busca.focus({ preventScroll: true }), 60);
  return () => { quitar(); ro.disconnect(); quitarMenu?.(); quitarHoja?.(); };
}
