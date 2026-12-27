// Nombre del archivo como título arriba de la nota (como el «título en línea» de Obsidian).
// No forma parte del texto del archivo: al cambiarlo se renombra el archivo.
import { Compartment, Prec } from '@codemirror/state';
import { EditorView, Decoration, WidgetType, keymap } from '@codemirror/view';
import { settings } from '../core/settings.js';

export const tituloCompartment = new Compartment();
export const tituloActivo = () => settings.get('tituloEnNota', true) !== false;

// api: { datos(view) → { texto, editable } | null, renombrar(view, nuevo) → Promise<boolean> }
let api = null;
export function configurarTitulo(a) { api = a; }

// El editor solo mide las alturas al cambiar el documento o la ventana: si el título cambia de alto (p. ej. un
// nombre largo que ocupa dos líneas), hay que avisarle; si no, cree que las líneas están más arriba y, entre otras
// cosas, dibuja mal la selección de varias líneas.
function ajustarAlto(ta, view) {
  const antes = ta.offsetHeight;
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight}px`;
  if (view && ta.offsetHeight !== antes) view.requestMeasure();
}

function pintar(view, caja) {
  const ta = caja.querySelector('textarea');
  const d = api?.datos(view) || null;
  caja.hidden = !d;
  if (!d || document.activeElement === ta) return;
  ta.value = d.texto;
  ta.readOnly = !d.editable;
  ta.title = d.editable ? 'Nombre del archivo: cámbialo para renombrarlo' : 'Nombre del archivo';
  ajustarAlto(ta, view);
}

class TituloWidget extends WidgetType {
  eq() { return true; }
  toDOM(view) {
    const caja = document.createElement('div');
    caja.className = 'cm-titulo-nota';
    const ta = document.createElement('textarea');
    ta.rows = 1;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'Nombre del archivo');
    ta.placeholder = 'Sin título';
    caja.appendChild(ta);
    let original = '';
    const alEditor = () => { view.focus(); view.dispatch({ selection: { anchor: 0 }, scrollIntoView: true }); };
    const confirmar = async () => {
      const d = api?.datos(view);
      const nuevo = ta.value.replace(/\s*\n\s*/g, ' ').trim();
      if (!d?.editable || !nuevo || nuevo === original) { ta.value = original; ajustarAlto(ta, view); return; }
      const hecho = await api.renombrar(view, nuevo).catch(() => false);
      if (!hecho) { ta.value = original; ajustarAlto(ta, view); }
      else pintar(view, caja);
    };
    ta.addEventListener('focus', () => { original = api?.datos(view)?.texto ?? ta.value; });
    ta.addEventListener('input', () => { if (ta.value.includes('\n')) ta.value = ta.value.replace(/\s*\n\s*/g, ' '); ajustarAlto(ta, view); });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || (e.key === 'ArrowDown' && ta.selectionEnd === ta.value.length)) { e.preventDefault(); ta.blur(); alEditor(); }
      else if (e.key === 'Escape') { e.preventDefault(); ta.value = original; ajustarAlto(ta, view); ta.blur(); alEditor(); }
    });
    ta.addEventListener('blur', () => { confirmar(); });
    pintar(view, caja);
    requestAnimationFrame(() => ajustarAlto(ta, view));
    return caja;
  }
  ignoreEvent() { return true; }
  get estimatedHeight() { return 56; }
}

const decoracion = Decoration.set([Decoration.widget({ widget: new TituloWidget(), block: true, side: -1 }).range(0)]);

// Flecha arriba con el cursor al principio de la nota: sube al título.
// (Desde otro punto de la primera línea, la primera pulsación lleva al principio, como siempre.)
function subirAlTitulo(view) {
  const r = view.state.selection.main;
  if (!r.empty || r.head !== 0) return false;
  const ta = view.dom.querySelector('.cm-titulo-nota textarea');
  if (!ta || ta.closest('[hidden]') || ta.readOnly) return false;
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  return true;
}

export const tituloExtension = (activo) => (activo ? [EditorView.decorations.of(decoracion), Prec.highest(keymap.of([{ key: 'ArrowUp', run: subirAlTitulo }]))] : []);

export function refrescarTitulo(view) {
  const caja = view?.dom.querySelector('.cm-titulo-nota');
  if (caja) pintar(view, caja);
}
