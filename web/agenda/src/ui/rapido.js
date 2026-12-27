import C from '../agenda-core.js';
import { esc } from './filas.js';
import { hoy, personasDe, proyectosDe, shortCode, fechaRel } from '../modelo.js';

// Sugerencias al escribir # (proyectos) o @ (personas y fechas: «@mañana», «@lunes», «@15/12») en un campo de texto.
// Tab o Intro eligen; Esc cierra. Las fechas se escriben como AAAA-MM-DD, que entienden la barra de añadir y la ficha.
export function autocompletar(campo, store, modo = 'rapido') {
  let lista = null, items = [], sel = 0, token = null;
  const cerrar = () => { lista?.remove(); lista = null; delete campo.dataset.sugiriendo; };
  const tokenActual = () => {
    const pos = campo.selectionStart, antes = campo.value.slice(0, pos);
    const m = /(^|\s)([#@])([^\s#@]*)$/.exec(antes);
    return m ? { tipo: m[2], q: m[3], desde: pos - m[3].length - 1, hasta: pos } : null;
  };
  const pintar = () => {
    if (!lista) { lista = document.createElement('div'); lista.className = 'ag-sug'; document.body.appendChild(lista); }
    const r = campo.getBoundingClientRect();
    lista.style.left = `${Math.max(6, r.left)}px`;
    lista.style.width = `${Math.min(420, Math.max(240, r.width))}px`;
    const abajo = window.innerHeight - r.bottom > 220;
    lista.style.top = abajo ? `${r.bottom + 4}px` : '';
    lista.style.bottom = abajo ? '' : `${window.innerHeight - r.top + 4}px`;
    lista.innerHTML = items.map((x, i) => `<button class="${i === sel ? 'on' : ''}" data-i="${i}">${x.fecha ? `<b>📅 ${esc(x.etiqueta)}</b><small>${esc(x.fecha)}</small>` : token.tipo === '#' ? `<b>${esc(shortCode(x))}</b><small>${esc(x)}</small>` : `<b>@${esc(x)}</b>`}</button>`).join('');
    campo.dataset.sugiriendo = '1';
    lista.children[sel]?.scrollIntoView({ block: 'nearest' }); // la elegida siempre a la vista
  };
  // En la ficha (línea «#proyecto @persona | asunto») la persona va con su nombre completo; en la barra de añadir,
  // con las primeras palabras que la distinguen sin espacios («@JavierTorres»), que es lo que reconoce el lector rápido.
  const corto = (x) => {
    const pals = x.split(/\s+/), todas = personasDe(store.doc);
    for (let k = 1; k <= pals.length; k++) {
      const t = pals.slice(0, k).join('');
      if (todas.filter((p) => C.foldKey(p).startsWith(C.foldKey(t)) || C.fold(p).split(/[\s·/]+/).some((w) => w.startsWith(C.fold(t)))).length === 1) return t;
    }
    return pals.join('');
  };
  const elegir = (i) => {
    const x = items[i]; if (x == null || !token) return;
    const ins = x.fecha ? `${x.fecha} ` : token.tipo === '#' ? `${x} ` : `@${modo === 'linea' ? x : corto(x)} `;
    campo.value = campo.value.slice(0, token.desde) + ins + campo.value.slice(token.hasta);
    const pos = token.desde + ins.length;
    campo.setSelectionRange(pos, pos);
    cerrar();
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.focus();
  };
  campo.addEventListener('input', () => {
    token = tokenActual();
    if (!token || !store.doc) return cerrar();
    const fuente = token.tipo === '#' ? proyectosDe(store.doc) : personasDe(store.doc);
    items = fuente.map((x) => ({ x, s: token.q ? C.fuzzyScore(token.q, token.tipo === '#' ? x.replace(/^#/, '') : x) : 1 })).filter((y) => y.s > 0)
      .sort((a, b) => b.s - a.s).slice(0, 8).map((y) => y.x);
    if (token.tipo === '@') items = [...fechasDe(token.q), ...items];
    sel = 0;
    if (!items.length) return cerrar();
    pintar();
  });
  campo.addEventListener('keydown', (e) => {
    if (!lista) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; pintar(); }
    else if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); elegir(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); }
  }, true);
  campo.addEventListener('blur', () => setTimeout(cerrar, 150));
  document.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('.ag-sug button'); if (b && lista?.contains(b)) { e.preventDefault(); elegir(Number(b.dataset.i)); } }, true);
}

const TIPOS = [['', 'Auto'], ['tarea', 'Tarea'], ['evento', 'Evento'], ['espera', 'En espera'], ['difusion', 'Difusión']];

const PALABRAS = ['hoy', 'manana', 'pasado manana', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo', 'proxima semana'];
// Fechas que se pueden ofrecer tras «@»: sin texto, hoy y mañana; con texto, lo que entienda el lector de fechas.
function fechasDe(q) {
  const T = hoy();
  const etiqueta = (d) => `${fechaRel(d, T)}${C.diffDays(T, d) > 1 || C.diffDays(T, d) < 0 ? '' : ` · ${C.fechaCorta ? C.fechaCorta(d, T) : d}`}`;
  if (!q) return [T, C.addDays ? C.addDays(T, 1) : null].filter(Boolean).map((d) => ({ fecha: d, etiqueta: etiqueta(d) }));
  const f = C.fold(q.replace(/_/g, ' '));
  const r = C.findDate(f, T);
  if (r && r.date && r.from === 0 && r.to >= f.length) return [{ fecha: r.date, etiqueta: etiqueta(r.date) }];
  // A medio escribir: «@mar» → martes, «@ma» → mañana, martes…
  if (f.length < 2) return [];
  const vistas = new Set();
  return PALABRAS.filter((w) => w.startsWith(f)).map((w) => C.findDate(w, T)?.date).filter((d) => d && !vistas.has(d) && vistas.add(d)).slice(0, 3)
    .map((d) => ({ fecha: d, etiqueta: etiqueta(d) }));
}

// Barra para añadir: entiende «mañana 17:00 #-GALILE… @Persona asunto», enseña al momento qué va a crear
// y lo escribe en su sitio del .md. «Tarea > subtarea > subtarea» crea las subtareas.
export function montarRapido(el, store, { alAnadir } = {}) {
  el.innerHTML = `
    <form class="ag-rapido" autocomplete="off">
      <div class="agr-linea">
        <svg class="agr-mas" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
        <input class="agr-in" placeholder="Añadir…  mañana 17:00 #proyecto @persona asunto" enterkeyhint="done" spellcheck="false" aria-label="Añadir a la agenda">
        <button class="agr-ok" type="submit" aria-label="Añadir">↵</button>
      </div>
      <div class="agr-pie"><div class="agr-tipos">${TIPOS.map(([k, n]) => `<button type="button" data-k="${k}" class="${k === '' ? 'on' : ''}">${n}</button>`).join('')}</div><div class="agr-prev"></div></div>
    </form>`;
  const form = el.querySelector('form'), input = el.querySelector('.agr-in'), prev = el.querySelector('.agr-prev');
  let tipo = '', fechaFija = null;
  autocompletar(input, store);
  const leer = () => {
    if (!store.doc) return null;
    const [principal, ...subs] = input.value.split(/\s+>\s+/);
    const q = C.parseQuick(principal, { today: hoy(), persons: personasDe(store.doc), tipos: store.doc.yaml.data.tipos || {}, kind: tipo || null, defaultDate: fechaFija, forceDate: !!fechaFija });
    return { q, subs: subs.map((s) => s.trim()).filter(Boolean) };
  };
  const pintar = () => {
    const r = input.value.trim() && leer();
    el.querySelector('.ag-rapido').classList.toggle('escribiendo', !!input.value.trim() || !!fechaFija);
    if (!r) { prev.innerHTML = fechaFija ? `<span class="agr-c fecha">${esc(fechaRel(fechaFija))}</span><button type="button" class="agr-x" data-x="fecha">✕</button>` : ''; return; }
    const { q, subs } = r;
    const nombre = { tarea: 'Tarea', evento: 'Evento', espera: 'En espera', difusion: 'Difusión' }[q.kind] || 'Tarea';
    prev.innerHTML = [
      `<span class="agr-c k-${q.kind}">${nombre}</span>`,
      q.date ? `<span class="agr-c fecha">${esc(fechaRel(q.date))}${q.end ? ` → ${esc(fechaRel(q.end))}` : ''}</span>` : '',
      q.start ? `<span class="agr-c hora">${q.start}${q.endTime ? `–${q.endTime}` : ''}</span>` : '',
      ...q.projects.map((p) => `<span class="ag-pro">${esc(shortCode(p))}</span>`),
      ...q.persons.map((p) => `<span class="ag-per">@${esc(p)}</span>`),
      subs.length ? `<span class="agr-c">+${subs.length} ${subs.length === 1 ? 'subtarea' : 'subtareas'}</span>` : '',
    ].join('');
  };
  input.addEventListener('input', pintar);
  el.querySelector('.agr-tipos').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    tipo = b.dataset.k;
    el.querySelectorAll('.agr-tipos button').forEach((x) => x.classList.toggle('on', x === b));
    pintar(); input.focus();
  });
  prev.addEventListener('click', (e) => { if (e.target.closest('[data-x=fecha]')) { fechaFija = null; pintar(); input.focus(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = leer();
    if (!r || !(r.q.text || r.q.projects.length)) return;
    const { q, subs } = r;
    const it = Object.assign(C.mkItem({}), { kind: q.kind, date: q.date, end: q.end, start: q.start, endTime: q.endTime, projects: q.projects, persons: q.persons, text: q.text });
    if (q.kind === 'difusion' && q.url && !it.text) it.text = q.url;
    const notas = q.kind === 'evento' ? [] : subs.map((s) => `    - [ ] ${s}`);
    const nombre = { tarea: 'Tarea añadida', evento: 'Evento añadido', espera: 'Añadido a En espera', difusion: 'Añadido a Difusión' }[q.kind];
    const ok = await store.insertar(it, notas, `${nombre}${q.date ? ` · ${fechaRel(q.date)}` : ''}.`);
    if (ok) { input.value = ''; fechaFija = null; pintar(); alAnadir?.(it); }
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !input.dataset.sugiriendo) { input.value = ''; fechaFija = null; pintar(); input.blur(); } });
  return {
    foco: () => input.focus(),
    ponerFecha: (d) => { fechaFija = d; pintar(); input.focus(); },
    input,
  };
}
