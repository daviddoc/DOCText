# DOCText (Android y Windows)

Editor y visor de Markdown (con la Agenda y Procesos) para Android.
La app web va dentro (`app/src/main/assets/index.html`); la parte de Android solo añade el acceso a los archivos.

## Cómo se trabaja

- **Abrir con** desde MiXplorer o Gestor de Archivos Plus: DOCText edita ese archivo y guarda en él.
  Al volver al gestor (o al pulsar «atrás» hasta salir), el gestor sube los cambios a OneDrive.
- **Abrir archivo…** (menú de la bóveda o barra lateral): selector del sistema, por ejemplo OneDrive.
  Si el proveedor lo permite, la app conserva el permiso y el archivo sigue disponible al volver a abrirla.
- Los archivos abiertos se ven en la lista del explorador. Un archivo que vuelve a llegar con el mismo nombre
  sustituye al anterior (MiXplorer entrega una copia temporal cada vez). «Quitar de la lista» no borra el original.
- La configuración, los plugins (Agenda, Procesos, Contador, Exportar) y las notas nuevas se guardan en la propia app.
- Exportar (PDF, Word…) pregunta dónde guardar con el selector del sistema.

## Construir

Cada cambio en `main` lanza **Actions → APK**: construye `DOCText.apk` y la publica en **Releases → última**.
También se puede lanzar a mano: Actions → APK → Run workflow.

La APK se firma siempre con `app/markdocs.keystore` para que cada versión se instale encima de la anterior
sin perder la configuración. Mantén este repositorio **privado**: con esa llave cualquiera podría firmar
una app que se instalara encima de la tuya.

## Actualizar la app web

Sustituye `app/src/main/assets/index.html` por el `DOCText.html` nuevo (con ese nombre: `index.html`).

## Ver errores

Con el móvil conectado al ordenador por USB (depuración USB activada), abre `chrome://inspect` en Chrome o Vivaldi:
aparece el WebView de DOCText con su consola.

## Windows: .exe portable

`windows/` tiene el proyecto de escritorio (Tauri, con el motor de Edge que trae Windows 10 y 11).
Es un solo `DOCText.exe`, sin instalador. Abre carpetas de verdad (la bóveda entera, con `.doctext`)
y guarda sus ajustes en `DOCText_datos`, junto al `.exe`. Lo que se borra va a la papelera de Windows.

## Linux: ejecutable

`DOCText-linux` es el mismo programa para Linux: se le da permiso de ejecución y se abre. Guarda sus ajustes en
`DOCText_datos`, junto al propio ejecutable. Necesita WebKitGTK 4.1 (viene en las distribuciones recientes).

El flujo **Actions → Compilar** construye la APK, el `.exe` y el ejecutable de Linux a la vez y publica los tres en **Releases → última**.

## Actualizaciones

Cada compilación publica en la release «ultima», además de `DOCText.apk`, `DOCText.exe` y `DOCText-linux`, un `.json` por plataforma (`DOCText-android.json`, `DOCText-windows.json`, `DOCText-linux.json`) con el número de compilación, el tamaño y el SHA-256.

- **Windows y Linux.** Al abrirse (y cada 6 horas si sigue abierta) DOCText mira si hay una compilación más nueva. Si la hay, la barra de abajo muestra **Actualizar (compilación N)**; también en Ajustes → Actualizaciones, con **Buscar actualizaciones**. Nunca se actualiza sin pedírselo: guarda las notas, descarga el programa, comprueba tamaño y SHA-256, lo pone en lugar del actual (misma carpeta, mismo nombre) y se reinicia. `DOCText_datos` y las bóvedas no se tocan. En Windows el `.exe` antiguo queda como `.exe.old` y se borra en el siguiente arranque.
- **Android.** Lo mismo con **Descargar**: baja el APK y abre el instalador (la primera vez Android pide permitir que DOCText instale apps). En Ajustes → Actualizaciones también está **Descargar con el navegador**.
- Una compilación local no se actualiza. El repositorio tiene que ser público para que la app pueda descargar sin iniciar sesión.
