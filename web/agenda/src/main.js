// Agenda para Folio: tareas, eventos y calendario sobre el .md de la agenda (el mismo de los plugins de Acode y Obsidian).
import C from './agenda-core.js';
import { Store } from './store.js';
import { montarVista } from './ui/vista.js';
import { montarRapido } from './ui/rapido.js';
import { CSS } from './ui/estilos.js';
import { quitarToast } from './ui/toast.js';
import { cerrarFicha } from './ui/ficha.js';
import { ProcStore } from './procesos-store.js';
import { montarProcesos } from './ui/procesos.js';
import { montarCuentas } from './cuentas.js';
import { montarPersonas } from './personas.js';

const ICONO_CAL = '<rect x="3" y="5" width="18" height="16" rx="2.5"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/><path d="M8 14h3v3H8z"/>';
const ICONO_PROC = '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9l1.5 1.5L11 8M7 15l1.5 1.5L11 14M14 9.5h4M14 15.5h4"/>';
const ICONO_LADO = '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/>';
const ICONO_MAS = '<rect x="3" y="5" width="18" height="16" rx="2.5"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="13" x2="12" y2="19"/><line x1="9" y1="16" x2="15" y2="16"/>';

// Añadir desde cualquier sitio: una ventana con la barra de añadir.
function anadirRapido(store) {
  if (!store.doc) { store.folio.notice('No encuentro el .md de la agenda: ábrela y elígelo.'); return; }
  const fondo = document.createElement('div');
  fondo.className = 'ag-modal-fondo';
  fondo.innerHTML = '<div class="ag-modal ag-app"><div class="ag-modal-t">Añadir a la agenda</div><div class="ag-modal-r"></div><div class="ag-modal-a">Intro añade · Esc cierra · # proyecto · @ persona · «mañana 17:00» · «A > subtarea»</div></div>';
  document.body.appendChild(fondo);
  const cerrar = () => fondo.remove();
  const r = montarRapido(fondo.querySelector('.ag-modal-r'), store, { alAnadir: cerrar });
  fondo.addEventListener('pointerdown', (e) => { if (e.target === fondo) cerrar(); });
  r.input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !r.input.value && !r.input.dataset.sugiriendo) cerrar(); });
  setTimeout(() => r.foco(), 20);
}

export default {
  async onload(folio) {
    const estilo = document.createElement('style');
    estilo.textContent = `${CSS}
.ag-modal-fondo { position: fixed; inset: 0; z-index: 1400; background: rgba(0,0,0,.3); display: flex; justify-content: center; align-items: flex-start; padding-top: 14vh; }
.ag-modal { width: min(44.2857rem, calc(100vw - 1.4286rem)); flex: none; background: var(--bg); border-radius: 1rem; box-shadow: 0 1.4286rem 3.5714rem rgba(0,0,0,.4); padding: 0.8571rem; }
.ag-modal-t { font-weight: 700; margin: 2px 0.2857rem 0.7143rem; }
.ag-modal .agr-pie { display: flex; }
.ag-modal-a { font-size: 0.8571rem; color: var(--text-faint); margin: 0.5714rem 0.2857rem 0; }`;
    document.head.appendChild(estilo);
    folio.register(() => { estilo.remove(); quitarToast(); cerrarFicha(); });

    const store = new Store(folio);
    await store.iniciar();
    folio.register(montarCuentas(store, folio));
    folio.register(montarPersonas(store, folio));
    // Colores del YAML de la agenda
    const colores = () => {
      const c = store.doc?.yaml.data.colores || {};
      document.querySelectorAll('.ag-app').forEach((el) => {
        if (c.proyecto_fondo) el.style.setProperty('--ag-pro-bg', `color-mix(in srgb, ${c.proyecto_fondo} 26%, transparent)`);
        if (c.destacado) el.style.setProperty('--ag-mark-bg', `color-mix(in srgb, ${c.destacado} 55%, transparent)`);
      });
    };
    folio.register(store.on(colores));

    folio.addView({
      id: 'agenda',
      title: 'Agenda',
      render(el) { const v = montarVista(el, store, folio); colores(); return v; },
    });
    folio.addCommand({ id: 'abrir', name: 'Abrir la agenda', hotkeys: ['Mod+Alt+A'], icon: ICONO_CAL, toolbar: true, run: async () => { if (!store.path) await store.elegirArchivo(); folio.openView('agenda'); } });
    folio.addCommand({ id: 'anadir', name: 'Añadir a la agenda…', hotkeys: ['Mod+Alt+Q'], icon: ICONO_MAS, toolbar: true, run: async () => { if (!store.path) await store.elegirArchivo(); anadirRapido(store); } });
    folio.addCommand({ id: 'ir-md', name: 'Abrir el .md de la agenda', run: () => store.abrirMd() });

    // ---------- Procesos: otra vista del mismo plugin, con su propio .md ----------
    const procesos = new ProcStore(folio, store);
    await procesos.iniciar();
    folio.addView({ id: 'procesos', title: 'Procesos', render(el) { return montarProcesos(el, procesos, folio); } });
    const abrirProcesos = async () => { if (!procesos.path) await procesos.elegirArchivo(); folio.openView('procesos'); };
    folio.addCommand({ id: 'procesos', name: 'Abrir Procesos', hotkeys: ['Mod+Alt+P'], icon: ICONO_PROC, toolbar: true, run: abrirProcesos });
    folio.addCommand({ id: 'lado-a-lado', name: 'Agenda y Procesos lado a lado', icon: ICONO_LADO, run: async () => {
      if (!store.path) await store.elegirArchivo();
      if (!procesos.path) await procesos.elegirArchivo();
      folio.openView('agenda');
      folio.openView('procesos', { split: 'right' });
    } });
    folio.addCommand({ id: 'procesos-md', name: 'Abrir el .md de procesos', run: () => procesos.abrirMd() });

    folio.addSettingTab((el) => {
      const mds = folio.vault.files().filter((f) => /\.md$/i.test(f));
      const auto = store.path && !store.ajustes.archivo ? store.path : '';
      const opciones = (sel) => `<option value="">Automático${auto ? ` (${auto})` : ''}</option>${mds.map((f) => `<option${f === sel ? ' selected' : ''}>${f.replace(/</g, '&lt;')}</option>`).join('')}`;
      const acc = Object.entries({ hoy: 'Pasar a hoy', manana: 'A mañana', semana: 'Una semana más tarde', sinfecha: 'Quitar la fecha', hecha: 'Marcar como hecha', duplicar: 'Duplicar', eliminar: 'Borrar', nada: 'Nada' });
      el.innerHTML = `<div style="display:grid;gap:0.7143rem">
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="abrirAlDetectar"${store.ajustes.abrirAlDetectar ? ' checked' : ''}> Mostrar la agenda siempre que se abra su .md</label>
        <label style="display:grid;gap:0.2857rem">Archivo de la agenda <select data-k="archivo">${opciones(store.ajustes.archivo)}</select></label>
        <label style="display:grid;gap:0.2857rem">Deslizar una fila a la derecha <select data-k="deslizarDer">${acc.map(([k, n]) => `<option value="${k}"${k === store.ajustes.deslizarDer ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label style="display:grid;gap:0.2857rem">Deslizar una fila a la izquierda <select data-k="deslizarIzq">${acc.map(([k, n]) => `<option value="${k}"${k === store.ajustes.deslizarIzq ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <h3 style="margin:0.8571rem 0 0;font-size:1rem">Procesos</h3>
        <label style="display:grid;gap:0.2857rem">Archivo de procesos <select data-k="procArchivo"><option value="">Automático${procesos.path && !store.ajustes.procArchivo ? ` (${procesos.path.replace(/</g, '&lt;')})` : ''}</option>${mds.map((f) => `<option${f === store.ajustes.procArchivo ? ' selected' : ''}>${f.replace(/</g, '&lt;')}</option>`).join('')}</select></label>
        <label style="display:grid;gap:0.2857rem">Vista <select data-k="procVista">${[['auto', 'Automática (tabla en pantalla ancha)'], ['lista', 'Siempre lista'], ['tabla', 'Siempre tabla']].map(([k, n]) => `<option value="${k}"${k === store.ajustes.procVista ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label style="display:grid;gap:0.2857rem">Ancho a partir del que se usa la tabla (px) <input type="number" min="400" max="3000" step="50" data-k="procAncho" value="${+store.ajustes.procAncho || 900}"></label>
        <label style="display:grid;gap:0.2857rem">Tarifa de ponente por defecto <select data-k="procTarifa">${[60, 48].map((v) => `<option value="${v}"${+store.ajustes.procTarifa === v ? ' selected' : ''}>${v} €/h</option>`).join('')}</select></label>
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="procOcultarNA"${store.ajustes.procOcultarNA ? ' checked' : ''}> Al ocultar los hechos, ocultar también «no aplica»</label>
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="procCodigo"${store.ajustes.procCodigo ? ' checked' : ''}> Enseñar el código de cada paso</label>
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="procBuscadorFoco"${store.ajustes.procBuscadorFoco !== false ? ' checked' : ''}> Cursor en el buscador al abrir (en el ordenador)</label></div>`;
      el.querySelectorAll('select, input[type=number]').forEach((s) => { s.style.cssText = 'padding:0.4286rem;border-radius:0.4286rem;background:var(--bg-2);color:var(--text);border:1px solid var(--border)'; });
      el.addEventListener('change', async (e) => {
        const k = e.target.dataset.k;
        const v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' || k === 'procTarifa' ? +e.target.value : e.target.value;
        await store.guardarAjustes({ [k]: v });
        if (k === 'archivo') await store.elegirArchivo();
        if (k === 'procArchivo') await procesos.elegirArchivo();
        if (k.startsWith('proc')) procesos.emitir();
      });
    });
    window.__agendaFolio = { store, C, procesos };
  },
};
