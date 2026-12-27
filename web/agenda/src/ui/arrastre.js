// Arrastrar tarjetas con ratón o con el dedo (mismo código): con el ratón empieza al moverse unos píxeles;
// con el dedo, tras mantener pulsado un momento. Los destinos son elementos con data-drop.
// opciones: { contenedor, alSoltar(id, destino, elDestino), alEmpezar?(id), alTerminar?(), destinos?() }
export function activarArrastre(raiz, opciones) {
  let estado = null;
  const LONG = 330;

  const abajo = (e) => {
    const fila = e.target.closest('[data-drag]');
    if (!fila || e.button > 0 || e.target.closest('a, button, input, textarea, select')) return;
    estado = { fila, id: fila.dataset.id, x: e.clientX, y: e.clientY, tipo: e.pointerType, activo: false, puntero: e.pointerId };
    if (e.pointerType !== 'mouse') estado.timer = setTimeout(() => { if (estado) empezar(e); }, LONG);
  };

  const empezar = () => {
    const { fila } = estado;
    estado.activo = true;
    const r = fila.getBoundingClientRect();
    const fantasma = fila.cloneNode(true);
    fantasma.classList.add('ag-fantasma');
    fantasma.style.width = `${r.width}px`;
    document.body.appendChild(fantasma);
    estado.fantasma = fantasma;
    estado.dx = estado.x - r.left; estado.dy = estado.y - r.top;
    fila.classList.add('ag-origen');
    document.body.classList.add('ag-arrastrando');
    try { fila.setPointerCapture(estado.puntero); } catch { /* sin captura */ }
    navigator.vibrate?.(12);
    opciones.alEmpezar?.(estado.id);
    mover({ clientX: estado.x, clientY: estado.y });
  };

  const mover = (e) => {
    if (!estado) return;
    if (!estado.activo) {
      const d = Math.hypot(e.clientX - estado.x, e.clientY - estado.y);
      if (estado.tipo === 'mouse' && d > 5) empezar();
      else if (estado.tipo !== 'mouse' && d > 10) { clearTimeout(estado.timer); estado = null; } // era desplazar
      return;
    }
    e.preventDefault?.();
    estado.px = e.clientX; estado.py = e.clientY;
    estado.fantasma.style.transform = `translate(${e.clientX - estado.dx}px, ${e.clientY - estado.dy}px) rotate(1.5deg)`;
    const debajo = document.elementFromPoint(e.clientX, e.clientY);
    const destino = debajo?.closest('[data-drop]') || null;
    if (destino !== estado.destino) {
      estado.destino?.classList.remove('ag-sobre');
      destino?.classList.add('ag-sobre');
      estado.destino = destino;
    }
    autoDesplazar(e.clientX, e.clientY);
  };

  // Cerca de un borde del contenedor que se desplaza, avanza solo.
  const autoDesplazar = (x, y) => {
    cancelAnimationFrame(estado?.raf);
    if (!estado) return;
    const cont = (document.elementFromPoint(x, y)?.closest('.ag-scroll-x, .ag-scroll')) || opciones.contenedor?.();
    if (!cont) return;
    const r = cont.getBoundingClientRect(), m = 48;
    let vx = 0, vy = 0;
    if (x < r.left + m) vx = -12; else if (x > r.right - m) vx = 12;
    if (y < r.top + m) vy = -12; else if (y > r.bottom - m) vy = 12;
    if (!vx && !vy) return;
    cont.scrollBy(vx, vy);
    estado.raf = requestAnimationFrame(() => estado && autoDesplazar(estado.px ?? x, estado.py ?? y));
  };

  const arriba = () => {
    if (!estado) return;
    clearTimeout(estado.timer);
    cancelAnimationFrame(estado.raf);
    const { activo, destino, id, fila, fantasma } = estado;
    estado = null;
    if (!activo) return;
    fantasma.remove();
    fila.classList.remove('ag-origen');
    destino?.classList.remove('ag-sobre');
    document.body.classList.remove('ag-arrastrando');
    // El clic que sigue a soltar no debe abrir la ficha.
    const anular = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', anular, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', anular, { capture: true }), 50);
    opciones.alTerminar?.();
    if (destino) opciones.alSoltar(id, destino.dataset.drop, destino);
  };

  const cancelarToque = (e) => { if (estado?.activo) e.preventDefault(); };
  raiz.addEventListener('pointerdown', abajo);
  window.addEventListener('pointermove', mover, { passive: false });
  window.addEventListener('pointerup', arriba);
  window.addEventListener('pointercancel', arriba);
  raiz.addEventListener('touchmove', cancelarToque, { passive: false });
  raiz.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-drag]') && e.pointerType !== 'mouse') e.preventDefault(); });
  return () => {
    raiz.removeEventListener('pointerdown', abajo);
    window.removeEventListener('pointermove', mover);
    window.removeEventListener('pointerup', arriba);
    window.removeEventListener('pointercancel', arriba);
    raiz.removeEventListener('touchmove', cancelarToque);
  };
}

// Deslizar una fila a los lados (pantallas táctiles): pasado el tope, se hace la acción al soltar.
export function activarDeslizar(raiz, { accion, etiqueta }) {
  let s = null;
  const TOPE = 90;
  raiz.addEventListener('touchstart', (e) => {
    const fila = e.target.closest('.ag-row');
    if (!fila || e.touches.length !== 1 || fila.classList.contains('k-periodo')) { s = null; return; }
    s = { fila, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, decidido: false, horizontal: false };
  }, { passive: true });
  raiz.addEventListener('touchmove', (e) => {
    if (!s || document.body.classList.contains('ag-arrastrando')) return;
    const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
    if (!s.decidido) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.decidido = true; s.horizontal = Math.abs(dx) > Math.abs(dy) * 1.4;
    }
    if (!s.horizontal) return;
    e.preventDefault();
    s.dx = dx;
    s.fila.style.transform = `translateX(${dx}px)`;
    s.fila.dataset.desliz = dx > 0 ? 'der' : 'izq';
    s.fila.style.setProperty('--etq', `"${etiqueta(dx > 0 ? 'der' : 'izq')}"`);
    s.fila.classList.toggle('pasado', Math.abs(dx) > TOPE);
  }, { passive: false });
  raiz.addEventListener('touchend', () => {
    if (!s) return;
    const { fila, dx, horizontal } = s;
    s = null;
    if (!horizontal) return;
    fila.style.transition = 'transform .18s ease';
    fila.style.transform = '';
    setTimeout(() => { fila.style.transition = ''; fila.classList.remove('pasado'); delete fila.dataset.desliz; }, 200);
    if (Math.abs(dx) > TOPE) accion(fila.dataset.id, dx > 0 ? 'der' : 'izq');
  });
}
