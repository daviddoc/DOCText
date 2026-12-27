// Plugin de ejemplo de DOCText (API v1). Enseña lo básico de cada parte de la API:
// comando con atajo e icono, barra de estado, pestaña del panel derecho, bloque de código
// en la vista de lectura, opciones propias guardadas en data.json y eventos.

const TAREA = /^\s*[-*+] \[ \] (.*)$/;

export default {
  async onload(folio) {
    const opciones = { formato: 'es', ...(await folio.loadData()) };

    const hoy = () => {
      const d = new Date();
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      return opciones.formato === 'iso' ? `${d.getFullYear()}-${mm}-${dd}` : `${dd}/${mm}/${d.getFullYear()}`;
    };

    // 1. Comando: paleta (Ctrl+P), atajo editable en Ajustes y botón opcional para la barra móvil.
    folio.addCommand({
      id: 'fecha-hoy',
      name: 'Insertar la fecha de hoy',
      hotkeys: ['Mod+Shift+D'],
      icon: '<rect x="3" y="5" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/>',
      editorCallback: (editor) => editor.replaceSelection(hoy()),
    });

    // 2. Barra de estado: tareas pendientes de la nota abierta.
    const estado = folio.addStatusBarItem();
    const contar = () => {
      const n = folio.editor.getValue().split('\n').filter((l) => TAREA.test(l)).length;
      estado.textContent = folio.editor.path() && n ? `☐ ${n} ${n === 1 ? 'pendiente' : 'pendientes'}` : '';
    };
    folio.on('file-open', contar);
    let t;
    folio.on('editor-change', () => { clearTimeout(t); t = setTimeout(contar, 300); });
    folio.register(() => clearTimeout(t));
    contar();

    // 3. Pestaña del panel derecho: tareas pendientes de toda la bóveda.
    folio.addRightView({
      id: 'tareas',
      title: 'Tareas',
      render(el) {
        const grupos = [];
        for (const path of folio.index.notes()) {
          const lineas = (folio.index.text(path) || '').split('\n');
          const tareas = [];
          lineas.forEach((l, i) => { const m = TAREA.exec(l); if (m) tareas.push({ texto: m[1], linea: i }); });
          if (tareas.length) grupos.push({ path, tareas });
        }
        if (!grupos.length) { el.innerHTML = '<div class="rp-empty">No hay tareas pendientes.</div>'; return; }
        for (const g of grupos) {
          const titulo = document.createElement('button');
          titulo.className = 'rp-file';
          titulo.textContent = folio.paths.stem(g.path);
          titulo.onclick = () => folio.vault.open(g.path);
          el.appendChild(titulo);
          for (const tarea of g.tareas) {
            const b = document.createElement('button');
            b.className = 'rp-line';
            b.textContent = `☐ ${tarea.texto}`;
            b.onclick = () => folio.vault.openAt(g.path, tarea.linea);
            el.appendChild(b);
          }
        }
      },
    });

    // 4. Bloque de código en la vista de lectura:
    //    ```lista-notas
    //    carpeta: Proyectos
    //    ```
    folio.registerMarkdownCodeBlockProcessor('lista-notas', (fuente, el) => {
      const carpeta = (/carpeta:\s*(.+)/.exec(fuente)?.[1] || '').trim().replace(/\/+$/, '');
      const notas = folio.vault.files().filter((f) => !carpeta || f.startsWith(`${carpeta}/`));
      const ul = document.createElement('ul');
      for (const f of notas) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '#';
        a.textContent = folio.paths.stem(f);
        a.onclick = (e) => { e.preventDefault(); folio.vault.open(f); };
        li.appendChild(a);
        ul.appendChild(li);
      }
      const cab = document.createElement('div');
      cab.className = 'lista-notas-cab';
      cab.textContent = `${notas.length} ${notas.length === 1 ? 'nota' : 'notas'}${carpeta ? ` en ${carpeta}` : ''}`;
      el.append(cab, ul);
    });

    // 5. Opciones propias en Ajustes → Plugins (se guardan en .folio/plugins/ejemplo/data.json).
    folio.addSettingTab((el) => {
      el.innerHTML = '<label style="display:flex;gap:8px;align-items:center">Formato de fecha <select><option value="es">07/12/2026</option><option value="iso">2026-12-07</option></select></label>';
      const sel = el.querySelector('select');
      sel.value = opciones.formato;
      sel.onchange = async () => { opciones.formato = sel.value; await folio.saveData(opciones); folio.notice(`Fecha: ${hoy()}`); };
    });
  },

  onunload() {
    // Todo lo registrado con `folio` se quita solo; aquí iría cualquier otra limpieza.
  },
};
