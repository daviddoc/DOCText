import C from '../agenda-core.js';
import { esc } from './filas.js';

// Categorías propias (columnas del tablero y grupos de la lista): crear, renombrar, ordenar y borrar.
// Todo en una hoja: cada cambio se aplica al momento y se puede deshacer desde el aviso.
// En el .md son la lista «categorias:» del YAML y una sección «## Nombre».
let ABIERTA = null;

export function abrirCategorias(store, { foco = null, nueva = false, alCerrar } = {}) {
  ABIERTA?.();
  const fondo = document.createElement('div');
  fondo.className = 'ag-ficha-fondo';
  const caja = document.createElement('aside');
  caja.className = 'ag-ficha ag-cats';
  caja.setAttribute('role', 'dialog');
  caja.setAttribute('aria-label', 'Categorías');
  fondo.appendChild(caja);
  document.body.appendChild(fondo);
  requestAnimationFrame(() => fondo.classList.add('ver'));

  const tareasDe = (c) => (store.doc?.items || []).filter((i) => i.kind === 'tarea' && !i.done && i.cat && C.fold(i.cat) === C.fold(c)).length;

  const pintar = () => {
    if (!store.doc) { cerrar(); return; }
    const cats = C.catsDe(store.doc.yaml);
    caja.innerHTML = `
      <header class="agf-cab"><span class="agf-tipo">Categorías</span><span class="grow"></span><button class="agf-ib" data-c="cerrar" aria-label="Cerrar">✕</button></header>
      <div class="agf-cuerpo">
        <p class="agc-nota">Además de Tareas, En espera y Difusión. Cada una es una columna del tablero y un grupo de la lista; en el .md, una sección «## Nombre».</p>
        <div class="agc-lista">
          ${cats.map((c, i) => {
            const n = tareasDe(c);
            return `<div class="agc-fila" data-cat="${esc(c)}">
              <input class="agf-in agc-nombre" value="${esc(c)}" aria-label="Nombre de la categoría" spellcheck="false">
              <span class="agc-n" title="Tareas pendientes">${n}</span>
              <button class="agf-ib" data-c="subir" title="Subir"${i === 0 ? ' disabled' : ''}>↑</button>
              <button class="agf-ib" data-c="bajar" title="Bajar"${i === cats.length - 1 ? ' disabled' : ''}>↓</button>
              <button class="agf-ib agc-borrar" data-c="borrar" title="${n ? `Tiene ${n} ${n === 1 ? 'tarea' : 'tareas'}: pásalas a otra para poder borrarla` : 'Borrar la categoría'}"${n ? ' disabled' : ''}>🗑</button>
            </div>`;
          }).join('') || '<p class="ag-nada">Todavía no hay categorías propias.</p>'}
        </div>
        <div class="agc-nueva">
          <input class="agf-in agc-nuevo" placeholder="Nueva categoría, por ejemplo Revisar" aria-label="Nombre de la categoría nueva" spellcheck="false">
          <button class="agf-b agc-crear" data-c="crear">Crear</button>
        </div>
        <p class="agc-error" hidden></p>
      </div>`;
  };

  const error = (t) => { const p = caja.querySelector('.agc-error'); if (p) { p.hidden = !t; p.textContent = t || ''; } return !t; };

  const renombrar = async (input) => {
    const fila = input.closest('.agc-fila');
    const viejo = fila.dataset.cat;
    const v = input.value.replace(/\s+/g, ' ').trim();
    if (v === viejo) return;
    const e = store.validarCategoria(v, viejo);
    if (!error(e)) { input.value = viejo; return; }
    await store.categoria({ tipo: 'renombrar', nombre: viejo, nuevo: v }, `Ahora se llama «${v}».`);
  };

  const crear = async () => {
    const inp = caja.querySelector('.agc-nuevo');
    const v = inp.value.replace(/\s+/g, ' ').trim();
    if (!error(store.validarCategoria(v))) { inp.focus(); return; }
    await store.categoria({ tipo: 'crear', nombre: v }, `Categoría «${v}» creada.`);
    caja.querySelector('.agc-nuevo')?.focus();
  };

  caja.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-c]');
    if (!b || b.disabled) return;
    const c = b.dataset.c;
    const nombre = b.closest('.agc-fila')?.dataset.cat;
    if (c === 'cerrar') return cerrar();
    if (c === 'crear') return crear();
    if (c === 'subir' || c === 'bajar') return store.categoria({ tipo: 'mover', nombre, paso: c === 'subir' ? -1 : 1 }, 'Categoría movida.');
    if (c === 'borrar') return store.categoria({ tipo: 'borrar', nombre }, `Categoría «${nombre}» borrada.`);
  });
  caja.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.target.matches('.agc-nuevo')) { e.preventDefault(); crear(); }
    else if (e.target.matches('.agc-nombre')) { e.preventDefault(); e.target.blur(); }
  });
  caja.addEventListener('focusout', (e) => { if (e.target.matches('.agc-nombre')) renombrar(e.target); });

  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cerrar(); } };
  document.addEventListener('keydown', tecla, true);
  fondo.addEventListener('pointerdown', (e) => { if (e.target === fondo) cerrar(); });
  // Si cambia el .md (aquí o fuera), se repinta, salvo mientras se escribe un nombre.
  const quitar = store.on(() => { if (fondo.isConnected && !caja.querySelector('input:focus')) pintar(); });

  function cerrar() {
    quitar();
    document.removeEventListener('keydown', tecla, true);
    fondo.classList.remove('ver');
    setTimeout(() => fondo.remove(), 160);
    if (ABIERTA === cerrar) ABIERTA = null;
    alCerrar?.();
  }
  ABIERTA = cerrar;
  pintar();
  setTimeout(() => {
    if (nueva) caja.querySelector('.agc-nuevo')?.focus();
    else if (foco) caja.querySelector(`.agc-fila[data-cat="${CSS.escape(foco)}"] .agc-nombre`)?.select();
  }, 60);
  return cerrar;
}
export const categoriasAbiertas = () => !!ABIERTA;
