import { Emitter } from './events.js';
import { settings } from './settings.js';

// Registro de comandos: los usan la paleta (Ctrl+P), los atajos, los ajustes y, más adelante, los plugins.
// Un comando: { id, name, run, hotkeys: ['Mod+Alt+N'], when?: () => bool }
// Formato de atajo: "Mod+Alt+Shift+N" (Mod = Ctrl, o Cmd en Mac). Las letras y números se
// comparan por tecla física, así Ctrl+Alt (AltGr) funciona igual en teclado español.
// Eventos: 'hotkeys-change'
export class Commands extends Emitter {
  constructor() {
    super();
    this.map = new Map();
    this.overrides = settings.get('atajos', {}); // { idComando: ['Mod+K', ...] }
  }

  add(cmd) {
    this.map.set(cmd.id, { ...cmd, defaults: cmd.hotkeys || [] });
    return () => this.map.delete(cmd.id);
  }

  all() { return [...this.map.values()]; }

  get(id) { return this.map.get(id); }

  hotkeys(id) { return this.overrides[id] ?? this.map.get(id)?.defaults ?? []; }

  isCustom(id) { return id in this.overrides; }

  setHotkeys(id, lista) {
    const def = this.map.get(id)?.defaults || [];
    if (lista.length === def.length && lista.every((h, i) => h === def[i])) delete this.overrides[id];
    else this.overrides[id] = lista;
    settings.set('atajos', this.overrides);
    this.emit('hotkeys-change');
  }

  resetHotkeys(id) { delete this.overrides[id]; settings.set('atajos', this.overrides); this.emit('hotkeys-change'); }

  resetAll() { this.overrides = {}; settings.set('atajos', undefined); this.emit('hotkeys-change'); }

  // Comandos que ya usan esa combinación (para avisar de conflictos).
  usersOf(atajo, excepto) {
    return this.all().filter((c) => c.id !== excepto && this.hotkeys(c.id).includes(atajo));
  }

  run(id) {
    const cmd = this.map.get(id);
    if (!cmd) return false;
    Promise.resolve(cmd.run()).catch((err) => console.error(`[folio] comando ${id}`, err));
    return true;
  }

  match(e) {
    const pulsado = eventToHotkey(e);
    if (!pulsado) return null;
    for (const cmd of this.map.values()) {
      if (this.hotkeys(cmd.id).includes(pulsado) && (!cmd.when || cmd.when())) return cmd;
    }
    return null;
  }
}

const SOLO_MODIFICADORES = ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'OS', 'Dead', 'Unidentified'];

// Convierte una pulsación en texto de atajo: "Mod+Alt+N". Devuelve null si solo hay modificadores.
export function eventToHotkey(e) {
  // Al elegir una sugerencia de una lista (datalist) o un autocompletado, el navegador lanza un «keydown» sin tecla.
  if (typeof e.key !== 'string' || !e.key) return null;
  if (SOLO_MODIFICADORES.includes(e.key)) return null;
  let tecla;
  if (/^Key[A-Z]$/.test(e.code)) tecla = e.code.slice(3);
  else if (/^Digit[0-9]$/.test(e.code)) tecla = e.code.slice(5);
  else if (/^Numpad[0-9]$/.test(e.code)) tecla = e.code.slice(6);
  else if (e.key === ' ') tecla = 'Space';
  else if (e.code === 'Period') tecla = '.'; // con Ctrl+Alt algunos teclados (AltGr) cambian la tecla
  else if (e.key === '+') tecla = 'Plus';
  else if (e.key.length === 1) tecla = e.key.toUpperCase();
  else tecla = e.key;
  const partes = [];
  if (e.ctrlKey || e.metaKey) partes.push('Mod');
  if (e.altKey) partes.push('Alt');
  if (e.shiftKey && tecla.length > 1) partes.push('Shift');
  else if (e.shiftKey && /^[A-Z0-9]$/.test(tecla)) partes.push('Shift');
  partes.push(tecla);
  return partes.join('+');
}

// Un atajo válido lleva Ctrl o Alt, o es una tecla de función (F1–F12).
export const isValidHotkey = (h) => /^(Mod|Alt)\+/.test(h) || /(^|\+)F([1-9]|1[0-2])$/.test(h);

// Combinaciones que el navegador no deja capturar (sí funcionarán en la app de escritorio).
const RESERVADAS = ['Mod+N', 'Mod+W', 'Mod+T', 'Mod+Tab', 'Mod+Shift+Tab', 'Mod+Shift+N', 'Mod+Shift+T', 'Mod+Shift+W', 'Mod+Q'];
export const isBrowserReserved = (h) => RESERVADAS.includes(h);

const NOMBRES = { ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Space: 'Espacio', Plus: '+', Enter: 'Intro', Escape: 'Esc', Backspace: 'Retroceso', Delete: 'Supr', PageUp: 'RePág', PageDown: 'AvPág' };
export const showHotkey = (h) => h ? h.split('+').map((p) => (p === 'Mod' ? 'Ctrl' : NOMBRES[p] || p)).join('+') : '';
