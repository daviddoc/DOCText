// Núcleo de Procesos, copiado sin cambios de procesos.html (plugin de Acode 1.18.0).
/* Procesos · núcleo: lee y escribe las tablas de PROCESOS.md sin tocar nada más.
   Sin dependencias. Vale en Acode (WebView), Obsidian y Node. */
export const ProcesosCore = (function () {
  "use strict";
  const FULL = "█", NA = "▒", GAP = "░", PROC = "─", SUB = "-";
  const TAG_LEN = 21; // «#-ESGUEV·sem·ESCUELA·»
  const chars = (s) => Array.from(s);
  const len = (s) => chars(s).length;
  const all = (s, ch) => s.length > 0 && chars(s).every((c) => c === ch);
  const norm = (s) =>
    String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[·\s]/g, "").toUpperCase();

  class ProcesosError extends Error {}
  const fail = (m) => { throw new ProcesosError(m); };

  /* ---------- lectura ---------- */

  function splitLine(line) {
    const p = line.split("|");
    return { pre: p[0], cells: p.slice(1, -1), post: p[p.length - 1] };
  }
  const joinLine = (row, cells) => row.pre + "|" + cells.join("|") + "|" + row.post;

  function parse(text) {
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const lines = text.split(nl);
    const tables = [];
    let i = 0;
    while (i < lines.length) {
      if (lines[i].trimStart().startsWith("|")) {
        let j = i;
        while (j < lines.length && lines[j].trimStart().startsWith("|")) j++;
        const t = buildTable(lines, i, j);
        if (t) { t.index = tables.length; tables.push(t); }
        i = j;
      } else i++;
    }
    return { nl, lines, tables, text };
  }

  function buildTable(lines, a, b) {
    if (b - a < 3) return null;
    const rows = [];
    for (let i = a; i < b; i++) rows.push(Object.assign(splitLine(lines[i]), { line: i }));
    const head = rows[0], n = head.cells.length;
    if (n < 4) return null;
    if (!rows[1].cells.every((c) => /^:?-+:?$/.test(c.trim()))) return null;
    if (!head.cells.some((c) => all(c.trim(), GAP))) return null;

    let title = "";
    for (let i = a - 1; i >= 0; i--) {
      const s = lines[i].trim();
      if (!s) continue;
      if (s.startsWith("#")) title = s.replace(/[#▒]/g, "").trim();
      break;
    }
    const legend = n - 2, desc = n - 1;
    const cols = head.cells.map((c, j) => ({
      idx: j,
      kind: j === desc ? "desc" : j === legend ? "legend" : all(c.trim(), GAP) ? "gap" : "data",
      name: c.trim(),
      width: Math.max(len(c) - 2, 1),
    }));
    const errors = [];
    let seenProc = false;
    rows.forEach((r, k) => {
      if (r.cells.length !== n) {
        errors.push({ line: r.line, msg: "La fila tiene " + r.cells.length + " celdas y la cabecera " + n });
        r.kind = "rota"; return;
      }
      const code = r.cells[legend].trim();
      r.code = code;
      r.desc = r.cells[desc].trim();
      if (k === 0) r.kind = "header";
      else if (k === 1) r.kind = "md";
      else if (all(code, PROC)) { r.kind = "process"; seenProc = true; }
      else if (all(code, SUB)) r.kind = "sub";
      else r.kind = seenProc ? "step" : "value";
      if (r.kind === "process" || r.kind === "sub") r.name = r.desc.replace(/^=+|=+$/g, "").trim();
      r.dep = r.kind === "step" && code.startsWith("'");
    });
    const kind = /ACTIV/i.test(title) ? "act" : "cen";
    const t = { title, kind, start: a, end: b, rows, cols, legend, desc, errors };
    t.width = modalWidth(cols);
    t.entities = entities(t);
    return t;
  }

  function modalWidth(cols) {
    const c = {};
    cols.filter((x) => x.kind === "data").forEach((x) => (c[x.width] = (c[x.width] || 0) + 1));
    return +Object.keys(c).sort((x, y) => c[y] - c[x])[0] || 8;
  }

  function entities(t) {
    const out = [];
    const vrows = t.rows.filter((r) => r.kind === "value");
    let last = null;
    t.cols.forEach((c) => {
      if (c.kind === "gap") { last = null; return; }
      if (c.kind !== "data") return;
      if (c.name) {
        last = { col: c.idx, name: c.name, extras: [], values: vrows.map((r) => ({ code: r.code, text: r.cells[c.idx].trim() })) };
        last.tag = tagOf(t.kind, last);
        out.push(last);
      } else if (last) last.extras.push(c.idx);
    });
    return out;
  }

  /* ---------- etiquetas de la agenda ---------- */

  function tagOf(kind, e) {
    if (kind !== "act") return "#-" + e.name + "-".repeat(Math.max(TAG_LEN - 2 - len(e.name), 0));
    const tipo = (e.values[0] || {}).text || "";
    const tit = (e.values[1] || {}).text || "";
    return "#-" + e.name + "·" + tipo + "·" + tit + "·".repeat(Math.max(8 - len(tit), 0));
  }

  function parseTag(tag) {
    let s = String(tag).trim().replace(/^#-?/, "");
    if (!s) return null;
    if (s.includes("·")) {
      const p = s.split("·");
      const centro = p[0], tipo = p[1] || "", titulo = p.slice(2).join("·").replace(/·+$/, "");
      if (!centro || !tipo || !titulo) return null;
      return { centro, tipo, titulo };
    }
    s = s.replace(/-+$/, "");
    return s ? { centro: s } : null;
  }

  function findByTag(doc, tag) {
    const p = parseTag(tag);
    if (!p) return null;
    for (const t of doc.tables) {
      if ((t.kind === "act") !== !!p.tipo) continue;
      for (const e of t.entities) {
        if (norm(e.name) !== norm(p.centro)) continue;
        if (!p.tipo) return { t: t.index, col: e.col };
        if (norm((e.values[0] || {}).text) === norm(p.tipo) && norm((e.values[1] || {}).text) === norm(p.titulo))
          return { t: t.index, col: e.col };
      }
    }
    return null;
  }

  /* ---------- celdas ---------- */

  function state(t, r, j) {
    const row = t.rows[r], raw = row.cells[j].trim();
    if (!raw) return { state: "none", text: "" };
    if (all(raw, FULL)) return { state: "done", text: raw };
    if (all(raw, NA)) return { state: "na", text: raw };
    if (row.kind === "value") return { state: "value", text: raw };
    if (raw === row.code) return { state: "pending", text: raw };
    return { state: "value", text: raw };
  }

  function fmt(text, w) {
    const L = len(text);
    if (L > w) fail("«" + text + "» no cabe: la celda mide " + w + " caracteres");
    const pad = " ".repeat(w - L);
    return " " + (/^\d/.test(text) ? pad + text : text + pad) + " ";
  }

  function result(doc, lines, changed) {
    return { text: lines.join(doc.nl), changed };
  }

  function setCell(doc, ti, r, j, what) {
    const t = doc.tables[ti], row = t.rows[r], col = t.cols[j];
    if (!row || !col || col.kind !== "data") fail("Esa celda no se puede cambiar");
    if (row.kind !== "step" && row.kind !== "value") fail("Esa fila no tiene casillas");
    let text;
    if (what.text != null) text = String(what.text).trim();
    else if (what.state === "done") text = FULL.repeat(col.width);
    else if (what.state === "na") text = NA.repeat(col.width);
    else if (what.state === "pending") text = row.code;
    else fail("Estado desconocido");
    if (row.kind === "value" && what.text == null) fail("Esa fila es de valores, no de casillas");
    const cells = row.cells.slice();
    cells[j] = fmt(text, col.width);
    const lines = doc.lines.slice();
    lines[row.line] = joinLine(row, cells);
    return result(doc, lines, [row.line]);
  }

  /* Desmarca (vuelve a pendiente) las filas dadas en todas las columnas. Respeta «no aplica» y los valores. */
  function resetRows(doc, ti, rowIdxs) {
    const t = doc.tables[ti], lines = doc.lines.slice(), changed = [];
    rowIdxs.forEach((r) => {
      const row = t.rows[r];
      if (!row || row.kind !== "step") return;
      const cells = row.cells.slice();
      let touched = false;
      t.cols.forEach((c) => {
        if (c.kind === "data" && state(t, r, c.idx).state === "done") { cells[c.idx] = fmt(row.code, c.width); touched = true; }
      });
      if (touched) { lines[row.line] = joinLine(row, cells); changed.push(row.line); }
    });
    return result(doc, lines, changed);
  }

  /* Varias casillas de una vez: list = [{ r, c, state: 'done' | 'na' | 'pending' }]. Solo toca las que son casillas
     (pendiente, hecho o no aplica): las vacías y las que llevan un valor o un importe se dejan como están. */
  function setCells(doc, ti, list) {
    const t = doc.tables[ti], lines = doc.lines.slice(), changed = [];
    const porFila = new Map();
    list.forEach((x) => { if (!porFila.has(x.r)) porFila.set(x.r, new Map()); porFila.get(x.r).set(x.c, x.state); });
    porFila.forEach((cs, r) => {
      const row = t.rows[r];
      if (!row || row.kind !== "step") return;
      const cells = row.cells.slice();
      let touched = false;
      cs.forEach((st, j) => {
        const col = t.cols[j];
        if (!col || col.kind !== "data") return;
        if (!["pending", "done", "na"].includes(state(t, r, j).state)) return;
        const text = st === "done" ? FULL.repeat(col.width) : st === "na" ? NA.repeat(col.width) : st === "pending" ? row.code : null;
        if (text == null) fail("Estado desconocido");
        cells[j] = fmt(text, col.width);
        touched = true;
      });
      if (touched) { lines[row.line] = joinLine(row, cells); changed.push(row.line); }
    });
    return result(doc, lines, changed);
  }

  /* ---------- importes de ponentes ---------- */

  const RE_ENS = /^(\d+(?:[.,]\d+)?)\s*h?\s+(\d+)\s*€$/;
  const coma = (n) => n.toFixed(2).replace(".", ",");
  function parseEns(text) {
    const m = RE_ENS.exec(String(text).trim());
    return m ? { horas: parseFloat(m[1].replace(",", ".")), tarifa: +m[2] } : null;
  }
  function calcEns(text) {
    const e = parseEns(text);
    return e ? coma(e.horas * e.tarifa) : null;
  }
  function fmtEns(horas, tarifa, w) {
    const h = String(horas).replace(".", ",");
    const largo = h + "h " + tarifa + "€";
    return len(largo) <= (w || 8) ? largo : h + " " + tarifa + "€";
  }
  function rowType(row) {
    if (row.kind !== "step") return row.kind;
    if (RE_ENS.test(row.code)) return "ens";
    if (/^DESP/.test(row.code)) return "desp";
    if (/^€/.test(row.code)) return "importe";
    return "step";
  }

  /* ---------- estructura: columnas ---------- */

  function extraBlockStart(t) {
    let k = -1, lastProc = -1;
    t.rows.forEach((r, i) => {
      if (r.kind !== "process") return;
      lastProc = i;
      if (/PONENTE/i.test(r.name || "")) k = i;
    });
    return k >= 0 ? k : lastProc;
  }

  function columnCells(t, spec) {
    const W = t.width, eb = extraBlockStart(t);
    let v = 0;
    return t.rows.map((r, i) => {
      const dentro = spec.extra ? eb >= 0 && i >= eb : true;
      switch (r.kind) {
        case "header": return fmt(spec.extra ? "" : spec.header, W);
        case "md": return " " + "-".repeat(W) + " ";
        case "value": { const x = spec.extra ? "" : (spec.values || [])[v] || ""; v++; return fmt(x, W); }
        case "process": return dentro ? " " + PROC.repeat(W) + " " : fmt("", W);
        case "sub": return dentro ? " " + SUB.repeat(W) + " " : fmt("", W);
        case "step": return dentro ? fmt(r.code, W) : fmt("", W);
        default: fail("La tabla tiene una fila rota (línea " + (r.line + 1) + "); arréglala antes de cambiar la estructura");
      }
    });
  }

  function insertColumn(doc, ti, at, spec) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    if (at < 0 || at > t.legend) fail("Posición no válida");
    const nuevas = columnCells(t, spec), lines = doc.lines.slice(), changed = [];
    t.rows.forEach((r, i) => {
      const cells = r.cells.slice();
      cells.splice(at, 0, nuevas[i]);
      lines[r.line] = joinLine(r, cells);
      changed.push(r.line);
    });
    return result(doc, lines, changed);
  }

  function removeColumns(doc, ti, idxs) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    idxs.forEach((j) => { if (!t.cols[j] || t.cols[j].kind !== "data") fail("Esa columna no se puede quitar"); });
    const set = new Set(idxs), lines = doc.lines.slice(), changed = [];
    t.rows.forEach((r) => {
      lines[r.line] = joinLine(r, r.cells.filter((_, j) => !set.has(j)));
      changed.push(r.line);
    });
    return result(doc, lines, changed);
  }

  /* Separación (columna ░░░) en «at»: cada fila copia lo que tiene en la primera separación, así la tabla sigue alineada. */
  function addGap(doc, ti, at) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    const legend = t.cols.find((c) => c.kind === "legend").idx;
    if (!(at >= 0 && at <= legend)) fail("Ese sitio no vale");
    if ((t.cols[at - 1] || {}).kind === "gap" || (t.cols[at] || {}).kind === "gap") fail("Ahí ya hay una separación");
    if (t.entities.some((e) => e.extras.includes(at))) fail("No se puede separar una actividad de sus ponentes");
    const g = firstGap(t), lines = doc.lines.slice(), changed = [];
    t.rows.forEach((r) => {
      const cells = r.cells.slice();
      cells.splice(at, 0, r.cells[g]);
      lines[r.line] = joinLine(r, cells);
      changed.push(r.line);
    });
    return result(doc, lines, changed);
  }
  /* Quita una separación. La última (la que va antes de la leyenda) se queda: marca el final de la tabla. */
  function removeGap(doc, ti, at) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    if ((t.cols[at] || {}).kind !== "gap") fail("Esa columna no es una separación");
    const legend = t.cols.find((c) => c.kind === "legend").idx;
    const ultima = t.cols.filter((c) => c.kind === "gap" && c.idx < legend).pop();
    if (ultima && ultima.idx === at) fail("Esa separación marca el final de la tabla: no se quita");
    const lines = doc.lines.slice(), changed = [];
    t.rows.forEach((r) => {
      lines[r.line] = joinLine(r, r.cells.filter((_, j) => j !== at));
      changed.push(r.line);
    });
    return result(doc, lines, changed);
  }

  const tableOf = (doc, kind) => doc.tables.find((t) => t.kind === kind) || fail(kind === "act" ? "No encuentro la tabla de actividades" : "No encuentro la tabla de centros");
  const firstGap = (t) => t.cols.find((c) => c.kind === "gap").idx;
  const lastCol = (e) => Math.max(e.col, ...e.extras);

  function checkName(s, w, que) {
    s = String(s || "").trim();
    if (!s) fail("Falta " + que);
    if (/[|\n]/.test(s)) fail(que + " no puede llevar «|»");
    if (len(s) > w) fail(que + " «" + s + "» pasa de " + w + " caracteres");
    return s;
  }

  /* Dónde va una columna nueva: «at» (el sitio elegido: la columna de un centro o actividad, para ir delante,
     o la de un hueco ░░░, para ir al final de ese grupo) o, si no se elige, el sitio habitual. */
  function sitio(t, at, habitual) {
    if (at == null) return habitual;
    const c = t.cols[at];
    if (!c || !(c.kind === "gap" || (c.kind === "data" && t.entities.some((e) => e.col === at)))) fail("Ese sitio no vale");
    return at;
  }
  /* Sitios posibles de una tabla, en orden: [{ at, antes: entidad | null (final de grupo), tras: entidad anterior }] */
  function sitios(t) {
    const out = [];
    let prev = null;
    t.cols.forEach((c) => {
      if (c.kind === "gap") { out.push({ at: c.idx, antes: null, tras: prev }); return; }
      const e = c.kind === "data" && t.entities.find((x) => x.col === c.idx);
      if (e) { out.push({ at: e.col, antes: e, tras: prev }); prev = e; }
    });
    return out;
  }
  /* Mueve un centro o una actividad (con sus ponentes extra) delante de «at» (ver sitio). */
  function moveEntity(doc, ti, col, at) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    const e = t.entities.find((x) => x.col === col) || fail("No encuentro esa columna");
    at = sitio(t, at, null);
    if (at == null) fail("Falta el sitio");
    const c0 = e.col, n = 1 + e.extras.length;
    if (at >= c0 && at <= c0 + n) return result(doc, doc.lines.slice(), []);
    const lines = doc.lines.slice(), changed = [];
    t.rows.forEach((r) => {
      const cells = r.cells.slice(), bloque = cells.splice(c0, n);
      cells.splice(at > c0 ? at - n : at, 0, ...bloque);
      lines[r.line] = joinLine(r, cells);
      changed.push(r.line);
    });
    return result(doc, lines, changed);
  }

  /* Centro nuevo: {name, values:[num_plan, inic_fin…]} o {tag}. Todos los pasos nacen pendientes. */
  function addCenter(doc, o) {
    const t = tableOf(doc, "cen");
    const p = o.tag ? parseTag(o.tag) : null;
    if (o.tag && (!p || p.tipo)) fail("Esa etiqueta no es de un centro");
    const name = checkName(p ? p.centro : o.name, t.width, "el nombre del centro");
    if (t.entities.some((e) => norm(e.name) === norm(name))) fail("El centro " + name + " ya está");
    return insertColumn(doc, t.index, sitio(t, o.at, firstGap(t)), { header: name, values: o.values });
  }

  /* Actividad nueva: {centro, tipo, titulo, refo} o {tag, refo}. Va junto a las de su centro. */
  function addActivity(doc, o) {
    const t = tableOf(doc, "act");
    const p = o.tag ? parseTag(o.tag) : o;
    if (!p || !p.tipo) fail("Esa etiqueta no es de una actividad");
    const centro = checkName(p.centro, t.width, "el centro");
    const tipo = checkName(p.tipo, t.width, "el tipo");
    const titulo = checkName(p.titulo, t.width, "el título");
    const tit = titulo + "·".repeat(Math.max(t.width - len(titulo), 0));
    if (t.entities.some((e) => norm(e.name) === norm(centro) && norm(e.values[0].text) === norm(tipo) && norm(e.values[1].text) === norm(titulo)))
      fail("Esa actividad ya está");
    const mismos = t.entities.filter((e) => norm(e.name) === norm(centro));
    let at;
    if (mismos.length) at = lastCol(mismos[mismos.length - 1]) + 1;
    else {
      const g = firstGap(t);
      const sig = t.entities.find((e) => e.col < g && e.name.localeCompare(centro, "es") > 0);
      at = sig ? sig.col : g;
    }
    return insertColumn(doc, t.index, sitio(t, o.at, at), { header: centro, values: [tipo, tit, o.refo || ""] });
  }

  /* Ponente nuevo en una actividad: una columna sin cabecera a su derecha. */
  function addPonente(doc, col) {
    const t = tableOf(doc, "act");
    const e = t.entities.find((x) => x.col === col) || fail("No encuentro esa actividad");
    return insertColumn(doc, t.index, lastCol(e) + 1, { extra: true });
  }

  function removePonente(doc, col) {
    const t = tableOf(doc, "act");
    if (!t.entities.some((e) => e.extras.includes(col))) fail("Ese es el ponente principal: no se quita la columna, se marca como «no aplica»");
    return removeColumns(doc, t.index, [col]);
  }

  /* Quita un centro o una actividad (con sus ponentes extra). */
  function removeEntity(doc, ti, col) {
    const t = doc.tables[ti];
    const e = t.entities.find((x) => x.col === col) || fail("No encuentro esa columna");
    return removeColumns(doc, ti, [e.col].concat(e.extras));
  }

  /* Cambia el nombre de un centro (o el centro de una actividad): la cabecera de su columna. Ojo: la etiqueta de la agenda cambia con él. */
  function renameEntity(doc, ti, col, name) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    const e = t.entities.find((x) => x.col === col) || fail("No encuentro esa columna");
    name = checkName(name, t.cols[col].width, t.kind === "act" ? "el centro" : "el nombre del centro");
    const igual = (x) => norm(x.name) === norm(name);
    if (t.kind === "cen" ? t.entities.some((x) => x !== e && igual(x))
      : t.entities.some((x) => x !== e && igual(x) && norm((x.values[0] || {}).text) === norm((e.values[0] || {}).text) && norm((x.values[1] || {}).text) === norm((e.values[1] || {}).text)))
      fail(t.kind === "act" ? "Esa actividad ya está" : "El centro " + name + " ya está");
    const head = t.rows[0], cells = head.cells.slice(), lines = doc.lines.slice();
    cells[col] = fmt(name, t.cols[col].width);
    lines[head.line] = joinLine(head, cells);
    return result(doc, lines, [head.line]);
  }

  /* ---------- estructura: filas ---------- */

  function widenDesc(t, lines, need) {
    const c = t.cols[t.desc];
    if (need <= c.width) return c.width;
    const extra = need - c.width;
    t.rows.forEach((r) => {
      const cells = splitLine(lines[r.line]).cells;
      const d = cells[t.desc];
      cells[t.desc] = r.kind === "md" ? d.replace(/-(\s*)$/, "-" + "-".repeat(extra) + "$1") : d + " ".repeat(extra);
      lines[r.line] = joinLine(r, cells);
    });
    return need;
  }

  function insertLine(doc, t, afterRow, build) {
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    if (afterRow < 1 || afterRow >= t.rows.length) fail("Posición no válida");
    const lines = doc.lines.slice();
    const row = build(lines);
    lines.splice(t.rows[afterRow].line + 1, 0, row);
    const changed = [];
    for (let i = t.start; i <= t.end; i++) changed.push(i);
    return result(doc, lines, changed);
  }

  /* Paso nuevo debajo de la fila afterRow. Las columnas vacías de la fila de referencia siguen vacías. */
  function addStep(doc, ti, afterRow, o) {
    const t = doc.tables[ti];
    const code = checkName(o.code, t.width, "el código");
    const desc = String(o.desc || "").trim();
    if (/[|\n]/.test(desc)) fail("La descripción no puede llevar «|»");
    if (t.rows.some((r) => r.kind === "step" && r.code === code)) fail("Ya hay un paso con el código " + code);
    let ref = t.rows[afterRow];
    if (!ref || ref.kind !== "step") ref = t.rows.slice(afterRow + 1).find((r) => r.kind === "step") || t.rows.slice().reverse().find((r) => r.kind === "step");
    if (!ref) fail("No hay una fila de referencia");
    return insertLine(doc, t, afterRow, (lines) => {
      const w = widenDesc(t, lines, len(desc));
      const cells = t.cols.map((c) =>
        c.kind === "gap" ? ref.cells[c.idx]
        : c.kind === "legend" ? fmt(code, c.width)
        : c.kind === "desc" ? " " + desc + " ".repeat(w - len(desc)) + " "
        : ref.cells[c.idx].trim() ? fmt(code, c.width) : fmt("", c.width));
      return joinLine(ref, cells);
    });
  }

  /* Raya de proceso («process») o de subproceso («sub») debajo de afterRow, con su nombre. */
  function addSeparator(doc, ti, afterRow, kind, name) {
    const t = doc.tables[ti], ch = kind === "process" ? PROC : SUB;
    name = String(name || "").trim();
    if (/[|\n=]/.test(name)) fail("El nombre no puede llevar «|» ni «=»");
    const desc = name ? "==" + name.toUpperCase() + "==" : "";
    const ref = t.rows[0];
    return insertLine(doc, t, afterRow, (lines) => {
      const w = widenDesc(t, lines, len(desc));
      const cells = t.cols.map((c) =>
        c.kind === "gap" ? ref.cells[c.idx]
        : c.kind === "desc" ? " " + desc + " ".repeat(w - len(desc)) + " "
        : c.kind === "data" && !c.name ? fmt("", c.width)
        : " " + ch.repeat(c.width) + " ");
      return joinLine(ref, cells);
    });
  }

  function removeRow(doc, ti, r) {
    const t = doc.tables[ti], row = t.rows[r];
    if (!row || !["step", "sub", "process"].includes(row.kind)) fail("Esa fila no se puede quitar");
    const lines = doc.lines.slice();
    lines.splice(row.line, 1);
    const changed = [];
    for (let i = t.start; i < t.end - 1; i++) changed.push(i);
    return result(doc, lines, changed);
  }

  /* Un proceso lleva consigo sus subprocesos y pasos; un subproceso, sus pasos; un paso va solo. Fin (exclusivo) del bloque de la fila r. */
  function blockEnd(t, r) {
    const k = t.rows[r].kind;
    if (k === "step") return r + 1;
    let e = r + 1;
    while (e < t.rows.length && t.rows[e].kind !== "process" && !(k === "sub" && t.rows[e].kind === "sub")) e++;
    return e;
  }
  const firstProcess = (t) => t.rows.findIndex((x) => x.kind === "process");

  /* Dónde acabaría de verdad un bloque que se suelta «antes de la fila before»: un proceso solo cabe entre procesos, un
     subproceso entre subprocesos o procesos, un paso en cualquier sitio salvo antes del primer proceso. Devuelve null si no se puede. */
  function snapMove(t, r, before) {
    const row = t.rows[r];
    if (!row || !["step", "sub", "process"].includes(row.kind)) return null;
    const fp = firstProcess(t);
    if (fp < 0) return null;
    if (row.kind === "step") return before > fp ? Math.min(before, t.rows.length) : null;
    const frontera = (x) => x >= t.rows.length || t.rows[x].kind === "process" || (row.kind === "sub" && t.rows[x].kind === "sub");
    let b = Math.min(Math.max(before, fp), t.rows.length);
    if (row.kind === "sub" && b <= fp) return null;
    while (b < t.rows.length && !frontera(b)) b++;
    if (row.kind === "sub" && b <= fp) return null;
    return b;
  }

  /* Mueve la fila (con su bloque) para que quede antes de la fila «before» (t.rows.length = al final). */
  function moveRows(doc, ti, r, before) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    const row = t.rows[r];
    if (!row || !["step", "sub", "process"].includes(row.kind)) fail("Esa fila no se puede mover");
    const b = snapMove(t, r, before);
    if (b == null) fail("Ahí no puede ir: un paso no puede quedar antes del primer proceso");
    const fin = blockEnd(t, r);
    if (b >= r && b <= fin) return result(doc, doc.lines.slice(), []);
    const lines = doc.lines.slice();
    const desde = t.rows[r].line, n = fin - r;
    const bloque = lines.splice(desde, n);
    const destino = b < t.rows.length ? t.rows[b].line : t.end;
    lines.splice(destino > desde ? destino - n : destino, 0, ...bloque);
    const changed = [];
    for (let i = t.start; i < t.end; i++) changed.push(i);
    return result(doc, lines, changed);
  }

  /* Una posición arriba (dir = -1) o abajo (+1): un paso salta una fila; un subproceso o un proceso, al otro lado de su vecino. */
  function destinoMover(t, r, dir) {
    const row = t.rows[r];
    if (!row || !["step", "sub", "process"].includes(row.kind)) return null;
    if (row.kind === "step") return dir < 0 ? (r - 1 > firstProcess(t) ? r - 1 : null) : (r + 1 < t.rows.length ? r + 2 : null);
    const fin = blockEnd(t, r);
    if (dir > 0) {
      if (fin >= t.rows.length) return null;
      if (t.rows[fin].kind === row.kind || (row.kind === "sub" && t.rows[fin].kind === "sub")) return blockEnd(t, fin);
      return row.kind === "sub" ? fin + 1 : null; // un subproceso pasa al siguiente proceso
    }
    for (let x = r - 1; x > firstProcess(t) - (row.kind === "process" ? 1 : 0); x--) {
      const k = t.rows[x].kind;
      if (row.kind === "process" && k === "process") return x;
      if (row.kind === "sub" && (k === "sub" || k === "process")) return x > firstProcess(t) || k === "sub" ? x : null;
    }
    return null;
  }
  function moverFila(doc, ti, r, dir) {
    const t = doc.tables[ti];
    const b = destinoMover(t, r, dir);
    if (b == null) fail(dir < 0 ? "Ya está arriba del todo" : "Ya está abajo del todo");
    return moveRows(doc, ti, r, b);
  }

  /* Cambia el código y la descripción de un paso, o el nombre de un proceso o subproceso. */
  function editRow(doc, ti, r, o) {
    const t = doc.tables[ti], row = t.rows[r];
    if (t.errors.length) fail("La tabla tiene errores; arréglala antes de cambiar la estructura");
    if (!row || !["step", "sub", "process"].includes(row.kind)) fail("Esa fila no se puede editar");
    const lines = doc.lines.slice();
    if (row.kind === "step") {
      const code = checkName(o.code != null ? o.code : row.code, t.width, "el código");
      const desc = String(o.desc != null ? o.desc : row.desc).trim();
      if (/[|\n]/.test(desc)) fail("La descripción no puede llevar «|»");
      if (code !== row.code && t.rows.some((x) => x.kind === "step" && x.code === code)) fail("Ya hay un paso con el código " + code);
      const w = widenDesc(t, lines, len(desc));
      const cells = splitLine(lines[row.line]).cells;
      if (code !== row.code) {
        t.cols.forEach((c) => {
          if (c.kind === "legend") cells[c.idx] = fmt(code, c.width);
          else if (c.kind === "data" && state(t, r, c.idx).state === "pending") cells[c.idx] = fmt(code, c.width);
        });
      }
      cells[t.desc] = " " + desc + " ".repeat(w - len(desc)) + " ";
      lines[row.line] = joinLine(row, cells);
    } else {
      const name = String(o.name != null ? o.name : row.name).trim();
      if (/[|\n=]/.test(name)) fail("El nombre no puede llevar «|» ni «=»");
      const desc = name ? "==" + name.toUpperCase() + "==" : "";
      const w = widenDesc(t, lines, len(desc));
      const cells = splitLine(lines[row.line]).cells;
      cells[t.desc] = " " + desc + " ".repeat(w - len(desc)) + " ";
      lines[row.line] = joinLine(row, cells);
    }
    return result(doc, lines, [row.line]);
  }

  /* ---------- comprobación ---------- */

  function validate(doc) {
    const out = [];
    doc.tables.forEach((t) => {
      t.errors.forEach((e) => out.push(Object.assign({ table: t.title, grave: true }, e)));
      t.rows.forEach((r) => {
        if (r.kind === "rota") return;
        r.cells.forEach((c, j) => {
          const col = t.cols[j];
          if (col.kind === "desc" || col.kind === "gap") return;
          if (len(c) !== col.width + 2 || (c.trim() && (c[0] !== " " || c[c.length - 1] !== " ")))
            out.push({ table: t.title, line: r.line, msg: "Celda descuadrada: «" + c.trim() + "»" });
        });
      });
    });
    return out;
  }

  /* Resumen por columna para la vista: hechos, pendientes, no aplica. */
  function progress(t, col) {
    const p = { done: 0, pending: 0, na: 0, total: 0 };
    t.rows.forEach((r, i) => {
      if (r.kind !== "step") return;
      const s = state(t, i, col).state;
      if (s === "none") return;
      if (s === "na") { p.na++; return; }
      p.total++;
      if (s === "pending") p.pending++; else p.done++;
    });
    return p;
  }

  return {
    parse, state, setCell, resetRows, progress, validate, rowType,
    parseEns, calcEns, fmtEns,
    tagOf, parseTag, findByTag, norm,
    addCenter, addActivity, addPonente, removePonente, removeEntity,
    addStep, addSeparator, addGap, removeGap, removeRow, extraBlockStart, moveEntity, sitios,
    setCells, renameEntity, moveRows, moverFila, snapMove, destinoMover, editRow, blockEnd,
    ProcesosError, FULL, NA,
  };
})();
export default ProcesosCore;
