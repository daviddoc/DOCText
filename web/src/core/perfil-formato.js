// Formato de los archivos del perfil (.doctext/…). Funciones puras: leer el texto y volver a escribirlo.
//
//  · etiquetas.md  Lista alfabética de etiquetas base:  - #etiqueta
//  · snippets.md   Un snippet por encabezado «## Nombre», con su texto dentro de un bloque de código
//                  (así puede llevar encabezados, tablas o «```» sin romper el archivo).
//  · personas.md   Una tabla Markdown: la primera fila son los campos (Nombre, Centro, Cargo, Correo, Teléfono…).
//  · ajustes.json  { "ajustes": { clave: valor } } con los ajustes que viajan (no los del dispositivo).

export const ARCHIVOS = { etiquetas: 'etiquetas.md', snippets: 'snippets.md', personas: 'personas.md', ajustes: 'ajustes.json' };

const orden = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);

// ---------- Etiquetas ----------

// Acepta «- #etiqueta», «- etiqueta», «* #etiqueta» y «#etiqueta» sola en su línea (no «# Título», que lleva espacio).
// Varias en una línea («- #a #b») también valen. Ignora lo que va dentro de bloques de código.
export function leerEtiquetas(texto) {
  const out = [];
  const vistas = new Set();
  let valla = null;
  for (const linea of String(texto || '').split(/\r?\n/)) {
    const v = /^\s*(`{3,}|~{3,})/.exec(linea);
    if (v) { if (!valla) valla = v[1]; else if (v[1][0] === valla[0] && v[1].length >= valla.length) valla = null; continue; }
    if (valla) continue;
    let resto = null;
    const item = /^\s*[-*+]\s+(?:\[.\]\s+)?(.*)$/.exec(linea);
    if (item) resto = item[1];
    else if (/^\s*#[^\s#]/.test(linea)) resto = linea;
    if (resto == null) continue;
    const tags = resto.match(/#[^\s#,;]+/g) || (/^[^\s#][^\s,;]*$/.test(resto.trim()) ? [resto.trim()] : []);
    for (const t of tags) {
      const tag = limpiarEtiqueta(t);
      if (!tag || vistas.has(tag.toLowerCase())) continue;
      vistas.add(tag.toLowerCase());
      out.push(tag);
    }
  }
  return out.sort(orden);
}

export function limpiarEtiqueta(t) {
  return String(t || '').trim().replace(/^#+/, '').replace(/[.,;:]+$/, '').replace(/\s+/g, '-');
}

export function escribirEtiquetas(lista) {
  const vistas = new Set();
  const limpias = [];
  for (const t of lista) {
    const tag = limpiarEtiqueta(t);
    if (!tag || vistas.has(tag.toLowerCase())) continue;
    vistas.add(tag.toLowerCase());
    limpias.push(tag);
  }
  limpias.sort(orden);
  return `# Etiquetas\n\n${limpias.map((t) => `- #${t}`).join('\n')}${limpias.length ? '\n' : ''}`;
}

// ---------- Snippets ----------

// [{ nombre, texto }]. El texto es el del primer bloque de código tras el encabezado; si no hay bloque,
// todo lo que hay hasta el siguiente «## » (sin las líneas en blanco de los extremos).
export function leerSnippets(texto) {
  const lineas = String(texto || '').split(/\r?\n/);
  const out = [];
  let actual = null;
  let valla = null; // valla del bloque abierto
  let dentro = null; // líneas del bloque (si el snippet tiene bloque)
  let suelto = [];
  const cerrar = () => {
    if (!actual) return;
    if (actual.texto == null) actual.texto = recortarVacias(suelto).join('\n');
    out.push(actual);
    actual = null; suelto = [];
  };
  for (const l of lineas) {
    if (valla) {
      const fin = new RegExp(`^\\s*${valla[0] === '`' ? '`' : '~'}{${valla.length},}\\s*$`);
      if (fin.test(l)) {
        if (dentro && actual && actual.texto == null) actual.texto = dentro.join('\n');
        valla = null; dentro = null;
      } else if (dentro) dentro.push(l);
      else suelto.push(l);
      continue;
    }
    const h = /^##\s+(.+?)\s*#*\s*$/.exec(l);
    if (h && !/^###/.test(l)) { cerrar(); suelto = []; actual = { nombre: h[1].trim(), texto: null }; continue; }
    if (/^#\s/.test(l) && !actual) continue; // título del archivo
    const v = /^\s*(`{3,}|~{3,})(.*)$/.exec(l);
    if (v) {
      valla = v[1];
      // Solo el primer bloque, y solo si no hay texto suelto antes, es el contenido del snippet.
      if (actual && actual.texto == null && !suelto.some((x) => x.trim())) dentro = [];
      else suelto.push(l);
      continue;
    }
    if (actual && actual.texto == null) suelto.push(l);
  }
  if (valla && dentro && actual && actual.texto == null) actual.texto = dentro.join('\n'); // bloque sin cerrar
  cerrar();
  return out.filter((s) => s.nombre);
}

function recortarVacias(l) {
  let a = 0, b = l.length;
  while (a < b && !l[a].trim()) a++;
  while (b > a && !l[b - 1].trim()) b--;
  return l.slice(a, b);
}

// «{{date}}» se sustituye por la fecha de hoy (AAAA-MM-DD, hora local) al insertar el snippet.
export function expandirSnippet(texto, fecha = new Date()) {
  const dos = (n) => String(n).padStart(2, '0');
  const hoy = `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
  return String(texto ?? '').replaceAll('{{date}}', hoy);
}

export function escribirSnippets(lista) {
  const partes = ['# Snippets', ''];
  for (const s of lista) {
    const texto = String(s.texto ?? '');
    const mayor = Math.max(2, ...(texto.match(/`{3,}/g) || []).map((x) => x.length));
    const valla = '`'.repeat(mayor + 1);
    partes.push(`## ${String(s.nombre).replace(/\n/g, ' ').trim() || 'Sin nombre'}`, '', valla, texto, valla, '');
  }
  return `${partes.join('\n').replace(/\n+$/, '')}\n`;
}

// ---------- Personas ----------

export const CAMPOS_PERSONA = ['Nombre', 'Centro', 'Cargo', 'Correo', 'Teléfono', 'Notas'];

// Celdas de una fila de tabla: respeta «\|» y el código en línea.
function celdas(linea) {
  let t = linea.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  const out = [];
  let cur = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '\\' && t[i + 1] === '|') { cur += '|'; i++; continue; }
    if (c === '|') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim().replace(/<br\s*\/?>/gi, '\n'));
}

const esSeparador = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

// { campos: [...], filas: [[...]], antes, despues }. Lee la primera tabla del archivo; el resto del texto se conserva.
export function leerPersonas(texto) {
  const lineas = String(texto || '').split(/\r?\n/);
  for (let i = 0; i + 1 < lineas.length; i++) {
    if (!/\|/.test(lineas[i]) || !esSeparador(lineas[i + 1])) continue;
    const campos = celdas(lineas[i]).map((c, k) => c || `Campo ${k + 1}`);
    const filas = [];
    let j = i + 2;
    for (; j < lineas.length && /\|/.test(lineas[j]) && lineas[j].trim(); j++) {
      const f = celdas(lineas[j]);
      while (f.length < campos.length) f.push('');
      filas.push(f.slice(0, campos.length));
    }
    return { campos, filas: filas.filter((f) => f.some((c) => c.trim())), antes: lineas.slice(0, i).join('\n').replace(/\s+$/, ''), despues: lineas.slice(j).join('\n').trim() };
  }
  return { campos: [...CAMPOS_PERSONA], filas: [], antes: '# Personas', despues: '' };
}

const celda = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim();

// Personas en CSV (p. ej. la exportación de contactos): la primera fila son los nombres de las columnas. Se conservan
// todas las columnas y filas tal cual; al escribir, la app solo cambia las celdas que se editan.
export const ARCHIVO_PERSONAS_CSV = 'personas.csv';

// Filas de un CSV: respeta comillas, «""» dentro de comillas, saltos de línea dentro de comillas y CRLF/LF.
export function parsearCsv(texto) {
  const t = String(texto || '');
  const filas = [];
  let fila = [], campo = '', entre = false;
  for (let i = 0; i < t.length;) {
    const c = t[i];
    if (entre) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i += 2; } else { entre = false; i++; } continue; }
      campo += c; i++; continue;
    }
    if (c === '"') { entre = true; i++; continue; }
    if (c === ',') { fila.push(campo); campo = ''; i++; continue; }
    if (c === '\r' || c === '\n') {
      fila.push(campo); filas.push(fila); fila = []; campo = '';
      i += c === '\r' && t[i + 1] === '\n' ? 2 : 1; continue;
    }
    campo += c; i++;
  }
  if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

const celdaCsv = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

// { campos, filas, formato: 'csv', bom, eol }. Si una fila tiene más celdas que la cabecera, se añaden columnas «Campo N».
export function leerPersonasCsv(texto) {
  const t = String(texto || '');
  const bom = t.startsWith('\uFEFF');
  const cuerpo = bom ? t.slice(1) : t;
  const eol = cuerpo.includes('\r\n') ? '\r\n' : '\n';
  const todas = parsearCsv(cuerpo).filter((f, k) => k === 0 || f.some((c) => c.trim()));
  const campos = (todas[0] || []).map((c, k) => c || `Campo ${k + 1}`);
  const ancho = Math.max(campos.length, ...todas.slice(1).map((f) => f.length));
  while (campos.length < ancho) campos.push(`Campo ${campos.length + 1}`);
  const filas = todas.slice(1).map((f) => { const r = f.slice(); while (r.length < ancho) r.push(''); return r; });
  return { campos: campos.length ? campos : [...CAMPOS_PERSONA], filas, antes: '', despues: '', formato: 'csv', bom, eol };
}

function escribirCsvPersonas({ campos, filas, bom = false, eol = '\r\n' }) {
  const fila = (f) => campos.map((_, k) => celdaCsv(f[k])).join(',');
  return `${bom ? '\uFEFF' : ''}${[fila(campos), ...filas.map(fila)].join(eol)}${eol}`;
}

export function escribirPersonas(tabla) {
  if (tabla.formato === 'csv') return escribirCsvPersonas(tabla);
  const { campos, filas, antes = '# Personas', despues = '' } = tabla;
  const ancho = campos.map((c, k) => Math.max(3, celda(c).length, ...filas.map((f) => celda(f[k]).length)));
  const fila = (f) => `| ${campos.map((_, k) => celda(f[k]).padEnd(ancho[k])).join(' | ')} |`;
  const md = [fila(campos), `| ${ancho.map((n) => '-'.repeat(n)).join(' | ')} |`, ...filas.map(fila)].join('\n');
  const a = String(antes || '').replace(/\n*$/, '');
  const d = String(despues || '').replace(/^\n*/, '');
  return `${a ? `${a}\n\n` : ''}${md}\n${d ? `\n${d}` : ''}`.replace(/\n*$/, '\n');
}

// Qué columna es cada cosa, por el nombre del campo.
export function columnasPersona(campos) {
  const busca = (re) => campos.findIndex((c) => re.test(sinTildes(c)));
  const nombre = busca(/^nombre/);
  return {
    nombre: nombre >= 0 ? nombre : 0,
    centro: busca(/centro|organiza|empresa|instituci|colegio/),
    cargo: busca(/cargo|puesto|funcion/),
    correo: busca(/correo|e-?mail|mail/),
    telefono: busca(/tel[eé]?fono|movil|tlf|telf|^tel/),
    insertar: busca(/insertar|escribir como|alias/),
  };
}

export const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Personas para el «@»: [{ nombre, insertar, detalle }]. Si dos tienen el mismo nombre, se escribe con su centro
// («María García (CEIP Los Rosales)») salvo que la fila diga otra cosa en «Insertar como».
export function personasParaArroba({ campos, filas }) {
  const col = columnasPersona(campos);
  const nombre = (f) => String(f[col.nombre] || '').trim();
  const cuenta = new Map();
  for (const f of filas) { const n = sinTildes(nombre(f)); if (n) cuenta.set(n, (cuenta.get(n) || 0) + 1); }
  const out = [];
  for (const [fila, f] of filas.entries()) {
    const n = nombre(f);
    if (!n) continue;
    const centro = col.centro >= 0 ? String(f[col.centro] || '').trim() : '';
    const cargo = col.cargo >= 0 ? String(f[col.cargo] || '').trim() : '';
    const propio = col.insertar >= 0 ? String(f[col.insertar] || '').trim() : '';
    let insertar = propio || n;
    if (!propio && cuenta.get(sinTildes(n)) > 1) {
      const extra = centro || cargo;
      if (extra) insertar = `${n} (${extra})`;
    }
    out.push({ nombre: n, insertar, detalle: [cargo, centro].filter(Boolean).join(' · '), fila });
  }
  return out;
}

// ---------- Ajustes ----------

export function leerAjustes(texto) {
  if (!String(texto || '').trim()) return {};
  const o = JSON.parse(texto);
  const a = o && typeof o === 'object' ? (o.ajustes && typeof o.ajustes === 'object' ? o.ajustes : o) : {};
  return a;
}

export function escribirAjustes(ajustes) {
  const ordenado = Object.fromEntries(Object.keys(ajustes).sort().map((k) => [k, ajustes[k]]));
  return `${JSON.stringify({ ajustes: ordenado }, null, 2)}\n`;
}
