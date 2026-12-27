// Emisor de eventos mínimo. Lo usan la bóveda, la app y (más adelante) los plugins.
export class Emitter {
  constructor() { this._h = new Map(); }

  on(evento, fn) {
    if (!this._h.has(evento)) this._h.set(evento, new Set());
    this._h.get(evento).add(fn);
    return () => this._h.get(evento)?.delete(fn);
  }

  emit(evento, ...args) {
    this._h.get(evento)?.forEach((fn) => {
      try { fn(...args); } catch (err) { console.error(`[folio] error en «${evento}»`, err); }
    });
  }
}
