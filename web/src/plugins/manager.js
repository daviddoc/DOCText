import { crearAPI, API_VERSION, API_MENOR } from './api.js';
import { notice, confirmBox } from '../ui/dialog.js';
import { settings } from '../core/settings.js';
import { PLUGINS_SERIE, versionMayor } from './serie.js';

// Gestor de plugins. Cada bóveda tiene los suyos en .doctext/plugins/<id>/ (manifest.json + main.js)
// y la lista de los activados en .doctext/plugins.json. Un plugin es un módulo ES:
//   export default { onload(folio) { … }, onunload() { … } }      (o una función que recibe `folio`)
// Todo lo que registra a través de `folio` se retira solo al desactivarlo.
// Los plugins de serie (serie.js) van dentro del programa y están activos salvo que se desactiven («disabled» en
// plugins.json). Sin bóveda se cargan solo los que lo permiten («sinBoveda»: true en su manifest).

const CARPETA = '.doctext/plugins';
const CONFIG = '.doctext/plugins.json';
const ID_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const BASE = { version: '0.0.0', description: '', author: '', minApi: 1 };

export class PluginManager {
  constructor(app) {
    this.app = app;
    this.instalados = [];   // [{ id, dir, manifest, error, serie?, codigo?, sustituye?, copiaVieja? }]
    this.activos = new Map(); // id → { modulo, api, url }
    this.errores = new Map(); // id → mensaje del último fallo
    this.activados = new Set();    // plugins de la bóveda activados
    this.desactivados = new Set(); // plugins de serie desactivados
    this.vault = null;
  }

  // ---------- Descubrimiento ----------
  async descubrir() {
    const vault = this.app.vault;
    this.instalados = [];
    const serie = new Map();
    for (const [id, { manifest, main }] of Object.entries(PLUGINS_SERIE)) {
      const item = { id, dir: `${CARPETA}/${id}`, manifest: null, error: null, serie: true, codigo: main };
      try { item.manifest = { ...BASE, ...JSON.parse(manifest) }; } catch (err) { item.error = `manifest.json: ${err.message}`; }
      serie.set(id, item); // los de serie van dentro del HTML: se cargan con o sin bóveda
    }
    if (vault) {
      for (const e of await vault.listDir(CARPETA)) {
        if (e.kind !== 'folder') continue;
        const dir = `${CARPETA}/${e.name}`;
        const item = { id: e.name, dir, manifest: null, error: null };
        try {
          const m = JSON.parse(await vault.readRaw(`${dir}/manifest.json`));
          if (!m.id || !ID_VALIDO.test(m.id)) throw new Error('«id» falta o no es válido (minúsculas, números y guiones)');
          if (!m.name) throw new Error('falta «name»');
          item.id = m.id;
          item.manifest = { ...BASE, ...m };
          if (Number(item.manifest.minApi) > Number(`${API_VERSION}.${API_MENOR}`)) item.error = `Necesita la API ${item.manifest.minApi}; DOCText tiene la ${API_VERSION}.${API_MENOR}.`;
        } catch (err) {
          item.error = `manifest.json: ${err.message}`;
        }
        const deSerie = serie.get(item.id);
        if (deSerie) {
          // Copia en la bóveda de un plugin de serie: solo se usa si es de una versión más nueva.
          if (!item.error && versionMayor(item.manifest.version, deSerie.manifest?.version)) {
            serie.set(item.id, { ...item, serie: true, sustituye: deSerie.manifest?.version });
          } else deSerie.copiaVieja = item.manifest?.version || '?';
          continue;
        }
        this.instalados.push(item);
      }
    }
    this.instalados.push(...serie.values());
    const nombre = (p) => p.manifest?.name || p.id;
    this.instalados.sort((a, b) => (b.serie ? 1 : 0) - (a.serie ? 1 : 0) || nombre(a).localeCompare(nombre(b), 'es'));
    return this.instalados;
  }

  // ¿Debe estar cargado? Los de serie, salvo que se hayan desactivado; los demás, solo si se activaron.
  quiere(p) { return p.serie ? !this.desactivados.has(p.id) : this.activados.has(p.id); }

  async leerConfig() {
    if (!this.app.vault) {
      this.activados = new Set();
      this.desactivados = new Set(settings.get('pluginsSerieDesactivados', []));
      return;
    }
    let c = {};
    try { c = JSON.parse(await this.app.vault.readRaw(CONFIG)); } catch { /* primera vez */ }
    this.activados = new Set(c.enabled || []);
    this.desactivados = new Set(c.disabled || []);
  }

  async guardarConfig() {
    if (!this.app.vault) { settings.set('pluginsSerieDesactivados', [...this.desactivados].sort()); return; }
    const datos = { enabled: [...this.activados].sort() };
    if (this.desactivados.size) datos.disabled = [...this.desactivados].sort();
    try { await this.app.vault.writeRaw(CONFIG, `${JSON.stringify(datos, null, 2)}\n`); }
    catch (err) { notice(`No se pudo guardar la lista de plugins: ${err.message}`, 5000); }
  }

  // ---------- Ciclo de vida ----------
  // Al abrir o cerrar una bóveda: descubre y carga los que tocan.
  async iniciar() {
    await this.detenerTodos();
    this.vault = this.app.vault;
    this.errores.clear();
    await this.descubrir();
    await this.leerConfig();
    // Por si un plugin deja la app colgada: abrir con «#sinplugins» al final de la dirección no carga ninguno.
    if (/sinplugins/i.test(location.hash + location.search)) {
      notice('Plugins sin cargar (la dirección lleva «#sinplugins»)', 5000);
      this.app.emit('plugins-change');
      return;
    }
    for (const p of this.instalados) {
      if (!this.quiere(p)) continue;
      const t0 = performance.now();
      await this.cargar(p, { silencioso: true });
      const s = (performance.now() - t0) / 1000;
      if (s > 1) console.warn(`[markdocs] el plugin «${p.id}» tardó ${s.toFixed(1)} s en arrancar`);
    }
    this.app.emit('plugins-change');
  }

  async detenerTodos() {
    for (const id of [...this.activos.keys()]) await this.descargar(id);
    this.instalados = [];
    this.activados = new Set();
    this.desactivados = new Set();
    this.vault = null;
  }

  async cargar(p, { silencioso = false } = {}) {
    if (this.activos.has(p.id)) return true;
    if (p.error) { this.errores.set(p.id, p.error); return false; }
    let url = null, api = null;
    try {
      const codigo = p.codigo ?? await this.app.vault.readRaw(`${p.dir}/main.js`);
      url = URL.createObjectURL(new Blob([`${codigo}\n//# sourceURL=folio-plugin://${p.id}/main.js`], { type: 'text/javascript' }));
      const mod = await import(/* @vite-ignore */ url);
      const exp = mod.default ?? mod;
      api = crearAPI(this.app, p);
      const instancia = typeof exp === 'function' && !exp.prototype?.onload ? { onload: exp } : typeof exp === 'function' ? new exp() : exp;
      if (typeof instancia?.onload !== 'function') throw new Error('main.js debe exportar por defecto un objeto con onload(folio) o una función');
      const fin = await instancia.onload(api);
      if (typeof fin === 'function') api._limpiar.push(fin);
      this.activos.set(p.id, { instancia, api, url });
      this.errores.delete(p.id);
      api._listo();
      return true;
    } catch (err) {
      console.error(`[folio] plugin ${p.id}`, err);
      api?._desmontar();
      if (url) URL.revokeObjectURL(url);
      this.errores.set(p.id, err?.message || String(err));
      // Se desactiva para que no vuelva a fallar en cada arranque.
      const cambia = p.serie ? !this.desactivados.has(p.id) : this.activados.has(p.id);
      if (p.serie) this.desactivados.add(p.id); else this.activados.delete(p.id);
      if (cambia) await this.guardarConfig();
      notice(`El plugin «${p.manifest?.name || p.id}» ha fallado y se ha desactivado: ${err?.message || err}`, 6000);
      if (!silencioso) this.app.emit('plugins-change');
      return false;
    }
  }

  async descargar(id) {
    const a = this.activos.get(id);
    if (!a) return;
    this.activos.delete(id);
    try { await a.instancia.onunload?.(); } catch (err) { console.error(`[folio] plugin ${id} onunload`, err); }
    a.api._desmontar();
    URL.revokeObjectURL(a.url);
  }

  // Activar o desactivar desde Ajustes. La primera vez pide confirmación (un plugin es código con acceso a las notas).
  async activar(id, on) {
    const p = this.instalados.find((x) => x.id === id);
    if (!p) return false;
    if (on) {
      if (!p.serie || p.sustituye) {
        const ok = await confirmBox(`«${p.manifest?.name || id}» podrá leer y modificar las notas de esta bóveda. Actívalo solo si confías en su origen.`, { aceptar: 'Activar' });
        if (!ok) return false;
      }
      if (!(await this.cargar(p))) return false;
      if (p.serie) this.desactivados.delete(id); else this.activados.add(id);
    } else {
      await this.descargar(id);
      if (p.serie) this.desactivados.add(id); else this.activados.delete(id);
      this.errores.delete(id);
    }
    await this.guardarConfig();
    this.app.emit('plugins-change');
    return true;
  }

  // Vuelve a leer la carpeta y recarga los activados (para desarrollar sin reiniciar).
  async recargar() {
    for (const id of [...this.activos.keys()]) await this.descargar(id);
    this.errores.clear();
    await this.descubrir();
    let n = 0;
    for (const p of this.instalados) if (this.quiere(p) && (await this.cargar(p, { silencioso: true }))) n++;
    this.app.emit('plugins-change');
    notice(`Plugins recargados: ${n} ${n === 1 ? 'activo' : 'activos'}`, 2000);
  }

  // ---------- Lo que aportan los plugins activos a la app ----------
  registros(tipo) { return [...this.activos.values()].flatMap((a) => a.api._reg[tipo] || []); }
  extensiones() { return this.registros('extensiones').map((r) => r.ext); }
}
