import { calcular, ordenar, dia } from '../src/core/cuentaatras.js';
let ok = 0, mal = 0;
const t = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); c ? ok++ : mal++; };
const it = { text: 'x', start: '2026-11-10', end: '2026-11-20' }; // 10 días en total
const en = (iso) => calcular(it, dia(iso));
t(en('2026-11-10').estado === 'verde' && en('2026-11-10').porcentaje === 100 && en('2026-11-10').texto === 'Faltan 10 días', 'primer día: verde, 100 %');
t(en('2026-11-14').estado === 'verde' && en('2026-11-14').fraccion === 0.6, '4 días: 60 % verde');
t(en('2026-11-15').estado === 'amarillo' && en('2026-11-15').fraccion === 0.5, '50 % justo: amarillo');
t(en('2026-11-18').estado === 'naranja' && en('2026-11-18').fraccion === 0.2, '20 % justo: naranja');
t(en('2026-11-19').estado === 'naranja' && en('2026-11-19').texto === 'Falta 1 día', 'a 1 día: naranja, «Falta 1 día»');
t(en('2026-11-20').estado === 'rojo' && en('2026-11-20').fraccion === 1 && en('2026-11-20').texto === 'Termina hoy', 'día final: rojo, barra entera');
t(en('2026-11-23').estado === 'rojo' && en('2026-11-23').texto === 'Venció hace 3 días' && en('2026-11-21').texto === 'Venció hace 1 día', 'vencida: rojo');
t(en('2026-11-05').fraccion === 1 && en('2026-11-05').antes && en('2026-11-05').estado === 'verde', 'antes del inicio: barra entera');
t(en('2026-11-20').limite === '20/11', 'límite en dd/MM');
t(calcular({ start: '2026-11-20', end: '2026-11-20' }) === null && calcular({ start: '2026-02-30', end: '2026-03-10' }) === null && calcular({ start: 'x', end: 'y' }) === null, 'fechas no válidas o rango vacío: se ignoran');
t(dia('2026-03-29') + 1 === dia('2026-03-30') && dia('2026-10-25') + 1 === dia('2026-10-26'), 'cambio de hora: los días siguen contando de uno en uno');
const l = ordenar([{ text: 'b', start: '2026-11-01', end: '2026-11-30' }, { text: 'a', start: '2026-11-01', end: '2026-11-12' }, { text: 'v', start: '2026-10-01', end: '2026-10-10' }], dia('2026-11-10'));
t(l.map((x) => x.text).join('') === 'vab', 'orden: vencidas, luego las más próximas');
console.log(`\n${ok} OK, ${mal} fallos`); process.exit(mal ? 1 : 0);
