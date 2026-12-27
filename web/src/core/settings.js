// Ajustes globales de la app, en localStorage (en el .exe, el localStorage vive en «DOCText_datos» junto al programa).
// Los de AJUSTES_PORTABLES además se copian al perfil (.doctext/ajustes.json) para que viajen con la bóveda o el pendrive;
// el resto son de cada dispositivo (tamaños, paneles, barra del móvil…) o hacen falta antes de abrir la bóveda (historial).
const PREFIJO = 'folio:';

export const AJUSTES_PORTABLES = new Set([
  'actualizarEnlaces', 'ajusteLinea', 'atajos', 'barraUbicacion', 'buscarOpciones', 'cursorColor', 'cursorForma', 'cursorParpadeo',
  'desplazarAmbos', 'fechaFormato', 'flechasPlegado', 'fuenteEditor', 'guiasLista', 'menuBarra', 'mostrarAdjuntos', 'mostrarTextos',
  'nivelEncabezado', 'numerosLinea', 'pdfEnLinea', 'pegarPDF', 'pegarUrlEnlace', 'sangria', 'tema',
]);

export const settings = {
  alCambiar: null, // (clave, valor): lo usa el perfil para copiar los ajustes que viajan
  get(clave, porDefecto) {
    try {
      const v = localStorage.getItem(PREFIJO + clave);
      return v === null ? porDefecto : JSON.parse(v);
    } catch { return porDefecto; }
  },
  set(clave, valor) {
    let antes = null;
    try { antes = localStorage.getItem(PREFIJO + clave); } catch { /* */ }
    try {
      if (valor === undefined) localStorage.removeItem(PREFIJO + clave);
      else localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
    } catch { /* sin almacenamiento disponible */ }
    const ahora = valor === undefined ? null : JSON.stringify(valor);
    if (antes !== ahora) try { settings.alCambiar?.(clave, valor); } catch { /* */ }
  },
};
