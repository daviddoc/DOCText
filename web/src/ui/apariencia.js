import { Decoration, ViewPlugin } from '@codemirror/view';
import { settings } from '../core/settings.js';

// Apariencia del texto: dónde se coloca (pegado a la izquierda o centrado) y cómo es el cursor
// (barra o bloque, con o sin parpadeo, y su color). Todo se aplica con variables y atributos en <html>,
// así que vale para todos los paneles a la vez y sin tocar el editor.

export const ANCHOS = [
  ['izquierda', 'Pegado a la izquierda (ocupa todo el ancho)'],
  ['legible', 'Pegado a la izquierda, con ancho máximo'],
  ['centrado', 'Centrado, con ancho máximo'],
];
export const FORMAS = [['barra', 'Barra fina'], ['bloque', 'Bloque']];
export const COLORES_CURSOR = [
  ['', 'Color de acento'],
  ['#2fd4a0', 'Verde azulado'],
  ['#f5a524', 'Ámbar'],
  ['#ff5d8f', 'Rosa'],
  ['#4da3ff', 'Azul'],
  ['#e8e8e8', 'Claro'],
];
const HEX = /^#[0-9a-f]{6}$/i;

export const ESCALA_MIN = 100, ESCALA_MAX = 160;
export const escalaUI = () => Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, Number(settings.get('escalaUI', 100)) || 100));

export function aplicarApariencia() {
  const raiz = document.documentElement;
  // Enlace de emergencia: «?escala=100» devuelve la interfaz a su tamaño normal si una escala muy alta estorbara.
  if (new URLSearchParams(location.search).has('escala')) { settings.set('escalaUI', 100); }
  raiz.style.setProperty('--ui', String(escalaUI() / 100));
  const ancho = settings.get('anchoTexto', 'izquierda');
  raiz.dataset.ancho = ANCHOS.some((a) => a[0] === ancho) ? ancho : 'izquierda';
  raiz.dataset.cursor = settings.get('cursorForma', 'barra') === 'bloque' ? 'bloque' : 'barra';
  raiz.dataset.parpadeo = settings.get('cursorParpadeo', true) ? 'si' : 'no';
  raiz.dataset.guias = settings.get('guiasLista', false) === true ? 'si' : 'no';
  raiz.dataset.nivelH = ['izquierda', 'final'].includes(settings.get('nivelEncabezado', 'no')) ? settings.get('nivelEncabezado') : 'no';
  const color = settings.get('cursorColor', '');
  if (HEX.test(color)) raiz.style.setProperty('--cursor-color', color); else raiz.style.removeProperty('--cursor-color');
  // Letra bajo el cursor de bloque: negra sobre colores claros, blanca sobre oscuros (se recalcula al cambiar de tema).
  const [r, g, b] = rgbDe('var(--cursor-color, var(--accent))');
  raiz.style.setProperty('--cursor-text', 0.2126 * r + 0.7152 * g + 0.0722 * b > 140 ? '#000' : '#fff');
}

function rgbDe(valor) {
  const t = document.createElement('span');
  t.style.color = valor;
  document.body.appendChild(t);
  const c = getComputedStyle(t).color;
  t.remove();
  const n = c.match(/[\d.]+/g) || [];
  if (c.startsWith('color(')) return n.slice(1, 4).map((x) => Number(x) * 255);
  return n.slice(0, 3).map(Number);
}

// El bloque tiene el ancho del carácter que cubre (en una letra proporcional cada carácter mide distinto).
// Se mide tras cada cambio de selección y se guarda en --cursor-w del propio editor.
export const anchoDelCursor = ViewPlugin.fromClass(class {
  constructor(view) { this.view = view; this.medir(); }
  update(u) { if (u.selectionSet || u.docChanged || u.geometryChanged || u.viewportChanged || u.focusChanged) this.medir(); }
  medir() {
    const view = this.view;
    view.requestMeasure({
      read: () => {
        if (document.documentElement.dataset.cursor !== 'bloque') return null;
        const pos = view.state.selection.main.head;
        const a = view.coordsAtPos(pos, 1);
        const linea = view.state.doc.lineAt(pos);
        let w = 0;
        if (a && pos < linea.to) {
          const b = view.coordsAtPos(pos + 1, -1);
          if (b && Math.abs(b.top - a.top) < 4 && b.left > a.left) w = b.left - a.left;
        }
        return w > 1 ? w : view.defaultCharacterWidth;
      },
      write: (w) => { if (w) view.dom.style.setProperty('--cursor-w', `${Math.max(2, Math.round(w * 10) / 10)}px`); },
    });
  }
});

// Cursor de bloque: el carácter bajo el cursor se pinta con el color del cursor y su letra en negro (o blanco, según el
// contraste), como en Obsidian. En el final de línea o en una línea vacía no hay carácter: ahí queda el bloque normal.
const marcaCursor = Decoration.mark({ class: 'cm-cursor-char' });
export const bloqueCursor = ViewPlugin.fromClass(class {
  constructor(view) { this.view = view; this.decorations = this.construir(view); this.latir(); }
  update(u) {
    if (u.selectionSet || u.docChanged || u.focusChanged || u.viewportChanged) this.decorations = this.construir(u.view);
    if (u.selectionSet || u.docChanged || u.focusChanged) this.latir();
  }
  destroy() { clearTimeout(this.reloj); this.view.dom.classList.remove('cm-cursor-apagado'); }
  // Un solo reloj para todos los cursores (de bloque o de barra al final de línea): así parpadean a la vez aunque
  // se creen en momentos distintos. Cada cambio de selección o de texto lo reinicia con el cursor encendido.
  latir() {
    const dom = this.view.dom;
    clearTimeout(this.reloj);
    dom.classList.remove('cm-cursor-apagado');
    const raiz = document.documentElement.dataset;
    if (raiz.cursor !== 'bloque' || raiz.parpadeo === 'no' || !this.view.hasFocus) return;
    const paso = (apagado) => {
      dom.classList.toggle('cm-cursor-apagado', apagado);
      this.reloj = setTimeout(() => paso(!apagado), apagado ? 540 : 660);
    };
    this.reloj = setTimeout(() => paso(true), 660);
  }
  construir(view) {
    const dom = view.dom;
    if (document.documentElement.dataset.cursor !== 'bloque' || !view.hasFocus) { dom.classList.remove('cm-con-cursor-char'); return Decoration.none; }
    const marcas = [];
    let todos = true;
    for (const r of view.state.selection.ranges) {
      if (!r.empty) { todos = false; continue; }
      const linea = view.state.doc.lineAt(r.head);
      if (r.head >= linea.to) { todos = false; continue; }
      const n = view.state.doc.sliceString(r.head, r.head + 2).codePointAt(0) > 0xffff ? 2 : 1;
      marcas.push(marcaCursor.range(r.head, r.head + n));
    }
    dom.classList.toggle('cm-con-cursor-char', todos && marcas.length > 0);
    return Decoration.set(marcas, true);
  }
}, { decorations: (v) => v.decorations });
