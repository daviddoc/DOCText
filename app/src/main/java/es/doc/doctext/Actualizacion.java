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
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Actualizaciones (igual que en DOClipboard). GitHub Actions publica cada compilación en la release «ultima»
 * (solo queda la última) con el APK y DOCText-android.json. La app mira ese .json; si la compilación es más nueva,
 * lo avisa y, si se pide, descarga el APK y abre el instalador de Android (que siempre pide confirmar).
 * El APK va firmado siempre con la misma clave (app/markdocs.keystore), así que Android lo instala encima.
 */
final class Actualizacion {

    static final String BASE = "https://github.com/daviddoc/DOCText/releases/download/ultima/";
    static final String MANIFIESTO = BASE + "DOCText-android.json";
    static final String APK = BASE + "DOCText.apk";

    interface Js { void ejecutar(String js); }

    private Actualizacion() {}

    /** Compilación instalada; 0 si es una compilación local (nunca se actualiza). */
    static long compilacionActual() {
        return BuildConfig.VERSION_CODE > 1 ? BuildConfig.VERSION_CODE : 0;
    }

    /** Mira en segundo plano y responde con markdocsActualizacion(json o null, mensaje o null). */
    static void comprobar(Js js, boolean manual) {
        new Thread(() -> {
            String r;
            try {
                long actual = compilacionActual();
                if (actual == 0) {
                    r = "null," + (manual ? JSONObject.quote("Es una compilación local: no se actualiza.") : "null");
                } else {
                    JSONObject n = new JSONObject(new String(leer(MANIFIESTO), "UTF-8"));
                    boolean nueva = n.optLong("compilacion", 0) > actual;
                    r = (nueva ? n.toString() : "null") + "," + (manual && !nueva ? JSONObject.quote("Tienes la última compilación.") : "null");
                }
            } catch (Exception e) {
                r = "null," + (manual ? JSONObject.quote("No se pudo comprobar: " + e.getMessage()) : "null");
            }
            js.ejecutar("window.markdocsActualizacion&&window.markdocsActualizacion(" + r + ")");
        }).start();
    }

    private static byte[] leer(String url) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(15000);
        con.setInstanceFollowRedirects(true);
        try {
            int code = con.getResponseCode();
            if (code != 200) throw new Exception("GitHub respondió " + code);
            try (InputStream in = con.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0 && out.size() < 64 * 1024) out.write(buf, 0, n);
                return out.toByteArray();
            }
        } finally {
            con.disconnect();
        }
    }

    /** Descarga el APK y abre el instalador. La primera vez Android pide permitir que DOCText instale apps. */
    static void descargar(Activity a, Js js, long compilacion) {
        if (!a.getPackageManager().canRequestPackageInstalls()) {
            avance(js, "Permite que DOCText instale apps y vuelve a pulsar «Descargar».", false);
            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            return;
        }
        DownloadManager dm = (DownloadManager) a.getSystemService(Context.DOWNLOAD_SERVICE);
        java.io.File dir = a.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS); // carpeta propia: sin permisos
        if (dir != null) {
            java.io.File[] viejos = dir.listFiles((d, n) -> n.startsWith("DOCText-") && n.endsWith(".apk"));
            if (viejos != null) for (java.io.File f : viejos) f.delete();
        }
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(APK))
                .setTitle("DOCText, compilación " + compilacion)
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(a, Environment.DIRECTORY_DOWNLOADS, "DOCText-" + compilacion + ".apk");
        long id = dm.enqueue(r);
        new Thread(() -> seguir(a, js, dm, id)).start();
    }

    private static void seguir(Activity a, Js js, DownloadManager dm, long id) {
        int ultimo = -1;
        while (true) {
            try { Thread.sleep(400); } catch (InterruptedException e) { return; }
            int estado, pct;
            try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                if (c == null || !c.moveToFirst()) { avance(js, "La descarga se ha cancelado.", true); return; }
                estado = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long hecho = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                pct = total > 0 ? (int) (hecho * 100 / total) : 0;
            }
            if (estado == DownloadManager.STATUS_SUCCESSFUL) {
                avance(js, "Descargada. Abriendo el instalador…", false);
                Uri uri = dm.getUriForDownloadedFile(id);
                Intent i = new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                a.runOnUiThread(() -> {
                    try { a.startActivity(i); }
                    catch (Exception e) { avance(js, "No se pudo abrir el instalador: " + e.getMessage(), true); }
                });
                return;
            }
            if (estado == DownloadManager.STATUS_FAILED) { avance(js, "No se pudo descargar.", true); return; }
            if (pct != ultimo) { ultimo = pct; avance(js, "Descargando… " + pct + " %", false); }
        }
    }

    private static void avance(Js js, String texto, boolean fallo) {
        js.ejecutar("window.markdocsActualizacionAvance&&window.markdocsActualizacionAvance(" + JSONObject.quote(texto) + "," + fallo + ")");
    }

    /** Alternativa: descargar el APK con el navegador. */
    static void enNavegador(Activity a) {
        a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
}
