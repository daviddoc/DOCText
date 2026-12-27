import DATOS from '../core/emojis-es.txt?raw';
import { EditorSelection } from '@codemirror/state';

// Panel de emojis y símbolos (Ctrl+Alt+.): buscador en español, categorías, usados hace poco y símbolos
// tipográficos, flechas, matemáticas, monedas y griego. Inserta en el editor o en el campo de texto que tenía el foco
// (fichas de la Agenda, panel de personas…). Teclado: escribir busca, flechas recorren, Intro inserta
// (Mayús+Intro o Ctrl+clic: inserta sin cerrar), Tab cambia de categoría, Esc cierra.

const GRUPOS = [
  ['0', '😀', 'Caras y emociones'], ['1', '👋', 'Personas y cuerpo'], ['3', '🐻', 'Animales y naturaleza'],
  ['4', '🍎', 'Comida y bebida'], ['5', '✈️', 'Viajes y lugares'], ['6', '⚽', 'Actividades'],
  ['7', '💡', 'Objetos'], ['8', '❤️', 'Símbolos (emoji)'], ['9', '🏁', 'Banderas'],
];

// Símbolos: carácter y nombre (para buscar).
const SIMBOLOS = [
  ['Tipografía', '« comillas latinas abrir|» comillas latinas cerrar|“ comillas inglesas abrir|” comillas inglesas cerrar|‘ comilla simple abrir|’ apóstrofo comilla simple cerrar|— raya guion largo|– guion medio|… puntos suspensivos|· punto medio|• viñeta punto|‣ viñeta triángulo|¿ interrogación abrir|¡ exclamación abrir|§ párrafo sección|¶ calderón|† cruz daga|‡ doble daga|° grado|ª ordinal femenino|º ordinal masculino|© copyright|® registrado|™ marca comercial|℠ marca de servicio|№ número|‰ por mil|′ prima minutos|″ doble prima segundos|⁂ asterismo|※ marca de referencia|〃 ídem|¦ barra rota|‖ doble barra'],
  ['Marcas', '✓ marca de verificación check|✔ check grueso|✗ aspa cruz no|✘ aspa gruesa|☐ casilla vacía|☑ casilla marcada|☒ casilla con aspa|★ estrella llena|☆ estrella vacía|✦ estrella cuatro puntas|♥ corazón|♦ rombo|♠ pica|♣ trébol|● círculo lleno|○ círculo vacío|◉ círculo con punto|◆ rombo lleno|◇ rombo vacío|■ cuadrado lleno|□ cuadrado vacío|▪ cuadrado pequeño|▲ triángulo arriba|▼ triángulo abajo|◀ triángulo izquierda|▶ triángulo derecha|⚠ aviso advertencia|⚑ bandera|☎ teléfono|✉ sobre correo|✎ lápiz|✂ tijeras|⌘ comando|⌥ opción|⇧ mayúsculas|⏎ intro retorno|⌫ borrar|⎋ escape'],
  ['Flechas', '→ flecha derecha|← flecha izquierda|↑ flecha arriba|↓ flecha abajo|↔ flecha doble horizontal|↕ flecha doble vertical|⇒ implica flecha doble derecha|⇐ flecha doble izquierda|⇔ si y solo si equivalente|⇑ flecha doble arriba|⇓ flecha doble abajo|↗ flecha noreste|↘ flecha sureste|↙ flecha suroeste|↖ flecha noroeste|↩ volver retorno|↪ adelante|↻ recargar giro horario|↺ giro antihorario|⟶ flecha larga derecha|⟵ flecha larga izquierda|➜ flecha gruesa|➔ flecha|➤ punta de flecha|⤴ arriba derecha|⤵ abajo derecha'],
  ['Matemáticas', '± más menos|∓ menos más|× por multiplicar|÷ dividir|≠ distinto|≈ aproximadamente|≡ idéntico|≤ menor o igual|≥ mayor o igual|≪ mucho menor|≫ mucho mayor|∞ infinito|√ raíz cuadrada|∛ raíz cúbica|∑ sumatorio|∏ productorio|∫ integral|∂ derivada parcial|∆ incremento delta|∇ nabla|∈ pertenece|∉ no pertenece|⊂ subconjunto|⊆ subconjunto o igual|∪ unión|∩ intersección|∅ conjunto vacío|∀ para todo|∃ existe|¬ negación|∧ y lógico|∨ o lógico|∴ por tanto|∵ porque|∝ proporcional|∠ ángulo|⊥ perpendicular|∥ paralelo|‰ por mil|½ un medio|⅓ un tercio|⅔ dos tercios|¼ un cuarto|¾ tres cuartos|⅕ un quinto|⅛ un octavo|⁰ superíndice cero|¹ superíndice uno|² al cuadrado superíndice dos|³ al cubo superíndice tres|⁴ superíndice cuatro|⁵ superíndice cinco|ⁿ superíndice n|₀ subíndice cero|₁ subíndice uno|₂ subíndice dos|₃ subíndice tres|µ micro'],
  ['Monedas', '€ euro|£ libra|$ dólar|¥ yen|¢ céntimo|₿ bitcoin|₹ rupia|₽ rublo|₩ won|₺ lira turca|₱ peso filipino|₴ grivna'],
  ['Griego', 'α alfa|β beta|γ gamma|δ delta|ε épsilon|ζ zeta|η eta|θ theta|ι iota|κ kappa|λ lambda|μ mu|ν nu|ξ xi|ο ómicron|π pi|ρ rho|σ sigma|τ tau|υ ípsilon|φ fi|χ ji|ψ psi|ω omega|Γ gamma mayúscula|Δ delta mayúscula|Θ theta mayúscula|Λ lambda mayúscula|Π pi mayúscula|Σ sigma mayúscula|Φ fi mayúscula|Ψ psi mayúscula|Ω omega mayúscula'],
  ['Letras', 'ñ eñe|Ñ eñe mayúscula|ç cedilla|Ç cedilla mayúscula|ü diéresis|Ü diéresis mayúscula|à a grave|è e grave|ò o grave|â a circunfleja|ê e circunfleja|ô o circunfleja|ã a tilde|õ o tilde|ß eszett|æ ae|ø o barrada|å a con anillo|œ oe|ł ele barrada'],
];

const plano = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CLAVE_RECIENTES = 'markdocs:emojis-recientes';

let catalogo = null;
function cargar() {
  if (catalogo) return catalogo;
  const items = [];
  let grupo = null;
  for (const l of DATOS.split('\n')) {
    if (!l || l.startsWith('# ')) continue;
    if (l.startsWith('## ')) { grupo = l.slice(3).trim(); continue; }
    const [c, nombre, claves = ''] = l.split('\t');
    items.push({ c, nombre, grupo, buscar: plano(`${nombre} ${claves}`) });
  }
  for (const [nombre, lista] of SIMBOLOS) {
    for (const x of lista.split('|')) {
      const i = x.indexOf(' ');
      items.push({ c: x.slice(0, i), nombre: x.slice(i + 1), grupo: `s:${nombre}`, buscar: plano(x.slice(i + 1)) });
    }
  }
  catalogo = items;
  return items;
}

const recientes = () => { try { return JSON.parse(localStorage.getItem(CLAVE_RECIENTES)) || []; } catch { return []; } };
const recordar = (c) => { try { localStorage.setItem(CLAVE_RECIENTES, JSON.stringify([c, ...recientes().filter((x) => x !== c)].slice(0, 32))); } catch { /* */ } };

// Puntuación de búsqueda: todas las palabras escritas deben encajar con el principio de alguna palabra.
export function buscarEmojis(q, items = cargar()) {
  const palabras = plano(q).split(/\s+/).filter(Boolean);
  if (!palabras.length) return [];
  const res = [];
  for (const it of items) {
    const ws = it.buscar.split(/[\s,;:()-]+/);
    let p = 0;
    let vale = true;
    for (const q1 of palabras) {
      if (plano(it.nombre).startsWith(q1)) p += 3;
      else if (ws.some((w) => w.startsWith(q1))) p += 2;
      else if (it.buscar.includes(q1)) p += 1;
      else { vale = false; break; }
    }
    if (vale) res.push({ it, p: p - it.nombre.length / 100 });
  }
  return res.sort((a, b) => b.p - a.p).map((x) => x.it);
}

// Abre el panel. destino: { view } (editor) o { campo } (input/textarea). Si no se da, se toma el foco actual.
export function abrirEmojis(app, destino = null) {
  document.querySelector('.emo-panel')?.remove();
  const activo = document.activeElement;
  const campo = destino?.campo || (activo && /^(INPUT|TEXTAREA)$/.test(activo.tagName) && !activo.closest('.emo-panel') ? activo : null);
  const view = destino?.view || (!campo && app.current && app.mode !== 'read' ? app.editor.view : null);
  if (!campo && !view) return;
  const items = cargar();
  const panel = document.createElement('div');
  panel.className = 'emo-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Emojis y símbolos');
  const tabs = [['rec', '🕘', 'Usados hace poco'], ...GRUPOS, ['sim', 'Ω', 'Símbolos']];
  panel.innerHTML = `<input class="emo-q" type="search" placeholder="Buscar emoji o símbolo…" aria-label="Buscar emoji o símbolo" spellcheck="false" autocomplete="off">
    <div class="emo-tabs" role="tablist">${tabs.map(([id, ic, n]) => `<button class="emo-tab" data-g="${id}" title="${esc(n)}" aria-label="${esc(n)}" role="tab" tabindex="-1">${ic}</button>`).join('')}</div>
    <div class="emo-grid" role="listbox" aria-label="Resultados"></div><div class="emo-pie"></div>`;
  document.body.appendChild(panel);
  const q = panel.querySelector('.emo-q');
  const grid = panel.querySelector('.emo-grid');
  const pie = panel.querySelector('.emo-pie');
  let grupo = recientes().length ? 'rec' : '0';
  let lista = [];
  let sel = 0;

  // Posición: junto al cursor del editor o bajo el campo; si no cabe, encima.
  const colocar = () => {
    let r = null;
    if (view) { const c = view.coordsAtPos(view.state.selection.main.head); if (c) r = { left: c.left, top: c.top, bottom: c.bottom }; }
    if (!r && campo) r = campo.getBoundingClientRect();
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const vw = window.visualViewport?.width || innerWidth, vh = window.visualViewport?.height || innerHeight;
    if (!r || vw < 520) { panel.style.left = `${Math.max(4, (vw - w) / 2)}px`; panel.style.top = `${Math.max(4, Math.min(vh - h - 4, r ? r.bottom + 6 : 60))}px`; return; }
    panel.style.left = `${Math.min(Math.max(4, r.left), vw - w - 8)}px`;
    panel.style.top = `${r.bottom + h + 8 < vh ? r.bottom + 6 : Math.max(4, r.top - h - 6)}px`;
  };

  const pintar = () => {
    const texto = q.value.trim();
    if (texto) lista = buscarEmojis(texto, items).slice(0, 240);
    else if (grupo === 'rec') lista = recientes().map((c) => items.find((x) => x.c === c) || { c, nombre: '' });
    else if (grupo === 'sim') lista = items.filter((x) => x.grupo.startsWith('s:'));
    else lista = items.filter((x) => x.grupo === grupo);
    sel = Math.min(sel, Math.max(0, lista.length - 1));
    panel.querySelectorAll('.emo-tab').forEach((b) => { const on = !texto && b.dataset.g === grupo; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    let html = '';
    let previo = null;
    lista.forEach((x, i) => {
      if (!texto && grupo === 'sim' && x.grupo !== previo) { html += `<div class="emo-sec">${esc(x.grupo.slice(2))}</div>`; previo = x.grupo; }
      html += `<button class="emo-c${i === sel ? ' on' : ''}${x.grupo?.startsWith('s:') ? ' emo-s' : ''}" data-i="${i}" role="option" aria-selected="${i === sel}" title="${esc(x.nombre)}" tabindex="-1">${esc(x.c)}</button>`;
    });
    grid.innerHTML = html || `<div class="emo-vacio">${texto ? 'Nada coincide' : grupo === 'rec' ? 'Aún no has usado ninguno' : ''}</div>`;
    nombre();
  };
  const nombre = () => {
    const x = lista[sel];
    pie.textContent = x ? `${x.c}  ${x.nombre}` : '';
    grid.querySelectorAll('.emo-c').forEach((b) => { const on = Number(b.dataset.i) === sel; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest' }); });
  };

  const insertar = (x, seguir = false) => {
    if (!x) return;
    recordar(x.c);
    if (view) {
      const r = view.state.selection.main;
      view.dispatch({ changes: { from: r.from, to: r.to, insert: x.c }, selection: EditorSelection.cursor(r.from + x.c.length), scrollIntoView: true, userEvent: 'input' });
    } else if (campo) {
      const a = campo.selectionStart ?? campo.value.length, b = campo.selectionEnd ?? a;
      campo.setRangeText(x.c, a, b, 'end');
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (seguir) { q.focus(); return; }
    cerrar();
  };
  const cerrar = () => {
    panel.remove();
    document.removeEventListener('pointerdown', fuera, true);
    if (view) view.focus(); else campo?.focus();
  };
  const fuera = (e) => { if (!panel.contains(e.target)) cerrar(); };

  // Columnas de la rejilla (para ↑ ↓).
  const columnas = () => {
    const bs = grid.querySelectorAll('.emo-c');
    if (bs.length < 2) return 1;
    const top = bs[0].offsetTop;
    let n = 0;
    for (const b of bs) { if (b.offsetTop !== top) break; n++; }
    return Math.max(1, n);
  };
  q.addEventListener('input', () => { sel = 0; pintar(); });
  q.addEventListener('keydown', (e) => {
    const n = lista.length;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (q.value) { q.value = ''; pintar(); } else cerrar(); }
    else if (e.key === 'Enter') { e.preventDefault(); insertar(lista[sel], e.shiftKey); }
    else if (e.key === 'ArrowRight' && (!q.value || q.selectionStart === q.value.length)) { e.preventDefault(); sel = Math.min(n - 1, sel + 1); nombre(); }
    else if (e.key === 'ArrowLeft' && (!q.value || q.selectionStart === 0)) { e.preventDefault(); sel = Math.max(0, sel - 1); nombre(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(n - 1, sel + columnas()); nombre(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - columnas()); nombre(); }
    else if (e.key === 'Home' && !q.value) { e.preventDefault(); sel = 0; nombre(); }
    else if (e.key === 'End' && !q.value) { e.preventDefault(); sel = n - 1; nombre(); }
    else if (e.key === 'Tab') {
      e.preventDefault();
      q.value = '';
      const ids = tabs.map((t) => t[0]);
      grupo = ids[(ids.indexOf(grupo) + (e.shiftKey ? -1 : 1) + ids.length) % ids.length];
      sel = 0; pintar();
    }
  });
  panel.addEventListener('mousedown', (e) => { if (e.target !== q) e.preventDefault(); }); // el foco se queda en el buscador
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('.emo-tab');
    if (t) { grupo = t.dataset.g; q.value = ''; sel = 0; pintar(); grid.scrollTop = 0; return; }
    const c = e.target.closest('.emo-c');
    if (c) insertar(lista[Number(c.dataset.i)], e.ctrlKey || e.metaKey || e.shiftKey);
  });
  grid.addEventListener('mouseover', (e) => { const c = e.target.closest('.emo-c'); if (c) { sel = Number(c.dataset.i); pie.textContent = `${lista[sel]?.c || ''}  ${lista[sel]?.nombre || ''}`; } });
  document.addEventListener('pointerdown', fuera, true);
  pintar();
  colocar();
  // En el móvil no se abre el teclado solo (taparía el panel); en el ordenador se escribe directamente para buscar.
  if (!matchMedia('(pointer: coarse)').matches) q.focus();
  return panel;
}
