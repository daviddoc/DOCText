// Avisos abajo, con una acción opcional (Deshacer). Uno cada vez: el nuevo sustituye al anterior.
let caja = null, timer = null;
export function toast(texto, accion = null, ms = 6000) {
  if (!caja) { caja = document.createElement('div'); caja.className = 'ag-toast'; caja.setAttribute('role', 'status'); document.body.appendChild(caja); }
  clearTimeout(timer);
  caja.replaceChildren();
  const t = document.createElement('span');
  t.textContent = texto;
  caja.appendChild(t);
  if (accion) {
    const b = document.createElement('button');
    b.textContent = accion.label;
    b.onclick = () => { cerrar(); accion.fn(); };
    caja.appendChild(b);
  }
  caja.classList.add('ver');
  timer = setTimeout(cerrar, ms);
}
export function cerrar() { clearTimeout(timer); caja?.classList.remove('ver'); }
export function quitarToast() { cerrar(); caja?.remove(); caja = null; }
