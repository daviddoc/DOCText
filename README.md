# DOCA MarkDocs (Android y Windows)

Editor y visor de Markdown (con la Agenda y Procesos) para Android.
La app web va dentro (`app/src/main/assets/index.html`); la parte de Android solo añade el acceso a los archivos.

## Cómo se trabaja

- **Abrir con** desde MiXplorer o Gestor de Archivos Plus: DOCA MarkDocs edita ese archivo y guarda en él.
  Al volver al gestor (o al pulsar «atrás» hasta salir), el gestor sube los cambios a OneDrive.
- **Abrir archivo…** (menú de la bóveda o barra lateral): selector del sistema, por ejemplo OneDrive.
  Si el proveedor lo permite, la app conserva el permiso y el archivo sigue disponible al volver a abrirla.
- Los archivos abiertos se ven en la lista del explorador. Un archivo que vuelve a llegar con el mismo nombre
  sustituye al anterior (MiXplorer entrega una copia temporal cada vez). «Quitar de la lista» no borra el original.
- La configuración, los plugins (Agenda, Procesos, Contador, Exportar) y las notas nuevas se guardan en la propia app.
- Exportar (PDF, Word…) pregunta dónde guardar con el selector del sistema.

## Construir

Cada cambio en `main` lanza **Actions → APK**: construye `DOCA_MarkDocs.apk` y la publica en **Releases → última**.
También se puede lanzar a mano: Actions → APK → Run workflow.

La APK se firma siempre con `app/markdocs.keystore` para que cada versión se instale encima de la anterior
sin perder la configuración. Mantén este repositorio **privado**: con esa llave cualquiera podría firmar
una app que se instalara encima de la tuya.

## Actualizar la app web

Sustituye `app/src/main/assets/index.html` por el `DOCA_MarkDocs.html` nuevo (con ese nombre: `index.html`).

## Ver errores

Con el móvil conectado al ordenador por USB (depuración USB activada), abre `chrome://inspect` en Chrome o Vivaldi:
aparece el WebView de DOCA MarkDocs con su consola.

## Windows: .exe portable

`windows/` tiene el proyecto de escritorio (Tauri, con el motor de Edge que trae Windows 10 y 11).
Es un solo `DOCA_MarkDocs.exe`, sin instalador. Abre carpetas de verdad (la bóveda entera, con `.markdocs`)
y guarda sus ajustes en `DOCA_MarkDocs_datos`, junto al `.exe`. Lo que se borra va a la papelera de Windows.

## Linux: AppImage

`DOCA_MarkDocs.AppImage` es el mismo programa para Linux: se le da permiso de ejecución y se abre. Guarda sus ajustes en
`DOCA_MarkDocs_datos`, junto al propio `.AppImage`. Necesita WebKitGTK 4.1 (viene en las distribuciones recientes).

El flujo **Actions → Compilar** construye la APK, el `.exe` y el AppImage a la vez y publica los tres en **Releases → última**.
