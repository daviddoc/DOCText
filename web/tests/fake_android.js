(() => {
  // Almacenamiento de la app ('') y carpetas del móvil (ruta absoluta → Map de archivos). `actual` imita la carpeta
  // que tiene seleccionada la parte nativa (usarBoveda).
  const interno = new Map(); const uris = new Map(); window.__uris = uris; window.__interno = interno; window.__guardados = [];
  const carpetas = new Map(); window.__carpetas = carpetas;
  let actual = ''; window.__raizNativa = () => actual;
  window.__permiso = false; window.__carpetaElegida = '/storage/emulated/0/Notas';
  const M = () => (actual ? carpetas.get(actual) : interno);
  const ok = (d) => JSON.stringify({ ok: true, datos: d }); const mal = (e) => JSON.stringify({ ok: false, error: e });
  const dirsDe = () => { const s = new Set(); for (const p of M().keys()) { const parts = p.split('/'); for (let i = 1; i < parts.length; i++) s.add(parts.slice(0, i).join('/')); } return s; };
  window.MarkDocsAndroid = {
    listarTodoInterno: () => ok([...[...dirsDe()].map((p) => ({ path: p, kind: 'folder' })), ...[...M().keys()].map((p) => ({ path: p, kind: 'file' }))].filter((x) => !x.path.split('/').some((q) => q.startsWith('.')))),
    listarInterno: (d) => { const pre = d ? d + '/' : ''; const m = new Map(); for (const p of M().keys()) if (p.startsWith(pre)) { const r = p.slice(pre.length); const n = r.split('/')[0]; m.set(n, r.includes('/') ? 'folder' : 'file'); } return ok([...m].map(([name, kind]) => ({ name, kind }))); },
    leerInterno: (p) => M().has(p) ? ok(M().get(p)) : mal('No existe ' + p),
    escribirInterno: (p, t) => { M().set(p, t); return ok(null); },
    leerInternoBase64: (p) => ok(btoa(M().get(p) || '')), escribirInternoBase64: (p, b) => { M().set(p, atob(b)); return ok(null); },
    mkdirInterno: () => ok(null), renombrarInterno: (a, b) => { const m = M(); for (const [p, t] of [...m]) if (p === a || p.startsWith(a + '/')) { m.delete(p); m.set(b + p.slice(a.length), t); } return ok(null); },
    borrarInterno: (a) => { const m = M(); for (const p of [...m.keys()]) if (p === a || p.startsWith(a + '/')) m.delete(p); return ok(null); },
    leerUri: (u) => uris.has(u) ? ok(uris.get(u)) : mal('sin permiso ' + u), escribirUri: (u, t) => { if (!uris.has(u)) return mal('sin permiso'); uris.set(u, t); return ok(null); },
    leerUriBase64: (u) => ok(btoa(unescape(encodeURIComponent(uris.get(u) || '')))),
    abrirDocumento: () => { setTimeout(() => window.markdocsAbrirNativo({ uri: 'content://onedrive/elegido', nombre: 'Elegido.md', escritura: true }), 50); },
    guardarComo: (n, m, b) => { window.__guardados.push([n, m, b.length]); const uri = `content://guardado/${n}`; window.__uris.set(uri, new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))); setTimeout(() => window.markdocsGuardado({ ok: true, datos: n, uri, escritura: true }), 30); },
    compartirTexto: (t, x) => { (window.__compartido ||= []).push(['texto', t, x]); return ok(null); },
    compartirArchivo: (n, m, x) => { (window.__compartido ||= []).push(['archivo', n, m, x]); return ok(null); },
    // Bóveda en una carpeta del móvil
    permisoArchivos: () => ok(window.__permiso),
    pedirPermisoArchivos: () => { setTimeout(() => { window.__permiso = true; window.markdocsPermisoArchivos && window.markdocsPermisoArchivos(true); }, 30); },
    elegirCarpetaBoveda: () => { setTimeout(() => window.markdocsCarpetaBoveda && window.markdocsCarpetaBoveda({ ok: true, ruta: window.__carpetaElegida, nombre: window.__carpetaElegida.split('/').pop() }), 30); },
    carpetaPorDefecto: () => ok('/storage/emulated/0/Documents/DOCText'),
    usarBoveda: (r) => { if (!r) { actual = ''; return ok(''); } if (!window.__permiso) return mal('falta el permiso «Acceso a todos los archivos»'); if (!carpetas.has(r)) carpetas.set(r, new Map()); actual = r; return ok(r); },
    notasEnApp: () => ok([...interno.keys()].filter((p) => !p.split('/').some((q) => q.startsWith('.'))).length),
    copiarAppA: (r) => { if (!carpetas.has(r)) carpetas.set(r, new Map()); const d = carpetas.get(r); let n = 0; for (const [p, t] of interno) if (!d.has(p)) { d.set(p, t); n++; } return ok(n); },
  };
})();
