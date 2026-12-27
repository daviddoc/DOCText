import { basename, claveEncabezado, cleanName, dirname, extension, isAdjunto, join, normalize, tipoAdjunto } from '../core/paths.js';
import { parseNote } from '../core/indexer.js';
import { rangoSeccion } from '../core/seccion.js';
import { renderMarkdown } from './preview.js';

// Adjuntos en la vista de lectura: se cargan al acercarse a la pantalla; las notas incrustadas se pintan dentro de la nota.

const observador = typeof IntersectionObserver !== 'undefined'
  ? new IntersectionObserver((entradas) => {
    for (const e of entradas) if (e.isIntersecting) { observador.unobserve(e.target); e.target._cargar?.(); }
  }, { rootMargin: '400px' })
  : null;

// Pone la dirección real (blob:) a imágenes, audio, vídeo y PDF de `raiz`.
// Con `inmediato` carga todo sin esperar a que se vea (exportación) y devuelve una promesa.
export function hidratarAdjuntos(raiz, vault, inmediato = false) {
  const cargas = [];
  raiz.querySelectorAll('[data-adj]:not([data-listo])').forEach((el) => {
    el.dataset.listo = '1';
    const ruta = el.dataset.adj;
    el._cargar = async () => {
      try { el.src = await vault.attachmentUrl(ruta); el.classList.add('adj-ok'); }
      catch { el.replaceWith(Object.assign(document.createElement('span'), { className: 'adj-falta', textContent: `No se puede leer «${basename(ruta)}»` })); }
    };
    if (inmediato) cargas.push(el._cargar());
    else if (observador) observador.observe(el); else el._cargar();
  });
  // PDF dentro de la nota (opcional): se monta el visor propio cuando el hueco entra en pantalla.
  if (!inmediato) {
    raiz.querySelectorAll('[data-adj-pdf]:not([data-listo])').forEach((hueco) => {
      hueco.dataset.listo = '1';
      const ruta = hueco.dataset.adjPdf;
      const montar = async () => {
        try {
          const blob = await vault.readBlob(ruta);
          const { montarPdf } = await import('./pdf-visor.js');
          await montarPdf(hueco, new Uint8Array(await blob.arrayBuffer()), { nombre: basename(ruta), compacto: true });
        } catch (err) { hueco.textContent = `No se puede abrir «${basename(ruta)}»: ${err.message}`; }
      };
      if (observador) { const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); montar(); } }, { rootMargin: '300px' }); o.observe(hueco); } else montar();
    });
  }
  return Promise.all(cargas);
}

const MAX_PROFUNDIDAD = 5;

// Rellena las notas incrustadas (![[nota]], ![[nota#Encabezado]]). `ctx`: { vault, textoDe(ruta), bloquesDe? }.
// Una nota que se incluye a sí misma (directa o indirectamente) o que anida demasiado se sustituye por un aviso.
export async function hidratarIncrustaciones(raiz, ctx, visitadas = new Set(), profundidad = 0) {
  const huecos = [...raiz.querySelectorAll('.embed-nota:not([data-listo])')];
  for (const el of huecos) {
    el.dataset.listo = '1';
    const ruta = el.dataset.path;
    const aviso = (texto) => { el.className = 'embed-aviso'; el.textContent = texto; };
    if (visitadas.has(ruta) || profundidad >= MAX_PROFUNDIDAD) { aviso(`Incrustación circular o demasiado profunda: «${basename(ruta)}»`); continue; }
    let texto;
    try { texto = await ctx.textoDe(ruta); } catch { aviso(`No se puede leer «${basename(ruta)}»`); continue; }
    const encabezado = el.dataset.heading;
    let trozo = texto;
    if (encabezado) {
      const buscado = claveEncabezado(encabezado);
      const hs = parseNote(texto).headings;
      const h = hs.find((x) => claveEncabezado(x.text) === buscado) || hs.find((x) => claveEncabezado(x.text).startsWith(buscado));
      const r = h && rangoSeccion(texto, h.line);
      if (!r) { aviso(`No hay un encabezado «${encabezado}» en «${basename(ruta)}»`); continue; }
      trozo = texto.slice(r.from, r.to);
    }
    const sig = new Set(visitadas).add(ruta);
    el.innerHTML = `<span class="embed-cab"><a role="link" tabindex="0" class="wikilink" data-target="${esc(el.dataset.target)}">${esc(basename(ruta).replace(/\.(md|markdown)$/i, ''))}${encabezado ? ` › ${esc(encabezado)}` : ''}</a></span><span class="embed-cuerpo"></span>`;
    const cuerpo = el.querySelector('.embed-cuerpo');
    cuerpo.innerHTML = renderMarkdown(trozo, {
      resolve: (x, p) => ctx.vault.resolve(x, p),
      resolveAdjunto: (x, p) => ctx.vault.resolveAttachment(x, p),
      path: ruta,
      sinPropiedades: !!encabezado,
    });
    cuerpo.querySelectorAll('input.task').forEach((i) => { i.disabled = true; }); // las casillas se marcan en la nota de origen
    await hidratarAdjuntos(cuerpo, ctx.vault, !!ctx.inmediato);
    await hidratarIncrustaciones(cuerpo, ctx, sig, profundidad + 1);
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Guardar archivos pegados o arrastrados ----------
// Van a una carpeta «adjuntos» junto a la nota (no a una carpeta única para toda la bóveda).
export const carpetaAdjuntos = (rutaNota) => join(dirname(rutaNota), 'adjuntos');

const dos = (n) => String(n).padStart(2, '0');
export function nombreParaPegado(file) {
  const f = new Date();
  const sello = `${f.getFullYear()}${dos(f.getMonth() + 1)}${dos(f.getDate())}-${dos(f.getHours())}${dos(f.getMinutes())}${dos(f.getSeconds())}`;
  const ext = extension(file.name || '') || (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg').replace('mpeg', 'mp3');
  return `Imagen pegada ${sello}.${ext}`;
}

// Archivos que DOCText sabe incrustar (imágenes, audio, vídeo, PDF).
export const esIncrustable = (file) => isAdjunto(file.name || '') || /^(image|audio|video)\//.test(file.type) || file.type === 'application/pdf';

// Guarda los archivos junto a la nota y devuelve el texto Markdown que los enlaza.
export async function guardarAdjuntos(vault, rutaNota, files) {
  const carpeta = carpetaAdjuntos(rutaNota);
  const lineas = [];
  for (const file of files) {
    const pegado = !file.name || /^image\.[a-z]+$/i.test(file.name);
    const nombre = pegado ? nombreParaPegado(file) : cleanName(file.name);
    const ruta = await vault.addAttachment(carpeta, nombre, file);
    lineas.push(`![[${vault.attachmentLinkText(ruta)}]]`);
  }
  return lineas.join('\n');
}

// ---------- Visor de un adjunto (pestaña propia) ----------
export function vistaAdjunto(vault, ruta, { cerrar, editarTexto } = {}) {
  const id = `adjunto:${ruta}`;
  return {
    id,
    title: basename(ruta),
    render(el) {
      el.classList.add('visor-adjunto');
      const tipo = tipoAdjunto(ruta);
      el.innerHTML = `<div class="visor-cab"><span class="visor-nombre"></span><span class="visor-acciones"><button class="btn small" data-a="enlace">Copiar enlace</button><a class="btn small" data-a="abrir" target="_blank" rel="noopener">Abrir aparte</a></span></div><div class="visor-cuerpo"></div>`;
      el.querySelector('.visor-nombre').textContent = ruta;
      if (editarTexto && /\.svg$/i.test(ruta)) {
        const b = document.createElement('button');
        b.className = 'btn small'; b.dataset.a = 'texto'; b.textContent = 'Editar como texto';
        b.addEventListener('click', () => editarTexto(ruta));
        el.querySelector('.visor-acciones').prepend(b);
      }
      const cuerpo = el.querySelector('.visor-cuerpo');
      el.querySelector('[data-a=enlace]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(`![[${vault.attachmentLinkText(ruta)}]]`); el.querySelector('[data-a=enlace]').textContent = 'Copiado'; }
        catch { /* sin permiso del portapapeles */ }
      });
      let vivo = true;
      let desmontarPdf = null;
      vault.attachmentUrl(ruta).then((url) => {
        if (!vivo) return;
        el.querySelector('[data-a=abrir]').href = url;
        if (tipo === 'pdf') el.querySelector('[data-a=abrir]').hidden = true; // el visor propio ya tiene «Descargar»
        const bajar = () => { const a = Object.assign(document.createElement('a'), { href: url, download: basename(ruta) }); document.body.appendChild(a); a.click(); a.remove(); };
        if (tipo === 'pdf') {
          // Visor propio: el del navegador falla con páginas abiertas desde un archivo local (blob:null) o en un iframe.
          vault.readBlob(ruta).then(async (blob) => {
            if (!vivo) return;
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const { montarPdf } = await import('./pdf-visor.js');
            if (!vivo) return;
            desmontarPdf = await montarPdf(cuerpo, bytes, { nombre: basename(ruta), alDescargar: bajar });
          }).catch((err) => { cuerpo.textContent = `No se puede abrir «${basename(ruta)}»: ${err.message}`; });
          return;
        }
        if (!['imagen', 'audio', 'video'].includes(tipo)) {
          cuerpo.innerHTML = '<div class="visor-tarjeta"><span class="pdf-icono grande">ARCHIVO</span><b></b><div class="visor-tarjeta-acciones"><button class="btn" data-a="bajar">Descargar</button></div></div>';
          cuerpo.querySelector('b').textContent = basename(ruta);
          cuerpo.querySelector('[data-a=bajar]').onclick = bajar;
          return;
        }
        const nodo = document.createElement({ imagen: 'img', audio: 'audio', video: 'video' }[tipo]);
        nodo.src = url;
        if (tipo === 'audio' || tipo === 'video') nodo.controls = true;
        if (tipo === 'imagen') { nodo.alt = basename(ruta); nodo.addEventListener('click', () => nodo.classList.toggle('visor-real')); }
        cuerpo.replaceChildren(nodo);
      }).catch(() => { cuerpo.textContent = `No se puede leer «${basename(ruta)}».`; });
      return () => { vivo = false; desmontarPdf?.(); };
    },
  };
}
