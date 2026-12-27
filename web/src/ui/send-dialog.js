import { fuzzyScore } from './switcher.js';
import { stem, dirname, cleanName } from '../core/paths.js';

// Diálogo «Enviar selección a…». Devuelve null si se cancela o
// { modo: 'copiar'|'mover', donde: 'final'|'principio', destinos: [ruta…], nuevas: [nombre…] }.
export function openSendDialog({ archivos, excluir = '', texto, modo = 'copiar' }) {
  return new Promise((ok) => {
    const fondo = document.createElement('div');
    fondo.className = 'modal-bg send-bg';
    fondo.innerHTML = `<div class="modal send" role="dialog" aria-modal="true">
      <div class="send-head">
        <div class="send-title">Enviar selección a otra nota</div>
        <div class="send-preview"></div>
        <div class="send-opts">
          <div class="seg" data-g="modo"><button data-v="copiar">Copiar</button><button data-v="mover">Mover</button></div>
          <div class="seg" data-g="donde"><button data-v="final">Al final</button><button data-v="principio">Al principio</button></div>
        </div>
        <div class="send-chips"></div>
        <input class="switcher-input" type="text" spellcheck="false" autocomplete="off" placeholder="Buscar nota o escribir el nombre de una nueva…">
      </div>
      <ul class="switcher-list" role="listbox"></ul>
      <div class="send-foot"><span class="send-hint">Clic o Espacio: marcar · ↵ enviar</span><button class="btn ghost" data-a="no">Cancelar</button><button class="btn primary" data-a="si">Enviar</button></div>
    </div>`;
    document.body.appendChild(fondo);
    const $ = (s) => fondo.querySelector(s);
    const input = $('input'), lista = $('ul'), chips = $('.send-chips'), botonOk = $('[data-a="si"]');
    const lineas = texto.split('\n').length;
    $('.send-preview').textContent = (texto.length > 140 ? texto.slice(0, 140).replace(/\s+/g, ' ') + '…' : texto.replace(/\s+/g, ' ')) + (lineas > 1 ? `  (${lineas} líneas)` : '');

    const estado = { modo, donde: 'final' };
    const marcadas = new Set();      // rutas
    const nuevas = new Set();        // nombres de notas nuevas
    let actuales = [], sel = 0;

    const pintarSeg = () => fondo.querySelectorAll('.seg').forEach((g) => g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', estado[g.dataset.g] === b.dataset.v)));
    fondo.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => { estado[b.parentElement.dataset.g] = b.dataset.v; pintarSeg(); input.focus(); }));

    const pintarChips = () => {
      chips.replaceChildren();
      const total = marcadas.size + nuevas.size;
      for (const [clave, etiqueta, nueva] of [...[...marcadas].map((p) => [p, stem(p), false]), ...[...nuevas].map((n) => [n, `＋ ${n}`, true])]) {
        const c = document.createElement('span');
        c.className = 'send-chip';
        c.textContent = etiqueta;
        const x = document.createElement('button');
        x.textContent = '×';
        x.title = 'Quitar';
        x.addEventListener('click', () => { (nueva ? nuevas : marcadas).delete(clave); pintarChips(); pintar(); input.focus(); });
        c.appendChild(x);
        chips.appendChild(c);
      }
      botonOk.disabled = !total;
      botonOk.textContent = total > 1 ? `Enviar a ${total} notas` : 'Enviar';
    };

    const construir = () => {
      const q = input.value;
      const base = archivos.filter((f) => f !== excluir);
      const filtradas = q.trim()
        ? base.map((f) => ({ f, s: Math.max(fuzzyScore(q, stem(f)) * 1.5, fuzzyScore(q, f)) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.f)
        : base;
      const items = filtradas.slice(0, 60).map((f) => ({ tipo: 'nota', f }));
      const nombre = cleanName(q);
      if (nombre && !archivos.some((f) => stem(f).toLowerCase() === nombre.toLowerCase()) && !nuevas.has(nombre)) items.unshift({ tipo: 'nueva', nombre });
      return items;
    };

    const alternar = (it) => {
      if (!it) return;
      if (it.tipo === 'nueva') { nuevas.add(it.nombre); input.value = ''; sel = 0; }
      else if (marcadas.has(it.f)) marcadas.delete(it.f);
      else marcadas.add(it.f);
      pintarChips(); pintar();
    };

    const pintar = () => {
      actuales = construir();
      sel = Math.min(sel, Math.max(0, actuales.length - 1));
      lista.replaceChildren();
      if (!actuales.length) { const li = document.createElement('li'); li.className = 'switcher-empty'; li.textContent = 'Ninguna nota coincide'; lista.appendChild(li); return; }
      actuales.forEach((it, i) => {
        const li = document.createElement('li');
        li.className = `switcher-item${i === sel ? ' selected' : ''}`;
        li.setAttribute('role', 'option');
        const caja = document.createElement('span');
        caja.className = 'send-check';
        caja.textContent = it.tipo === 'nota' && marcadas.has(it.f) ? '☑' : it.tipo === 'nota' ? '☐' : '＋';
        const main = document.createElement('div');
        main.className = 'si-main';
        const l = document.createElement('span'); l.className = 'si-label';
        const d = document.createElement('span'); d.className = 'si-detail';
        if (it.tipo === 'nota') { l.textContent = stem(it.f); d.textContent = dirname(it.f); }
        else { l.textContent = `Nueva nota «${it.nombre}»`; d.textContent = 'se crea con la selección'; }
        main.append(l, d);
        li.append(caja, main);
        li.addEventListener('mousemove', () => { if (sel !== i) { sel = i; [...lista.children].forEach((x, j) => x.classList.toggle('selected', j === i)); } });
        li.addEventListener('click', () => { alternar(it); input.focus(); });
        lista.appendChild(li);
      });
    };

    const cerrar = (res) => { fondo.remove(); ok(res); };
    const confirmar = () => {
      // Con algo ya marcado y texto escrito, Enter marca también la fila seleccionada (sin enviar);
      // con el cuadro vacío envía. Si no hay nada marcado, marca la fila seleccionada y envía.
      if (marcadas.size + nuevas.size && input.value.trim() && actuales[sel]) { alternar(actuales[sel]); input.value = ''; sel = 0; pintar(); return; }
      if (!marcadas.size && !nuevas.size && actuales[sel]) alternar(actuales[sel]);
      if (!marcadas.size && !nuevas.size) return;
      cerrar({ modo: estado.modo, donde: estado.donde, destinos: [...marcadas], nuevas: [...nuevas] });
    };

    input.addEventListener('input', () => { sel = 0; pintar(); });
    input.addEventListener('keydown', (e) => {
      const n = Math.max(1, actuales.length);
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % n; pintar(); lista.children[sel]?.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + n) % n; pintar(); lista.children[sel]?.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === ' ' && !input.value.trim() && actuales[sel]) { e.preventDefault(); alternar(actuales[sel]); }
      else if (e.key === 'Enter') { e.preventDefault(); confirmar(); }
      else if (e.key === 'Escape') { e.preventDefault(); cerrar(null); }
    });
    fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(null); });
    $('[data-a="no"]').onclick = () => cerrar(null);
    botonOk.onclick = confirmar;
    pintarSeg(); pintarChips(); pintar();
    input.focus();
  });
}
