import * as F from '../src/core/perfil-formato.js';
let ok = 0, mal = 0; const t = (c, m, extra = '') => { console.log((c ? 'OK   ' : 'FAIL ') + m + (c ? '' : '\n     ' + extra)); c ? ok++ : mal++; };
const j = JSON.stringify;

// ---- Etiquetas
const et = F.leerEtiquetas('# Etiquetas\n\n- #zeta\n- #Álamo\n- alfa\n* #proyecto/sub\n#suelta\n- #dos #tres\n```\n- #codigo\n```\n- #zeta\n');
t(j(et) === j(['Álamo', 'alfa', 'dos', 'proyecto/sub', 'suelta', 'tres', 'zeta']), 'etiquetas: lista, sin título ni código ni repetidas, en orden', j(et));
t(F.leerEtiquetas('- #-ABIERT·cur·VIBE-COD')[0] === '-ABIERT·cur·VIBE-COD', 'etiqueta con guion y punto medio');
const esc = F.escribirEtiquetas(['b', '#a', 'A', 'c d']);
t(esc === '# Etiquetas\n\n- #a\n- #b\n- #c-d\n', 'escribir etiquetas: orden, sin repetidas, sin espacios', j(esc));
t(j(F.leerEtiquetas(F.escribirEtiquetas(et))) === j(et), 'etiquetas: ida y vuelta');

// ---- Snippets
const sn = F.leerSnippets('# Snippets\n\n## Firma\n\n```\nUn saludo,\nDavid\n```\n\n## Con código\n\n````\n# Título\n```js\nx\n```\n````\n\n## Sin bloque\nHola\n\nadiós\n\n## Vacío\n');
t(sn.length === 4, 'snippets: cuatro', j(sn));
t(sn[0].nombre === 'Firma' && sn[0].texto === 'Un saludo,\nDavid', 'snippet con bloque', j(sn[0]));
t(sn[1].texto === '# Título\n```js\nx\n```', 'snippet que lleva encabezados y ``` dentro', j(sn[1]));
t(sn[2].texto === 'Hola\n\nadiós', 'snippet sin bloque: el texto hasta el siguiente', j(sn[2]));
t(sn[3].texto === '', 'snippet vacío');
const ida = F.leerSnippets(F.escribirSnippets(sn));
t(j(ida) === j(sn), 'snippets: ida y vuelta', j(ida));
t(F.escribirSnippets([{ nombre: 'a', texto: '```\nx\n```' }]).includes('````\n```\nx\n```\n````'), 'la valla es más larga que la del texto');
t(F.leerSnippets('texto suelto\n```\nx\n```\n## Uno\n```\nbien\n```')[0].texto === 'bien', 'lo que va antes del primer snippet no se cuela');

// ---- Personas
const pt = '# Personas\n\nNotas antes.\n\n| Nombre | Centro | Cargo | Correo | Teléfono |\n|---|---|---|---|---|\n| María García | CEIP Los Rosales | Directora | m@x.es | 600 |\n| María García | IES Zorrilla | Jefa de estudios | | |\n| Luis \\| Pérez | CFIE | Asesor | | 983<br>984 |\n\nDespués.';
const p = F.leerPersonas(pt);
t(j(p.campos) === j(['Nombre', 'Centro', 'Cargo', 'Correo', 'Teléfono']), 'personas: campos', j(p.campos));
t(p.filas.length === 3 && p.filas[2][0] === 'Luis | Pérez' && p.filas[2][4] === '983\n984', 'personas: «\\|» y <br>', j(p.filas[2]));
const pe = F.escribirPersonas(p);
t(j(F.leerPersonas(pe)) === j(p), 'personas: ida y vuelta (conserva el texto de antes y de después)', pe);
t(pe.includes('Notas antes.') && pe.trim().endsWith('Después.'), 'conserva lo que no es la tabla');
const arr = F.personasParaArroba(p);
t(arr[0].insertar === 'María García (CEIP Los Rosales)' && arr[1].insertar === 'María García (IES Zorrilla)', 'nombres repetidos: con su centro', j(arr));
t(arr[2].insertar === 'Luis | Pérez' && arr[2].detalle === 'Asesor · CFIE', 'nombre único: tal cual, con cargo y centro de detalle', j(arr[2]));
const conIns = F.personasParaArroba({ campos: ['Nombre', 'Centro', 'Insertar como'], filas: [['Ana', 'A', 'Ana A.'], ['Ana', 'B', '']] });
t(conIns[0].insertar === 'Ana A.' && conIns[1].insertar === 'Ana (B)', '«Insertar como» manda', j(conIns));
t(F.leerPersonas('').filas.length === 0 && F.leerPersonas('').campos[0] === 'Nombre', 'archivo vacío: campos por defecto');
const col = F.columnasPersona(['Nombre completo', 'E-mail', 'Móvil', 'Centro educativo']);
t(col.nombre === 0 && col.correo === 1 && col.telefono === 2 && col.centro === 3, 'reconoce las columnas por su nombre', j(col));

// ---- Ajustes
t(j(F.leerAjustes(F.escribirAjustes({ tema: 'dark', atajos: { a: ['Mod+K'] } }))) === j({ atajos: { a: ['Mod+K'] }, tema: 'dark' }), 'ajustes: ida y vuelta');
t(j(F.leerAjustes('')) === '{}', 'ajustes vacíos');

// ---- Personas en CSV (personas.csv): se conservan todas las columnas y filas
const csvTxt = '\uFEFFNombre,Mail,Notas\r\nAna,ana@x.es,"dice ""hola"", y\nadiós"\r\nLuis,,\r\n';
const pc = F.leerPersonasCsv(csvTxt);
t(j(pc.campos) === j(['Nombre','Mail','Notas']) && pc.filas.length === 2, 'csv: cabecera y filas', j(pc));
t(pc.filas[0][2] === 'dice "hola", y\nadiós', 'csv: comillas y salto dentro de celda', j(pc.filas[0]));
t(F.escribirPersonas({ ...pc, formato: 'csv' }) === csvTxt, 'csv: ida y vuelta idéntica (BOM, CRLF, comillas)');
const pc2 = F.leerPersonasCsv('Nombre,Mail\nAna,a@b.es,extra\n');
t(pc2.campos.length === 3 && pc2.campos[2] === 'Campo 3' && pc2.filas[0].length === 3, 'csv: columnas sobrantes reciben nombre', j(pc2.campos));
t(F.columnasPersona(pc.campos).correo === 1, 'csv: la columna Mail se reconoce como correo');

// ---- {{date}} en snippets
t(F.expandirSnippet('{{date}} | #VISITA [CFCI{{cursor}}] {{date}}', new Date(2026, 11, 31, 9)) === '2026-12-31 | #VISITA [CFCI{{cursor}}] 2026-12-31', 'snippet: {{date}} se sustituye por AAAA-MM-DD (dos veces)');
t(F.expandirSnippet('{{date}}', new Date(2026, 0, 5)) === '2026-01-05', 'snippet: fecha con ceros');
t(F.expandirSnippet('sin fecha') === 'sin fecha', 'snippet: sin {{date}} queda igual');

console.log(`\n${ok} OK, ${mal} fallos`);
process.exit(mal ? 1 : 0);
