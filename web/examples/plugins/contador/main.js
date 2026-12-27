// Contador de caracteres para DOCText (API 1.5).
//
// Un bloque de código cuya primera línea lleve «contador:MÁXIMO» cuenta lo que hay dentro:
//
//   ```contador:280
//   Texto del post…
//   ```
//
// Se ve de tres formas: en la barra de estado (el bloque donde tienes el cursor o, si estás fuera, el más cercano), como una etiqueta tras las comillas
// de cierre del bloque (así también se ve en el móvil y con varios bloques) y en la vista de lectura.
// Colores: verde por debajo del 60 %, naranja desde el 60 %, amarillo desde el 80 %, rojo desde el 90 %;
// si se pasa del máximo, fondo rojo y letra negra. Se cuentan caracteres (no bytes); cada salto de línea cuenta uno.
// «Insertar contador» (paleta, botón o Ctrl+Alt+I) crea el bloque; con texto seleccionado, lo mete dentro.
// Al escribir «```co» también se sugiere. El botón ⧉ copia el texto del bloque (para pegarlo en X, por ejemplo).

const ABRE = /^( {0,3})(`{3,}|~{3,})[ \t]*([^\n]*)$/;
const CONTADOR = /^contador:\s*(\d+)\s*$/; // vale «contador:300» y «contador: 300»

export const nivel = (n, max) => {
  const r = max > 0 ? n / max : (n > 0 ? 2 : 0);
  if (r > 1) return 'pasado';
  if (r >= 0.9) return 'rojo';
  if (r >= 0.8) return 'amarillo';
  if (r >= 0.6) return 'naranja';
  return 'verde';
};

export const contar = (texto) => [...texto].length;

// Posición (en unidades del texto) tras los primeros `max` caracteres: desde ahí, lo que sobra.
export const corte = (texto, max) => {
  let i = 0, k = 0;
  for (const ch of texto) { if (k >= max) break; i += ch.length; k++; }
  return i;
};

// Bloques «contador:N» de un documento de CodeMirror: [{ max, n, apertura:{from,to}, cierre|null, cuerpo:{from,to} }]
export function bloques(doc) {
  const out = [];
  for (let i = 1; i <= doc.lines; i++) {
    const m = ABRE.exec(doc.line(i).text);
    if (!m) continue;
    const valla = m[2], info = m[3].trim();
    const cierre = new RegExp(`^ {0,3}${valla[0] === '`' ? '`' : '~'}{${valla.length},}[ \\t]*$`);
    let j = i + 1;
    while (j <= doc.lines && !cierre.test(doc.line(j).text)) j++;
    const c = CONTADOR.exec(info);
    if (c) {
      const apertura = doc.line(i);
      const ultima = Math.min(j - 1, doc.lines);
      const cuerpo = ultima >= i + 1 ? { from: doc.line(i + 1).from, to: doc.line(ultima).to } : { from: apertura.to, to: apertura.to };
      out.push({
        max: Number(c[1]), n: contar(doc.sliceString(cuerpo.from, cuerpo.to)),
        apertura: { from: apertura.from, to: apertura.to },
        cierre: j <= doc.lines ? { from: doc.line(j).from, to: doc.line(j).to } : null,
        cuerpo, finLinea: Math.min(j, doc.lines),
      });
    }
    i = j; // sigue después del cierre: dentro de un bloque no se buscan más
  }
  return out;
}

const CSS = `
.ctr { --ctr: #2f9e44; display: inline-block; margin-left: 10px; padding: 0 7px; border-radius: 9px; font: 600 11.5px/1.7 var(--font-ui, sans-serif); font-variant-numeric: tabular-nums; color: var(--ctr); border: 1px solid currentColor; user-select: none; vertical-align: baseline; }
.ctr.naranja { --ctr: #f08c00; } .ctr.amarillo { --ctr: #d9a900; } .ctr.rojo { --ctr: #e03131; }
.ctr.pasado { background: #e03131; color: #000; border-color: #e03131; }
.ctr-estado { font-weight: 600; font-variant-numeric: tabular-nums; padding: 0 6px; border-radius: 4px; }
.ctr-estado.verde { color: #2f9e44; } .ctr-estado.naranja { color: #f08c00; } .ctr-estado.amarillo { color: #d9a900; } .ctr-estado.rojo { color: #e03131; }
.ctr-estado.pasado { background: #e03131; color: #000; }
.ctr-estado.fuera { opacity: .7; }
.ctr-bloque { position: relative; margin: 1em 0; }
.ctr-bloque pre { margin: 0; }
.ctr-bloque .ctr { position: absolute; top: 6px; right: 38px; margin: 0; background: var(--bg, #fff); }
.ctr-bloque .ctr.pasado { background: #e03131; }
.ctr-copiar { display: inline-grid; place-items: center; width: 22px; height: 22px; margin-left: 4px; padding: 0; border: 1px solid var(--border, #ccc); border-radius: 6px; background: var(--bg, #fff); color: var(--text-muted, #666); cursor: pointer; vertical-align: middle; font: 13px/1 var(--font-ui, sans-serif); }
.ctr-copiar:hover { color: var(--accent, #55f); border-color: currentColor; }
.ctr-copiar.hecho { color: #2f9e44; border-color: currentColor; }
.ctr-bloque .ctr-copiar { position: absolute; top: 6px; right: 8px; }
.ctr-exceso { background: rgba(224, 49, 49, .28); box-shadow: inset 0 -2px 0 #e03131; border-radius: 2px; }
`;

const dist = (pos, x, fin) => (pos < x.apertura.from ? x.apertura.from - pos : pos > fin(x) ? pos - fin(x) : 0);

export default {
  async onload(folio) {
    // Dónde se muestra el contador: «ambos» (editor y barra inferior), «editor» (solo junto al bloque) o «barra» (solo abajo).
    // marcarExceso: los caracteres que pasan del máximo se ven en rojo (editor y lectura).
    const opciones = { ubicacion: 'ambos', marcarExceso: true, ...(await folio.loadData()) };
    const enEditor = () => opciones.ubicacion !== 'barra';
    const enBarra = () => opciones.ubicacion !== 'editor';
    let version = 0;
    const { Decoration, WidgetType, ViewPlugin } = folio.cm.view;
    const estilo = document.createElement('style');
    estilo.textContent = CSS;
    document.head.appendChild(estilo);
    folio.register(() => estilo.remove());

    const etiqueta = (n, max) => {
      const e = document.createElement('span');
      e.className = `ctr ${nivel(n, max)}`;
      e.textContent = `${n}/${max}`;
      e.title = `${n} de ${max} caracteres${max ? ` (${Math.round((n / max) * 100)} %)` : ''}`;
      return e;
    };

    // Botón que copia el texto del bloque. texto() se llama al pulsar (así copia lo que hay en ese momento).
    const botonCopiar = (texto) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctr-copiar';
      b.textContent = '⧉';
      b.title = 'Copiar el texto del bloque';
      b.setAttribute('aria-label', 'Copiar el texto del bloque');
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', async (e) => {
        e.preventDefault(); e.stopPropagation();
        try {
          await navigator.clipboard.writeText(texto());
          b.classList.add('hecho'); b.textContent = '✓';
          setTimeout(() => { b.classList.remove('hecho'); b.textContent = '⧉'; }, 1200);
        } catch { folio.notice('No se pudo copiar'); }
      });
      return b;
    };

    class Etiqueta extends WidgetType {
      constructor(n, max, desde) { super(); this.n = n; this.max = max; this.desde = desde; }
      eq(o) { return o.n === this.n && o.max === this.max && o.desde === this.desde; }
      toDOM(view) {
        const caja = document.createElement('span');
        caja.appendChild(etiqueta(this.n, this.max));
        caja.appendChild(botonCopiar(() => {
          const b = bloques(view.state.doc).find((x) => x.apertura.from === this.desde);
          return b ? view.state.doc.sliceString(b.cuerpo.from, b.cuerpo.to) : '';
        }));
        return caja;
      }
      ignoreEvent() { return true; }
    }

    // Barra de estado: el bloque en el que está el cursor del editor activo.
    const estado = folio.addStatusBarItem();
    const mostrar = (view) => {
      estado.className = 'st-plugin';
      estado.textContent = '';
      estado.style.display = enBarra() ? '' : 'none';
      if (!view || !enBarra()) return;
      const doc = view.state.doc;
      const todos = bloques(doc);
      if (!todos.length) return;
      // El bloque donde está el cursor; si está fuera de todos, el más cercano (se ve un poco atenuado).
      const head = view.state.selection.main.head;
      const fin = (x) => (x.cierre ? x.cierre.to : doc.length);
      let b = todos.find((x) => head >= x.apertura.from && head <= fin(x));
      const dentro = !!b;
      if (!b) b = todos.reduce((m, x) => (dist(head, x, fin) < dist(head, m, fin) ? x : m));
      estado.className = `st-plugin ctr-estado ${nivel(b.n, b.max)}${dentro ? '' : ' fuera'}`;
      estado.textContent = `${b.n}/${b.max}`;
      estado.title = `${dentro ? 'Contador' : 'Contador del bloque más cercano'}: ${b.n} de ${b.max} caracteres`;
    };

    const exceso = Decoration.mark({ class: 'ctr-exceso', attributes: { title: 'Pasa del máximo' } });
    const construir = (view) => {
      const marcas = [];
      for (const b of bloques(view.state.doc)) {
        // Lo que pasa del máximo, en rojo.
        if (opciones.marcarExceso && b.n > b.max) {
          const desde = b.cuerpo.from + corte(view.state.doc.sliceString(b.cuerpo.from, b.cuerpo.to), b.max);
          if (desde < b.cuerpo.to) marcas.push(exceso.range(desde, b.cuerpo.to));
        }
        // La etiqueta va al final del bloque (tras las comillas de cierre; si falta el cierre, tras la última línea).
        if (enEditor()) marcas.push(Decoration.widget({ widget: new Etiqueta(b.n, b.max, b.apertura.from), side: 1 }).range(b.cierre ? b.cierre.to : b.cuerpo.to));
      }
      return Decoration.set(marcas, true);
    };

    folio.registerEditorExtension(ViewPlugin.fromClass(class {
      constructor(view) { this.decorations = construir(view); this.version = version; }
      update(u) {
        if (u.docChanged || this.version !== version) { this.version = version; this.decorations = construir(u.view); }
        if (u.docChanged || u.selectionSet || u.focusChanged) if (u.view.hasFocus || u.selectionSet) mostrar(u.view);
      }
    }, { decorations: (v) => v.decorations }));

    // Al cambiar de nota o de panel se refresca la barra de estado con el editor activo.
    const activo = () => (folio.app.current ? folio.app.editor.view : null);
    folio.on('file-open', () => setTimeout(() => mostrar(activo()), 60));
    mostrar(activo());

    folio.addSettingTab((el) => {
      el.replaceChildren();
      const fila = document.createElement('label');
      fila.className = 'settings-row';
      const t = document.createElement('span');
      t.textContent = 'Dónde mostrar el contador';
      const sel = document.createElement('select');
      [['ambos', 'En el editor y en la barra inferior'], ['editor', 'Solo en el editor (junto al bloque)'], ['barra', 'Solo en la barra inferior']].forEach(([v, n]) => sel.appendChild(Object.assign(document.createElement('option'), { value: v, textContent: n, selected: opciones.ubicacion === v })));
      sel.addEventListener('change', () => {
        opciones.ubicacion = sel.value;
        folio.saveData(opciones);
        version++;
        const v = activo();
        if (v) v.dispatch({}); // fuerza el repintado de las etiquetas
        mostrar(v);
      });
      fila.append(t, sel);
      el.appendChild(fila);
      const fila2 = document.createElement('label');
      fila2.className = 'settings-row setting-check';
      const ch = Object.assign(document.createElement('input'), { type: 'checkbox', checked: opciones.marcarExceso });
      const t2 = document.createElement('span');
      t2.textContent = 'Marcar en rojo los caracteres que pasan del máximo';
      ch.addEventListener('change', () => {
        opciones.marcarExceso = ch.checked;
        folio.saveData(opciones);
        version++;
        activo()?.dispatch({});
      });
      fila2.append(ch, t2);
      el.appendChild(fila2);
    });

    // Vista de lectura.
    folio.registerMarkdownCodeBlockProcessor('contador', (fuente, el, ctx) => {
      const max = Number(/:(\d+)/.exec(ctx.info || '')?.[1] ?? 0);
      const texto = fuente.replace(/\n$/, '');
      const caja = document.createElement('div');
      caja.className = 'ctr-bloque';
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      const n = contar(texto);
      if (opciones.marcarExceso && n > max) {
        const i = corte(texto, max);
        const resto = Object.assign(document.createElement('span'), { className: 'ctr-exceso', textContent: texto.slice(i), title: 'Pasa del máximo' });
        code.append(texto.slice(0, i), resto);
      } else code.textContent = texto;
      pre.appendChild(code);
      caja.append(pre);
      if (enEditor()) caja.append(etiqueta(n, max));
      caja.append(botonCopiar(() => texto));
      el.replaceChildren(caja);
    }, { plantilla: () => `contador:${opciones.ultimo || 280}`, descripcion: 'Contador de caracteres' });

    // Insertar un bloque: pregunta el máximo (recuerda el último). Con texto seleccionado, lo mete dentro.
    const insertar = async () => {
      const view = folio.editor.view;
      if (!view) return;
      const r = await folio.ui.prompt('Máximo de caracteres del contador', String(opciones.ultimo || 280));
      if (r == null) return;
      const max = parseInt(String(r).replace(/\D/g, ''), 10);
      if (!(max > 0)) { folio.notice('Escribe un número mayor que 0'); return; }
      if (opciones.ultimo !== max) { opciones.ultimo = max; folio.saveData(opciones); }
      const { state } = view;
      const sel = state.selection.main;
      const doc = state.doc;
      let desde, hasta, cuerpo;
      if (!sel.empty) {
        desde = doc.lineAt(sel.from).from;
        hasta = doc.lineAt(sel.to).to;
        cuerpo = doc.sliceString(desde, hasta);
      } else {
        const linea = doc.lineAt(sel.head);
        desde = hasta = linea.text.trim() ? linea.to : linea.from;
        cuerpo = '';
      }
      const antes = sel.empty && doc.lineAt(sel.head).text.trim() ? '\n' : '';
      const bloque = `${antes}\`\`\`contador:${max}\n${cuerpo}\n\`\`\``;
      const cursor = desde + antes.length + `\`\`\`contador:${max}\n`.length + cuerpo.length;
      view.dispatch({ changes: { from: desde, to: hasta, insert: bloque }, selection: { anchor: cursor }, scrollIntoView: true, userEvent: 'input' });
      view.focus();
    };
    folio.addCommand({
      id: 'insertar',
      name: 'Insertar contador',
      icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h6"/><path d="M7 14h4"/><path d="M15.5 12.5h3M17 11v3"/>',
      hotkeys: ['Mod+Alt+I'],
      toolbar: true, // botón sugerido en la barra móvil
      editorCallback: insertar,
    });
  },
};
