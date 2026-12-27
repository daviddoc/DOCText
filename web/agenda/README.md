# Agenda para Folio (0.1.0)

Plugin de Folio (API 1.1) para la agenda en .md: el mismo archivo y formato que los plugins «Agenda» (Acode) y «DOC_Agenda» (Obsidian).

## Instalar
Copia la carpeta `agenda/` (manifest.json + main.js) en `.folio/plugins/` de tu bóveda y actívalo en Ajustes → Plugins.
El .md de la agenda se detecta solo (YAML con `proyectos:` y `## Calendario`); en las opciones del plugin se puede fijar otro.

## Qué hace
- Vista **Agenda** (Ctrl+Alt+A) como una pestaña: Tareas, Agenda, Semana, Mes y Año (el curso del YAML); Tareas y Semana también en tablero.
- **Añadir** desde la barra de arriba o desde cualquier sitio (Ctrl+Alt+Q): `mañana 17:00 #proyecto @persona asunto`, con sugerencias de # y @ y subtareas con `A > b > c`.
- **Ficha**: línea editable, fecha, hora, pasar a otra sección, subtareas, hecha, duplicar, borrar, ir al .md.
- **Arrastrar** (ratón o pulsación larga) entre columnas y días; **deslizar** filas en el móvil; **varias a la vez** con Ctrl+clic o pulsación larga.
- Teclado: 1–5 vistas, n añadir, / buscar, b lista o tablero, t hoy, ← → fechas, j k moverse, Intro ficha, Supr borrar.
- Cada cambio toca solo sus líneas del .md (o pasa por el editor si está abierto), se guarda solo y tiene «Deshacer».

## Código
`src/agenda-core.js` y `src/agenda-edits.js`: lectura y edición copiadas del plugin de Acode 1.18.0. `src/procesos-core.js`: el núcleo de Procesos (para la fase 4).
`src/store.js` (estado), `src/ui/*` (vistas). Compilar: `npx esbuild src/main.js --bundle --format=esm --outfile=dist/main.js`. Pruebas del motor: `node test/core.test.js`.
