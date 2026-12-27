import { EditorSelection } from '@codemirror/state';
import { fuzzy, resaltar } from '../core/fuzzy.js';
import { columnasPersona, sinTildes, expandirSnippet } from '../core/perfil-formato.js';
import { confirmBox, promptText, notice } from './dialog.js';
import { piePerfil } from './perfil-ui.js';

// Paneles del panel derecho para los datos del perfil: snippets y personas.
// Cada uno tiene una lista (con el buscador del panel) y una ficha para editar. Lo que se cambia se guarda solo,
// medio segundo después de dejar de escribir, en .doctext/snippets.md o .doctext/personas.md.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICONO_INSERTAR = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15 4v6a3 3 0 0 1-3 3H5m3-3-3 3 3 3"/></svg>';

// Inserta texto en la nota activa. «{{cursor}}» marca dónde queda el cursor.
export function insertarEnNota(app, texto0) {
  const texto = expandirSnippet(texto0);
  const tab = app.current;
  if (!tab || app.mode !== 'edit') { notice('Abre una nota en modo edición para insertar'); return false; }
  const view = app.editor.view;
  const marca = texto.indexOf('{{cursor}}');
  const limpio = texto.replace('{{cursor}}', '');
  const sel = view.state.selection.main;
  const fin = sel.from + (marca >= 0 ? marca : limpio.length);
  view.dispatch({ changes: { from: sel.from, to: sel.to, insert: limpio }, selection: EditorSelection.cursor(fin), scrollIntoView: true, userEvent: 'input.complete' });
  view.focus();
  return true;
}

class PanelBase {
  constructor(rp) { this.rp = rp; this.app = rp.app; this.ficha = null; this.timer = null; }
  get perfil() { return this.app.perfil; }
  guardarPronto(fn) {
    clearTimeout(this.timer);
    this.pendiente = fn;
    this.timer = setTimeout(() => this.guardarYa(), 500);
  }
  async guardarYa() {
    clearTimeout(this.timer);
    const fn = this.pendiente;
    this.pendiente = null;
    if (!fn) return;
    this.propio = true;
    try { await fn(); } catch (err) { notice(`No se pudo guardar: ${err.message || err}`, 5000); } finally { this.propio = false; }
  }
  volver() { this.guardarYa(); this.ficha = null; this.rp.render(); }
  // Mientras se edita una ficha, los avisos de cambio que provoca la propia ficha no la repintan.
  ocupado() { return !!this.ficha && (this.propio || this.rp.body.contains(document.activeElement)); }
}

// ---------- Snippets ----------
export class PanelSnippets extends PanelBase {
  render(body, q) {
    if (this.ficha != null) return this.pintarFicha(body);
    const lista = this.perfil.snippets;
    const filas = lista.map((s, i) => ({ s, i, r: q ? fuzzy(q, s.nombre) || null : { indices: [] } }))
      .filter((x) => x.r || (q && sinTildes(x.s.texto).includes(sinTildes(q))))
      .sort((a, b) => (q ? (b.r?.puntos ?? -1) - (a.r?.puntos ?? -1) : 0));
    body.innerHTML = `<div class="pf-barra"><button class="btn small" data-pf="nuevo">+ Nuevo snippet</button></div>`
      + (filas.length
        ? filas.map(({ s, i, r }) => `<div class="pf-fila"><button class="pf-item" data-i="${i}"><em class="rp-t">${r ? resaltar(s.nombre, r.indices) : esc(s.nombre)}</em><span>${esc(s.texto.split('\n').find((l) => l.trim()) || '(vacío)').slice(0, 90)}</span></button><button class="rp-edit" data-insertar="${i}" title="Insertar en la nota" aria-label="Insertar ${esc(s.nombre)} en la nota">${ICONO_INSERTAR}</button></div>`).join('')
        : `<div class="rp-empty">${q ? 'Sin resultados.' : 'Todavía no hay snippets. Escribe «/» en una nota para usarlos una vez creados.'}</div>`)
      + piePerfil(this.app, 'snippets.md');
  }

  onClick(b) {
    if (b.dataset.pf === 'nuevo') return this.nuevo();
    if (b.dataset.insertar != null) { const s = this.perfil.snippets[Number(b.dataset.insertar)]; if (s) insertarEnNota(this.app, s.texto); return true; }
    if (b.classList.contains('pf-item')) { this.abrir(Number(b.dataset.i)); return true; }
    if (b.dataset.pf === 'volver') { this.volver(); return true; }
    if (b.dataset.pf === 'insertar') { this.guardarYa(); const s = this.perfil.snippets[this.ficha]; if (s) insertarEnNota(this.app, this.rp.body.querySelector('.pf-texto')?.value ?? s.texto); return true; }
    if (b.dataset.pf === 'duplicar') return this.duplicar();
    if (b.dataset.pf === 'borrar') return this.borrar();
    return false;
  }

  abrir(i) { this.ficha = i; this.rp.render(); requestAnimationFrame(() => this.rp.body.querySelector('.pf-texto')?.focus()); }

  async nuevo() {
    const nombre = await promptText('Nombre del snippet (es lo que se escribe tras «/»)', '');
    if (!nombre?.trim()) return true;
    const lista = [...this.perfil.snippets, { nombre: nombre.trim(), texto: '' }];
    await this.perfil.setSnippets(lista);
    this.abrir(lista.length - 1);
    return true;
  }

  async duplicar() {
    await this.guardarYa();
    const s = this.perfil.snippets[this.ficha];
    if (!s) return true;
    const lista = [...this.perfil.snippets];
    lista.splice(this.ficha + 1, 0, { nombre: `${s.nombre} (copia)`, texto: s.texto });
    await this.perfil.setSnippets(lista);
    this.abrir(this.ficha + 1);
    requestAnimationFrame(() => { const n = this.rp.body.querySelector('.pf-nombre'); n?.focus(); n?.select(); });
    return true;
  }

  async borrar() {
    await this.guardarYa();
    const s = this.perfil.snippets[this.ficha];
    if (!s || !(await confirmBox(`¿Borrar el snippet «${s.nombre}»?`, { aceptar: 'Borrar', peligro: true }))) return true;
    await this.perfil.setSnippets(this.perfil.snippets.filter((_, k) => k !== this.ficha));
    this.ficha = null;
    this.rp.render();
    return true;
  }

  pintarFicha(body) {
    const s = this.perfil.snippets[this.ficha];
    if (!s) { this.ficha = null; return this.render(body, ''); }
    if (body.querySelector(`.pf-ficha[data-i="${this.ficha}"]`) && this.ocupado()) return undefined;
    body.innerHTML = `<div class="pf-ficha" data-i="${this.ficha}">
      <button class="pf-volver" data-pf="volver">← Snippets</button>
      <label class="pf-campo"><span>Nombre</span><input class="pf-nombre" value="${esc(s.nombre)}" spellcheck="false"></label>
      <label class="pf-campo"><span>Texto</span><textarea class="pf-texto" spellcheck="false" rows="8">${esc(s.texto)}</textarea></label>
      <small class="pf-ayuda">{{cursor}} marca dónde queda el cursor al insertarlo.</small>
      <div class="pf-acciones"><button class="btn small" data-pf="insertar">Insertar en la nota</button><button class="btn small" data-pf="duplicar">Duplicar</button><button class="btn small danger" data-pf="borrar">Borrar</button></div>
    </div>${piePerfil(this.app, 'snippets.md')}`;
    const nombre = body.querySelector('.pf-nombre');
    const texto = body.querySelector('.pf-texto');
    const ajustar = () => { texto.style.height = 'auto'; texto.style.height = `${Math.min(480, texto.scrollHeight + 2)}px`; };
    requestAnimationFrame(ajustar);
    const i = this.ficha;
    const guardar = () => this.guardarPronto(() => {
      const lista = [...this.perfil.snippets];
      if (!lista[i]) return Promise.resolve();
      lista[i] = { nombre: nombre.value.trim() || lista[i].nombre, texto: texto.value };
      return this.perfil.setSnippets(lista);
    });
    nombre.addEventListener('input', guardar);
    texto.addEventListener('input', () => { ajustar(); guardar(); });
    texto.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.volver(); } });
    nombre.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.volver(); } else if (e.key === 'Enter') { e.preventDefault(); texto.focus(); } });
    return undefined;
  }
}

// ---------- Personas ----------
export class PanelPersonas extends PanelBase {
  get tabla() { return this.perfil.personas; }

  render(body, q) {
    if (this.ficha != null) return this.pintarFicha(body);
    const { campos, filas } = this.tabla;
    const col = columnasPersona(campos);
    const nombre = (f) => f[col.nombre] || '(sin nombre)';
    const detalle = (f) => [col.cargo, col.centro].filter((k) => k >= 0 && f[k]).map((k) => f[k]).join(' · ');
    const res = filas.map((f, i) => {
      if (!q) return { f, i, r: { indices: [], puntos: 0 } };
      const r = fuzzy(q, nombre(f));
      if (r) return { f, i, r };
      return sinTildes(f.join(' ')).includes(sinTildes(q)) ? { f, i, r: { indices: [], puntos: -1 } } : null;
    }).filter(Boolean);
    if (q) res.sort((a, b) => b.r.puntos - a.r.puntos);
    else res.sort((a, b) => nombre(a.f).localeCompare(nombre(b.f), 'es', { sensitivity: 'base' }));
    body.innerHTML = '<div class="pf-barra"><button class="btn small" data-pf="nueva">+ Nueva persona</button></div>'
      + (res.length
        ? res.map(({ f, i, r }) => `<button class="pf-item pf-persona" data-i="${i}"><em class="rp-t">${resaltar(nombre(f), r.indices)}</em><span>${esc(detalle(f))}</span></button>`).join('')
        : `<div class="rp-empty">${q ? 'Sin resultados.' : 'Todavía no hay personas. Con «@» en una nota o en la Agenda se ofrecen sus nombres.'}</div>`)
      + piePerfil(this.app, this.app.perfil.archivoPersonas);
  }

  onClick(b) {
    if (b.dataset.pf === 'nueva') return this.nueva();
    if (b.classList.contains('pf-persona')) { this.abrir(Number(b.dataset.i)); return true; }
    if (b.dataset.pf === 'volver') { this.volver(); return true; }
    if (b.dataset.pf === 'duplicar') return this.duplicar();
    if (b.dataset.pf === 'borrar') return this.borrar();
    if (b.dataset.pf === 'campo') return this.nuevoCampo();
    if (b.dataset.pf === 'arroba') {
      this.guardarYa();
      const p = this.perfil.personasArroba().find((x) => x.fila === this.ficha) || null;
      const f = this.tabla.filas[this.ficha];
      const texto = p?.insertar || f?.[columnasPersona(this.tabla.campos).nombre];
      if (texto) insertarEnNota(this.app, `@${texto}`);
      return true;
    }
    return false;
  }

  abrir(i) { this.ficha = i; this.rp.render(); requestAnimationFrame(() => this.rp.body.querySelector('.pf-ficha input')?.focus()); }

  async guardarTabla(cambiar) {
    const t = this.tabla;
    const nueva = { ...t, campos: [...t.campos], filas: t.filas.map((f) => [...f]) };
    cambiar(nueva);
    await this.perfil.setPersonas(nueva);
  }

  async nueva() {
    await this.guardarYa();
    const nombre = (await promptText('Nombre de la persona', ''))?.trim();
    if (!nombre) return true;
    const n = this.tabla.filas.length;
    const k = columnasPersona(this.tabla.campos).nombre;
    await this.guardarTabla((t) => { const f = t.campos.map(() => ''); f[k] = nombre; t.filas.push(f); });
    this.abrir(n);
    requestAnimationFrame(() => this.rp.body.querySelectorAll('.pf-ficha [data-k]')[1]?.focus());
    return true;
  }

  async duplicar() {
    await this.guardarYa();
    const i = this.ficha;
    await this.guardarTabla((t) => t.filas.splice(i + 1, 0, [...t.filas[i]]));
    this.abrir(i + 1);
    return true;
  }

  async borrar() {
    await this.guardarYa();
    const f = this.tabla.filas[this.ficha];
    const nombre = f?.[columnasPersona(this.tabla.campos).nombre] || 'esta persona';
    if (!f || !(await confirmBox(`¿Borrar a ${nombre} de ${this.app.perfil.archivoPersonas}?`, { aceptar: 'Borrar', peligro: true }))) return true;
    const i = this.ficha;
    await this.guardarTabla((t) => t.filas.splice(i, 1));
    this.ficha = null;
    this.rp.render();
    return true;
  }

  async nuevoCampo() {
    await this.guardarYa();
    const nombre = (await promptText('Nombre del campo nuevo (se añade una columna a la tabla)', ''))?.trim();
    if (!nombre) return true;
    if (this.tabla.campos.some((c) => sinTildes(c) === sinTildes(nombre))) { notice('Ese campo ya existe'); return true; }
    await this.guardarTabla((t) => { t.campos.push(nombre); t.filas.forEach((f) => f.push('')); });
    this.ficha = this.ficha; // se repinta la ficha con el campo nuevo
    this.forzar = true;
    this.rp.render();
    return true;
  }

  pintarFicha(body) {
    const { campos, filas } = this.tabla;
    const f = filas[this.ficha];
    if (!f) { this.ficha = null; return this.render(body, ''); }
    if (!this.forzar && body.querySelector(`.pf-ficha[data-i="${this.ficha}"]`) && this.ocupado()) return undefined;
    this.forzar = false;
    const col = columnasPersona(campos);
    // Nombre, correo y teléfono primero y más grandes; el resto, en el orden de la tabla.
    const grandes = [col.nombre, col.correo, col.telefono].filter((k) => k >= 0);
    const orden = [...grandes, ...campos.map((_, k) => k).filter((k) => !grandes.includes(k))];
    const listas = campos.map((_, k) => [...new Set(filas.map((x) => String(x[k] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')));
    const id = (k) => `pf-l-${k}`;
    const enlace = (k) => {
      const v = String(f[k] || '').trim();
      if (!v) return '';
      if (k === col.correo) return `<a class="pf-accion" href="mailto:${esc(v)}" title="Escribir un correo" aria-label="Escribir un correo">✉</a>`;
      if (k === col.telefono) return `<a class="pf-accion" href="tel:${esc(v.replace(/[^\d+]/g, ''))}" title="Llamar" aria-label="Llamar">☎</a>`;
      return '';
    };
    body.innerHTML = `<div class="pf-ficha pf-tarjeta" data-i="${this.ficha}">
      <button class="pf-volver" data-pf="volver">← Personas</button>
      ${orden.map((k) => {
        const v = String(f[k] ?? '');
        const largo = v.includes('\n') || /^notas?$|observ|coment/.test(sinTildes(campos[k]));
        const campo = largo
          ? `<textarea data-k="${k}" rows="3" spellcheck="false">${esc(v)}</textarea>`
          : `<input data-k="${k}" value="${esc(v)}" list="${id(k)}" spellcheck="false" autocomplete="off"${k === col.correo ? ' inputmode="email"' : k === col.telefono ? ' inputmode="tel"' : ''}>`;
        return `<label class="pf-campo${grandes.includes(k) ? ' pf-grande' : ''}"><span>${esc(campos[k])}</span><div class="pf-valor">${campo}${enlace(k)}</div></label>`;
      }).join('')}
      ${campos.map((_, k) => `<datalist id="${id(k)}">${listas[k].slice(0, 200).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`).join('')}
      <div class="pf-acciones"><button class="btn small" data-pf="arroba">Insertar @ en la nota</button><button class="btn small" data-pf="duplicar">Duplicar</button><button class="btn small" data-pf="campo">Añadir campo…</button><button class="btn small danger" data-pf="borrar">Borrar</button></div>
    </div>${piePerfil(this.app, this.app.perfil.archivoPersonas)}`;
    const i = this.ficha;
    body.querySelectorAll('.pf-ficha [data-k]').forEach((input) => {
      input.addEventListener('input', () => {
        const k = Number(input.dataset.k);
        const valor = input.value;
        this.guardarPronto(() => this.guardarTabla((t) => { if (t.filas[i]) t.filas[i][k] = valor; }));
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.volver(); } });
    });
    return undefined;
  }
}
