// Teclado para los menús desplegables (contextuales, de tabla, de la barra de ubicación…).
// Mientras el menú está abierto: ↑/↓ recorren las opciones (la primera pulsación entra en el menú), Inicio/Fin,
// una letra salta a la siguiente opción que empieza por ella, Esc cierra y devuelve el foco, Tab cierra.
// Al moverse, la opción elegida siempre se desplaza a la vista (también la primera que estaba oculta).
// Devuelve la función que quita las escuchas (llamarla al cerrar el menú por cualquier otro camino).
export function menuTeclado(menu, { cerrar }) {
  const previo = document.activeElement;
  const opciones = () => [...menu.querySelectorAll('button:not([disabled])')];
  const ir = (b) => { if (!b) return; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); };
  const tecla = (e) => {
    if (!menu.isConnected) { quitar(); return; }
    const bs = opciones();
    const i = bs.indexOf(document.activeElement);
    let destino = null;
    if (e.key === 'ArrowDown') destino = bs[i < 0 ? 0 : (i + 1) % bs.length];
    else if (e.key === 'ArrowUp') destino = bs[i < 0 ? bs.length - 1 : (i - 1 + bs.length) % bs.length];
    else if (e.key === 'Home' && i >= 0) destino = bs[0];
    else if (e.key === 'End' && i >= 0) destino = bs[bs.length - 1];
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); quitar(); cerrar(); if (previo?.isConnected) previo.focus({ preventScroll: true }); return; }
    else if (e.key === 'Tab') { quitar(); cerrar(); return; }
    else if (i >= 0 && e.key?.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') {
      const l = e.key.toLocaleLowerCase('es');
      const orden = [...bs.slice(i + 1), ...bs.slice(0, i + 1)];
      destino = orden.find((b) => b.textContent.trim().replace(/^[^\p{L}\p{N}]+/u, '').toLocaleLowerCase('es').startsWith(l));
      if (!destino) return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    ir(destino);
  };
  const quitar = () => document.removeEventListener('keydown', tecla, true);
  document.addEventListener('keydown', tecla, true);
  return quitar;
}
