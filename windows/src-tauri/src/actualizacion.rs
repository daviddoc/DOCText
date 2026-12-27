//! Actualizaciones (el mismo sistema que DOClipboard). Cada versión se publica en su propia release de GitHub (vX.Y.Z,
//! con notas), con el ejecutable de cada plataforma y un .json que lo describe (scripts/publicar.py). Al arrancar, y a
//! mano desde Ajustes, se consulta la última release publicada; si su versión es posterior a la instalada (SemVer) y
//! trae archivo para esta plataforma, se avisa. Solo se actualiza si se le pide.
//!
//! Actualizar = descargar el ejecutable, comprobar tamaño y SHA-256, ponerlo en lugar del actual (misma carpeta y
//! mismo nombre) y reiniciar. Los datos (DOCText_datos) y las bóvedas no se tocan.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Emitter;

const API: &str = "https://api.github.com/repos/daviddoc/DOCText/releases/latest";
const DESCARGAS: &str = "https://github.com/daviddoc/DOCText/releases/download/";
pub const VERSIONES: &str = "https://github.com/daviddoc/DOCText/releases";
#[cfg(windows)]
const PLATAFORMA: (&str, &str) = ("windows", "x64");
#[cfg(not(windows))]
const PLATAFORMA: (&str, &str) = ("linux", "x86_64");

/// La release, tal como la da la API de GitHub (solo lo que se usa).
#[derive(Deserialize, Debug)]
struct Release {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    published_at: Option<String>,
    body: Option<String>,
    html_url: String,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize, Debug)]
struct Asset {
    name: String,
    size: u64,
    browser_download_url: String,
}

/// El .json de cada plataforma (scripts/publicar.py).
#[derive(Deserialize, Debug)]
struct Manifiesto {
    version: String,
    compilacion: u64,
    commit: String,
    plataforma: String,
    arquitectura: String,
    archivo: String,
    tamano: u64,
    sha256: String,
    tag: String,
}

/// Una versión publicada más nueva que la instalada.
#[derive(Clone, Serialize, Debug, PartialEq)]
pub struct Nueva {
    pub version: String,
    pub tag: String,
    pub compilacion: u64,
    pub commit: String,
    /// Fecha de publicación (ISO 8601).
    pub fecha: String,
    /// Notas de la versión (Markdown de CHANGELOG.md).
    pub notas: String,
    /// Página de la release en GitHub.
    pub pagina: String,
    pub archivo: String,
    pub url: String,
    pub tamano: u64,
    pub sha256: String,
}

/// Número de la compilación de GitHub Actions; `None` en una compilación local,
/// que nunca se actualiza sola.
pub fn compilacion_actual() -> Option<u64> {
    option_env!("GITHUB_RUN_NUMBER")?.parse().ok()
}

/// «0.2.0 · compilación 3 · d37286a», o «0.2.0 · compilación local».
pub fn version_completa() -> String {
    let v = env!("CARGO_PKG_VERSION");
    match (compilacion_actual(), option_env!("DOC_COMMIT")) {
        (Some(n), Some(c)) if !c.is_empty() => format!("{v} · compilación {n} · {c}"),
        (Some(n), _) => format!("{v} · compilación {n}"),
        _ => format!("{v} · compilación local"),
    }
}

fn nombre_manifiesto() -> String {
    format!("DOCText-{}-{}.json", PLATAFORMA.0, PLATAFORMA.1)
}

/// La última versión publicada, si es posterior a esta y trae archivo para esta plataforma.
pub fn comprobar() -> Result<Option<Nueva>, String> {
    if compilacion_actual().is_none() {
        return Ok(None);
    }
    let datos = bajar(API, 512 * 1024, |_| {})?;
    let rel: Release = serde_json::from_slice(&datos).map_err(|e| format!("respuesta de GitHub no válida: {e}"))?;
    let Some(asset) = candidata(&rel, env!("CARGO_PKG_VERSION"))? else { return Ok(None) };
    let bytes = bajar(&asset.browser_download_url, 64 * 1024, |_| {})?;
    let m: Manifiesto = serde_json::from_slice(&bytes).map_err(|e| format!("información de versión no válida: {e}"))?;
    validar(&rel, m).map(Some)
}

/// Si la release es posterior a `instalada` y tiene .json para esta plataforma, ese .json.
fn candidata<'a>(rel: &'a Release, instalada: &str) -> Result<Option<&'a Asset>, String> {
    if rel.draft || rel.prerelease {
        return Ok(None);
    }
    let publicada = semver::Version::parse(rel.tag_name.trim_start_matches('v'))
        .map_err(|_| format!("la etiqueta {} no es una versión", rel.tag_name))?;
    let instalada = semver::Version::parse(instalada).map_err(|e| e.to_string())?;
    if publicada <= instalada {
        return Ok(None);
    }
    // Sin archivo para esta plataforma no hay nada que ofrecer.
    Ok(rel.assets.iter().find(|a| a.name == nombre_manifiesto()))
}

/// Comprueba que el .json es de esta release y esta plataforma, y que su archivo está en ella.
fn validar(rel: &Release, m: Manifiesto) -> Result<Nueva, String> {
    let version = rel.tag_name.trim_start_matches('v');
    if m.tag != rel.tag_name || m.version != version {
        return Err(format!("el .json es de {} y la release de {}", m.tag, rel.tag_name));
    }
    if (m.plataforma.as_str(), m.arquitectura.as_str()) != PLATAFORMA {
        return Err(format!("el .json es para {} {}", m.plataforma, m.arquitectura));
    }
    let asset = rel.assets.iter().find(|a| a.name == m.archivo).ok_or_else(|| format!("falta {} en la release", m.archivo))?;
    if asset.size != m.tamano {
        return Err(format!("{}: el tamaño no coincide con el .json", m.archivo));
    }
    let url = &asset.browser_download_url;
    if !url.starts_with(&format!("{DESCARGAS}{}/", rel.tag_name)) {
        return Err(format!("dirección de descarga inesperada: {url}"));
    }
    if !rel.html_url.starts_with(VERSIONES) {
        return Err(format!("página de la versión inesperada: {}", rel.html_url));
    }
    if m.sha256.len() != 64 || !m.sha256.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("SHA-256 no válido en el .json".into());
    }
    Ok(Nueva {
        version: m.version,
        tag: m.tag,
        compilacion: m.compilacion,
        commit: m.commit,
        fecha: rel.published_at.clone().unwrap_or_default(),
        notas: rel.body.clone().unwrap_or_default().chars().take(8000).collect(),
        pagina: rel.html_url.clone(),
        archivo: m.archivo,
        url: url.clone(),
        tamano: m.tamano,
        sha256: m.sha256,
    })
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

/// Descarga la versión nueva y la pone en lugar del ejecutable actual. Devuelve la ruta del ejecutable.
fn instalar(n: &Nueva, avance: impl Fn(String)) -> Result<PathBuf, String> {
    let mut ultimo = u64::MAX;
    let datos = bajar(&n.url, n.tamano + 1, |hecho| {
        let pct = hecho * 100 / n.tamano.max(1);
        if pct != ultimo {
            ultimo = pct;
            avance(format!("Descargando la versión {}… {pct} %", n.version));
        }
    })?;
    avance("Comprobando…".into());
    verificar(n, &datos)?;
    let exe = std::env::current_exe().map_err(|e| format!("no se encuentra el ejecutable: {e}"))?;
    let dir = exe.parent().ok_or("el ejecutable no está en ninguna carpeta")?;
    let tmp = dir.join(".DOCText.nuevo");
    std::fs::write(&tmp, &datos).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        format!("no se puede escribir en {}: {e}. Descárgala desde la página de la versión.", dir.display())
    })?;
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

/// La versión encontrada: se guarda aquí para que «instalar» solo pueda usar una ya comprobada.
static PENDIENTE: Mutex<Option<Nueva>> = Mutex::new(None);

fn pendiente() -> Option<Nueva> {
    PENDIENTE.lock().ok().and_then(|p| p.clone())
}

#[derive(Serialize)]
pub struct Info {
    version: &'static str,
    completa: String,
    local: bool,
}

#[tauri::command]
pub fn actualizacion_info() -> Info {
    Info { version: env!("CARGO_PKG_VERSION"), completa: version_completa(), local: compilacion_actual().is_none() }
}

#[tauri::command]
pub async fn actualizacion_comprobar() -> Result<Option<Nueva>, String> {
    let nueva = tauri::async_runtime::spawn_blocking(comprobar).await.map_err(|e| e.to_string())??;
    if let Ok(mut p) = PENDIENTE.lock() {
        *p = nueva.clone();
    }
    Ok(nueva)
}

/// Descarga, comprueba, sustituye y reinicia. Va contando lo que hace con «actualizacion-avance».
#[tauri::command]
pub async fn actualizacion_instalar(app: tauri::AppHandle) -> Result<(), String> {
    let nueva = pendiente().ok_or("no hay ninguna versión nueva")?;
    let a = app.clone();
    let exe = tauri::async_runtime::spawn_blocking(move || {
        instalar(&nueva, |texto| {
            let _ = a.emit("actualizacion-avance", texto);
        })
    })
    .await
    .map_err(|e| e.to_string())??;
    let _ = app.emit("actualizacion-avance", "Reiniciando…");
    std::process::Command::new(&exe)
        .arg("--esperar")
        .arg(std::process::id().to_string())
        .spawn()
        .map_err(|e| format!("la versión nueva está puesta, pero no se pudo arrancar: {e}. Cierra DOCText y ábrelo otra vez."))?;
    app.exit(0);
    Ok(())
}

/// Abre en el navegador la página de la versión nueva o, si no la hay, la lista de versiones.
#[tauri::command]
pub async fn actualizacion_pagina() -> Result<(), String> {
    crate::abrir_web(pendiente().map(|n| n.pagina).unwrap_or_else(|| VERSIONES.into())).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, con_manifiesto: bool) -> Release {
        let (p, a) = PLATAFORMA;
        let ext = if p == "windows" { ".exe" } else { "" };
        let v = tag.trim_start_matches('v');
        let mut assets = vec![Asset {
            name: format!("DOCText-{v}-{p}-{a}{ext}"),
            size: 10,
            browser_download_url: format!("{DESCARGAS}{tag}/DOCText-{v}-{p}-{a}{ext}"),
        }];
        if con_manifiesto {
            assets.push(Asset { name: nombre_manifiesto(), size: 300, browser_download_url: format!("{DESCARGAS}{tag}/{}", nombre_manifiesto()) });
        }
        Release {
            tag_name: tag.into(), draft: false, prerelease: false, published_at: Some("2026-12-26T20:00:00Z".into()),
            body: Some("### Novedades\n- Algo".into()), html_url: format!("{VERSIONES}/tag/{tag}"), assets,
        }
    }

    fn manifiesto(tag: &str) -> Manifiesto {
        let (p, a) = PLATAFORMA;
        let ext = if p == "windows" { ".exe" } else { "" };
        let v = tag.trim_start_matches('v');
        Manifiesto {
            version: v.into(), compilacion: 30, commit: "abc1234".into(), plataforma: p.into(), arquitectura: a.into(),
            archivo: format!("DOCText-{v}-{p}-{a}{ext}"), tamano: 10, sha256: hex(&Sha256::digest(b"ejecutable")), tag: tag.into(),
        }
    }

    #[test]
    fn compara_versiones() {
        let rel = release("v0.7.0", true);
        assert!(candidata(&rel, "0.6.0").unwrap().is_some());
        assert!(candidata(&rel, "0.7.0").unwrap().is_none(), "la misma");
        assert!(candidata(&rel, "0.10.0").unwrap().is_none(), "nunca a una anterior");
        assert!(candidata(&release("v0.10.0", true), "0.9.0").unwrap().is_some(), "0.10 > 0.9, no como texto");
        assert!(candidata(&release("v1.0.0", true), "1.0.0-beta.2").unwrap().is_some());
        assert!(candidata(&release("v0.7.0", false), "0.6.0").unwrap().is_none(), "sin archivo para esta plataforma");
        let mut borrador = release("v0.8.0", true);
        borrador.draft = true;
        assert!(candidata(&borrador, "0.6.0").unwrap().is_none());
        let mut previa = release("v0.8.0", true);
        previa.prerelease = true;
        assert!(candidata(&previa, "0.6.0").unwrap().is_none());
        assert!(candidata(&release("ultima", true), "0.6.0").is_err());
    }

    #[test]
    fn valida_el_manifiesto() {
        let rel = release("v0.7.0", true);
        let n = validar(&rel, manifiesto("v0.7.0")).unwrap();
        assert_eq!((n.version.as_str(), n.tamano), ("0.7.0", 10));
        assert!(n.url.starts_with("https://github.com/daviddoc/DOCText/releases/download/v0.7.0/"));
        assert!(validar(&rel, manifiesto("v0.6.9")).unwrap_err().contains("el .json es de"));
        let mut m = manifiesto("v0.7.0");
        m.tamano = 11;
        assert!(validar(&rel, m).is_err());
        let mut m = manifiesto("v0.7.0");
        m.plataforma = "android".into();
        assert!(validar(&rel, m).is_err());
        let mut rel2 = release("v0.7.0", true);
        rel2.assets[0].browser_download_url = "https://ejemplo.com/malo".into();
        assert!(validar(&rel2, manifiesto("v0.7.0")).unwrap_err().contains("inesperada"));
        let mut m = manifiesto("v0.7.0");
        m.sha256 = "abc".into();
        assert!(validar(&rel, m).unwrap_err().contains("SHA-256"));
        let mut m = manifiesto("v0.7.0");
        m.archivo = "otro".into();
        assert!(validar(&rel, m).unwrap_err().contains("falta"));
        let mut rel3 = release("v0.7.0", true);
        rel3.html_url = "https://ejemplo.com/".into();
        assert!(validar(&rel3, manifiesto("v0.7.0")).is_err());
        // Lo que devuelve la API (campos de sobra incluidos).
        let api = r#"{"tag_name":"v0.7.0","draft":false,"prerelease":false,"published_at":"2026-12-26T20:00:00Z","body":"x","html_url":"h","assets":[{"name":"a","size":1,"browser_download_url":"u","content_type":"x"}],"author":{}}"#;
        assert_eq!(serde_json::from_str::<Release>(api).unwrap().assets.len(), 1);
    }

    #[test]
    fn verifica_la_descarga() {
        let n = validar(&release("v0.7.0", true), manifiesto("v0.7.0")).unwrap();
        assert!(verificar(&n, b"ejecutable").is_ok());
        assert!(verificar(&n, b"ejecutablf").unwrap_err().contains("SHA-256"));
        assert!(verificar(&n, b"ejecu").unwrap_err().contains("incompleta"));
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
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(std::fs::metadata(&exe).unwrap().permissions().mode() & 0o777, 0o755);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
