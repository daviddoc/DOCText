// ¿Está `ruta` en `base` (es ella o va dentro de esa carpeta)? Se compara por segmentos: «Trabajo» no contiene «Trabajos/x.md».
export const dentroDe = (ruta, base) => !!ruta && !!base && (ruta === base || ruta.startsWith(`${base}/`));
// Dónde queda `ruta` si `desde` pasa a llamarse `hasta`; null si no le afecta.
export const rutaTrasMover = (ruta, desde, hasta) => (dentroDe(ruta, desde) ? hasta + ruta.slice(desde.length) : null);
