import * as T from '../src/core/texto.js';
let ok = 0, mal = 0; const t = (c, m, extra = '') => { console.log((c ? 'OK   ' : 'FAIL ') + m + (c ? '' : '\n     ' + extra)); c ? ok++ : mal++; };
const j = JSON.stringify;
// unir
t(T.unirLineas('uno\n  dos\n\ntres  ') === 'uno dos tres', 'unir líneas: todo en una, sin vacías', j(T.unirLineas('uno\n  dos\n\ntres  ')));
t(T.unirParrafos('a\nb\n\nc\nd') === 'a b\n\nc d', 'unir párrafos: cada párrafo en una línea');
t(T.quitarLineasEnBlanco('a\n\n  \nb\n') === 'a\nb', 'quitar líneas en blanco');
// ordenar
t(T.ordenarLineas('pera\nÁrbol\nzumo\nabeto') === 'abeto\nÁrbol\npera\nzumo', 'A→Z con acentos', j(T.ordenarLineas('pera\nÁrbol\nzumo\nabeto')));
t(T.ordenarLineas('item 10\nitem 2\nitem 1') === 'item 1\nitem 2\nitem 10', 'orden natural de números');
t(T.ordenarLineas('- [ ] zeta\n- [x] alfa') === '- [x] alfa\n- [ ] zeta', 'ignora la marca de tarea al comparar');
t(T.ordenarLineas('b\na\n\nd\nc') === 'a\nb\n\nc\nd', 'cada bloque por separado');
t(T.ordenarLineas('- b\n  - hija de b\n- a') === '- a\n- b\n  - hija de b', 'las subtareas viajan con su línea');
const f = '- [ ] 15/12/2026 entrega\nsin fecha 1\n- 2026-11-03 reunión\n3/1/2027 viaje\nsin fecha 2\n- [ ] 2026-12-15 otra';
t(T.ordenarLineas(f, 'fecha') === '- 2026-11-03 reunión\n- [ ] 15/12/2026 entrega\n- [ ] 2026-12-15 otra\n3/1/2027 viaje\nsin fecha 1\nsin fecha 2', 'por fecha: formatos mezclados, sin fecha al final en su orden, estable', T.ordenarLineas(f, 'fecha'));
t(T.ordenarLineas(f, 'fecha-desc').startsWith('3/1/2027 viaje\n- [ ] 15/12/2026'), 'por fecha, recientes primero');
t(T.fechaInicial('15/11', 2026) === 20261115 && T.fechaInicial('31/02/2026') === 20260231 && T.fechaInicial('12/2026') === null && T.fechaInicial('2026-13-01') === null, 'fechas al principio');
// comillas
t(T.normalizarComillas('Dijo "hola" y “adiós”.') === 'Dijo «hola» y «adiós».', 'comillas a «»', T.normalizarComillas('Dijo "hola" y “adiós”.'));
t(T.normalizarComillas('Dijo «hola».', '""') === 'Dijo "hola".', 'comillas a rectas');
const md = '---\ntitulo: "X"\n---\nTexto "a" y `cod "b"` y [[Nota "c"]] y <a href="d">\n```\n"e"\n```\n"f"';
t(T.normalizarComillas(md) === '---\ntitulo: "X"\n---\nTexto «a» y `cod "b"` y [[Nota "c"]] y <a href="d">\n```\n"e"\n```\n«f»', 'no toca YAML, código, enlaces ni HTML', T.normalizarComillas(md));
t(T.normalizarComillas('a\n---\n"b"\n---\n"c"') === 'a\n---\n«b»\n---\n«c»', 'las líneas --- en medio no se toman por YAML');
// PDF
const pdf = 'La psicología educativa investiga los cambios\nresultantes en el co-\nnocimiento del alumno y su capacidad de\nautorregu-\nlación.\n\nOtro párrafo que sigue en la\nlínea siguiente.';
const r = T.limpiarPDF(pdf);
t(r.texto === 'La psicología educativa investiga los cambios resultantes en el conocimiento del alumno y su capacidad de autorregulación.\n\nOtro párrafo que sigue en la línea siguiente.', 'PDF: une guiones y líneas, respeta párrafos', j(r.texto));
t(T.pareceDePDF(pdf) && !T.pareceDePDF('# Título\n\n- uno\n- dos\n- tres') && !T.pareceDePDF('Una línea.\nOtra línea.\nY otra.'), 'detecta texto de PDF y no Markdown ni líneas completas');
const sinBlancos = 'Primera frase de un párrafo largo que ocupa\nvarias líneas y termina aquí.\nSegundo párrafo que empieza en mayúscula y\ntambién ocupa más de una línea completa.';
t(T.limpiarPDF(sinBlancos).texto === 'Primera frase de un párrafo largo que ocupa varias líneas y termina aquí.\n\nSegundo párrafo que empieza en mayúscula y también ocupa más de una línea completa.', 'PDF sin líneas en blanco: detecta el cambio de párrafo', j(T.limpiarPDF(sinBlancos).texto));
const comp = 'Un enfoque teórico-práctico muy claro y con\nmuchas aplicaciones del modelo teórico-\npráctico en el aula de cada día.';
const rc = T.limpiarPDF(comp);
t(rc.dudas.length === 1 && rc.dudas[0].conGuion === 'teórico-práctico' && rc.texto.includes('teóricopráctico en'), 'compuesta que aparece con guion en el texto: duda', j(rc));
t(T.limpiarPDF(comp, { decisiones: { g0: false } }).texto.includes('teórico-práctico en'), 'la duda se resuelve manteniendo el guion');
const pag = 'texto que sigue\n\n12\n\nen otra página.';
t(T.limpiarPDF(pag).texto === 'texto que sigue\n\n\nen otra página.'.replace('\n\n\n', '\n\n'), 'quita números de página sueltos', j(T.limpiarPDF(pag).texto));
t(T.limpiarPDF('A ver , esto ( dentro ) y ﬁn  doble.').texto === 'A ver, esto (dentro) y fin doble.', 'espacios, puntuación y ligaduras', j(T.limpiarPDF('A ver , esto ( dentro ) y ﬁn  doble.').texto));
t(T.limpiarPDF('Lista:\n- uno\n- dos').texto === 'Lista:\n- uno\n- dos', 'respeta listas');
console.log(`\n${ok} OK, ${mal} fallos`); process.exit(mal ? 1 : 0);
