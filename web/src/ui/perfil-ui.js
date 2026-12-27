import { notice, confirmBox } from './dialog.js';
import { ARCHIVOS } from '../core/perfil-formato.js';
import { ARCHIVOS_PERFIL } from '../core/perfil.js';
import { TauriAdapter } from '../vault/tauri-adapter.js';

// Interfaz del perfil (.doctext: etiquetas base, snippets, personas y ajustes que viajan):
// avisos, órdenes, abrir sus archivos en el editor, elegir o soltar una carpeta, y la sección de Ajustes.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const arranque = performance.now();

export function montarPerfil(app) {
  const p = app.perfil;
  p.on('cambio', () => {
    app.right?.render();
    app.emit('perfil-cambio');
    app.revisarExternos?.().catch(() => {}); // las pestañas con snippets.md, personas.md… abiertas se ponen al día
  });
  // Ajustes que llegan del perfil: hay que volver a cargar la app para aplicarlos. Al arrancar se hace solo (una vez por sesión).
  p.on('ajustes', async () => {
    const recargar = async () => {
      const fallos = await app.flushAll();
      if (fallos.length) { notice('Hay notas sin guardar: guarda antes de aplicar los ajustes', 5000); return; }
      sessionStorage.setItem('markdocs:recargado-perfil', '1');
      location.reload();
    };
    const sucio = [...app.docs.values()].some((d) => d.dirty);
    if (performance.now() - arranque < 20000 && !sucio && !sessionStorage.getItem('markdocs:recargado-perfil') && !window.__sinRecargaPerfil) { recargar(); return; }
    notice(`Ajustes nuevos en ${p.descripcion()}`, 10000, { texto: 'Aplicar', run: recargar });
  });
  p.on('pendientes', (lista) => {
    const nombres = lista.map((x) => x.nombre).join(', ');
    notice(`Hay cambios hechos en este dispositivo sin carpeta de datos (${nombres})`, 15000, {
      texto: `Pasarlos a ${p.descripcion()}`,
      run: async () => { await p.pasarPendientes(lista); notice('Cambios guardados'); },
    });
  });

  const c = (id, nombre, fn) => app.commands.add({ id, name: nombre, run: fn, hotkeys: [] });
  for (const [k, n] of Object.entries(ARCHIVOS)) c(`perfil-abrir-${k}`, `Datos: abrir ${n}`, () => abrirArchivoPerfil(app, n));
  c('perfil-carpeta', 'Datos: elegir la carpeta de datos (.doctext)…', () => elegirCarpeta(app));
  c('perfil-archivos', 'Datos: elegir archivos de datos…', () => elegirArchivos(app));
  c('perfil-olvidar', 'Datos: dejar de usar la carpeta o los archivos elegidos', async () => { await p.olvidarElegida(); notice(`Datos: ${p.descripcion()}`); });
  c('perfil-donde', 'Datos: ¿de dónde salen los datos?', () => notice(`Snippets, etiquetas base, personas y ajustes: ${p.descripcion()}${p.fuente?.ruta ? ` (${p.fuente.ruta})` : ''}`, 6000));
  c('perfil-recargar', 'Datos: volver a leer los archivos', async () => { await p.cargar(); notice(`Datos leídos de ${p.descripcion()}`); });
  c('panel-snippets', 'Mostrar snippets', () => app.showRight('snippets'));
  c('panel-personas', 'Mostrar personas', () => app.showRight('personas'));
  c('nuevo-snippet', 'Nuevo snippet', () => { app.showRight('snippets'); app.right.paneles.snippets.nuevo(); });
  c('nueva-persona', 'Nueva persona', () => { app.showRight('personas'); app.right.paneles.personas.nueva(); });
}

// Un archivo del perfil abierto en una pestaña: se lee y se guarda a través del perfil.
export function archivoPerfil(app, nombre) {
  const id = `perfil:${nombre}`;
  return {
    id,
    name: nombre,
    readonly: false,
    perfil: true,
    read: async () => app.perfil.texto(nombre),
    write: (texto) => app.perfil.guardarTexto(nombre, texto),
    isSame: async (otro) => otro?.id === id,
  };
}

export async function abrirArchivoPerfil(app, nombre) {
  if (!app.perfil.cargado) await app.perfil.cargar();
  await app.openFile(archivoPerfil(app, nombre));
}

// ---------- Elegir carpeta o archivos ----------

export async function elegirCarpeta(app) {
  const p = app.perfil;
  try {
    if (window.MarkDocsAndroid?.elegirCarpetaDatos) {
      const r = await new Promise((ok) => { window.markdocsCarpetaDatos = (x) => { window.markdocsCarpetaDatos = null; ok(typeof x === 'string' ? JSON.parse(x) : x); }; window.MarkDocsAndroid.elegirCarpetaDatos(); });
      if (!r?.ok) { if (r?.error && r.error !== 'cancelado') notice(`No se pudo elegir la carpeta: ${r.error}`, 5000); return; }
      await p.elegir({ tipo: 'android-carpeta', uri: r.uri, nombre: decodeURIComponent(r.nombre || '').split(/[/:]/).pop() });
    } else if (TauriAdapter.supported()) {
      const ruta = await window.__TAURI__.core.invoke('elegir_carpeta');
      if (!ruta) return;
      await p.elegir({ tipo: 'tauri', ruta });
    } else if ('showDirectoryPicker' in window) {
      const handle = await window.showDirectoryPicker({ id: 'markdocs-datos', mode: 'readwrite' });
      await p.elegir({ tipo: 'navegador-carpeta', handle, nombre: handle.name });
    } else {
      notice('Este navegador no deja elegir carpetas: elige los archivos o arrástralos a la ventana', 5000);
      return;
    }
    avisarFuente(app);
  } catch (err) {
    if (err?.name !== 'AbortError') notice(`No se pudo usar la carpeta: ${err.message || err}`, 5000);
  }
}

export async function elegirArchivos(app) {
  const p = app.perfil;
  try {
    if (window.MarkDocsAndroid?.elegirArchivosDatos) {
      const lista = await new Promise((ok) => { window.markdocsArchivosDatos = (x) => { window.markdocsArchivosDatos = null; ok(typeof x === 'string' ? JSON.parse(x) : x); }; window.MarkDocsAndroid.elegirArchivosDatos(); });
      const validos = (lista || []).filter((x) => ARCHIVOS_PERFIL.includes(x.nombre));
      if (!validos.length) { if (lista?.length) avisarNombres(); return; }
      await p.elegir({ tipo: 'android-archivos', archivos: validos });
    } else if ('showOpenFilePicker' in window) {
      const handles = (await window.showOpenFilePicker({ id: 'markdocs-datos', multiple: true })).filter((h) => ARCHIVOS_PERFIL.includes(h.name));
      if (!handles.length) { avisarNombres(); return; }
      await p.elegir({ tipo: 'navegador-archivos', handles });
    } else {
      const files = await new Promise((ok) => { const i = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: '.md,.json' }); i.onchange = () => ok([...i.files]); i.click(); });
      if (!(await p.usarArrastrados(files.map((file) => ({ nombre: file.name, file }))))) { if (files.length) avisarNombres(); return; }
    }
    avisarFuente(app);
  } catch (err) {
    if (err?.name !== 'AbortError') notice(`No se pudieron usar los archivos: ${err.message || err}`, 5000);
  }
}

const avisarNombres = () => notice(`Los archivos de datos se llaman ${ARCHIVOS_PERFIL.join(', ')}`, 6000);

function avisarFuente(app) {
  const p = app.perfil;
  const t = p.fuente?.tipo;
  if (t === 'carpeta' || t === 'archivos' || t === 'arrastrados') notice(`Datos: ${p.descripcion()}`, 3500);
  else notice(`Se siguen usando los datos de ${p.descripcion()}, que va antes; lo elegido queda de reserva`, 6000);
}

// Archivos o carpetas soltados en la ventana. Devuelve true si eran del perfil (y los usa).
// entradas: [{ nombre, handle?, file?, carpeta? }]
export async function soltarEnPerfil(app, entradas) {
  if (!entradas.length) return false;
  const carpeta = entradas.find((e) => e.carpeta && (e.nombre === '.doctext' || e.nombre === '.markdocs'));
  if (carpeta && entradas.length === 1) {
    await app.perfil.usarCarpetaArrastrada(carpeta.handle);
    avisarFuente(app);
    return true;
  }
  if (!entradas.every((e) => !e.carpeta && ARCHIVOS_PERFIL.includes(e.nombre))) return false;
  const usar = await confirmBox(`¿Usar ${entradas.map((e) => e.nombre).join(', ')} como datos (snippets, etiquetas base, personas, ajustes) en esta sesión? Si no, se abren como notas.`, { aceptar: 'Usar como datos' });
  if (!usar) return false;
  await app.perfil.usarArrastrados(entradas);
  avisarFuente(app);
  return true;
}

// ---------- Pie de los paneles y sección de Ajustes ----------

// Pie de los paneles: de dónde salen los datos y cómo abrir el archivo.
export function piePerfil(app, archivo) {
  const p = app.perfil;
  const memoria = p.fuente?.memoria?.size ? ' · <b>sin guardar en disco</b>' : '';
  return `<div class="pf-pie"><span title="${esc(p.fuente?.ruta || '')}">Datos: ${esc(p.descripcion())}${memoria}</span>`
    + `<button class="pf-link" data-pf-abrir="${esc(archivo)}">Abrir ${esc(archivo)}</button>`
    + '<button class="pf-link" data-pf-ajustes="1">Cambiar…</button></div>';
}

// Sección «Datos» de Ajustes. Devuelve el elemento.
export function seccionPerfil(app, el) {
  const p = app.perfil;
  const caja = document.createElement('div');
  caja.className = 'pf-ajustes';
  const pintar = () => {
    const f = p.fuente;
    const elegible = TauriAdapter.supported() || !!window.MarkDocsAndroid?.elegirCarpetaDatos || 'showDirectoryPicker' in window;
    caja.innerHTML = `
      <p class="pf-origen">Ahora: <b>${esc(p.descripcion())}</b>${f?.ruta ? ` <small>(${esc(f.ruta)})</small>` : ''}</p>
      <p class="setting-hint">Se usa el primer sitio con alguno de estos archivos: la bóveda (.doctext), la carpeta del programa (.exe/.AppImage), archivos arrastrados, la carpeta o archivos elegidos, y por último una copia en este dispositivo.</p>
      <div class="pf-botones">
        ${elegible ? '<button class="btn" data-a="carpeta">Elegir carpeta…</button>' : ''}
        <button class="btn" data-a="archivos">Elegir archivos…</button>
        ${p.tieneElegida() ? '<button class="btn" data-a="olvidar">Dejar de usar lo elegido</button>' : ''}
      </div>
      <div class="pf-soltar" tabindex="-1">También puedes arrastrar aquí (o a la ventana) la carpeta .doctext o sus archivos.</div>
      <div class="pf-archivos">${ARCHIVOS_PERFIL.filter((n) => n !== 'personas.csv' || p.textos[n] != null).map((n) => `<button class="pf-link" data-abrir="${esc(n)}">${esc(n)}${p.textos[n] == null ? ' <small>(no existe)</small>' : ''}</button>`).join('')}</div>`;
  };
  pintar();
  const quitar = p.on('cambio', pintar);
  const obs = new MutationObserver(() => { if (!caja.isConnected) { quitar(); obs.disconnect(); } });
  obs.observe(document.body, { childList: true, subtree: true });
  caja.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'carpeta') await elegirCarpeta(app);
    else if (b.dataset.a === 'archivos') await elegirArchivos(app);
    else if (b.dataset.a === 'olvidar') { await p.olvidarElegida(); notice(`Datos: ${p.descripcion()}`); }
    else if (b.dataset.abrir) { document.querySelector('.settings-close')?.click(); await abrirArchivoPerfil(app, b.dataset.abrir); }
    pintar();
  });
  const zona = caja;
  zona.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); caja.querySelector('.pf-soltar')?.classList.add('on'); });
  zona.addEventListener('dragleave', () => caja.querySelector('.pf-soltar')?.classList.remove('on'));
  zona.addEventListener('drop', async (e) => {
    e.preventDefault(); e.stopPropagation();
    caja.querySelector('.pf-soltar')?.classList.remove('on');
    const items = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
    let entradas;
    if (items[0]?.getAsFileSystemHandle) entradas = (await Promise.all(items.map((i) => i.getAsFileSystemHandle()))).filter(Boolean).map((h) => ({ nombre: h.name, handle: h, carpeta: h.kind === 'directory' }));
    else entradas = [...e.dataTransfer.files].map((file) => ({ nombre: file.name, file }));
    const carpeta = entradas.find((x) => x.carpeta);
    if (carpeta) { await p.usarCarpetaArrastrada(carpeta.handle); avisarFuente(app); }
    else if (!(await p.usarArrastrados(entradas))) avisarNombres();
    else avisarFuente(app);
    pintar();
  });
  el.appendChild(caja);
  return caja;
}
