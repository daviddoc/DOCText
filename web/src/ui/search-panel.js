import { dirname, stem } from '../core/paths.js';
import { opciones, guardarOpciones, construirRegex, buscarTodo, expandir, indiceDeLineas } from '../core/findreplace.js';
import { confirmBox } from './dialog.js';

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Fragmento de una línea larga alrededor de la primera coincidencia, con <mark> en cada una.
function fragmento(texto, ranges, ancho = 110) {
  let ini = 0, fin = texto.length;
  if (texto.length > ancho && ranges.length) {
    ini = Math.max(0, ranges[0][0] - 30);
    fin = Math.min(texto.length, ini + ancho);
  }
  let out = ini > 0 ? '…' : '';
  let pos = ini;
  for (const [a, b] of ranges) {
    if (b <= pos || a >= fin) continue;
    out += esc(texto.slice(pos, Math.max(pos, a))) + `<mark>${esc(texto.slice(Math.max(pos, a), Math.min(b, fin)))}</mark>`;
    pos = Math.min(b, fin);
  }
  out += esc(texto.slice(pos, fin)) + (fin < texto.length ? '…' : '');
  return out;
}

// Búsqueda en todas las notas de la bóveda (panel izquierdo).
export class SearchPanel {
  constructor(el, app) {
    this.app = app;
    this.el = el;
    el.innerHTML = `
      <div class="search-box">
        <div class="sp-row">
          <button class="sp-toggle" title="Buscar y reemplazar en todas las notas (Ctrl+Mayús+H)" aria-label="Mostrar u ocultar el reemplazo">›</button>
          <input type="search" class="search-input" placeholder="Buscar en la bóveda…" spellcheck="false" aria-label="Buscar en todas las notas">
        </div>
        <div class="sp-replace">
          <input type="text" class="search-input sp-r" placeholder="Reemplazar con…" spellcheck="false" autocapitalize="off" aria-label="Reemplazar con">
          <div class="sp-opts">
            <button class="sp-opt" data-o="caso" title="Distinguir mayúsculas y minúsculas">Aa</button>
            <button class="sp-opt" data-o="palabra" title="Palabra completa"><u>ab</u></button>
            <button class="sp-opt" data-o="regex" title="Expresión regular ($1, $2… en el reemplazo)">.*</button>
            <input type="text" class="search-input sp-carpeta" placeholder="Solo en la carpeta…" spellcheck="false" autocapitalize="off" aria-label="Limitar a una carpeta">
          </div>
          <div class="sp-actions">
            <button class="btn primary small sp-apply" disabled>Reemplazar</button>
            <button class="btn small ghost sp-undo" hidden>Deshacer el último reemplazo</button>
          </div>
        </div>
        <div class="search-help"></div>
      </div>
      <div class="search-info"></div>
      <div class="search-results" role="list"></div>`;
    this.help = el.querySelector('.search-help');
    this.rInput = el.querySelector('.sp-r');
    this.carpeta = el.querySelector('.sp-carpeta');
    this.btnApply = el.querySelector('.sp-apply');
    this.btnUndo = el.querySelector('.sp-undo');
    this.items = [];
    this.modoReemplazo = false;
    this.pintarAyuda();
    this.input = el.querySelector('input');
    this.info = el.querySelector('.search-info');
    this.results = el.querySelector('.search-results');
    let t;
    this.input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => this.run(), 120); });
    for (const x of [this.rInput, this.carpeta]) x.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => this.run(), 120); });
    el.querySelector('.sp-toggle').addEventListener('click', () => this.setReemplazo(!this.modoReemplazo, true));
    el.querySelectorAll('.sp-opt').forEach((b) => b.addEventListener('click', () => { opciones[b.dataset.o] = !opciones[b.dataset.o]; guardarOpciones(); this.pintarOpciones(); this.run(); }));
    this.btnApply.addEventListener('click', () => this.aplicar());
    this.btnUndo.addEventListener('click', () => this.app.deshacerReemplazoGlobal().then(() => this.run()));
    this.pintarOpciones();
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.results.querySelector('.sr-line, .sr-file')?.click(); }
      if (e.key === 'Escape') { this.input.value = ''; this.run(); }
    });
    this.results.addEventListener('change', (e) => {
      const c = e.target.closest('input[type=checkbox]');
      if (!c) return;
      if (c.dataset.g !== undefined) { const g = this.items[Number(c.dataset.g)]; g.matches.forEach((m) => { m.marcada = c.checked; }); this.pintarReemplazo(); }
      else { this.items[Number(c.dataset.i)].matches[Number(c.dataset.m)].marcada = c.checked; this.actualizarCasillas(); this.actualizarBoton(); }
    });
    this.results.addEventListener('click', (e) => {
      if (e.target.closest('input[type=checkbox]')) return;
      const linea = e.target.closest('.sr-line');
      const archivo = e.target.closest('.sr-file');
      if (linea) this.app.openAt(linea.dataset.path, Number(linea.dataset.line), JSON.parse(linea.dataset.range));
      else if (archivo) this.app.open(archivo.dataset.path);
    });
  }

  focus(consulta) {
    if (consulta !== undefined) this.input.value = consulta;
    this.input.focus();
    this.input.select();
    this.run();
  }

  setReemplazo(on, foco = false) {
    this.modoReemplazo = on;
    this.el.classList.toggle('con-reemplazo', on);
    this.pintarAyuda();
    this.input.placeholder = on ? 'Buscar texto (exacto o regex)…' : 'Buscar en la bóveda…';
    if (foco) (on ? this.rInput : this.input).focus();
    this.run();
  }

  pintarAyuda() { this.help.textContent = this.modoReemplazo ? 'Texto literal por defecto. Marca .* para usar una expresión regular.' : 'Palabras, "frase exacta", #etiqueta, ruta:carpeta'; }
  pintarOpciones() { this.el.querySelectorAll('.sp-opt').forEach((b) => b.classList.toggle('on', !!opciones[b.dataset.o])); }
  mostrarDeshacer() { const u = this.app.ultimoReemplazo; this.btnUndo.hidden = !(u?.lista?.length && u.vault === this.app.vault); }

  // ---------- Reemplazo en varias notas ----------
  runReemplazo() {
    const q = this.input.value;
    const index = this.app.index;
    this.items = [];
    this.mostrarDeshacer();
    if (!q) { this.info.textContent = ''; this.results.replaceChildren(); this.actualizarBoton(); return; }
    if (!index) { this.info.textContent = 'Abre una bóveda para buscar.'; this.results.replaceChildren(); this.actualizarBoton(); return; }
    const { re, error } = construirRegex({ q, ...opciones });
    if (error) { this.info.textContent = `Expresión regular no válida: ${error}`; this.results.replaceChildren(); this.actualizarBoton(); return; }
    const filtro = this.carpeta.value.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    const repl = this.rInput.value;
    let total = 0;
    for (const path of [...index.notes.keys()].sort((a, b) => a.localeCompare(b, 'es'))) {
      if (filtro && !path.toLowerCase().includes(filtro)) continue;
      const texto = this.app.textoDeNota(path);
      if (texto == null) continue;
      const ms = buscarTodo(texto, re, { limite: 5000 }).filter((x) => x.to > x.from || opciones.regex);
      if (!ms.length) continue;
      const lin = indiceDeLineas(texto);
      const matches = ms.map((x) => {
        const n = lin.de(x.from);
        const linea = lin.texto(n);
        const col = x.from - lin.starts[n];
        return { from: x.from, to: x.to, orig: texto.slice(x.from, x.to), ins: expandir(repl, x.m, opciones.regex), linea: n, texto: linea, col, marcada: true };
      });
      total += matches.length;
      this.items.push({ path, matches });
      if (total > 3000) break;
    }
    this.exceso = total > 3000;
    this.pintarReemplazo();
    this.info.textContent = this.items.length
      ? `${total}${this.exceso ? '+' : ''} coincidencias en ${this.items.length} ${this.items.length === 1 ? 'nota' : 'notas'}${index.ready ? '' : ' (indexando…)'}`
      : `Sin resultados${index.ready ? '' : ' (indexando…)'}`;
  }

  // Línea con la coincidencia tachada y, al lado, lo que quedará.
  vistaPrevia(m) {
    const ctx = 34;
    const ini = Math.max(0, m.col - ctx);
    const finOrig = m.col + (m.orig.includes('\n') ? m.orig.indexOf('\n') : m.orig.length);
    const fin = Math.min(m.texto.length, finOrig + ctx);
    return (ini > 0 ? '…' : '') + esc(m.texto.slice(ini, m.col)) + `<del>${esc(m.orig.split('\n')[0])}</del><ins>${esc(m.ins)}</ins>` + esc(m.texto.slice(finOrig, fin)) + (fin < m.texto.length ? '…' : '');
  }

  pintarReemplazo() {
    this.results.innerHTML = this.items.slice(0, 300).map((g, gi) => `
      <div class="sr-group rp-group" role="listitem">
        <label class="sr-file rp-file"><input type="checkbox" data-g="${gi}" ${g.matches.every((m) => m.marcada) ? 'checked' : ''}><span class="sr-name">${esc(stem(g.path))}</span><span class="sr-folder">${esc(dirname(g.path))}</span><span class="sr-count">${g.matches.length}</span></label>
        ${g.matches.slice(0, 100).map((m, mi) => `<div class="rp-item"><input type="checkbox" data-i="${gi}" data-m="${mi}" ${m.marcada ? 'checked' : ''}><button class="sr-line" data-path="${esc(g.path)}" data-line="${m.linea}" data-range="${esc(JSON.stringify([m.col, m.col + m.orig.length]))}">${this.vistaPrevia(m)}</button></div>`).join('')}
        ${g.matches.length > 100 ? `<div class="rp-more">… y ${g.matches.length - 100} más en esta nota (se reemplazan también si están marcadas)</div>` : ''}
      </div>`).join('') + (this.items.length > 300 ? `<div class="rp-more">… y ${this.items.length - 300} notas más</div>` : '');
    this.actualizarBoton();
  }

  actualizarCasillas() {
    this.items.forEach((g, gi) => { const c = this.results.querySelector(`input[data-g="${gi}"]`); if (c) c.checked = g.matches.every((m) => m.marcada); });
  }

  contar() {
    let n = 0, notas = 0;
    for (const g of this.items) { const k = g.matches.filter((m) => m.marcada).length; if (k) { n += k; notas++; } }
    return { n, notas };
  }

  actualizarBoton() {
    const { n, notas } = this.contar();
    this.btnApply.disabled = !n || this.exceso;
    this.btnApply.textContent = n ? `Reemplazar ${n} en ${notas} ${notas === 1 ? 'nota' : 'notas'}` : 'Reemplazar';
    this.btnApply.title = this.exceso ? 'Demasiadas coincidencias: afina la búsqueda o limita a una carpeta' : '';
  }

  async aplicar() {
    const { n, notas } = this.contar();
    if (!n) return;
    const ok = await confirmBox(`¿Reemplazar ${n} ${n === 1 ? 'coincidencia' : 'coincidencias'} en ${notas} ${notas === 1 ? 'nota' : 'notas'}? Podrás deshacerlo con «Deshacer el último reemplazo».`, { aceptar: 'Reemplazar' });
    if (!ok) return;
    const sel = this.items.map((g) => ({ path: g.path, matches: g.matches.filter((m) => m.marcada) })).filter((g) => g.matches.length);
    await this.app.aplicarReemplazos(sel);
    this.run();
  }

  run() {
    if (this.modoReemplazo) return this.runReemplazo();
    this.mostrarDeshacer();
    const q = this.input.value.trim();
    const index = this.app.index;
    if (!q) { this.info.textContent = ''; this.results.replaceChildren(); return; }
    if (!index) { this.info.textContent = 'Abre una bóveda para buscar.'; this.results.replaceChildren(); return; }
    const res = index.search(q);
    const total = res.reduce((s, r) => s + r.count, 0);
    this.info.textContent = res.length
      ? `${res.length} ${res.length === 1 ? 'nota' : 'notas'}${total ? ` · ${total} coincidencias` : ''}${index.ready ? '' : ' (indexando…)'}`
      : `Sin resultados${index.ready ? '' : ' (indexando…)'}`;
    this.results.innerHTML = res.slice(0, 200).map((r) => `
      <div class="sr-group" role="listitem">
        <button class="sr-file" data-path="${esc(r.path)}"><span class="sr-name">${esc(stem(r.path))}</span><span class="sr-folder">${esc(dirname(r.path))}</span>${r.count ? `<span class="sr-count">${r.count}</span>` : ''}</button>
        ${r.lines.map((l) => `<button class="sr-line" data-path="${esc(r.path)}" data-line="${l.line}" data-range="${esc(JSON.stringify(l.ranges[0] || [0, 0]))}">${fragmento(l.text, l.ranges)}</button>`).join('')}
      </div>`).join('');
  }
}
