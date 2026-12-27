// Cuentas atrás: cálculo puro (sin DOM), con fechas locales en formato AAAA-MM-DD.
const DIA = 86400000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

// Número de día (en calendario local, sin horas) de una fecha AAAA-MM-DD; null si no es válida.
export function dia(iso) {
  const m = ISO.exec(String(iso || '').trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const t = Date.UTC(y, mo - 1, d);
  const f = new Date(t);
  return f.getUTCFullYear() === y && f.getUTCMonth() === mo - 1 && f.getUTCDate() === d ? Math.round(t / DIA) : null;
}
export function hoyDia(ahora = new Date()) { return Math.round(Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()) / DIA); }

const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Estados por lo que QUEDA del total: más del 50 % verde, hasta el 50 % amarillo, hasta el 20 % naranja, y al llegar el día, rojo y barra entera.
export function calcular(item, hoy = hoyDia()) {
  const a = dia(item.start), b = dia(item.end);
  if (a == null || b == null || b <= a) return null;
  const total = b - a;
  const quedan = b - hoy;
  let fraccion = Math.min(1, Math.max(0, quedan / total));
  let estado, texto;
  if (quedan <= 0) {
    estado = 'rojo'; fraccion = 1;
    texto = quedan === 0 ? 'Termina hoy' : `Venció hace ${plural(-quedan, 'día', 'días')}`;
  } else {
    estado = fraccion > 0.5 ? 'verde' : fraccion > 0.2 ? 'amarillo' : 'naranja';
    texto = quedan === 1 ? 'Falta 1 día' : `Faltan ${quedan} días`;
  }
  return { ...item, quedan, total, fraccion, porcentaje: Math.round(fraccion * 100), estado, texto, limite: dm(item.end), antes: hoy < a };
}

// Las más urgentes primero (las vencidas, delante de todas).
export function ordenar(lista, hoy = hoyDia()) {
  return lista.map((i) => calcular(i, hoy)).filter(Boolean).sort((x, y) => x.quedan - y.quedan || String(x.text).localeCompare(String(y.text), 'es'));
}
