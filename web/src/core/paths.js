// Rutas relativas a la bóveda, siempre con «/» y sin barra inicial: "Carpeta/Nota.md"

export const basename = (p) => p.split('/').pop();
export const dirname = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const stem = (p) => basename(p).replace(/\.(md|markdown)$/i, '');
export const join = (...partes) => partes.filter(Boolean).join('/').replace(/\/+/g, '/');
export const isMarkdown = (p) => /\.(md|markdown)$/i.test(p);
// Otros archivos de texto que se editan como texto plano (sin Markdown, sin índice ni búsqueda).
export const isTextoPlano = (p) => /\.(txt|text|csv|tsv|json|jsonc|json5|xml|ya?ml|toml|ini|cfg|conf|log|html?|css|js|mjs|cjs|ts|py|sh|bat|cmd|ps1|sql|tex|bib|srt|vtt)$/i.test(p);

// Adjuntos que DOCText sabe mostrar. Sus enlaces (![[foto.png]]) no cuentan como enlaces a notas.
export const TIPOS_ADJUNTO = {
  imagen: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'avif', 'ico'],
  audio: ['mp3', 'wav', 'm4a', 'ogg', 'oga', 'flac', 'aac', 'opus'],
  video: ['mp4', 'webm', 'ogv', 'mov', 'mkv', 'm4v'],
  pdf: ['pdf'],
};
const EXT_TIPO = new Map(Object.entries(TIPOS_ADJUNTO).flatMap(([tipo, exts]) => exts.map((e) => [e, tipo])));
export const extension = (p) => (/\.([A-Za-z0-9]{1,5})$/.exec(p)?.[1] || '').toLowerCase();
export const tipoAdjunto = (p) => EXT_TIPO.get(extension(p)) || null;
export const isAdjunto = (p) => !!tipoAdjunto(p);

// Quita tildes y pasa a minúsculas: sirve para comparar y buscar.
export const normalize = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// Clave para comparar un encabezado con el de un enlace [[Nota#Encabezado]]. Como Obsidian, no cuentan
// los caracteres que no caben en un enlace (# | ^ : % [ ]): «## #-ABIERT·cur» se enlaza como [[#-ABIERT·cur]].
export const claveEncabezado = (s) => normalize(String(s)).replace(/[#|^:%[\]]/g, ' ').replace(/\s+/g, ' ').trim();
// Texto de un encabezado tal como va dentro de un enlace.
export const encabezadoParaEnlace = (s) => String(s).replace(/[#|^:%[\]]/g, ' ').replace(/\s+/g, ' ').trim();

// Caracteres que no se admiten en nombres de archivo en Windows, Linux o Android.
// La «#» sí se admite: hay notas con nombre de etiqueta («#-ABIERT·cur.md») y los enlaces las distinguen de un encabezado.
export const cleanName = (s) => s.replace(/[\\/:*?"<>|^[\]]/g, ' ').replace(/\s+/g, ' ').trim();

export const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

// Separa [[archivo#encabezado]] sabiendo que un nombre de archivo puede llevar «#» (p. ej. notas con nombre de
// etiqueta: «#-ABIERT·cur.md»). `resuelve(nombre)` devuelve la ruta si existe. Gana el archivo más largo que exista;
// si ninguno existe, se corta en la primera «#» (como Obsidian). Devuelve { ruta, archivo, encabezado }.
export function partirDestino(destino, resuelve) {
  const d = String(destino ?? '').trim();
  const entero = d && resuelve(d);
  if (entero) return { ruta: entero, archivo: d, encabezado: '' };
  for (let i = d.lastIndexOf('#'); i > 0; i = d.lastIndexOf('#', i - 1)) {
    const archivo = d.slice(0, i).trim();
    const ruta = archivo && resuelve(archivo);
    if (ruta) return { ruta, archivo, encabezado: d.slice(i + 1).trim() };
  }
  const i = d.indexOf('#');
  return i < 0 ? { ruta: null, archivo: d, encabezado: '' } : { ruta: null, archivo: d.slice(0, i).trim(), encabezado: d.slice(i + 1).trim() };
}
