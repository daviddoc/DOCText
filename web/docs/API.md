# API de plugins de Folio (versión 1.1)

Un plugin añade funciones a Folio sin tocar su código: comandos, botones, pestañas del panel derecho,
bloques especiales en la vista de lectura, extensiones del editor… Todo lo que registra se retira solo
al desactivarlo.

> **Seguridad.** Un plugin es código JavaScript con acceso a las notas de la bóveda. Folio los trae
> todos desactivados y pide confirmación al activar cada uno. Instala solo plugins que conozcas.

## 1. Dónde van y qué llevan

Cada bóveda tiene sus propios plugins:

```
MiBóveda/
  .folio/
    plugins.json              ← lista de plugins activados (la escribe Folio)
    plugins/
      mi-plugin/
        manifest.json         ← datos del plugin
        main.js               ← código (módulo ES)
        data.json             ← opciones guardadas con saveData() (opcional)
```

La carpeta `.folio` no aparece en el explorador ni en las búsquedas (tampoco ninguna otra que empiece
por punto, como `.obsidian`).

### manifest.json

```json
{
  "id": "mi-plugin",
  "name": "Mi plugin",
  "version": "1.0.0",
  "minApi": 1,
  "author": "David",
  "description": "Qué hace, en una frase."
}
```

- `id`: minúsculas, números y guiones. Es el prefijo de sus comandos (`mi-plugin:accion`).
- `name`: el nombre que se ve en Ajustes y en la paleta.
- `minApi`: versión mínima de esta API (`1`, `1.1`… hasta `1.9`). Si Folio tiene una más antigua, no lo carga y lo avisa.

### main.js

Un módulo ES que exporta por defecto un objeto con `onload` (y, si hace falta, `onunload`):

```js
export default {
  async onload(folio) {
    folio.addCommand({
      id: 'saludar',
      name: 'Saludar',
      run: () => folio.notice('¡Hola!'),
    });
  },
  onunload() {
    // Opcional: todo lo registrado con `folio` ya se quita solo.
  },
};
```

También vale una función: `export default (folio) => { … }`. Si devuelve otra función, se ejecuta al
desactivar el plugin.

No hace falta empaquetar nada: Folio lee `main.js` tal cual. Si el plugin necesita CodeMirror, usa
el de Folio (`folio.cm`), no otra copia.

### Activar y desarrollar

- **Ajustes → Plugins**: lista los plugins de la bóveda, con su versión, descripción y error si lo hay.
  Allí se activan y desactivan, y aparecen sus opciones.
- Comando **«Recargar plugins»**: vuelve a leer `.folio/plugins/` y recarga los activos, sin reiniciar
  la app. Es la forma de probar los cambios mientras escribes un plugin.
- Si `onload` lanza un error, el plugin no se activa, queda desactivado y el error se ve en Ajustes.
- Si un comando, un evento o un bloque falla, Folio lo avisa y sigue funcionando.

## 2. Referencia

Todo cuelga del objeto `folio` que recibe `onload`. Las funciones que registran algo devuelven una
función para quitarlo antes de tiempo (no suele hacer falta).

### Comandos

```js
folio.addCommand({
  id: 'fecha-hoy',                  // obligatorio; el id completo será «mi-plugin:fecha-hoy»
  name: 'Insertar la fecha de hoy', // obligatorio; en la paleta sale «Mi plugin: Insertar…»
  hotkeys: ['Mod+Shift+D'],         // opcional; el usuario puede cambiarlo en Ajustes → Atajos
  icon: '<circle cx="12" cy="12" r="9"/>', // opcional: lo ofrece como botón de la barra móvil
  run: () => { … },                 // se ejecuta siempre…
  editorCallback: (editor) => { … },// …o solo con una nota abierta (recibe folio.editor)
  when: () => true,                 // opcional: cuándo está disponible
});
```

- **Atajos**: `Mod` es Ctrl (o Cmd en Mac), y se combinan `Alt`, `Shift` y una tecla
  (`Mod+Alt+K`, `F5`, `Mod+Shift+Enter`…). También se acepta el formato de Obsidian:
  `{ modifiers: ['Mod', 'Shift'], key: 'd' }`.
- **icon**: trazos SVG de 24×24 (sin la etiqueta `<svg>`), o un texto corto (`'H1'`). El botón no se
  añade solo: el usuario lo elige en Ajustes → Barra móvil.

### Editor (`folio.editor`)

| | |
|---|---|
| `view` | La `EditorView` de CodeMirror del panel activo, o `null`. |
| `path()` | Ruta de la nota abierta (o `null` si es un archivo externo o no hay ninguna). |
| `getValue()` | Texto completo de la nota abierta. |
| `getSelection()` | Texto seleccionado. |
| `replaceSelection(texto)` | Sustituye la selección (o inserta en el cursor). |
| `insert(texto, pos?)` | Inserta en `pos` (por defecto, en el cursor). |
| `getCursor()` | `{ line, ch, offset }` (línea y columna desde 0). |
| `getLine(n)` | Texto de la línea `n` (desde 0). |

**Extensiones de CodeMirror 6** (resaltados, teclas, decoraciones…):

```js
const { ViewPlugin, Decoration, keymap } = folio.cm.view;
folio.registerEditorExtension(keymap.of([{ key: 'Alt-q', run: () => { folio.notice('Alt+Q'); return true; } }]));
```

`folio.cm` contiene los módulos `state`, `view`, `commands` y `language` de CodeMirror. La extensión se
aplica a todas las pestañas, abiertas o futuras, y se quita al desactivar el plugin.

### Bóveda (`folio.vault`)

| | |
|---|---|
| `name` | Nombre de la bóveda. |
| `files()` / `folders()` | Rutas de todas las notas / carpetas (sin `.folio`). |
| `exists(ruta)` | Si existe. |
| `read(ruta)` | Texto de la nota. Si está abierta, el del editor, aunque aún no se haya guardado. |
| `write(ruta, texto)` | Escribe la nota. Si está abierta, el cambio pasa por el editor (se puede deshacer con Ctrl+Z). Si no existe, la crea. |
| `create(carpeta, nombre, texto)` | Crea una nota con nombre libre («Nombre 2» si ya existe). Devuelve la ruta. |
| `rename(desde, hasta)` | Renombra o mueve, actualizando los enlaces si esa opción está activa. |
| `resolve(enlace, desde?)` | Ruta a la que apunta un `[[enlace]]`, o `null`. |
| `linkText(ruta)` | Texto más corto para enlazar esa nota. |
| `open(ruta, { newTab })` / `openAt(ruta, linea)` | Abre la nota (en una línea concreta, desde 0). |

No hay función para borrar notas en esta versión.

**Cambiar líneas con seguridad (1.1).** Para plugins que editan un archivo que también puede estar abierto:

```js
const r = await folio.vault.applyLines('Agenda.md', {
  l0: 12, l1: 13,               // sustituir la línea 13 (desde 0: 12) …
  antes: ['- [ ] Llamar'],      // … solo si sigue siendo esta
  nuevas: ['- [ ] 2026-12-15 Llamar'],
  total: 420,                   // opcional: y el archivo sigue teniendo 420 líneas
});
if (!r.ok) folio.notice(`No se ha cambiado: ${r.motivo}`);
else folio.notice('Hecho');     // r.deshacer() lo devuelve a como estaba, si nadie lo ha tocado después
```

Si la nota está abierta, el cambio pasa por el editor: se ve al momento, se guarda solo y Ctrl+Z lo deshace.

### Índice (`folio.index`)

| | |
|---|---|
| `ready` | Si ya terminó de indexar la bóveda. |
| `notes()` | Rutas indexadas. |
| `text(ruta)` | Texto indexado de una nota. |
| `tags()` | `[{ tag, count }]` de toda la bóveda (las anidadas cuentan en su padre). |
| `tagsOf(ruta)` | Etiquetas de una nota. |
| `links(ruta)` | Enlaces salientes: `[{ target, line, path }]` (`path` es `null` si no existe). |
| `backlinks(ruta)` | Notas que enlazan aquí: `[{ path, lines: [{ line, text }] }]`. |
| `headings(ruta)` | Encabezados: `[{ level, text, line }]`. |
| `search(consulta)` | Igual que el buscador: palabras, `"frase"`, `#etiqueta`, `ruta:carpeta`. |

### Vista de lectura

**Bloques de código con nombre.** El contenido de

````
```agenda
desde: 2026-12-01
```
````

no se pinta como código: Folio llama a la función del plugin para que lo dibuje.

```js
folio.registerMarkdownCodeBlockProcessor('agenda', (fuente, el, ctx) => {
  // fuente: el texto de dentro del bloque · el: <div> vacío donde dibujar
  // ctx: { path, lineStart, lang }
  el.textContent = `Agenda desde ${/desde:\s*(.+)/.exec(fuente)?.[1]}`;
});
```

**Retoques de toda la vista:** `folio.registerMarkdownPostProcessor((el, ctx) => { … })` recibe el
elemento con la nota ya pintada.

Las dos funciones pueden ser `async`. Si fallan, en lugar del bloque sale el error.

### Vistas en el área central (1.1)

Una vista es una pestaña más, como una nota: se mueve entre paneles, se divide y se recuerda en la sesión.

```js
folio.addView({
  id: 'tablero',
  title: 'Tablero',
  render(el, ctx) {            // se llama una vez por pestaña abierta
    el.innerHTML = '<div class="mi-app">…</div>';
    return {
      destruir() { … },        // al cerrar la pestaña o desactivar el plugin
      mostrar() { … },         // al volver a la pestaña (el contenido se conserva)
      foco() { … },            // al activarla: pon el cursor donde convenga
    };                         // (o devuelve solo una función de limpieza)
  },
});
folio.openView('tablero');                    // la abre o la trae al frente
folio.openView('tablero', { split: 'right' }); // en un panel nuevo a la derecha ('down': abajo)
```

Mientras una vista está delante, `folio.editor` no tiene nota (`path()` es `null`).

### Interfaz

```js
// Pestaña en el panel derecho. render() se llama al cambiar de nota y al actualizarse el índice.
folio.addRightView({ id: 'tareas', title: 'Tareas', render(el, { path }) { el.textContent = path; } });
folio.ui.refreshRightView();             // pedir que se vuelva a pintar

const item = folio.addStatusBarItem();   // <span> en la barra de estado
item.textContent = '3 pendientes';

folio.addSettingTab((el) => { … });      // opciones del plugin en Ajustes → Plugins

folio.notice('Hecho', 3000);             // aviso breve
await folio.ui.confirm('¿Seguro?', { aceptar: 'Sí', peligro: true });  // true / false
await folio.ui.prompt('Nombre', 'valor inicial');                      // texto o null
await folio.ui.suggest(lista, {          // elegir con búsqueda aproximada → elemento o null
  placeholder: 'Elige una nota…',
  label: (x) => x.nombre,
  detail: (x) => x.carpeta,
});
```

En el panel derecho puedes usar las clases de Folio para que encaje con el resto:
`rp-title`, `rp-file`, `rp-line`, `rp-empty`.

### Eventos

```js
folio.on('file-open', (ruta, info) => { … });  // cambia la nota activa (null si es externa); info.abierta = se abrió a propósito (explorador, paleta, enlace) y no por cambiar de pestaña
folio.on('editor-change', (ruta) => { … });  // el usuario escribe (en cada cambio: usa un temporizador)
folio.on('modify', (ruta) => { … });         // una nota se ha guardado
folio.on('rename', (desde, hasta) => { … });
folio.on('delete', (ruta) => { … });
```

`registerEvent` es un alias de `on`. Otras limpiezas:

```js
folio.register(() => …);                       // cualquier cosa que deshacer al desactivar
folio.registerInterval(setInterval(f, 60000)); // se cancela solo
folio.registerDomEvent(document, 'keydown', f);
```

### Datos propios

```js
const datos = (await folio.loadData()) ?? { formato: 'es' };   // .folio/plugins/<id>/data.json
await folio.saveData(datos);
```

### Otros

| | |
|---|---|
| `folio.version` | Versión de la API (`1`). |
| `folio.manifest` | Copia del `manifest.json`. |
| `folio.paths` | `basename`, `dirname`, `join`, `stem` para trabajar con rutas. |
| `folio.app` | La aplicación completa. Útil para experimentar, pero **no es estable**: puede cambiar sin aviso entre versiones. |

## 3. Diferencias con Obsidian

Los nombres siguen a Obsidian donde se puede, para que adaptar un plugin sea cambiar poco:

| Obsidian | Folio |
|---|---|
| `class extends Plugin` con `this.…` | objeto con `onload(folio)` y `folio.…` |
| `this.addCommand({ callback, editorCallback })` | igual; `editorCallback` recibe `folio.editor` |
| `this.registerEditorExtension` | igual |
| `this.registerMarkdownCodeBlockProcessor` | igual |
| `this.registerMarkdownPostProcessor` | igual |
| `this.addStatusBarItem()` | igual |
| `this.loadData()` / `this.saveData()` | igual |
| `new Notice(texto)` | `folio.notice(texto)` |
| `this.app.vault.read(TFile)` | `folio.vault.read(ruta)`: rutas de texto, no objetos `TFile` |
| `this.registerView` + `ItemView` | `folio.addRightView({ id, title, render })` |
| `PluginSettingTab` | `folio.addSettingTab((el) => …)` |
| `this.app.workspace.on('file-open')` | `folio.on('file-open')` |

El ejemplo completo está en `examples/plugins/ejemplo/` (y activado en la bóveda de demostración).


## Novedades de la API 1.2

- `folio.addRibbonIcon({ id, title, icon, run })`: botón del plugin en la barra lateral (una fila bajo la cabecera, con icono y texto). `icon` son trazos SVG de 24×24 o un texto corto. Se retira solo al desactivar el plugin.
- `folio.addCommand({ …, icon, toolbar: true })`: con `icon` el comando puede ir en la barra móvil; con `toolbar: true` además se añade solo la primera vez que Folio lo ve. Si la persona lo quita, no vuelve a aparecer.


## Novedades de la API 1.3

- `registerMarkdownCodeBlockProcessor('contador', fn)` también recibe los bloques con argumento: «```contador:1000» llega a `fn(fuente, el, ctx)` con `ctx.info === 'contador:1000'` y `ctx.lang === 'contador'`. Si hay un procesador con el nombre entero (`contador:1000`), tiene prioridad.


## Novedades de la API 1.4

- `folio.exportar.render(ruta, texto?)`: pinta una nota entera, fuera de pantalla, y devuelve el elemento HTML. Trae ya resueltas las incrustaciones (`![[nota]]`), las imágenes (`blob:`), las llamadas y los bloques de otros plugins.
- `folio.exportar.bytes(url)`: lee los bytes de un `blob:` (por ejemplo, el `src` de una imagen).
- `folio.exportar.descargar(nombre, datos, mime)`: guarda un archivo (`Blob`, `Uint8Array` o texto).
- `folio.exportar.css()`: el CSS de la interfaz actual, por si se quiere incluir en un HTML exportado.
- El plugin `exportar` (en `examples/plugins/exportar/`) lo usa para sacar HTML, PDF (con «Imprimir»), Word (.docx) y EPUB. Comandos: `exportar:menu`, `exportar:html`, `exportar:pdf`, `exportar:docx`, `exportar:epub` y `exportar:epub-carpeta`. Opciones: autor, idioma e inclusión del bloque de propiedades.

## Novedades de la API 1.5

- `registerMarkdownCodeBlockProcessor(lang, fn, { plantilla, descripcion })`: con `plantilla` (texto o función que lo devuelve), al escribir «```» y el principio del nombre al comienzo de una línea se sugiere el bloque, y al elegirlo se escribe entero con el cursor dentro. El contador usa `plantilla: () => 'contador:' + últimoMáximo`.
- **Plugins de serie.** Agenda, Contador y Exportar van dentro de DOCText y están activados en todas las bóvedas; se apagan en Ajustes → Plugins (queda `"disabled": ["agenda"]` en `.doctext/plugins.json`). Una copia en `.doctext/plugins/<id>/` solo se usa si su `version` es mayor que la de serie: sirve para probar una versión nueva sin recompilar.
- **Sin bóveda.** Un plugin de serie con `"sinBoveda": true` en su manifest se carga también sin bóveda abierta (para las notas sueltas). Entonces `loadData()`/`saveData()` guardan en los ajustes de la app, y `folio.vault.*` da error.

## Novedades de la API 1.6

### Cuentas atrás: `folio.countdowns`

Barras que se vacían entre una fecha de inicio y otra de fin, en el panel «Cuentas atrás» bajo el explorador (en el móvil, un chip ⏳ en la barra de estado con la más urgente).

```js
folio.countdowns.set([
  { id: 'tarea-3', text: 'Entregar la memoria', start: '2026-11-15', end: '2026-11-20', open: () => { /* al pulsarla */ } },
]);
folio.countdowns.clear(); // se vacía sola al descargar el plugin
```

- `set(lista)` sustituye toda la lista **de ese plugin**. `start` y `end` (`AAAA-MM-DD`) son obligatorios y `end` debe ser posterior; las que no cumplan se ignoran.
- Folio calcula los días, el color (verde más del 50 % restante, amarillo hasta el 50 %, naranja hasta el 20 %, rojo entero el día del fin y después) y el orden por urgencia. Se recalcula al abrir, al volver a la ventana y cada minuto.
- Orden «Mostrar u ocultar las cuentas atrás» en la paleta; la altura del panel se cambia arrastrando su borde superior.

El plugin Agenda lo usa con la etiqueta `#countdown` en cualquier parte de la línea de una tarea con periodo `inicio--fin`.

## Novedades de la API 1.7

### Personas para el «@» del editor: `folio.completions.persons`

Al escribir «@» y unas letras en medio de una línea, el editor ofrece las fechas («@mañana», «@lunes», «@15/12») y, a continuación, las personas que aporten los plugins.

```js
folio.completions.persons.set([{ name: 'Ana García López', detail: 'Agenda' }, 'Luis Pérez']);
folio.completions.persons.clear(); // se vacía sola al descargar el plugin
```

- `set(lista)` sustituye la lista **de ese plugin**. Cada elemento es un texto o `{ name, detail? }`; `detail` es la nota gris que se ve a la derecha.
- Al elegir una persona se escribe `@Nombre completo` (con un espacio detrás si hace falta). Se busca por el nombre entero y por cada una de sus palabras, sin tildes.
- Al principio de una línea, «@» solo ofrece llamadas, como siempre.
- La Agenda lo usa con las `personas` de su YAML.

### Menú «/» (no es parte de la API)

El editor abre el menú de bloques con «/» (Ajustes → Notas → «Menú “/” para insertar bloques»; orden «Insertar bloque o elemento» y botón para la barra móvil). Ofrece también los snippets del perfil (ver abajo) y los bloques de los plugins que tienen `plantilla`.

## Novedades de la API 1.8

### Datos del perfil: `folio.profile`

Etiquetas base, snippets, personas y ajustes que viajan viven en archivos de texto dentro de una carpeta `.doctext`. Los plugins pueden leerlos (no escribirlos):

```js
folio.profile.persons();   // [{ name, fullName, detail }]  name = lo que se escribe tras «@» («María García (CEIP Los Rosales)» si el nombre se repite)
folio.profile.tags();      // ['proyecto', 'cfie/formacion', …]  etiquetas base
folio.profile.snippets();  // [{ name, text }]
const quitar = folio.profile.onChange(() => { /* cambió algún archivo */ }); // se quita sola al descargar el plugin
```

La Agenda (0.9.0) suma `persons()` a las personas de su YAML en su propio «@».

### Archivos del perfil (no es parte de la API)

Se usa el primer sitio que tenga alguno de estos archivos: la bóveda (`.doctext/`), la carpeta del programa (`.doctext` junto al .exe o al .AppImage), archivos arrastrados a la ventana, una carpeta o archivos elegidos en Ajustes → Datos, el almacenamiento de la app de Android y, sin bóveda, una copia en el dispositivo. Si ninguno los tiene, se crean en la bóveda.

- `etiquetas.md` — lista `- #etiqueta`, en orden alfabético. Solo cambia por el panel de Etiquetas o a mano.
- `snippets.md` — un `## Nombre` por snippet y su texto en un bloque de código (la valla es más larga que cualquier ``` del texto). `{{cursor}}` marca dónde queda el cursor. `{{date}}` se sustituye por la fecha de hoy (AAAA-MM-DD) al insertarlo.
- `personas.csv` — alternativa a `personas.md` (p. ej. una exportación de contactos en CSV). Se usa solo si no existe `personas.md`; se leen y guardan todas las columnas y filas, con las comillas y el BOM originales.
- `personas.md` — una tabla Markdown. Columnas reconocidas por su nombre: Nombre, Centro, Cargo, Correo, Teléfono e «Insertar como» (opcional: el texto que se escribe tras «@»). El resto de columnas se edita igual en la ficha.
- `ajustes.json` — `{ "ajustes": { … } }` con los ajustes que viajan (tema, atajos, opciones de las notas). Los tamaños, paneles, barra móvil e historial son de cada dispositivo.

## Novedades de la API 1.9

- `folio.vault.textFiles()` — archivos de texto plano de la bóveda (`.csv`, `.tsv`, `.json`, `.txt`…). Sin bóveda, los abiertos (`ext:nombre.csv`).
- `folio.vault.write(ruta, texto)` también pasa por el editor para esos archivos si están abiertos (como con las notas).

El plugin de serie **Tarjetas** (1.0.0) la usa: abre en su vista los `.csv` con columnas de pregunta y respuesta (Question/Pregunta/Anverso… y Correct answer/Respuesta/Reverso…; opcionales Options/Opciones, Rationale/Explicación, Hint/Pista, Type/Tipo, Also accepted/También válidas, Key points/Puntos clave). Guarda el progreso con `saveData` en `.doctext/plugins/tarjetas/data.json` y escribe el CSV conservando separador, BOM y saltos de línea.

### Sin API (para saber dónde está)

- Panel de emojis y símbolos: orden `emojis` (Ctrl+Alt+.).
- Minirreproductor de audio: `folio.reproductor` en la app; órdenes `audio-*` en la paleta.
