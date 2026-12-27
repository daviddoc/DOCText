import { settings } from '../core/settings.js';

// Barra de herramientas para móvil y tablet: va pegada encima del teclado y se desplaza en horizontal.
// Cada botón ejecuta un comando de la app, así que todo lo que hace la barra también está en la paleta
// y se puede llevar a un atajo. Los botones se eligen y se ordenan en Ajustes → Barra móvil.

// Iconos: trazos SVG de 24×24 (se dibujan con el color del texto). «T:abc» = texto en lugar de dibujo.
const L = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const SANGRIA = `${L(21, 12, 11, 12)}${L(21, 6, 11, 6)}${L(21, 18, 11, 18)}`;
const HOJA = '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><polyline points="14 3 14 8 19 8"/>';
const ICONOS = {
  negrita: '<path d="M6 4h8a4 4 0 0 1 0 8H6z"/><path d="M6 12h9a4 4 0 0 1 0 8H6z"/>',
  cursiva: `${L(19, 4, 10, 4)}${L(14, 20, 5, 20)}${L(15, 4, 9, 20)}`,
  plegar: '<polyline points="7 9 12 4 17 9"/><polyline points="7 15 12 20 17 15"/>',
  resaltar: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  'menu-barra': '<path d="M7 20 17 4"/>',
  'insertar-llamada': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v4M12 14h.01"/>',
  'insertar-adjunto': '<path d="m21.4 11.6-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/>',
  tachado: `<path d="M16 5H9.5a3.5 3.5 0 0 0-1 6.8"/><path d="M14.5 13a3.5 3.5 0 0 1-1 6.8H7"/>${L(3, 12, 21, 12)}`,
  codigo: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  'insertar-wikilink': '<path d="M9 4H5v16h4"/><path d="M15 4h4v16h-4"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  'insertar-enlace': '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  'insertar-etiqueta': `${L(4, 9, 20, 9)}${L(4, 15, 20, 15)}${L(10, 3, 8, 21)}${L(16, 3, 14, 21)}`,
  casilla: '<rect x="3" y="3" width="18" height="18" rx="3.5"/><polyline points="8 12.5 11 15.5 16.5 9"/>',
  'lista-vinetas': `${L(9, 6, 21, 6)}${L(9, 12, 21, 12)}${L(9, 18, 21, 18)}<circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/>`,
  'lista-numerada': `${L(10, 6, 21, 6)}${L(10, 12, 21, 12)}${L(10, 18, 21, 18)}<path d="M4 5l1.5-1v6"/><path d="M3.5 13.5a1.6 1.6 0 1 1 2.8 1L3.5 18H6.5"/>`,
  cita: `${L(4, 4, 4, 20)}${L(9, 8, 20, 8)}${L(9, 13, 18, 13)}${L(9, 18, 15, 18)}`,
  'encabezado-1': 'T:H1', 'encabezado-2': 'T:H2', 'encabezado-3': 'T:H3',
  sangrar: `<polyline points="3 8 7 12 3 16"/>${SANGRIA}`,
  desangrar: `<polyline points="7 8 3 12 7 16"/>${SANGRIA}`,
  deshacer: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  rehacer: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  'cursor-izq': '<polyline points="15 5 8 12 15 19"/>',
  'cursor-der': '<polyline points="9 5 16 12 9 19"/>',
  'seleccionar-linea': `<rect x="2" y="9" width="20" height="6" rx="1.5" fill="currentColor" fill-opacity=".3"/>${L(4, 4, 20, 4)}${L(4, 20, 20, 20)}`,
  'mover-linea-arriba': `<polyline points="6 10 12 4 18 10"/>${L(12, 4, 12, 16)}${L(6, 20, 18, 20)}`,
  'mover-linea-abajo': `<polyline points="6 14 12 20 18 14"/>${L(12, 20, 12, 8)}${L(6, 4, 18, 4)}`,
  'duplicar-linea': '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  'borrar-linea': '<polyline points="3 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>' + L(10, 11, 10, 17) + L(14, 11, 14, 17),
  'cursor-abajo': '<path d="M8 3h6M11 3v7M8 10h6"/><path d="M8 14h6M11 14v7M8 21h6"/><path d="M18 8v8M15 12h6"/>',
  'a-mayusculas': 'T:AA', 'a-minusculas': 'T:aa', 'a-oracion': 'T:Aa', 'a-camel': 'T:aA',
  'insertar-tabla': `<rect x="3" y="3" width="18" height="18" rx="2"/>${L(3, 9, 21, 9)}${L(3, 15, 21, 15)}${L(9, 3, 9, 21)}${L(15, 3, 15, 21)}`,
  'copiar-a-notas': `${HOJA}${L(12, 12, 12, 18)}${L(9, 15, 15, 15)}`,
  'mover-a-notas': `${HOJA}${L(8.5, 15, 15.5, 15)}<polyline points="13 12 16 15 13 18"/>`,
  'seleccionar-seccion': `<path d="M4 5h4"/><path d="M4 5v0"/>${L(4, 3, 4, 7)}<rect x="9" y="10" width="12" height="11" rx="2" fill="currentColor" fill-opacity=".25"/>${L(11, 14, 19, 14)}${L(11, 17, 17, 17)}${L(4, 12, 4, 21)}`,
  'cortar-seccion': `<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/>${L(20, 4, 8.1, 15.9)}${L(14.5, 14.5, 20, 20)}${L(8.1, 8.1, 12, 12)}`,
  'copiar-seccion': '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>' + L(12, 14, 18, 14) + L(12, 17, 16, 17),
  'buscar-en-nota': '<circle cx="11" cy="11" r="7"/>' + L(21, 21, 16.2, 16.2),
  'ajuste-linea': `${L(3, 6, 21, 6)}<path d="M3 12h15a3 3 0 0 1 0 6h-4"/><polyline points="16 15.5 13.5 18 16 20.5"/>${L(3, 18, 8, 18)}`,
  'numeros-linea': `${L(9, 3, 9, 21)}${L(13, 7, 21, 7)}${L(13, 12, 21, 12)}${L(13, 17, 21, 17)}<text x="1.5" y="9" font-size="6.5" font-weight="700" fill="currentColor" stroke="none">1</text><text x="1.5" y="14" font-size="6.5" font-weight="700" fill="currentColor" stroke="none">2</text><text x="1.5" y="19" font-size="6.5" font-weight="700" fill="currentColor" stroke="none">3</text>`,
  'ocultar-teclado': '<rect x="2" y="3" width="20" height="12" rx="2"/><path d="M6 7h.01M10 7h.01M14 7h.01M18 7h.01M7 11h10"/><polyline points="9 19 12 22 15 19"/>',
  emojis: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><circle cx="9" cy="10" r=".9" fill="currentColor"/><circle cx="15" cy="10" r=".9" fill="currentColor"/>',
  paleta: `<rect x="2" y="4" width="20" height="16" rx="3"/><polyline points="7 9 11 12 7 15"/>${L(13, 15.5, 17, 15.5)}`,
  'abrir-rapido': '<path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3"/><path d="M13 3l5 5v2"/><circle cx="16" cy="16" r="3.2"/>' + L(21, 21, 18.4, 18.4),
  explorador: `<rect x="3" y="3" width="18" height="18" rx="2.5"/>${L(9, 3, 9, 21)}${L(5.5, 8, 6.5, 8)}${L(5.5, 12, 6.5, 12)}`,
};

// SVG listo para insertar (el contenido es estático, no viene de ningún dato del usuario).
// Botones que añaden los plugins activos: [{ id, titulo, icono }] (icono = trazos SVG de 24×24 o un texto corto).
let extras = [];
export const todosLosBotones = () => [...BOTONES, ...extras.map((b) => [b.id, b.titulo])];

export function iconoHTML(id) {
  const extra = extras.find((b) => b.id === id);
  const d = extra ? (String(extra.icono).trim().startsWith('<') ? extra.icono : `T:${extra.icono}`) : (ICONOS[id] || '');
  const cuerpo = d.startsWith('T:')
    ? `<text x="12" y="16.8" text-anchor="middle" font-size="${d.length > 4 ? 12 : 13.5}" font-weight="700" fill="currentColor" stroke="none" font-family="var(--font-ui)">${d.slice(2)}</text>`
    : d;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${cuerpo}</svg>`;
}

// [id del comando, título]
export const BOTONES = [
  ['paleta', 'Paleta de comandos'],
  ['abrir-rapido', 'Abrir nota (archivos)'],
  ['explorador', 'Mostrar u ocultar el explorador'],
  ['negrita', 'Negrita'],
  ['cursiva', 'Cursiva'],
  ['tachado', 'Tachado'],
  ['resaltar', 'Resaltado'],
  ['plegar', 'Plegar o desplegar bloque'],
  ['menu-barra', 'Insertar bloque (menú «/»)'],
  ['insertar-llamada', 'Llamada (elegir tipo)'],
  ['insertar-adjunto', 'Adjuntar imagen o archivo'],
  ['codigo', 'Código en línea'],
  ['insertar-wikilink', 'Enlace a nota [[ ]]'],
  ['insertar-enlace', 'Insertar enlace'],
  ['insertar-etiqueta', 'Etiqueta #'],
  ['emojis', 'Emojis y símbolos'],
  ['casilla', 'Casilla de tarea'],
  ['lista-vinetas', 'Lista con viñetas'],
  ['lista-numerada', 'Lista numerada'],
  ['cita', 'Cita'],
  ['encabezado-1', 'Encabezado 1'],
  ['encabezado-2', 'Encabezado 2'],
  ['encabezado-3', 'Encabezado 3'],
  ['sangrar', 'Sangrar'],
  ['desangrar', 'Quitar sangría'],
  ['deshacer', 'Deshacer'],
  ['rehacer', 'Rehacer'],
  ['cursor-izq', 'Cursor a la izquierda'],
  ['cursor-der', 'Cursor a la derecha'],
  ['seleccionar-linea', 'Seleccionar la línea'],
  ['mover-linea-arriba', 'Mover línea arriba'],
  ['mover-linea-abajo', 'Mover línea abajo'],
  ['duplicar-linea', 'Duplicar línea'],
  ['borrar-linea', 'Borrar línea'],
  ['cursor-abajo', 'Añadir cursor abajo (multicursor)'],
  ['a-mayusculas', 'A MAYÚSCULAS'],
  ['a-minusculas', 'a minúsculas'],
  ['a-oracion', 'Tipo oración'],
  ['a-camel', 'camelCase'],
  ['insertar-tabla', 'Insertar tabla'],
  ['copiar-a-notas', 'Copiar selección a otras notas'],
  ['mover-a-notas', 'Mover selección a otras notas'],
  ['seleccionar-seccion', 'Seleccionar encabezado y contenido'],
  ['cortar-seccion', 'Cortar encabezado y contenido'],
  ['copiar-seccion', 'Copiar encabezado y contenido'],
  ['buscar-en-nota', 'Buscar en la nota'],
  ['ajuste-linea', 'Ajuste de línea'],
  ['numeros-linea', 'Números de línea'],
  ['ocultar-teclado', 'Ocultar teclado'],
];

const NOVEDADES = ['resaltar', 'menu-barra', 'emojis'];
export const POR_DEFECTO = [
  'paleta', 'abrir-rapido', 'negrita', 'cursiva', 'insertar-wikilink', 'casilla', 'lista-vinetas', 'sangrar', 'desangrar',
  'deshacer', 'rehacer', 'cursor-izq', 'cursor-der', 'seleccionar-linea', 'a-mayusculas', 'insertar-etiqueta', 'ocultar-teclado',
];

export const botonesActivos = () => {
  const ids = settings.get('barraMovilBotones', POR_DEFECTO);
  return ids.filter((id) => todosLosBotones().some((b) => b[0] === id));
};

export class MobileToolbar {
  // modo: 'auto' (pantallas táctiles o estrechas) | 'siempre' | 'nunca'
  constructor(app) {
    this.app = app;
    this.el = document.createElement('div');
    this.el.className = 'mobile-toolbar';
    this.el.setAttribute('role', 'toolbar');
    this.el.setAttribute('aria-label', 'Herramientas de edición');
    this.el.hidden = true;
    document.body.appendChild(this.el);

    // Sin quitar el foco al editor: así el teclado no se cierra al pulsar un botón.
    this.el.addEventListener('mousedown', (e) => e.preventDefault());
    this.el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') e.preventDefault(); });
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-bar]');
      if (b) { app.commands.run(b.dataset.bar); }
    });
    document.addEventListener('focusin', () => { this.actualizar(); [120, 350, 700].forEach((ms) => setTimeout(() => this.colocar(), ms)); });
    document.addEventListener('focusout', () => setTimeout(() => this.actualizar(), 80));
    const vv = window.visualViewport;
    if (vv) { vv.addEventListener('resize', () => this.colocar()); vv.addEventListener('scroll', () => this.colocar()); }
    this.aplicarTamano();
    window.addEventListener('resize', () => this.actualizar());
    this.render();
  }

  get modo() { return settings.get('barraMovil', 'auto'); }

  habilitada() {
    const m = this.modo;
    if (m === 'nunca') return false;
    if (m === 'siempre') return true;
    return matchMedia('(pointer: coarse)').matches || window.innerWidth <= 760;
  }

  // Un botón que el plugin sugiere («toolbar: true») se añade a la barra la primera vez que lo ve (no se vuelve a añadir
  // si la persona lo quita).
  sugeridos() {
    const vistos = new Set(settings.get('barraMovilVistos', []));
    const nuevos = extras.filter((b) => b.sugerido && !vistos.has(b.id));
    // Botones nuevos de DOCText: se añaden una vez, junto a «Cursiva» (la persona puede quitarlos).
    const novedades = NOVEDADES.filter((id) => !vistos.has(id));
    if (!nuevos.length && !novedades.length) return;
    const ids = [...settings.get('barraMovilBotones', POR_DEFECTO)];
    const pos = Math.min(2, ids.length);
    ids.splice(pos, 0, ...nuevos.map((b) => b.id).filter((id) => !ids.includes(id)));
    const trasCursiva = ids.indexOf('cursiva') + 1 || ids.length;
    ids.splice(trasCursiva, 0, ...novedades.filter((id) => !ids.includes(id)));
    settings.set('barraMovilBotones', ids);
    settings.set('barraMovilVistos', [...vistos, ...nuevos.map((b) => b.id), ...novedades]);
  }

  render() {
    extras = this.app.plugins?.registros('botones') ?? [];
    this.sugeridos();
    this.el.replaceChildren();
    for (const id of botonesActivos()) {
      const def = todosLosBotones().find((b) => b[0] === id);
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.bar = id;
      b.innerHTML = iconoHTML(id);
      b.title = def[1];
      b.setAttribute('aria-label', def[1]);
      this.el.appendChild(b);
    }
    this.actualizar();
  }

  actualizar() {
    const editando = !!document.activeElement?.closest?.('.cm-content') && !document.querySelector('.modal-bg');
    const ver = this.habilitada() && editando;
    this.el.hidden = !ver;
    document.body.classList.toggle('mtb-on', ver);
    this.colocar();
  }

  // Tamaño de la barra: se elige su altura y el icono, el ancho de cada botón y la separación escalan con ella.
  // «Varias filas» reparte los botones en filas para verlos todos sin desplazar.
  aplicarTamano() {
    const alto = Math.min(96, Math.max(32, Number(settings.get('barraMovilAlto', 58)) || 58));
    document.documentElement.style.setProperty('--mtb-s', String(+(alto / 58).toFixed(3)));
    this.el.classList.toggle('varias-filas', !!settings.get('barraMovilFilas', false));
    this.colocar();
  }

  // Se pega al borde inferior de la parte visible: cuando sale el teclado, queda justo encima.
  // La barra se ancla por ARRIBA, a partir del borde inferior de la zona visible (visualViewport).
  // Anclarla por abajo falla en Vivaldi/Chrome para Android: su barra inferior desplaza por su cuenta
  // los elementos con «bottom», y el teclado no siempre coincide con ese borde. La app se encoge a la
  // misma altura, así que el texto nunca queda tapado por la barra ni por el teclado.
  colocar() {
    const vv = window.visualViewport;
    const raiz = document.documentElement.style;
    const zoom = vv && vv.scale > 1.01;
    document.documentElement.style.setProperty('--vvh', `${Math.round(vv && !zoom ? vv.height : window.innerHeight)}px`);
    document.documentElement.style.setProperty('--vvt', `${Math.round(vv && !zoom ? vv.offsetTop : 0)}px`);
    const alto = vv && !zoom ? vv.height : window.innerHeight;
    const arriba = vv && !zoom ? vv.offsetTop : 0;
    const ajuste = Number(settings.get('barraMovilAjuste', 0)) || 0;
    const h = this.el.hidden ? 0 : this.el.offsetHeight;
    const borde = arriba + alto - ajuste;          // donde debe acabar la barra
    this.el.style.bottom = 'auto';
    this.el.style.top = `${Math.round(borde - h)}px`;
    if (this.habilitada()) raiz.setProperty('--app-h', `${Math.max(120, Math.round(alto - ajuste - h))}px`);
    else raiz.removeProperty('--app-h');
    this.diag = { vvH: vv ? Math.round(vv.height) : null, vvTop: vv ? Math.round(vv.offsetTop) : null, escala: vv?.scale ? +vv.scale.toFixed(2) : null, innerH: window.innerHeight, barraH: h, barraTop: Math.round(borde - h), ajuste };
  }
}
