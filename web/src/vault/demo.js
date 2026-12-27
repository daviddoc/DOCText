import ejemploManifest from '../../examples/plugins/ejemplo/manifest.json?raw';
import ejemploMain from '../../examples/plugins/ejemplo/main.js?raw';
import agendaEjemplo from '../../examples/Agenda-ejemplo.md?raw';


// Contenido de la bóveda de demostración (en memoria: los cambios se pierden al recargar).
export const DEMO_FILES = {
  'Bienvenida.md': `# Bienvenida a DOCText

DOCText es un editor de Markdown **portable** que trabaja sobre carpetas de archivos \`.md\` normales, como una bóveda de Obsidian.

Esta es una *bóveda de demostración* en memoria. Para trabajar con tus notas, pulsa **Abrir carpeta** en el panel de la izquierda.

## Primeros pasos

- [x] Abrir DOCText
- [ ] Probar la apertura rápida con \`Ctrl+O\`
- [ ] Abrir la paleta de comandos con \`Ctrl+P\`
- [ ] Cambiar entre edición y lectura con \`Ctrl+E\`
- [ ] Seguir un enlace: [[Atajos de teclado]]
- [ ] Escribir \`[[\` para enlazar otra nota (y \`#\` para una etiqueta)
- [ ] Buscar en todas las notas con \`Ctrl+Shift+F\`

Las casillas también se marcan desde la vista de lectura.

> Consejo: con la vista **lado a lado** ves el resultado mientras escribes.

Etiquetas de ejemplo: #folio #demo
`,
  'Atajos de teclado.md': `# Atajos de teclado

| Atajo | Acción |
| --- | --- |
| \`Ctrl+O\` | Apertura rápida de notas |
| \`Ctrl+P\` | Paleta de comandos |
| \`Ctrl+E\` | Alternar edición y lectura |
| \`Ctrl+Alt+N\` | Nueva nota |
| \`Ctrl+S\` | Guardar ahora (se guarda solo) |
| \`Ctrl+B\` / \`Ctrl+I\` | Negrita / cursiva |
| \`Ctrl+F\` | Buscar en la nota |
| \`Alt+Z\` | Alternar ajuste de línea |
| \`Ctrl+Shift+F\` | Buscar en todas las notas |
| \`Ctrl+K\` | Insertar enlace |
| \`Ctrl+L\` | Insertar o marcar casilla |
| \`Alt+↑\` / \`Alt+↓\` | Mover línea |
| \`Alt+Shift+↓\` | Duplicar línea |
| \`Ctrl+Alt+T\` | Alinear la tabla |
| \`Ctrl+Alt+R\` | Panel de enlaces, esquema y etiquetas |
| \`Ctrl+Alt+S\` / \`Ctrl+Alt+X\` / \`Ctrl+Alt+C\` | Seleccionar / cortar / copiar el encabezado y todo su contenido |
| \`Ctrl+Alt+E\` | Buscar en el esquema (abre el panel y escribes; ↓ para elegir; Intro va al encabezado) |
| \`Ctrl+Alt+V\` / \`Ctrl+Alt+H\` | Dividir a la derecha / abajo |
| \`Ctrl+Alt+AvPág\` / \`Ctrl+Alt+RePág\` | Panel siguiente / anterior |
| \`Ctrl+clic\` | Añadir un cursor |
| \`Ctrl+Alt+↑\` / \`Ctrl+Alt+↓\` | Añadir cursor arriba / abajo |
| \`Ctrl+D\` | Añadir la siguiente aparición a la selección |
| \`Ctrl+Shift+L\` | Seleccionar todas las apariciones |
| \`Alt+arrastrar\` | Selección en columna |
| \`Ctrl+Alt+M\` | Mover la pestaña al panel siguiente |

Las pestañas también se arrastran: a otra barra de pestañas, al centro de un panel o a un borde para dividirlo.
| \`Ctrl+Alt+W\` | Cerrar pestaña |
| \`Ctrl+Alt+→\` / \`Ctrl+Alt+←\` | Pestaña siguiente / anterior |
| \`Ctrl+Alt+B\` | Mostrar u ocultar el explorador |

Todos se pueden cambiar en **Ajustes → Atajos de teclado** (\`Ctrl+,\`).

En la app de escritorio (Tauri) también funcionarán \`Ctrl+N\` y \`Ctrl+W\`; en el navegador están reservados.

Volver a [[Bienvenida]].
`,
  'Proyectos/Plan DOCText.md': `# Plan de DOCText

Ver la arquitectura en [[Proyectos/Ideas|las ideas]].

## Fase 1
- [x] Explorador de archivos
- [x] Editor con CodeMirror 6
- [x] Vista previa
- [ ] Wikilinks con autocompletado

\`\`\`js
export function activate(app) {
  app.commands.add({ id: 'hola', name: 'Saludar', run: () => app.ui.notice('¡Hola!') });
}
\`\`\`

## Tabla sin alinear
Pon el cursor dentro: aparece la barra de tabla. **Tab** salta de celda y alinea, **Intro** baja de fila, **Ctrl+Intro** añade una fila. También puedes pegar celdas copiadas de Excel.

| Fase | Estado | Notas |
|---|:---:|---|
| 0 | hecha | base |
| 1 | hecha | núcleo usable |
| 2 | en curso | enlaces, etiquetas, búsqueda |

#proyecto/folio #folio
`,
  'Proyectos/Ideas.md': `# Ideas

- Vista de grafo como plugin
- Plugin de tablas tipo hoja de cálculo
- Agenda y procesos
- Un enlace a una nota que todavía no existe: [[Nota pendiente]]

#ideas
`,
  'Diario/2026-12-06.md': `---
fecha: 2026-12-06
tipo: diario
---

# Domingo, 6 de diciembre

Hoy empieza el proyecto [[Proyectos/Plan DOCText|DOCText]]. Ideas sueltas en [[Ideas]].

#diario
`,
  'Adjuntos y llamadas.md': `# Adjuntos, llamadas y resaltado

Compatible con las bóvedas de Obsidian.

## Resaltado

Esto es ==texto resaltado==. Atajo: \`Ctrl+Alt+J\`.

## Llamadas

Escribe \`@\` al principio de una línea para elegir el tipo.

> [!note] Una nota
> Contenido de la llamada.

> [!tip]- Plegada por defecto
> Pulsa el título para abrirla.

> [!warning]+ Plegable y abierta
> Se puede cerrar.

## Incrustar notas

![[Ideas]]

## Imágenes y archivos

Pega o arrastra una imagen: se guarda en la carpeta \`adjuntos\` junto a la nota. Sintaxis: \`![[foto.png]]\`, \`![[foto.png|300]]\`, \`![](adjuntos/foto.png)\`. También PDF, audio y vídeo.
`,
  'Plugins.md': `# Plugins

Esta bóveda trae activado el plugin **Ejemplo: tareas y fecha** (Ajustes → Plugins). Añade:

- El comando «Insertar la fecha de hoy» (\`Ctrl+Shift+D\`).
- Las tareas pendientes de la nota en la barra de estado.
- La pestaña **Tareas** del panel derecho.
- El bloque \`lista-notas\`: cámbiate a **Leer** para verlo.

\`\`\`lista-notas
carpeta: Proyectos
\`\`\`

Los plugins viven en \`.doctext/plugins/<id>/\` dentro de cada bóveda.
`,
  '.doctext/plugins/ejemplo/manifest.json': ejemploManifest,
  '.doctext/plugins/ejemplo/main.js': ejemploMain,
  'Agenda.md': agendaEjemplo,
  'Contador de caracteres.md': `# Contador de caracteres

Un bloque con \`contador:MÁXIMO\` en la primera línea cuenta lo que lleva dentro. Pon el cursor dentro y mira la barra de abajo; la etiqueta también aparece junto al bloque.

\`\`\`contador:280
Escribe aquí tu post. Al llegar al 60 % de 280 caracteres el contador pasa a naranja, al 80 % a amarillo y al 90 % a rojo.
\`\`\`

Este otro ya está pasado de su máximo:

\`\`\`contador:40
Este texto es demasiado largo para el máximo de cuarenta caracteres.
\`\`\`
`,
  '.doctext/plugins.json': '{ "enabled": ["ejemplo", "agenda", "contador", "exportar"] }\n',
};
