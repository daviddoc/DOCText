//! Actualizaciones (igual que en DOClipboard). GitHub Actions publica cada compilación en una única release,
//! «ultima» (rolling release: no se acumulan versiones), con el ejecutable y un .json que dice qué compilación es,
//! cuánto ocupa y su SHA-256. La app lee ese .json al arrancar; si hay una compilación más nueva lo avisa, y solo se
//! actualiza si se le pide.
//!
//! Actualizar = descargar el ejecutable, comprobar tamaño y SHA-256, ponerlo en lugar del actual (misma carpeta y
//! mismo nombre) y reiniciar. Los datos (DOCText_datos) y las bóvedas no se tocan.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Emitter;

const BASE: &str = "https://github.com/daviddoc/DOCText/releases/download/ultima/";
#[cfg(windows)]
const MANIFIESTO: &str = "DOCText-windows.json";
#[cfg(not(windows))]
const MANIFIESTO: &str = "DOCText-linux.json";

/// Lo que publica la compilación (.github/workflows/compilar.yml).
#[derive(Clone, Serialize, Deserialize, Debug, PartialEq)]
pub struct Nueva {
    pub compilacion: u64,
    #[serde(default)]
    pub commit: String,
    #[serde(default)]
    pub fecha: String,
    pub archivo: String,
    pub tamano: u64,
    pub sha256: String,
}

/// Número de la compilación de GitHub Actions; `None` en una compilación local, que nunca se actualiza sola.
pub fn compilacion_actual() -> Option<u64> {
    option_env!("GITHUB_RUN_NUMBER")?.parse().ok()
}

fn agente() -> ureq::Agent {
    // Certificados del sistema: así funciona también en redes que inspeccionan HTTPS con su propia autoridad.
    let tls = ureq::tls::TlsConfig::builder().root_certs(ureq::tls::RootCerts::PlatformVerifier).build();
    ureq::Agent::config_builder()
        .tls_config(tls)
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_global(Some(Duration::from_secs(600)))
        .user_agent(concat!("DOCText/", env!("CARGO_PKG_VERSION")))
        .build()
        .into()
}

fn bajar(url: &str, limite: u64, mut avance: impl FnMut(u64)) -> Result<Vec<u8>, String> {
    let mut r = agente().get(url).call().map_err(|e| match e {
        ureq::Error::StatusCode(c) => format!("GitHub respondió {c}"),
        ureq::Error::Timeout(_) => "GitHub no respondió a tiempo".into(),
        otro => otro.to_string(),
    })?;
    let mut lector = r.body_mut().with_config().limit(limite).reader();
    let mut datos = Vec::new();
    let mut buf = vec![0u8; 64 * 1024];
    loop {
        let n = lector.read(&mut buf).map_err(|e| format!("descarga interrumpida ({e})"))?;
        if n == 0 {
            break;
        }
        datos.extend_from_slice(&buf[..n]);
        avance(datos.len() as u64);
    }
    Ok(datos)
}

/// La compilación publicada, si es más nueva que esta.
pub fn comprobar() -> Result<Option<Nueva>, String> {
    let Some(actual) = compilacion_actual() else { return Ok(None) };
    let datos = bajar(&format!("{BASE}{MANIFIESTO}"), 64 * 1024, |_| {})?;
    let nueva: Nueva = serde_json::from_slice(&datos).map_err(|e| format!("información de versión no válida: {e}"))?;
    Ok((nueva.compilacion > actual).then_some(nueva))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Comprueba que lo descargado es exactamente lo publicado.
fn verificar(n: &Nueva, datos: &[u8]) -> Result<(), String> {
    if datos.len() as u64 != n.tamano {
        return Err(format!("la descarga está incompleta ({} de {} bytes)", datos.len(), n.tamano));
    }
    if !hex(&Sha256::digest(datos)).eq_ignore_ascii_case(n.sha256.trim()) {
        return Err("la descarga no coincide con la publicada (SHA-256 distinto)".into());
    }
    Ok(())
}

/// Descarga la compilación nueva y la pone en lugar del ejecutable actual. Devuelve la ruta del ejecutable.
pub fn instalar(n: &Nueva, avance: impl FnMut(u64)) -> Result<PathBuf, String> {
    if n.archivo.contains('/') || n.archivo.contains('\\') {
        return Err("nombre de archivo no válido".into());
    }
    let datos = bajar(&format!("{BASE}{}", n.archivo), 512 * 1024 * 1024, avance)?;
    verificar(n, &datos)?;
    let exe = std::env::current_exe().map_err(|e| format!("no se encuentra el ejecutable: {e}"))?;
    let dir = exe.parent().ok_or("el ejecutable no está en ninguna carpeta")?;
    let tmp = dir.join(".DOCText.nuevo");
    std::fs::write(&tmp, &datos).map_err(|e| format!("no se puede escribir en {}: {e}", dir.display()))?;
    sustituir(&tmp, &exe).inspect_err(|_| {
        let _ = std::fs::remove_file(&tmp);
    })?;
    Ok(exe)
}

#[cfg(unix)]
fn sustituir(nuevo: &Path, exe: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(nuevo, std::fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
    // Renombrar encima de un ejecutable en marcha está permitido: este proceso sigue con el antiguo hasta que termina.
    std::fs::rename(nuevo, exe).map_err(|e| format!("no se pudo sustituir {}: {e}", exe.display()))
}

#[cfg(windows)]
fn sustituir(nuevo: &Path, exe: &Path) -> Result<(), String> {
    // Windows no deja borrar ni sobrescribir un .exe en marcha, pero sí renombrarlo: el antiguo pasa a .old y se borra
    // en el siguiente arranque.
    let viejo = antiguo(exe);
    let _ = std::fs::remove_file(&viejo);
    std::fs::rename(exe, &viejo).map_err(|e| format!("no se pudo apartar {}: {e}", exe.display()))?;
    if let Err(e) = std::fs::rename(nuevo, exe) {
        let _ = std::fs::rename(&viejo, exe);
        return Err(format!("no se pudo poner la versión nueva: {e}"));
    }
    Ok(())
}

#[cfg(windows)]
fn antiguo(exe: &Path) -> PathBuf {
    let mut s = exe.as_os_str().to_owned();
    s.push(".old");
    PathBuf::from(s)
}

/// Al arrancar: borra lo que haya dejado una actualización anterior.
pub fn limpiar() {
    if let Ok(exe) = std::env::current_exe() {
        #[cfg(windows)]
        let _ = std::fs::remove_file(antiguo(&exe));
        if let Some(dir) = exe.parent() {
            let _ = std::fs::remove_file(dir.join(".DOCText.nuevo"));
        }
    }
}

/// Si se arrancó con `--esperar PID`, espera (como mucho 15 s) a que ese proceso termine: la versión anterior tiene
/// que soltar su carpeta de datos antes de que esta la use.
pub fn esperar_si_toca() {
    let args: Vec<String> = std::env::args().collect();
    let Some(pid) = args.iter().position(|a| a == "--esperar").and_then(|i| args.get(i + 1)).and_then(|p| p.parse::<u32>().ok()) else {
        return;
    };
    esperar_proceso(pid, Duration::from_secs(15));
}

#[cfg(unix)]
fn esperar_proceso(pid: u32, max: Duration) {
    let fin = std::time::Instant::now() + max;
    while Path::new(&format!("/proc/{pid}")).exists() && std::time::Instant::now() < fin {
        std::thread::sleep(Duration::from_millis(100));
    }
}

#[cfg(windows)]
fn esperar_proceso(pid: u32, max: Duration) {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};
    unsafe {
        let h = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
        if !h.is_null() {
            WaitForSingleObject(h, max.as_millis() as u32);
            CloseHandle(h);
        }
    }
}

// ---------- Órdenes para la app web ----------

#[derive(Serialize)]
pub struct Info {
    compilacion: Option<u64>,
    plataforma: &'static str,
}

#[tauri::command]
pub fn actualizacion_info() -> Info {
    Info { compilacion: compilacion_actual(), plataforma: if cfg!(windows) { "windows" } else { "linux" } }
}

#[tauri::command]
pub async fn actualizacion_comprobar() -> Result<Option<Nueva>, String> {
    tauri::async_runtime::spawn_blocking(comprobar).await.map_err(|e| e.to_string())?
}

/// Descarga, sustituye y reinicia. Mientras descarga manda «actualizacion-avance» con el porcentaje.
#[tauri::command]
pub async fn actualizacion_instalar(app: tauri::AppHandle, nueva: Nueva) -> Result<(), String> {
    let a = app.clone();
    let total = nueva.tamano.max(1);
    let exe = tauri::async_runtime::spawn_blocking(move || {
        let mut ultimo = u64::MAX;
        instalar(&nueva, |hecho| {
            let pct = hecho * 100 / total;
            if pct != ultimo {
                ultimo = pct;
                let _ = a.emit("actualizacion-avance", pct);
            }
        })
    })
    .await
    .map_err(|e| e.to_string())??;
    std::process::Command::new(&exe)
        .arg("--esperar")
        .arg(std::process::id().to_string())
        .spawn()
        .map_err(|e| format!("La versión nueva está puesta, pero no se pudo arrancar: {e}. Ciérrala y ábrela otra vez."))?;
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifica_y_lee_el_json() {
        let datos = b"ejecutable";
        let n = Nueva { compilacion: 40, commit: "abc".into(), fecha: String::new(), archivo: "DOCText-linux".into(), tamano: datos.len() as u64, sha256: hex(&Sha256::digest(datos)) };
        assert!(verificar(&n, datos).is_ok());
        assert!(verificar(&n, b"ejecutablf").unwrap_err().contains("SHA-256"));
        assert!(verificar(&n, b"ejec").unwrap_err().contains("incompleta"));
        let json = r#"{"plataforma":"linux","compilacion":41,"commit":"6c7e5a4","fecha":"2026-12-21T10:00:00Z","archivo":"DOCText-linux","tamano":10,"sha256":"ABC"}"#;
        let p: Nueva = serde_json::from_str(json).unwrap();
        assert_eq!((p.compilacion, p.archivo.as_str()), (41, "DOCText-linux"));
    }

    #[cfg(unix)]
    #[test]
    fn sustituye_un_ejecutable() {
        let dir = std::env::temp_dir().join(format!("doctext-act-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("DOCText-linux");
        std::fs::write(&exe, b"viejo").unwrap();
        let nuevo = dir.join(".DOCText.nuevo");
        std::fs::write(&nuevo, b"nuevo").unwrap();
        sustituir(&nuevo, &exe).unwrap();
        assert_eq!(std::fs::read(&exe).unwrap(), b"nuevo");
        assert!(!nuevo.exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
