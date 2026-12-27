// DOCText para Windows: la app web (www/index.html) en una ventana con el motor de Edge (WebView2),
// más unas órdenes para leer y escribir la carpeta de la bóveda directamente en el disco.
// Portable: los datos de la ventana (ajustes, bóvedas recientes…) van en «DOCText_datos» junto al .exe.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod actualizacion;

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde::Serialize;
use std::fs;
use std::path::{Component, Path, PathBuf};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize)]
struct Entrada {
    path: String,
    kind: &'static str,
}

#[derive(Serialize)]
struct Omitida {
    path: String,
    error: String,
}

#[derive(Serialize)]
struct Listado {
    entradas: Vec<Entrada>,
    omitidas: Vec<Omitida>,
}

#[derive(Serialize)]
struct Hijo {
    name: String,
    kind: &'static str,
}

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

// Ruta dentro de la bóveda (con «/»), sin salirse de ella.
fn ruta(raiz: &str, rel: &str) -> Result<PathBuf, String> {
    let mut p = PathBuf::from(raiz);
    for parte in rel.split('/').filter(|s| !s.is_empty()) {
        let ok = Path::new(parte).components().all(|c| matches!(c, Component::Normal(_)));
        if !ok || parte == ".." {
            return Err(format!("ruta no válida: {rel}"));
        }
        p.push(parte);
    }
    Ok(p)
}

fn recorrer(dir: &Path, prefijo: &str, out: &mut Vec<Entrada>, omitidas: &mut Vec<Omitida>) {
    let lector = match fs::read_dir(dir) {
        Ok(l) => l,
        Err(e) => {
            omitidas.push(Omitida { path: prefijo.to_string(), error: e.to_string() });
            return;
        }
    };
    for ent in lector.flatten() {
        let nombre = ent.file_name().to_string_lossy().to_string();
        if nombre.starts_with('.') || nombre == "node_modules" {
            continue;
        }
        let rel = if prefijo.is_empty() { nombre.clone() } else { format!("{prefijo}/{nombre}") };
        let tipo = match ent.file_type() {
            Ok(t) => t,
            Err(_) => continue,
        };
        if tipo.is_dir() {
            out.push(Entrada { path: rel.clone(), kind: "folder" });
            recorrer(&ent.path(), &rel, out, omitidas);
        } else if tipo.is_file() {
            out.push(Entrada { path: rel, kind: "file" });
        }
        // Accesos directos y enlaces simbólicos: no se siguen (evita bucles).
    }
}

fn texto_de(bytes: Vec<u8>) -> String {
    let mut s = match String::from_utf8(bytes) {
        Ok(s) => s,
        Err(e) => String::from_utf8_lossy(e.as_bytes()).into_owned(),
    };
    if s.starts_with('\u{feff}') {
        s.remove(0);
    }
    s
}

fn escribir_bytes(p: &Path, datos: &[u8]) -> Result<(), String> {
    if let Some(padre) = p.parent() {
        fs::create_dir_all(padre).map_err(err)?;
    }
    fs::write(p, datos).map_err(err)
}

// Abre una dirección web (o de correo o teléfono) en el programa del sistema: la ventana de la app no abre pestañas.
#[tauri::command]
async fn abrir_web(url: String) -> Result<(), String> {
    let u = url.trim();
    let minus = u.to_ascii_lowercase();
    if !["http://", "https://", "mailto:", "tel:"].iter().any(|p| minus.starts_with(p)) {
        return Err("Solo se abren direcciones web, de correo o de teléfono".into());
    }
    #[cfg(target_os = "windows")]
    let r = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", u]).spawn();
    #[cfg(target_os = "macos")]
    let r = std::process::Command::new("open").arg(u).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = std::process::Command::new("xdg-open").arg(u).spawn();
    r.map(|_| ()).map_err(|e| format!("No se pudo abrir el enlace: {e}"))
}

#[tauri::command]
async fn existe(raiz: String) -> bool {
    Path::new(&raiz).is_dir()
}

// Las lecturas de disco van a hilos propios: si un archivo tarda (red, nube, disco dormido), no frenan al resto.
async fn aparte<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(err)?
}

#[tauri::command]
async fn listar(raiz: String) -> Result<Listado, String> {
    aparte(move || {
        let base = PathBuf::from(&raiz);
        fs::read_dir(&base).map_err(|e| format!("no se puede leer la carpeta «{raiz}»: {e}"))?;
        let mut entradas = Vec::new();
        let mut omitidas = Vec::new();
        recorrer(&base, "", &mut entradas, &mut omitidas);
        Ok(Listado { entradas, omitidas })
    })
    .await
}

#[tauri::command]
async fn listar_dir(raiz: String, rel: String) -> Result<Vec<Hijo>, String> {
    let mut v = Vec::new();
    for e in fs::read_dir(ruta(&raiz, &rel)?).map_err(err)?.flatten() {
        let carpeta = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
        v.push(Hijo { name: e.file_name().to_string_lossy().into_owned(), kind: if carpeta { "folder" } else { "file" } });
    }
    Ok(v)
}

#[tauri::command]
async fn leer(raiz: String, rel: String) -> Result<String, String> {
    aparte(move || Ok(texto_de(fs::read(ruta(&raiz, &rel)?).map_err(err)?))).await
}

#[tauri::command]
async fn leer_b64(raiz: String, rel: String) -> Result<String, String> {
    aparte(move || Ok(B64.encode(fs::read(ruta(&raiz, &rel)?).map_err(err)?))).await
}

// Registro de diagnóstico: DOCText_datos/registro.txt (errores de la ventana y avance del indexado).
#[tauri::command]
async fn registrar(app: tauri::AppHandle, texto: String) -> Result<(), String> {
    use std::io::Write;
    let base = match carpeta_datos() {
        Some(d) => d,
        None => app.path().app_data_dir().map_err(err)?,
    };
    fs::create_dir_all(&base).map_err(err)?;
    let ruta = base.join("registro.txt");
    // Si pasa de 1 MB se empieza de nuevo.
    if fs::metadata(&ruta).map(|m| m.len() > 1_000_000).unwrap_or(false) {
        let _ = fs::remove_file(&ruta);
    }
    let mut f = fs::OpenOptions::new().create(true).append(true).open(&ruta).map_err(err)?;
    writeln!(f, "{texto}").map_err(err)
}

#[tauri::command]
async fn escribir(raiz: String, rel: String, texto: String) -> Result<(), String> {
    escribir_bytes(&ruta(&raiz, &rel)?, texto.as_bytes())
}

#[tauri::command]
async fn escribir_b64(raiz: String, rel: String, datos: String) -> Result<(), String> {
    let bytes = B64.decode(datos.as_bytes()).map_err(err)?;
    escribir_bytes(&ruta(&raiz, &rel)?, &bytes)
}

#[tauri::command]
async fn crear_carpeta(raiz: String, rel: String) -> Result<(), String> {
    fs::create_dir_all(ruta(&raiz, &rel)?).map_err(err)
}

#[tauri::command]
async fn renombrar(raiz: String, de: String, a: String) -> Result<(), String> {
    let destino = ruta(&raiz, &a)?;
    if let Some(padre) = destino.parent() {
        fs::create_dir_all(padre).map_err(err)?;
    }
    fs::rename(ruta(&raiz, &de)?, destino).map_err(err)
}

// A la papelera de Windows; si no se puede, se borra.
#[tauri::command]
async fn borrar(raiz: String, rel: String) -> Result<(), String> {
    let p = ruta(&raiz, &rel)?;
    if p == PathBuf::from(&raiz) {
        return Err("no se puede borrar la bóveda".into());
    }
    if trash::delete(&p).is_ok() {
        return Ok(());
    }
    let r = if p.is_dir() { fs::remove_dir_all(&p) } else { fs::remove_file(&p) };
    r.map_err(err)
}

#[tauri::command]
async fn elegir_carpeta(app: tauri::AppHandle) -> Option<String> {
    let elegida = app.dialog().file().set_title("Carpeta de la bóveda").blocking_pick_folder()?;
    elegida.into_path().ok().map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
async fn guardar_como(app: tauri::AppHandle, nombre: String, datos: String) -> Result<Option<String>, String> {
    let bytes = B64.decode(datos.as_bytes()).map_err(err)?;
    let Some(destino) = app.dialog().file().set_file_name(&nombre).blocking_save_file() else {
        return Ok(None);
    };
    let p = destino.into_path().map_err(err)?;
    fs::write(&p, bytes).map_err(err)?;
    Ok(Some(p.to_string_lossy().into_owned()))
}

// Notas sueltas sin guardar (sin bóveda abierta): DOCText_datos/Borradores junto al .exe
// o, si ahí no se puede escribir, en la carpeta de datos de la app del usuario.
#[tauri::command]
async fn carpeta_borradores(app: tauri::AppHandle) -> Result<String, String> {
    let base = match carpeta_datos() {
        Some(d) => d,
        None => app.path().app_data_dir().map_err(err)?,
    };
    let d = base.join("Borradores");
    fs::create_dir_all(&d).map_err(err)?;
    Ok(d.to_string_lossy().into_owned())
}

// Carpeta donde está el programa (la del .AppImage en Linux, no la del montaje de solo lectura). La app busca ahí
// «.doctext» con el perfil (snippets, etiquetas, personas y ajustes) cuando la bóveda no lo tiene: sirve para llevar
// el .exe en un pendrive junto a sus datos.
#[tauri::command]
async fn carpeta_programa() -> Option<String> {
    let base = match std::env::var_os("APPIMAGE") {
        Some(a) => PathBuf::from(a),
        None => std::env::current_exe().ok()?,
    };
    Some(base.parent()?.to_string_lossy().into_owned())
}

// «DOCText_datos» junto al .exe (o al .AppImage), si se puede escribir ahí (en un pendrive, por ejemplo).
fn carpeta_datos() -> Option<PathBuf> {
    // En un AppImage el ejecutable vive en un montaje de solo lectura: los datos van junto al propio .AppImage.
    let base = match std::env::var_os("APPIMAGE") {
        Some(a) => PathBuf::from(a),
        None => std::env::current_exe().ok()?,
    };
    let padre = base.parent()?;
    let d = padre.join("DOCText_datos");
    // Antes se llamaba «DOCA_MarkDocs_datos»: se pasa a la nueva (ajustes, bóvedas recientes y borradores).
    let antigua = padre.join("DOCA_MarkDocs_datos");
    if !d.exists() && antigua.is_dir() {
        let _ = fs::rename(&antigua, &d);
    }
    fs::create_dir_all(&d).ok()?;
    let prueba = d.join(".prueba");
    fs::write(&prueba, b"ok").ok()?;
    let _ = fs::remove_file(prueba);
    Some(d)
}

// Linux: KDE (Wayland) busca el icono de la ventana en un .desktop con el mismo nombre que el programa
// (GTK usa el nombre del ejecutable como identificador de la ventana). Sin él sale la «W» genérica.
// Se crea (o se actualiza si el ejecutable ha cambiado de sitio) en ~/.local/share/applications,
// con el icono en ~/.local/share/icons; así además aparece en el menú de aplicaciones.
#[cfg(target_os = "linux")]
fn integrar_escritorio() -> Option<()> {
    if std::env::var_os("APPIMAGE").is_some() {
        return None;
    }
    let exe = std::env::current_exe().ok()?;
    let nombre = std::env::args_os()
        .next()
        .and_then(|a| Path::new(&a).file_name().map(|n| n.to_string_lossy().into_owned()))
        .filter(|n| !n.is_empty())?;
    let datos = std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")))?;
    let iconos = datos.join("icons");
    let icono = iconos.join("doctext.png");
    // Restos de cuando el programa se llamaba DOCA MarkDocs.
    let _ = fs::remove_file(iconos.join("doca-markdocs.png"));
    let _ = fs::remove_file(datos.join("applications").join("DOCA_MarkDocs-linux.desktop"));
    let png: &[u8] = include_bytes!("../icons/icon.png");
    if fs::read(&icono).ok().as_deref() != Some(png) {
        fs::create_dir_all(&iconos).ok()?;
        fs::write(&icono, png).ok()?;
    }
    // Exec: ruta entre comillas, escapando lo que pide la especificación de .desktop.
    let ruta = exe.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\"").replace('`', "\\`").replace('$', "\\$").replace('%', "%%");
    let contenido = format!(
        "[Desktop Entry]\nType=Application\nName=DOCText\nComment=Editor y visor de Markdown\nExec=\"{ruta}\"\nIcon={}\nTerminal=false\nCategories=Office;TextEditor;\nStartupWMClass={nombre}\nStartupNotify=true\n",
        icono.to_string_lossy()
    );
    let apps = datos.join("applications");
    let desktop = apps.join(format!("{nombre}.desktop"));
    if fs::read_to_string(&desktop).ok().as_deref() != Some(contenido.as_str()) {
        fs::create_dir_all(&apps).ok()?;
        fs::write(&desktop, contenido).ok()?;
    }
    Some(())
}

fn main() {
    // Si viene de una actualización, espera a que la versión anterior se cierre; y borra lo que esta dejó.
    actualizacion::esperar_si_toca();
    actualizacion::limpiar();
    #[cfg(target_os = "linux")]
    let _ = integrar_escritorio();
    // En Linux (sobre todo dentro de un AppImage) el WebKitWebProcess se cae con la aceleración gráfica del sistema:
    // se desactivan el renderizador DMA-BUF y el modo compositor, salvo que la persona ya haya puesto su propio valor.
    #[cfg(target_os = "linux")]
    for (k, v) in [("WEBKIT_DISABLE_DMABUF_RENDERER", "1"), ("WEBKIT_DISABLE_COMPOSITING_MODE", "1")] {
        if std::env::var_os(k).is_none() {
            std::env::set_var(k, v);
        }
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            existe, listar, listar_dir, leer, leer_b64, escribir, escribir_b64, crear_carpeta, renombrar, borrar,
            elegir_carpeta, guardar_como, carpeta_borradores, carpeta_programa, registrar, abrir_web,
            actualizacion::actualizacion_info, actualizacion::actualizacion_comprobar,
            actualizacion::actualizacion_instalar, actualizacion::actualizacion_pagina
        ])
        .setup(|app| {
            let mut ventana = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("DOCText")
                .inner_size(1280.0, 820.0)
                .min_inner_size(480.0, 360.0)
                // Sin esto, Windows se queda los arrastres y no funcionan los de la app (mover notas, soltar archivos).
                .disable_drag_drop_handler();
            if let Some(d) = carpeta_datos() {
                ventana = ventana.data_directory(d);
            }
            ventana.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("no se pudo arrancar DOCText");
}
