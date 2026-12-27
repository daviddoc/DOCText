import { settings } from '../core/settings.js';
import MarkdownIt from 'markdown-it';
import { isAdjunto, partirDestino, tipoAdjunto } from '../core/paths.js';
import { tipoLlamada } from './extras-md.js';

// Vista previa: markdown-it + extensiones propias (wikilinks, etiquetas, casillas, propiedades).
const md = new MarkdownIt({ html: false, linkify: true, breaks: true, typographer: false });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// [[destino]] y [[destino|alias]]
md.inline.ruler.before('link', 'wikilink', (state, silent) => {
  const { src, pos } = state;
  if (src.charCodeAt(pos) !== 0x5b || src.charCodeAt(pos + 1) !== 0x5b) return false;
  const fin = src.indexOf(']]', pos + 2);
  if (fin < 0) return false;
  const dentro = src.slice(pos + 2, fin);
  if (!dentro.trim() || dentro.includes('\n')) return false;
  if (!silent) {
    const i = dentro.indexOf('|');
    const tok = state.push('wikilink', '', 0);
    tok.meta = { target: (i < 0 ? dentro : dentro.slice(0, i)).trim(), alias: i < 0 ? null : dentro.slice(i + 1).trim() };
  }
  state.pos = fin + 2;
  return true;
});

md.renderer.rules.wikilink = (tokens, idx, _opts, env) => {
  const { target, alias } = tokens[idx].meta;
  const archivo = target.split('#')[0];
  // [[foto.png]] (sin «!») es un enlace al adjunto: se abre en su visor.
  if (isAdjunto(archivo)) {
    const ruta = env.resolveAdjunto?.(archivo, env.path);
    return `<a role="link" tabindex="0" class="wikilink adj-link${ruta ? '' : ' unresolved'}" data-adj-abrir="${esc(ruta || '')}" data-target="${esc(target)}">${esc(alias || target)}</a>`;
  }
  // resolve ya sabe de nombres con «#»; [[#Encabezado]] sin nota con ese nombre es de la propia nota.
  const existe = env.resolve ? !!env.resolve(target, env.path) || target.trim().startsWith('#') : true;
  return `<a role="link" tabindex="0" class="wikilink${existe ? '' : ' unresolved'}" data-target="${esc(target)}">${esc(alias || target)}</a>`;
};

// #etiqueta (no en mitad de una palabra; al menos un carácter que no sea número)
const RE_TAG = /^#([\p{L}\p{N}_/-]*[\p{L}_/-][\p{L}\p{N}_/-]*)/u;
md.inline.ruler.push('tag', (state, silent) => {
  const { src, pos } = state;
  if (src.charCodeAt(pos) !== 0x23) return false;
  if (pos > 0 && !/[\s(]/.test(src[pos - 1])) return false;
  const m = RE_TAG.exec(src.slice(pos));
  if (!m) return false;
  if (!silent) state.push('tag', '', 0).meta = { tag: m[1] };
  state.pos += m[0].length;
  return true;
});
md.renderer.rules.tag = (tokens, idx) => {
  const { tag } = tokens[idx].meta;
  return `<a role="link" tabindex="0" class="tag" data-tag="${esc(tag)}">#${esc(tag)}</a>`;
};

// Casillas: "- [ ] tarea" → checkbox que recuerda su línea en el archivo (para marcarla desde la lectura)
// Línea de origen de cada bloque (data-sl): sirve para que editar y leer se mantengan en el mismo punto.
md.core.ruler.push('lineas_origen', (state) => {
  const off = state.env.lineOffset || 0;
  for (const t of state.tokens) if (t.map && t.nesting >= 0 && t.type !== 'inline') { t.attrSet('data-sl', String(t.map[0] + off)); t.attrSet('data-sle', String(t.map[1] + off)); }
});

md.core.ruler.after('inline', 'tasks', (state) => {
  const t = state.tokens;
  for (let i = 2; i < t.length; i++) {
    if (t[i].type !== 'inline' || t[i - 1].type !== 'paragraph_open' || t[i - 2].type !== 'list_item_open') continue;
    const m = /^\[([ xX])\]\s/.exec(t[i].content);
    const primero = t[i].children[0];
    if (!m || !primero || primero.type !== 'text') continue;
    const linea = t[i - 2].map[0] + (state.env.lineOffset || 0);
    primero.content = primero.content.slice(4);
    const caja = new state.Token('html_inline', '', 0);
    caja.content = `<input type="checkbox" class="task" data-line="${linea}"${m[1] !== ' ' ? ' checked' : ''}>`;
    t[i].children.unshift(caja);
    t[i - 2].attrJoin('class', `task-item${m[1] !== ' ' ? ' done' : ''}`);
  }
});


// ---------- Resaltado: ==texto== ----------
md.inline.ruler.before('emphasis', 'resaltado', (state, silent) => {
  const { src, pos } = state;
  if (src.charCodeAt(pos) !== 0x3d || src.charCodeAt(pos + 1) !== 0x3d || src.charCodeAt(pos + 2) === 0x3d) return false;
  if (/\s/.test(src[pos + 2] || ' ')) return false;
  let fin = pos + 2;
  for (;;) {
    fin = src.indexOf('==', fin);
    if (fin < 0 || src.charCodeAt(fin - 1) === 0x0a) return false;
    if (/\S/.test(src[fin - 1]) && src.charCodeAt(fin + 2) !== 0x3d) break;
    fin += 2;
  }
  if (src.slice(pos + 2, fin).includes('\n\n')) return false;
  if (!silent) {
    state.push('mark_open', 'mark', 1);
    const max = state.posMax;
    state.pos = pos + 2;
    state.posMax = fin;
    state.md.inline.tokenize(state);
    state.pos = fin + 2;
    state.posMax = max;
    state.push('mark_close', 'mark', -1);
  } else state.pos = fin + 2;
  return true;
});
md.renderer.rules.mark_open = () => '<mark>';
md.renderer.rules.mark_close = () => '</mark>';

// ---------- Adjuntos: ![[foto.png|300]], ![[nota]], ![[nota#Encabezado]] ----------
// «300» o «300x200» (último trozo tras «|») es el tamaño; lo demás es el texto alternativo.
function opcionesDe(partes) {
  let ancho = null, alto = null, alt = '';
  for (const p of partes) {
    const t = p.trim();
    const m = /^(\d+)(?:x(\d+))?$/.exec(t);
    if (m) { ancho = Number(m[1]); alto = m[2] ? Number(m[2]) : null; } else if (t) alt = alt ? `${alt}|${t}` : t;
  }
  return { ancho, alto, alt };
}

export function htmlAdjunto(ruta, { ancho = null, alto = null, alt = '' } = {}) {
  const tipo = tipoAdjunto(ruta);
  const tam = `${ancho ? ` width="${ancho}"` : ''}${alto ? ` height="${alto}"` : ''}`;
  const nombre = esc(ruta.split('/').pop());
  if (tipo === 'imagen') return `<img class="adj adj-img" data-adj="${esc(ruta)}" alt="${esc(alt || nombre)}"${tam} draggable="false">`;
  if (tipo === 'audio') return `<audio class="adj adj-audio" data-adj="${esc(ruta)}" controls preload="none"></audio>`;
  if (tipo === 'video') return `<video class="adj adj-video" data-adj="${esc(ruta)}" controls preload="metadata"${tam}></video>`;
  if (tipo === 'pdf') {
    // Visor propio (pdf.js), nunca el del navegador: falla con páginas locales (blob:null) y Vivaldi bloquea los iframes de PDF.
    if (settings.get('pdfEnLinea', false)) return `<span class="adj-pdf adj-pdf-visor" data-adj-pdf="${esc(ruta)}"></span>`;
    return `<span class="adj-pdf adj-pdf-tarjeta"><a role="link" tabindex="0" class="adj-link pdf-tarjeta" data-adj-abrir="${esc(ruta)}"><span class="pdf-icono">PDF</span><span class="pdf-info"><b>${nombre}</b><small>Pulsa para abrirlo</small></span></a></span>`;
  }
  return `<a role="link" tabindex="0" class="adj-link" data-adj-abrir="${esc(ruta)}">${nombre}</a>`;
}

md.inline.ruler.before('image', 'incrustar', (state, silent) => {
  const { src, pos } = state;
  if (src.charCodeAt(pos) !== 0x21 || src.charCodeAt(pos + 1) !== 0x5b || src.charCodeAt(pos + 2) !== 0x5b) return false;
  const fin = src.indexOf(']]', pos + 3);
  if (fin < 0) return false;
  const dentro = src.slice(pos + 3, fin);
  if (!dentro.trim() || dentro.includes('\n')) return false;
  if (!silent) {
    const partes = dentro.split('|');
    state.push('incrustar', '', 0).meta = { destino: partes[0].trim(), ...opcionesDe(partes.slice(1)) };
  }
  state.pos = fin + 2;
  return true;
});

md.renderer.rules.incrustar = (tokens, idx, _o, env) => {
  const { destino, ancho, alto, alt } = tokens[idx].meta;
  const partido = partirDestino(destino, (x) => (isAdjunto(x) ? env.resolveAdjunto?.(x, env.path) : env.resolve?.(x, env.path)) || null);
  const { archivo, encabezado } = partido;
  if (isAdjunto(archivo)) {
    const ruta = env.resolveAdjunto?.(archivo, env.path);
    return ruta ? htmlAdjunto(ruta, { ancho, alto, alt }) : `<span class="adj-falta">No se encuentra «${esc(archivo)}»</span>`;
  }
  const ruta = archivo ? env.resolve?.(archivo, env.path) : env.path;
  if (!ruta) return `<span class="adj-falta">No se encuentra la nota «${esc(archivo)}»</span>`;
  return `<span class="embed-nota" data-path="${esc(ruta)}" data-heading="${esc(encabezado)}" data-target="${esc(destino)}"></span>`;
};

// Imágenes con sintaxis Markdown: ![texto|300](ruta/foto.png). Las direcciones de internet se dejan como están.
md.renderer.rules.image = (tokens, idx, _o, env) => {
  const tok = tokens[idx];
  const src = tok.attrGet('src') || '';
  const crudo = tok.children?.map((c) => c.content).join('') || tok.content || '';
  const { ancho, alto, alt } = opcionesDe(crudo.split('|'));
  if (/^(https?:|data:|blob:)/i.test(src)) {
    return `<img class="adj" src="${esc(src)}" alt="${esc(alt)}"${ancho ? ` width="${ancho}"` : ''}${alto ? ` height="${alto}"` : ''} loading="lazy">`;
  }
  let destino = src;
  try { destino = decodeURIComponent(src); } catch { /* se deja tal cual */ }
  const ruta = env.resolveAdjunto?.(destino, env.path);
  return ruta ? htmlAdjunto(ruta, { ancho, alto, alt: alt || '' }) : `<span class="adj-falta">No se encuentra «${esc(destino)}»</span>`;
};

// ---------- Llamadas: > [!tipo]± Título ----------
md.core.ruler.after('inline', 'llamadas', (state) => {
  const t = state.tokens;
  for (let i = t.length - 1; i >= 0; i--) {
    if (t[i].type !== 'blockquote_open') continue;
    const p = t[i + 1], inl = t[i + 2];
    if (p?.type !== 'paragraph_open' || inl?.type !== 'inline') continue;
    const m = /^\[!([^\]\s]+)\]([+-]?)[ \t]*/.exec(inl.content);
    const primero = inl.children?.[0];
    if (!m || primero?.type !== 'text' || !primero.content.startsWith('[!')) continue;
    let j = i + 1;
    while (j < t.length && !(t[j].type === 'blockquote_close' && t[j].level === t[i].level)) j++;
    if (j >= t.length) continue;

    const tipo = tipoLlamada(m[1]);
    const conocido = tipo.id === m[1].toLowerCase() || tipo.alias.includes(m[1].toLowerCase());
    const plegable = m[2] !== '';
    const etiqueta = plegable ? 'details' : 'div';
    // Se parte el primer párrafo: la primera línea es el título; el resto es contenido.
    const hijos = inl.children;
    let corte = hijos.findIndex((c) => c.type === 'softbreak' || c.type === 'hardbreak');
    if (corte < 0) corte = hijos.length;
    const titulo = hijos.slice(0, corte);
    titulo[0] = Object.assign(new state.Token('text', '', 0), { content: primero.content.slice(m[0].length) });
    const resto = hijos.slice(corte + 1);
    const tituloHtml = md.renderer.renderInline(titulo, md.options, state.env).trim();
    const nombre = tituloHtml || esc(conocido ? tipo.nombre : m[1].charAt(0).toUpperCase() + m[1].slice(1));

    t[i].tag = etiqueta;
    t[i].attrSet('class', `callout callout-${tipo.id}${plegable ? ' callout-plegable' : ''}`);
    t[i].attrSet('data-callout', m[1].toLowerCase());
    t[i].attrSet('style', `--co: ${tipo.color}`);
    if (m[2] === '+') t[i].attrSet('open', '');
    t[j].tag = etiqueta;

    const cabecera = new state.Token('html_block', '', 0);
    const marcaPlegar = plegable ? '<span class="callout-plegar"></span>' : '';
    cabecera.content = `<${plegable ? 'summary' : 'div'} class="callout-cab"><span class="callout-icono">${tipo.icono}</span><span class="callout-titulo">${nombre}</span>${marcaPlegar}</${plegable ? 'summary' : 'div'}><div class="callout-cuerpo">\n`;
    const cierre = new state.Token('html_block', '', 0);
    cierre.content = '</div>\n';

    if (resto.length) {
      inl.children = resto;
      inl.content = inl.content.split('\n').slice(1).join('\n');
    } else {
      t.splice(i + 1, 3); // sin más texto en ese párrafo: se quita (apertura, texto y cierre)
    }
    t.splice(i + 1, 0, cabecera);
    let k = i + 2;
    while (k < t.length && !(t[k].type === 'blockquote_close' && t[k].level === t[i].level)) k++;
    t.splice(k, 0, cierre);
  }
});

// Enlaces externos en pestaña nueva
const abrirEnlace = md.renderer.rules.link_open || ((tk, i, o, _e, s) => s.renderToken(tk, i, o));
md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
  const href = tokens[idx].attrGet('href') || '';
  if (/^https?:/i.test(href)) { tokens[idx].attrSet('target', '_blank'); tokens[idx].attrSet('rel', 'noopener'); }
  else tokens[idx].attrJoin('class', 'internal');
  return abrirEnlace(tokens, idx, opts, env, self);
};

// Bloques de código con nombre que procesa un plugin (```agenda …```): se deja un hueco y la app lo rellena.
const fenceOriginal = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, idx, opts, env, self) => {
  const tok = tokens[idx];
  // «contador: 300» (con espacio tras los dos puntos) se trata como «contador:300».
  const info = tok.info.trim().replace(/:\s+/, ':').split(/\s+/)[0];
  // «```contador:1000»: se busca el bloque por el nombre entero y, si no existe, por lo que va antes de «:».
  const lang = env.bloques?.has(info) ? info : info.split(':')[0];
  if (lang && env.bloques?.has(lang) && env.fuentes) {
    env.fuentes.push({ lang, info, source: tok.content, line: (tok.map?.[0] ?? 0) + (env.lineOffset || 0) });
    return `<div class="plugin-block" data-lang="${esc(lang)}" data-i="${env.fuentes.length - 1}"></div>`;
  }
  return fenceOriginal(tokens, idx, opts, env, self);
};

// Propiedades YAML al principio del archivo (--- … ---): se muestran como una tabla sencilla.
function separarPropiedades(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  if (!m) return { props: null, cuerpo: src, offset: 0 };
  const props = m[1].split(/\r?\n/).filter((l) => l.includes(':')).map((l) => {
    const i = l.indexOf(':');
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  });
  return { props, cuerpo: src.slice(m[0].length), offset: m[0].split('\n').length - 1 };
}

export function renderMarkdown(src, { resolve, resolveAdjunto, path, bloques, fuentes, sinPropiedades = false, lineaInicial = 0 } = {}) {
  const { props, cuerpo, offset } = sinPropiedades ? { props: null, cuerpo: src, offset: 0 } : separarPropiedades(src);
  let html = '';
  if (props?.length) {
    html += '<div class="props">' + props.map(([k, v]) => `<div class="prop"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('') + '</div>';
  }
  return html + md.render(cuerpo, { resolve, resolveAdjunto, path, lineOffset: offset + lineaInicial, bloques, fuentes });
}

// Marca o desmarca la casilla de la línea indicada. Devuelve el texto nuevo (o null).
export function toggleTask(src, linea) {
  const lineas = src.split('\n');
  const l = lineas[linea];
  if (l === undefined) return null;
  const nueva = l.replace(/^(\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/, (_, pre, marca) => `${pre}[${marca === ' ' ? 'x' : ' '}]`);
  if (nueva === l) return null;
  lineas[linea] = nueva;
  return lineas.join('\n');
}

// Notas muy grandes: se parten en trozos de unos `max` caracteres, cortando en un encabezado o una línea en blanco
// (nunca dentro de un bloque de código), para pintarlos poco a poco sin congelar la pantalla.
export function trocear(src, max = 120000) {
  const trozos = [];
  const lineas = src.split('\n');
  let ini = 0, tam = 0, enCodigo = null, primeraLinea = 0;
  const cerrar = (fin) => { trozos.push({ texto: lineas.slice(primeraLinea, fin).join('\n'), linea: primeraLinea }); primeraLinea = fin; tam = 0; };
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const valla = /^(```|~~~)/.exec(l);
    if (valla) enCodigo = enCodigo === valla[1] ? null : enCodigo || valla[1];
    if (tam >= max && !enCodigo && (l === '' || /^#{1,6}\s/.test(l)) && i > primeraLinea) cerrar(i);
    tam += l.length + 1;
  }
  if (primeraLinea < lineas.length) cerrar(lineas.length);
  void ini;
  return trozos;
}
