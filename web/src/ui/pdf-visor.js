// Visor de PDF propio (pdf.js): páginas en un lienzo con capa de texto seleccionable, zoom y ajuste al ancho.
// Sirve igual en cualquier navegador y en las apps: no depende del visor de PDF del navegador, que falla con
// páginas abiertas desde un archivo local (blob:null) o dentro de un iframe (Vivaldi lo bloquea).

// Funciones muy nuevas que usa pdf.js y que los navegadores algo antiguos (o Vivaldi, que va unas versiones
// por detrás de Chrome) aún no tienen. Se añaden en la página y en el «worker» antes de cargarlo.
function rellenar() {
  if (!Promise.withResolvers) Promise.withResolvers = function () { let res, rej; const promise = new this((a, b) => { res = a; rej = b; }); return { promise, resolve: res, reject: rej }; };
  if (!Promise.try) Promise.try = function (f, ...a) { return new this((res) => res(f(...a))); };
  for (const C of [Map, WeakMap]) {
    if (!C.prototype.getOrInsert) Object.defineProperty(C.prototype, 'getOrInsert', { configurable: true, writable: true, value(k, v) { if (!this.has(k)) this.set(k, v); return this.get(k); } });
    if (!C.prototype.getOrInsertComputed) Object.defineProperty(C.prototype, 'getOrInsertComputed', { configurable: true, writable: true, value(k, f) { if (!this.has(k)) this.set(k, f(k)); return this.get(k); } });
  }
}

// El lector trabaja en un «worker» aparte (no bloquea la página). Si el navegador no lo deja arrancar
// (pasa en algunos con páginas abiertas desde un archivo local), el lector funciona dentro de la propia página.
let carga = null;
let enPagina = false;

function probarWorker(url) {
  return new Promise((ok, no) => {
    let w;
    try { w = new Worker(url); } catch (e) { no(e); return; }
    const fin = (f, x) => { clearTimeout(reloj); w.terminate(); f(x); };
    const reloj = setTimeout(() => fin(no, new Error('el worker no arranca')), 5000);
    w.addEventListener('message', () => fin(ok), { once: true });
    w.addEventListener('error', (e) => fin(no, new Error(e.message || 'el worker no se puede cargar')));
  });
}

function cargarEnPagina(codigo) {
  if (globalThis.pdfjsWorker?.WorkerMessageHandler) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.textContent = codigo;
    document.head.appendChild(s);
    const inicio = Date.now();
    const mirar = () => {
      if (globalThis.pdfjsWorker?.WorkerMessageHandler) ok();
      else if (Date.now() - inicio > 10000) no(new Error('no se pudo cargar el lector de PDF'));
      else setTimeout(mirar, 50);
    };
    mirar();
  });
}

async function cargarPdfjs() {
  carga ??= (async () => {
    rellenar();
    const lib = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
    const fuente = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?raw')).default;
    // El lector va como script clásico (no módulo): Chrome y Vivaldi no dejan arrancar workers de tipo módulo
    // creados en una página abierta desde un archivo local.
    const clasico = fuente.replace(/import\.meta\.url/g, 'self.location.href').replace(/export\s*\{[^}]*\}\s*;?\s*$/, '');
    const codigo = `(${rellenar})();\n(function () {\n${clasico}\n})();\n`;
    if (!enPagina) {
      const url = URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }));
      try {
        await probarWorker(url);
        console.info('[folio] PDF: lector en un worker');
        return { lib, worker: new lib.PDFWorker({ port: new Worker(url) }), modo: 'worker' };
      } catch (err) {
        console.warn('[folio] PDF: el worker no arranca (', err.message, '); el lector funcionará dentro de la página');
        enPagina = true;
      }
    }
    await cargarEnPagina(codigo);
    console.info('[folio] PDF: lector dentro de la página');
    return { lib, worker: new lib.PDFWorker(), modo: 'pagina' };
  })();
  try { return await carga; } catch (e) { carga = null; throw e; }
}

// Abre el documento. Si el lector en worker no responde, se reintenta una vez dentro de la página.
async function abrirDocumento(bytes) {
  for (let intento = 0; intento < 2; intento++) {
    const { lib, worker, modo } = await cargarPdfjs();
    const tarea = lib.getDocument({ data: new Uint8Array(bytes).slice(), worker, isEvalSupported: false });
    let reloj;
    const limite = new Promise((_, no) => { reloj = setTimeout(() => no(Object.assign(new Error('el lector de PDF no responde en este navegador'), { tiempo: true })), modo === 'worker' ? 8000 : 20000); });
    try { return { lib, doc: await Promise.race([tarea.promise, limite]) }; }
    catch (err) {
      if (!err.tiempo || modo !== 'worker') throw err;
      console.warn('[folio] PDF: el worker no responde; se reintenta dentro de la página');
      tarea.destroy().catch(() => {});
      enPagina = true;
      carga = null;
    } finally { clearTimeout(reloj); }
  }
  throw new Error('el lector de PDF no responde en este navegador');
}

const el = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto) e.textContent = texto; return e; };

// Monta el visor en `cont`. `bytes`: Uint8Array/ArrayBuffer del PDF. Devuelve una función que lo desmonta.
export async function montarPdf(cont, bytes, { nombre = 'documento.pdf', compacto = false, alDescargar = null } = {}) {
  cont.classList.add('pdfv');
  cont.classList.toggle('compacto', compacto);
  cont.replaceChildren(el('div', 'pdfv-estado', 'Cargando PDF…'));
  let vivo = true;
  let doc = null;
  let obs = null;
  let ro = null;
  const limpiar = () => { vivo = false; obs?.disconnect(); ro?.disconnect(); try { doc?.destroy(); } catch { /* ya liberado */ } };
  try {
    const r = await abrirDocumento(bytes);
    doc = r.doc;
    if (!vivo) return limpiar;
  } catch (err) {
    cont.replaceChildren(el('div', 'pdfv-estado', `No se pudo abrir el PDF: ${err.message || err}`));
    return limpiar;
  }
  const total = doc.numPages;
  const primera = await doc.getPage(1);
  const base = primera.getViewport({ scale: 1 });

  const barra = el('div', 'pdfv-barra');
  const bMenos = el('button', 'btn small', '−'); bMenos.title = 'Alejar';
  const zoomTxt = el('span', 'pdfv-zoom');
  const bMas = el('button', 'btn small', '+'); bMas.title = 'Acercar';
  const bAjustar = el('button', 'btn small', 'Ajustar al ancho');
  const pagTxt = el('span', 'pdfv-pag');
  const bBajar = el('button', 'btn small', 'Descargar');
  barra.append(bMenos, zoomTxt, bMas, bAjustar, el('span', 'pdfv-sep'), pagTxt, bBajar);
  const rollo = el('div', 'pdfv-rollo');
  cont.replaceChildren(barra, rollo);

  let escala = 1;
  let ajustar = true;
  const paginas = [];
  const hechas = new Map(); // n → número de renderizado (para descartar los obsoletos)
  let generacion = 0;

  const calcularEscala = () => Math.max(0.3, Math.min(4, (rollo.clientWidth - 24) / base.width));

  const dimensionar = () => {
    zoomTxt.textContent = `${Math.round(escala * 100)} %`;
    for (const p of paginas) {
      p.div.style.width = `${Math.floor(base.width * escala)}px`;
      p.div.style.height = `${Math.floor(base.height * escala)}px`;
    }
  };

  async function pintar(n) {
    const p = paginas[n - 1];
    const gen = generacion;
    if (hechas.get(n) === gen) return;
    hechas.set(n, gen);
    try {
      const page = await doc.getPage(n);
      if (!vivo || gen !== generacion) return;
      const vp = page.getViewport({ scale: escala });
      p.div.style.width = `${Math.floor(vp.width)}px`;
      p.div.style.height = `${Math.floor(vp.height)}px`;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const lienzo = el('canvas');
      lienzo.width = Math.floor(vp.width * dpr); lienzo.height = Math.floor(vp.height * dpr);
      lienzo.style.width = `${Math.floor(vp.width)}px`; lienzo.style.height = `${Math.floor(vp.height)}px`;
      await page.render({ canvasContext: lienzo.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
      if (!vivo || gen !== generacion) return;
      const texto = el('div', 'textLayer');
      texto.style.setProperty('--scale-factor', String(escala));
      texto.style.setProperty('--total-scale-factor', String(escala));
      p.div.replaceChildren(lienzo, texto);
      try { await new lib.TextLayer({ textContentSource: page.streamTextContent(), container: texto, viewport: vp }).render(); } catch { /* sin capa de texto */ }
    } catch (err) {
      if (vivo && gen === generacion) p.div.textContent = `Página ${n}: ${err.message || err}`;
    }
  }

  const { lib } = await cargarPdfjs();
  for (let i = 1; i <= total; i++) { const div = el('div', 'pdfv-pagina'); div.dataset.n = String(i); paginas.push({ div }); rollo.appendChild(div); }
  obs = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) pintar(Number(e.target.dataset.n)); }, { root: rollo, rootMargin: '700px 0px' });
  paginas.forEach((p) => obs.observe(p.div));

  const aplicar = (nueva, esAjuste = false) => {
    ajustar = esAjuste;
    escala = Math.max(0.3, Math.min(4, nueva));
    generacion++; hechas.clear();
    paginas.forEach((p) => p.div.replaceChildren());
    dimensionar();
    // Se vuelven a pintar las que se ven.
    paginas.forEach((p) => { obs.unobserve(p.div); obs.observe(p.div); });
  };
  bMenos.onclick = () => aplicar(escala / 1.2);
  bMas.onclick = () => aplicar(escala * 1.2);
  bAjustar.onclick = () => aplicar(calcularEscala(), true);
  bBajar.onclick = () => alDescargar?.();
  bBajar.hidden = !alDescargar;

  const actualizarPagina = () => {
    const centro = rollo.scrollTop + rollo.clientHeight * 0.35;
    let actual = 1;
    for (const p of paginas) { if (p.div.offsetTop <= centro) actual = Number(p.div.dataset.n); else break; }
    pagTxt.textContent = `${actual} / ${total}`;
  };
  rollo.addEventListener('scroll', actualizarPagina, { passive: true });

  let anchoAnterior = 0;
  ro = new ResizeObserver(() => {
    const w = rollo.clientWidth;
    if (!w || w === anchoAnterior) return;
    const primeraVez = !anchoAnterior;
    anchoAnterior = w;
    if (primeraVez || ajustar) aplicar(compacto ? Math.min(calcularEscala(), 1.4) : calcularEscala(), true);
  });
  ro.observe(rollo);
  escala = calcularEscala(); dimensionar(); actualizarPagina();
  return limpiar;
}
