// Listas: renumeración automática, zonas, numeración por niveles y prefijo colgante.
globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const { EditorState } = await import('@codemirror/state');
const { markdown, markdownLanguage } = await import('@codemirror/lang-markdown');
const L = await import('../src/ui/listas.js');
let ok = 0, mal = 0;
const t = (c, m, extra = '') => { if (c) ok++; else { mal++; console.log('FALLO', m, extra); } };
const st = (doc) => EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage }), L.renumeracionAutomatica] });
const aplica = (doc, spec) => st(doc).update(spec).state.doc.toString();

// Mover el elemento 3 arriba del todo (como Alt+↑ dos veces, en un cambio)
let d = '1. uno\n2. dos\n3. tres\n';
t(aplica(d, { changes: { from: 0, to: d.length - 1, insert: '3. tres\n1. uno\n2. dos' }, userEvent: 'move.line' }) === '1. tres\n2. uno\n3. dos\n', 'mover renumera');
// Borrar un elemento
d = '1. a\n2. b\n3. c\n4. d';
t(aplica(d, { changes: { from: 5, to: 10 }, userEvent: 'delete' }) === '1. a\n2. c\n3. d', 'borrar renumera');
// Lista que empieza en 5 se mantiene
d = '5. a\n6. b\n7. c';
t(aplica(d, { changes: { from: 5, to: 10 }, userEvent: 'delete' }) === '5. a\n6. c', 'respeta el inicio');
// Escribir a mano el primer número cambia el inicio
d = '1. a\n2. b\n3. c';
t(aplica(d, { changes: { from: 0, to: 1, insert: '4' }, userEvent: 'input.type' }) === '4. a\n5. b\n6. c', 'teclear primer número');
// Niveles separados, con hijos y viñetas
d = '1. a\n   1. x\n   3. y\n2. b\n   - z\n5. c';
t(aplica(d, { changes: { from: d.length, insert: 'x' }, userEvent: 'input.type' }) === '1. a\n   1. x\n   2. y\n2. b\n   - z\n3. cx', 'niveles', JSON.stringify(aplica(d, { changes: { from: d.length, insert: 'x' } })));
// Una lista distinta tras un párrafo no se toca
d = '1. a\n3. b\n\nPárrafo\n\n7. c\n9. d';
t(aplica(d, { changes: { from: 3, insert: 'h' }, userEvent: 'input.type' }) === '1. ha\n2. b\n\nPárrafo\n\n7. c\n9. d', 'otra lista intacta');
// Delimitador ")" es otra serie
d = '1. a\n1) b\n5) c';
t(aplica(d, { changes: { from: 3, insert: 'h' }, userEvent: 'input.type' }) === '1. ha\n1) b\n2) c', 'delimitadores');
// Código: no se toca
d = '```\n1. a\n5. b\n```';
t(aplica(d, { changes: { from: 7, insert: 'h' }, userEvent: 'input.type' }) === '```\n1. ha\n5. b\n```', 'código intacto');
// Deshacer no renumera (la transacción de undo se respeta)
d = '1. a\n5. b';
t(aplica(d, { changes: { from: 3, insert: 'h' }, userEvent: 'undo' }) === '1. ha\n5. b', 'undo intacto');
// Un solo paso: la transacción resultante contiene los dos cambios
const s0 = st('1. a\n2. b\n3. c');
const tr = s0.update({ changes: { from: 5, to: 10 }, userEvent: 'delete' });
t(tr.state.doc.toString() === '1. a\n2. c', 'una transacción');
// Sangría con tabulador
d = '1. a\n\t1. x\n\t4. y';
t(aplica(d, { changes: { from: 3, insert: 'h' }, userEvent: 'input.type' }) === '1. ha\n\t1. x\n\t2. y', 'tabulador');
// Pegar una lista dentro de otra
d = '1. a\n2. b';
t(aplica(d, { changes: { from: 4, insert: '\n1. p\n2. q' }, userEvent: 'input.paste' }) === '1. a\n2. p\n3. q\n4. b', 'pegar');
// Líneas en blanco entre elementos (lista separada) siguen siendo la misma lista
d = '1. a\n\n1. b\n\n1. c';
t(aplica(d, { changes: { from: 3, insert: 'h' }, userEvent: 'input.type' }) === '1. ha\n\n2. b\n\n3. c', 'lista con blancos');

// numerosPorNivel
t(JSON.stringify(L.numerosPorNivel(['a', '  b', '  c', 'd', '  e'])) === '[1,1,2,2,1]', 'numeros por nivel');
// prefijo colgante
t(L.prefijoColgante('  - [ ] tarea') === '  - [ ] ' && L.prefijoColgante('12. x') === '12. ' && L.prefijoColgante('    texto') === '    ' && L.prefijoColgante('normal') === '', 'prefijo colgante');
// Intro en elemento vacío
const { EditorSelection } = await import('@codemirror/state');
const intro = (doc) => { let s = EditorState.create({ doc, selection: EditorSelection.cursor(doc.length), extensions: [markdown({ base: markdownLanguage }), L.renumeracionAutomatica] });
  const r = L.introEnVacio({ state: s, dispatch: (spec) => { s = s.update(spec).state; } }); return r ? s.doc.toString() : null; };
t(intro('- a\n  - b\n  - ') === '- a\n  - b\n- ', 'vacío anidado sube a viñeta', intro('- a\n  - b\n  - '));
t(intro('1. a\n   1. b\n   2. ') === '1. a\n   1. b\n2. ', 'vacío anidado sube a número siguiente');
t(intro('- a\n- ') === '- a\n', 'vacío de primer nivel sale de la lista');
t(intro('- [ ] a\n  - [ ] ') === '- [ ] a\n- [ ] ', 'casilla se conserva al subir');
t(intro('- a\n- b') === null, 'no vacío: sigue el Intro normal');
console.log(`\n${ok} OK, ${mal} fallos`);
