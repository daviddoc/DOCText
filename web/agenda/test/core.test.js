import fs from 'fs';
import C from '../src/agenda-core.js';
import * as E from '../src/agenda-edits.js';
import P from '../src/procesos-core.js';

let ok = 0, fail = 0;
const check = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); c ? ok++ : fail++; };
const T = '2026-12-07';
const texto = fs.readFileSync(new URL('./AGENDA.md', import.meta.url), 'utf8');
const doc = C.parseDoc(texto, T);
const por = (k) => doc.items.filter((i) => i.kind === k);
console.log('elementos:', doc.items.length, Object.fromEntries(['tarea', 'evento', 'espera', 'difusion'].map((k) => [k, por(k).length])));

// 1. Lectura
check(doc.yaml.data.proyectos.length === 101, `YAML: ${doc.yaml.data.proyectos.length} proyectos`);
check(Object.keys(doc.yaml.data.personas).length > 0 || Array.isArray(doc.yaml.data.personas), 'YAML: personas por roles');
check(por('evento').length > 100, 'eventos del calendario leídos');
const t1 = doc.items.find((i) => i.text && i.text.includes('Mandar hoja de formas'));
check(t1 && t1.kind === 'tarea' && !t1.date && t1.projects[0] === '#-VIOLET·sem·DIFICULT', 'tarea sin fecha con su proyecto');
const t2 = doc.items.find((i) => i.text && i.text.includes('Enviar módulo de aplicación'));
check(t2 && t2.date === '2026-11-26', 'tarea con fecha');
const sub = doc.items.find((i) => i.persons.includes('Beatriz'));
check(!!sub, 'tarea con subtarea (Beatriz) leída');
const per = doc.items.filter((i) => i.text && i.text.includes('PERIODO INSCRIPCIÓN') && i.projects[0] === '#-ABIERT·cur·VIBE-COD');
check(per.length > 0 && per.every((p) => p.end === '2027-01-19'), `periodo repetido por días: ${per.length} líneas, todas hasta 2027-01-19`);
const tab = doc.items.find((i) => i.date === '2026-11-19' && i.projects[0] === '#-IESOPE·sem·IA······');
check(!!tab, 'la línea sangrada con tabulador (19/11) también se lee');

// 2. Cada acción cambia solo lo necesario
const prueba = (nombre, it, a, v, esperado) => {
  const d = E.accion(texto, doc, it, a, v);
  if (!d) return check(false, `${nombre}: sin cambio`);
  const nuevo = E.aplicar(texto, d);
  const cambiadas = d.l1 - d.l0;
  check(esperado(d, nuevo), `${nombre}: líneas ${d.l0 + 1}-${d.l1} (${cambiadas} → ${d.nuevas.length})`);
  const d2 = C.parseDoc(nuevo, T);
  check(d2.items.length >= doc.items.length - 1, `${nombre}: el archivo sigue leyéndose (${d2.items.length} elementos)`);
  return nuevo;
};
let n = prueba('poner fecha a una tarea', t1, 'fecha', '2026-12-15', (d) => d.antes.length === 1 && d.nuevas[0] === '- [ ] 2026-12-15 #-VIOLET·sem·DIFICULT | Mandar hoja de formas');
n = prueba('quitar fecha', t2, 'sinfecha', null, (d) => d.nuevas.length === 1 && !/\d{4}-\d{2}-\d{2}/.test(d.nuevas[0]));
n = prueba('borrar tarea', t1, 'eliminar', null, (d) => d.antes.length === 1 && d.nuevas.length === 0);
const ev = doc.items.find((i) => i.kind === 'evento' && i.date === '2026-12-09');
n = prueba('mover evento a otro día', ev, 'fecha', '2026-12-10', (d, t) => t.includes('Jueves\n    - 2026-12-10 ----------- #-CAÑODO') && t.includes('    - 2026-12-10 14:00-16:00 #-GALILE·sem·IA······'));
const hoyISO = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
n = prueba('marcar como hecha', t2, 'hecha', null, (d, t) => t.includes('## Hecho\n\n- [x] 2026-11-26 #-MARÍAS·cur·EMOCIONA | Enviar módulo de aplicación ✅ ' + hoyISO));
n = prueba('pasar a En espera', t1, 'tipo', 'espera', (d, t) => /## En espera\n[\s\S]*Mandar hoja de formas/.test(t.split('## Difusión')[0]));
// insertar
const nueva = C.parseQuick('mañana 17:00 #-GALILE·sem·IA······ reunión de prueba', { today: T, projects: doc.yaml.data.proyectos, persons: [] });
console.log('   rápido →', JSON.stringify({ kind: nueva.kind, date: nueva.date, start: nueva.start, projects: nueva.projects, text: nueva.text }));
const ins = E.insertar(texto, doc, Object.assign(C.mkItem({}), nueva, { kind: nueva.kind || 'evento' }));
check(ins && ins.nuevas.some((l) => l.includes('reunión de prueba')), `añadir rápido: va a la línea ${ins.l0 + 1}`);
// varias
const tres = por('tarea').filter((i) => !i.date).slice(0, 3);
const dv = E.acciones(texto, doc, tres, 'fecha', '2026-12-14');
check(dv && C.parseDoc(E.aplicar(texto, dv), T).items.filter((i) => i.date === '2026-12-14' && i.kind === 'tarea').length >= 3, 'varias a la vez: tres tareas al 14/12 en un solo cambio');

// 3. Procesos
const ptexto = fs.readFileSync(new URL('./PROCESOS.md', import.meta.url), 'utf8');
const pd = P.parse(ptexto);
check(!!pd, 'PROCESOS: se lee');
const [tc, ta] = [pd.tables.find((t) => t.kind !== 'act'), pd.tables.find((t) => t.kind === 'act')];
check(tc && ta, `dos tablas: centros (${tc.cols.filter((c) => c.kind === 'data').length} columnas) y actividades (${ta.cols.filter((c) => c.kind === 'data').length})`);
check(P.validate(pd).filter((e) => e.grave).length === 0, 'PROCESOS sin errores graves');
const ti = pd.tables.indexOf(tc);
const fila = tc.rows.findIndex((r) => r.kind === 'step' && r.code === 'FIN_COMU');
const col = tc.cols.find((c) => c.kind === 'data').idx;
const r1 = P.setCell(pd, ti, fila, col, { state: 'done' });
const nuevoP = r1.text ?? r1.lines?.join(pd.nl);
const antesL = ptexto.split('\n'), despuesL = nuevoP.split('\n');
const difs = antesL.map((l, i) => l !== despuesL[i]).filter(Boolean).length;
check(difs === 1 && despuesL[7].startsWith('| ████████ | FIN_COMU'), `marcar FIN_COMU de CAÑODO cambia 1 línea: ${despuesL[7].slice(0, 30)}`);
const p2 = P.parse(nuevoP);
check(P.state(p2.tables[ti], fila, col).state === 'done' && P.progress(p2.tables[ti], col).done === P.progress(tc, col).done + 1, 'el progreso sube en 1');
const enLista = P.findByTag(pd, '#-ESGUEV·sem·ESCUELA·');
check(!!enLista, 'la etiqueta de la agenda encuentra su actividad en Procesos');
// 4. Procesos: estructura nueva (varias casillas, renombrar, mover y editar filas)
{
  const igualMenos = (a, b, n) => a.split('\n').filter((l, i) => l !== b.split('\n')[i]).length === n;
  const colA = tc.cols.filter((c) => c.kind === 'data');
  const [c1, c2] = [colA[0].idx, colA[1].idx];
  const f1 = tc.rows.findIndex((r) => r.kind === 'step' && r.code === 'FIN_COMU');
  const f2 = tc.rows.findIndex((r) => r.kind === 'step' && r.code === 'FIN_VOLC');
  // setCells: 4 casillas (2 filas x 2 columnas) en una sola operación
  const sc = P.setCells(pd, ti, [{ r: f1, c: c1, state: 'done' }, { r: f1, c: c2, state: 'done' }, { r: f2, c: c1, state: 'na' }, { r: f2, c: c2, state: 'na' }]);
  const dsc = P.parse(sc.text);
  check([c1, c2].every((c) => P.state(dsc.tables[ti], f1, c).state === 'done' && P.state(dsc.tables[ti], f2, c).state === 'na'), 'setCells: 4 casillas de golpe');
  check(igualMenos(ptexto, sc.text, 2), 'setCells: solo cambian las 2 líneas tocadas');
  // no toca valores ni casillas vacías
  const fv = tc.rows.findIndex((r) => r.kind === 'value');
  const sv = P.setCells(pd, ti, [{ r: fv, c: c1, state: 'done' }]);
  check(sv.text === ptexto, 'setCells: no pisa las filas de valores');
  // vuelta a pendiente
  const sp = P.setCells(dsc, ti, [{ r: f1, c: c1, state: 'pending' }, { r: f2, c: c1, state: 'pending' }]);
  check(P.state(P.parse(sp.text).tables[ti], f1, c1).state === 'pending' && P.state(P.parse(sp.text).tables[ti], f1, c1).text === 'FIN_COMU', 'setCells: pendiente vuelve a escribir el código');
  // renombrar columna
  const rn = P.renameEntity(pd, ti, c1, 'NUEVO');
  const drn = P.parse(rn.text);
  check(drn.tables[ti].entities[0].name === 'NUEVO' && igualMenos(ptexto, rn.text, 1), 'renameEntity: cambia solo la cabecera');
  let falla = false; try { P.renameEntity(pd, ti, c1, 'ESGUEV'); } catch { falla = true; }
  check(falla, 'renameEntity: no deja repetir un centro');
  falla = false; try { P.renameEntity(pd, ti, c1, 'DEMASIADO LARGO'); } catch { falla = true; }
  check(falla, 'renameEntity: no deja pasarse de ancho');
  // mover filas: un paso una posición abajo
  const abajo = P.moverFila(pd, ti, f1, 1);
  const dab = P.parse(abajo.text);
  check(dab.tables[ti].rows[f1].code === 'FIN_VOLC' && dab.tables[ti].rows[f1 + 1].code === 'FIN_COMU', 'moverFila: un paso baja una posición');
  check(P.validate(dab).filter((e) => e.grave).length === 0 && dab.tables[ti].rows.length === tc.rows.length, 'moverFila: la tabla sigue entera');
  const arriba = P.moverFila(dab, ti, f1 + 1, -1);
  check(arriba.text === ptexto, 'moverFila: subir lo que se bajó devuelve el original');
  // un paso no puede quedar antes del primer proceso
  falla = false; try { P.moveRows(pd, ti, f1, tc.rows.findIndex((r) => r.kind === 'process')); } catch { falla = true; }
  check(falla, 'moveRows: un paso no puede quedar encima del primer proceso');
  // procesos: bloque entero
  const procs = tc.rows.map((r, i) => ({ r, i })).filter((x) => x.r.kind === 'process');
  if (procs.length >= 2) {
    const mp = P.moverFila(pd, ti, procs[0].i, 1);
    const dmp = P.parse(mp.text);
    const nombres = dmp.tables[ti].rows.filter((r) => r.kind === 'process').map((r) => r.name);
    check(nombres[0] === procs[1].r.name && nombres[1] === procs[0].r.name, 'moverFila: un proceso baja con todos sus pasos');
    check(dmp.tables[ti].rows.length === tc.rows.length && P.validate(dmp).filter((e) => e.grave).length === 0, 'moverFila: no se pierde ninguna fila');
    const vuelta = P.moverFila(dmp, ti, dmp.tables[ti].rows.findIndex((r) => r.kind === 'process' && r.name === procs[0].r.name), -1);
    check(vuelta.text === ptexto, 'moverFila: el proceso vuelve a su sitio');
  }
  // editar: descripción, código (las pendientes cambian de código), proceso
  const ed = P.editRow(pd, ti, f1, { code: 'FIN_NUE', desc: 'Informe final cambiado con una descripción más larga que la anterior' });
  const ded = P.parse(ed.text);
  check(ded.tables[ti].rows[f1].code === 'FIN_NUE' && ded.tables[ti].rows[f1].desc.startsWith('Informe final cambiado'), 'editRow: código y descripción');
  check(P.state(ded.tables[ti], f1, c1).state === 'pending' && P.state(ded.tables[ti], f1, c1).text === 'FIN_NUE', 'editRow: las casillas pendientes pasan al código nuevo');
  check(P.validate(ded).filter((e) => e.grave).length === 0 && P.validate(ded).length === P.validate(pd).length, 'editRow: la tabla sigue cuadrada aunque la descripción sea más larga');
  const hecho = P.setCell(pd, ti, f1, c1, { state: 'done' });
  const ed2 = P.editRow(P.parse(hecho.text), ti, f1, { code: 'FIN_OTRO' });
  check(P.state(P.parse(ed2.text).tables[ti], f1, c1).state === 'done', 'editRow: las casillas hechas siguen hechas');
  falla = false; try { P.editRow(pd, ti, f1, { code: 'FIN_VOLC' }); } catch { falla = true; }
  check(falla, 'editRow: no deja repetir un código');
  if (procs.length) {
    const ep = P.editRow(pd, ti, procs[0].i, { name: 'Cierre del año' });
    check(P.parse(ep.text).tables[ti].rows[procs[0].i].name === 'CIERRE DEL AÑO', 'editRow: renombra un proceso');
  }
}

// Separaciones (columnas ░░░) entre grupos de actividades
{
  const PR = fs.readFileSync(new URL('./PROCESOS.md', import.meta.url), 'utf8');
  const d0 = P.parse(PR);
  const ta = d0.tables.find((t) => t.kind === 'act');
  const huecos = (t) => t.cols.filter((c) => c.kind === 'gap').map((c) => c.idx);
  const e1 = ta.entities[1];
  const at = Math.max(e1.col, ...e1.extras) + 1;
  const r1 = P.addGap(d0, ta.index, at);
  const d1 = P.parse(r1.text);
  const t1 = d1.tables.find((t) => t.kind === 'act');
  check(huecos(t1).length === huecos(ta).length + 1 && huecos(t1).includes(at), `addGap: separación nueva en la columna ${at}`);
  check(t1.errors.length === 0 && t1.entities.length === ta.entities.length, 'addGap: la tabla sigue sana y con las mismas actividades');
  const filas = r1.text.split('\n').slice(t1.start, t1.end);
  check(new Set(filas.map((l) => l.length)).size === new Set(PR.split('\n').slice(ta.start, ta.end).map((l) => l.length)).size, 'addGap: las filas siguen alineadas');
  const estados = (t) => t.entities.map((e) => t.rows.map((_, i) => JSON.stringify(P.state(t, i, e.col)))).flat();
  check(JSON.stringify(estados(t1)) === JSON.stringify(estados(ta)), 'addGap: todos los pasos de todas las actividades quedan igual');
  let err = '';
  try { P.addGap(d1, t1.index, at); } catch (x) { err = x.message; }
  check(/ya hay una separación/i.test(err), 'addGap: no pone dos seguidas');
  const r2 = P.removeGap(d1, t1.index, at);
  check(r2.text === PR, 'removeGap: quitarla deja el .md como estaba');
  err = '';
  try { P.removeGap(d0, ta.index, huecos(ta).pop()); } catch (x) { err = x.message; }
  check(/final de la tabla/i.test(err), 'removeGap: la última separación no se quita');
}
console.log(`\n${ok} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
