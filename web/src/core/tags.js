import { ocurrenciasEtiquetas } from './indexer.js';

// Renombrar una etiqueta dentro del texto de una nota: las de línea (#etiqueta) y las del YAML (tags: / etiquetas:).
// Se cambian también las anidadas (#viejo/hija → #nuevo/hija). No toca el código. Devuelve los cambios
// [{ from, to, orig, ins }] sobre el texto original (sin aplicarlos).

const RE_VALIDA = /^[^\s\u2000-\u206F\u2E00-\u2E7F'!"#$%&()*+,.:;<=>?@^`{|}~[\]\\]+$/u;
export const ETIQUETA_VALIDA = { test: (t) => RE_VALIDA.test(t) && /\D/.test(t) };

export const normalizarEtiqueta = (t) => String(t).trim().replace(/^#/, '').replace(/\/{2,}/g, '/').replace(/^\/|\/$/g, '');

function cambiaEtiqueta(tag, viejoMin, nuevo) {
  const min = tag.toLowerCase();
  if (min === viejoMin) return nuevo;
  if (min.startsWith(`${viejoMin}/`)) return nuevo + tag.slice(viejoMin.length);
  return null;
}

export function cambiosRenombrarEtiqueta(texto, viejo, nuevo) {
  const v = viejo.toLowerCase();
  const cambios = [];
  for (const o of ocurrenciasEtiquetas(texto)) {
    const r = cambiaEtiqueta(o.tag, v, nuevo);
    if (r === null || r === o.tag) continue;
    cambios.push({ from: o.from, to: o.to, orig: texto.slice(o.from, o.to), ins: r });
  }
  return cambios;
}

// ¿Queda alguna aparición de la etiqueta (o de sus hijas) en el texto?
export const cuantasQuedan = (texto, viejo) => ocurrenciasEtiquetas(texto).filter((o) => cambiaEtiqueta(o.tag, viejo.toLowerCase(), '\u0000') !== null).length;
