import { SANGRIAS, modoSangria, guiasActivas, NIVELES_H } from './ayudas-md.js';
import { eventToHotkey, isBrowserReserved, isValidHotkey, showHotkey } from '../core/commands.js';
import { normalize } from '../core/paths.js';
import { settings } from '../core/settings.js';
import { listRecent, listVaults, removeRecent, removeVault } from '../vault/registry.js';
import { TauriAdapter } from '../vault/tauri-adapter.js';
import { confirmBox, notice } from './dialog.js';
import { seccionPerfil } from './perfil-ui.js';
import { POR_DEFECTO, botonesActivos, iconoHTML, todosLosBotones } from './toolbar.js';
import { FUENTES, TAMANO_MIN, TAMANO_MAX } from './fonts.js';
import * as Act from './actualizacion.js';
import { notasHtml, fechaLarga, megas } from './notas-version.js';
import { ANCHOS, FORMAS, COLORES_CURSOR, aplicarApariencia, escalaUI, ESCALA_MIN, ESCALA_MAX } from './apariencia.js';

const SECCIONES = [
  ['bovedas', 'Bóvedas y archivos'],
  ['atajos', 'Atajos de teclado'],
  ['apariencia', 'General'],
  ['barra', 'Barra móvil'],
  ['plugins', 'Plugins'],
  ['datos', 'Datos (.doctext)'],
  ['actualizaciones', 'Actualizaciones'],
];

const el = (tag, clase, texto) => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
};

const boton = (texto, clase, alPulsar) => {
  const b = el('button', `btn ${clase || ''}`.trim(), texto);
  b.addEventListener('click', alPulsar);
  return b;
};

// Ventana de ajustes. `app` es la instancia principal (comandos, bóvedas, tema).
export function openSettings(app, seccion = 'atajos') {
  document.querySelector('.settings-bg')?.remove();
  const fondo = el('div', 'modal-bg settings-bg');
  const modal = el('div', 'modal settings');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Ajustes');
  const nav = el('nav', 'settings-nav');
  const cuerpo = el('div', 'settings-body');
  const cerrarBtn = el('button', 'icon-btn settings-close', '×');
  cerrarBtn.setAttribute('aria-label', 'Cerrar ajustes');
  nav.appendChild(el('div', 'settings-title', 'Ajustes'));
  const version = el('div', 'settings-version', `Versión del ${__COMPILACION__}`);
  modal.append(nav, cuerpo, cerrarBtn);
  queueMicrotask(() => nav.appendChild(version));
  fondo.appendChild(modal);
  document.body.appendChild(fondo);

  let grabando = null; // limpieza del grabador de atajos activo
  const cerrar = () => {
    grabando?.();
    fondo.remove();
    document.removeEventListener('keydown', teclaEsc, true);
    quitarEscucha();
  };
  const teclaEsc = (e) => { if (e.key === 'Escape' && !grabando && !document.querySelector('.dialog')) { e.preventDefault(); cerrar(); } };
  document.addEventListener('keydown', teclaEsc, true);
  fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(); });
  cerrarBtn.addEventListener('click', cerrar);
  const quitarEscuchaAtajos = app.commands.on('hotkeys-change', () => { if (seccion === 'atajos') pintarAtajos(false); });
  const quitarEscuchaPlugins = app.on('plugins-change', () => { if (seccion === 'plugins' && fondo.isConnected && !document.querySelector('.dialog')) pintarPlugins(); });
  const quitarEscuchaAct = Act.alCambiar(() => { if (seccion === 'actualizaciones' && fondo.isConnected) pintarActualizaciones(); });
  const quitarEscucha = () => { quitarEscuchaAtajos(); quitarEscuchaPlugins(); quitarEscuchaAct(); };

  const ir = (s) => {
    grabando?.();
    seccion = s;
    nav.querySelectorAll('.settings-tab').forEach((b) => b.classList.toggle('on', b.dataset.s === s));
    cuerpo.replaceChildren();
    cuerpo.scrollTop = 0;
    ({ bovedas: pintarBovedas, atajos: pintarAtajos, apariencia: pintarApariencia, barra: pintarBarra, plugins: pintarPlugins, datos: pintarDatos, actualizaciones: pintarActualizaciones })[s]();
  };
  for (const [id, nombre] of SECCIONES) {
    if (id === 'actualizaciones' && !Act.disponible()) continue; // en el navegador no hay nada que actualizar
    const b = el('button', 'settings-tab', nombre);
    b.dataset.s = id;
    b.addEventListener('click', () => ir(id));
    nav.appendChild(b);
  }

  // ---------- Datos: etiquetas base, snippets, personas y ajustes que viajan ----------
  function pintarDatos() {
    cuerpo.appendChild(el('h2', '', 'Datos (.doctext)'));
    cuerpo.appendChild(el('p', 'setting-hint', 'Etiquetas base, snippets, personas y los ajustes que viajan (tema, atajos, opciones de las notas) se guardan como archivos de texto en una carpeta .doctext. Los tamaños, paneles y la barra del móvil son de cada dispositivo.'));
    seccionPerfil(app, cuerpo);
  }

  // ---------- Bóvedas y archivos externos ----------
  async function pintarBovedas() {
    const cont = el('div');
    cont.appendChild(el('h2', '', 'Bóvedas'));
    cont.appendChild(el('p', 'settings-hint', 'Cada bóveda es una carpeta de notas. Puedes tener varias y cambiar entre ellas desde el nombre de la bóveda, arriba a la izquierda. Quitar una de la lista no borra ningún archivo.'));
    const lista = el('div', 'settings-list');
    const bovedas = await app.listaBovedas();
    if (!bovedas.length) lista.appendChild(el('div', 'settings-empty', 'Todavía no has añadido ninguna carpeta.'));
    for (const rec of bovedas) {
      const fila = el('div', 'settings-row');
      const info = el('div', 'settings-row-main');
      info.appendChild(el('span', 'settings-row-name', rec.name));
      if (rec.detalle) info.appendChild(el('small', '', rec.detalle));
      if (app.vault?.adapter.id === rec.id) info.appendChild(el('span', 'pill', 'abierta'));
      fila.appendChild(info);
      if (app.vault?.adapter.id !== rec.id) fila.appendChild(boton('Abrir', '', () => { cerrar(); rec.abrir(); }));
      if (!rec.fija) fila.appendChild(boton('Quitar', 'ghost', async () => {
        if (!(await confirmBox(`¿Quitar «${rec.name}» de la lista? Los archivos no se borran.`, { aceptar: 'Quitar' }))) return;
        if (rec.quitar) rec.quitar();
        else if (rec.detalle && TauriAdapter.supported()) TauriAdapter.olvidar(rec.detalle); else await removeVault(rec.id);
        if (app.vault?.adapter.id === rec.id) await app.closeVault();
        ir('bovedas');
      }));
      lista.appendChild(fila);
    }
    cont.appendChild(lista);
    const acciones = el('div', 'settings-actions');
    acciones.append(
      boton('Añadir carpeta como bóveda…', 'primary', () => { cerrar(); app.commands.run('anadir-boveda'); }),
      boton('Abrir la demostración', '', () => { cerrar(); app.commands.run('demo'); }),
    );
    if (app.vault) acciones.appendChild(boton('Cerrar la bóveda actual', 'ghost', () => { cerrar(); app.closeVault(); }));
    cont.appendChild(acciones);

    // Dónde se crean las notas nuevas.
    cont.appendChild(el('h2', '', 'Notas nuevas'));
    cont.appendChild(el('p', 'settings-hint', 'Dónde se guarda una nota nueva (Nueva nota, nota en blanco…) cuando hay una bóveda abierta. «Nueva nota aquí» en el explorador la crea siempre en esa carpeta.'));
    const listaNuevas = el('div', 'settings-list');
    const filaNuevas = el('div', 'settings-row');
    const infoNuevas = el('div', 'settings-row-main');
    infoNuevas.appendChild(el('span', 'settings-row-name', 'Ubicación'));
    const sel = el('select', 'settings-select');
    for (const [v, t] of [['raiz', 'Raíz de la bóveda'], ['actual', 'Carpeta de la nota abierta'], ['carpeta', 'Una carpeta concreta']]) {
      const o = el('option', '', t); o.value = v; sel.appendChild(o);
    }
    sel.value = settings.get('carpetaNotasNuevas', 'raiz');
    const ruta = el('input', 'settings-search');
    ruta.type = 'text';
    ruta.placeholder = 'Carpeta dentro de la bóveda, p. ej. Notas/Entrada';
    ruta.value = settings.get('carpetaNotasNuevasRuta', '');
    ruta.style.margin = '0';
    sel.addEventListener('change', () => settings.set('carpetaNotasNuevas', sel.value));
    ruta.addEventListener('change', () => settings.set('carpetaNotasNuevasRuta', ruta.value.trim()));
    filaNuevas.append(infoNuevas, sel);
    const filaRuta = el('div', 'settings-row');
    filaRuta.appendChild(ruta);
    const verRuta = () => { filaRuta.hidden = sel.value !== 'carpeta'; };
    sel.addEventListener('change', verRuta);
    verRuta();
    listaNuevas.append(filaNuevas, filaRuta);
    cont.appendChild(listaNuevas);

    cont.appendChild(el('h2', '', 'Archivos externos'));
    cont.appendChild(el('p', 'settings-hint', 'Puedes abrir y editar cualquier archivo .md o .txt aunque esté fuera de la bóveda, con o sin bóveda abierta: con «Abrir archivo externo» o arrastrándolo a la ventana. Se guardan en su sitio.'));
    const recientes = await listRecent();
    const lista2 = el('div', 'settings-list');
    if (!recientes.length) lista2.appendChild(el('div', 'settings-empty', 'No hay archivos externos recientes.'));
    for (const rec of recientes) {
      const fila = el('div', 'settings-row');
      const info = el('div', 'settings-row-main');
      info.appendChild(el('span', 'settings-row-name', rec.name));
      info.appendChild(el('span', 'settings-row-detail', new Date(rec.lastOpened).toLocaleDateString('es')));
      fila.append(info,
        boton('Abrir', '', () => { cerrar(); app.openRecent(rec); }),
        boton('Quitar', 'ghost', async () => { await removeRecent(rec.id); ir('bovedas'); }));
      lista2.appendChild(fila);
    }
    cont.appendChild(lista2);
    cont.appendChild(el('div', 'settings-actions')).appendChild(boton('Abrir archivo externo…', 'primary', () => { cerrar(); app.commands.run('abrir-archivo'); }));
    if (seccion === 'bovedas') cuerpo.replaceChildren(cont);
  }

  // ---------- Atajos de teclado ----------
  let filtro = '';
  function pintarAtajos(enfocar = true) {
    const cont = el('div');
    cont.appendChild(el('h2', '', 'Atajos de teclado'));
    cont.appendChild(el('p', 'settings-hint', 'Pulsa + para añadir una combinación a un comando y × para quitarla. Un comando puede tener varias.'));
    const buscar = el('input', 'settings-search');
    buscar.type = 'search';
    buscar.placeholder = 'Filtrar por comando o por tecla…';
    buscar.value = filtro;
    cont.appendChild(buscar);
    const lista = el('div', 'settings-list hotkeys');
    cont.appendChild(lista);

    const pintarLista = () => {
      lista.replaceChildren();
      const q = normalize(filtro.trim());
      const cmds = app.commands.all()
        .filter((c) => !q || normalize(c.name).includes(q) || app.commands.hotkeys(c.id).some((h) => normalize(showHotkey(h)).includes(q)))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      if (!cmds.length) lista.appendChild(el('div', 'settings-empty', 'Ningún comando coincide.'));
      for (const c of cmds) lista.appendChild(filaAtajo(c));
    };

    buscar.addEventListener('input', () => { filtro = buscar.value; pintarLista(); });
    pintarLista();

    const pie = el('div', 'settings-actions');
    pie.appendChild(boton('Restaurar todos los atajos', 'ghost', async () => {
      if (await confirmBox('¿Volver a los atajos originales en todos los comandos?', { aceptar: 'Restaurar' })) app.commands.resetAll();
    }));
    cont.appendChild(pie);
    cuerpo.replaceChildren(cont);
    if (enfocar) buscar.focus();
  }

  function filaAtajo(c) {
    const fila = el('div', `settings-row${app.commands.isCustom(c.id) ? ' custom' : ''}`);
    fila.dataset.cmd = c.id;
    const info = el('div', 'settings-row-main');
    info.appendChild(el('span', 'settings-row-name', c.name));
    if (app.commands.isCustom(c.id)) info.appendChild(el('span', 'pill', 'cambiado'));
    const teclas = el('div', 'hk-keys');
    const actuales = app.commands.hotkeys(c.id);
    for (const h of actuales) {
      const chip = el('span', `hk-chip${isBrowserReserved(h) && !app.isDesktop ? ' reserved' : ''}`);
      chip.appendChild(el('kbd', '', showHotkey(h)));
      if (isBrowserReserved(h) && !app.isDesktop) chip.title = 'El navegador no deja usar esta combinación; funcionará en la app de escritorio';
      const quitar = el('button', 'hk-remove', '×');
      quitar.setAttribute('aria-label', `Quitar ${showHotkey(h)}`);
      quitar.addEventListener('click', () => app.commands.setHotkeys(c.id, actuales.filter((x) => x !== h)));
      chip.appendChild(quitar);
      teclas.appendChild(chip);
    }
    if (!actuales.length) teclas.appendChild(el('span', 'hk-none', 'sin atajo'));
    const anadir = el('button', 'icon-btn hk-add', '+');
    anadir.title = 'Añadir atajo';
    anadir.setAttribute('aria-label', `Añadir atajo a ${c.name}`);
    anadir.addEventListener('click', () => grabar(c, fila, teclas));
    const acciones = el('div', 'hk-actions');
    acciones.appendChild(anadir);
    if (app.commands.isCustom(c.id)) {
      const restaurar = el('button', 'icon-btn hk-reset', '↺');
      restaurar.title = 'Restaurar el atajo original';
      restaurar.setAttribute('aria-label', `Restaurar ${c.name}`);
      restaurar.addEventListener('click', () => app.commands.resetHotkeys(c.id));
      acciones.appendChild(restaurar);
    }
    fila.append(info, teclas, acciones);
    return fila;
  }

  // Graba la siguiente combinación de teclas para el comando.
  function grabar(c, fila, teclas) {
    grabando?.();
    const aviso = el('div', 'hk-message');
    const chip = el('span', 'hk-chip recording', 'Pulsa la combinación… (Esc para cancelar)');
    teclas.appendChild(chip);
    fila.classList.add('recording');
    fila.after(aviso);

    const terminar = () => {
      window.removeEventListener('keydown', tecla, true);
      chip.remove();
      aviso.remove();
      fila.classList.remove('recording');
      grabando = null;
    };
    const tecla = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey) { terminar(); return; }
      const h = eventToHotkey(e);
      if (!h) return; // solo modificadores: seguir esperando
      if (!isValidHotkey(h)) {
        aviso.textContent = `${showHotkey(h)} no vale: usa Ctrl o Alt con otra tecla, o una tecla F1–F12.`;
        aviso.className = 'hk-message error';
        return;
      }
      const actuales = app.commands.hotkeys(c.id);
      if (actuales.includes(h)) { terminar(); return; }
      const otros = app.commands.usersOf(h, c.id);
      window.removeEventListener('keydown', tecla, true);
      chip.textContent = showHotkey(h);
      const guardar = () => {
        for (const o of otros) app.commands.setHotkeys(o.id, app.commands.hotkeys(o.id).filter((x) => x !== h));
        terminar();
        app.commands.setHotkeys(c.id, [...actuales, h]);
      };
      const notaReservada = isBrowserReserved(h) && !app.isDesktop
        ? ' En el navegador no funcionará (está reservada); sí en la app de escritorio.' : '';
      if (otros.length) {
        aviso.className = 'hk-message warn';
        aviso.replaceChildren(
          el('span', '', `${showHotkey(h)} ya lo usa «${otros.map((o) => o.name).join('», «')}».${notaReservada}`),
          boton('Reasignar aquí', 'primary small', guardar),
          boton('Cancelar', 'small', terminar),
        );
        aviso.querySelector('.primary').focus();
      } else if (notaReservada) {
        aviso.className = 'hk-message warn';
        aviso.replaceChildren(
          el('span', '', notaReservada.trim()),
          boton('Guardar igualmente', 'primary small', guardar),
          boton('Cancelar', 'small', terminar),
        );
        aviso.querySelector('.primary').focus();
      } else {
        guardar();
      }
    };
    window.addEventListener('keydown', tecla, true);
    grabando = terminar;
  }

  // ---------- Actualizaciones (escritorio y Android) ----------
  function pintarActualizaciones() {
    const E = Act.estado;
    Act.cargarInfo();
    const n = E.nueva;
    const cont = el('div');
    cont.appendChild(el('h2', '', 'Actualizaciones'));
    cont.appendChild(el('p', 'settings-hint', 'DOCText mira al abrirse si hay una versión nueva y te avisa en la barra de abajo; nunca se actualiza sin que se lo pidas. Tus notas, bóvedas y ajustes no se tocan.'));
    cont.appendChild(el('p', 'act-instalada', `Versión instalada: ${E.info?.completa || '…'}`));
    if (n) {
      const datos = [`Versión ${n.version} disponible`, fechaLarga(n.fecha), n.tamano ? megas(n.tamano) : ''].filter(Boolean).join(' · ');
      cont.appendChild(el('p', 'act-nueva', `${datos} (instalada: ${E.info?.version || '?'})`));
    }
    if (E.mensaje) { const m = el('p', 'act-mensaje', E.mensaje); m.setAttribute('role', 'status'); cont.appendChild(m); }
    const botones = el('div', 'settings-botones');
    if (n) { const b = boton(Act.textoBoton(), 'primary', () => Act.actualizar(app)); b.disabled = E.ocupado; botones.appendChild(b); }
    const bb = boton('Buscar actualizaciones', n ? 'ghost' : '', () => Act.comprobar(true)); bb.disabled = E.ocupado;
    botones.append(bb, boton('Ver las versiones en GitHub', 'ghost', () => Act.verVersiones()));
    cont.appendChild(botones);
    if (n?.notas) {
      cont.appendChild(el('h3', '', 'Novedades'));
      const notas = el('div', 'act-notas');
      notas.innerHTML = notasHtml(n.notas); // escapa el HTML
      cont.appendChild(notas);
    }
    const filaA = el('label', 'settings-row setting-check');
    const ch = el('input'); ch.type = 'checkbox'; ch.checked = settings.get('buscarActualizaciones', true);
    ch.addEventListener('change', () => settings.set('buscarActualizaciones', ch.checked));
    const tA = el('div', 'settings-row-main'); tA.style.display = 'block';
    tA.append(el('span', '', 'Comprobar al abrir'), el('small', '', 'Y al volver a la app si hace rato que no se mira. Si lo quitas, solo se mira con «Buscar actualizaciones».'));
    filaA.append(ch, tA);
    cont.appendChild(filaA);
    cuerpo.replaceChildren(cont);
  }

  // ---------- Apariencia ----------
  // ---------- Plugins ----------
  function pintarPlugins() {
    const cont = el('div');
    cont.appendChild(el('h2', '', 'Plugins'));
    const pm = app.plugins;
    cont.appendChild(el('p', 'settings-hint', app.vault
      ? 'Los plugins de serie van dentro de DOCText y están activados; puedes apagarlos en cada bóveda. Además, cada carpeta de .doctext/plugins/ de esta bóveda con un manifest.json y un main.js es un plugin (la API está en API.md). Un plugin es código con acceso a tus notas: activa solo los que conozcas.'
      : 'Sin bóveda abierta solo funcionan los plugins de serie que no la necesitan. Abre una bóveda para ver todos.'));
    const acciones = el('div', 'settings-actions');
    acciones.appendChild(boton('Recargar plugins', '', () => pm.recargar()));
    cont.appendChild(acciones);
    const lista = el('div', 'settings-list plugin-list');
    if (!pm.instalados.length) lista.appendChild(el('div', 'settings-empty', 'No hay plugins.'));
    for (const p of pm.instalados) {
      const m = p.manifest || {};
      const fila = el('div', 'settings-row plugin-row');
      const info = el('div', 'settings-row-main');
      info.style.display = 'block';
      const cab = el('div', 'plugin-head');
      cab.append(el('span', 'plugin-name', m.name || p.id));
      if (m.version) cab.append(el('span', 'pill', `v${m.version}`));
      if (p.serie) cab.append(el('span', 'pill', p.sustituye ? 'de la bóveda' : 'de serie'));
      if (pm.activos.has(p.id)) cab.append(el('span', 'pill plugin-on', 'activo'));
      info.appendChild(cab);
      const det = [m.description, m.author && `de ${m.author}`].filter(Boolean).join(' · ');
      if (det) info.appendChild(el('small', '', det));
      if (p.sustituye) info.appendChild(el('small', 'plugin-nota', `Se usa la copia de .doctext/plugins/${p.id}/ (v${m.version}) porque es más nueva que la de serie (v${p.sustituye}).`));
      else if (p.copiaVieja) info.appendChild(el('small', 'plugin-nota', `La copia de .doctext/plugins/${p.id}/ (v${p.copiaVieja}) no se usa: la de serie es igual o más nueva. Puedes borrar esa carpeta.`));
      const error = pm.errores.get(p.id) || p.error;
      if (error) info.appendChild(el('div', 'plugin-err', error));
      const sw = el('input');
      sw.type = 'checkbox';
      sw.className = 'plugin-switch';
      sw.setAttribute('aria-label', `Activar ${m.name || p.id}`);
      sw.checked = pm.quiere(p) && pm.activos.has(p.id);
      sw.disabled = !!p.error;
      sw.addEventListener('change', async () => {
        sw.disabled = true;
        const ok = await pm.activar(p.id, sw.checked);
        if (!ok) sw.checked = !sw.checked;
        pintarPlugins();
      });
      fila.append(info, sw);
      lista.appendChild(fila);
      // Opciones propias del plugin
      for (const a of pm.activos.get(p.id)?.api._reg.ajustes || []) {
        const caja = el('div', 'plugin-settings');
        try { a.render(caja); } catch (err) { caja.textContent = `Error al pintar las opciones: ${err.message}`; }
        lista.appendChild(caja);
      }
    }
    cont.appendChild(lista);
    cuerpo.replaceChildren(cont);
  }

  // ---------- Barra de herramientas móvil ----------
  function pintarBarra() {
    const cont = el('div');
    cont.appendChild(el('h2', '', 'Barra móvil'));
    cont.appendChild(el('p', 'settings-hint', 'Barra de botones que aparece encima del teclado al editar. Marca los botones que quieres y ordénalos arrastrando el asa ⠿ (con el teclado: ↑ ↓ sobre el asa).'));
    const fila = el('div', 'settings-row');
    const lbl = el('div', 'settings-row-main');
    lbl.style.display = 'block';
    lbl.append(el('span', '', 'Mostrar la barra'));
    lbl.append(el('small', '', 'Automático: en pantallas táctiles o estrechas.'));
    const sel = el('select', 'settings-select');
    for (const [v, t] of [['auto', 'Automático'], ['siempre', 'Siempre'], ['nunca', 'Nunca']]) {
      const o = el('option', '', t); o.value = v; sel.appendChild(o);
    }
    sel.value = settings.get('barraMovil', 'auto');
    sel.addEventListener('change', () => { settings.set('barraMovil', sel.value); app.toolbar.actualizar(); });
    fila.append(lbl, sel);
    cont.appendChild(fila);
    const filaAjuste = el('div', 'settings-row');
    const la = el('div', 'settings-row-main');
    la.style.display = 'block';
    la.append(el('span', '', 'Ajustar la altura (px)'));
    la.append(el('small', '', 'Si la barra queda separada del teclado, súbela o bájala con este valor (negativo = más abajo).'));
    const numA = el('input'); numA.type = 'number'; numA.step = 4; numA.className = 'size-input';
    numA.value = settings.get('barraMovilAjuste', 0);
    numA.addEventListener('change', () => { settings.set('barraMovilAjuste', Number(numA.value) || 0); app.toolbar.colocar(); });
    filaAjuste.append(la, numA);
    cont.appendChild(filaAjuste);
    // Tamaño de la barra
    const filaTam = el('div', 'settings-row');
    const lt = el('div', 'settings-row-main'); lt.style.display = 'block';
    lt.append(el('span', '', 'Tamaño de la barra'));
    lt.append(el('small', '', 'Altura de la barra; los iconos, su ancho y la separación cambian en proporción.'));
    const ctlT = el('div', 'size-ctl');
    const rango = el('input'); rango.type = 'range'; rango.min = 36; rango.max = 84; rango.step = 2; rango.value = settings.get('barraMovilAlto', 58);
    rango.style.width = '130px'; rango.setAttribute('aria-label', 'Altura de la barra móvil');
    const valT = el('span', 'size-unit', `${rango.value} px`);
    rango.addEventListener('input', () => { valT.textContent = `${rango.value} px`; settings.set('barraMovilAlto', Number(rango.value)); app.toolbar.aplicarTamano(); });
    const reset = el('button', 'btn small', 'Normal'); reset.type = 'button';
    reset.addEventListener('click', () => { rango.value = 58; rango.dispatchEvent(new Event('input')); });
    ctlT.append(rango, valT, reset);
    filaTam.append(lt, ctlT);
    cont.appendChild(filaTam);
    const filaFilas = el('label', 'settings-row setting-check');
    const chF = el('input'); chF.type = 'checkbox'; chF.checked = settings.get('barraMovilFilas', false);
    chF.addEventListener('change', () => { settings.set('barraMovilFilas', chF.checked); app.toolbar.aplicarTamano(); });
    const tF = el('div', 'settings-row-main'); tF.style.display = 'block';
    tF.append(el('span', '', 'Todos los botones a la vez (varias filas)'));
    tF.append(el('small', '', 'En vez de desplazar la barra de lado a lado, los botones pasan a la fila siguiente.'));
    filaFilas.append(chF, tF);
    cont.appendChild(filaFilas);
    const diag = el('pre', 'settings-hint bar-diag');
    const pintarDiag = () => { app.toolbar.colocar(); diag.textContent = `Diagnóstico: ${JSON.stringify(app.toolbar.diag)}`; };
    pintarDiag();
    cont.appendChild(diag);
    cont.appendChild(boton('Actualizar diagnóstico', 'ghost small', pintarDiag));
    const lista = el('div', 'settings-list bar-config');
    cont.appendChild(lista);
    const guardar = (ids, foco) => {
      settings.set('barraMovilBotones', ids); app.toolbar.render(); pintarLista();
      if (foco) lista.querySelector(`[data-id="${foco}"] .bar-grip`)?.focus();
    };
    // Arrastrar para reordenar (ratón y táctil): la fila sigue al dedo y se recoloca al cruzar a las demás.
    function arrastrar(e, fila, grip) {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      fila.classList.add('dragging');
      let y = e.clientY;
      const auto = setInterval(() => {
        const r = cuerpo.getBoundingClientRect();
        if (y < r.top + 56) cuerpo.scrollTop -= 14; else if (y > r.bottom - 56) cuerpo.scrollTop += 14;
        recolocar();
      }, 30);
      const recolocar = () => {
        for (const o of lista.querySelectorAll('.bar-row:not(.off)')) {
          if (o === fila) continue;
          const r = o.getBoundingClientRect();
          if (y <= r.top || y >= r.bottom) continue;
          // Se mueve la OTRA fila, no la arrastrada: sacarla del DOM le haría perder el control del puntero.
          const filaAntes = !!(fila.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING);
          const pasaDelMedio = y > r.top + r.height / 2;
          if (filaAntes && pasaDelMedio) lista.insertBefore(o, fila);
          else if (!filaAntes && !pasaDelMedio) lista.insertBefore(o, fila.nextSibling);
          break;
        }
      };
      const mover = (ev) => { y = ev.clientY; recolocar(); };
      const fin = () => {
        clearInterval(auto);
        grip.removeEventListener('pointermove', mover); grip.removeEventListener('pointerup', fin); grip.removeEventListener('pointercancel', fin);
        fila.classList.remove('dragging');
        guardar([...lista.querySelectorAll('.bar-row:not(.off)')].map((r) => r.dataset.id));
      };
      grip.addEventListener('pointermove', mover); grip.addEventListener('pointerup', fin); grip.addEventListener('pointercancel', fin);
    }
    function pintarLista() {
      lista.replaceChildren();
      const activos = botonesActivos();
      const resto = todosLosBotones().map((b) => b[0]).filter((id) => !activos.includes(id));
      [...activos, ...resto].forEach((id) => {
        const def = todosLosBotones().find((b) => b[0] === id);
        const on = activos.includes(id);
        const f = el('div', `settings-row bar-row${on ? '' : ' off'}`);
        f.dataset.id = id;
        if (on) {
          const grip = el('span', 'bar-grip', '⠿');
          grip.tabIndex = 0; grip.setAttribute('role', 'button'); grip.title = 'Arrastra para reordenar (o usa ↑ ↓ con el teclado)';
          grip.addEventListener('pointerdown', (e) => arrastrar(e, f, grip));
          grip.addEventListener('keydown', (e) => {
            const i = activos.indexOf(id), d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
            if (!d || i + d < 0 || i + d >= activos.length) return;
            e.preventDefault();
            const a = [...activos]; [a[i], a[i + d]] = [a[i + d], a[i]]; guardar(a, id);
          });
          f.appendChild(grip);
        }
        const check = el('input'); check.type = 'checkbox'; check.checked = on;
        check.addEventListener('change', () => guardar(on ? activos.filter((x) => x !== id) : [...activos, id]));
        const ico = el('span', 'bar-ico');
        ico.innerHTML = iconoHTML(id);
        f.append(check, ico, el('span', 'bar-name', def[1]));
        lista.appendChild(f);
      });
    }
    pintarLista();
    cont.appendChild(boton('Restaurar los botones por defecto', 'ghost', () => guardar([...POR_DEFECTO])));
    cuerpo.replaceChildren(cont);
  }

  function pintarApariencia() {
    const cont = el('div');
    cont.appendChild(el('h2', '', 'Apariencia'));
    const fila = el('div', 'settings-row');
    fila.appendChild(el('div', 'settings-row-main')).appendChild(el('span', 'settings-row-name', 'Tema'));
    const grupo = el('div', 'mode-switch');
    for (const [v, n] of [['light', 'Claro'], ['dark', 'Oscuro']]) {
      const b = el('button', document.documentElement.dataset.theme === v ? 'on' : '', n);
      b.addEventListener('click', () => { app.setTheme(v); pintarApariencia(); });
      grupo.appendChild(b);
    }
    fila.appendChild(grupo);
    const lista = cont.appendChild(el('div', 'settings-list'));
    lista.appendChild(fila);

    const filaEsc = el('div', 'settings-row');
    const tEsc = el('div', 'settings-row-main'); tEsc.style.display = 'block';
    tEsc.append(el('span', 'settings-row-name', 'Tamaño de la interfaz'));
    tEsc.append(el('small', '', 'Escala menús, paneles, botones y diálogos. No cambia el texto de las notas (para eso está el tamaño de letra).'));
    const ctlEsc = el('div', 'size-ctl');
    const rEsc = el('input'); rEsc.type = 'range'; rEsc.min = ESCALA_MIN; rEsc.max = ESCALA_MAX; rEsc.step = 5; rEsc.value = escalaUI();
    rEsc.style.width = '120px'; rEsc.setAttribute('aria-label', 'Tamaño de la interfaz');
    const vEsc = el('span', 'size-unit', `${rEsc.value} %`);
    rEsc.addEventListener('change', () => { settings.set('escalaUI', Number(rEsc.value)); aplicarApariencia(); app.toolbar?.colocar(); });
    rEsc.addEventListener('input', () => { vEsc.textContent = `${rEsc.value} %`; });
    const bEsc = el('button', 'btn small', 'Normal'); bEsc.type = 'button';
    bEsc.addEventListener('click', () => { rEsc.value = 100; vEsc.textContent = '100 %'; settings.set('escalaUI', 100); aplicarApariencia(); app.toolbar?.colocar(); });
    ctlEsc.append(rEsc, vEsc, bEsc);
    filaEsc.append(tEsc, ctlEsc);
    lista.appendChild(filaEsc);

    cont.appendChild(el('h2', '', 'Notas'));
    const lista2 = cont.appendChild(el('div', 'settings-list'));
    const filaUrl = el('label', 'settings-row setting-check');
    const chUrl = el('input'); chUrl.type = 'checkbox'; chUrl.checked = settings.get('pegarUrlEnlace', true);
    chUrl.addEventListener('change', () => settings.set('pegarUrlEnlace', chUrl.checked));
    const tUrl = el('div', 'settings-row-main'); tUrl.style.display = 'block';
    tUrl.append(el('span', '', 'Al pegar una URL sobre texto seleccionado, crear el enlace [texto](url)'));
    tUrl.append(el('small', '', 'Ctrl+Mayús+V pega siempre como texto plano; también está el comando «Pegar como texto plano».'));
    filaUrl.append(chUrl, tUrl);
    lista2.appendChild(filaUrl);
    const filaPdf = el('label', 'settings-row setting-check');
    const chPdf = el('input'); chPdf.type = 'checkbox'; chPdf.checked = settings.get('pdfEnLinea', false);
    chPdf.addEventListener('change', () => { settings.set('pdfEnLinea', chPdf.checked); app.render(); });
    const tPdf = el('div', 'settings-row-main'); tPdf.style.display = 'block';
    tPdf.append(el('span', '', 'Mostrar los PDF dentro de la nota'));
    tPdf.append(el('small', '', 'Desactivado: tarjeta que abre el PDF en una pestaña de DOCText. Activado: se ve en un visor dentro de la nota.'));
    filaPdf.append(chPdf, tPdf);
    lista2.appendChild(filaPdf);
    const filaDesp = el('label', 'settings-row setting-check');
    const chDesp = el('input'); chDesp.type = 'checkbox'; chDesp.checked = settings.get('desplazarAmbos', true);
    chDesp.addEventListener('change', () => settings.set('desplazarAmbos', chDesp.checked));
    const tDesp = el('div', 'settings-row-main'); tDesp.style.display = 'block';
    tDesp.append(el('span', '', 'En «Ambos», desplazar el editor y la lectura a la vez'));
    tDesp.append(el('small', '', 'Al bajar por un lado, el otro sigue al mismo punto de la nota.'));
    filaDesp.append(chDesp, tDesp);
    lista2.appendChild(filaDesp);
    const filaAdj = el('label', 'settings-row setting-check');
    const chAdj = el('input'); chAdj.type = 'checkbox'; chAdj.checked = settings.get('mostrarAdjuntos', true);
    chAdj.addEventListener('change', () => { settings.set('mostrarAdjuntos', chAdj.checked); app.explorer.render(); });
    const tAdj = el('div', 'settings-row-main'); tAdj.style.display = 'block';
    tAdj.append(el('span', '', 'Mostrar imágenes, audio, vídeo y PDF en el explorador'));
    tAdj.append(el('small', '', 'Los adjuntos pegados o arrastrados se guardan en una carpeta «adjuntos» junto a la nota.'));
    filaAdj.append(chAdj, tAdj);
    lista2.appendChild(filaAdj);
    const filaEnlaces = el('label', 'settings-row setting-check');
    const check = el('input');
    check.type = 'checkbox';
    check.checked = settings.get('actualizarEnlaces', true);
    check.addEventListener('change', () => settings.set('actualizarEnlaces', check.checked));
    const texto = el('div', 'settings-row-main');
    texto.style.display = 'block';
    texto.appendChild(el('span', '', 'Actualizar los enlaces al renombrar o mover notas'));
    texto.appendChild(el('small', '', 'Los [[enlaces]] y [texto](ruta.md) que apuntan a la nota se cambian solos, también en notas abiertas.'));
    filaEnlaces.append(check, texto);
    lista2.appendChild(filaEnlaces);
    const filaTx = el('label', 'settings-row setting-check');
    const chTx = el('input'); chTx.type = 'checkbox'; chTx.checked = settings.get('mostrarTextos', true);
    chTx.addEventListener('change', () => { settings.set('mostrarTextos', chTx.checked); app.explorer.render(); });
    const tTx = el('div', 'settings-row-main'); tTx.style.display = 'block';
    tTx.append(el('span', '', 'Mostrar archivos de texto (.txt, .csv, .json…) en el explorador'), el('small', '', 'Se abren en el editor como texto plano: sin formato Markdown, sin vista de lectura y fuera del índice y la búsqueda.'));
    filaTx.append(chTx, tTx);
    lista2.appendChild(filaTx);
    const filaUb = el('label', 'settings-row setting-check');
    const chUb = el('input'); chUb.type = 'checkbox'; chUb.checked = settings.get('barraUbicacion', true) !== false;
    chUb.addEventListener('change', () => { settings.set('barraUbicacion', chUb.checked); app.groups().forEach((g) => g.ubic?.pintar()); });
    const tUb = el('div', 'settings-row-main'); tUb.style.display = 'block';
    tUb.append(el('span', '', 'Barra de ubicación encima de la nota'), el('small', '', 'Carpeta › nota › encabezados de la sección donde estás. Cada trozo abre un menú para saltar.'));
    filaUb.append(chUb, tUb);
    lista2.appendChild(filaUb);
    const filaBarra = el('label', 'settings-row setting-check');
    const chBarra = el('input'); chBarra.type = 'checkbox'; chBarra.checked = settings.get('menuBarra', true) !== false;
    chBarra.addEventListener('change', () => settings.set('menuBarra', chBarra.checked));
    const tBarra = el('div', 'settings-row-main'); tBarra.style.display = 'block';
    tBarra.append(el('span', '', 'Menú «/» para insertar bloques'), el('small', '', 'Al escribir «/» al principio de una línea (o «/» y una letra en medio) ofrece encabezados, listas, tareas, tablas, llamadas, fechas, enlaces y adjuntos. No se abre en código, tablas, cabecera YAML ni enlaces. Esc lo cierra y deja la «/».'));
    filaBarra.append(chBarra, tBarra);
    lista2.appendChild(filaBarra);
    const filaPdfPegar = el('div', 'settings-row');
    const tPP = el('div', 'settings-row-main'); tPP.style.display = 'block';
    tPP.append(el('span', '', 'Al pegar texto copiado de un PDF'), el('small', '', 'Une las palabras partidas con guion y las líneas cortadas de cada párrafo. Ctrl+Z vuelve al texto tal como se pegó.'));
    const selPP = el('select', 'settings-select');
    for (const [id, nombre] of [['preguntar', 'Ofrecer limpiarlo'], ['siempre', 'Limpiarlo siempre'], ['no', 'No hacer nada']]) { const o = el('option', '', nombre); o.value = id; selPP.appendChild(o); }
    selPP.value = settings.get('pegarPDF', 'preguntar');
    selPP.addEventListener('change', () => settings.set('pegarPDF', selPP.value));
    filaPdfPegar.append(tPP, selPP);
    lista2.appendChild(filaPdfPegar);
    const filaHist = el('div', 'settings-row');
    const tH = el('div', 'settings-row-main'); tH.style.display = 'block';
    tH.append(el('span', '', 'Historial de versiones'), el('small', '', 'Una versión al editar (como mucho cada 10 minutos) y antes de reemplazos, renombrados y cambios de fuera. Se conserva lo de las últimas 24 h, una por día 30 días y una por semana hasta 6 meses (50 MB como máximo). Al cambiar de sitio no se mueven las versiones que ya hay.'));
    const selH = el('select', 'settings-select');
    for (const [id, nombre] of [['dispositivo', 'En este dispositivo'], ['boveda', 'En la bóveda (.doctext)'], ['desactivado', 'Desactivado']]) { const o = el('option', '', nombre); o.value = id; selH.appendChild(o); }
    selH.value = settings.get('historial', 'dispositivo');
    selH.addEventListener('change', () => settings.set('historial', selH.value));
    filaHist.append(tH, selH);
    lista2.appendChild(filaHist);
    const filaAjuste = el('label', 'settings-row setting-check');
    const check2 = el('input');
    check2.type = 'checkbox';
    check2.checked = app.wrap;
    check2.addEventListener('change', () => app.setWrap(check2.checked));
    const texto2 = el('div', 'settings-row-main');
    texto2.style.display = 'block';
    const hk = app.commands.hotkeys('ajuste-linea')[0];
    texto2.appendChild(el('span', '', 'Ajuste de línea'));
    texto2.appendChild(el('small', '', `Las líneas largas continúan debajo en lugar de salirse por la derecha.${hk ? ` Atajo: ${showHotkey(hk)}.` : ''}`));
    filaAjuste.append(check2, texto2);
    lista2.appendChild(filaAjuste);
    // Fuente y tamaño de letra
    const filaFuente = el('div', 'settings-row');
    const tf = el('div', 'settings-row-main');
    tf.style.display = 'block';
    tf.appendChild(el('span', '', 'Fuente del editor'));
    tf.appendChild(el('small', '', 'Se aplica al editor y a la vista de lectura. Para usar otra fuente instalada en tu equipo, elige «Otra» y escribe su nombre.'));
    const selF = el('select', 'settings-select');
    for (const [id, nombre] of FUENTES) { const o = el('option', '', nombre); o.value = id; selF.appendChild(o); }
    const oOtra = el('option', '', 'Otra…'); oOtra.value = '__otra'; selF.appendChild(oOtra);
    const actual = settings.get('fuenteEditor', 'sistema');
    const esLista = FUENTES.some((f) => f[0] === actual);
    selF.value = esLista ? actual : '__otra';
    const otra = el('input', 'settings-search');
    otra.placeholder = 'Nombre de la fuente (p. ej. Cascadia Code)';
    otra.style.cssText = 'margin:6px 0 0;max-width:18.5rem;';
    otra.value = esLista ? '' : actual;
    otra.hidden = esLista;
    selF.addEventListener('change', () => {
      otra.hidden = selF.value !== '__otra';
      if (selF.value === '__otra') { otra.focus(); if (otra.value.trim()) app.setFuente(otra.value.trim()); }
      else app.setFuente(selF.value);
    });
    otra.addEventListener('input', () => { if (otra.value.trim()) app.setFuente(otra.value.trim()); });
    tf.appendChild(otra);
    filaFuente.append(tf, selF);
    lista2.appendChild(filaFuente);
    const filaTam = el('div', 'settings-row');
    const tt = el('div', 'settings-row-main');
    tt.style.display = 'block';
    tt.appendChild(el('span', '', 'Tamaño de letra'));
    const hk2 = [app.commands.hotkeys('letra-mayor')[0], app.commands.hotkeys('letra-menor')[0]].filter(Boolean);
    tt.appendChild(el('small', '', `Entre ${TAMANO_MIN} y ${TAMANO_MAX} px. También hay comandos «Aumentar / Reducir el tamaño de letra» en la paleta${hk2.length ? ` (${hk2.map(showHotkey).join(', ')})` : ''}.`));
    const ctl = el('div', 'size-ctl');
    const menos = el('button', 'btn small', '−');
    const num = el('input'); num.type = 'number'; num.min = TAMANO_MIN; num.max = TAMANO_MAX; num.value = app.tamano; num.className = 'size-input';
    const mas = el('button', 'btn small', '+');
    menos.addEventListener('click', () => { num.value = app.setTamano(app.tamano - 1); });
    mas.addEventListener('click', () => { num.value = app.setTamano(app.tamano + 1); });
    num.addEventListener('change', () => { num.value = app.setTamano(Number(num.value) || app.tamano); });
    ctl.append(menos, num, mas, el('span', 'size-unit', 'px'));
    filaTam.append(tt, ctl);
    lista2.appendChild(filaTam);
    const muestra = el('div', 'font-sample', 'Así se verá tu texto: áéíóú ñ ¿qué tal? 0123 {}[]<>');
    lista2.appendChild(muestra);
    const filaNum = el('label', 'settings-row setting-check');
    const check3 = el('input');
    check3.type = 'checkbox';
    check3.checked = app.numeros;
    check3.addEventListener('change', () => app.setNumeros(check3.checked));
    const texto3 = el('div', 'settings-row-main');
    texto3.style.display = 'block';
    texto3.appendChild(el('span', '', 'Números de línea'));
    texto3.appendChild(el('small', '', 'Toca un número para seleccionar la línea; arrastra por los números para seleccionar varias.'));
    filaNum.append(check3, texto3);
    lista2.appendChild(filaNum);
    // Posición del texto y cursor
    const cambiar = () => { aplicarApariencia(); for (const g of app.groups()) g.editor.view.requestMeasure(); };
    const filaSel = (titulo, ayuda, opciones, clave, defecto) => {
      const fila = el('div', 'settings-row');
      const t = el('div', 'settings-row-main'); t.style.display = 'block';
      t.appendChild(el('span', '', titulo)); if (ayuda) t.appendChild(el('small', '', ayuda));
      const sel = el('select', 'settings-select');
      for (const [id, nombre] of opciones) { const o = el('option', '', nombre); o.value = id; sel.appendChild(o); }
      sel.value = settings.get(clave, defecto);
      sel.addEventListener('change', () => { settings.set(clave, sel.value); cambiar(); });
      fila.append(t, sel);
      return fila;
    };
    // Sangría, guías de las listas y nivel de los encabezados
    const filaSang = el('div', 'settings-row');
    const tSang = el('div', 'settings-row-main'); tSang.style.display = 'block';
    tSang.append(el('span', '', 'Tabulador'), el('small', '', 'Lo que mete la tecla Tab. En las listas se ajusta para que el subnivel siga siendo lista (bajo «1. » hacen falta 3 espacios); Mayús+Tab lo devuelve al nivel de su padre.'));
    const selSang = el('select', 'settings-select');
    for (const [id, nombre] of SANGRIAS) { const o = el('option', '', nombre); o.value = id; selSang.appendChild(o); }
    selSang.value = modoSangria();
    selSang.addEventListener('change', () => app.setSangria(selSang.value));
    filaSang.append(tSang, selSang);
    lista2.appendChild(filaSang);
    const filaGuias = el('label', 'settings-row setting-check');
    const chGuias = el('input'); chGuias.type = 'checkbox'; chGuias.checked = guiasActivas();
    chGuias.addEventListener('change', () => app.setGuias(chGuias.checked));
    const tGuias = el('div', 'settings-row-main'); tGuias.style.display = 'block';
    tGuias.append(el('span', '', 'Líneas verticales en las listas'), el('small', '', 'Una línea por nivel, como en Dynalist o Workflowy. Se resalta la rama donde está el cursor (en la lectura, la que tiene el ratón encima).'));
    filaGuias.append(chGuias, tGuias);
    lista2.appendChild(filaGuias);
    const filaRenum = el('label', 'settings-row setting-check');
    const chRenum = el('input'); chRenum.type = 'checkbox'; chRenum.checked = settings.get('renumerarListas', true) !== false;
    chRenum.addEventListener('change', () => settings.set('renumerarListas', chRenum.checked));
    const tRenum = el('div', 'settings-row-main'); tRenum.style.display = 'block';
    tRenum.append(el('span', '', 'Renumerar las listas numeradas'), el('small', '', 'Al mover, borrar, pegar o sangrar elementos, los números se recolocan solos (cada nivel por separado).'));
    filaRenum.append(chRenum, tRenum);
    lista2.appendChild(filaRenum);
    const filaTit = el('label', 'settings-row setting-check');
    const chTit = el('input'); chTit.type = 'checkbox'; chTit.checked = settings.get('tituloEnNota', true) !== false;
    chTit.addEventListener('change', () => app.setTituloEnNota(chTit.checked));
    const tTit = el('div', 'settings-row-main'); tTit.style.display = 'block';
    tTit.append(el('span', '', 'Nombre del archivo como título de la nota'), el('small', '', 'Se ve arriba de la nota y no forma parte del texto. Si lo cambias, el archivo se renombra.'));
    filaTit.append(chTit, tTit);
    lista2.appendChild(filaTit);
    lista2.appendChild(filaSel('Nivel de los encabezados', 'Muestra H1, H2… junto a cada título, en el editor y en la lectura.', NIVELES_H, 'nivelEncabezado', 'no'));
    lista2.appendChild(filaSel('Posición del texto', 'Dónde se coloca el texto en el editor y en la lectura.', ANCHOS, 'anchoTexto', 'izquierda'));
    lista2.appendChild(filaSel('Forma del cursor', 'Barra fina o bloque (cubre el carácter, como en Obsidian con Vim).', FORMAS, 'cursorForma', 'barra'));
    const filaPar = el('label', 'settings-row setting-check');
    const chPar = el('input'); chPar.type = 'checkbox'; chPar.checked = settings.get('cursorParpadeo', true);
    chPar.addEventListener('change', () => { settings.set('cursorParpadeo', chPar.checked); cambiar(); });
    const tPar = el('div', 'settings-row-main'); tPar.style.display = 'block';
    tPar.appendChild(el('span', '', 'Cursor parpadeante'));
    filaPar.append(chPar, tPar);
    lista2.appendChild(filaPar);
    const filaCol = el('div', 'settings-row');
    const tCol = el('div', 'settings-row-main'); tCol.style.display = 'block';
    tCol.appendChild(el('span', '', 'Color del cursor'));
    tCol.appendChild(el('small', '', 'Elige uno de la lista o uno propio.'));
    const ctlCol = el('div', 'size-ctl');
    const selCol = el('select', 'settings-select');
    for (const [id, nombre] of COLORES_CURSOR) { const o = el('option', '', nombre); o.value = id; selCol.appendChild(o); }
    const oProp = el('option', '', 'Otro…'); oProp.value = '__otro'; selCol.appendChild(oProp);
    const actualCol = settings.get('cursorColor', '');
    const enLista = COLORES_CURSOR.some((c) => c[0] === actualCol);
    selCol.value = enLista ? actualCol : '__otro';
    const pick = el('input'); pick.type = 'color'; pick.value = /^#[0-9a-f]{6}$/i.test(actualCol) ? actualCol : '#2fd4a0';
    pick.hidden = enLista; pick.style.cssText = 'width:2.7rem;height:2.15rem;padding:0;border:1px solid var(--border);border-radius:0.43rem;background:none;';
    selCol.addEventListener('change', () => {
      pick.hidden = selCol.value !== '__otro';
      settings.set('cursorColor', selCol.value === '__otro' ? pick.value : selCol.value); cambiar();
    });
    pick.addEventListener('input', () => { settings.set('cursorColor', pick.value); cambiar(); });
    ctlCol.append(selCol, pick);
    filaCol.append(tCol, ctlCol);
    lista2.appendChild(filaCol);
    cuerpo.replaceChildren(cont);
  }

  ir(seccion);
}
