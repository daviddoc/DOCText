// Actualizaciones (el mismo sistema que DOClipboard). Cada versión se publica en su propia release de GitHub, con
// notas. En escritorio (Tauri) y en Android la app pregunta por la última al abrirse, y al volver a ella si hace rato
// que no mira; si es posterior a la instalada, lo avisa en la barra de abajo. Las comprobaciones (versión, manifiesto,
// tamaño, SHA-256) las hace la parte nativa. Nunca se actualiza sin pedirlo: en escritorio descarga, comprueba y se
// reinicia; en Android descarga el APK, lo comprueba y abre el instalador. En el navegador no hay nada que actualizar.
import { settings } from '../core/settings.js';
import { confirmBox, notice } from './dialog.js';

const tauri = () => window.__TAURI__?.core?.invoke ? window.__TAURI__ : null;
const android = () => (typeof window.MarkDocsAndroid?.actualizacionComprobar === 'function' ? window.MarkDocsAndroid : null);
const cadaMs = () => (android() ? 5 : 6 * 60) * 60 * 1000;

export const disponible = () => !!(tauri() || android());
export const esAndroid = () => !!android();
export const textoBoton = () => (android() ? 'Descargar' : 'Actualizar y reiniciar');

// Estado compartido con los ajustes. info: { version, completa, local }; nueva: { version, fecha, tamano, notas… }
export const estado = { info: null, nueva: null, mensaje: '', ocupado: false, ultima: 0 };
const oyentes = new Set();
export const alCambiar = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const avisar = () => { for (const fn of oyentes) { try { fn(estado); } catch { /* */ } } };

export async function cargarInfo() {
  if (estado.info) return estado.info;
  try {
    estado.info = tauri() ? await tauri().core.invoke('actualizacion_info') : JSON.parse(android().actualizacionInfo()).datos;
    avisar();
  } catch { /* sin datos de la versión */ }
  return estado.info;
}

// Android responde por window.markdocsActualizacion(versión nueva | null, error | null).
let esperaAndroid = null;
window.markdocsActualizacion = (nueva, error) => { const r = esperaAndroid; esperaAndroid = null; r?.({ nueva, error }); };
window.markdocsActualizacionAvance = (texto, fallo) => {
  estado.mensaje = texto;
  estado.ocupado = !fallo && /^(Descargando|Comprobando)/.test(texto);
  if (!estado.ocupado) notice(texto, 6000);
  avisar();
};

let enCurso = null;
// Mira si hay una versión nueva. `manual`: también dice si no la hay o qué ha fallado.
export async function comprobar(manual = false) {
  if (!disponible() || estado.ocupado) return estado;
  if (manual) { estado.mensaje = 'Buscando…'; avisar(); }
  estado.ultima = Date.now();
  const info = await cargarInfo();
  enCurso ||= (async () => {
    if (tauri()) {
      try { return { nueva: await tauri().core.invoke('actualizacion_comprobar') }; } catch (err) { return { error: String(err?.message || err) }; }
    }
    return new Promise((res) => {
      esperaAndroid = res;
      android().actualizacionComprobar();
      setTimeout(() => { if (esperaAndroid === res) { esperaAndroid = null; res({ error: 'GitHub no responde' }); } }, 40000);
    });
  })().finally(() => { enCurso = null; });
  const r = await enCurso;
  if (estado.ocupado) return estado; // mientras tanto se ha empezado a actualizar
  if (!r.error) estado.nueva = r.nueva || null;
  if (manual) {
    estado.mensaje = r.error ? `No se pudo comprobar: ${r.error}.`
      : r.nueva ? '' : info?.local ? 'Es una compilación local: no se actualiza.' : `Tienes la última versión (${info?.version}).`;
  }
  avisar();
  return estado;
}

// Actualiza: guarda antes las notas pendientes. En escritorio la app se cierra y se abre la nueva.
export async function actualizar(app) {
  const n = estado.nueva;
  if (!n || estado.ocupado) return;
  const ok = await confirmBox(`¿Actualizar DOCText a la versión ${n.version}? (Tienes la ${estado.info?.version}.) Primero se guardan las notas; después se descarga, se comprueba y ${tauri()
    ? 'DOCText se reinicia.' : 'se abre el instalador de Android.'}`, { aceptar: textoBoton() });
  if (!ok || estado.ocupado) return;
  if (app?.flushAll && !(await app.confirmarPerdida(await app.flushAll(), 'Actualizar'))) return;
  estado.ocupado = true;
  estado.mensaje = `Descargando la versión ${n.version}…`;
  avisar();
  const t = tauri();
  if (!t) { android().actualizacionDescargar(); return; } // el resto lo cuenta markdocsActualizacionAvance
  let quitar = null;
  try { quitar = await t.event?.listen?.('actualizacion-avance', (e) => { estado.mensaje = String(e.payload); avisar(); }); } catch { /* sin avance */ }
  try {
    await t.core.invoke('actualizacion_instalar'); // si va bien, la app se cierra aquí
  } catch (err) {
    estado.ocupado = false;
    estado.mensaje = `No se pudo actualizar: ${err?.message || err}`;
    notice(estado.mensaje, 10000, { texto: 'Abrir la página de la versión', run: verVersiones });
    avisar();
  } finally { quitar?.(); }
}

// La página de la versión nueva o, si no la hay, la lista de versiones (en el navegador del sistema).
export function verVersiones() {
  if (tauri()) tauri().core.invoke('actualizacion_pagina').catch((err) => notice(String(err?.message || err), 5000));
  else android()?.actualizacionPagina();
}

// Aviso en la barra de abajo y comprobación al abrir (salvo que se haya desactivado) y al volver a la app.
export function montarActualizaciones(app, caja) {
  if (!disponible()) return;
  const texto = document.createElement('span');
  const boton = document.createElement('button');
  caja.append(texto, boton);
  boton.addEventListener('click', () => actualizar(app));
  alCambiar(() => {
    const n = estado.nueva;
    caja.hidden = !n && !estado.ocupado;
    texto.textContent = estado.ocupado ? estado.mensaje : n ? `Versión ${n.version} disponible` : '';
    boton.hidden = estado.ocupado;
    boton.textContent = textoBoton();
  });
  let avisada = '';
  alCambiar(() => {
    const n = estado.nueva;
    if (n && avisada !== n.version) {
      avisada = n.version;
      notice(`Versión ${n.version} disponible`, 8000, { texto: textoBoton(), run: () => actualizar(app) });
    }
  });
  const automatico = () => settings.get('buscarActualizaciones', true);
  if (automatico()) setTimeout(() => comprobar(false), 5000);
  const quizas = () => { if (automatico() && estado.ultima && !estado.ocupado && Date.now() - estado.ultima > cadaMs()) comprobar(false); };
  window.addEventListener('focus', quizas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) quizas(); });
}
