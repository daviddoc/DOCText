import { settings } from '../core/settings.js';
import { basename, dirname, tipoAdjunto } from '../core/paths.js';
import { notice } from './dialog.js';

// Minirreproductor de audio: una barra fija abajo que sigue sonando aunque se cambie de nota.
//  · Pinchar un audio (mp3, m4a, ogg…) en el explorador lo reproduce aquí; «Abrir en una pestaña» sigue disponible.
//  · Velocidad (0,5× a 3×), saltos atrás y adelante, barra de avance, volumen.
//  · Lista: los audios de la misma carpeta, por nombre. Siguiente automático y repetir (uno o todos).
//  · Recuerda por dónde ibas en cada archivo (en este dispositivo).
//  · Teclado con el foco en la barra: espacio o K (reproducir/pausa), ← → (5 s), J/L (saltos), < > (velocidad).

const VELOCIDADES = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const CLAVE_POS = 'markdocs:audio-posiciones';
const ICON = {
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  pausa: '<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>',
  ant: '<path d="M6 5v14"/><path d="M19 5 9 12l10 7z" fill="currentColor"/>',
  sig: '<path d="M18 5v14"/><path d="m5 5 10 7-10 7z" fill="currentColor"/>',
  atras: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><polyline points="4 4 4 8 8 8"/>',
  adelante: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><polyline points="20 4 20 8 16 8"/>',
  auto: '<path d="M4 7h12"/><path d="M4 12h9"/><path d="M4 17h6"/><path d="M15 14v6l5-3z" fill="currentColor"/>',
  repetir: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1" fill="currentColor"/><circle cx="3.5" cy="12" r="1" fill="currentColor"/><circle cx="3.5" cy="18" r="1" fill="currentColor"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  volumen: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const tiempo = (s) => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
const natural = (a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' });

export class Reproductor {
  constructor(app) {
    this.app = app;
    this.path = null;
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.el = document.createElement('div');
    this.el.id = 'reproductor';
    this.el.hidden = true;
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', 'Reproductor de audio');
    this.el.tabIndex = -1;
    document.querySelector('#status')?.before(this.el);
    this.pintar();
    this.enlazar();
  }

  get velocidad() { return Number(settings.get('audioVelocidad', 1)) || 1; }
  get saltoAtras() { return Number(settings.get('audioSaltoAtras', 10)) || 10; }
  get saltoAdelante() { return Number(settings.get('audioSaltoAdelante', 30)) || 30; }
  get auto() { return settings.get('audioSiguiente', true) !== false; }
  get repetir() { return settings.get('audioRepetir', 'no'); } // 'no' | 'uno' | 'todos'
  get abierto() { return !!this.path; }

  // Audios de la carpeta del que suena, por nombre.
  lista() {
    const v = this.app.vault;
    if (!v || !this.path) return this.path ? [this.path] : [];
    const d = dirname(this.path);
    return v.attachments.filter((a) => dirname(a) === d && tipoAdjunto(a) === 'audio').sort((a, b) => natural(basename(a), basename(b)));
  }

  posiciones() { try { return JSON.parse(localStorage.getItem(CLAVE_POS)) || {}; } catch { return {}; } }
  clave(p) { return `${this.app.vault?.name || ''}:${p}`; }
  guardarPosicion() {
    if (!this.path || !Number.isFinite(this.audio.duration)) return;
    const pos = this.posiciones();
    const t = this.audio.currentTime;
    if (t < 3 || t > this.audio.duration - 3) delete pos[this.clave(this.path)];
    else pos[this.clave(this.path)] = Math.round(t);
    const claves = Object.keys(pos);
    if (claves.length > 300) for (const k of claves.slice(0, claves.length - 300)) delete pos[k];
    try { localStorage.setItem(CLAVE_POS, JSON.stringify(pos)); } catch { /* */ }
  }

  async reproducir(path, { empezar = true, desdeCero = false } = {}) {
    if (!this.app.vault || !path) return;
    if (this.path === path && this.audio.src) { if (empezar) this.audio.play().catch(() => {}); this.mostrar(); return; }
    this.guardarPosicion();
    this.path = path;
    this.mostrar();
    this.pintarInfo();
    let url;
    try { url = await this.app.vault.attachmentUrl(path); }
    catch (err) { notice(`No se pudo abrir «${basename(path)}»: ${err.message}`, 5000); return; }
    if (this.path !== path) return; // mientras tanto se eligió otro
    this.audio.src = url;
    this.audio.playbackRate = this.velocidad;
    this.audio.defaultPlaybackRate = this.velocidad;
    const previa = desdeCero ? 0 : this.posiciones()[this.clave(path)] || 0;
    const alListo = () => {
      if (previa && previa < this.audio.duration - 3) this.audio.currentTime = previa;
      if (empezar) this.audio.play().catch((err) => { if (err?.name !== 'AbortError') notice(`No se puede reproducir «${basename(path)}» aquí (${err?.name === 'NotSupportedError' ? 'formato no admitido' : err?.message || err})`, 6000); });
    };
    this.audio.addEventListener('loadedmetadata', alListo, { once: true });
    this.audio.load();
    this.sesionMedios();
  }

  alternar() { if (!this.path) return; if (this.audio.paused) this.audio.play().catch(() => {}); else this.audio.pause(); }
  saltar(s) { if (!this.path) return; this.audio.currentTime = Math.max(0, Math.min((this.audio.duration || 0) - 0.2, this.audio.currentTime + s)); this.pintarTiempo(); }
  cambiarVelocidad(paso) {
    const v = this.velocidad;
    let i = VELOCIDADES.findIndex((x) => x >= v - 0.001);
    if (i < 0) i = VELOCIDADES.length - 1;
    this.ponerVelocidad(VELOCIDADES[Math.max(0, Math.min(VELOCIDADES.length - 1, VELOCIDADES[i] === v ? i + paso : paso > 0 ? i : i - 1))]);
  }
  ponerVelocidad(v) {
    v = Math.max(0.25, Math.min(4, Math.round(v * 100) / 100));
    settings.set('audioVelocidad', v);
    this.audio.playbackRate = v;
    this.audio.defaultPlaybackRate = v;
    this.pintarInfo();
  }
  otro(paso) {
    const l = this.lista();
    const i = l.indexOf(this.path);
    if (i < 0 || !l.length) return false;
    let j = i + paso;
    if (j >= l.length || j < 0) { if (this.repetir !== 'todos') return false; j = (j + l.length) % l.length; }
    this.reproducir(l[j], { desdeCero: true });
    return true;
  }
  siguiente() { if (!this.otro(1)) notice('Es el último audio de la carpeta'); }
  anterior() { if (this.audio.currentTime > 4) { this.audio.currentTime = 0; return; } if (!this.otro(-1)) this.audio.currentTime = 0; }
  cerrar() {
    this.guardarPosicion();
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.path = null;
    this.el.hidden = true;
    document.body.classList.remove('con-reproductor');
    if (navigator.mediaSession) navigator.mediaSession.metadata = null;
  }
  mostrar() { this.el.hidden = false; document.body.classList.add('con-reproductor'); }

  // Teclas de medios del sistema (auriculares, teclado) en el ordenador.
  sesionMedios() {
    const ms = navigator.mediaSession;
    if (!ms || !window.MediaMetadata) return;
    ms.metadata = new MediaMetadata({ title: basename(this.path).replace(/\.[^.]+$/, ''), artist: dirname(this.path) || this.app.vault?.name || '', album: 'DOCText' });
    const h = { play: () => this.audio.play(), pause: () => this.audio.pause(), previoustrack: () => this.anterior(), nexttrack: () => this.siguiente(), seekbackward: () => this.saltar(-this.saltoAtras), seekforward: () => this.saltar(this.saltoAdelante) };
    for (const [k, f] of Object.entries(h)) { try { ms.setActionHandler(k, f); } catch { /* no admitido */ } }
  }

  // ---------- Interfaz ----------
  pintar() {
    this.el.innerHTML = `
      <div class="rep-fila">
        <button class="rep-b" data-a="ant" title="Anterior (o al principio)" aria-label="Anterior">${svg('ant')}</button>
        <button class="rep-b rep-salto" data-a="atras" title="Atrás" aria-label="Atrás">${svg('atras')}<span class="rep-n"></span></button>
        <button class="rep-b rep-play" data-a="play" title="Reproducir o pausar (espacio)" aria-label="Reproducir">${svg('play')}</button>
        <button class="rep-b rep-salto" data-a="adelante" title="Adelante" aria-label="Adelante">${svg('adelante')}<span class="rep-n"></span></button>
        <button class="rep-b" data-a="sig" title="Siguiente" aria-label="Siguiente">${svg('sig')}</button>
        <div class="rep-centro">
          <div class="rep-titulo"><span class="rep-nombre"></span><span class="rep-tiempo"></span></div>
          <input class="rep-barra" type="range" min="0" max="1000" value="0" step="1" aria-label="Posición">
        </div>
        <button class="rep-vel" data-a="vel" title="Velocidad (< >)" aria-label="Velocidad"></button>
        <button class="rep-b rep-t" data-a="auto" title="Pasar solo al siguiente audio de la carpeta" aria-label="Siguiente automático">${svg('auto')}</button>
        <button class="rep-b rep-t" data-a="repetir" title="Repetir" aria-label="Repetir">${svg('repetir')}<span class="rep-uno">1</span></button>
        <button class="rep-b" data-a="mas" title="Lista, volumen y ajustes" aria-label="Más" aria-expanded="false">${svg('lista')}</button>
        <button class="rep-b" data-a="cerrar" title="Cerrar el reproductor" aria-label="Cerrar">${svg('cerrar')}</button>
      </div>
      <div class="rep-mas" hidden></div>`;
    this.pintarInfo();
  }

  pintarInfo() {
    const q = (s) => this.el.querySelector(s);
    q('.rep-nombre').textContent = this.path ? basename(this.path).replace(/\.[^.]+$/, '') : '';
    q('.rep-nombre').title = this.path || '';
    q('.rep-vel').textContent = `${String(this.velocidad).replace('.', ',')}×`;
    const [na, nd] = this.el.querySelectorAll('.rep-n');
    na.textContent = this.saltoAtras; nd.textContent = this.saltoAdelante;
    q('[data-a="atras"]').title = `Atrás ${this.saltoAtras} s (J)`;
    q('[data-a="adelante"]').title = `Adelante ${this.saltoAdelante} s (L)`;
    q('[data-a="auto"]').classList.toggle('on', this.auto);
    q('[data-a="auto"]').setAttribute('aria-pressed', this.auto);
    const r = this.repetir;
    const rep = q('[data-a="repetir"]');
    rep.classList.toggle('on', r !== 'no');
    rep.classList.toggle('uno', r === 'uno');
    rep.title = { no: 'Repetir: no', uno: 'Repetir este audio', todos: 'Repetir la carpeta' }[r];
    const play = q('.rep-play');
    play.innerHTML = svg(this.audio.paused ? 'play' : 'pausa');
    play.setAttribute('aria-label', this.audio.paused ? 'Reproducir' : 'Pausar');
    this.pintarTiempo();
    if (!q('.rep-mas').hidden) this.pintarMas();
  }

  pintarTiempo() {
    const a = this.audio;
    const d = Number.isFinite(a.duration) ? a.duration : 0;
    this.el.querySelector('.rep-tiempo').textContent = `${tiempo(a.currentTime)} / ${tiempo(d)}${this.velocidad !== 1 && d ? ` · quedan ${tiempo((d - a.currentTime) / this.velocidad)}` : ''}`;
    const barra = this.el.querySelector('.rep-barra');
    if (!this.arrastrando) barra.value = d ? Math.round((a.currentTime / d) * 1000) : 0;
    barra.style.setProperty('--p', `${barra.value / 10}%`);
  }

  pintarMas() {
    const caja = this.el.querySelector('.rep-mas');
    const l = this.lista();
    const pos = this.posiciones();
    const opciones = (vals, sel) => vals.map((v) => `<option value="${v}"${Number(sel) === v ? ' selected' : ''}>${v} s</option>`).join('');
    caja.innerHTML = `
      <div class="rep-ajustes">
        <label>${svg('volumen')}<input class="rep-vol" type="range" min="0" max="1" step="0.05" value="${this.audio.volume}" aria-label="Volumen"></label>
        <label>Velocidad <input class="rep-vel-r" type="range" min="0.5" max="3" step="0.05" value="${this.velocidad}" aria-label="Velocidad"><span>${String(this.velocidad).replace('.', ',')}×</span></label>
        <label>Atrás <select data-k="audioSaltoAtras">${opciones([5, 10, 15, 30], this.saltoAtras)}</select></label>
        <label>Adelante <select data-k="audioSaltoAdelante">${opciones([10, 15, 30, 60], this.saltoAdelante)}</select></label>
      </div>
      <div class="rep-lista" role="listbox" aria-label="Audios de la carpeta">${l.map((p) => {
        const resto = pos[this.clave(p)];
        return `<button class="rep-item${p === this.path ? ' on' : ''}" data-p="${esc(p)}" role="option" aria-selected="${p === this.path}">${esc(basename(p))}${resto && p !== this.path ? `<small>por ${tiempo(resto)}</small>` : ''}</button>`;
      }).join('')}</div>`;
  }

  enlazar() {
    const a = this.audio;
    const actualizar = () => this.pintarInfo();
    a.addEventListener('play', actualizar);
    a.addEventListener('pause', () => { this.guardarPosicion(); actualizar(); });
    a.addEventListener('timeupdate', () => {
      this.pintarTiempo();
      if (Date.now() - (this._guardado || 0) > 5000) { this._guardado = Date.now(); this.guardarPosicion(); }
    });
    a.addEventListener('durationchange', () => this.pintarTiempo());
    a.addEventListener('ratechange', () => { if (Math.abs(a.playbackRate - this.velocidad) > 0.001) a.playbackRate = this.velocidad; });
    a.addEventListener('ended', () => {
      const pos = this.posiciones(); delete pos[this.clave(this.path)]; try { localStorage.setItem(CLAVE_POS, JSON.stringify(pos)); } catch { /* */ }
      if (this.repetir === 'uno') { a.currentTime = 0; a.play().catch(() => {}); return; }
      if (this.auto && this.otro(1)) return;
      this.pintarInfo();
    });
    a.addEventListener('error', () => { if (this.path && a.getAttribute('src')) notice(`No se puede reproducir «${basename(this.path)}» (formato no admitido en este sistema)`, 6000); });

    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.p) { this.reproducir(b.dataset.p, { desdeCero: false }); return; }
      const acciones = {
        play: () => this.alternar(),
        atras: () => this.saltar(-this.saltoAtras),
        adelante: () => this.saltar(this.saltoAdelante),
        ant: () => this.anterior(),
        sig: () => this.siguiente(),
        vel: () => this.cambiarVelocidad(1),
        auto: () => { settings.set('audioSiguiente', !this.auto); this.pintarInfo(); },
        repetir: () => { settings.set('audioRepetir', { no: 'todos', todos: 'uno', uno: 'no' }[this.repetir]); this.pintarInfo(); },
        mas: () => { const c = this.el.querySelector('.rep-mas'); c.hidden = !c.hidden; b.setAttribute('aria-expanded', !c.hidden); b.classList.toggle('on', !c.hidden); if (!c.hidden) this.pintarMas(); },
        cerrar: () => this.cerrar(),
      };
      acciones[b.dataset.a]?.();
    });
    // Clic derecho en la velocidad: más lenta.
    this.el.querySelector('.rep-vel').addEventListener('contextmenu', (e) => { e.preventDefault(); this.cambiarVelocidad(-1); });
    const barra = this.el.querySelector('.rep-barra');
    barra.addEventListener('input', () => {
      this.arrastrando = true;
      const d = a.duration || 0;
      barra.style.setProperty('--p', `${barra.value / 10}%`);
      this.el.querySelector('.rep-tiempo').textContent = `${tiempo((barra.value / 1000) * d)} / ${tiempo(d)}`;
    });
    barra.addEventListener('change', () => { this.arrastrando = false; if (a.duration) a.currentTime = (barra.value / 1000) * a.duration; });
    this.el.addEventListener('input', (e) => {
      if (e.target.classList.contains('rep-vol')) { a.volume = Number(e.target.value); settings.set('audioVolumen', a.volume); }
      if (e.target.classList.contains('rep-vel-r')) this.ponerVelocidad(Number(e.target.value));
    });
    this.el.addEventListener('change', (e) => { const k = e.target.dataset?.k; if (k) { settings.set(k, Number(e.target.value)); this.pintarInfo(); } });
    a.volume = Math.max(0, Math.min(1, Number(settings.get('audioVolumen', 1))));
    this.el.addEventListener('keydown', (e) => {
      if (e.target.matches('select, input[type="range"]') && /Arrow/.test(e.key)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      const hecho = {
        ' ': () => this.alternar(), k: () => this.alternar(), K: () => this.alternar(),
        ArrowLeft: () => this.saltar(-5), ArrowRight: () => this.saltar(5),
        j: () => this.saltar(-this.saltoAtras), J: () => this.saltar(-this.saltoAtras), l: () => this.saltar(this.saltoAdelante), L: () => this.saltar(this.saltoAdelante),
        '<': () => this.cambiarVelocidad(-1), '>': () => this.cambiarVelocidad(1), ',': () => this.cambiarVelocidad(-1), '.': () => this.cambiarVelocidad(1),
        Escape: () => this.app.focusEditor?.(),
      }[k];
      if (!hecho || (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'Enter'))) return;
      e.preventDefault();
      hecho();
    });
    window.addEventListener('beforeunload', () => this.guardarPosicion());
  }
}

// Órdenes de la paleta (sin atajo por defecto: se pueden asignar en Ajustes → Atajos).
export function registrarOrdenesAudio(app, c) {
  const r = () => app.reproductor;
  const hay = () => !!r()?.abierto;
  c('audio-alternar', 'Audio: reproducir o pausar', () => r().alternar(), [], hay);
  c('audio-atras', 'Audio: saltar atrás', () => r().saltar(-r().saltoAtras), [], hay);
  c('audio-adelante', 'Audio: saltar adelante', () => r().saltar(r().saltoAdelante), [], hay);
  c('audio-mas-rapido', 'Audio: más rápido', () => r().cambiarVelocidad(1), [], hay);
  c('audio-mas-lento', 'Audio: más lento', () => r().cambiarVelocidad(-1), [], hay);
  c('audio-siguiente', 'Audio: siguiente de la carpeta', () => r().siguiente(), [], hay);
  c('audio-anterior', 'Audio: anterior de la carpeta', () => r().anterior(), [], hay);
  c('audio-cerrar', 'Audio: cerrar el reproductor', () => r().cerrar(), [], hay);
  c('audio-foco', 'Audio: ir al reproductor (teclado)', () => r().el.focus(), [], hay);
}
