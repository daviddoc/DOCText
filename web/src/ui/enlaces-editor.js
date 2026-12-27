import { Decoration, ViewPlugin, EditorView } from '@codemirror/view';
import { RangeSetBuilder } from '@codemirror/state';

// Enlaces en el modo editar: [[nota]], ![[adjunto]], [texto](ruta) y direcciones web.
// Ctrl+clic (Cmd+clic en Mac) o Alt+Intro con el cursor encima los abre, como en Obsidian.
// Ctrl+Mayús+clic: en una pestaña nueva. Ctrl+Alt+clic: en un panel a la derecha.

const RE_WIKI = /!?\[\[([^[\]\n]+?)\]\]/g;
const RE_MD = /!?\[([^\]\n]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g;
const RE_URL = /\bhttps?:\/\/[^\s<>()[\]]+[^\s<>()[\].,;:!?'"]/g;

// Enlaces de una línea con su posición: { from, to, tipo: 'nota' | 'web', destino }.
export function enlacesDeLinea(texto, base = 0) {
  const out = [];
  const ocupado = [];
  const libre = (a, b) => !ocupado.some(([x, y]) => a < y && b > x);
  for (const m of texto.matchAll(RE_WIKI)) {
    const destino = m[1].split('|')[0].trim();
    out.push({ from: base + m.index, to: base + m.index + m[0].length, tipo: 'nota', destino });
    ocupado.push([m.index, m.index + m[0].length]);
  }
  for (const m of texto.matchAll(RE_MD)) {
    if (!libre(m.index, m.index + m[0].length)) continue;
    let destino = m[2];
    try { destino = decodeURIComponent(destino); } catch { /* se deja tal cual */ }
    const web = /^[a-z][a-z0-9+.-]*:/i.test(destino);
    out.push({ from: base + m.index, to: base + m.index + m[0].length, tipo: web ? 'web' : 'nota', destino: web ? m[2] : destino.replace(/\.md$/i, '') });
    ocupado.push([m.index, m.index + m[0].length]);
  }
  for (const m of texto.matchAll(RE_URL)) {
    if (!libre(m.index, m.index + m[0].length)) continue;
    out.push({ from: base + m.index, to: base + m.index + m[0].length, tipo: 'web', destino: m[0] });
  }
  return out;
}

export function enlaceEn(state, pos) {
  const linea = state.doc.lineAt(pos);
  return enlacesDeLinea(linea.text, linea.from).find((e) => pos >= e.from && pos <= e.to) || null;
}

const marca = Decoration.mark({ class: 'cm-enlace', attributes: { title: 'Ctrl+clic: abrir · Ctrl+Mayús+clic: pestaña nueva · Ctrl+Alt+clic: a la derecha' } });

function decorar(view) {
  const b = new RangeSetBuilder();
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const l = view.state.doc.lineAt(pos);
      if (l.length < 5000) for (const e of enlacesDeLinea(l.text, l.from)) b.add(e.from, e.to, marca);
      pos = l.to + 1;
    }
  }
  return b.finish();
}

// `abrir(enlace, { nuevaPestana })` decide qué hacer con el enlace (nota, adjunto o web).
export function enlacesEditor(abrir) {
  const plugin = ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = decorar(view); }
    update(u) { if (u.docChanged || u.viewportChanged) this.decorations = decorar(u.view); }
  }, { decorations: (v) => v.decorations });

  const raton = EditorView.domEventHandlers({
    mousedown(e, view) {
      if (e.button !== 0 || !(e.ctrlKey || e.metaKey)) return false;
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
      if (pos == null) return false;
      const enlace = enlaceEn(view.state, pos);
      if (!enlace) { console.info('[folio] Ctrl+clic en el editor sin enlace debajo (posición', pos, ')'); return false; }
      e.preventDefault();
      abrir(enlace, { nuevaPestana: e.shiftKey && !e.altKey, dividir: e.altKey });
      return true;
    },
  });

  // Con Ctrl (o Cmd) pulsado los enlaces se ven como enlaces: subrayado y mano.
  const tecla = (e) => document.body.classList.toggle('ctrl-pulsado', e.ctrlKey || e.metaKey);
  if (typeof window !== 'undefined' && !window.__folioCtrl) {
    window.__folioCtrl = true;
    window.addEventListener('keydown', tecla, true);
    window.addEventListener('keyup', tecla, true);
    window.addEventListener('blur', () => document.body.classList.remove('ctrl-pulsado'));
  }

  const tema = EditorView.baseTheme({
    '.cm-enlace': { color: 'var(--accent)' },
    '.cm-enlace *': { color: 'inherit' },
  });
  return [plugin, raton, tema];
}

// Enlace bajo el cursor (o justo al lado) del editor.
export function enlaceEnCursor(view) {
  const pos = view.state.selection.main.head;
  return enlaceEn(view.state, pos);
}
