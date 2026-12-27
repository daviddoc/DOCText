// Diálogo para cuando una nota abierta ha cambiado fuera del programa (OneDrive, otro dispositivo u otro editor)
// mientras aquí también tiene cambios sin guardar. Enseña las diferencias línea a línea y deja elegir.

// Diferencias entre dos textos por líneas: [{ t: ' ' | '+' | '-', l: línea }]. '-' = solo en la versión de aquí,
// '+' = solo en la del disco. Recorta lo común al principio y al final y compara el resto con LCS; si es enorme, lo da por entero.
export function diferencias(mio, disco) {
  const a = mio.split('\n'), b = disco.split('\n');
  let ini = 0;
  while (ini < a.length && ini < b.length && a[ini] === b[ini]) ini++;
  let fin = 0;
  while (fin < a.length - ini && fin < b.length - ini && a[a.length - 1 - fin] === b[b.length - 1 - fin]) fin++;
  const A = a.slice(ini, a.length - fin), B = b.slice(ini, b.length - fin);
  const out = a.slice(0, ini).map((l) => ({ t: ' ', l }));
  if (A.length * B.length > 4e6) {
    A.forEach((l) => out.push({ t: '-', l }));
    B.forEach((l) => out.push({ t: '+', l }));
  } else {
    const n = A.length, m = B.length;
    const tabla = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) tabla[i][j] = A[i] === B[j] ? tabla[i + 1][j + 1] + 1 : Math.max(tabla[i + 1][j], tabla[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { out.push({ t: ' ', l: A[i] }); i++; j++; }
      else if (tabla[i + 1][j] >= tabla[i][j + 1]) out.push({ t: '-', l: A[i++] });
      else out.push({ t: '+', l: B[j++] });
    }
    while (i < n) out.push({ t: '-', l: A[i++] });
    while (j < m) out.push({ t: '+', l: B[j++] });
  }
  a.slice(a.length - fin).forEach((l) => out.push({ t: ' ', l }));
  return out;
}

// Solo las líneas distintas con 2 de contexto; lo demás se resume en «… N líneas iguales».
export function resumen(dif) {
  const CTX = 2;
  const cerca = new Array(dif.length).fill(false);
  dif.forEach((d, i) => { if (d.t !== ' ') for (let k = Math.max(0, i - CTX); k <= Math.min(dif.length - 1, i + CTX); k++) cerca[k] = true; });
  const out = [];
  let omitidas = 0;
  dif.forEach((d, i) => {
    if (cerca[i]) { if (omitidas) { out.push({ t: '…', l: `${omitidas} ${omitidas === 1 ? 'línea igual' : 'líneas iguales'}` }); omitidas = 0; } out.push(d); }
    else omitidas++;
  });
  if (omitidas) out.push({ t: '…', l: `${omitidas} ${omitidas === 1 ? 'línea igual' : 'líneas iguales'}` });
  return out;
}

// Devuelve 'mia' | 'disco' | 'copia' | 'luego'.
export function dialogoConflicto({ titulo, mio, disco }) {
  return new Promise((ok) => {
    const fondo = document.createElement('div');
    fondo.className = 'modal-bg';
    fondo.innerHTML = `<div class="modal dialog conflicto" role="dialog" aria-modal="true">
      <div class="dialog-title"></div>
      <p class="conflicto-txt">Esta nota ha cambiado fuera del programa y aquí también tienes cambios sin guardar. Para no perder nada, no se ha guardado todavía. Rojo: lo que hay aquí. Verde: lo que hay en el disco.</p>
      <div class="conflicto-dif" tabindex="0"></div>
      <div class="dialog-buttons conflicto-bt">
        <button class="btn" data-a="luego">Decidir luego</button>
        <button class="btn" data-a="copia">Guardar la mía como otra nota y cargar la del disco</button>
        <button class="btn" data-a="disco">Cargar la del disco</button>
        <button class="btn primary" data-a="mia">Quedarme con la mía</button>
      </div></div>`;
    fondo.querySelector('.dialog-title').textContent = `«${titulo}» ha cambiado fuera`;
    const cont = fondo.querySelector('.conflicto-dif');
    const filas = resumen(diferencias(mio.replace(/\r\n?/g, '\n'), disco.replace(/\r\n?/g, '\n')));
    for (const f of filas.slice(0, 400)) {
      const d = document.createElement('div');
      d.className = `cf-l cf-${f.t === '+' ? 'mas' : f.t === '-' ? 'menos' : f.t === '…' ? 'omit' : 'igual'}`;
      d.textContent = (f.t === '…' ? '' : `${f.t === ' ' ? ' ' : f.t} `) + (f.t === '…' ? `… ${f.l}` : f.l);
      cont.appendChild(d);
    }
    if (filas.length > 400) { const d = document.createElement('div'); d.className = 'cf-l cf-omit'; d.textContent = `… y ${filas.length - 400} líneas más`; cont.appendChild(d); }
    const cerrar = (r) => { document.removeEventListener('keydown', tecla, true); fondo.remove(); ok(r); };
    const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar('luego'); } };
    document.addEventListener('keydown', tecla, true);
    fondo.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => cerrar(b.dataset.a); });
    document.body.appendChild(fondo);
    fondo.querySelector('[data-a="luego"]').focus();
  });
}
