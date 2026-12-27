package es.doc.doctext;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Actualizaciones (el mismo sistema que DOClipboard). Cada versión se publica en su propia release de GitHub (vX.Y.Z,
 * con notas), con el APK y DOCText-android-universal.json (scripts/publicar.py). Se consulta la última release
 * publicada; si su versión es posterior a la instalada (SemVer) y su versionCode mayor, la app lo avisa. Si se pide,
 * el APK se descarga, se comprueban tamaño y SHA-256 y se abre el instalador de Android (que siempre pide confirmar).
 *
 * El APK va firmado siempre con la misma clave (app/markdocs.keystore): por eso se instala encima sin perder nada.
 */
final class Actualizacion {

    private static final String API = "https://api.github.com/repos/daviddoc/DOCText/releases/latest";

    interface Js { void ejecutar(String js); }

    /** La versión encontrada, para descargarla. */
    private static volatile JSONObject pendiente;

    private Actualizacion() {}

    /** «0.2.0 · compilación 3 · d37286a», o «0.2.0 · compilación local». */
    static JSONObject info() throws Exception {
        return new JSONObject().put("version", BuildConfig.VERSION_NAME.split(" ")[0])
                .put("completa", BuildConfig.VERSION_NAME).put("local", esLocal());
    }

    /** Una compilación local nunca se actualiza. */
    private static boolean esLocal() { return BuildConfig.VERSION_NAME.contains("local"); }

    /** Mira en segundo plano y responde con markdocsActualizacion(versión nueva o null, error o null). */
    static void comprobar(Js js) {
        new Thread(() -> {
            String r;
            try {
                JSONObject n = esLocal() ? null : buscar();
                pendiente = n;
                r = n + ",null";
            } catch (Exception e) {
                r = "null," + JSONObject.quote(String.valueOf(e.getMessage()));
            }
            js.ejecutar("window.markdocsActualizacion&&window.markdocsActualizacion(" + r + ")");
        }).start();
    }

    private static JSONObject buscar() throws Exception {
        JSONObject rel = new JSONObject(new String(leer(API, 512 << 10), "UTF-8"));
        String url = Versiones.candidata(rel, BuildConfig.VERSION_NAME.split(" ")[0]);
        if (url == null) return null;
        return Versiones.validar(rel, new JSONObject(new String(leer(url, 64 << 10), "UTF-8")), BuildConfig.VERSION_CODE);
    }

    private static byte[] leer(String url, int limite) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(15000);
        con.setInstanceFollowRedirects(true);
        con.setRequestProperty("Accept", "application/vnd.github+json");
        con.setRequestProperty("User-Agent", "DOCText-Android");
        try {
            int code = con.getResponseCode();
            if (code != 200) throw new Exception("GitHub respondió " + code);
            try (InputStream in = con.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > limite) throw new Exception("respuesta demasiado grande");
                }
                return out.toByteArray();
            }
        } finally {
            con.disconnect();
        }
    }

    /**
     * Descarga el APK, comprueba tamaño y SHA-256 y abre el instalador. La
     * primera vez Android pide permitir que DOCText instale apps: se abre
     * esa pantalla y, al volver, hay que pulsar otra vez «Descargar».
     */
    static void descargar(Activity a, Js js) {
        JSONObject n = pendiente;
        if (n == null) {
            progreso(js, "No hay ninguna versión nueva que descargar.", true);
            return;
        }
        if (!a.getPackageManager().canRequestPackageInstalls()) {
            progreso(js, "Permite que DOCText instale apps y vuelve a pulsar «Descargar».", false);
            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            return;
        }
        DownloadManager dm = (DownloadManager) a.getSystemService(Context.DOWNLOAD_SERVICE);
        // Carpeta propia de la app: no hace falta permiso de almacenamiento. Se borran los APK de antes.
        File dir = a.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir != null) {
            File[] viejos = dir.listFiles((d, nombre) -> nombre.startsWith("DOCText-") && nombre.endsWith(".apk"));
            if (viejos != null) for (File f : viejos) f.delete();
        }
        String nombre = n.optString("archivo");
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(n.optString("url")))
                .setTitle("DOCText " + n.optString("version"))
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(a, Environment.DIRECTORY_DOWNLOADS, nombre);
        long id = dm.enqueue(r);
        File destino = dir != null ? new File(dir, nombre) : null;
        new Thread(() -> seguir(a, js, dm, id, destino, n.optLong("tamano"), n.optString("sha256"), n.optString("version"))).start();
    }

    /** Sigue la descarga, enseña el progreso, comprueba el APK y abre el instalador. */
    private static void seguir(Activity a, Js js, DownloadManager dm, long id, File destino, long tamano, String sha, String version) {
        int ultimo = -1;
        while (true) {
            try {
                Thread.sleep(400);
            } catch (InterruptedException e) {
                return;
            }
            int estado, pct;
            try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                if (c == null || !c.moveToFirst()) {
                    progreso(js, "La descarga se ha cancelado.", true);
                    return;
                }
                estado = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long hecho = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                pct = total > 0 ? (int) (hecho * 100 / total) : 0;
            }
            if (estado == DownloadManager.STATUS_SUCCESSFUL) {
                progreso(js, "Comprobando…", false);
                String error = Versiones.verificar(destino, tamano, sha);
                if (error != null) {
                    dm.remove(id);
                    progreso(js, error, true);
                    return;
                }
                progreso(js, "Descargada y comprobada. Instalando…", false);
                Uri uri = dm.getUriForDownloadedFile(id);
                Intent i = new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                a.runOnUiThread(() -> {
                    try {
                        a.startActivity(i);
                    } catch (Exception e) {
                        progreso(js, "No se pudo abrir el instalador: " + e.getMessage(), true);
                    }
                });
                return;
            }
            if (estado == DownloadManager.STATUS_FAILED) {
                progreso(js, "No se pudo descargar.", true);
                return;
            }
            if (pct != ultimo) {
                ultimo = pct;
                progreso(js, "Descargando la versión " + version + "… " + pct + " %", false);
            }
        }
    }

    private static void progreso(Js js, String texto, boolean fallo) {
        js.ejecutar("window.markdocsActualizacionAvance&&window.markdocsActualizacionAvance(" + JSONObject.quote(texto) + "," + fallo + ")");
    }

    /** La página de la versión encontrada (o la lista de versiones) en el navegador. */
    static void abrirPagina(Activity a) {
        JSONObject n = pendiente;
        a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(n != null ? n.optString("pagina", Versiones.PAGINA) : Versiones.PAGINA))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
}
