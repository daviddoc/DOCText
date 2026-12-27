import { basename, dirname, encabezadoParaEnlace, stem } from '../core/paths.js';
import { parseNote } from '../core/indexer.js';
import { fuzzyScore } from './switcher.js';

// Fuentes de autocompletado para CodeMirror. `app` da acceso a la bóveda, el índice y la nota actual.

// [[nota]], [[nota#encabezado]]
export function wikilinkSource(app) {
  return (context) => {
    const antes = context.matchBefore(/\[\[[^[\]\n]*/);
    if (!antes) return null;
    const q = antes.text.slice(2);
    if (q.includes('|')) return null;
    const vault = app.vault;
    const desde = app.current?.doc.path || '';
    const cerrar = (view, from, to, texto) => {
      const yaCierra = view.state.sliceDoc(to, to + 2) === ']]';
      view.dispatch({
        changes: { from, to, insert: texto + (yaCierra ? '' : ']]') },
        selection: { anchor: from + texto.length + 2 },
      });
    };

    // Encabezados: [[Nota#…  o  [[#…  (nota actual). Un nombre de nota puede llevar «#» (notas con nombre de
    // etiqueta, como «#-ABIERT·cur»): se busca el corte en la «#» que deja delante una nota que existe.
    const almohadilla = q.indexOf('#');
    if (almohadilla >= 0) {
      let corte = -1;
      for (let i = q.lastIndexOf('#'); i > 0; i = q.lastIndexOf('#', i - 1)) if (vault?.resolve(q.slice(0, i), desde)) { corte = i; break; }
      if (corte < 0 && almohadilla > 0) corte = almohadilla;
      const archivo = corte > 0 ? q.slice(0, corte) : '';
      const buscado = corte > 0 ? q.slice(corte + 1) : q.slice(1);
      let encabezados;
      if (!archivo) encabezados = parseNote(context.state.doc.toString()).headings;
      else {
        const p = vault?.resolve(archivo, desde);
        encabezados = p ? app.index?.headings(p) || [] : [];
      }
      const deEncabezado = encabezados
        .map((h) => ({ h, s: fuzzyScore(buscado, h.text) }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => (buscado ? b.s - a.s : a.h.line - b.h.line))
        .slice(0, 50)
        .map(({ h }) => ({
          label: h.text,
          detail: `H${h.level}`,
          type: 'heading',
          apply: (view, _c, from, to) => cerrar(view, from, to, `${archivo}#${encabezadoParaEnlace(h.text)}`),
        }));
      // Notas cuyo nombre lleva «#» y encaja con lo escrito.
      const deNota = !vault ? [] : vault.files
        .filter((f) => stem(f).includes('#') && f !== desde)
        .map((f) => ({ f, s: fuzzyScore(q, stem(f)) }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 30)
        .map(({ f }) => ({ label: stem(f), detail: dirname(f) || 'nota', type: 'note', apply: (view, _c, from, to) => cerrar(view, from, to, vault.linkText(f)) }));
      return { from: antes.from + 2, options: [...deNota, ...deEncabezado], filter: false };
    }

    if (!vault) return null;
    const options = vault.files
      .map((f) => ({ f, s: Math.max(fuzzyScore(q, stem(f)) * 1.5, fuzzyScore(q, f)) }))
      .filter((x) => x.s >= 0 && x.f !== desde)
      .sort((a, b) => b.s - a.s)
      .slice(0, 50)
      .map(({ f }) => ({
        label: stem(f),
        detail: dirname(f),
        type: 'note',
        apply: (view, _c, from, to) => cerrar(view, from, to, vault.linkText(f)),
      }));
    // Imágenes, audio, vídeo y PDF: también se pueden enlazar o incrustar ([[foto.png]], ![[foto.png]]).
    const adjuntos = (vault.attachments || [])
      .map((a) => ({ a, s: Math.max(fuzzyScore(q, basename(a)) * 1.2, fuzzyScore(q, a)) }))
      .filter((x) => x.s >= 0 && q)
      .sort((x, y) => y.s - x.s)
      .slice(0, 20)
      .map(({ a }) => ({
        label: basename(a),
        detail: dirname(a),
        type: 'adjunto',
        apply: (view, _c, from, to) => cerrar(view, from, to, vault.attachmentLinkText(a)),
      }));
    return { from: antes.from + 2, options: [...options, ...adjuntos], filter: false };
  };
}

// #etiqueta (no al principio de un encabezado: «# » lleva espacio y cierra la lista)
export function tagSource(app) {
  return (context) => {
    const antes = context.matchBefore(/(?:^|[\s(])#[\p{L}\p{N}_/-]*$/u);
    const base = app.perfil?.etiquetas || [];
    if (!antes || (!app.index && !base.length)) return null;
    const hash = antes.text.indexOf('#');
    const q = antes.text.slice(hash + 1);
    if (!q && !context.explicit) {
      // Con solo «#» al principio de línea, probablemente es un encabezado: no molestar.
      const linea = context.state.doc.lineAt(context.pos);
      if (context.pos - linea.from <= 1) return null;
    }
    // Etiquetas de las notas y etiquetas base del perfil (.doctext/etiquetas.md), aunque ninguna nota las use.
    const deNotas = app.index ? app.index.tags() : [];
    const vistas = new Set(deNotas.map((t) => t.tag.toLowerCase()));
    const formaBase = new Map(base.map((t) => [t.toLowerCase(), t]));
    const todas = [...deNotas.map((t) => ({ ...t, tag: formaBase.get(t.tag.toLowerCase()) || t.tag })), ...base.filter((t) => !vistas.has(t.toLowerCase())).map((tag) => ({ tag, count: 0 }))];
    const options = todas
      .map((t) => ({ t, s: fuzzyScore(q, t.tag) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s || b.t.count - a.t.count)
      .slice(0, 50)
      .map(({ t }) => ({ label: t.tag, detail: t.count ? `${t.count}` : 'base', type: 'tag' }));
    if (!options.length) return null;
    return { from: antes.from + hash + 1, options, filter: false };
  };
}

// «```co…» al principio de una línea: sugiere los bloques de los plugins que lo piden (p. ej. «contador:280»)
// y, al elegir, escribe el bloque entero con el cursor dentro.
export function bloqueSource(app) {
  return (context) => {
    const antes = context.matchBefore(/^ {0,3}(?:`{3,}|~{3,})[\w:-]+$/);
    if (!antes) return null;
    const valla = /^ {0,3}(`{3,}|~{3,})/.exec(antes.text)[1];
    const q = antes.text.slice(antes.text.indexOf(valla) + valla.length).toLowerCase();
    const vistos = new Set();
    const opciones = [];
    for (const b of app.plugins?.registros('bloques') || []) {
      if (!b.plantilla || vistos.has(b.lang)) continue;
      vistos.add(b.lang);
      const texto = typeof b.plantilla === 'function' ? String(b.plantilla()) : String(b.plantilla);
      if (!b.lang.toLowerCase().startsWith(q.split(':')[0])) continue;
      opciones.push({
        label: `${valla}${texto}`,
        detail: b.descripcion,
        type: 'keyword',
        apply: (view, _c, from, to) => {
          const sangria = /^ */.exec(antes.text)[0];
          const abre = `${sangria}${valla}${texto}\n`;
          view.dispatch({
            changes: { from: antes.from, to, insert: `${abre}${sangria}\n${sangria}${valla}` },
            selection: { anchor: antes.from + abre.length + sangria.length },
            userEvent: 'input.complete',
          });
        },
      });
    }
    if (!opciones.length) return null;
    return { from: antes.from + /^ */.exec(antes.text)[0].length, options: opciones, filter: false };
  };
}
