// Ventanas del historial de versiones y del comparador. El comparador marca las líneas distintas y, dentro de cada
// línea cambiada, las palabras: rojo lo que solo está en la versión antigua (izquierda), verde lo que hay en la otra.
import { diferencias, resumen } from './conflicto.js';
import { contarPalabras } from '../core/historial.js';
import { confirmBox, notice } from './dialog.js';
import { stem } from '../core/paths.js';

const tokens = (s) => s.match(/[\p{L}\p{N}]+|\s+|[^\s\p{L}\p{N}]/gu) || [];
// Diferencias por palabras entre dos líneas: [{ t: ' ' | '-' | '+', s }].
function porPalabras(a, b) {
  const A = tokens(a), B = tokens(b);
  if (A.length * B.length > 250000) return [{ t: '-', s: a }, { t: '+', s: b }];
  const n = A.length, m = B.length;
  const T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  const push = (t, s) => { const u = out[out.length - 1]; if (u && u.t === t) u.s += s; else out.push({ t, s }); };
  while (i < n && j < m) {
    if (A[i] === B[j]) { push(' ', A[i]); i++; j++; }
    else if (T[i + 1][j] >= T[i][j + 1]) push('-', A[i++]);
    else push('+', B[j++]);
  }
  while (i < n) push('-', A[i++]);
  while (j < m) push('+', B[j++]);
  return out;
}

// Pinta en `cont` la comparación de `a` (antes) con `b` (después). Devuelve cuántas líneas cambian.
export function pintarDiferencias(cont, a, b) {
  cont.replaceChildren();
  const dif = diferencias(String(a).replace(/\r\n?/g, '\n'), String(b).replace(/\r\n?/g, '\n'));
  const cambios = dif.filter((d) => d.t !== ' ').length;
  if (!cambios) { const d = document.createElement('div'); d.className = 'cf-l cf-omit'; d.textContent = 'Son iguales.'; cont.appendChild(d); return 0; }
  // Empareja bloques «- … + …» para marcar las palabras.
  const pares = new Map();
  for (let i = 0; i < dif.length;) {
    if (dif[i].t !== '-') { i++; continue; }
    let j = i; while (j < dif.length && dif[j].t === '-') j++;
    let k = j; while (k < dif.length && dif[k].t === '+') k++;
    for (let x = 0; x < Math.min(j - i, k - j); x++) { pares.set(dif[i + x], dif[j + x]); pares.set(dif[j + x], dif[i + x]); }
    i = k;
  }
  const filas = resumen(dif);
  for (const f of filas.slice(0, 600)) {
    const d = document.createElement('div');
    d.className = `cf-l cf-${f.t === '+' ? 'mas' : f.t === '-' ? 'menos' : f.t === '…' ? 'omit' : 'igual'}`;
    if (f.t === '…') { d.textContent = `… ${f.l}`; cont.appendChild(d); continue; }
    const otra = pares.get(f);
    d.append(document.createTextNode(`${f.t === ' ' ? ' ' : f.t} `));
    if (otra && (f.t === '-' || f.t === '+')) {
      const partes = f.t === '-' ? porPalabras(f.l, otra.l) : porPalabras(otra.l, f.l);
      for (const p of partes) {
        if (p.t === ' ') d.append(document.createTextNode(p.s));
        else if (p.t === f.t) { const e = document.createElement(f.t === '-' ? 'del' : 'ins'); e.textContent = p.s; d.append(e); }
      }
    } else d.append(document.createTextNode(f.l));
    cont.appendChild(d);
  }
  if (filas.length > 600) { const d = document.createElement('div'); d.className = 'cf-l cf-omit'; d.textContent = `… y ${filas.length - 600} líneas más`; cont.appendChild(d); }
  return cambios;
}

const fechaHora = (t) => new Date(t).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function ventana(clase, html) {
  const fondo = document.createElement('div');
  fondo.className = 'modal-bg';
  fondo.innerHTML = `<div class="modal dialog ${clase}" role="dialog" aria-modal="true">${html}</div>`;
  const cerrar = () => { document.removeEventListener('keydown', tecla, true); fondo.remove(); };
  const tecla = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal-bg')].at(-1) === fondo) { e.preventDefault(); e.stopPropagation(); cerrar(); } };
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(fondo);
  return { fondo, cerrar, $: (s) => fondo.querySelector(s) };
}

// Historial de una nota (también de una nota borrada: «Restaurar» la vuelve a crear).
export async function abrirHistorial(app, path) {
  const h = app.historial;
  if (h.modo() === 'desactivado') { notice('El historial está desactivado (Ajustes → Notas → Historial de versiones)', 4000); return; }
  const versiones = await h.lista(path);
  const actual = async () => (app.vault.editable(path) ? app.textoActual(path) : '');
  const w = ventana('historial', `
    <div class="dialog-title"></div>
    <div class="hi-cuerpo">
      <div class="hi-lista" role="listbox" aria-label="Versiones"></div>
      <div class="hi-ver"><p class="hi-leyenda">Rojo: lo que tenía esa versión y ya no está. Verde: lo que hay ahora.</p><div class="conflicto-dif hi-dif" tabindex="0"></div></div>
    </div>
    <div class="dialog-buttons"><button class="btn" data-a="cerrar">Cerrar</button><button class="btn" data-a="copiar" disabled>Copiar esta versión</button><button class="btn primary" data-a="restaurar" disabled>Restaurar esta versión</button></div>`);
  w.$('.dialog-title').textContent = `Historial de «${stem(path)}»`;
  const lista = w.$('.hi-lista');
  let elegida = null, textoElegida = '';
  if (!versiones.length) {
    lista.innerHTML = '<p class="hi-vacio">Todavía no hay versiones guardadas de esta nota. Se guardan al editar (como mucho una cada 10 minutos) y antes de los cambios grandes.</p>';
  }
  const ahora = await actual();
  const pAhora = contarPalabras(ahora);
  const elegir = async (m, boton) => {
    lista.querySelectorAll('.hi-v').forEach((b) => { b.classList.toggle('on', b === boton); b.setAttribute('aria-selected', String(b === boton)); });
    elegida = m;
    textoElegida = await h.leer(m);
    pintarDiferencias(w.$('.hi-dif'), textoElegida, await actual());
    w.$('[data-a=copiar]').disabled = false;
    w.$('[data-a=restaurar]').disabled = false;
  };
  versiones.forEach((m, i) => {
    const b = document.createElement('button');
    b.className = 'hi-v';
    b.setAttribute('role', 'option');
    const dif = pAhora - m.palabras;
    b.innerHTML = '<b></b><span></span><small></small>';
    b.children[0].textContent = fechaHora(m.t);
    b.children[1].textContent = m.motivo;
    b.children[2].textContent = dif === 0 ? 'mismas palabras que ahora' : `${Math.abs(dif)} palabra${Math.abs(dif) === 1 ? '' : 's'} ${dif > 0 ? 'menos' : 'más'} que ahora`;
    b.addEventListener('click', () => elegir(m, b));
    b.addEventListener('keydown', (e) => {
      const bs = [...lista.querySelectorAll('.hi-v')], k = bs.indexOf(b);
      const d = e.key === 'ArrowDown' ? bs[k + 1] : e.key === 'ArrowUp' ? bs[k - 1] : e.key === 'Home' ? bs[0] : e.key === 'End' ? bs[bs.length - 1] : null;
      if (d) { e.preventDefault(); d.focus(); d.scrollIntoView({ block: 'nearest' }); d.click(); }
    });
    lista.appendChild(b);
    if (i === 0) setTimeout(() => { b.focus(); b.click(); }, 0);
  });
  w.$('[data-a=cerrar]').onclick = w.cerrar;
  w.$('[data-a=copiar]').onclick = async () => { try { await navigator.clipboard.writeText(textoElegida); notice('Versión copiada', 1500); } catch { notice('El navegador no deja copiar: selecciona el texto en la comparación', 3500); } };
  w.$('[data-a=restaurar]').onclick = async () => {
    if (!elegida) return;
    if (!(await confirmBox(`¿Restaurar la versión del ${fechaHora(elegida.t)}? Lo que hay ahora se guarda antes en el historial, así que podrás volver.`, { aceptar: 'Restaurar' }))) return;
    await app.restaurarVersion(path, textoElegida);
    w.cerrar();
  };
}

// Compara dos textos (otra nota, el portapapeles…), solo para mirar.
export function dialogoComparar({ titulo, a, b, nombreA, nombreB }) {
  const w = ventana('historial comparar', `
    <div class="dialog-title"></div>
    <p class="hi-leyenda"></p>
    <div class="conflicto-dif hi-dif" tabindex="0"></div>
    <div class="dialog-buttons"><button class="btn primary" data-a="cerrar">Cerrar</button></div>`);
  w.$('.dialog-title').textContent = titulo;
  w.$('.hi-leyenda').textContent = `Rojo: solo en «${nombreA}». Verde: solo en «${nombreB}».`;
  const n = pintarDiferencias(w.$('.hi-dif'), a, b);
  if (n) w.$('.hi-leyenda').textContent += ` ${n} línea${n === 1 ? '' : 's'} distinta${n === 1 ? '' : 's'}.`;
  w.$('[data-a=cerrar]').onclick = w.cerrar;
  w.$('[data-a=cerrar]').focus();
}
