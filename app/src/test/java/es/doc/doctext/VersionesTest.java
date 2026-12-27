package es.doc.doctext;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.io.File;
import java.nio.file.Files;

public class VersionesTest {

    private static final String SHA = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"; // SHA-256 de «abc»

    private static JSONObject release(String tag) throws Exception {
        String v = tag.replaceFirst("^v", ""), apk = "DOCText-" + v + "-android-universal.apk";
        String base = Versiones.DESCARGAS + tag + "/";
        return new JSONObject().put("tag_name", tag).put("draft", false).put("prerelease", false)
                .put("published_at", "2026-12-27T10:00:00Z").put("body", "### Mejoras").put("html_url", Versiones.PAGINA + "/tag/" + tag)
                .put("assets", new JSONArray()
                        .put(new JSONObject().put("name", apk).put("size", 3).put("browser_download_url", base + apk))
                        .put(new JSONObject().put("name", Versiones.MANIFIESTO).put("size", 300).put("browser_download_url", base + Versiones.MANIFIESTO)));
    }

    private static JSONObject manifiesto(String tag) throws Exception {
        String v = tag.replaceFirst("^v", "");
        return new JSONObject().put("tag", tag).put("version", v).put("plataforma", "android").put("arquitectura", "universal")
                .put("archivo", "DOCText-" + v + "-android-universal.apk").put("tamano", 3).put("sha256", SHA).put("version_code", 20000);
    }

    @Test public void comparaVersiones() {
        assertTrue(Versiones.comparar("0.10.0", "0.9.0") > 0);
        assertTrue(Versiones.comparar("0.2.0", "0.2.1") < 0);
        assertEquals(0, Versiones.comparar("1.0.0", "1.0.0"));
        assertTrue(Versiones.comparar("1.0.0", "1.0.0-beta.2") > 0);
        assertTrue(Versiones.comparar("1.0.0-beta.10", "1.0.0-beta.2") > 0);
        assertTrue(Versiones.comparar("1.0.0-beta", "1.0.0-1") > 0);
    }

    @Test public void soloOfreceVersionesPosteriores() throws Exception {
        assertNotNull(Versiones.candidata(release("v0.2.0"), "0.1.0"));
        assertNull(Versiones.candidata(release("v0.2.0"), "0.2.0"));
        assertNull(Versiones.candidata(release("v0.2.0"), "0.10.0"));
        assertNull(Versiones.candidata(release("v0.2.0").put("draft", true), "0.1.0"));
        assertNull(Versiones.candidata(release("v0.2.0").put("prerelease", true), "0.1.0"));
        assertNull(Versiones.candidata(release("v0.2.0").put("assets", new JSONArray()), "0.1.0"));
        assertThrows(Exception.class, () -> Versiones.candidata(release("ultima"), "0.1.0"));
    }

    @Test public void validaElManifiesto() throws Exception {
        JSONObject rel = release("v0.2.0");
        JSONObject n = Versiones.validar(rel, manifiesto("v0.2.0"), 27);
        assertEquals("0.2.0", n.getString("version"));
        assertNull("versionCode que no es mayor", Versiones.validar(rel, manifiesto("v0.2.0"), 20000));
        assertThrows(Exception.class, () -> Versiones.validar(rel, manifiesto("v0.1.9"), 27));
        assertThrows(Exception.class, () -> Versiones.validar(rel, manifiesto("v0.2.0").put("plataforma", "linux"), 27));
        assertThrows(Exception.class, () -> Versiones.validar(rel, manifiesto("v0.2.0").put("tamano", 4), 27));
        assertThrows(Exception.class, () -> Versiones.validar(rel, manifiesto("v0.2.0").put("sha256", "abc"), 27));
        assertThrows(Exception.class, () -> Versiones.validar(rel, manifiesto("v0.2.0").put("archivo", "otro.apk"), 27));
        JSONObject otroSitio = release("v0.2.0");
        otroSitio.getJSONArray("assets").getJSONObject(0).put("browser_download_url", "https://ejemplo.com/malo.apk");
        assertThrows(Exception.class, () -> Versiones.validar(otroSitio, manifiesto("v0.2.0"), 27));
    }

    @Test public void compruebaLaDescarga() throws Exception {
        File f = File.createTempFile("doctext", ".apk");
        Files.write(f.toPath(), "abc".getBytes("UTF-8"));
        assertNull(Versiones.verificar(f, 3, SHA));
        assertTrue(Versiones.verificar(f, 4, SHA).contains("incompleta"));
        Files.write(f.toPath(), "abd".getBytes("UTF-8"));
        assertTrue(Versiones.verificar(f, 3, SHA).contains("SHA-256"));
        assertTrue(f.delete());
        assertNotNull(Versiones.verificar(f, 3, SHA));
    }
}
