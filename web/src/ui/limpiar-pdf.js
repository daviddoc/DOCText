// Vista previa de «Limpiar texto (PDF)»: el resultado, el original para comparar, las uniones dudosas con casilla
// y la opción de quitar números de página. Devuelve el texto limpio o null si se cancela.
import { limpiarPDF } from '../core/texto.js';

export function dialogoLimpiar(original) {
  return new Promise((ok) => {
    const fondo = document.createElement('div');
    fondo.className = 'modal-bg';
    fondo.innerHTML = `<div class="modal dialog limpiar" role="dialog" aria-modal="true" aria-labelledby="lp-t">
      <div class="dialog-title" id="lp-t">Limpiar texto copiado de un PDF</div>
      <div class="lp-opc"><label><input type="checkbox" class="lp-pag" checked> Quitar números de página sueltos</label>
        <label><input type="checkbox" class="lp-ver"> Ver el original</label></div>
      <div class="lp-dudas" hidden><p class="lp-ayuda">Estas palabras partidas también podrían llevar guion. Marcado: se unen sin guion.</p><div class="lp-lista"></div></div>
      <pre class="lp-res" tabindex="0"></pre>
      <div class="dialog-buttons"><button class="btn" data-a="no">Cancelar</button><button class="btn primary" data-a="si">Aplicar</button></div>
    </div>`;
    const $ = (s) => fondo.querySelector(s);
    const decisiones = {};
    let actual = '';
    const pintar = () => {
      const r = limpiarPDF(original, { quitarPaginas: $('.lp-pag').checked, decisiones });
      actual = r.texto;
      $('.lp-res').textContent = $('.lp-ver').checked ? original : r.texto;
      $('.lp-res').classList.toggle('lp-orig', $('.lp-ver').checked);
      const lista = $('.lp-lista');
      $('.lp-dudas').hidden = !r.dudas.length;
      lista.replaceChildren(...r.dudas.map((d) => {
        const l = document.createElement('label');
        l.innerHTML = '<input type="checkbox"> <span></span>';
        const c = l.querySelector('input');
        c.checked = d.unir;
        l.querySelector('span').textContent = `${d.sinGuion}   (o «${d.conGuion}»)`;
        c.addEventListener('change', () => { decisiones[d.id] = c.checked; pintar(); });
        return l;
      }));
    };
    $('.lp-pag').addEventListener('change', pintar);
    $('.lp-ver').addEventListener('change', pintar);
    const cerrar = (r) => { document.removeEventListener('keydown', tecla, true); fondo.remove(); ok(r); };
    const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(null); } };
    document.addEventListener('keydown', tecla, true);
    $('[data-a=no]').onclick = () => cerrar(null);
    $('[data-a=si]').onclick = () => cerrar(actual);
    pintar();
    document.body.appendChild(fondo);
    $('[data-a=si]').focus();
  });
}
