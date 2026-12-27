// Distribución de paneles: un árbol de divisiones (filas o columnas) con grupos de pestañas en las hojas.
//   hoja:    { type: 'group', group }
//   división:{ type: 'split', dir: 'row' | 'col', children: [nodos], sizes: [fracciones que suman 1] }
// El elemento DOM de cada grupo (group.el) se conserva al redibujar: su editor no se pierde.
export class Layout {
  constructor(rootEl, { onChange } = {}) {
    this.rootEl = rootEl;
    this.root = null;
    this.onChange = onChange;
  }

  setRoot(nodo) { this.root = nodo; this.render(); }

  leaves(nodo = this.root, out = []) {
    if (!nodo) return out;
    if (nodo.type === 'group') out.push(nodo.group);
    else nodo.children.forEach((c) => this.leaves(c, out));
    return out;
  }

  // El grupo de la esquina superior derecha (donde va el botón del panel derecho).
  topRight(nodo = this.root) {
    while (nodo.type === 'split') nodo = nodo.dir === 'row' ? nodo.children.at(-1) : nodo.children[0];
    return nodo.group;
  }

  nodeOf(group, nodo = this.root) {
    if (nodo.type === 'group') return nodo.group === group ? nodo : null;
    for (const c of nodo.children) { const r = this.nodeOf(group, c); if (r) return r; }
    return null;
  }

  parentOf(objetivo, nodo = this.root) {
    if (nodo.type !== 'split') return null;
    for (const c of nodo.children) {
      if (c === objetivo) return nodo;
      const r = this.parentOf(objetivo, c);
      if (r) return r;
    }
    return null;
  }

  // Coloca `nuevo` al lado de `group`: lado = 'right' | 'left' | 'down' | 'up'.
  insert(group, nuevo, lado) {
    const dir = lado === 'right' || lado === 'left' ? 'row' : 'col';
    const despues = lado === 'right' || lado === 'down';
    const hoja = this.nodeOf(group);
    const nueva = { type: 'group', group: nuevo };
    const padre = this.parentOf(hoja);
    if (padre && padre.dir === dir) {
      const i = padre.children.indexOf(hoja);
      const mitad = padre.sizes[i] / 2;
      padre.children.splice(despues ? i + 1 : i, 0, nueva);
      padre.sizes.splice(i, 1, mitad, mitad);
    } else {
      const division = { type: 'split', dir, children: despues ? [hoja, nueva] : [nueva, hoja], sizes: [0.5, 0.5] };
      if (!padre) this.root = division;
      else padre.children[padre.children.indexOf(hoja)] = division;
    }
    this.render();
  }

  // Quita el grupo y reparte su espacio. No quita el último.
  remove(group) {
    const hoja = this.nodeOf(group);
    const padre = this.parentOf(hoja);
    if (!padre) return false;
    const i = padre.children.indexOf(hoja);
    padre.children.splice(i, 1);
    padre.sizes.splice(i, 1);
    const total = padre.sizes.reduce((a, b) => a + b, 0);
    padre.sizes = padre.sizes.map((x) => x / total);
    this.root = normalizar(this.root);
    this.render();
    return true;
  }

  render() {
    const construir = (nodo) => {
      if (nodo.type === 'group') return nodo.group.el;
      const el = document.createElement('div');
      el.className = `split split-${nodo.dir}`;
      nodo.children.forEach((c, i) => {
        if (i > 0) el.appendChild(this.divider(nodo, i - 1, el));
        const hijo = construir(c);
        hijo.style.flex = `${nodo.sizes[i]} 1 0`;
        el.appendChild(hijo);
      });
      return el;
    };
    const arriba = construir(this.root);
    arriba.style.flex = '1 1 0';
    this.rootEl.replaceChildren(arriba);
    this.onChange?.('layout');
  }

  // Separador arrastrable entre dos hijos de una división.
  divider(nodo, i, cont) {
    const d = document.createElement('div');
    d.className = `divider divider-${nodo.dir}`;
    d.setAttribute('role', 'separator');
    d.setAttribute('aria-orientation', nodo.dir === 'row' ? 'vertical' : 'horizontal');
    d.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      d.setPointerCapture(e.pointerId);
      d.classList.add('dragging');
      const r = cont.getBoundingClientRect();
      const total = nodo.dir === 'row' ? r.width : r.height;
      const inicio = nodo.dir === 'row' ? e.clientX : e.clientY;
      const a0 = nodo.sizes[i], b0 = nodo.sizes[i + 1];
      const hijos = [...cont.children].filter((x) => !x.classList.contains('divider'));
      const mover = (ev) => {
        const delta = ((nodo.dir === 'row' ? ev.clientX : ev.clientY) - inicio) / total;
        const a = Math.max(0.1 * (a0 + b0), Math.min(0.9 * (a0 + b0), a0 + delta));
        nodo.sizes[i] = a;
        nodo.sizes[i + 1] = a0 + b0 - a;
        hijos[i].style.flex = `${a} 1 0`;
        hijos[i + 1].style.flex = `${nodo.sizes[i + 1]} 1 0`;
      };
      const soltar = () => {
        d.classList.remove('dragging');
        d.removeEventListener('pointermove', mover);
        d.removeEventListener('pointerup', soltar);
        this.onChange?.('resize');
      };
      d.addEventListener('pointermove', mover);
      d.addEventListener('pointerup', soltar);
    });
    d.addEventListener('dblclick', () => {
      // Doble clic: reparte el espacio a partes iguales.
      nodo.sizes = nodo.sizes.map(() => 1 / nodo.sizes.length);
      this.render();
    });
    return d;
  }

  // Para guardar la sesión: `fn(group)` devuelve los datos de cada grupo.
  serialize(fn, nodo = this.root) {
    if (nodo.type === 'group') return { g: fn(nodo.group) };
    return { d: nodo.dir, s: nodo.sizes, c: nodo.children.map((c) => this.serialize(fn, c)) };
  }
}

// Quita divisiones de un solo hijo y junta divisiones anidadas en la misma dirección.
function normalizar(nodo) {
  if (nodo.type === 'group') return nodo;
  nodo.children = nodo.children.map(normalizar);
  if (nodo.children.length === 1) return nodo.children[0];
  const hijos = [], tam = [];
  nodo.children.forEach((c, i) => {
    if (c.type === 'split' && c.dir === nodo.dir) c.children.forEach((cc, k) => { hijos.push(cc); tam.push(c.sizes[k] * nodo.sizes[i]); });
    else { hijos.push(c); tam.push(nodo.sizes[i]); }
  });
  nodo.children = hijos;
  nodo.sizes = tam;
  return nodo;
}

// Reconstruye el árbol desde la sesión guardada. `fn(datos)` crea cada grupo (o null si queda vacío).
export function deserializeLayout(datos, fn) {
  if (!datos) return null;
  if (datos.g) { const g = fn(datos.g); return g ? { type: 'group', group: g } : null; }
  const hijos = [], tam = [];
  (datos.c || []).forEach((c, i) => {
    const n = deserializeLayout(c, fn);
    if (n) { hijos.push(n); tam.push(datos.s?.[i] ?? 1); }
  });
  if (!hijos.length) return null;
  const total = tam.reduce((a, b) => a + b, 0);
  return normalizar({ type: 'split', dir: datos.d === 'col' ? 'col' : 'row', children: hijos, sizes: tam.map((x) => x / total) });
}
