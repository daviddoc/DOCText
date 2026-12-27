// Barra de ubicación de cada panel: «Carpeta › Subcarpeta › Nota › Encabezado › Subencabezado».
// Los encabezados son los de la sección donde está el cursor (o la primera línea visible, si el cursor no se ve):
// hacen de «encabezados persistentes». Cada trozo abre un menú para saltar a lo que tiene al lado.
import { EditorView } from '@codemirror/view';
import { stem } from '../core/paths.js';
import { settings } from '../core/settings.js';

const cache = new WeakMap(); // doc de CodeMirror → encabezados

// Encabezados ATX fuera de bloques de código y del YAML inicial: [{ linea, nivel, texto }] (linea desde 1).
export function encabezados(doc) {
  let r = cache.get(doc);
  if (r) return r;
  r = [];
  let valla = null;
  let i = 1;
  if (doc.lines > 1 && doc.line(1).text === '---') { // propiedades YAML
    for (let k = 2; k <= doc.lines; k++) if (/^(---|\.\.\.)\s*$/.test(doc.line(k).text)) { i = k + 1; break; }
  }
  for (; i <= doc.lines; i++) {
    const t = doc.line(i).text;
    const v = /^\s{0,3}(`{3,}|~{3,})/.exec(t);
    if (v) { if (!valla) valla = v[1]; else if (v[1][0] === valla[0] && v[1].length >= valla.length) valla = null; continue; }
    if (valla) continue;
    const m = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(t);
    if (m && m[2]) r.push({ linea: i, nivel: m[1].length, texto: limpiar(m[2]) });
  }
  cache.set(doc, r);
  return r;
}
const limpiar = (s) => s.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`~=]+/g, '').trim();

// Encabezados que contienen la línea n (del más general al más concreto).
export function cadena(lista, n) {
  const pila = [];
  for (const h of lista) {
    if (h.linea > n) break;
    while (pila.length && pila[pila.length - 1].nivel >= h.nivel) pila.pop();
    pila.push(h);
  }
  return pila;
}

export function montarUbicacion(app, g) {
  const nav = document.createElement('nav');
  nav.className = 'g-ubicacion';
  nav.setAttribute('aria-label', 'Ubicación en la nota');
  nav.hidden = true;
  g.el.querySelector('.group-bar').after(nav);
  let firma = '';

  const lineaRef = () => {
    const v = g.editor.view;
    const cab = v.state.doc.lineAt(v.state.selection.main.head).number;
    const r = v.scrollDOM.getBoundingClientRect();
    const c = v.coordsAtPos(v.state.selection.main.head);
    if (c && c.top >= r.top && c.bottom <= r.bottom) return cab;
    const b = v.lineBlockAtHeight(v.scrollDOM.scrollTop + 2);
    return v.state.doc.lineAt(b.from).number;
  };

  const boton = (texto, titulo, alPulsar, clase = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ub-i ${clase}`;
    b.textContent = texto;
    b.title = titulo;
    b.setAttribute('aria-haspopup', 'menu');
    b.addEventListener('mousedown', (e) => e.preventDefault()); // el editor no pierde el cursor
    b.addEventListener('click', (e) => { e.stopPropagation(); const rr = b.getBoundingClientRect(); alPulsar(rr.left, rr.bottom + 2); });
    return b;
  };

  const saltar = (linea) => {
    const v = g.editor.view;
    const l = v.state.doc.line(Math.min(linea, v.state.doc.lines));
    app.focusGroup?.(g);
    v.dispatch({ selection: { anchor: l.from }, effects: EditorView.scrollIntoView(l.from, { y: 'start', yMargin: 8 }) });
    v.focus();
  };

  const menuCarpeta = (carpeta, x, y) => {
    const vault = app.vault;
    if (!vault) return;
    const pref = carpeta ? `${carpeta}/` : '';
    const dentro = (p) => p.startsWith(pref) && !p.slice(pref.length).includes('/');
    const subs = vault.folders.filter(dentro);
    const notas = vault.files.filter(dentro);
    const items = [
      ...subs.map((f) => ({ label: `📁 ${f.slice(pref.length)}`, run: () => setTimeout(() => menuCarpeta(f, x, y), 0) })),
      ...(subs.length && notas.length ? ['-'] : []),
      ...notas.map((f) => ({ label: stem(f), checked: f === g.tabs[g.active]?.doc.path, run: () => app.open(f, { group: g }) })),
    ];
    if (items.length) app.mostrarMenu(x, y, items);
  };

  const menuEncabezado = (lista, pila, k, x, y) => {
    const h = pila[k];
    const padre = pila[k - 1] || null;
    const iP = padre ? lista.indexOf(padre) : -1;
    let finP = lista.length;
    if (padre) for (let j = iP + 1; j < lista.length; j++) if (lista[j].nivel <= padre.nivel) { finP = j; break; }
    const hermanos = lista.slice(iP + 1, finP).filter((x2) => x2.nivel === h.nivel);
    const iH = lista.indexOf(h);
    const hijos = [];
    for (let j = iH + 1; j < lista.length && lista[j].nivel > h.nivel; j++) hijos.push(lista[j]);
    const minHijo = Math.min(...hijos.map((x2) => x2.nivel));
    const items = hermanos.map((x2) => ({ label: x2.texto || '(sin título)', checked: x2 === h, run: () => saltar(x2.linea) }));
    if (hijos.length) items.push('-', ...hijos.map((x2) => ({ label: `${'  '.repeat(x2.nivel - minHijo)}↳ ${x2.texto || '(sin título)'}`, run: () => saltar(x2.linea) })));
    app.mostrarMenu(x, y, items);
  };

  const pintar = () => {
    const t = g.tabs[g.active];
    const doc = t?.doc;
    const activa = settings.get('barraUbicacion', true) !== false;
    if (!activa || !doc || doc.vista) { nav.hidden = true; firma = ''; return; }
    nav.hidden = false;
    const view = g.editor.view;
    const lista = g.mode === 'read' ? [] : encabezados(view.state.doc);
    const pila = lista.length ? cadena(lista, lineaRef()) : [];
    const ruta = doc.file ? doc.file.name : doc.path;
    const f = JSON.stringify([ruta, pila.map((h) => [h.linea, h.texto])]);
    if (f === firma) return;
    firma = f;
    const partes = [];
    if (!doc.file && doc.path) {
      const seg = doc.path.split('/');
      seg.slice(0, -1).forEach((s, i) => { const carpeta = seg.slice(0, i + 1).join('/'); partes.push(boton(s, carpeta, (x, y) => menuCarpeta(carpeta, x, y), 'ub-carpeta')); });
      const carpeta = seg.slice(0, -1).join('/');
      partes.push(boton(stem(doc.path), 'Notas de esta carpeta', (x, y) => menuCarpeta(carpeta, x, y), 'ub-nota'));
    } else partes.push(boton(app.docTitle(doc), doc.file?.name || '', () => {}, 'ub-nota'));
    pila.forEach((h, k) => partes.push(boton(h.texto || '(sin título)', `${'#'.repeat(h.nivel)} ${h.texto}`, (x, y) => menuEncabezado(lista, pila, k, x, y), 'ub-enc')));
    const nodos = [];
    partes.forEach((p, i) => { if (i) { const s = document.createElement('span'); s.className = 'ub-sep'; s.textContent = '›'; s.setAttribute('aria-hidden', 'true'); nodos.push(s); } nodos.push(p); });
    nav.replaceChildren(...nodos);
    nav.scrollLeft = nav.scrollWidth; // lo más concreto (al final) siempre a la vista
  };

  let raf = 0;
  const pronto = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(pintar); };
  g.editor.view.scrollDOM.addEventListener('scroll', pronto, { passive: true });
  return { pintar: () => { firma = ''; pintar(); }, pronto };
}
