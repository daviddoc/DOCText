import { sobrantes } from '../src/core/historial.js';
let ok = 0, mal = 0; const t = (c, m, x = '') => { console.log((c ? 'OK   ' : 'FAIL ') + m + (c ? '' : ' ' + x)); c ? ok++ : mal++; };
const H = 3600e3, D = 24 * H;
const ahora = Date.UTC(2026, 11, 12, 12);
const v = (id, edad, path = 'a.md', tam = 10) => ({ id, path, t: ahora - edad, tam });
// últimas 24 h: todas
t(sobrantes([v(1, 1 * H), v(2, 2 * H), v(3, 23 * H)], ahora).length === 0, '24 h: se conservan todas');
// una por día hasta 30 días
const r = sobrantes([v(1, 2 * D), v(2, 2 * D + H), v(3, 2 * D + 2 * H), v(4, 3 * D)], ahora);
t(r.length === 2 && r.includes(2) && r.includes(3), 'entre 1 y 30 días: una por día (la más reciente del día)', JSON.stringify(r));
// semanas
const r2 = sobrantes([v(1, 40 * D + H), v(2, 40 * D + 3 * H), v(3, 60 * D)], ahora);
t(r2.length === 1, 'de 30 días a 6 meses: una por semana', JSON.stringify(r2));
// más de 6 meses, salvo la última de la nota
t(JSON.stringify(sobrantes([v(1, 200 * D), v(2, 300 * D)], ahora)) === '[2]', 'más de 6 meses: fuera (menos la última)');
// tope de tamaño: se borran las más antiguas, nunca la última de cada nota
const r3 = sobrantes([v(1, 1 * H, 'a.md', 40), v(2, 2 * H, 'a.md', 40), v(3, 3 * H, 'b.md', 40)], ahora, 90);
t(JSON.stringify(r3) === '[2]', 'tope: la más antigua que no sea la última de su nota', JSON.stringify(r3));
console.log(`\n${ok} OK, ${mal} fallos`); process.exit(mal ? 1 : 0);
