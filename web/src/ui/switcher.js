import { normalize } from '../core/paths.js';

// Puntuación difusa: las letras de la búsqueda deben aparecer en orden.
// Premia letras seguidas y comienzos de palabra. Devuelve -1 si no encaja.
export function fuzzyScore(query, texto) {
  const q = normalize(query).replace(/\s+/g, '');
  const s = normalize(texto);
  if (!q) return 0;
  let qi = 0, score = 0, racha = 0, ultimo = -2;
  for (let i = 0; i < s.length && qi < q.length; i++) {
    if (s[i] !== q[qi]) continue;
    score += 1;
    if (ultimo === i - 1) { racha++; score += racha * 2; } else racha = 0;
    if (i === 0 || ' /-_.'.includes(s[i - 1])) score += 4;
    ultimo = i;
    qi++;
  }
  if (qi < q.length) return -1;
  return score - s.length * 0.02;
}

// Selector genérico: lo usan la apertura rápida (Ctrl+O) y la paleta de comandos (Ctrl+P).
// items(consulta) → [{ label, detail?, hint?, run }]
export function openSwitcher({ placeholder, items, emptyText = 'Sin resultados', onCancel }) {
  document.querySelector('.modal-bg.switcher-bg')?.remove();
  const fondo = document.createElement('div');
  fondo.className = 'modal-bg switcher-bg';
  fondo.innerHTML = `<div class="modal switcher" role="dialog" aria-modal="true">
      <input class="switcher-input" type="text" spellcheck="false" autocomplete="off">
      <ul class="switcher-list" role="listbox"></ul>
      <div class="switcher-foot"><span>↑↓ moverse</span><span>↵ abrir</span><span>esc cerrar</span></div>
    </div>`;
  document.body.appendChild(fondo);
  const input = fondo.querySelector('input');
  const lista = fondo.querySelector('ul');
  input.placeholder = placeholder;
  let actuales = [], sel = 0;

  const cerrar = () => fondo.remove();
  const ejecutar = (i) => { const it = actuales[i]; if (!it) return; cerrar(); it.run(); };

  const pintar = () => {
    actuales = items(input.value).slice(0, 50);
    sel = Math.min(sel, Math.max(0, actuales.length - 1));
    lista.innerHTML = '';
    if (!actuales.length) { lista.innerHTML = `<li class="switcher-empty"></li>`; lista.firstChild.textContent = emptyText; return; }
    actuales.forEach((it, i) => {
      const li = document.createElement('li');
      li.className = `switcher-item${i === sel ? ' selected' : ''}`;
      li.setAttribute('role', 'option');
      li.innerHTML = '<div class="si-main"><span class="si-label"></span><span class="si-detail"></span></div><kbd class="si-hint"></kbd>';
      li.querySelector('.si-label').textContent = it.label;
      li.querySelector('.si-detail').textContent = it.detail || '';
      const hint = li.querySelector('.si-hint');
      if (it.hint) hint.textContent = it.hint; else hint.remove();
      li.addEventListener('mousemove', () => { if (sel !== i) { sel = i; marcar(); } });
      li.addEventListener('click', () => ejecutar(i));
      lista.appendChild(li);
    });
  };
  const marcar = () => {
    [...lista.children].forEach((li, i) => li.classList.toggle('selected', i === sel));
    lista.children[sel]?.scrollIntoView({ block: 'nearest' });
  };

  input.addEventListener('input', () => { sel = 0; pintar(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, actuales.length); marcar(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + actuales.length) % Math.max(1, actuales.length); marcar(); }
    else if (e.key === 'Enter') { e.preventDefault(); ejecutar(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); cerrar(); onCancel?.(); }
  });
  fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) { cerrar(); onCancel?.(); } });
  pintar();
  input.focus();
  // Permite repintar cuando llegan datos que se cargan después (p. ej. archivos recientes).
  return { refresh: () => { if (fondo.isConnected) pintar(); } };
}
