import { EditorView } from '@codemirror/view';

// Mantener el mismo punto de la nota al pasar de editar a leer y al revés.
// La posición se expresa como «línea de la nota» con decimales (0 = primera línea):
// en el editor sale de la línea que está arriba del todo; en la lectura, de los bloques
// marcados con data-sl (la línea de origen de cada párrafo, encabezado, elemento de lista…).

// ---------- Editor ----------
export function posicionEditor(view) {
  const sd = view.scrollDOM;
  if (!sd.offsetParent && !sd.getClientRects().length) return null; // oculto
  if (sd.scrollTop <= 1) return 0;
  const alto = sd.getBoundingClientRect().top - view.documentTop;
  const blk = view.lineBlockAtHeight(Math.max(0, alto));
  const n = view.state.doc.lineAt(blk.from).number - 1;
  const frac = blk.height > 0 ? Math.min(1, Math.max(0, (alto - blk.top) / blk.height)) : 0;
  return n + frac;
}

export function irEditor(view, linea, { moverCursor = true } = {}) {
  const doc = view.state.doc;
  if (linea <= 0) { view.scrollDOM.scrollTop = 0; return; }
  const n = Math.min(doc.lines, Math.floor(linea) + 1);
  const frac = Math.max(0, linea - Math.floor(linea));
  const l = doc.line(n);
  const efectos = [EditorView.scrollIntoView(l.from, { y: 'start', yMargin: 0 })];
  // Si el cursor se queda fuera de la vista, se trae a la primera línea visible (para no saltar al escribir).
  const cursor = view.state.selection.main.head;
  const fuera = moverCursor && (cursor < view.viewport.from || cursor > view.viewport.to || Math.abs(doc.lineAt(cursor).number - n) > 60);
  view.dispatch({ effects: efectos, ...(fuera ? { selection: { anchor: l.from } } : {}) });
  if (frac > 0.02) {
    view.requestMeasure({
      read: () => view.lineBlockAt(l.from).height,
      write: (alto) => { view.scrollDOM.scrollTop += Math.round(frac * alto); },
    });
  }
}

// ---------- Lectura ----------
// Cada bloque ocupa las líneas [sl, fin) de la nota y la franja [y, y + alto] de la pantalla.
function bloques(pane, previewEl) {
  const top = pane.getBoundingClientRect().top - pane.scrollTop;
  const lista = [];
  for (const el of previewEl.querySelectorAll('[data-sl]')) {
    if (el.closest('.embed-cuerpo')) continue; // líneas de otra nota incrustada
    const r = el.getBoundingClientRect();
    if (!r.height) continue; // oculto (plegado)
    const sl = Number(el.dataset.sl);
    const fin = Math.max(sl + 1, Number(el.dataset.sle) || sl + 1);
    lista.push({ sl, fin, y: r.top - top, alto: r.height });
  }
  return lista;
}

export function posicionLectura(pane, previewEl) {
  if (!pane.getClientRects().length) return null;
  const y = pane.scrollTop;
  if (y <= 1) return 0;
  const lista = bloques(pane, previewEl);
  if (!lista.length) return null;
  // El bloque más concreto (el más bajo) que contiene esa altura.
  let dentro = null;
  for (const b of lista) if (y >= b.y && y < b.y + b.alto && (!dentro || b.alto < dentro.alto)) dentro = b;
  if (dentro) return dentro.sl + ((y - dentro.y) / dentro.alto) * (dentro.fin - dentro.sl);
  // Entre dos bloques (márgenes, líneas en blanco).
  let antes = null;
  let despues = null;
  for (const b of lista) {
    if (b.y + b.alto <= y) { if (!antes || b.y + b.alto > antes.y + antes.alto) antes = b; }
    else if (b.y > y && (!despues || b.y < despues.y)) despues = b;
  }
  if (!antes) return despues ? despues.sl * (y / Math.max(1, despues.y)) : 0;
  if (!despues) return antes.fin;
  const fondo = antes.y + antes.alto;
  return antes.fin + ((y - fondo) / Math.max(1, despues.y - fondo)) * Math.max(0, despues.sl - antes.fin);
}

export function irLectura(pane, previewEl, linea) {
  if (linea <= 0) { pane.scrollTop = 0; return true; }
  const lista = bloques(pane, previewEl);
  if (!lista.length) return false;
  let dentro = null;
  for (const b of lista) {
    if (linea >= b.sl && linea < b.fin && (!dentro || b.fin - b.sl < dentro.fin - dentro.sl || (b.fin - b.sl === dentro.fin - dentro.sl && b.alto < dentro.alto))) dentro = b;
  }
  let y;
  let completo = true;
  if (dentro) y = dentro.y + ((linea - dentro.sl) / (dentro.fin - dentro.sl)) * dentro.alto;
  else {
    let antes = null;
    let despues = null;
    for (const b of lista) {
      if (b.fin <= linea) { if (!antes || b.fin > antes.fin || (b.fin === antes.fin && b.y + b.alto > antes.y + antes.alto)) antes = b; }
      else if (b.sl > linea && (!despues || b.sl < despues.sl || (b.sl === despues.sl && b.y < despues.y))) despues = b;
    }
    if (!antes) y = despues ? (linea / Math.max(1, despues.sl)) * despues.y : 0;
    else if (!despues) { y = antes.y + antes.alto; completo = false; } // aún no se ha pintado esa parte
    else {
      const fondo = antes.y + antes.alto;
      y = fondo + ((linea - antes.fin) / Math.max(1, despues.sl - antes.fin)) * (despues.y - fondo);
    }
  }
  pane.scrollTop = Math.max(0, Math.round(y));
  return completo;
}

// ---------- «Ambos»: desplazamiento a la vez ----------
// Coloca el editor en esa línea sin tocar el cursor ni pasar por una transacción (para seguir al otro lado al momento).
export function fijarEditor(view, linea) {
  const sd = view.scrollDOM;
  const doc = view.state.doc;
  if (linea <= 0) { sd.scrollTop = 0; return; }
  const n = Math.min(doc.lines, Math.floor(linea) + 1);
  const frac = Math.max(0, Math.min(1, linea - Math.floor(linea)));
  const b = view.lineBlockAt(doc.line(n).from);
  const desfase = view.documentTop - sd.getBoundingClientRect().top + sd.scrollTop;
  sd.scrollTop = Math.round(b.top + frac * b.height + desfase);
}

const alFinal = (el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 2;

// Une el desplazamiento del editor y de la lectura de un panel. `activo()` dice si toca (modo «Ambos» y ajuste encendido).
export function enlazarDesplazamiento(view, pane, previewEl, activo) {
  const sd = view.scrollDOM;
  let ignorar = { lado: null, hasta: 0 };
  let cuadro = 0;
  const seguir = (desde) => {
    if (!activo()) return;
    if (ignorar.lado === desde && performance.now() < ignorar.hasta) return;
    cancelAnimationFrame(cuadro);
    cuadro = requestAnimationFrame(() => {
      try {
        if (desde === 'editor') {
          ignorar = { lado: 'lectura', hasta: performance.now() + 120 };
          if (alFinal(sd) && sd.scrollTop > 0) pane.scrollTop = pane.scrollHeight;
          else { const l = posicionEditor(view); if (l != null) irLectura(pane, previewEl, l); }
        } else {
          ignorar = { lado: 'editor', hasta: performance.now() + 120 };
          if (alFinal(pane) && pane.scrollTop > 0) sd.scrollTop = sd.scrollHeight;
          else { const l = posicionLectura(pane, previewEl); if (l != null) fijarEditor(view, l); }
        }
      } catch { /* la vista se está repintando */ }
    });
  };
  sd.addEventListener('scroll', () => seguir('editor'), { passive: true });
  pane.addEventListener('scroll', () => seguir('lectura'), { passive: true });
}
