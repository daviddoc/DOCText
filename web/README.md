# DOCText

Editor y visor de Markdown portable que trabaja sobre carpetas de archivos `.md` normales (compatible con bóvedas de Obsidian).

Estado: **fase 2** hecha, más paneles divididos con pestañas y actualización de enlaces al renombrar: enlaces entrantes y salientes, etiquetas, esquema, búsqueda global, autocompletado de `[[` y `#`, y comandos de edición. Antes: núcleo usable, varias bóvedas, archivos externos y atajos configurables. El empaquetado como .exe, AppImage y APK con Tauri 2 llega en la fase 4.

## Usar

- Abre `dist/index.html` en Vivaldi, Chrome o Edge.
- La primera vez arranca con una bóveda de demostración en memoria (los cambios se pierden al recargar).
- **Bóvedas:** pulsa el nombre de la bóveda (arriba a la izquierda) → «Añadir carpeta como bóveda…». Puedes registrar varias y cambiar entre ellas; también se puede trabajar sin ninguna.
- **Archivos externos:** «Abrir archivo externo…» (Ctrl+Shift+O) o arrastrar el archivo a la ventana. Se guardan en su sitio y siguen abiertos aunque cambies de bóveda. Arrastrar una carpeta la añade como bóveda.
- **Paneles:** Ctrl+Alt+V divide a la derecha y Ctrl+Alt+H abajo (o el menú ⋯ del panel). Las pestañas se arrastran a otra barra, al centro de un panel o a un borde para dividirlo. Cada panel tiene su modo; la misma nota en dos paneles se mantiene sincronizada. La distribución se recuerda por bóveda.
- **Tablas:** con el cursor dentro aparece una barra (filas, columnas, duplicar, eliminar, ordenar, filtrar, alinear y menú ⋯). Tab/Shift+Tab salta de celda y alinea, Intro baja de fila (en una fila vacía final, sale), Ctrl+Intro añade fila. Pegar celdas de Excel o de una web crea la tabla o rellena desde la celda del cursor. El filtro solo oculta filas.
- **Renombrar o mover** una nota o carpeta actualiza los enlaces que apuntan a ella (se puede desactivar en Ajustes → General).
- **Ajustes** (Ctrl+,): bóvedas, archivos recientes, atajos de teclado y tema.
- Firefox no permite abrir carpetas: ahí los archivos externos se abren en solo lectura y Ctrl+S descarga una copia.

## Desarrollar

```bash
npm install
npm run dev     # servidor de desarrollo con recarga
npm run build   # genera dist/index.html (un único archivo)
```

## Estructura

```
src/
  main.js               App: pestañas, guardado, modos, comandos, menús
  core/commands.js      Registro de comandos y atajos
  core/events.js        Emisor de eventos
  core/paths.js         Utilidades de rutas
  vault/vault.js        Bóveda: única puerta al disco, resuelve wikilinks
  vault/*-adapter.js    Adaptadores: memoria y navegador (Tauri en la fase 4)
  vault/external.js     Archivos externos (fuera de la bóveda)
  vault/registry.js     Registro de bóvedas y archivos recientes (IndexedDB)
  core/indexer.js       Índice: enlaces, etiquetas, encabezados y búsqueda
  core/settings.js      Ajustes globales (localStorage; archivo junto al .exe en Tauri)
  ui/settings.js        Ventana de ajustes y editor de atajos
  ui/layout.js          Árbol de paneles divididos y separadores
  core/links.js         Actualización de enlaces al renombrar o mover
  ui/tables.js          Tablas: barra, Tab/Intro, pegar desde Excel, ordenar, filtrar
  ui/completions.js     Autocompletado de [[notas]], [[nota#encabezado]] y #etiquetas
  ui/editing.js         Comandos de edición (listas, encabezados, enlaces, tablas)
  ui/listas.js          Listas: renumeración automática, sangría colgante, Mayús+Intro, Intro en elemento vacío
  ui/titulo-nota.js     Nombre del archivo como título arriba de la nota (cambiarlo renombra el archivo)
  ui/search-panel.js    Búsqueda en todas las notas
  ui/right-panel.js     Panel derecho: enlaces, esquema, etiquetas
  vault/demo.js         Notas de la demostración
  ui/editor.js          CodeMirror 6
  ui/preview.js         markdown-it + wikilinks, etiquetas, casillas, propiedades
  ui/explorer.js        Árbol de archivos
  ui/switcher.js        Ctrl+O y Ctrl+P (búsqueda difusa)
  ui/dialog.js          Diálogos y avisos propios
```

## Atajos

Todos se cambian en Ajustes → Atajos de teclado. Valores por defecto:

| Atajo | Acción |
| --- | --- |
| Ctrl+O | Apertura rápida |
| Ctrl+P | Paleta de comandos |
| Ctrl+E | Edición / lectura |
| Ctrl+, | Ajustes |
| Ctrl+Shift+O | Abrir archivo externo |
| Ctrl+Alt+O | Cambiar de bóveda |
| Ctrl+L | Insertar o marcar casilla |
| Ctrl+Alt+N | Nueva nota |
| Ctrl+Alt+W | Cerrar pestaña |
| Ctrl+Alt+→ / ← | Cambiar de pestaña |
| Ctrl+Alt+B | Explorador |
| F2 | Renombrar nota |
| Ctrl+B / Ctrl+I | Negrita / cursiva |
| Ctrl+F | Buscar en la nota |
| Ctrl+Shift+F | Buscar en todas las notas (palabras, "frase", #etiqueta, ruta:carpeta) |
| Ctrl+Shift+E | Explorador de archivos |
| Ctrl+Alt+R | Panel derecho (enlaces, esquema, etiquetas) |
| Ctrl+Alt+S / X / C | Seleccionar / cortar / copiar el encabezado y todo su contenido (también con clic derecho en el esquema) |
| Ctrl+Alt+E | Buscar en el esquema de la nota (búsqueda difusa; ↓ a los resultados, Intro va al encabezado) |
| Ctrl+Alt+V / Ctrl+Alt+H | Dividir a la derecha / abajo |
| Ctrl+Alt+AvPág / RePág | Panel siguiente / anterior |
| Ctrl+clic | Añadir un cursor |
| Ctrl+Alt+↑ / ↓ | Añadir cursor arriba / abajo |
| Ctrl+D | Añadir la siguiente aparición a la selección |
| Ctrl+Shift+L | Seleccionar todas las apariciones |
| Alt+arrastrar | Selección en columna |
| Ctrl+Alt+M | Mover la pestaña al panel siguiente |
| Tab / Shift+Tab (en tabla) | Celda siguiente / anterior |
| Ctrl+Intro / Ctrl+Shift+Intro (en tabla) | Fila abajo / arriba |
| Alt+Shift+← / → (en tabla) | Mover columna |
| Alt+Z | Alternar ajuste de línea |
| — | Mostrar u ocultar números de línea (clic en el número = selecciona la línea; arrastrar = varias) |
| — | Texto a MAYÚSCULAS / minúsculas / tipo oración / camelCase (sin selección, la palabra del cursor) |
| — | Copiar o mover la selección a otras notas… (una, varias o una nota nueva; al final o al principio) |
| Ctrl+K | Insertar enlace |
| Ctrl+Alt+T | Alinear la tabla |
| Alt+↑ / Alt+↓ | Mover línea (en una lista, el elemento con sus hijos; los números se recolocan) |
| Tab / Mayús+Tab | En una lista: bajar o subir de nivel el elemento con sus hijos |
| Mayús+Intro | En una lista: nueva línea dentro del mismo elemento, alineada con su texto |
| Intro en un elemento vacío | Sube un nivel; en el primer nivel, sale de la lista |
| ↑ al principio de la nota | Pasa al título (nombre del archivo); Intro o ↓ vuelven a la nota |
| Alt+Shift+↓ | Duplicar línea |
| Ctrl+Shift+K | Borrar línea |

Ctrl+N, Ctrl+W y Ctrl+Tab los reserva el navegador; en la app de escritorio se podrán usar.

## Barra móvil

Barra de botones encima del teclado al editar (se pega al borde del teclado con `visualViewport`).
Se muestra sola en pantallas táctiles o estrechas; en Ajustes → Barra móvil se elige «Automático / Siempre / Nunca»,
qué botones salen y en qué orden. Cada botón ejecuta un comando de la app (`src/ui/toolbar.js`, catálogo `BOTONES`),
así que todo lo que hace la barra está también en la paleta y se puede asignar a un atajo.

## Fuente y tamaño de letra

Ajustes → General: fuente del editor (DejaVu Sans Mono, JetBrains Mono, Fira Code, Source Code Pro, IBM Plex Mono, Inter, Lora, o las del sistema)
y tamaño (10–32 px). Las fuentes van dentro del propio archivo (solo woff2, juego latino). «Otra…» permite escribir el nombre de cualquier
fuente instalada en el equipo. Comandos «Aumentar / Reducir el tamaño de letra» (sin atajo por defecto). La barra móvil se coloca midiendo
contra una sonda `position: fixed`, y en Ajustes → Barra móvil hay un ajuste manual de altura por si algún navegador reparte distinto el teclado.

### Barra móvil y teclado (Chromium/Android, p. ej. Vivaldi)

La barra se ancla por arriba (`top`) en el borde inferior de la zona visible (`visualViewport.offsetTop + height`), y la app
se encoge a esa altura (`--app-h`). Anclarla por abajo no sirve en Vivaldi: su barra inferior desplaza por su cuenta los
elementos con `bottom`. El viewport lleva `interactive-widget=resizes-content` para que el teclado encoja la página.
Ajustes → Barra móvil muestra un diagnóstico con las medidas y permite un ajuste manual.

## Barra móvil: iconos y orden

Los iconos son SVG propios (`ICONOS` en `src/ui/toolbar.js`) y llenan el botón. En Ajustes → Barra móvil se reordenan arrastrando el asa ⠿
(ratón o táctil; con teclado, ↑ ↓ sobre el asa). Entre los botones están la paleta de comandos y la apertura de notas por nombre.

## Buscar y reemplazar

**En la nota** (`src/ui/find.js`, motor en `src/core/findreplace.js`): Ctrl+F buscar, Ctrl+H buscar y reemplazar, Enter / Mayús+Enter siguiente / anterior,
F3 y Ctrl+G (Mayús para anterior) funcionan aunque el panel esté cerrado. Opciones: `Aa` mayúsculas, `ab` palabra completa, `.*` expresión regular
(`$1`, `$&`, `$<nombre>`, `\n`, `\t` en el reemplazo), `Sel` solo dentro de la selección. «Todo» es una sola acción de deshacer. Las opciones se recuerdan.

**En varias notas** (Ctrl+Mayús+H, o la flecha › junto al buscador del panel izquierdo): texto exacto o regex, filtro por carpeta, vista previa con
antes/después y casillas por nota y por coincidencia, confirmación con el recuento, y «Deshacer el último reemplazo» (en memoria; no toca las notas
que hayan cambiado después). Las notas abiertas se modifican desde el editor (Ctrl+Z también las deshace); antes de escribir se comprueba que el texto
no haya cambiado desde la vista previa.

## Plugins (API v1)

Cada bóveda tiene sus plugins en `.folio/plugins/<id>/` (`manifest.json` + `main.js`), y la lista de activados en
`.folio/plugins.json`. Se gestionan en Ajustes → Plugins (desactivados por defecto, con confirmación al activar)
y se recargan con el comando «Recargar plugins». Referencia completa: **docs/API.md**. Ejemplo:
`examples/plugins/ejemplo/` (activado en la demo). Código: `src/plugins/manager.js` (descubrir, cargar, descargar)
y `src/plugins/api.js` (el objeto `folio` que recibe cada plugin).

## API 1.1 (vistas centrales y edición por líneas)

`folio.addView({ id, title, render })` y `folio.openView(id, { split })`: pestañas de plugin en el área central (se mueven, se dividen y se recuerdan).
`folio.vault.applyLines(ruta, { l0, l1, antes, nuevas, total })`: cambio seguro de líneas con `deshacer()`. Ver docs/API.md.
La demo trae el plugin **Agenda** activado con una agenda de ejemplo (`Agenda.md`); su código está en el proyecto `agenda-plugin`.
