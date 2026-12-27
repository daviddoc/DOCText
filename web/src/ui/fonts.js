import { settings } from '../core/settings.js';
// Fuentes incluidas dentro del propio archivo (funcionan sin instalar nada, también en el móvil).
// Solo woff2 y solo el juego «latin» (incluye acentos, ñ, ¿ y ¡): así el archivo pesa lo mínimo.
import f0_400 from '@fontsource/dejavu-mono/files/dejavu-mono-latin-400-normal.woff2';
import f0_700 from '@fontsource/dejavu-mono/files/dejavu-mono-latin-700-normal.woff2';
import f1_400 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2';
import f1_700 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2';
import f2_400 from '@fontsource/fira-code/files/fira-code-latin-400-normal.woff2';
import f2_700 from '@fontsource/fira-code/files/fira-code-latin-700-normal.woff2';
import f3_400 from '@fontsource/source-code-pro/files/source-code-pro-latin-400-normal.woff2';
import f3_700 from '@fontsource/source-code-pro/files/source-code-pro-latin-700-normal.woff2';
import f4_400 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2';
import f4_700 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-700-normal.woff2';
import f5_400 from '@fontsource/inter/files/inter-latin-400-normal.woff2';
import f5_700 from '@fontsource/inter/files/inter-latin-700-normal.woff2';
import f6_400 from '@fontsource/lora/files/lora-latin-400-normal.woff2';
import f6_700 from '@fontsource/lora/files/lora-latin-700-normal.woff2';
const CARAS = [
  ['DejaVu Sans Mono', 400, f0_400],
  ['DejaVu Sans Mono', 700, f0_700],
  ['JetBrains Mono', 400, f1_400],
  ['JetBrains Mono', 700, f1_700],
  ['Fira Code', 400, f2_400],
  ['Fira Code', 700, f2_700],
  ['Source Code Pro', 400, f3_400],
  ['Source Code Pro', 700, f3_700],
  ['IBM Plex Mono', 400, f4_400],
  ['IBM Plex Mono', 700, f4_700],
  ['Inter', 400, f5_400],
  ['Inter', 700, f5_700],
  ['Lora', 400, f6_400],
  ['Lora', 700, f6_700],
];
const estilo = document.createElement('style');
estilo.textContent = CARAS.map(([n, w, u]) => `@font-face{font-family:"${n}";font-weight:${w};font-style:normal;font-display:swap;src:url(${u}) format("woff2")}`).join('');
document.head.appendChild(estilo);

// [id, nombre, familia CSS]
export const FUENTES = [
  ['sistema', 'Sistema (sans-serif)', 'var(--font-ui)'],
  ['dejavu', 'DejaVu Sans Mono', '"DejaVu Sans Mono", monospace'],
  ['jetbrains', 'JetBrains Mono', '"JetBrains Mono", monospace'],
  ['fira', 'Fira Code', '"Fira Code", monospace'],
  ['source', 'Source Code Pro', '"Source Code Pro", monospace'],
  ['plex', 'IBM Plex Mono', '"IBM Plex Mono", monospace'],
  ['inter', 'Inter', 'Inter, sans-serif'],
  ['lora', 'Lora (con serifa)', 'Lora, Georgia, serif'],
  ['serif', 'Sistema (con serifa)', 'Georgia, "Times New Roman", serif'],
  ['mono', 'Sistema (monoespaciada)', 'var(--font-mono)'],
];
export const TAMANO_MIN = 10, TAMANO_MAX = 32, TAMANO_DEFECTO = 14;

const comillas = (n) => `"${n.replace(/["\\]/g, '')}"`;

// Aplica la fuente y el tamaño elegidos. `fuenteEditor` es el id de la lista o, si no coincide,
// el nombre de una fuente instalada en el equipo (se usa tal cual, con la del sistema de respaldo).
export function aplicarFuente() {
  const id = settings.get('fuenteEditor', 'sistema');
  const tamano = Math.min(TAMANO_MAX, Math.max(TAMANO_MIN, Number(settings.get('tamanoEditor', TAMANO_DEFECTO)) || TAMANO_DEFECTO));
  const def = FUENTES.find((f) => f[0] === id);
  const familia = def ? def[2] : `${comillas(id)}, var(--font-ui)`;
  const raiz = document.documentElement.style;
  raiz.setProperty('--font-text', familia);
  raiz.setProperty('--editor-size', `${tamano}px`);
}
