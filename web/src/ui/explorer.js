import { basename, collator, dirname, isMarkdown, stem, tipoAdjunto } from '../core/paths.js';
import { settings } from '../core/settings.js';

const ETIQUETA = { imagen: 'IMG', audio: 'AUD', video: 'VID', pdf: 'PDF' };
const ICONO = {
  carpeta: '<svg viewBox="0 0 16 16" class="chev"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

// Explorador de archivos en árbol. Llama a los callbacks de la app; no toca el disco.
export class Explorer {
  constructor(el, { onOpen, onAdjunto, onContext, onMove }) {
    this.el = el;
    this.onOpen = onOpen;
    this.onMove = onMove;
    this.onAdjunto = onAdjunto;
    this.onContext = onContext;
    this.abiertas = new Set();
    this.activo = null;
    this.vault = null;

    el.addEventListener('click', (e) => {
      const fila = e.target.closest('.tree-row');
      if (!fila) return;
      const { path, kind } = fila.dataset;
      this.carpetaMarcada = null;
      if (kind === 'folder') { this.toggle(path); return; }
      if (kind === 'attachment') { this.onAdjunto?.(path); return; }
      this.onOpen(path, { newTab: e.ctrlKey || e.metaKey || e.button === 1 });
    });
    el.addEventListener('auxclick', (e) => {
      const fila = e.target.closest('.tree-row');
      if (e.button === 1 && fila?.dataset.kind === 'file') { e.preventDefault(); this.onOpen(fila.dataset.path, { newTab: true }); }
    });
    // Arrastrar notas, adjuntos y carpetas a otra carpeta (o al hueco de abajo, a la raíz).
    // Al soltar en el editor se inserta el enlace ([[nota]] / ![[adjunto]]).
    let arrastrada = null;
    let espera = null;
    const limpiar = () => { el.querySelectorAll('.drop-dentro').forEach((x) => x.classList.remove('drop-dentro')); el.classList.remove('drop-raiz'); clearTimeout(espera); espera = null; };
    const destino = (e) => {
      const fila = e.target.closest('.tree-row');
      if (!fila) return el.contains(e.target) ? { ruta: '', fila: null } : null;
      return { ruta: fila.dataset.kind === 'folder' ? fila.dataset.path : dirname(fila.dataset.path), fila: fila.dataset.kind === 'folder' ? fila : null };
    };
    const valido = (d) => d && arrastrada && d.ruta !== dirname(arrastrada.path) && !(arrastrada.kind === 'folder' && (d.ruta === arrastrada.path || d.ruta.startsWith(`${arrastrada.path}/`)));
    el.addEventListener('dragstart', (e) => {
      const fila = e.target.closest('.tree-row');
      if (!fila || !this.onMove) return;
      arrastrada = { path: fila.dataset.path, kind: fila.dataset.kind };
      e.dataTransfer.effectAllowed = 'copyMove';
      e.dataTransfer.setData('application/x-folio-ruta', JSON.stringify(arrastrada));
      if (arrastrada.kind === 'file') e.dataTransfer.setData('text/plain', `[[${this.vault?.linkText ? this.vault.linkText(arrastrada.path) : stem(arrastrada.path)}]]`);
      else if (arrastrada.kind === 'attachment') e.dataTransfer.setData('text/plain', `![[${this.vault?.attachmentLinkText ? this.vault.attachmentLinkText(arrastrada.path) : basename(arrastrada.path)}]]`);
      fila.classList.add('arrastrando');
    });
    el.addEventListener('dragend', (e) => { e.target.closest?.('.tree-row')?.classList.remove('arrastrando'); arrastrada = null; limpiar(); });
    el.addEventListener('dragover', (e) => {
      if (!arrastrada) return;
      const d = destino(e);
      limpiar();
      if (!valido(d)) { e.dataTransfer.dropEffect = 'none'; return; }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (d.fila) {
        d.fila.classList.add('drop-dentro');
        // Una carpeta cerrada se abre si te quedas encima un momento.
        if (!this.abiertas.has(d.ruta)) espera = setTimeout(() => { this.abiertas.add(d.ruta); this.render(); }, 700);
      } else if (!e.target.closest('.tree-row')) el.classList.add('drop-raiz');
      else el.querySelector(`.tree-row.folder[data-path="${CSS.escape(d.ruta)}"]`)?.classList.add('drop-dentro');
    });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) limpiar(); });
    el.addEventListener('drop', (e) => {
      if (!arrastrada) return;
      e.preventDefault();
      const d = destino(e);
      const a = arrastrada;
      const ok = valido(d);
      limpiar();
      arrastrada = null;
      if (ok) this.onMove(a.path, a.kind, d.ruta);
    });

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const fila = e.target.closest('.tree-row');
      this.onContext(e, fila ? { path: fila.dataset.path, kind: fila.dataset.kind } : { path: '', kind: 'folder' });
    });
  }

  // Mientras se lee la carpeta de una bóveda nueva.
  leyendo(n) {
    this.el.innerHTML = `<div class="tree-leyendo"><span class="tree-spin"></span>Leyendo la carpeta…${n ? ` <b>${n.toLocaleString('es-ES')}</b> elementos` : ''}</div>`;
  }

  setVault(vault) { this.vault = vault; this.abiertas.clear(); this.render(); }

  toggle(path) {
    if (this.abiertas.has(path)) this.abiertas.delete(path); else this.abiertas.add(path);
    this.render();
  }

  // Lleva el explorador hasta una carpeta: despliega sus carpetas (y ella), la marca y la deja en el centro.
  revelarCarpeta(path) {
    this.carpetaMarcada = path;
    let d = path;
    while (d) { this.abiertas.add(d); d = dirname(d); }
    this.render();
    const fila = this.el.querySelector(`.tree-row.folder[data-path="${CSS.escape(path)}"]`);
    fila?.scrollIntoView({ block: 'center' });
  }

  // Marca el archivo activo y despliega sus carpetas.
  reveal(path) {
    this.activo = path;
    if (path) this.carpetaMarcada = null;
    let d = path ? dirname(path) : '';
    while (d) { this.abiertas.add(d); d = dirname(d); }
    this.render();
  }

  render() {
    if (!this.vault) {
      this.el.innerHTML = '<div class="tree-empty">Ninguna bóveda abierta.<br>Elige una en el menú de arriba o abre un archivo externo.</div>';
      return;
    }
    // Construye el árbol a partir de las listas planas de la bóveda.
    const raiz = { carpetas: new Map(), archivos: [], adjuntos: [] };
    const nodo = (ruta) => {
      let n = raiz;
      for (const parte of ruta.split('/').filter(Boolean)) {
        if (!n.carpetas.has(parte)) n.carpetas.set(parte, { carpetas: new Map(), archivos: [], adjuntos: [] });
        n = n.carpetas.get(parte);
      }
      return n;
    };
    this.vault.folders.forEach((f) => nodo(f));
    this.vault.files.forEach((f) => nodo(dirname(f)).archivos.push(f));
    if (settings.get('mostrarTextos', true)) (this.vault.textos || []).forEach((f) => nodo(dirname(f)).archivos.push(f));
    if (settings.get('mostrarAdjuntos', true)) (this.vault.attachments || []).forEach((a) => nodo(dirname(a)).adjuntos.push(a));

    const frag = document.createDocumentFragment();
    const pintar = (n, ruta, nivel) => {
      [...n.carpetas.keys()].sort(collator.compare).forEach((nombre) => {
        const p = ruta ? `${ruta}/${nombre}` : nombre;
        const abierta = this.abiertas.has(p);
        const f = fila(p, 'folder', nombre, nivel, abierta);
        if (p === this.carpetaMarcada) f.classList.add('hallada');
        frag.appendChild(f);
        if (abierta) pintar(n.carpetas.get(nombre), p, nivel + 1);
      });
      n.archivos.sort((a, b) => collator.compare(basename(a), basename(b))).forEach((f) => {
        const fl = fila(f, 'file', isMarkdown(f) ? stem(f) : basename(f), nivel, false, f === this.activo);
        if (!isMarkdown(f)) fl.classList.add('texto-plano');
        frag.appendChild(fl);
      });
      n.adjuntos.sort((a, b) => collator.compare(basename(a), basename(b))).forEach((a) => {
        frag.appendChild(fila(a, 'attachment', basename(a), nivel, false, false));
      });
    };
    pintar(raiz, '', 0);
    this.el.replaceChildren(frag);
    if (!this.vault.files.length && !this.vault.folders.length) {
      this.el.innerHTML = '<div class="tree-empty">Carpeta vacía. Crea una nota con el botón +.</div>';
    }
  }
}

function fila(path, kind, nombre, nivel, abierta, activa) {
  const div = document.createElement('div');
  div.className = `tree-row ${kind}${abierta ? ' open' : ''}${activa ? ' active' : ''}`;
  div.dataset.path = path;
  div.dataset.kind = kind;
  div.draggable = true;
  div.style.paddingLeft = `${(8 + nivel * 14) / 14}rem`;
  div.title = path;
  div.innerHTML = `${kind === 'folder' ? ICONO.carpeta : kind === 'attachment' ? `<span class="adj-tipo">${ETIQUETA[tipoAdjunto(path)] || ''}</span>` : '<span class="dot"></span>'}<span class="name"></span>`;
  div.querySelector('.name').textContent = nombre;
  return div;
}
