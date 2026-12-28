package es.doc.doctext;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * DOCText para Android: la app web (assets/index.html) dentro de un WebView, con un puente
 * (window.MarkDocsAndroid) para
 *  - leer y escribir los archivos que llegan con «Abrir con» (MiXplorer, Gestor de Archivos Plus…)
 *    o que se eligen con el selector del sistema (OneDrive, Descargas…), en su sitio (content://…);
 *  - el almacenamiento propio de la app (carpeta «boveda»): configuración (.doctext), plugins y notas nuevas;
 *  - guardar lo que se exporta (PDF, Word…) con el selector del sistema.
 * Todas las funciones del puente devuelven JSON: { "ok": true, "datos": … } o { "ok": false, "error": "…" }.
 */
public class MainActivity extends Activity {
    private static final int PEDIR_ABRIR = 1;
    private static final int PEDIR_GUARDAR = 2;
    private static final int PEDIR_ELEGIR = 3;
    private static final int PEDIR_CARPETA_DATOS = 4;
    private static final int PEDIR_ARCHIVOS_DATOS = 5;
    private static final int PEDIR_CARPETA_BOVEDA = 6;
    private static final int PEDIR_PERMISO_ARCHIVOS = 7;
    private static final String INICIO = "https://appassets.androidplatform.net/assets/index.html";

    private WebView web;
    private boolean lista = false;
    private final List<String> pendientes = new ArrayList<>();
    // Bóveda activa: el almacenamiento propio de la app (raizApp) o una carpeta del móvil elegida por la persona
    // (con el permiso «Acceso a todos los archivos», como Markor).
    private File raiz;
    private File raizApp;
    private boolean esperandoPermiso = false;
    private byte[] porGuardar;
    private String nombreGuardar;
    private ValueCallback<Uri[]> eleccion;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        raizApp = new File(getFilesDir(), "boveda");
        raizApp.mkdirs();
        raiz = raizApp;

        WebView.setWebContentsDebuggingEnabled(true); // chrome://inspect desde el ordenador, para ver errores
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);

        final WebViewAssetLoader cargador = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return cargador.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                // Los enlaces de las notas se abren en el navegador.
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignorado) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                lista = true;
                for (String js : pendientes) web.evaluateJavascript(js, null);
                pendientes.clear();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (eleccion != null) eleccion.onReceiveValue(null);
                eleccion = cb;
                try { startActivityForResult(p.createIntent(), PEDIR_ELEGIR); }
                catch (ActivityNotFoundException e) { eleccion = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Puente(), "MarkDocsAndroid");
        web.loadUrl(INICIO);
        recibir(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        recibir(i);
    }

    // Un archivo que llega de otra app («Abrir con» o «Compartir»).
    private void recibir(Intent i) {
        if (i == null) return;
        String a = i.getAction();
        Uri u = null;
        if (Intent.ACTION_VIEW.equals(a) || Intent.ACTION_EDIT.equals(a)) u = i.getData();
        else if (Intent.ACTION_SEND.equals(a)) u = i.getParcelableExtra(Intent.EXTRA_STREAM);
        if (u == null) return;
        boolean escritura = (i.getFlags() & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0 || Intent.ACTION_EDIT.equals(a);
        try {
            getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | (escritura ? Intent.FLAG_GRANT_WRITE_URI_PERMISSION : 0));
        } catch (SecurityException ignorado) { /* la mayoría de gestores dan un permiso que dura lo que la app abierta */ }
        if (!escritura) escritura = sePuedeEscribir(u);
        avisarAbierto(u, escritura);
    }

    private boolean sePuedeEscribir(Uri u) {
        return checkCallingOrSelfUriPermission(u, Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    private void avisarAbierto(Uri u, boolean escritura) {
        try {
            JSONObject o = new JSONObject();
            o.put("uri", u.toString());
            o.put("nombre", nombreDe(u));
            o.put("escritura", escritura);
            ejecutar("(window.markdocsAbrirNativo||function(x){(window.__markdocsCola=window.__markdocsCola||[]).push(x)})(" + o + ")");
        } catch (Exception ignorado) { }
    }

    // El panel de compartir de Android, sin DOCText entre los destinos.
    private void abrirCompartir(Intent i) {
        runOnUiThread(() -> {
            try {
                Intent panel = Intent.createChooser(i, null);
                panel.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new ComponentName[]{ new ComponentName(this, MainActivity.class) });
                startActivity(panel);
            } catch (Exception e) { ejecutar("window.markdocsCompartirFallo&&window.markdocsCompartirFallo()"); }
        });
    }

    // Borra las copias compartidas hace más de un día (las recientes puede estar enviándolas otra app).
    private static void limpiarCompartidos(File base) {
        File[] dirs = base.listFiles();
        if (dirs == null) return;
        for (File d : dirs) {
            if (System.currentTimeMillis() - d.lastModified() < 24L * 3600 * 1000) continue;
            File[] fs = d.listFiles();
            if (fs != null) for (File f : fs) f.delete();
            d.delete();
        }
    }

    private void ejecutar(final String js) {
        runOnUiThread(() -> {
            if (lista) web.evaluateJavascript(js, null);
            else pendientes.add(js);
        });
    }

    private String nombreDe(Uri u) {
        String n = null;
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) n = c.getString(0);
        } catch (Exception ignorado) { }
        if (n == null) n = u.getLastPathSegment();
        if (n == null) n = "Sin nombre.md";
        int barra = n.lastIndexOf('/');
        return barra >= 0 ? n.substring(barra + 1) : n;
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent datos) {
        super.onActivityResult(pedido, resultado, datos);
        if (pedido == PEDIR_CARPETA_BOVEDA) {
            JSONObject r = new JSONObject();
            try {
                if (resultado != RESULT_OK || datos == null || datos.getData() == null) r.put("ok", false).put("error", "cancelado");
                else {
                    File f = rutaDeArbol(datos.getData());
                    if (f == null) r.put("ok", false).put("error", "Elige una carpeta del propio móvil o de la tarjeta SD (no de OneDrive ni de otra nube).");
                    else r.put("ok", true).put("ruta", f.getAbsolutePath()).put("nombre", f.getName());
                }
            } catch (Exception e) { try { r.put("ok", false).put("error", String.valueOf(e.getMessage())); } catch (Exception ignorado) { } }
            ejecutar("window.markdocsCarpetaBoveda&&window.markdocsCarpetaBoveda(" + r + ")");
            return;
        }
        if (pedido == PEDIR_ELEGIR) {
            if (eleccion != null) eleccion.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultado, datos));
            eleccion = null;
            return;
        }
        if (pedido == PEDIR_CARPETA_DATOS) {
            JSONObject r = new JSONObject();
            try {
                if (resultado != RESULT_OK || datos == null || datos.getData() == null) r.put("ok", false).put("error", "cancelado");
                else {
                    Uri u = datos.getData();
                    getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    String nombre = u.getLastPathSegment();
                    r.put("ok", true).put("uri", u.toString()).put("nombre", nombre == null ? "" : nombre);
                }
            } catch (Exception e) {
                try { r.put("ok", false).put("error", String.valueOf(e.getMessage())); } catch (Exception ignorado) { }
            }
            ejecutar("window.markdocsCarpetaDatos&&window.markdocsCarpetaDatos(" + r + ")");
            return;
        }
        if (pedido == PEDIR_ARCHIVOS_DATOS) {
            JSONArray a = new JSONArray();
            if (resultado == RESULT_OK && datos != null) {
                List<Uri> uris = new ArrayList<>();
                if (datos.getClipData() != null) for (int k = 0; k < datos.getClipData().getItemCount(); k++) uris.add(datos.getClipData().getItemAt(k).getUri());
                else if (datos.getData() != null) uris.add(datos.getData());
                for (Uri u : uris) {
                    boolean escritura = true;
                    try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
                    catch (SecurityException e) {
                        try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (SecurityException ignorado) { }
                        escritura = sePuedeEscribir(u);
                    }
                    try { a.put(new JSONObject().put("uri", u.toString()).put("nombre", nombreDe(u)).put("escritura", escritura)); } catch (Exception ignorado) { }
                }
            }
            ejecutar("window.markdocsArchivosDatos&&window.markdocsArchivosDatos(" + a + ")");
            return;
        }
        if (pedido == PEDIR_ABRIR) {
            if (resultado != RESULT_OK || datos == null || datos.getData() == null) return;
            Uri u = datos.getData();
            boolean escritura = true;
            try {
                getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } catch (SecurityException e) {
                try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (SecurityException ignorado) { }
                escritura = sePuedeEscribir(u);
            }
            avisarAbierto(u, escritura);
            return;
        }
        if (pedido == PEDIR_GUARDAR) {
            JSONObject r = new JSONObject();
            try {
                if (resultado != RESULT_OK || datos == null || datos.getData() == null) {
                    r.put("ok", false).put("error", "cancelado");
                } else {
                    try (OutputStream o = getContentResolver().openOutputStream(datos.getData(), "wt")) {
                        if (o == null) throw new IOException("no se puede escribir");
                        o.write(porGuardar);
                    }
                    Uri u = datos.getData();
                    // Se guarda el permiso para que el archivo se pueda seguir editando (nota suelta → «Guardar como…»).
                    boolean escritura = true;
                    try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
                    catch (SecurityException e) { escritura = false; }
                    String nombre = nombreDe(u);
                    r.put("ok", true).put("datos", nombre != null ? nombre : nombreGuardar).put("uri", u.toString()).put("escritura", escritura);
                }
            } catch (Exception e) {
                try { r.put("ok", false).put("error", String.valueOf(e.getMessage())); } catch (Exception ignorado) { }
            }
            porGuardar = null;
            ejecutar("window.markdocsGuardado&&window.markdocsGuardado(" + r + ")");
        }
    }

    // Al pasar a otra app se guarda lo pendiente (MiXplorer sube el archivo cuando vuelves a él).
    @Override
    protected void onPause() {
        super.onPause();
        if (lista) web.evaluateJavascript("window.markdocsAlSalir&&window.markdocsAlSalir()", null);
    }

    // Atrás: primero cierra menús y vuelve a la nota anterior; si no queda nada, guarda y sale.
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (!lista) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.markdocsAtras?window.markdocsAtras():'false'", v -> {
            if ("\"true\"".equals(v)) return;
            web.evaluateJavascript("window.markdocsGuardarYSalir?window.markdocsGuardarYSalir():MarkDocsAndroid.salir()", null);
        });
    }

    // Al volver de los ajustes de Android (permiso «Acceso a todos los archivos»).
    @Override
    protected void onResume() {
        super.onResume();
        if (esperandoPermiso) {
            esperandoPermiso = false;
            ejecutar("window.markdocsPermisoArchivos&&window.markdocsPermisoArchivos(" + tienePermiso() + ")");
        }
    }

    @Override
    public void onRequestPermissionsResult(int pedido, String[] permisos, int[] resultados) {
        super.onRequestPermissionsResult(pedido, permisos, resultados);
        if (pedido == PEDIR_PERMISO_ARCHIVOS) {
            esperandoPermiso = false;
            ejecutar("window.markdocsPermisoArchivos&&window.markdocsPermisoArchivos(" + tienePermiso() + ")");
        }
    }

    private boolean tienePermiso() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) return Environment.isExternalStorageManager();
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    // Carpeta elegida en el selector del sistema → ruta normal. Solo vale el almacenamiento del propio móvil
    // (o la tarjeta SD): OneDrive, kDrive y otras nubes no tienen una ruta de verdad.
    private static File rutaDeArbol(Uri u) {
        if (!"com.android.externalstorage.documents".equals(u.getAuthority())) return null;
        String id = DocumentsContract.getTreeDocumentId(u);
        int dos = id.indexOf(':');
        if (dos < 0) return null;
        String vol = id.substring(0, dos), rel = id.substring(dos + 1);
        File base = "primary".equalsIgnoreCase(vol) ? Environment.getExternalStorageDirectory() : new File("/storage/" + vol);
        return rel.isEmpty() ? base : new File(base, rel);
    }

    private static int copiar(File desde, File hasta) throws IOException {
        int n = 0;
        File[] hijos = desde.listFiles();
        if (hijos == null) return 0;
        for (File h : hijos) {
            File d = new File(hasta, h.getName());
            if (h.isDirectory()) { d.mkdirs(); n += copiar(h, d); }
            else if (!d.exists()) {
                d.getParentFile().mkdirs();
                try (InputStream i = new FileInputStream(h); OutputStream o = new FileOutputStream(d)) {
                    byte[] b = new byte[16384];
                    int k;
                    while ((k = i.read(b)) > 0) o.write(b, 0, k);
                }
                n++;
            }
        }
        return n;
    }

    private static int contarNotas(File dir) {
        int n = 0;
        File[] hijos = dir.listFiles();
        if (hijos == null) return 0;
        for (File h : hijos) {
            if (h.getName().startsWith(".")) continue;
            n += h.isDirectory() ? contarNotas(h) : 1;
        }
        return n;
    }

    // ---------- utilidades ----------
    private static String ok(Object datos) {
        try { return new JSONObject().put("ok", true).put("datos", datos == null ? JSONObject.NULL : datos).toString(); }
        catch (Exception e) { return "{\"ok\":true}"; }
    }

    private static String mal(Throwable e) {
        try { return new JSONObject().put("ok", false).put("error", e.getMessage() == null ? e.toString() : e.getMessage()).toString(); }
        catch (Exception x) { return "{\"ok\":false}"; }
    }

    private static byte[] leerTodo(InputStream in) throws IOException {
        if (in == null) throw new IOException("no se puede leer");
        try (InputStream i = in; ByteArrayOutputStream o = new ByteArrayOutputStream()) {
            byte[] b = new byte[16384];
            int n;
            while ((n = i.read(b)) > 0) o.write(b, 0, n);
            return o.toByteArray();
        }
    }

    // Ruta dentro de la carpeta propia, sin salirse de ella.
    private File interno(String ruta) throws IOException {
        File f = new File(raiz, ruta == null ? "" : ruta);
        String base = raiz.getCanonicalPath();
        String c = f.getCanonicalPath();
        if (!c.equals(base) && !c.startsWith(base + File.separator)) throw new IOException("ruta no válida: " + ruta);
        return f;
    }

    private static void borrar(File f) {
        File[] hijos = f.listFiles();
        if (hijos != null) for (File h : hijos) borrar(h);
        f.delete();
    }

    private void recorrer(File dir, String pre, JSONArray out) throws Exception {
        File[] hijos = dir.listFiles();
        if (hijos == null) return;
        for (File h : hijos) {
            if (h.getName().startsWith(".")) continue; // la configuración (.doctext) no sale en la lista
            String ruta = pre.isEmpty() ? h.getName() : pre + "/" + h.getName();
            out.put(new JSONObject().put("path", ruta).put("kind", h.isDirectory() ? "folder" : "file"));
            if (h.isDirectory()) recorrer(h, ruta, out);
        }
    }

    private void escribirArchivo(File f, byte[] datos) throws IOException {
        File p = f.getParentFile();
        if (p != null) p.mkdirs();
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(datos); }
    }

    private OutputStream salidaUri(Uri u) throws IOException {
        ContentResolver cr = getContentResolver();
        OutputStream o = null;
        try { o = cr.openOutputStream(u, "wt"); } catch (Exception ignorado) { }
        if (o == null) o = cr.openOutputStream(u, "w");
        if (o == null) throw new IOException("no se puede escribir en el archivo");
        return o;
    }

    // ---------- puente con la app web ----------
    private class Puente {
        @JavascriptInterface public String version() { return ok(BuildConfig.VERSION_NAME); }

        // Actualizaciones (Actualizacion.java): la respuesta llega a window.markdocsActualizacion / …Avance.
        @JavascriptInterface public String actualizacionInfo() {
            try { return ok(Actualizacion.info()); } catch (Exception e) { return ok(null); }
        }
        @JavascriptInterface public void actualizacionComprobar() { Actualizacion.comprobar(MainActivity.this::ejecutar); }
        @JavascriptInterface public void actualizacionDescargar() {
            runOnUiThread(() -> Actualizacion.descargar(MainActivity.this, MainActivity.this::ejecutar));
        }
        @JavascriptInterface public void actualizacionPagina() { runOnUiThread(() -> Actualizacion.abrirPagina(MainActivity.this)); }

        @JavascriptInterface public String leerUri(String uri) {
            try { return ok(new String(leerTodo(getContentResolver().openInputStream(Uri.parse(uri))), StandardCharsets.UTF_8)); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String leerUriBase64(String uri) {
            try { return ok(Base64.encodeToString(leerTodo(getContentResolver().openInputStream(Uri.parse(uri))), Base64.NO_WRAP)); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String escribirUri(String uri, String texto) {
            try (OutputStream o = salidaUri(Uri.parse(uri))) {
                o.write(texto.getBytes(StandardCharsets.UTF_8));
                o.flush();
                return ok(null);
            } catch (Exception e) { return mal(e); }
        }

        // ---------- bóveda en una carpeta del móvil ----------
        @JavascriptInterface public String permisoArchivos() { return ok(tienePermiso()); }

        @JavascriptInterface public void pedirPermisoArchivos() {
            runOnUiThread(() -> {
                if (tienePermiso()) { ejecutar("window.markdocsPermisoArchivos&&window.markdocsPermisoArchivos(true)"); return; }
                esperandoPermiso = true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + getPackageName()))); }
                    catch (ActivityNotFoundException e) {
                        try { startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)); }
                        catch (ActivityNotFoundException x) { esperandoPermiso = false; ejecutar("window.markdocsPermisoArchivos&&window.markdocsPermisoArchivos(false)"); }
                    }
                } else {
                    requestPermissions(new String[] { Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE }, PEDIR_PERMISO_ARCHIVOS);
                }
            });
        }

        @JavascriptInterface public void elegirCarpetaBoveda() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                try { startActivityForResult(i, PEDIR_CARPETA_BOVEDA); }
                catch (ActivityNotFoundException e) { ejecutar("window.markdocsCarpetaBoveda&&window.markdocsCarpetaBoveda({ok:false,error:'no hay selector de carpetas'})"); }
            });
        }

        // Documentos/DOCText: la carpeta que se propone la primera vez.
        @JavascriptInterface public String carpetaPorDefecto() {
            return ok(new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "DOCText").getAbsolutePath());
        }

        // Cambia la bóveda activa: '' es el almacenamiento de la app; si no, una carpeta del móvil (se crea si no existe).
        @JavascriptInterface public String usarBoveda(String ruta) {
            try {
                if (ruta == null || ruta.isEmpty()) { raiz = raizApp; return ok(""); }
                if (!tienePermiso()) throw new IOException("falta el permiso «Acceso a todos los archivos»");
                File d = new File(ruta);
                if (!d.exists() && !d.mkdirs()) throw new IOException("no se pudo crear la carpeta " + ruta);
                if (!d.isDirectory()) throw new IOException(ruta + " no es una carpeta");
                if (!d.canWrite()) throw new IOException("no se puede escribir en " + ruta);
                raiz = d.getCanonicalFile();
                return ok(raiz.getAbsolutePath());
            } catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String notasEnApp() { return ok(contarNotas(raizApp)); }

        // Copia el almacenamiento de la app a una carpeta, sin sobrescribir lo que ya haya allí.
        @JavascriptInterface public String copiarAppA(String ruta) {
            try {
                File d = new File(ruta);
                d.mkdirs();
                if (d.getCanonicalPath().equals(raizApp.getCanonicalPath())) return ok(0);
                return ok(copiar(raizApp, d));
            } catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String listarTodoInterno() {
            try { JSONArray a = new JSONArray(); recorrer(raiz, "", a); return ok(a); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String listarInterno(String dir) {
            try {
                JSONArray a = new JSONArray();
                File[] hijos = interno(dir).listFiles();
                if (hijos != null) for (File h : hijos) a.put(new JSONObject().put("name", h.getName()).put("kind", h.isDirectory() ? "folder" : "file"));
                return ok(a);
            } catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String leerInterno(String ruta) {
            try { return ok(new String(leerTodo(new FileInputStream(interno(ruta))), StandardCharsets.UTF_8)); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String leerInternoBase64(String ruta) {
            try { return ok(Base64.encodeToString(leerTodo(new FileInputStream(interno(ruta))), Base64.NO_WRAP)); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String escribirInterno(String ruta, String texto) {
            try { escribirArchivo(interno(ruta), texto.getBytes(StandardCharsets.UTF_8)); return ok(null); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String escribirInternoBase64(String ruta, String b64) {
            try { escribirArchivo(interno(ruta), Base64.decode(b64, Base64.DEFAULT)); return ok(null); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String mkdirInterno(String ruta) {
            try { interno(ruta).mkdirs(); return ok(null); }
            catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String renombrarInterno(String desde, String hasta) {
            try {
                File a = interno(desde), b = interno(hasta);
                File p = b.getParentFile();
                if (p != null) p.mkdirs();
                if (!a.renameTo(b)) throw new IOException("no se pudo renombrar " + desde);
                return ok(null);
            } catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public String borrarInterno(String ruta) {
            try { File f = interno(ruta); if (f.equals(raiz)) throw new IOException("no"); borrar(f); return ok(null); }
            catch (Exception e) { return mal(e); }
        }

        // Selector del sistema para abrir un archivo (OneDrive, Descargas…). El resultado llega a markdocsAbrirNativo.
        @JavascriptInterface public void abrirDocumento() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(i, PEDIR_ABRIR); } catch (ActivityNotFoundException ignorado) { }
            });
        }

        // Guardar un archivo generado (exportar). El resultado llega a markdocsGuardado.
        @JavascriptInterface public void guardarComo(String nombre, String mime, String b64) {
            porGuardar = Base64.decode(b64, Base64.DEFAULT);
            nombreGuardar = nombre;
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                i.putExtra(Intent.EXTRA_TITLE, nombre);
                try { startActivityForResult(i, PEDIR_GUARDAR); }
                catch (ActivityNotFoundException e) { ejecutar("window.markdocsGuardado&&window.markdocsGuardado({ok:false,error:'no hay selector'})"); }
            });
        }

        // Compartir la nota con otra app, como texto (mensajes, correo…). Si algo falla, llega a markdocsCompartirFallo.
        @JavascriptInterface public String compartirTexto(String titulo, String texto) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, texto);
            i.putExtra(Intent.EXTRA_SUBJECT, titulo);
            abrirCompartir(i);
            return ok(null);
        }

        // Compartir la nota como archivo adjunto: una copia de solo lectura en la caché, nunca el original.
        @JavascriptInterface public String compartirArchivo(String nombre, String mime, String texto) {
            try {
                File base = new File(getCacheDir(), "compartir");
                limpiarCompartidos(base);
                // Cada vez en su carpeta: la otra app puede estar leyendo todavía una copia anterior con el mismo nombre.
                File dir = new File(base, String.valueOf(System.currentTimeMillis()));
                if (!dir.mkdirs() && !dir.isDirectory()) throw new IOException("no se pudo preparar la copia");
                File f = new File(dir, nombre.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_"));
                try (OutputStream o = new FileOutputStream(f)) { o.write(texto.getBytes(StandardCharsets.UTF_8)); }
                Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".compartir", f, nombre);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, u);
                i.putExtra(Intent.EXTRA_SUBJECT, nombre);
                i.setClipData(ClipData.newRawUri(nombre, u)); // sin esto, algunas apps no reciben el permiso de lectura
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                abrirCompartir(i);
                return ok(null);
            } catch (Exception e) { return mal(e); }
        }

        // ---------- carpeta o archivos de datos del perfil (.doctext: snippets, etiquetas, personas, ajustes) ----------
        // Elegir una carpeta (con permiso permanente). El resultado llega a markdocsCarpetaDatos({ ok, uri, nombre }).
        @JavascriptInterface public void elegirCarpetaDatos() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(i, PEDIR_CARPETA_DATOS); }
                catch (ActivityNotFoundException e) { ejecutar("window.markdocsCarpetaDatos&&window.markdocsCarpetaDatos({ok:false,error:'no hay selector de carpetas'})"); }
            });
        }

        // Elegir varios archivos (snippets.md, personas.md…) con permiso permanente. Llega a markdocsArchivosDatos([{ uri, nombre, escritura }]).
        @JavascriptInterface public void elegirArchivosDatos() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(i, PEDIR_ARCHIVOS_DATOS); }
                catch (ActivityNotFoundException e) { ejecutar("window.markdocsArchivosDatos&&window.markdocsArchivosDatos([])"); }
            });
        }

        // Hijos de una carpeta elegida (tree) o de una subcarpeta suya (doc, vacío = la propia carpeta): [{ nombre, uri, carpeta }].
        @JavascriptInterface public String listarCarpetaDatos(String tree, String doc) {
            try {
                Uri t = Uri.parse(tree);
                String id = doc == null || doc.isEmpty() ? DocumentsContract.getTreeDocumentId(t) : DocumentsContract.getDocumentId(Uri.parse(doc));
                Uri hijos = DocumentsContract.buildChildDocumentsUriUsingTree(t, id);
                JSONArray a = new JSONArray();
                String[] cols = { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE };
                try (Cursor c = getContentResolver().query(hijos, cols, null, null, null)) {
                    while (c != null && c.moveToNext()) {
                        a.put(new JSONObject()
                            .put("nombre", c.getString(1))
                            .put("uri", DocumentsContract.buildDocumentUriUsingTree(t, c.getString(0)).toString())
                            .put("carpeta", DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2))));
                    }
                }
                return ok(a);
            } catch (Exception e) { return mal(e); }
        }

        // Crea un archivo o una carpeta dentro de la carpeta elegida (doc vacío = en la propia carpeta). Devuelve su uri.
        @JavascriptInterface public String crearEnCarpetaDatos(String tree, String doc, String nombre, boolean carpeta) {
            try {
                Uri t = Uri.parse(tree);
                Uri padre = doc == null || doc.isEmpty() ? DocumentsContract.buildDocumentUriUsingTree(t, DocumentsContract.getTreeDocumentId(t)) : Uri.parse(doc);
                Uri u = DocumentsContract.createDocument(getContentResolver(), padre, carpeta ? DocumentsContract.Document.MIME_TYPE_DIR : "application/octet-stream", nombre);
                if (u == null) throw new IOException("no se pudo crear " + nombre);
                return ok(u.toString());
            } catch (Exception e) { return mal(e); }
        }

        @JavascriptInterface public void salir() { runOnUiThread(MainActivity.this::finish); }
    }
}
