// Exportar para DOCText (API 1.4): la nota actual (o una carpeta) a HTML, PDF, Word (.docx) y EPUB.
//
// Todo se genera aquí, sin librerías ni red: el HTML es un solo archivo con las imágenes incrustadas, el PDF se maqueta
// y escribe directamente (sin diálogo de impresión), el .docx y el .epub se empaquetan con un escritor ZIP mínimo.
// Las notas incrustadas (![[nota]]), las llamadas, el resaltado y los bloques de otros plugins salen como en la vista de lectura.

const COLOR_LLAMADA = '68, 138, 255';

// ---------- Utilidades ----------

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Caracteres que XML no admite.
const xml = (s) => esc(String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, ''));
const nombreArchivo = (s) => (String(s).replace(/[\\/:*?"<>|#%&{}$!'@`=+]+/g, ' ').replace(/\s+/g, ' ').trim() || 'nota');
const stem = (p) => String(p).split('/').pop().replace(/\.(md|markdown)$/i, '');
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const enc = new TextEncoder();
const bytesDe = (s) => enc.encode(s);

function aDataURI(blob) {
  return new Promise((ok, fallo) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fallo(r.error); r.readAsDataURL(blob); });
}

// ---------- ZIP mínimo (sin compresión) ----------

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = TABLA_CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

export function zip(entradas) {
  const ahora = new Date();
  const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
  const fecha = ((Math.max(ahora.getFullYear(), 1980) - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
  const partes = [];
  const central = [];
  let pos = 0;
  for (const { name, data } of entradas) {
    const nombre = bytesDe(name);
    const datos = typeof data === 'string' ? bytesDe(data) : data;
    const crc = crc32(datos);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true); local.setUint16(8, 0, true);
    local.setUint16(10, hora, true); local.setUint16(12, fecha, true); local.setUint32(14, crc, true);
    local.setUint32(18, datos.length, true); local.setUint32(22, datos.length, true); local.setUint16(26, nombre.length, true); local.setUint16(28, 0, true);
    partes.push(new Uint8Array(local.buffer), nombre, datos);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, hora, true); c.setUint16(14, fecha, true); c.setUint32(16, crc, true);
    c.setUint32(20, datos.length, true); c.setUint32(24, datos.length, true); c.setUint16(28, nombre.length, true);
    c.setUint32(42, pos, true);
    central.push(new Uint8Array(c.buffer), nombre);
    pos += 30 + nombre.length + datos.length;
  }
  const tamCentral = central.reduce((n, x) => n + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, entradas.length, true); fin.setUint16(10, entradas.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, pos, true);
  const todo = [...partes, ...central, new Uint8Array(fin.buffer)];
  const salida = new Uint8Array(todo.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of todo) { salida.set(x, o); o += x.length; }
  return salida;
}

// ---------- Preparar el HTML pintado ----------

const rgbDe = (el) => {
  const m = /--co:\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(el.getAttribute('style') || '');
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : COLOR_LLAMADA.split(',').map(Number);
};
const hex = ([r, g, b]) => [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase();
const mezclaBlanco = ([r, g, b], a) => [r, g, b].map((n) => 255 - (255 - n) * a);

// Copia limpia de la nota pintada: sin controles interactivos, con estilos explícitos (sin variables CSS) y sin audio/vídeo.
// `soloTexto`: quita también los iconos SVG (Word y EPUB).
function preparar(origen, { propiedades = false, soloTexto = false } = {}) {
  const el = origen.cloneNode(true);
  if (!propiedades) el.querySelectorAll('.props').forEach((x) => x.remove());
  el.querySelectorAll('[data-sl]').forEach((x) => { x.removeAttribute('data-sl'); x.removeAttribute('data-sle'); });
  el.querySelectorAll('input.task').forEach((i) => i.replaceWith(Object.assign(document.createElement('span'), { className: 'tarea', textContent: i.checked ? '☑ ' : '☐ ' })));
  el.querySelectorAll('input, button, .callout-plegar, script, style').forEach((x) => x.remove());
  el.querySelectorAll('a.wikilink, a.tag, a[href="#"], a[role="link"]').forEach((a) => a.replaceWith(Object.assign(document.createElement('span'), { className: a.className, textContent: a.textContent })));
  el.querySelectorAll('audio, video, iframe, object, embed, .adj-pdf').forEach((m) => {
    if (!el.contains(m)) return; // ya quitado (por ejemplo, dentro de otro que se sustituyó); el clon nunca está en la página
    const nombre = m.getAttribute('data-adj') || m.getAttribute('data-adj-pdf') || m.querySelector('.pdf-info b')?.textContent || m.getAttribute('src') || 'archivo';
    const aviso = document.createElement('p');
    aviso.className = 'adj-falta';
    aviso.textContent = `[${m.tagName === 'IFRAME' || m.classList.contains('adj-pdf') ? 'PDF' : m.tagName === 'AUDIO' ? 'Audio' : m.tagName === 'VIDEO' ? 'Vídeo' : 'Archivo'}: ${String(nombre).split('/').pop()}]`;
    (m.closest('.adj-pdf') || m).replaceWith(aviso);
  });
  el.querySelectorAll('.callout').forEach((c) => {
    const rgb = rgbDe(c);
    c.setAttribute('style', `background:rgba(${rgb.join(',')},.1);border-left:4px solid rgb(${rgb.join(',')});border-radius:6px;margin:1em 0;padding:0`);
    c.dataset.rgb = rgb.join(',');
    const cab = c.querySelector('.callout-cab');
    if (cab) cab.setAttribute('style', `display:block;font-weight:700;padding:.5em .8em;color:rgb(${rgb.join(',')});list-style:none`);
    const cuerpo = c.querySelector('.callout-cuerpo');
    if (cuerpo) cuerpo.setAttribute('style', 'padding:0 .9em .5em');
    if (c.tagName === 'DETAILS') c.setAttribute('open', '');
  });
  el.querySelectorAll('span.embed-nota, span.embed-cab, span.embed-cuerpo').forEach((x) => {
    const d = document.createElement('div');
    d.className = x.className;
    d.append(...x.childNodes);
    x.replaceWith(d);
  });
  // Una incrustación sola en su párrafo: se saca del <p> para que sea un bloque (Word y EPUB).
  el.querySelectorAll('div.embed-nota').forEach((d) => {
    const p = d.parentElement;
    if (p && p.tagName === 'P' && [...p.childNodes].every((n) => n === d || (n.nodeType === 3 && !n.nodeValue.trim()))) p.replaceWith(d);
  });
  if (soloTexto) el.querySelectorAll('svg, .callout-icono').forEach((x) => x.remove());
  el.querySelectorAll('[data-line], [data-adj], [data-listo], [data-path], [data-target]').forEach((x) => {
    ['data-line', 'data-adj', 'data-listo', 'data-path', 'data-target'].forEach((a) => x.removeAttribute(a));
  });
  return el;
}

// Imágenes: blob: → { bytes, tipo, ancho, alto }. Word y EPUB solo garantizan png, jpeg y gif: lo demás pasa por un canvas.
async function datosImagen(img, api) {
  const src = img.getAttribute('src') || '';
  if (!src) return null;
  let blob;
  try { blob = await (await fetch(src)).blob(); } catch { return null; }
  const cargar = (url) => new Promise((ok, fallo) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fallo; i.src = url; });
  let tipo = blob.type;
  let dim;
  try {
    const url = URL.createObjectURL(blob);
    const i = await cargar(url);
    dim = { ancho: i.naturalWidth || 600, alto: i.naturalHeight || 400 };
    if (!/^image\/(png|jpeg|gif)$/.test(tipo)) {
      const c = Object.assign(document.createElement('canvas'), { width: dim.ancho, height: dim.alto });
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0);
      blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      tipo = 'image/png';
    }
    URL.revokeObjectURL(url);
  } catch { return null; }
  void api;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), tipo, ext: tipo === 'image/jpeg' ? 'jpg' : tipo === 'image/gif' ? 'gif' : 'png', ...dim };
}

// ---------- HTML ----------

const CSS_EXPORTAR = `
:root { color-scheme: light; }
body { font: 16px/1.65 Georgia, 'Times New Roman', serif; color: #222; background: #fff; max-width: 46rem; margin: 2.5rem auto; padding: 0 1.2rem; }
h1, h2, h3, h4, h5, h6 { font-family: system-ui, 'Segoe UI', sans-serif; line-height: 1.25; margin: 1.6em 0 .5em; }
h1 { font-size: 2rem; } h2 { font-size: 1.55rem; } h3 { font-size: 1.25rem; }
a { color: #2f6fed; } img { max-width: 100%; height: auto; } hr { border: 0; border-top: 1px solid #ccc; margin: 2em 0; }
code { font-family: Consolas, 'DejaVu Sans Mono', monospace; font-size: .9em; background: #f1f1f1; padding: .1em .3em; border-radius: 4px; }
pre { background: #f6f6f6; border: 1px solid #e2e2e2; border-radius: 6px; padding: .8em 1em; overflow: auto; } pre code { background: none; padding: 0; }
blockquote { margin: 1em 0; padding: .1em 1em; border-left: 4px solid #bbb; color: #555; }
table { border-collapse: collapse; margin: 1em 0; } th, td { border: 1px solid #ccc; padding: .35em .7em; } th { background: #f2f2f2; }
mark { background: #fff2a8; padding: 0 .1em; } .tag { color: #2f6fed; } .tarea { font-family: system-ui, sans-serif; }
.callout .callout-cab { display: flex; align-items: center; gap: .5em; font-family: system-ui, sans-serif; } .callout-icono svg { width: 1.1em; height: 1.1em; display: block; }
.callout-titulo { color: #222; } .callout-cuerpo > :first-child { margin-top: .1em; } .callout-cuerpo > :last-child { margin-bottom: 0; }
.embed-nota { display: block; border-left: 3px solid #2f6fed; background: #f7f8fb; padding: .1em 1em .4em; margin: 1em 0; } .embed-cab { font-size: .8em; color: #666; }
.adj-falta, .embed-aviso { color: #888; font-style: italic; } .props { display: none; }
@media print { body { margin: 0; max-width: none; } a { color: inherit; text-decoration: none; } pre, table, img, .callout { break-inside: avoid; } h1, h2, h3 { break-after: avoid; } }
@page { margin: 18mm; }`;

async function htmlCompleto(el, titulo, { lenguaje = 'es' } = {}) {
  for (const img of el.querySelectorAll('img[src^="blob:"]')) {
    try { img.setAttribute('src', await aDataURI(await (await fetch(img.getAttribute('src'))).blob())); } catch { /* se queda sin imagen */ }
  }
  return `<!DOCTYPE html>\n<html lang="${esc(lenguaje)}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${xml(titulo)}</title>\n<style>${CSS_EXPORTAR}</style>\n</head>\n<body>\n${el.innerHTML}\n</body>\n</html>\n`;
}

// ---------- Word (.docx) ----------

const NS_DOCX = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

const ESTILOS_DOCX = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${[[1, 40, 360], [2, 32, 280], [3, 28, 240], [4, 25, 200], [5, 23, 200], [6, 22, 200]].map(([n, sz, antes]) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${antes}" w:after="100"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri Light" w:hAnsi="Calibri Light"/><w:b/><w:color w:val="1F3864"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr></w:style>`).join('\n')}
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;

const BLOQUES = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'TABLE', 'HR', 'DIV', 'DETAILS', 'SUMMARY', 'SECTION', 'ARTICLE', 'FIGURE', 'FIGCAPTION', 'DL', 'HEADER', 'FOOTER']);
const ANCHO_MAX_EMU = 5486400; // 15,2 cm

class ConstructorDocx {
  constructor(imagenes) {
    this.imagenes = imagenes; // Map<img, datos>
    this.rels = [];           // [{ id, tipo, destino, externo }]
    this.medios = [];         // [{ nombre, bytes }]
    this.nums = [];           // numeraciones ordenadas creadas
    this.siguienteId = 1;
    this.docPr = 1;
  }

  rel(tipo, destino, externo = false) {
    const id = `rId${this.siguienteId++}`;
    this.rels.push({ id, tipo, destino, externo });
    return id;
  }

  run(texto, f = {}) {
    if (!texto) return '';
    const p = [];
    if (f.code) p.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/>');
    if (f.b) p.push('<w:b/>');
    if (f.i) p.push('<w:i/>');
    if (f.strike) p.push('<w:strike/>');
    if (f.color) p.push(`<w:color w:val="${f.color}"/>`);
    if (f.mark) p.push('<w:highlight w:val="yellow"/>');
    if (f.link) p.push('<w:rStyle w:val="Hyperlink"/>');
    if (f.sup) p.push('<w:vertAlign w:val="superscript"/>');
    if (f.sub) p.push('<w:vertAlign w:val="subscript"/>');
    if (f.size) p.push(`<w:sz w:val="${f.size}"/>`);
    const rpr = p.length ? `<w:rPr>${p.join('')}</w:rPr>` : '';
    return `<w:r>${rpr}<w:t xml:space="preserve">${xml(texto)}</w:t></w:r>`;
  }

  dibujo(datos, anchoAttr) {
    const rid = this.rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', `media/imagen${this.medios.length + 1}.${datos.ext}`);
    this.medios.push({ nombre: `media/imagen${this.medios.length + 1}.${datos.ext}`, bytes: datos.bytes });
    let cx = (anchoAttr || datos.ancho) * 9525;
    let cy = cx * (datos.alto / datos.ancho);
    if (cx > ANCHO_MAX_EMU) { cy = cy * (ANCHO_MAX_EMU / cx); cx = ANCHO_MAX_EMU; }
    cx = Math.round(cx); cy = Math.round(cy);
    const id = this.docPr++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Imagen ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="imagen${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  // Contenido en línea de un nodo → ejecuciones de Word.
  inline(nodo, f = {}) {
    if (nodo.nodeType === 3) {
      const t = nodo.nodeValue.replace(/\s+/g, ' ');
      return this.run(t, f);
    }
    if (nodo.nodeType !== 1) return '';
    const tag = nodo.tagName;
    if (tag === 'BR') return '<w:r><w:br/></w:r>';
    if (tag === 'IMG') {
      const datos = this.imagenes.get(nodo);
      if (!datos) return this.run(`[${nodo.getAttribute('alt') || 'imagen'}]`, { ...f, i: true });
      const w = parseInt(nodo.getAttribute('width') || '', 10);
      return this.dibujo(datos, Number.isFinite(w) && w > 0 ? w : 0);
    }
    if (['SCRIPT', 'STYLE', 'SVG'].includes(tag.toUpperCase())) return '';
    let g = f;
    if (tag === 'STRONG' || tag === 'B') g = { ...f, b: true };
    else if (tag === 'EM' || tag === 'I') g = { ...f, i: true };
    else if (tag === 'DEL' || tag === 'S') g = { ...f, strike: true };
    else if (tag === 'CODE') g = { ...f, code: true };
    else if (tag === 'MARK') g = { ...f, mark: true };
    else if (tag === 'SUP') g = { ...f, sup: true };
    else if (tag === 'SUB') g = { ...f, sub: true };
    else if (tag === 'SPAN' && nodo.classList.contains('tag')) g = { ...f, color: '2F6FED' };
    if (tag === 'A' && /^(https?:|mailto:)/i.test(nodo.getAttribute('href') || '')) {
      const rid = this.rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', nodo.getAttribute('href'), true);
      return `<w:hyperlink r:id="${rid}">${[...nodo.childNodes].map((n) => this.inline(n, { ...g, link: true })).join('')}</w:hyperlink>`;
    }
    return [...nodo.childNodes].map((n) => this.inline(n, g)).join('');
  }

  parrafo(runs, { estilo, num, ind, borde, sombreado, antes, despues, jc, keep } = {}) {
    const p = [];
    if (estilo) p.push(`<w:pStyle w:val="${estilo}"/>`);
    if (keep) p.push('<w:keepNext/>');
    if (num) p.push(`<w:numPr><w:ilvl w:val="${num.nivel}"/><w:numId w:val="${num.id}"/></w:numPr>`);
    if (borde === 'cita') p.push('<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="BBBBBB"/></w:pBdr>');
    if (borde === 'hr') p.push('<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="AAAAAA"/></w:pBdr>');
    if (sombreado) p.push(`<w:shd w:val="clear" w:color="auto" w:fill="${sombreado}"/>`);
    if (antes != null || despues != null) p.push(`<w:spacing${antes != null ? ` w:before="${antes}"` : ''}${despues != null ? ` w:after="${despues}"` : ''}/>`);
    if (ind) p.push(`<w:ind w:left="${ind}"/>`);
    if (jc) p.push(`<w:jc w:val="${jc}"/>`);
    return `<w:p>${p.length ? `<w:pPr>${p.join('')}</w:pPr>` : ''}${runs}</w:p>`;
  }

  // Hijos de un contenedor: el texto suelto forma párrafos y cada bloque se convierte aparte.
  bloques(padre, ctx = {}) {
    let out = '';
    let pend = [];
    const vaciar = () => {
      if (!pend.length) return;
      const runs = pend.map((n) => this.inline(n)).join('');
      if (runs.replace(/<[^>]+>/g, '').trim() || /<w:drawing>/.test(runs)) out += this.parrafo(runs, { ind: ctx.cita ? 360 : undefined, borde: ctx.cita ? 'cita' : undefined });
      pend = [];
    };
    for (const n of padre.childNodes) {
      if (n.nodeType === 1 && BLOQUES.has(n.tagName)) { vaciar(); out += this.bloque(n, ctx); } else pend.push(n);
    }
    vaciar();
    return out;
  }

  bloque(n, ctx) {
    const tag = n.tagName;
    const cita = ctx.cita ? { ind: 360, borde: 'cita' } : {};
    if (/^H[1-6]$/.test(tag)) return this.parrafo([...n.childNodes].map((c) => this.inline(c)).join(''), { estilo: `Heading${tag[1]}` });
    if (tag === 'P') return this.parrafo([...n.childNodes].map((c) => this.inline(c)).join(''), cita);
    if (tag === 'UL' || tag === 'OL') return this.lista(n, 0, ctx);
    if (tag === 'BLOCKQUOTE') return this.bloques(n, { ...ctx, cita: true });
    if (tag === 'HR') return this.parrafo('', { borde: 'hr' });
    if (tag === 'PRE') {
      const lineas = n.textContent.replace(/\n$/, '').split('\n');
      return lineas.map((l) => this.parrafo(this.run(l.replace(/\t/g, '    ') || ' ', {}), { estilo: 'Code', ind: ctx.cita ? 360 : undefined })).join('');
    }
    if (tag === 'TABLE') return this.tabla(n);
    if (n.classList.contains('callout')) return this.llamada(n, ctx);
    if (n.classList.contains('embed-nota')) {
      const cab = n.querySelector('.embed-cab')?.textContent.trim();
      const cuerpo = n.querySelector('.embed-cuerpo');
      return (cab ? this.parrafo(this.run(cab, { i: true, color: '666666', size: 18 }), { borde: 'cita', ind: 360, despues: 40 }) : '') + (cuerpo ? this.bloques(cuerpo, { ...ctx, cita: true }) : '');
    }
    if (tag === 'SUMMARY' || tag === 'LI') return this.parrafo([...n.childNodes].map((c) => this.inline(c)).join(''), cita);
    return this.bloques(n, ctx);
  }

  numeracion(ordenada, inicio = 1) {
    this.nums.push({ ordenada, inicio });
    return this.nums.length; // numId (1…)
  }

  lista(ul, nivel, ctx) {
    const ordenada = ul.tagName === 'OL';
    const id = this.numeracion(ordenada, parseInt(ul.getAttribute('start') || '1', 10) || 1);
    let out = '';
    for (const li of ul.children) {
      if (li.tagName !== 'LI') continue;
      let linea = [];
      let primero = true;
      const vaciar = () => {
        if (!linea.length || linea.every((c) => c.nodeType === 3 && !c.nodeValue.trim())) { linea = []; return; }
        out += this.parrafo(linea.map((c) => this.inline(c)).join(''), { num: { nivel: Math.min(nivel, 8), id } });
        linea = []; primero = false;
      };
      for (const c of li.childNodes) {
        if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) { vaciar(); out += this.lista(c, nivel + 1, ctx); }
        else if (c.nodeType === 1 && c.tagName === 'P') { linea.push(...c.childNodes); vaciar(); }
        else if (c.nodeType === 1 && BLOQUES.has(c.tagName)) { vaciar(); out += this.bloque(c, ctx); }
        else linea.push(c);
      }
      vaciar();
    }
    return out;
  }

  celda(contenido, { ancho, relleno }) {
    const pr = `<w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${relleno ? `<w:shd w:val="clear" w:color="auto" w:fill="${relleno}"/>` : ''}</w:tcPr>`;
    return `<w:tc>${pr}${contenido || this.parrafo('')}</w:tc>`;
  }

  tabla(t) {
    const filas = [...t.querySelectorAll('tr')];
    const ncol = Math.max(1, ...filas.map((f) => f.children.length));
    const ancho = Math.floor(9300 / ncol);
    const rejilla = `<w:tblGrid>${Array.from({ length: ncol }, () => `<w:gridCol w:w="${ancho}"/>`).join('')}</w:tblGrid>`;
    const b = (l) => `<w:${l} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`;
    const pr = `<w:tblPr><w:tblW w:w="${ancho * ncol}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>`;
    const trs = filas.map((f) => {
      const celdas = [...f.children].map((c) => {
        const cab = c.tagName === 'TH';
        const alin = /text-align:\s*(center|right)/.exec(c.getAttribute('style') || '')?.[1];
        const runs = [...c.childNodes].map((x) => this.inline(x, cab ? { b: true } : {})).join('');
        return this.celda(this.parrafo(runs, { despues: 40, antes: 40, jc: alin }), { ancho, relleno: cab ? 'F2F2F2' : null });
      });
      while (celdas.length < ncol) celdas.push(this.celda(this.parrafo(''), { ancho }));
      return `<w:tr>${celdas.join('')}</w:tr>`;
    }).join('');
    return `<w:tbl>${pr}${rejilla}${trs}</w:tbl>${this.parrafo('', { despues: 60 })}`;
  }

  llamada(n, ctx) {
    const rgb = (n.dataset.rgb || COLOR_LLAMADA).split(',').map(Number);
    const titulo = n.querySelector('.callout-titulo')?.textContent.trim() || '';
    const cuerpo = n.querySelector('.callout-cuerpo');
    const dentro = this.parrafo(this.run(titulo, { b: true, color: hex(rgb) }), { despues: 60, keep: true }) + (cuerpo ? this.bloques(cuerpo, { ...ctx }) : '');
    const relleno = hex(mezclaBlanco(rgb, 0.12));
    const lado = `<w:left w:val="single" w:sz="24" w:space="0" w:color="${hex(rgb)}"/>`;
    const pr = `<w:tblPr><w:tblW w:w="9300" w:type="dxa"/><w:tblBorders>${lado}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>`;
    return `<w:tbl>${pr}<w:tblGrid><w:gridCol w:w="9300"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9300" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${relleno}"/></w:tcPr>${dentro}</w:tc></w:tr></w:tbl>${this.parrafo('', { despues: 60 })}`;
  }

  numberingXml() {
    const puntos = ['•', '◦', '▪', '•', '◦', '▪', '•', '◦', '▪'];
    const nivel = (i, ordenada) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordenada ? (i % 3 === 0 ? 'decimal' : i % 3 === 1 ? 'lowerLetter' : 'lowerRoman') : 'bullet'}"/><w:lvlText w:val="${ordenada ? `%${i + 1}.` : puntos[i]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`;
    const abstracto = (id, ord) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${Array.from({ length: 9 }, (_, i) => nivel(i, ord)).join('')}</w:abstractNum>`;
    const nums = this.nums.map((n, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${n.ordenada ? 1 : 0}"/>${n.ordenada ? `<w:lvlOverride w:ilvl="0"><w:startOverride w:val="${n.inicio}"/></w:lvlOverride>` : ''}</w:num>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${abstracto(0, false)}${abstracto(1, true)}${nums}</w:numbering>`;
  }
}

async function construirDocx(el, { titulo, autor }) {
  const imagenes = new Map();
  for (const img of el.querySelectorAll('img')) { const d = await datosImagen(img); if (d) imagenes.set(img, d); }
  const c = new ConstructorDocx(imagenes);
  const cuerpo = c.bloques(el);
  const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>';
  const documento = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS_DOCX}><w:body>${cuerpo || c.parrafo('')}${sect}</w:body></w:document>`;
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relsDoc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdEstilos" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="${R}/numbering" Target="numbering.xml"/>${c.rels.map((r) => `<Relationship Id="${r.id}" Type="${r.tipo}" Target="${xml(r.destino)}"${r.externo ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const raiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(titulo)}</dc:title><dc:creator>${xml(autor || 'DOCText')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created></cp:coreProperties>`;
  return zip([
    { name: '[Content_Types].xml', data: tipos },
    { name: '_rels/.rels', data: raiz },
    { name: 'docProps/core.xml', data: core },
    { name: 'word/document.xml', data: documento },
    { name: 'word/styles.xml', data: ESTILOS_DOCX },
    { name: 'word/numbering.xml', data: c.numberingXml() },
    { name: 'word/_rels/document.xml.rels', data: relsDoc },
    ...c.medios.map((m) => ({ name: `word/${m.nombre}`, data: m.bytes })),
  ]);
}

// ---------- EPUB ----------

const CSS_EPUB = `body { font-family: serif; line-height: 1.5; margin: 1em; } h1, h2, h3, h4 { font-family: sans-serif; line-height: 1.25; }
img { max-width: 100%; height: auto; } code { font-family: monospace; background: #eee; } pre { background: #f4f4f4; padding: .6em; white-space: pre-wrap; border-radius: 4px; }
blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #aaa; color: #444; } table { border-collapse: collapse; } th, td { border: 1px solid #aaa; padding: .25em .5em; } th { background: #eee; }
mark { background: #fff2a8; } .adj-falta, .embed-aviso { color: #777; font-style: italic; } .embed-nota { border-left: 3px solid #2f6fed; padding-left: .8em; margin: 1em 0; } .embed-cab { font-size: .8em; color: #666; }`;

const XHTML = 'http://www.w3.org/1999/xhtml';

// Divide en capítulos por «# encabezado 1» si hay al menos dos; si no, un solo capítulo.
function capitulos(el, titulo) {
  const h1s = [...el.children].filter((x) => x.tagName === 'H1');
  if (h1s.length < 2) return [{ titulo, nodos: [...el.childNodes] }];
  const caps = [];
  let actual = { titulo, nodos: [] };
  for (const n of [...el.childNodes]) {
    if (n.nodeType === 1 && n.tagName === 'H1') {
      if (actual.nodos.some((x) => x.nodeType === 1 || x.textContent.trim())) caps.push(actual);
      actual = { titulo: n.textContent.trim() || titulo, nodos: [n] };
    } else actual.nodos.push(n);
  }
  if (actual.nodos.length) caps.push(actual);
  return caps;
}

async function construirEpub(documentos, { titulo, autor, lenguaje }) {
  // documentos: [{ titulo, el }] → capítulos
  const medios = [];
  const todos = [];
  for (const d of documentos) {
    const el = d.el;
    for (const img of el.querySelectorAll('img')) {
      const datos = await datosImagen(img);
      if (!datos) { img.replaceWith(Object.assign(document.createElement('span'), { className: 'adj-falta', textContent: `[${img.getAttribute('alt') || 'imagen'}]` })); continue; }
      const nombre = `img/imagen${medios.length + 1}.${datos.ext}`;
      medios.push({ nombre, bytes: datos.bytes, tipo: datos.tipo });
      img.setAttribute('src', nombre);
      img.removeAttribute('width');
      if (!img.getAttribute('alt')) img.setAttribute('alt', '');
    }
    const caps = d.unico ? [{ titulo: d.titulo, nodos: [...el.childNodes] }] : capitulos(el, d.titulo);
    for (const c of caps) todos.push(c);
  }
  const serializar = new XMLSerializer();
  let hId = 0;
  const capitulosXhtml = todos.map((c, i) => {
    const cont = document.createElement('div');
    c.nodos.forEach((n) => cont.appendChild(n));
    const encabezados = [];
    cont.querySelectorAll('h1, h2, h3').forEach((h) => { const id = `h${++hId}`; h.id = id; encabezados.push({ nivel: Number(h.tagName[1]), texto: h.textContent.trim(), id }); });
    cont.querySelectorAll('[id]').forEach((x) => { if (!/^h\d+$/.test(x.id)) x.removeAttribute('id'); });
    cont.querySelectorAll('*').forEach((x) => { [...x.attributes].forEach((a) => { if (/^(on|data-)/i.test(a.name)) x.removeAttribute(a.name); }); });
    const cuerpo = serializar.serializeToString(cont).replace(/^<div[^>]*>|<\/div>$/g, '').replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '');
    const archivo = `cap${i + 1}.xhtml`;
    const xhtml = `<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="${XHTML}" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(lenguaje)}" xml:lang="${esc(lenguaje)}"><head><meta charset="utf-8"/><title>${xml(c.titulo)}</title><link rel="stylesheet" type="text/css" href="estilo.css"/></head><body>${cuerpo}</body></html>`;
    return { archivo, xhtml, titulo: c.titulo, encabezados };
  });
  const id = `urn:uuid:${uuid()}`;
  const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const nav = `<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="${XHTML}" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(lenguaje)}"><head><meta charset="utf-8"/><title>${xml(titulo)}</title></head><body><nav epub:type="toc" id="toc"><h1>${xml(titulo)}</h1><ol>${capitulosXhtml.map((c) => `<li><a href="${c.archivo}">${xml(c.titulo)}</a>${c.encabezados.filter((h) => h.nivel > 1 || capitulosXhtml.length === 1).length ? `<ol>${c.encabezados.filter((h) => h.nivel > 1 || capitulosXhtml.length === 1).map((h) => `<li><a href="${c.archivo}#${h.id}">${xml(h.texto)}</a></li>`).join('')}</ol>` : ''}</li>`).join('')}</ol></nav></body></html>`;
  const ncx = `<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head><docTitle><text>${xml(titulo)}</text></docTitle><navMap>${capitulosXhtml.map((c, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${xml(c.titulo)}</text></navLabel><content src="${c.archivo}"/></navPoint>`).join('')}</navMap></ncx>`;
  const opf = `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${esc(lenguaje)}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${id}</dc:identifier><dc:title>${xml(titulo)}</dc:title><dc:language>${esc(lenguaje)}</dc:language><dc:creator>${xml(autor || 'DOCText')}</dc:creator><meta property="dcterms:modified">${ahora}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="estilo.css" media-type="text/css"/>${capitulosXhtml.map((c, i) => `<item id="c${i + 1}" href="${c.archivo}" media-type="application/xhtml+xml"/>`).join('')}${medios.map((m, i) => `<item id="m${i + 1}" href="${m.nombre}" media-type="${m.tipo}"/>`).join('')}</manifest><spine toc="ncx">${capitulosXhtml.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('')}</spine></package>`;
  const contenedor = '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
  return zip([
    { name: 'mimetype', data: 'application/epub+zip' },
    { name: 'META-INF/container.xml', data: contenedor },
    { name: 'OEBPS/content.opf', data: opf },
    { name: 'OEBPS/nav.xhtml', data: nav },
    { name: 'OEBPS/toc.ncx', data: ncx },
    { name: 'OEBPS/estilo.css', data: CSS_EPUB },
    ...capitulosXhtml.map((c) => ({ name: `OEBPS/${c.archivo}`, data: c.xhtml })),
    ...medios.map((m) => ({ name: `OEBPS/${m.nombre}`, data: m.bytes })),
  ]);
}

// ---------- PDF nativo ----------
// Maqueta la nota y escribe el PDF directamente: texto vectorial (fuentes estándar Helvetica y Courier), listas, tablas,
// llamadas, imágenes, enlaces pulsables, índice (marcadores) y número de página. No pasa por el diálogo de impresión.

const PDF = { W: 595.28, H: 841.89, M: 56 };
const WIN1252 = { 8364: 0x80, 8218: 0x82, 402: 0x83, 8222: 0x84, 8230: 0x85, 8224: 0x86, 8225: 0x87, 710: 0x88, 8240: 0x89, 352: 0x8A, 8249: 0x8B, 338: 0x8C, 381: 0x8E, 8216: 0x91, 8217: 0x92, 8220: 0x93, 8221: 0x94, 8226: 0x95, 8211: 0x96, 8212: 0x97, 732: 0x98, 8482: 0x99, 353: 0x9A, 8250: 0x9B, 339: 0x9C, 382: 0x9E, 376: 0x9F };
const SUSTITUTOS = { '→': '->', '←': '<-', '⇒': '=>', '✓': 'v', '✔': 'v', '≥': '>=', '≤': '<=', '≠': '!=', '−': '-', ' ': ' ', ' ': ' ', '​': '', '️': '', '◦': '-', '▪': '-', '’': '’' };

// Texto → bytes WinAnsi (lo que entienden las fuentes estándar del PDF). Lo que no existe se sustituye o se descarta.
function winAnsi(texto) {
  const out = [];
  for (const ch of texto) {
    const cp = ch.codePointAt(0);
    if (cp === 9) out.push(32, 32, 32, 32);
    else if (cp >= 32 && cp < 127) out.push(cp);
    else if (cp === 0xA0) out.push(32);
    else if (cp >= 0xA1 && cp <= 0xFF) out.push(cp);
    else if (WIN1252[cp]) out.push(WIN1252[cp]);
    else if (SUSTITUTOS[ch] !== undefined) out.push(...[...SUSTITUTOS[ch]].map((c) => c.charCodeAt(0) & 0xFF));
    else if (cp < 32 || cp > 0x2000) continue; // emojis, controles…
    else out.push(63);
  }
  return Uint8Array.from(out);
}
const hexa = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');
const num = (n) => (Math.round(n * 100) / 100).toString();
const color = ([r, g, b]) => `${num(r / 255)} ${num(g / 255)} ${num(b / 255)}`;

const medidor = document.createElement('canvas').getContext('2d');
const cacheMedida = new Map();
// Ancho de un texto en puntos. Arial/Liberation Sans tienen las mismas métricas que Helvetica; Courier mide 0,6 em.
function medir(texto, fuente, tam) {
  if (fuente >= 4) return winAnsi(texto).length * 0.6 * tam;
  const css = `${fuente & 2 ? 'italic ' : ''}${fuente & 1 ? 'bold ' : ''}100px Arial, Helvetica, sans-serif`;
  const clave = `${css}|${texto}`;
  let w = cacheMedida.get(clave);
  if (w === undefined) {
    medidor.font = css;
    w = medidor.measureText(texto.replace(/[^ -ÿ‘-”–—•€]/g, '')).width;
    if (cacheMedida.size > 20000) cacheMedida.clear();
    cacheMedida.set(clave, w);
  }
  return (w * tam) / 100;
}

async function comprimir(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  const flujo = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

// Imagen para PDF: JPEG tal cual; lo demás se pasa por un canvas a RGB (sobre blanco) y se comprime.
async function imagenParaPdf(img) {
  const src = img.getAttribute('src') || '';
  if (!src) return null;
  let blob;
  try { blob = await (await fetch(src)).blob(); } catch { return null; }
  const url = URL.createObjectURL(blob);
  try {
    const el = await new Promise((ok, fallo) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fallo; i.src = url; });
    const ancho = el.naturalWidth || 600; const alto = el.naturalHeight || 400;
    if (blob.type === 'image/jpeg') {
      const b = new Uint8Array(await blob.arrayBuffer());
      let comps = 0;
      for (let i = 2; i + 9 < b.length;) {
        if (b[i] !== 0xFF) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xC0 && m <= 0xC2) { comps = b[i + 9]; break; }
        i += 2 + ((b[i + 2] << 8) | b[i + 3]);
      }
      if (comps === 1 || comps === 3) return { ancho, alto, jpeg: b, comps };
    }
    const k = Math.min(1, 1600 / Math.max(ancho, alto));
    const w = Math.max(1, Math.round(ancho * k)); const h = Math.max(1, Math.round(alto * k));
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(el, 0, 0, w, h);
    const rgba = g.getImageData(0, 0, w, h).data;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4) { rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2]; }
    return { ancho, alto, w, h, rgb };
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

const TAM_TITULO = [0, 24, 19, 15.5, 13, 11.5, 11];
const AZUL = [31, 56, 100];

class ConstructorPdf {
  constructor(imagenes, titulo, autor) {
    this.imagenes = imagenes; // Map<img, datos>
    this.titulo = titulo; this.autor = autor;
    this.paginas = [];
    this.x = PDF.M; this.ancho = PDF.W - PDF.M * 2;
    this.deco = [];
    this.indices = [];
    this.usadas = [];
    this.nueva();
  }

  get limite() { return PDF.H - PDF.M; }

  nueva() {
    this.pagina = { ops: [], enlaces: [] };
    this.paginas.push(this.pagina);
    this.y = PDF.M;
    this.deco.forEach((d) => { d.nuevaPagina = true; });
  }

  // Fondo y barra lateral de los contenedores (cita, llamada, código) para el tramo vertical [y0, y1].
  fondo(y0, y1) {
    for (const d of this.deco) {
      if (d.bg) this.pagina.ops.push(`${color(d.bg)} rg ${num(d.x)} ${num(PDF.H - y1)} ${num(d.ancho)} ${num(y1 - y0)} re f`);
      if (d.barra) this.pagina.ops.push(`${color(d.barra)} rg ${num(d.x)} ${num(PDF.H - y1)} 3 ${num(y1 - y0)} re f`);
    }
  }

  espacio(h) {
    if (h <= 0) return;
    if (this.y + h > this.limite) { this.nueva(); return; }
    this.fondo(this.y, this.y + h);
    this.y += h;
  }

  // ---- Átomos (palabras, espacios, saltos, casillas, imágenes) ----
  atomos(nodo, f, out) {
    if (nodo.nodeType === 3) {
      const t = nodo.nodeValue.replace(/\s+/g, ' ');
      for (const trozo of t.split(/( )/)) {
        if (!trozo) continue;
        out.push({ tipo: trozo === ' ' ? 'esp' : 'pal', t: trozo, ...this.estilo(f) });
      }
      return;
    }
    if (nodo.nodeType !== 1) return;
    const tag = nodo.tagName;
    if (tag === 'BR') { out.push({ tipo: 'br' }); return; }
    if (tag === 'IMG') {
      const d = this.imagenes.get(nodo);
      if (!d) { this.atomos(Object.assign(document.createTextNode(`[${nodo.getAttribute('alt') || 'imagen'}]`)), { ...f, i: true }, out); return; }
      const wAttr = parseInt(nodo.getAttribute('width') || '', 10);
      out.push({ tipo: 'img', d, ancho: Number.isFinite(wAttr) && wAttr > 0 ? wAttr * 0.75 : d.ancho * 0.75 });
      return;
    }
    if (tag === 'svg' || tag === 'SVG' || tag === 'SCRIPT' || tag === 'STYLE') return;
    if (nodo.classList?.contains('tarea')) { out.push({ tipo: 'caja', marcada: nodo.textContent.includes('☑'), ...this.estilo(f) }, { tipo: 'esp', t: ' ', ...this.estilo(f) }); return; }
    let g = f;
    if (tag === 'STRONG' || tag === 'B') g = { ...f, b: true };
    else if (tag === 'EM' || tag === 'I') g = { ...f, i: true };
    else if (tag === 'DEL' || tag === 'S') g = { ...f, tachado: true };
    else if (tag === 'CODE') g = { ...f, code: true };
    else if (tag === 'MARK') g = { ...f, marca: true };
    else if (tag === 'SUP') g = { ...f, sup: true };
    else if (tag === 'SUB') g = { ...f, sub: true };
    else if (tag === 'SPAN' && nodo.classList.contains('tag')) g = { ...f, color: [47, 111, 237] };
    if (tag === 'A' && /^(https?:|mailto:)/i.test(nodo.getAttribute('href') || '')) g = { ...g, enlace: nodo.getAttribute('href'), color: [5, 99, 193], subrayado: true };
    for (const h of nodo.childNodes) this.atomos(h, g, out);
  }

  estilo(f) {
    const tam = (f.tam || 10.5) * (f.sup || f.sub ? 0.7 : 1) * (f.code ? 0.92 : 1);
    return { fuente: f.code ? 4 : (f.b ? 1 : 0) | (f.i ? 2 : 0), tam, color: f.color || [34, 34, 34], enlace: f.enlace, marca: f.marca, code: f.code, tachado: f.tachado, subrayado: f.subrayado, dy: f.sup ? tam * 0.45 : f.sub ? -tam * 0.2 : 0 };
  }

  anchoAtomo(a) {
    if (a.w !== undefined) return a.w;
    if (a.tipo === 'caja') return a.tam * 1.1;
    if (a.tipo === 'pal' || a.tipo === 'esp') return medir(a.t, a.fuente, a.tam);
    return 0;
  }

  // Reparte los átomos en líneas de `ancho` puntos.
  lineas(atomos, ancho) {
    const lineas = [];
    let cur = { items: [], w: 0 };
    const cerrar = () => {
      while (cur.items.length && cur.items[cur.items.length - 1].tipo === 'esp') cur.w -= cur.items.pop().w;
      lineas.push(cur);
      cur = { items: [], w: 0 };
    };
    for (const a of atomos) {
      if (a.tipo === 'br') { cerrar(); continue; }
      a.w = this.anchoAtomo(a);
      if (a.tipo === 'img') {
        if (cur.items.length) cerrar();
        const maxH = this.limite - PDF.M - 10;
        let w = Math.min(a.ancho, ancho); let h = w * (a.d.alto / a.d.ancho);
        if (h > maxH) { h = maxH; w = h * (a.d.ancho / a.d.alto); }
        lineas.push({ items: [{ ...a, w, h }], w, imagen: true, h });
        continue;
      }
      if (a.tipo === 'esp') { if (cur.items.length && cur.w + a.w <= ancho) { cur.items.push(a); cur.w += a.w; } else if (cur.items.length) cerrar(); continue; }
      if (a.w > ancho) { // palabra más ancha que la línea: se corta
        let resto = a.t;
        while (resto) {
          let n = resto.length;
          while (n > 1 && medir(resto.slice(0, n), a.fuente, a.tam) > ancho - cur.w) n--;
          const trozo = { ...a, t: resto.slice(0, n) }; trozo.w = medir(trozo.t, a.fuente, a.tam);
          if (cur.w + trozo.w > ancho && cur.items.length) cerrar();
          cur.items.push(trozo); cur.w += trozo.w;
          resto = resto.slice(n);
          if (resto) cerrar();
        }
        continue;
      }
      if (cur.w + a.w > ancho && cur.items.some((i) => i.tipo !== 'esp')) cerrar();
      cur.items.push(a); cur.w += a.w;
    }
    if (cur.items.length || !lineas.length) cerrar();
    return lineas;
  }

  alturaLinea(l, tamMin = 0) {
    if (l.imagen) return l.h + 4;
    return Math.max(tamMin, 10.5, ...l.items.map((i) => i.tam || 0)) * 1.38;
  }

  // Dibuja una línea con su esquina superior izquierda en (x, y).
  dibujarLinea(l, x, y, alto) {
    const ops = this.pagina.ops;
    if (!l.items.length) return;
    if (l.imagen) {
      const it = l.items[0];
      const id = this.registrarImagen(it.d);
      ops.push(`q ${num(it.w)} 0 0 ${num(it.h)} ${num(x)} ${num(PDF.H - y - 2 - it.h)} cm /Im${id} Do Q`);
      return;
    }
    const tamMax = Math.max(...l.items.map((i) => i.tam || 0));
    const base = y + tamMax * 1.08 + (alto - tamMax * 1.38) / 2;
    let cx = x;
    for (const a of l.items) {
      const w = a.w;
      const by = base - (a.dy || 0);
      if (a.tipo === 'caja') {
        const lado = a.tam * 0.85;
        ops.push(`0.4 G 0.7 w ${num(cx + 1)} ${num(PDF.H - by - 0.1)} ${num(lado)} ${num(lado)} re S`);
        if (a.marcada) ops.push(`0.18 0.6 0.25 RG 1.2 w ${num(cx + 2.4)} ${num(PDF.H - by + lado * 0.45)} m ${num(cx + lado * 0.45 + 1)} ${num(PDF.H - by + lado * 0.15)} l ${num(cx + lado + 0.2)} ${num(PDF.H - by + lado * 0.85)} l S`);
      } else {
        if (a.marca) ops.push(`1 0.95 0.55 rg ${num(cx)} ${num(PDF.H - by - a.tam * 0.25)} ${num(w)} ${num(a.tam * 1.1)} re f`);
        else if (a.code) ops.push(`0.93 0.93 0.93 rg ${num(cx)} ${num(PDF.H - by - a.tam * 0.25)} ${num(w)} ${num(a.tam * 1.1)} re f`);
        if (a.tipo === 'pal') ops.push(`BT /F${a.fuente + 1} ${num(a.tam)} Tf ${color(a.color)} rg ${num(cx)} ${num(PDF.H - by)} Td <${hexa(winAnsi(a.t))}> Tj ET`);
        if (a.tachado) ops.push(`${color(a.color)} RG 0.6 w ${num(cx)} ${num(PDF.H - by + a.tam * 0.3)} m ${num(cx + w)} ${num(PDF.H - by + a.tam * 0.3)} l S`);
        if (a.subrayado && a.tipo === 'pal') ops.push(`${color(a.color)} RG 0.5 w ${num(cx)} ${num(PDF.H - by - 1.5)} m ${num(cx + w)} ${num(PDF.H - by - 1.5)} l S`);
        if (a.enlace) this.pagina.enlaces.push({ rect: [cx, PDF.H - by - a.tam * 0.25, cx + w, PDF.H - by + a.tam * 0.95], url: a.enlace });
      }
      cx += w;
    }
  }

  registrarImagen(d) {
    let i = this.usadas.indexOf(d);
    if (i < 0) { this.usadas.push(d); i = this.usadas.length - 1; }
    if (!this.pagina.imagenes) this.pagina.imagenes = new Set();
    this.pagina.imagenes.add(i + 1);
    return i + 1;
  }

  // Un párrafo de átomos con sangría y marcador opcional (viñeta o número).
  parrafo(atomos, { sangria = 0, antes = 0, despues = 5, marcador = null, tamMin = 0, juntoSig = 0 } = {}) {
    const x0 = this.x + sangria;
    const lins = this.lineas(atomos, this.ancho - sangria);
    if (!lins.length) return;
    this.espacio(antes);
    const altos = lins.map((l) => this.alturaLinea(l, tamMin));
    if (this.y + altos[0] + (lins.length > 1 ? altos[1] : 0) + juntoSig > this.limite) this.nueva();
    lins.forEach((l, i) => {
      if (this.y + altos[i] > this.limite) this.nueva();
      this.fondo(this.y, this.y + altos[i]);
      if (i === 0 && marcador) {
        const m = { tipo: 'pal', t: marcador.t, fuente: marcador.fuente ?? 0, tam: marcador.tam ?? 10.5, color: [80, 80, 80] };
        m.w = medir(m.t, m.fuente, m.tam);
        this.dibujarLinea({ items: [m] }, x0 - m.w - 5, this.y, altos[i]);
      }
      this.dibujarLinea(l, x0, this.y, altos[i]);
      this.y += altos[i];
    });
    this.espacio(despues);
  }

  inlineDe(nodos, f = {}) { const out = []; for (const n of nodos) this.atomos(n, f, out); return out; }

  bloques(padre) {
    let pend = [];
    const vaciar = () => {
      if (!pend.length) return;
      const at = this.inlineDe(pend);
      if (at.some((a) => a.tipo !== 'esp')) this.parrafo(at);
      pend = [];
    };
    for (const n of padre.childNodes) {
      if (n.nodeType === 1 && BLOQUES.has(n.tagName)) { vaciar(); this.bloque(n); } else pend.push(n);
    }
    vaciar();
  }

  contenedor(deco, fn) {
    const d = { x: this.x, ancho: this.ancho, ...deco };
    const x = this.x; const ancho = this.ancho;
    this.deco.push(d);
    this.x = x + (deco.sangria ?? 12); this.ancho = ancho - (deco.sangria ?? 12);
    try { fn(); } finally { this.deco.pop(); this.x = x; this.ancho = ancho; }
  }

  bloque(n) {
    const tag = n.tagName;
    if (/^H[1-6]$/.test(tag)) {
      const nivel = Number(tag[1]);
      const at = this.inlineDe(n.childNodes, { b: true, tam: TAM_TITULO[nivel], color: AZUL });
      this.espacio(nivel === 1 ? 10 : 7);
      const texto = n.textContent.trim();
      if (texto) this.indices.push({ nivel, texto, pagina: this.paginas.length - 1, y: this.y });
      const pag0 = this.paginas.length;
      this.parrafo(at, { despues: 4, juntoSig: 30 });
      // si el título se movió a otra página por «juntoSig», el marcador debe apuntar a la nueva
      if (texto && this.paginas.length !== pag0) { const ult = this.indices[this.indices.length - 1]; ult.pagina = pag0; ult.y = PDF.M; }
      return;
    }
    if (tag === 'P') { this.parrafo(this.inlineDe(n.childNodes)); return; }
    if (tag === 'UL' || tag === 'OL') { this.lista(n, 0); this.espacio(3); return; }
    if (tag === 'BLOCKQUOTE') { this.contenedor({ barra: [187, 187, 187], sangria: 12 }, () => this.bloques(n)); return; }
    if (tag === 'HR') { this.espacio(6); this.pagina.ops.push(`0.7 G 0.8 w ${num(this.x)} ${num(PDF.H - this.y)} m ${num(this.x + this.ancho)} ${num(PDF.H - this.y)} l S`); this.espacio(8); return; }
    if (tag === 'PRE') { this.codigo(n.textContent); return; }
    if (tag === 'TABLE') { this.tabla(n); return; }
    if (n.classList.contains('callout')) { this.llamada(n); return; }
    if (n.classList.contains('embed-nota')) {
      const cab = n.querySelector('.embed-cab')?.textContent.trim();
      const cuerpo = n.querySelector('.embed-cuerpo');
      this.contenedor({ barra: [47, 111, 237], sangria: 12 }, () => {
        if (cab) this.parrafo(this.inlineDe([document.createTextNode(cab)], { i: true, tam: 8.5, color: [110, 110, 110] }), { despues: 2 });
        if (cuerpo) this.bloques(cuerpo);
      });
      return;
    }
    if (tag === 'SUMMARY' || tag === 'LI') { this.parrafo(this.inlineDe(n.childNodes)); return; }
    this.bloques(n);
  }

  codigo(texto) {
    const lineasTxt = texto.replace(/\n$/, '').split('\n');
    const tam = 8.6; const ancho = this.ancho - 16;
    const porLinea = Math.max(10, Math.floor(ancho / (tam * 0.6)));
    const trozos = lineasTxt.flatMap((l) => { l = l.replace(/\t/g, '    '); const r = []; do { r.push(l.slice(0, porLinea)); l = l.slice(porLinea); } while (l); return r; });
    this.espacio(2);
    this.contenedor({ bg: [244, 244, 244], sangria: 8 }, () => {
      this.espacio(5);
      for (const t of trozos) {
        const a = [{ tipo: 'pal', t: t || ' ', fuente: 4, tam, color: [40, 40, 40] }];
        const l = this.lineas(a, this.ancho + 100)[0];
        const alto = tam * 1.35;
        if (this.y + alto > this.limite) this.nueva();
        this.fondo(this.y, this.y + alto);
        this.dibujarLinea(l, this.x, this.y, alto);
        this.y += alto;
      }
      this.espacio(5);
    });
    this.espacio(5);
  }

  lista(ul, nivel) {
    const ordenada = ul.tagName === 'OL';
    let n = parseInt(ul.getAttribute('start') || '1', 10) || 1;
    const sangria = 16 + nivel * 16;
    for (const li of ul.children) {
      if (li.tagName !== 'LI') continue;
      const marcador = ordenada ? { t: `${n++}.` } : { t: nivel % 2 ? '-' : '•', fuente: 0 };
      let linea = []; let primero = true;
      const vaciar = () => {
        if (!linea.length || linea.every((c) => c.nodeType === 3 && !c.nodeValue.trim())) { linea = []; return; }
        this.parrafo(this.inlineDe(linea), { sangria, marcador: primero ? marcador : null, despues: 2 });
        primero = false; linea = [];
      };
      for (const c of li.childNodes) {
        if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) { vaciar(); this.lista(c, nivel + 1); }
        else if (c.nodeType === 1 && c.tagName === 'P') { linea.push(...c.childNodes); vaciar(); }
        else if (c.nodeType === 1 && BLOQUES.has(c.tagName)) { vaciar(); const x = this.x; const a = this.ancho; this.x += sangria; this.ancho -= sangria; this.bloque(c); this.x = x; this.ancho = a; }
        else linea.push(c);
      }
      vaciar();
    }
  }

  llamada(n) {
    const rgb = (n.dataset.rgb || COLOR_LLAMADA).split(',').map(Number);
    const titulo = n.querySelector('.callout-titulo')?.textContent.trim() || '';
    const cuerpo = n.querySelector('.callout-cuerpo');
    this.espacio(4);
    this.contenedor({ bg: mezclaBlanco(rgb, 0.11), barra: rgb, sangria: 12 }, () => {
      this.espacio(5);
      this.parrafo(this.inlineDe([document.createTextNode(titulo)], { b: true, color: rgb }), { despues: 3, juntoSig: 20 });
      if (cuerpo) this.bloques(cuerpo);
      this.espacio(3);
    });
    this.espacio(6);
  }

  tabla(t) {
    const filas = [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => ({ cab: c.tagName === 'TH', at: this.inlineDe(c.childNodes, c.tagName === 'TH' ? { b: true } : {}) })));
    const ncol = Math.max(1, ...filas.map((f) => f.length));
    const pad = 4;
    const deseado = Array.from({ length: ncol }, (_, i) => Math.max(40, ...filas.map((f) => (f[i] ? f[i].at.reduce((s, a) => s + this.anchoAtomo(a), 0) + pad * 2 : 0))));
    const total = deseado.reduce((a, b) => a + b, 0);
    const k = total > this.ancho ? this.ancho / total : 1;
    const anchos = deseado.map((d) => Math.max(36, d * k));
    const suma = anchos.reduce((a, b) => a + b, 0);
    const factor = suma > this.ancho ? this.ancho / suma : 1;
    const cols = anchos.map((a) => a * factor);
    this.espacio(3);
    for (const fila of filas) {
      const hechas = fila.map((c, i) => this.lineas(c.at.map((a) => ({ ...a })), cols[i] - pad * 2));
      const altos = hechas.map((ls) => ls.reduce((s, l) => s + this.alturaLinea(l), 0));
      const alto = Math.max(14, ...altos) + pad * 2 - 2;
      // La cabecera no se queda sola al pie de una página, y se repite al saltar de página.
      const esCab = fila === filas[0] && fila.every((c) => c.cab);
      if (this.y + alto + (esCab ? 24 : 0) > this.limite) this.nueva();
      let cx = this.x;
      fila.forEach((c, i) => {
        if (c.cab) this.pagina.ops.push(`0.95 0.95 0.95 rg ${num(cx)} ${num(PDF.H - this.y - alto)} ${num(cols[i])} ${num(alto)} re f`);
        this.pagina.ops.push(`0.72 G 0.5 w ${num(cx)} ${num(PDF.H - this.y - alto)} ${num(cols[i])} ${num(alto)} re S`);
        let yy = this.y + pad - 1;
        for (const l of hechas[i]) { const h = this.alturaLinea(l); this.dibujarLinea(l, cx + pad, yy, h); yy += h; }
        cx += cols[i];
      });
      this.y += alto;
    }
    this.espacio(8);
  }

  // ---- Escritura del archivo ----
  async construir() {
    const trozos = []; const offsets = []; let pos = 0;
    const escribir = (b) => { const u = typeof b === 'string' ? Uint8Array.from(b, (c) => c.charCodeAt(0) & 0xFF) : b; trozos.push(u); pos += u.length; };
    let siguiente = 0;
    const reservar = () => ++siguiente;
    const objeto = (id, cuerpo) => { offsets[id] = pos; escribir(`${id} 0 obj\n`); escribir(cuerpo); escribir('\nendobj\n'); };
    const flujo = async (id, dic, datos, comprimirlo = true) => {
      let d = datos; let filtro = '';
      if (comprimirlo) { const c = await comprimir(datos); if (c) { d = c; filtro = '/Filter /FlateDecode '; } }
      offsets[id] = pos; escribir(`${id} 0 obj\n<< ${dic} ${filtro}/Length ${d.length} >>\nstream\n`); escribir(d); escribir('\nendstream\nendobj\n');
    };

    const catalogo = reservar(); const arbol = reservar(); const info = reservar();
    const fuentes = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Courier'].map((n) => ({ id: reservar(), n }));
    escribir('%PDF-1.5\n%\xE2\xE3\xCF\xD3\n');
    for (const f of fuentes) objeto(f.id, `<< /Type /Font /Subtype /Type1 /BaseFont /${f.n} /Encoding /WinAnsiEncoding >>`);

    // Imágenes
    const idsImg = [];
    for (const d of this.usadas) {
      const id = reservar(); idsImg.push(id);
      if (d.jpeg) await flujo(id, `/Type /XObject /Subtype /Image /Width ${d.ancho} /Height ${d.alto} /ColorSpace /${d.comps === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode`, d.jpeg, false);
      else await flujo(id, `/Type /XObject /Subtype /Image /Width ${d.w} /Height ${d.h} /ColorSpace /DeviceRGB /BitsPerComponent 8`, d.rgb, true);
    }

    // Pie de página y páginas
    const total = this.paginas.length;
    const idsPag = this.paginas.map(() => reservar());
    const recursos = `<< /Font << ${fuentes.map((f, i) => `/F${i + 1} ${f.id} 0 R`).join(' ')} >>${idsImg.length ? ` /XObject << ${idsImg.map((id, i) => `/Im${i + 1} ${id} 0 R`).join(' ')} >>` : ''} >>`;
    for (let i = 0; i < total; i++) {
      const pg = this.paginas[i];
      const pie = `${i + 1} / ${total}`;
      const w = medir(pie, 0, 8.5);
      const ops = [...pg.ops, `BT /F1 8.5 Tf 0.5 g ${num((PDF.W - w) / 2)} ${num(PDF.M / 2 - 2)} Td <${hexa(winAnsi(pie))}> Tj ET`].join('\n');
      const cont = reservar();
      await flujo(cont, '', Uint8Array.from(ops, (c) => c.charCodeAt(0) & 0xFF));
      const anots = [];
      for (const e of pg.enlaces) {
        const a = reservar();
        const url = encodeURI(e.url).replace(/[()\\]/g, (c) => `\\${c}`);
        objeto(a, `<< /Type /Annot /Subtype /Link /Rect [${e.rect.map(num).join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${url}) >> >>`);
        anots.push(a);
      }
      objeto(idsPag[i], `<< /Type /Page /Parent ${arbol} 0 R /MediaBox [0 0 ${num(PDF.W)} ${num(PDF.H)}] /Resources ${recursos} /Contents ${cont} 0 R${anots.length ? ` /Annots [${anots.map((a) => `${a} 0 R`).join(' ')}]` : ''} >>`);
    }
    objeto(arbol, `<< /Type /Pages /Kids [${idsPag.map((i) => `${i} 0 R`).join(' ')}] /Count ${total} >>`);

    // Marcadores (índice de encabezados)
    let raizIdx = '';
    if (this.indices.length) {
      const nodos = this.indices.map((e) => ({ ...e, id: reservar(), hijos: [], padre: null }));
      const pila = [];
      const raiz = { hijos: [], id: reservar() };
      for (const n of nodos) {
        while (pila.length && pila[pila.length - 1].nivel >= n.nivel) pila.pop();
        const padre = pila.length ? pila[pila.length - 1] : raiz;
        n.padre = padre; padre.hijos.push(n); pila.push(n);
      }
      const cuenta = (n) => n.hijos.reduce((s, h) => s + 1 + cuenta(h), 0);
      const utf16 = (t) => `FEFF${[...t].map((c) => { const cp = c.codePointAt(0); if (cp > 0xFFFF) { const v = cp - 0x10000; return (0xD800 + (v >> 10)).toString(16).padStart(4, '0') + (0xDC00 + (v & 0x3FF)).toString(16).padStart(4, '0'); } return cp.toString(16).padStart(4, '0'); }).join('')}`;
      for (const n of nodos) {
        const hermanos = n.padre.hijos; const i = hermanos.indexOf(n);
        objeto(n.id, `<< /Title <${utf16(n.texto)}> /Parent ${n.padre.id} 0 R${i > 0 ? ` /Prev ${hermanos[i - 1].id} 0 R` : ''}${i < hermanos.length - 1 ? ` /Next ${hermanos[i + 1].id} 0 R` : ''}${n.hijos.length ? ` /First ${n.hijos[0].id} 0 R /Last ${n.hijos[n.hijos.length - 1].id} 0 R /Count ${cuenta(n)}` : ''} /Dest [${idsPag[n.pagina]} 0 R /XYZ 0 ${num(PDF.H - n.y + 12)} null] >>`);
      }
      objeto(raiz.id, `<< /Type /Outlines /First ${raiz.hijos[0].id} 0 R /Last ${raiz.hijos[raiz.hijos.length - 1].id} 0 R /Count ${cuenta(raiz)} >>`);
      raizIdx = ` /Outlines ${raiz.id} 0 R /PageMode /UseOutlines`;
    }

    const fecha = new Date();
    const d = `D:${fecha.getFullYear()}${String(fecha.getMonth() + 1).padStart(2, '0')}${String(fecha.getDate()).padStart(2, '0')}${String(fecha.getHours()).padStart(2, '0')}${String(fecha.getMinutes()).padStart(2, '0')}${String(fecha.getSeconds()).padStart(2, '0')}`;
    const u16 = (t) => `<FEFF${[...String(t)].map((c) => c.codePointAt(0).toString(16).padStart(4, '0')).join('')}>`;
    objeto(info, `<< /Title ${u16(this.titulo)} /Author ${u16(this.autor || 'DOCText')} /Creator ${u16('DOCText')} /CreationDate (${d}) >>`);
    objeto(catalogo, `<< /Type /Catalog /Pages ${arbol} 0 R${raizIdx} >>`);

    const inicioXref = pos;
    escribir(`xref\n0 ${siguiente + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= siguiente; i++) escribir(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    escribir(`trailer\n<< /Size ${siguiente + 1} /Root ${catalogo} 0 R /Info ${info} 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);
    const salida = new Uint8Array(pos); let o = 0;
    for (const t of trozos) { salida.set(t, o); o += t.length; }
    return salida;
  }
}

async function construirPdf(el, { titulo, autor }) {
  const imagenes = new Map();
  for (const img of el.querySelectorAll('img')) { const d = await imagenParaPdf(img); if (d) imagenes.set(img, d); }
  const c = new ConstructorPdf(imagenes, titulo, autor);
  c.bloques(el);
  return c.construir();
}

// ---------- Plugin ----------

const MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  epub: 'application/epub+zip',
  pdf: 'application/pdf',
  html: 'text/html;charset=utf-8',
};

export default {
  async onload(folio) {
    const opciones = { autor: '', idioma: 'es', propiedades: false, ...(await folio.loadData()) };
    const guardar = () => folio.saveData(opciones);
    const api = folio.exportar;

    const notaActual = () => {
      const p = folio.editor.path();
      if (!p) throw new Error('Abre una nota de la bóveda para exportarla');
      return p;
    };
    const avisar = (t) => folio.notice(t, 2500);

    const exportar = async (formato, ruta = notaActual()) => {
      const titulo = stem(ruta);
      avisar('Exportando…');
      const pintada = await api.render(ruta);
      const base = nombreArchivo(titulo);
      const prep = (soloTexto) => preparar(pintada, { propiedades: opciones.propiedades, soloTexto });
      if (formato === 'html') {
        api.descargar(`${base}.html`, await htmlCompleto(prep(false), titulo, { lenguaje: opciones.idioma }), MIME.html);
      } else if (formato === 'pdf') {
        api.descargar(`${base}.pdf`, await construirPdf(prep(true), { titulo, autor: opciones.autor }), MIME.pdf);
      } else if (formato === 'docx') {
        api.descargar(`${base}.docx`, await construirDocx(prep(true), { titulo, autor: opciones.autor }), MIME.docx);
      } else if (formato === 'epub') {
        api.descargar(`${base}.epub`, await construirEpub([{ titulo, el: prep(true) }], { titulo, autor: opciones.autor, lenguaje: opciones.idioma }), MIME.epub);
      }
      avisar(`Exportado: ${base}.${formato}`);
    };

    // Carpeta entera → un EPUB con una nota por capítulo (en orden alfabético de ruta).
    const exportarCarpeta = async () => {
      const raiz = (() => { const p = folio.editor.path(); return p && p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''; })();
      const carpetas = ['', ...folio.vault.folders()].sort((a, b) => a.localeCompare(b, 'es'));
      const elegida = await folio.ui.suggest(carpetas, { placeholder: 'Carpeta para el EPUB…', label: (c) => c || '(raíz de la bóveda)', detail: (c) => (c === raiz ? 'carpeta de la nota actual' : '') });
      if (elegida == null) return;
      const notas = folio.vault.files().filter((f) => (elegida ? f.startsWith(`${elegida}/`) : true) && !f.split('/').some((p) => p.startsWith('.'))).sort((a, b) => a.localeCompare(b, 'es'));
      if (!notas.length) { avisar('Esa carpeta no tiene notas'); return; }
      avisar(`Exportando ${notas.length} notas…`);
      const docs = [];
      for (const n of notas) docs.push({ titulo: stem(n), el: preparar(await api.render(n), { propiedades: opciones.propiedades, soloTexto: true }), unico: true });
      const titulo = elegida ? elegida.split('/').pop() : (folio.vault.name || 'Bóveda');
      api.descargar(`${nombreArchivo(titulo)}.epub`, await construirEpub(docs, { titulo, autor: opciones.autor, lenguaje: opciones.idioma }), MIME.epub);
      avisar(`Exportado: ${nombreArchivo(titulo)}.epub (${notas.length} notas)`);
    };

    const menu = async () => {
      const ops = [
        { id: 'html', nombre: 'HTML (un solo archivo)', detalle: 'se abre en cualquier navegador' },
        { id: 'pdf', nombre: 'PDF', detalle: 'texto vectorial, índice, enlaces y número de página' },
        { id: 'docx', nombre: 'Word (.docx)', detalle: 'con títulos, listas, tablas e imágenes' },
        { id: 'epub', nombre: 'EPUB', detalle: 'libro electrónico; un capítulo por cada encabezado 1' },
        { id: 'carpeta', nombre: 'Carpeta entera → EPUB', detalle: 'una nota por capítulo' },
      ];
      const op = await folio.ui.suggest(ops, { placeholder: 'Exportar como…', label: (o) => o.nombre, detail: (o) => o.detalle });
      if (!op) return;
      if (op.id === 'carpeta') await exportarCarpeta(); else await exportar(op.id);
    };

    folio.addCommand({ id: 'menu', name: 'Exportar la nota…', icon: '<path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M5 21h14"/>', callback: menu });
    folio.addCommand({ id: 'html', name: 'Exportar a HTML', callback: () => exportar('html') });
    folio.addCommand({ id: 'pdf', name: 'Exportar a PDF', callback: () => exportar('pdf') });
    folio.addCommand({ id: 'docx', name: 'Exportar a Word (.docx)', callback: () => exportar('docx') });
    folio.addCommand({ id: 'epub', name: 'Exportar a EPUB', callback: () => exportar('epub') });
    folio.addCommand({ id: 'epub-carpeta', name: 'Exportar una carpeta a EPUB', callback: exportarCarpeta });

    folio.addSettingTab((el) => {
      el.replaceChildren();
      const fila = (texto, control) => { const f = document.createElement('label'); f.className = 'settings-row'; const t = document.createElement('span'); t.textContent = texto; f.append(t, control); el.appendChild(f); };
      const autor = Object.assign(document.createElement('input'), { type: 'text', value: opciones.autor, placeholder: 'Autor/a (Word y EPUB)' });
      autor.addEventListener('change', () => { opciones.autor = autor.value.trim(); guardar(); });
      fila('Autor/a', autor);
      const idioma = Object.assign(document.createElement('input'), { type: 'text', value: opciones.idioma, size: 5 });
      idioma.addEventListener('change', () => { opciones.idioma = idioma.value.trim() || 'es'; guardar(); });
      fila('Idioma (código, p. ej. es, en)', idioma);
      const props = Object.assign(document.createElement('input'), { type: 'checkbox', checked: opciones.propiedades });
      props.addEventListener('change', () => { opciones.propiedades = props.checked; guardar(); });
      fila('Incluir el bloque de propiedades (YAML)', props);
    });
  },
};
