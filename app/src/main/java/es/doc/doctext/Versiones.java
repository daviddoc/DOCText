package es.doc.doctext;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.security.MessageDigest;

/**
 * Lo que decide si una release de GitHub se ofrece como actualización. Sin nada de Android, para poder probarlo
 * (app/src/test/java/es/doc/doctext/VersionesTest.java).
 */
final class Versiones {

    static final String PAGINA = "https://github.com/daviddoc/DOCText/releases";
    static final String DESCARGAS = PAGINA + "/download/";
    static final String MANIFIESTO = "DOCText-android-universal.json";
    private static final String SEMVER = "\\d{1,6}\\.\\d{1,6}\\.\\d{1,6}(-[0-9A-Za-z-]+(\\.[0-9A-Za-z-]+)*)?";

    private Versiones() {}

    /** SemVer: negativo si a < b. Una versión final va después de sus -alpha, -beta, -rc. */
    static int comparar(String a, String b) {
        String[] pa = a.split("-", 2), pb = b.split("-", 2);
        String[] na = pa[0].split("\\."), nb = pb[0].split("\\.");
        for (int i = 0; i < 3; i++) {
            int d = Long.compare(Long.parseLong(na[i]), Long.parseLong(nb[i]));
            if (d != 0) return d;
        }
        if (pa.length == 1 || pb.length == 1) return Integer.compare(pb.length, pa.length);
        String[] xa = pa[1].split("\\."), xb = pb[1].split("\\.");
        for (int i = 0; i < Math.min(xa.length, xb.length); i++) {
            boolean numA = xa[i].matches("\\d+"), numB = xb[i].matches("\\d+");
            int d = numA && numB ? Long.compare(Long.parseLong(xa[i]), Long.parseLong(xb[i]))
                    : numA != numB ? (numA ? -1 : 1) : xa[i].compareTo(xb[i]);
            if (d != 0) return d;
        }
        return Integer.compare(xa.length, xb.length);
    }

    /** La dirección del .json de Android si la release es posterior a la instalada y lo trae; null si no hay nada que ofrecer. */
    static String candidata(JSONObject rel, String instalada) throws Exception {
        if (rel.optBoolean("draft") || rel.optBoolean("prerelease")) return null;
        String tag = rel.getString("tag_name");
        String version = version(tag);
        if (comparar(version, instalada) <= 0) return null;
        JSONObject json = archivo(rel, MANIFIESTO);
        if (json == null) return null; // sin APK para Android en esta versión
        String url = json.getString("browser_download_url");
        if (!url.startsWith(DESCARGAS + tag + "/")) throw new Exception("dirección de descarga inesperada");
        return url;
    }

    /** Comprueba que el .json es de esta release y de Android, y que su APK está en ella. Null si su versionCode no es mayor. */
    static JSONObject validar(JSONObject rel, JSONObject m, long codigo) throws Exception {
        String tag = rel.getString("tag_name");
        String version = version(tag);
        if (!tag.equals(m.optString("tag")) || !version.equals(m.optString("version"))) throw new Exception("el .json no es de " + tag);
        if (!"android".equals(m.optString("plataforma")) || !"universal".equals(m.optString("arquitectura"))) throw new Exception("el .json no es para Android");
        if (m.optLong("version_code") <= codigo) return null;
        String sha = m.optString("sha256");
        if (!sha.matches("[0-9a-fA-F]{64}")) throw new Exception("SHA-256 no válido en el .json");
        JSONObject apk = archivo(rel, m.getString("archivo"));
        if (apk == null || apk.getLong("size") != m.getLong("tamano")) throw new Exception("falta el APK o no coincide su tamaño");
        String url = apk.getString("browser_download_url");
        if (!url.startsWith(DESCARGAS + tag + "/")) throw new Exception("dirección de descarga inesperada");
        String pagina = rel.optString("html_url", PAGINA);
        if (!pagina.startsWith(PAGINA)) throw new Exception("página de la versión inesperada");
        String notas = rel.optString("body", "");
        return new JSONObject()
                .put("version", version).put("tag", tag).put("fecha", rel.optString("published_at", ""))
                .put("notas", notas.length() > 8000 ? notas.substring(0, 8000) : notas)
                .put("pagina", pagina).put("archivo", m.getString("archivo"))
                .put("url", url).put("tamano", m.getLong("tamano")).put("sha256", sha.toLowerCase());
    }

    private static String version(String tag) throws Exception {
        String v = tag.startsWith("v") ? tag.substring(1) : tag;
        if (!v.matches(SEMVER)) throw new Exception("etiqueta no válida: " + tag);
        return v;
    }

    private static JSONObject archivo(JSONObject rel, String nombre) throws JSONException {
        JSONArray assets = rel.optJSONArray("assets");
        for (int i = 0; assets != null && i < assets.length(); i++) {
            if (nombre.equals(assets.getJSONObject(i).optString("name"))) return assets.getJSONObject(i);
        }
        return null;
    }

    /** null si el APK es exactamente el publicado; si no, el motivo. */
    static String verificar(File f, long tamano, String sha) {
        if (f == null || !f.isFile()) return "No se encuentra el APK descargado.";
        if (f.length() != tamano) return "La descarga está incompleta (" + f.length() + " de " + tamano + " bytes).";
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            StringBuilder hex = new StringBuilder();
            for (byte b : md.digest()) hex.append(String.format("%02x", b));
            return hex.toString().equals(sha) ? null : "El APK no coincide con el publicado (SHA-256 distinto).";
        } catch (Exception e) {
            return "No se pudo comprobar el APK: " + e.getMessage();
        }
    }
}
