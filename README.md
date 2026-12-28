# DOCText (Android, Windows y Linux)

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
- **Compartir…** (tres puntos del panel) envía la nota a otra app, como texto o como una copia del archivo.

## Compilar

**Actions** → «Compilar para Linux», «Compilar para Windows» o «Compilar para Android» → **Run workflow**. Cada una pasa
sus pruebas y deja su archivo como artefacto de la ejecución, para probarlo; no publica nada. Subir a `main` no compila.

La APK se firma siempre con `app/markdocs.keystore`, para que cada versión se instale encima de la anterior sin perder
la configuración: no hay que cambiarla nunca. Como el repositorio es público, esa clave también lo es; instala DOCText
solo desde las releases de este repositorio (es de donde lo descarga la propia app).

## La app web (código fuente)

`web/` es el código de la app: el editor (`web/src`), los plugins de serie (`web/examples/plugins`), las pruebas (`web/tests`)
y el código de la Agenda y Procesos (`web/agenda`). Las tres plataformas llevan dentro el resultado, `app/src/main/assets/index.html`.

```bash
cd web/agenda && npm install && npx esbuild src/main.js --bundle --format=esm --outfile=dist/main.js && cp dist/main.js ../examples/plugins/agenda/main.js
cd .. && npm install && npm run build && cp dist/index.html ../app/src/main/assets/index.html
```

Las pruebas de la Agenda y de Procesos usan `web/agenda/test/AGENDA.md` y `PROCESOS.md`, que no están en el repositorio porque
son archivos reales con datos personales. Sin ellos esas pruebas no funcionan; el resto sí.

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

## Actualizaciones

Cada versión tiene su número (0.2.0, 0.2.1…) y su propia release en [GitHub](https://github.com/daviddoc/DOCText/releases), con las novedades de [`CHANGELOG.md`](CHANGELOG.md). Solo hay un canal: la última versión publicada es la que instalan las apps. Junto a cada programa va un `.json` con su versión, compilación, commit, tamaño y SHA-256 (lo escribe `scripts/publicar.py`).

| Plataforma | Archivo | Manifiesto |
|---|---|---|
| Linux | `DOCText-X.Y.Z-linux-x86_64` | `DOCText-linux-x86_64.json` |
| Windows | `DOCText-X.Y.Z-windows-x64.exe` | `DOCText-windows-x64.json` |
| Android | `DOCText-X.Y.Z-android-universal.apk` | `DOCText-android-universal.json` |

- **Windows y Linux.** Al abrirse (y al volver a la ventana si hace más de 6 horas) DOCText pregunta a GitHub cuál es la última versión. Si es posterior a la instalada, la barra de abajo dice **Versión X disponible**, con **Actualizar y reiniciar**. Al actualizar guarda las notas, descarga el programa, comprueba tamaño y SHA-256, lo pone en lugar del actual (misma carpeta, mismo nombre) y se reinicia. En Windows el `.exe` antiguo se aparta como `.exe.old` y se borra en el siguiente arranque.
- **Android.** Lo mismo al abrir la app (como mucho cada 5 minutos), con **Descargar**: baja el APK, lo comprueba y abre el instalador. La primera vez Android pide permitir que DOCText instale apps.
- **Ajustes → Actualizaciones**: la versión instalada completa, la fecha, el tamaño y las novedades de la nueva, **Buscar actualizaciones** y **Ver las versiones en GitHub**.

Nunca se actualiza sin pedírselo, y las bóvedas, los ajustes y `DOCText_datos` no se tocan. Una compilación local no se actualiza. Las releases en borrador o marcadas como prerelease no se ofrecen nunca. El repositorio tiene que ser público para que las apps puedan consultarlas.

La release **ultima** es la del sistema anterior (una sola release que se sobrescribía). «Publicar versión» pone en ella la versión nueva con los nombres de entonces, para que las instalaciones antiguas (compilaciones 26 y 27) se actualicen una vez; enseñan «compilación 1000000». Cuando no quede ninguna, se borra «ultima» en GitHub y se quita el paso «Transición» de `publicar.yml`.

## Publicar una versión

La versión está escrita en un solo sitio, `windows/src-tauri/Cargo.toml`; de ahí la leen Tauri, Android y los scripts.

1. Las novedades se van apuntando en `CHANGELOG.md`, en «Sin publicar».
2. Se lanzan a mano las tres compilaciones sobre `main` y se espera a que terminen bien.
3. **Actions → Publicar versión → Run workflow**, y se elige el tipo: **parche** (0.2.0 → 0.2.1, correcciones), **menor** (0.2.0 → 0.3.0, funciones nuevas) o **mayor** (0.2.0 → 1.0.0).
4. El flujo sube el número, pasa las notas de «Sin publicar» a la versión nueva, hace el commit y la etiqueta, crea la release en borrador, compila las tres plataformas desde la etiqueta, comprueba que están todas y solo entonces la publica.
5. `git pull`: el flujo deja el commit «Versión X» en `main`.

Si falla una plataforma, la release se queda en borrador y ninguna app la ve. Si fue algo pasajero (la red, GitHub), se relanza **solo el trabajo que falló** («Re-run failed jobs»), no el flujo entero, que subiría otra versión. Si el fallo es del código, se arregla en `main` y se publica un parche nuevo, juntando sus notas con las de la versión fallida; el borrador se borra a mano y la etiqueta no se mueve.

## Documentación

- [`CHANGELOG.md`](CHANGELOG.md): novedades de cada versión.
