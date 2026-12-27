import { dirname, stem } from '../core/paths.js';
import { parseNote } from '../core/indexer.js';
import { fuzzy, resaltar } from '../core/fuzzy.js';
import { PanelSnippets, PanelPersonas } from './panel-perfil.js';
import { abrirArchivoPerfil } from './perfil-ui.js';
import { promptText } from './dialog.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const VISTAS = [['enlaces', 'Enlaces'], ['esquema', 'Esquema'], ['etiquetas', 'Etiquetas'], ['snippets', 'Snippets'], ['personas', 'Personas']];
const FILTROS_ETIQUETAS = [['todas', 'Todas'], ['base', 'Base'], ['sin-uso', 'Base sin usar'], ['notas', 'Solo en notas']];

// Panel derecho: enlaces entrantes y salientes, esquema de la nota, etiquetas (de las notas y las base del perfil),
// snippets y personas (del perfil: .doctext).
export class RightPanel {
  constructor(el, app) {
    this.app = app;
    this.el = el;
    this.vista = 'enlaces';
    this.pluginViews = [];
    this.q = {}; // consulta de cada pestaña
    this.filtroEtiquetas = 'todas';
    this.paneles = { snippets: new PanelSnippets(this), personas: new PanelPersonas(this) };
    el.innerHTML = '<div class="rp-tabs" role="tablist"></div><div class="rp-search"><input type="search" class="rp-q" autocomplete="off" spellcheck="false" aria-label="Filtrar"></div><div class="rp-body"></div>';
    this.input = el.querySelector('.rp-q');
    this.tabs = el.querySelector('.rp-tabs');
    this.pintarPestanas();
    this.body = el.querySelector('.rp-body');
    el.querySelector('.rp-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.rp-tab');
      if (b) this.show(b.dataset.v);
    });
    this.body.addEventListener('click', (e) => this.onClick(e));
    this.body.addEventListener('dblclick', (e) => { const f = e.target.closest('.rp-tag'); if (f) this.editarEtiqueta(f.closest('.rp-tag-fila')); });
    // Clic derecho (o pulsación larga) en un encabezado del esquema: seleccionar, cortar, copiar o mover su sección.
    this.body.addEventListener('contextmenu', (e) => {
      const h = e.target.closest('.rp-heading');
      if (!h) return;
      e.preventDefault();
      this.app.menuSeccion(e.clientX, e.clientY, Number(h.dataset.line));
    });
    this.input.addEventListener('input', () => {
      this.q[this.vista] = this.input.value;
      const pp = this.paneles[this.vista];
      if (pp?.ficha != null) { pp.guardarYa(); pp.ficha = null; } // buscar vuelve a la lista
      this.render();
    });
    el.addEventListener('keydown', (e) => this.onKey(e));
    this.show(this.vista);
  }

  pintarPestanas() {
    this.tabs.replaceChildren(...[...VISTAS, ...this.pluginViews.map((v) => [v.id, v.title])].map(([id, n]) => {
      const b = document.createElement('button');
      b.className = 'rp-tab'; b.dataset.v = id; b.setAttribute('role', 'tab'); b.textContent = n;
      return b;
    }));
  }

  // Pestañas que añaden los plugins activos.
  setPluginViews(vistas) {
    this.pluginViews = vistas;
    this.pintarPestanas();
    const existe = VISTAS.some(([id]) => id === this.vista) || vistas.some((v) => v.id === this.vista);
    this.show(existe ? this.vista : 'enlaces');
  }

  show(vista) {
    this.vista = vista;
    this.el.querySelectorAll('.rp-tab').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === vista);
      b.setAttribute('aria-selected', b.dataset.v === vista);
    });
    const pv = this.pluginViews.some((v) => v.id === vista);
    this.el.querySelector('.rp-search').hidden = pv;
    this.input.value = this.q[vista] || '';
    this.input.placeholder = { enlaces: 'Filtrar enlaces…', esquema: 'Buscar en el esquema…', etiquetas: 'Buscar etiquetas…', snippets: 'Buscar snippets…', personas: 'Buscar personas…' }[vista] || '';
    this.render();
  }

  // Muestra el panel en esa pestaña y deja el cursor en el buscador (atajo global).
  focusSearch(vista = this.vista) {
    this.app.showRight(vista);
    requestAnimationFrame(() => { this.input.focus(); this.input.select(); });
  }

  consulta() { return (this.q[this.vista] || '').trim(); }

  render() {
    if (this.el.closest('.right-hidden')) return; // no se pinta mientras está oculto
    if (this.editando) return; // no se pisa una etiqueta que se está editando
    const pv = this.pluginViews.find((v) => v.id === this.vista);
    if (pv) {
      this.body.replaceChildren();
      const t = this.app.current;
      try {
        const r = pv.render(this.body, { path: t && !t.doc.file ? t.doc.path : null });
        if (r?.catch) r.catch((err) => this.errorPlugin(pv, err));
      } catch (err) { this.errorPlugin(pv, err); }
      return;
    }
    const panel = this.paneles[this.vista];
    if (panel) { panel.render(this.body, this.consulta()); return; }
    this.body.innerHTML = { enlaces: () => this.enlaces(), esquema: () => this.esquema(), etiquetas: () => this.etiquetas() }[this.vista]();
  }

  errorPlugin(pv, err) {
    console.error(`[folio] plugin ${pv.pid}`, err);
    const d = document.createElement('div');
    d.className = 'rp-empty plugin-error';
    d.textContent = `Error del plugin «${pv.pid}»: ${err?.message || err}`;
    this.body.replaceChildren(d);
  }

  enlaces() {
    const { app } = this;
    const t = app.current;
    if (!t) return '<div class="rp-empty">Ninguna nota abierta.</div>';
    const q = this.consulta();
    const coincide = (texto) => !q || fuzzy(q, texto);
    const marca = (texto) => { const r = q && fuzzy(q, texto); return resaltar(texto, r?.indices); };
    const texto = app.tabState(t).doc.toString();
    let html = '';
    if (t.doc.file) html += '<div class="rp-empty">Archivo externo: no tiene enlaces entrantes.</div>';
    else if (app.index) {
      const todos = app.index.backlinks(t.doc.path);
      const entrantes = todos.filter((b) => coincide(stem(b.path)) || b.lines.some((l) => coincide(l.text)));
      html += `<div class="rp-title">Enlaces entrantes <span>${entrantes.length}</span></div>`;
      if (!entrantes.length) html += `<div class="rp-empty">${q ? 'Sin resultados.' : `Ninguna nota enlaza aquí${app.index.ready ? '' : ' (indexando…)'}.`}</div>`;
      for (const b of entrantes) {
        html += `<div class="rp-group"><button class="rp-file" data-open="${esc(b.path)}"><em class="rp-t">${marca(stem(b.path))}</em><span>${esc(dirname(b.path))}</span></button>`;
        html += b.lines.map((l) => `<button class="rp-line" data-open="${esc(b.path)}" data-line="${l.line}">${marca(l.text.trim().slice(0, 160))}</button>`).join('');
        html += '</div>';
      }
    }
    let salientes = [];
    const vistos = new Set();
    for (const l of parseNote(texto).links) {
      const path = app.vault?.resolve(l.target, t.doc.path || '') || null;
      if (!path && l.target.startsWith('#')) continue; // [[#Encabezado]] de la propia nota
      const clave = path || l.target.split('#')[0].toLowerCase();
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      salientes.push({ target: path ? l.target : l.target.split('#')[0], path });
    }
    if (q) salientes = salientes.filter((x) => coincide(x.path ? stem(x.path) : x.target));
    html += `<div class="rp-title">Enlaces salientes <span>${salientes.length}</span></div>`;
    if (!salientes.length) html += `<div class="rp-empty">${q ? 'Sin resultados.' : 'Esta nota no enlaza a otras.'}</div>`;
    html += salientes.map((x) => x.path
      ? `<button class="rp-file" data-open="${esc(x.path)}"><em class="rp-t">${marca(stem(x.path))}</em><span>${esc(dirname(x.path))}</span></button>`
      : `<button class="rp-file unresolved" data-link="${esc(x.target)}" title="No existe: pulsa para crearla"><em class="rp-t">${marca(x.target)}</em><span>sin crear</span></button>`).join('');
    return html;
  }

  esquema() {
    const t = this.app.current;
    if (!t) return '<div class="rp-empty">Ninguna nota abierta.</div>';
    const hs = parseNote(this.app.tabState(t).doc.toString()).headings;
    if (!hs.length) return '<div class="rp-empty">Esta nota no tiene encabezados.</div>';
    const min = Math.min(...hs.map((h) => h.level));
    const q = this.consulta();
    if (!q) return hs.map((h) => `<button class="rp-heading" data-line="${h.line}" style="padding-left:${(10 + (h.level - min) * 14) / 14}rem">${esc(h.text)}</button>`).join('');
    // Con consulta: los mejores resultados primero (a igualdad, el orden del documento).
    const res = hs.map((h, i) => ({ h, i, r: fuzzy(q, h.text) })).filter((x) => x.r).sort((a, b) => b.r.puntos - a.r.puntos || a.i - b.i);
    if (!res.length) return '<div class="rp-empty">Sin resultados.</div>';
    return res.map(({ h, r }) => `<button class="rp-heading" data-line="${h.line}" style="padding-left:${(10 + (h.level - min) * 14) / 14}rem"><span class="rp-nivel">H${h.level}</span><em class="rp-t">${resaltar(h.text, r.indices)}</em></button>`).join('');
  }

  // Etiquetas de las notas y etiquetas base (.doctext/etiquetas.md). Las base salen aunque ninguna nota las use.
  etiquetas() {
    const index = this.app.index;
    const base = this.app.perfil?.etiquetas || [];
    const enBase = new Set(base.map((t) => t.toLowerCase()));
    const deNotas = index ? index.tags() : [];
    const vistas = new Set(deNotas.map((t) => t.tag.toLowerCase()));
    const formaBase = new Map(base.map((t) => [t.toLowerCase(), t])); // si está en etiquetas.md, se ve como está escrita allí
    let tags = [...deNotas.map((t) => ({ ...t, tag: formaBase.get(t.tag.toLowerCase()) || t.tag, base: enBase.has(t.tag.toLowerCase()) })), ...base.filter((t) => !vistas.has(t.toLowerCase())).map((tag) => ({ tag, count: 0, base: true }))]
      .sort((a, b) => a.tag.localeCompare(b.tag, 'es', { sensitivity: 'base' }));
    const f = this.filtroEtiquetas;
    tags = tags.filter((t) => f === 'todas' || (f === 'base' && t.base) || (f === 'sin-uso' && t.base && !t.count) || (f === 'notas' && !t.base));
    const cabecera = `<div class="rp-filtros" role="group" aria-label="Filtrar etiquetas">${FILTROS_ETIQUETAS.map(([id, n]) => `<button class="rp-filtro${id === f ? ' on' : ''}" data-filtro="${id}" aria-pressed="${id === f}">${n}</button>`).join('')}<button class="rp-filtro rp-nueva" data-nueva-etiqueta="1" title="Añadir una etiqueta base">+ Nueva</button></div>`;
    const pie = `<div class="pf-pie"><span>● = etiqueta base (${esc(this.app.perfil?.descripcion() || '')})</span><button class="pf-link" data-pf-abrir="etiquetas.md">Abrir etiquetas.md</button><button class="pf-link" data-pf-ajustes="1">Cambiar…</button></div>`;
    if (!tags.length) {
      const vacio = !index && !base.length ? 'Abre una bóveda o añade etiquetas base.' : f === 'todas' ? `Todavía no hay etiquetas${index && !index.ready ? ' (indexando…)' : ''}.` : 'Ninguna etiqueta en este filtro.';
      return `${cabecera}<div class="rp-empty">${vacio}</div>${pie}`;
    }
    const lapiz = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16H4v-3z"/></svg>';
    const fila = (t, nivel, nombre) => `<div class="rp-tag-fila${t.base ? ' es-base' : ''}"><button class="rp-tag" data-tag="${esc(t.tag)}" style="padding-left:${(10 + nivel * 14) / 14}rem"><span class="rp-base" title="${t.base ? 'Etiqueta base' : 'Solo en notas'}">${t.base ? '●' : ''}</span><span class="rp-tag-nombre">${nombre}</span><span class="rp-count">${t.count || (t.base ? '–' : 0)}</span></button>`
      + `<button class="rp-edit" data-base="${esc(t.tag)}" data-en-base="${t.base ? 1 : 0}" title="${t.base ? 'Quitar de las etiquetas base (las notas no cambian)' : 'Añadir a las etiquetas base'}" aria-label="${t.base ? 'Quitar de la base' : 'Añadir a la base'} ${esc(t.tag)}">${t.base ? '−' : '+'}</button>`
      + `<button class="rp-edit" data-editar="${esc(t.tag)}" title="Renombrar en todas las notas y en la base (F2)" aria-label="Renombrar la etiqueta ${esc(t.tag)}">${lapiz}</button></div>`;
    const q = this.consulta();
    // Sin búsqueda, en árbol: «#padre/hija» se ve como «#hija» bajo su padre; si el padre no está en la lista, con su ruta entera.
    const todasLas = new Set(tags.map((t) => t.tag.toLowerCase()));
    const enArbol = (t) => {
      const partes = t.tag.split('/');
      let nivel = partes.length - 1;
      while (nivel > 0 && !todasLas.has(partes.slice(0, nivel).join('/').toLowerCase())) nivel--;
      return fila(t, nivel, `#${esc(partes.slice(nivel ? nivel : 0).join('/'))}`);
    };
    if (!q) return cabecera + tags.map(enArbol).join('') + pie;
    const res = tags.map((x, i) => ({ ...x, i, r: fuzzy(q, x.tag) })).filter((x) => x.r).sort((a, b) => b.r.puntos - a.r.puntos || a.i - b.i);
    if (!res.length) return `${cabecera}<div class="rp-empty">Sin resultados.</div>${pie}`;
    return cabecera + res.map((t) => fila(t, 0, `#${resaltar(t.tag, t.r.indices)}`)).join('') + pie;
  }

  async nuevaEtiquetaBase() {
    const t = (await promptText('Etiqueta base nueva (sin #)', ''))?.trim().replace(/^#+/, '');
    if (!t) return;
    await this.app.perfil.setEtiquetas([...this.app.perfil.etiquetas, t]);
  }

  async alternarBase(tag, estaba) {
    const p = this.app.perfil;
    if (estaba) await p.setEtiquetas(p.etiquetas.filter((x) => x.toLowerCase() !== tag.toLowerCase()));
    else await p.setEtiquetas([...p.etiquetas, tag]);
  }

  // ---------- Teclado ----------
  resultados() { return [...this.body.querySelectorAll('button.rp-heading, button.rp-tag, button.rp-file, button.rp-line, button.pf-item')]; }

  onKey(e) {
    const t = e.target;
    if (t.classList?.contains('rp-tag-editar')) return; // lo gestiona su propio campo
    const lista = this.resultados();
    if (t === this.input) {
      if (e.key === 'ArrowDown') { e.preventDefault(); lista[0]?.focus(); }
      else if (e.key === 'Enter') { e.preventDefault(); lista[0]?.click(); }
      else if (e.key === 'Escape') {
        e.preventDefault();
        if (this.input.value) { this.input.value = ''; this.q[this.vista] = ''; this.render(); }
        else this.app.focusEditor?.();
      }
      return;
    }
    if (!lista.includes(t)) return;
    const i = lista.indexOf(t);
    if (e.key === 'ArrowDown') { e.preventDefault(); lista[Math.min(lista.length - 1, i + 1)].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i === 0) this.input.focus(); else lista[i - 1].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); lista[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); lista[lista.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); this.input.focus(); }
    else if (e.key === 'F2' && t.classList.contains('rp-tag')) { e.preventDefault(); this.editarEtiqueta(t.closest('.rp-tag-fila')); }
    else if (e.key?.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) this.input.focus(); // escribir sigue en el buscador
  }

  // ---------- Renombrar una etiqueta en todas las notas ----------
  editarEtiqueta(fila) {
    if (!fila) return;
    const viejo = fila.querySelector('.rp-tag')?.dataset.tag;
    if (!viejo) return;
    const campo = document.createElement('input');
    campo.className = 'rp-tag-editar';
    campo.value = viejo;
    campo.setAttribute('aria-label', `Nuevo nombre de la etiqueta ${viejo}`);
    campo.spellcheck = false;
    fila.replaceChildren(campo);
    this.editando = true;
    campo.focus(); campo.select();
    let hecho = false;
    const terminar = (aplicar) => {
      if (hecho) return;
      hecho = true;
      const nuevo = campo.value;
      this.editando = false;
      this.render();
      this.body.querySelector(`.rp-tag[data-tag="${CSS.escape(viejo)}"]`)?.focus();
      if (aplicar && nuevo.trim() && nuevo.trim().replace(/^#/, '') !== viejo) this.app.renombrarEtiqueta(viejo, nuevo);
    };
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); terminar(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); terminar(false); }
    });
    campo.addEventListener('blur', () => terminar(false));
  }

  onClick(e) {
    const ed = e.target.closest('button[data-editar]');
    if (ed) { this.editarEtiqueta(ed.closest('.rp-tag-fila')); return; }
    const b = e.target.closest('button');
    if (!b) return;
    const { app } = this;
    if (b.dataset.pfAbrir) { abrirArchivoPerfil(app, b.dataset.pfAbrir); return; }
    if (b.dataset.pfAjustes) { app.abrirAjustes('datos'); return; }
    if (b.dataset.filtro) { this.filtroEtiquetas = b.dataset.filtro; this.render(); return; }
    if (b.dataset.nuevaEtiqueta) { this.nuevaEtiquetaBase(); return; }
    if (b.dataset.base != null && b.dataset.enBase != null) { this.alternarBase(b.dataset.base, b.dataset.enBase === '1'); return; }
    if (this.paneles[this.vista]?.onClick(b)) return;
    if (b.dataset.tag) { app.searchFor(`#${b.dataset.tag}`); return; }
    if (b.dataset.link) { app.followLink(b.dataset.link); return; }
    if (b.dataset.open) {
      if (b.dataset.line) app.openAt(b.dataset.open, Number(b.dataset.line));
      else app.open(b.dataset.open);
      return;
    }
    if (b.classList.contains('rp-heading')) app.goToLine(Number(b.dataset.line));
  }
}
