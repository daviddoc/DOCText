(() => {
  const fs = new Map(); window.__fs = fs; window.__guardados = [];
  const k = (raiz, rel) => (raiz + '/' + (rel || '')).replace(/\/+$/, '');
  const hijos = (base) => { const pre = base + '/'; const m = new Map(); for (const p of fs.keys()) if (p.startsWith(pre)) { const r = p.slice(pre.length); m.set(r.split('/')[0], r.includes('/') ? 'folder' : 'file'); } return m; };
  const h = {
    existe: ({ raiz }) => [...fs.keys()].some((p) => p.startsWith(raiz + '/')) || raiz === 'C:/Bovedas/Nueva',
    elegir_carpeta: () => 'C:/Bovedas/Nueva',
    listar: ({ raiz }) => { const ent = []; const dirs = new Set(); for (const p of fs.keys()) if (p.startsWith(raiz + '/')) { const r = p.slice(raiz.length + 1); const parts = r.split('/'); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/')); ent.push({ path: r, kind: 'file' }); } return { entradas: [...[...dirs].map((d) => ({ path: d, kind: 'folder' })), ...ent], omitidas: [] }; },
    listar_dir: ({ raiz, rel }) => [...hijos(k(raiz, rel))].map(([name, kind]) => ({ name, kind })),
    leer: ({ raiz, rel }) => { if (!fs.has(k(raiz, rel))) throw 'No existe ' + rel; return fs.get(k(raiz, rel)); },
    escribir: ({ raiz, rel, texto }) => { fs.set(k(raiz, rel), texto); return null; },
    leer_b64: ({ raiz, rel }) => btoa(fs.get(k(raiz, rel)) || ''), escribir_b64: ({ raiz, rel, datos }) => { fs.set(k(raiz, rel), atob(datos)); return null; },
    crear_carpeta: () => null,
    renombrar: ({ raiz, de, a }) => { for (const [p, t] of [...fs]) { const b = k(raiz, de); if (p === b || p.startsWith(b + '/')) { fs.delete(p); fs.set(k(raiz, a) + p.slice(b.length), t); } } return null; },
    borrar: ({ raiz, rel }) => { const b = k(raiz, rel); for (const p of [...fs.keys()]) if (p === b || p.startsWith(b + '/')) fs.delete(p); return null; },
    guardar_como: ({ nombre, datos }) => { window.__guardados.push([nombre, datos.length]); const r = 'C:/Users/david/Documents/' + (window.__nombreElegido || nombre); fs.set(r, new TextDecoder().decode(Uint8Array.from(atob(datos), (c) => c.charCodeAt(0)))); return r; },
    carpeta_borradores: () => 'C:/Apps/DOCText_datos/Borradores',
    carpeta_programa: () => window.__carpetaPrograma || null,
  };
  window.__TAURI__ = { core: { invoke: async (c, a) => { if (!h[c]) throw 'orden desconocida ' + c; return h[c](a || {}); } } };
})();
