package es.doca.markdocs;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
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
 * DOCA MarkDocs para Android: la app web (assets/index.html) dentro de un WebView, con un puente
 * (window.MarkDocsAndroid) para
 *  - leer y escribir los archivos que llegan con «Abrir con» (MiXplorer, Gestor de Archivos Plus…)
 *    o que se eligen con el selector del sistema (OneDrive, Descargas…), en su sitio (content://…);
 *  - el almacenamiento propio de la app (carpeta «boveda»): configuración (.markdocs), plugins y notas nuevas;
 *  - guardar lo que se exporta (PDF, Word…) con el selector del sistema.
 * Todas las funciones del puente devuelven JSON: { "ok": true, "datos": … } o { "ok": false, "error": "…" }.
 */
public class MainActivity extends Activity {
    private static final int PEDIR_ABRIR = 1;
    private static final int PEDIR_GUARDAR = 2;
    private static final int PEDIR_ELEGIR = 3;
    private static final int PEDIR_CARPETA_DATOS = 4;
    private static final int PEDIR_ARCHIVOS_DATOS = 5;
    private static final String INICIO = "https://appassets.androidplatform.net/assets/index.html";

    private WebView web;
    private boolean lista = false;
    private final List<String> pendientes = new ArrayList<>();
    private File raiz;
    private byte[] porGuardar;
    private String nombreGuardar;
    private ValueCallback<Uri[]> eleccion;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        raiz = new File(getFilesDir(), "boveda");
        raiz.mkdirs();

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
            if (h.getName().startsWith(".")) continue; // la configuración (.markdocs) no sale en la lista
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

        // ---------- carpeta o archivos de datos del perfil (.markdocs: snippets, etiquetas, personas, ajustes) ----------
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
