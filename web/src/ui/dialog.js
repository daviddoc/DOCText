// Diálogos propios (no se usan prompt/confirm del navegador: no funcionan igual en todos los WebView).

function crearModal(html) {
  const fondo = document.createElement('div');
  fondo.className = 'modal-bg';
  fondo.innerHTML = `<div class="modal dialog" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(fondo);
  return fondo;
}

export function promptText(titulo, valor = '', { seleccionarHasta } = {}) {
  return new Promise((ok) => {
    const fondo = crearModal(`
      <div class="dialog-title"></div>
      <input class="dialog-input" type="text" spellcheck="false">
      <div class="dialog-buttons"><button class="btn" data-a="no">Cancelar</button><button class="btn primary" data-a="si">Aceptar</button></div>`);
    fondo.querySelector('.dialog-title').textContent = titulo;
    const input = fondo.querySelector('input');
    input.value = valor;
    const cerrar = (res) => { fondo.remove(); ok(res); };
    fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(null); });
    fondo.querySelector('[data-a="no"]').onclick = () => cerrar(null);
    fondo.querySelector('[data-a="si"]').onclick = () => cerrar(input.value.trim() || null);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); cerrar(input.value.trim() || null); }
      if (e.key === 'Escape') { e.preventDefault(); cerrar(null); }
    });
    input.focus();
    input.setSelectionRange(0, seleccionarHasta ?? valor.length);
  });
}

// `sinEnter`: Enter no confirma y el foco empieza en «Cancelar» (para diálogos que pueden salir mientras se escribe).
export function confirmBox(texto, { aceptar = 'Aceptar', peligro = false, sinEnter = false } = {}) {
  return new Promise((ok) => {
    const fondo = crearModal(`
      <div class="dialog-title"></div>
      <div class="dialog-buttons"><button class="btn" data-a="no">Cancelar</button><button class="btn ${peligro ? 'danger' : 'primary'}" data-a="si"></button></div>`);
    fondo.querySelector('.dialog-title').textContent = texto;
    const si = fondo.querySelector('[data-a="si"]');
    si.textContent = aceptar;
    const cerrar = (res) => { fondo.remove(); document.removeEventListener('keydown', tecla, true); ok(res); };
    const tecla = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); cerrar(false); }
      if (e.key === 'Enter') { e.preventDefault(); if (!sinEnter) cerrar(true); }
    };
    document.addEventListener('keydown', tecla, true);
    fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(false); });
    fondo.querySelector('[data-a="no"]').onclick = () => cerrar(false);
    si.onclick = () => cerrar(true);
    (sinEnter ? fondo.querySelector('[data-a="no"]') : si).focus();
  });
}

let avisoTimer;
export function notice(texto, ms = 2500, accion = null) {
  let el = document.querySelector('.notice');
  if (!el) { el = document.createElement('div'); el.className = 'notice'; document.body.appendChild(el); }
  el.textContent = texto;
  // Aviso con un botón (por ejemplo «Limpiar»): al pulsarlo se cierra y se ejecuta.
  el.classList.toggle('con-accion', !!accion);
  if (accion) {
    const b = document.createElement('button');
    b.className = 'notice-accion';
    b.textContent = accion.texto;
    b.addEventListener('mousedown', (e) => e.preventDefault()); // que el editor no pierda el foco
    b.addEventListener('click', () => { el.classList.remove('show'); accion.run(); });
    el.appendChild(b);
  }
  el.classList.add('show');
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => el.classList.remove('show'), ms);
}
