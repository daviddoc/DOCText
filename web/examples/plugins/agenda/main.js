// src/agenda-core.js
var __raiz = {};
(function(root) {
  "use strict";
  const DIAS = ["domingo", "lunes", "martes", "mi\xE9rcoles", "jueves", "viernes", "s\xE1bado"];
  const DIAS_C = ["dom", "lun", "mar", "mi\xE9", "jue", "vie", "s\xE1b"];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const MESES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const toUTC = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const fromUTC = (t) => {
    const d = new Date(t);
    return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  };
  const addDays = (s, n) => fromUTC(toUTC(s) + n * 864e5);
  const diffDays = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
  const dow = (s) => new Date(toUTC(s)).getUTCDay();
  const monday = (s) => {
    const w = dow(s);
    return addDays(s, w === 0 ? -6 : 1 - w);
  };
  const todayISO = (d = /* @__PURE__ */ new Date()) => ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  const parts = (s) => s.split("-").map(Number);
  function validDate(y, m, d) {
    if (!(y > 1900 && y < 3e3) || m < 1 || m > 12 || d < 1) return false;
    return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
  }
  function normDate(s) {
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    return validDate(y, mo, d) ? ymd(y, mo, d) : null;
  }
  function parseDateField(tok) {
    const i = tok.indexOf("--");
    if (i > 0) {
      const a2 = normDate(tok.slice(0, i)), b = normDate(tok.slice(i + 2));
      return a2 && b ? { date: a2, end: b } : null;
    }
    const a = normDate(tok);
    return a ? { date: a, end: null } : null;
  }
  function normHM(s) {
    const m = /^(\d{1,2})[:.](\d{2})$/.exec(s);
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    return h > 23 || mi > 59 ? null : pad(h) + ":" + pad(mi);
  }
  function parseTimeField(tok) {
    if (!/^[\d:?_-]+$/.test(tok)) return null;
    const hms = tok.match(/\d{1,2}:\d{2}/g) || [];
    const rest = tok.replace(/\d{1,2}:\d{2}/g, "");
    if (/[\d:]/.test(rest) || hms.length > 2) return null;
    if (!hms.length && rest.length < 3) return null;
    let s = hms[0] ? normHM(hms[0]) : null, e = hms[1] ? normHM(hms[1]) : null;
    if (hms[0] && !s || hms[1] && !e) return null;
    if (hms.length === 1 && tok.indexOf(hms[0]) > 0) {
      e = s;
      s = null;
    }
    return { start: s, endTime: e, tu: tok.includes("?") };
  }
  function fechaLarga(s, conAno) {
    const [y, m, d] = parts(s);
    return `${DIAS[dow(s)]} ${d} de ${MESES[m - 1]}${conAno ? " de " + y : ""}`;
  }
  function fechaCorta(s, today2) {
    if (today2) {
      const n = diffDays(today2, s);
      if (n === 0) return "hoy";
      if (n === 1) return "ma\xF1ana";
      if (n === -1) return "ayer";
    }
    const [y, m, d] = parts(s);
    const anoHoy = today2 ? parts(today2)[0] : y;
    return `${DIAS_C[dow(s)]} ${d} ${MESES_C[m - 1]}${y !== anoHoy && today2 && Math.abs(diffDays(today2, s)) > 150 ? " " + y : ""}`;
  }
  const FOLD = { \u00E1: "a", \u00E0: "a", \u00E4: "a", \u00E2: "a", \u00E9: "e", \u00E8: "e", \u00EB: "e", \u00EA: "e", \u00ED: "i", \u00EC: "i", \u00EF: "i", \u00EE: "i", \u00F3: "o", \u00F2: "o", \u00F6: "o", \u00F4: "o", \u00FA: "u", \u00F9: "u", \u00FC: "u", \u00FB: "u", \u00F1: "n", \u00E7: "c" };
  function fold(s) {
    let o = "";
    for (const ch of s.toLowerCase()) {
      const f = FOLD[ch] || ch;
      o += f.length === ch.length ? f : ch;
    }
    return o;
  }
  const foldKey = (s) => fold(s).replace(/[#@\-━·_.\s/]+/g, "");
  function yScalar(v) {
    v = v.trim();
    if (/^".*"$/.test(v)) {
      try {
        return JSON.parse(v);
      } catch (e) {
        return v.slice(1, -1);
      }
    }
    if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
    if (/^\[.*\]$/.test(v)) return splitInline(v.slice(1, -1)).map(yScalar);
    if (!v.startsWith("#")) v = v.replace(/\s+#.*$/, "");
    if (/^-?\d+$/.test(v)) return Number(v);
    if (/^(true|false)$/i.test(v)) return /^true$/i.test(v);
    if (/^(null|~)$/i.test(v)) return null;
    return v;
  }
  function splitInline(s) {
    const out = [];
    let cur = "", q = null;
    for (const ch of s) {
      if (q) {
        cur += ch;
        if (ch === q) q = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        q = ch;
        cur += ch;
        continue;
      }
      if (ch === ",") {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
        continue;
      }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function yamlParse(src) {
    const res = { order: [], raw: {}, data: {}, roles: [], grp: {} };
    let key = null, rol = null;
    for (const line of src.split("\n")) {
      if (/^[^\s#-][^:]*:(\s|$)/.test(line)) {
        const m = /^([^:]+):\s*(.*)$/.exec(line);
        key = m[1].trim();
        rol = null;
        if (!res.raw[key]) res.order.push(key);
        res.raw[key] = [line];
        res.data[key] = m[2].trim() === "" ? null : yScalar(m[2]);
        continue;
      }
      if (!key) continue;
      res.raw[key].push(line);
      if (/^\s*$/.test(line) || /^\s*#/.test(line) && !/^\s*-/.test(line)) continue;
      if (key === "personas") {
        const pl = /^(\s*)-\s?(.*)$/.exec(line), pr = !pl && /^\s+(.+?):\s*$/.exec(line);
        if (pl || pr) {
          const P = Array.isArray(res.data.personas) ? res.data.personas : res.data.personas = [];
          const nom = String(yScalar(pr ? pr[1].trim() : pl[2]) ?? "").trim();
          if (pr) {
            rol = nom;
            if (nom && nom !== SIN_GRUPO && !P.includes(nom)) {
              P.push(nom);
              res.roles.push(nom);
            }
          } else if (nom && !P.includes(nom)) {
            P.push(nom);
            if (rol && rol !== SIN_GRUPO && pl[1].length > 2) res.grp[nom] = rol;
          }
          continue;
        }
      }
      const li = /^\s*-\s?(.*)$/.exec(line);
      if (li) {
        if (!Array.isArray(res.data[key])) res.data[key] = [];
        res.data[key].push(yScalar(li[1]));
        continue;
      }
      const mi = /^\s+([^:]+?):\s*(.*)$/.exec(line);
      if (mi) {
        if (!res.data[key] || typeof res.data[key] !== "object" || Array.isArray(res.data[key])) res.data[key] = {};
        res.data[key][mi[1].trim()] = yScalar(mi[2]);
      }
    }
    for (const k of res.order) {
      const r = res.raw[k];
      while (r.length > 1 && /^\s*$/.test(r[r.length - 1])) r.pop();
    }
    return res;
  }
  function yQuote(v) {
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    v = String(v ?? "");
    if (v === "" || /^\s|\s$|^[-?:,[\]{}#&*!|>'"%@`]|: |\s#|:$/.test(v) || /^(true|false|null|yes|no|on|off|~)$/i.test(v) || /^[-+]?[\d.]+$/.test(v))
      return JSON.stringify(v);
    return v;
  }
  const SIN_GRUPO = "Sin grupo";
  function personasYaml(y) {
    const v = Array.isArray(y.data.personas) ? y.data.personas : null;
    const roles = v ? (y.roles || []).filter((r) => v.includes(r)) : [];
    if (!roles.length) return yamlKey("personas", y.data.personas);
    const g = y.grp || {}, out = ["personas:"];
    for (const r of roles) out.push(`  ${yQuote(r)}:`, ...v.filter((p) => !roles.includes(p) && g[p] === r).map((p) => `    - ${yQuote(p)}`));
    const sueltas = v.filter((p) => !roles.includes(p) && !roles.includes(g[p]));
    if (sueltas.length) out.push(`  ${SIN_GRUPO}:`, ...sueltas.map((p) => `    - ${yQuote(p)}`));
    return out;
  }
  const MANAGED = ["colores", "tipos", "proyectos", "personas", "festivos", "redes", "espera_aviso_dias", "curso", "categorias"];
  function yamlKey(k, v) {
    if (v == null) return [`${k}:`];
    if (Array.isArray(v)) return v.length ? [`${k}:`, ...v.map((x) => `  - ${yQuote(x)}`)] : [`${k}: []`];
    if (typeof v === "object") {
      const ks = Object.keys(v);
      return ks.length ? [`${k}:`, ...ks.map((x) => `  ${yQuote(x)}: ${yQuote(v[x])}`)] : [`${k}: {}`];
    }
    return [`${k}: ${yQuote(v)}`];
  }
  function yamlSerialize(y) {
    const keys = [...y.order];
    for (const k of MANAGED) if (!keys.includes(k) && y.data[k] != null) keys.push(k);
    const out = [];
    for (const k of keys) {
      if (MANAGED.includes(k)) {
        if (y.data[k] != null || y.raw[k]) out.push(...k === "personas" ? personasYaml(y) : yamlKey(k, y.data[k]));
      } else if (y.raw[k]) out.push(...y.raw[k]);
    }
    return out.join("\n");
  }
  const isProj = (t) => /^#[-━]\S/.test(t);
  function scanMeta(str, mode) {
    const meta = { date: null, end: null, start: null, endTime: null, tu: false, projects: [], persons: [] };
    const toks = [];
    const re = /\S+/g;
    let m;
    while (m = re.exec(str)) toks.push({ t: m[0], i: m.index });
    let k = 0, found = false;
    const left = [];
    const metaStart = (t) => t[0] === "@" || isProj(t) || parseDateField(t) || parseTimeField(t);
    while (k < toks.length) {
      const t = toks[k].t;
      let d, tm;
      if (!meta.date && (d = parseDateField(t))) {
        meta.date = d.date;
        meta.end = d.end;
        found = true;
        k++;
        continue;
      }
      if (!meta.start && !meta.endTime && !meta.tu && (tm = parseTimeField(t))) {
        Object.assign(meta, tm);
        found = true;
        k++;
        continue;
      }
      if (isProj(t)) {
        meta.projects.push(t);
        found = true;
        k++;
        continue;
      }
      if (t[0] === "@" && t.length > 1) {
        if (mode === "lead") {
          meta.persons.push(t.slice(1).replace(/[.,;:]+$/, ""));
          found = true;
          k++;
          continue;
        }
        const name = [t.slice(1)];
        k++;
        while (k < toks.length && !metaStart(toks[k].t)) {
          name.push(toks[k].t);
          k++;
        }
        meta.persons.push(name.join(" "));
        found = true;
        continue;
      }
      if (mode === "lenient") {
        left.push(t);
        k++;
        continue;
      }
      break;
    }
    return { meta, found, allMeta: k >= toks.length && !left.length, leftover: left.join(" "), restIndex: k < toks.length ? toks[k].i : str.length };
  }
  function parseItemLine(body, lenient) {
    let rest = body, check = null;
    const cm = /^\[([ xX/>-])\]\s?/.exec(rest);
    if (cm) {
      check = /[xX]/.test(cm[1]);
      rest = rest.slice(cm[0].length);
    }
    let doneDate = null, nets = null;
    const dm = /\s*✅\s*(\d{4}-\d{2}-\d{2})\s*$/.exec(rest);
    if (dm) {
      doneDate = dm[1];
      rest = rest.slice(0, dm.index);
    }
    const nm = /\s*📣([^|]*)$/u.exec(rest);
    if (nm) {
      nets = nm[1].split(",").map((s) => s.trim()).filter(Boolean);
      rest = rest.slice(0, nm.index);
    }
    let meta = null, text = "";
    const bar = rest.indexOf("|");
    if (bar >= 0) {
      const r = scanMeta(rest.slice(0, bar), lenient ? "lenient" : "strict");
      if (r.found && (r.allMeta || lenient)) {
        meta = r.meta;
        text = ((r.leftover ? r.leftover + " " : "") + rest.slice(bar + 1).trim()).trim();
      }
    }
    if (!meta) {
      const r = scanMeta(rest, "lead");
      meta = r.meta;
      text = rest.slice(r.restIndex).trim();
    }
    return Object.assign(meta, { check, doneDate, nets, text });
  }
  let seq = 0;
  const newId = () => "i" + (++seq).toString(36);
  function mkItem(o) {
    return Object.assign({ id: newId(), kind: "tarea", done: false, doneDate: null, date: null, end: null, start: null, endTime: null, tu: false, projects: [], persons: [], text: "", nets: null, notes: [] }, o);
  }
  function fmtTimeEvent(it) {
    const s = it.start, e = it.endTime;
    if (s && e) return `${s}-${e}`;
    if (s) return it.tu ? `${s}-?????` : `${s}------`;
    if (e) return `?????-${e}`;
    return it.tu ? "?????-?????" : "-----------";
  }
  function formatItem(it) {
    const meta = [];
    if (it.date) meta.push(it.end ? `${it.date}--${it.end}` : it.date);
    if (it.kind === "evento") meta.push(fmtTimeEvent(it));
    else if (it.start || it.endTime) meta.push(it.start && it.endTime ? `${it.start}-${it.endTime}` : it.start || `?????-${it.endTime}`);
    meta.push(...it.projects);
    for (const p of it.persons) meta.push("@" + p);
    let s = "- " + (it.kind === "evento" ? "" : it.done ? "[x] " : "[ ] ");
    const text = (it.text || "").replace(/\s*\n\s*/g, " ");
    s += meta.length ? meta.join(" ") + " | " + text : text;
    if (it.nets) s += " \u{1F4E3}" + (it.nets.length ? " " + it.nets.join(", ") : "");
    if (it.done && it.doneDate) s += " \u2705 " + it.doneDate;
    return s.replace(/\s+$/, "");
  }
  const SECCIONES = { tareas: "tareas", "en espera": "espera", espera: "espera", difusion: "difusion", calendario: "calendario", "calendario pasado": "pasado", pasado: "pasado", hecho: "hecho", hechas: "hecho" };
  const sectionKind = (t) => SECCIONES[fold(t).replace(/[^a-z ]/g, "").trim()] || null;
  function catsDe(y) {
    const l = y && y.data && Array.isArray(y.data.categorias) ? y.data.categorias : [];
    const out = [];
    for (const c of l) {
      const n = String(c == null ? "" : c).trim();
      if (n && !sectionKind(n) && !out.some((x) => fold(x) === fold(n))) out.push(n);
    }
    return out;
  }
  const DIA_IDX = { lunes: 0, martes: 1, miercoles: 2, jueves: 3, viernes: 4, sabado: 5, domingo: 6 };
  function dayLabelIndex(line) {
    const m = /^\s*=*\s*([a-záéíóúñ]+)(?:\s+\d{1,2})?\s*(?:\([^)]*\))?\s*=*\s*$/i.exec(line);
    if (!m) return -1;
    const k = DIA_IDX[fold(m[1])];
    return k === void 0 ? -1 : k;
  }
  function weekHeadingMonday(line) {
    const m = /^#{2,6}\s+(.+?)\s*·\s*semana del\s+(\d{1,2})\b/i.exec(line);
    if (!m) return null;
    const mes = MESES.indexOf(fold(m[1].split(/[\s-]/)[0]).replace("setiembre", "septiembre")) + 1;
    const y = /(\d{4})/.exec(m[1]);
    if (!mes || !y || !validDate(+y[1], mes, +m[2])) return null;
    const d = ymd(+y[1], mes, +m[2]);
    return dow(d) === 1 ? d : null;
  }
  function itemFromBody(body, sec, today2, ctxDate) {
    const p = parseItemLine(body);
    const cal = sec === "calendario" || sec === "pasado";
    if (cal && !p.date && ctxDate) p.date = ctxDate;
    if (cal && p.check === null && p.date && !p.text && !p.projects.length && !p.persons.length && !p.start && !p.endTime && !p.nets) return null;
    const o = { date: p.date, end: p.end, start: p.start, endTime: p.endTime, tu: p.tu, projects: p.projects, persons: p.persons, text: p.text, nets: p.nets, doneDate: p.doneDate };
    if (sec === "tareas") o.kind = "tarea";
    else if (sec === "espera") o.kind = "espera";
    else if (sec === "difusion") o.kind = "difusion";
    else if (sec === "calendario" || sec === "pasado") o.kind = p.check === null && p.date ? "evento" : "tarea";
    else if (sec === "hecho") o.kind = p.nets ? "difusion" : "tarea";
    if (o.kind === "evento") {
      o.doneDate = null;
    } else {
      o.done = sec === "hecho" ? p.check !== false : p.check === true;
      if (o.done && !o.doneDate) o.doneDate = today2;
      if (!o.done) o.doneDate = null;
    }
    return mkItem(o);
  }
  function parseDoc(src, today2) {
    today2 = today2 || todayISO();
    src = String(src || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
    let fm = "", body = src, l0 = 0;
    if (/^---\n/.test(src)) {
      const m = /\n---[ \t]*(\n|$)/.exec(src.slice(3));
      if (m) {
        fm = src.slice(4, 3 + m.index);
        body = src.slice(3 + m.index + m[0].length);
        l0 = src.slice(0, 3 + m.index + m[0].length).split("\n").length - 1;
      }
    }
    const conLinea = (it, n) => {
      if (it) Object.defineProperty(it, "ln", { value: l0 + n, writable: true, configurable: true });
      return it;
    };
    const doc = { yaml: yamlParse(fm), preamble: [], extra: [], items: [] };
    let sec = null, cur = null, curInd = 0, ctxMon = null, ctxDate = null;
    const indent = (l) => l.replace(/\t/g, "    ").match(/^ */)[0].length;
    const close = () => {
      if (cur) {
        while (cur.notes.length && cur.notes[cur.notes.length - 1] === "") cur.notes.pop();
      }
      cur = null;
    };
    const lines = body.split("\n");
    for (let n = 0; n < lines.length; n++) {
      const line = lines[n];
      if (/^##\s/.test(line)) {
        close();
        const title = line.replace(/^##\s+/, "").replace(/\s+#+\s*$/, "");
        const k = sectionKind(title);
        const cat = k ? null : catsDe(doc.yaml).find((c) => fold(c) === fold(title.trim()));
        sec = k ? { kind: k } : cat ? { kind: "tareas", cat } : { raw: true, title: line, lines: [] };
        ctxMon = null;
        ctxDate = null;
        if (!k && !cat) doc.extra.push(sec);
        continue;
      }
      if (!sec) {
        doc.preamble.push(line);
        continue;
      }
      if (sec.raw) {
        sec.lines.push(line);
        continue;
      }
      if (/^\s*$/.test(line)) {
        if (cur) cur.notes.push("");
        continue;
      }
      const cal = sec.kind === "calendario" || sec.kind === "pasado";
      if (/^#{1,6}\s/.test(line)) {
        close();
        if (cal) {
          ctxMon = weekHeadingMonday(line);
          ctxDate = null;
        }
        continue;
      }
      const bm = /^(\s*)[-*+]\s+(.*)$/.exec(line);
      if (bm && (!cur || indent(line) <= curInd + 1)) {
        close();
        cur = conLinea(itemFromBody(bm[2], sec.kind, today2, ctxDate), n);
        curInd = indent(line);
        if (cur) {
          if (sec.cat && cur.kind === "tarea") cur.cat = sec.cat;
          doc.items.push(cur);
        }
        continue;
      }
      if (cur && /^\s+\S/.test(line)) {
        if (cur.notes.length && cur.notes[cur.notes.length - 1] === "" && !cur.notes.some((n2) => n2 !== "")) cur.notes = [];
        const ex = line.replace(/\t/g, "    ");
        cur.notes.push(ex.slice(Math.min(indent(ex), curInd + 2)));
        continue;
      }
      if (cal) {
        const k = dayLabelIndex(line);
        if (k >= 0) {
          close();
          ctxDate = ctxMon ? addDays(ctxMon, k) : null;
          continue;
        }
      }
      close();
      cur = conLinea(itemFromBody(line.trim(), sec.kind, today2, cal ? ctxDate : null), n);
      if (cur) {
        if (sec.cat && cur.kind === "tarea") cur.cat = sec.cat;
        doc.items.push(cur);
      }
    }
    close();
    for (const it of doc.items) while (it.notes.length && it.notes[0] === "") it.notes.shift();
    while (doc.preamble.length && /^\s*$/.test(doc.preamble[doc.preamble.length - 1])) doc.preamble.pop();
    while (doc.preamble.length && /^\s*$/.test(doc.preamble[0])) doc.preamble.shift();
    for (const e of doc.extra) {
      while (e.lines.length && /^\s*$/.test(e.lines[e.lines.length - 1])) e.lines.pop();
      while (e.lines.length && /^\s*$/.test(e.lines[0])) e.lines.shift();
    }
    return doc;
  }
  const NOMBRE_MES = (m) => MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1);
  function weekHeading(mon) {
    const fri = addDays(mon, 4);
    const [y1, m1, d1] = parts(mon), [y2, m2, d2] = parts(fri);
    let label;
    if (y1 !== y2) label = `${NOMBRE_MES(m1)} ${y1}-${NOMBRE_MES(m2)} ${y2}`;
    else if (m1 !== m2) label = `${NOMBRE_MES(m1)}-${NOMBRE_MES(m2)} ${y1}`;
    else label = `${NOMBRE_MES(m1)} ${y1}`;
    return `### ${label} \xB7 semana del ${pad(d1)} - ${pad(d2)}`;
  }
  const byIndex = (items) => {
    const m = /* @__PURE__ */ new Map();
    items.forEach((it, i) => m.set(it, i));
    return m;
  };
  function sortDated(list, idx) {
    return list.slice().sort((a, b) => {
      if (a.date && b.date) return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || "") < (b.start || "") ? -1 : (a.start || "") > (b.start || "") ? 1 : idx.get(a) - idx.get(b);
      if (a.date) return -1;
      if (b.date) return 1;
      return idx.get(a) - idx.get(b);
    });
  }
  function eventPlace(ev, curMon) {
    return ev.end && ev.end >= curMon && ev.date < curMon ? curMon : ev.date;
  }
  function sortEvents(list, idx, curMon) {
    return list.slice().sort((a, b) => {
      const pa = eventPlace(a, curMon), pb = eventPlace(b, curMon);
      if (pa !== pb) return pa < pb ? -1 : 1;
      const ra = a.end ? 0 : 1, rb = b.end ? 0 : 1;
      if (ra !== rb) return ra - rb;
      const sa = a.start || "", sb = b.start || "";
      if (sa !== sb) return sa < sb ? -1 : 1;
      return idx.get(a) - idx.get(b);
    });
  }
  function writeItem(out, it, pre = "") {
    out.push(pre + formatItem(it));
    for (const n of it.notes) out.push(n === "" ? "" : pre + "  " + n);
  }
  const NOMBRE_DIA = (d) => {
    const n = DIAS[dow(d)];
    return n[0].toUpperCase() + n.slice(1);
  };
  function cursoRange(yaml, today2) {
    const c = parseDateField(String((yaml.data || {}).curso || "").trim());
    if (c && c.end && c.end >= c.date) return c;
    const [y, m] = parts(today2);
    const a = m >= 9 ? y : y - 1;
    return { date: ymd(a, 9, 1), end: ymd(a + 1, 7, 31) };
  }
  function writeWeeks(out, list, curMon, fest, hueco) {
    const byDay = /* @__PURE__ */ new Map();
    for (const ev of list) {
      const d = eventPlace(ev, curMon);
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(ev);
    }
    const dias = [...byDay.keys()].sort();
    if (!dias.length && !hueco) return;
    const first = hueco ? hueco.from : monday(dias[0]);
    let last = dias.length ? dias[dias.length - 1] : first;
    if (hueco && hueco.to > last) last = hueco.to;
    for (let w = monday(first); w <= last; w = addDays(w, 7)) {
      const lines = [];
      for (let k = 0; k < 7; k++) {
        const d = addDays(w, k), evs = byDay.get(d) || [];
        const laborable2 = hueco && k < 5 && !fest.has(d) && d >= hueco.from && d <= hueco.to;
        if (!evs.length && !laborable2) continue;
        lines.push(NOMBRE_DIA(d) + (fest.has(d) ? " (festivo)" : ""));
        if (evs.length) for (const ev of evs) writeItem(lines, ev, "    ");
        else lines.push("    - " + d);
      }
      if (lines.length) out.push(weekHeading(w), "", ...lines, "");
    }
  }
  function serializeDoc(doc, today2) {
    today2 = today2 || todayISO();
    const curMon = monday(today2);
    const idx = byIndex(doc.items);
    const out = ["---", yamlSerialize(doc.yaml), "---", ""];
    out.push(...doc.preamble.length ? doc.preamble : ["# Agenda"], "");
    const open = doc.items.filter((i) => !i.done && i.kind !== "evento");
    const sec = (title, list) => {
      out.push(`## ${title}`, "");
      for (const it of list) writeItem(out, it);
      if (list.length) out.push("");
    };
    const cats = catsDe(doc.yaml), catDe = (i) => i.kind === "tarea" && i.cat ? cats.find((c) => fold(c) === fold(i.cat)) : null;
    sec("Tareas", sortDated(open.filter((i) => i.kind === "tarea" && !catDe(i)), idx));
    sec("En espera", sortDated(open.filter((i) => i.kind === "espera"), idx));
    sec("Difusi\xF3n", sortDated(open.filter((i) => i.kind === "difusion"), idx));
    for (const c of cats) sec(c, sortDated(open.filter((i) => catDe(i) === c), idx));
    const evs = doc.items.filter((i) => i.kind === "evento");
    const fut = evs.filter((e) => (e.end || e.date) >= curMon), past = evs.filter((e) => (e.end || e.date) < curMon);
    const fest = festivosSet((doc.yaml.data || {}).festivos);
    const curso = cursoRange(doc.yaml, today2);
    out.push("## Calendario", "");
    writeWeeks(out, sortEvents(fut, idx, curMon), curMon, fest, curso.end >= curMon ? { from: curMon, to: curso.end } : null);
    for (const e of doc.extra) {
      out.push(e.title, "");
      if (e.lines.length) out.push(...e.lines, "");
    }
    const done = doc.items.filter((i) => i.done && i.kind !== "evento").sort((a, b) => (a.doneDate || "") > (b.doneDate || "") ? -1 : (a.doneDate || "") < (b.doneDate || "") ? 1 : idx.get(a) - idx.get(b));
    sec("Hecho", done);
    out.push("## Calendario pasado", "");
    writeWeeks(out, sortEvents(past, idx, "0000-00-00"), "0000-00-00", fest, null);
    return out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "") + "\n";
  }
  function festivosSet(list) {
    const s = /* @__PURE__ */ new Set();
    for (const f of list || []) {
      const d = parseDateField(String(f).trim());
      if (!d) continue;
      if (!d.end) {
        s.add(d.date);
        continue;
      }
      for (let x = d.date, n = 0; x <= d.end && n < 400; x = addDays(x, 1), n++) s.add(x);
    }
    return s;
  }
  const itemKey = (it) => it.kind + "" + formatItem(it) + "" + it.notes.join("\n");
  function mergeDocs(baseText, oursText, theirsText, today2) {
    const B = parseDoc(baseText, today2), O = parseDoc(oursText, today2), T = parseDoc(theirsText, today2);
    const count = (list) => {
      const m = /* @__PURE__ */ new Map();
      for (const it of list) {
        const k = itemKey(it);
        m.set(k, (m.get(k) || 0) + 1);
      }
      return m;
    };
    const cb = count(B.items), co = count(O.items), ct = count(T.items);
    const want = /* @__PURE__ */ new Map();
    for (const k of /* @__PURE__ */ new Set([...cb.keys(), ...co.keys(), ...ct.keys()])) {
      const b = cb.get(k) || 0, dO = (co.get(k) || 0) - b, dT = (ct.get(k) || 0) - b;
      const r = dO > 0 && dT > 0 ? b + Math.max(dO, dT) : dO < 0 && dT < 0 ? b + Math.min(dO, dT) : b + dO + dT;
      want.set(k, Math.max(0, r));
    }
    const items = [], used = /* @__PURE__ */ new Map();
    for (const list of [T.items, O.items]) {
      for (const it of list) {
        const k = itemKey(it), n = used.get(k) || 0;
        if (n < want.get(k)) {
          items.push(it);
          used.set(k, n + 1);
        }
      }
    }
    const gen = (y, k) => JSON.stringify(y.data[k] ?? null) + (MANAGED.includes(k) ? "" : (y.raw[k] || []).join("\n"));
    const yaml = T.yaml;
    const keys = /* @__PURE__ */ new Set([...B.yaml.order, ...O.yaml.order, ...T.yaml.order, ...MANAGED]);
    for (const k of keys) {
      if (gen(O.yaml, k) !== gen(B.yaml, k)) {
        if (!yaml.order.includes(k)) yaml.order.push(k);
        yaml.data[k] = O.yaml.data[k];
        yaml.raw[k] = O.yaml.raw[k];
      }
    }
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const merged = { yaml, items, preamble: same(O.preamble, B.preamble) ? T.preamble : O.preamble, extra: same(O.extra, B.extra) ? T.extra : O.extra };
    return serializeDoc(merged, today2);
  }
  const WD = { lunes: 1, lun: 1, martes: 2, miercoles: 3, mie: 3, jueves: 4, jue: 4, viernes: 5, vie: 5, sabado: 6, sab: 6, domingo: 0, dom: 0 };
  const MON = { ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, sep: 9, sept: 9, septiembre: 9, setiembre: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12 };
  const R_MES = "(ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sept?(?:iembre)?|setiembre|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)";
  const R_WD = "(lunes|lun|martes|miercoles|mie|jueves|jue|viernes|vie|sabado|sab|domingo|dom)";
  const NO_FECHA_ANTES = /(?:^|[^a-z0-9])(sesion|sesiones|modulo|parte|fase|grupo|nivel|tema|unidad|pagina|pag|ej|ejercicio|curso|n[º°o]?|num)\.?\s*$/;
  function nextFrom(today2, y, m, d) {
    if (y) {
      if (y < 100) y += 2e3;
      return validDate(y, m, d) ? ymd(y, m, d) : null;
    }
    const [ty] = parts(today2);
    for (const yy of [ty, ty + 1]) {
      if (!validDate(yy, m, d)) continue;
      const c = ymd(yy, m, d);
      if (diffDays(today2, c) >= -60) return c;
    }
    return validDate(ty + 1, m, d) ? ymd(ty + 1, m, d) : null;
  }
  function findDate(f, today2) {
    const cands = [];
    const add = (re, fn) => {
      re.lastIndex = 0;
      let m;
      while (m = re.exec(f)) {
        const r = fn(m);
        if (r) cands.push(Object.assign({ from: m.index, to: m.index + m[0].length }, r));
        if (!re.global) break;
      }
    };
    const B = "(?<![\\w/])", E = "(?![\\w/])";
    add(new RegExp(`${B}(?:del?\\s+)?(\\d{1,2})\\s*(?:-|al|a)\\s*(\\d{1,2})\\s+(?:de\\s+)?${R_MES}${E}`, "g"), (m) => {
      const mo = MON[m[3]];
      const a = nextFrom(today2, 0, mo, +m[1]);
      const b = a && nextFrom(a, 0, mo, +m[2]);
      return a && b && b >= a ? { date: a, end: b, rank: 3 } : null;
    });
    add(new RegExp(`${B}(?:del?\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\s*(?:-|al|a|hasta)\\s*(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?${E}`, "g"), (m) => {
      const a = nextFrom(today2, m[3] && +m[3], +m[2], +m[1]);
      const b = a && nextFrom(a, m[6] && +m[6], +m[5], +m[4]);
      return a && b && b >= a ? { date: a, end: b, rank: 3 } : null;
    });
    add(new RegExp(`${B}(\\d{4})-(\\d{2})-(\\d{2})${E}`, "g"), (m) => {
      const d = normDate(m[0]);
      return d ? { date: d, rank: 2 } : null;
    });
    add(new RegExp(`${B}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?${E}`, "g"), (m) => {
      if (NO_FECHA_ANTES.test(f.slice(0, m.index))) return null;
      const d = nextFrom(today2, m[3] && +m[3], +m[2], +m[1]);
      return d ? { date: d, rank: 2 } : null;
    });
    add(new RegExp(`${B}(?:el\\s+)?(\\d{1,2})\\s+(?:de\\s+)?${R_MES}(?:\\s+(?:de\\s+)?(\\d{4}))?${E}`, "g"), (m) => {
      const d = nextFrom(today2, m[3] && +m[3], MON[m[2]], +m[1]);
      return d ? { date: d, rank: 2 } : null;
    });
    add(/(?<![\w])pasado\s+manana(?![\w])/g, () => ({ date: addDays(today2, 2), rank: 2 }));
    add(/(?<![\w])(?<!la\s)(?<!esta\s)(?<!pasado\s)manana(?![\w])/g, () => ({ date: addDays(today2, 1), rank: 1 }));
    add(/(?<![\w])hoy(?![\w])/g, () => ({ date: today2, rank: 1 }));
    add(/(?<![\w])en\s+(\d{1,3})\s+(dias?|semanas?)(?![\w])/g, (m) => ({ date: addDays(today2, +m[1] * (m[2][0] === "s" ? 7 : 1)), rank: 1 }));
    add(/(?<![\w])(?:la\s+)?(?:proxima\s+semana|semana\s+que\s+viene)(?![\w])/g, () => ({ date: addDays(monday(today2), 7), rank: 1 }));
    add(new RegExp(`(?<![\\w])(?:(?:el|este|esta|proximo|proxima)\\s+)?${R_WD}(?:\\s+que\\s+viene)?(?![\\w])`, "g"), (m) => {
      const w = WD[m[1]];
      let n = (w - dow(today2) + 7) % 7;
      if (n === 0) n = 7;
      return { date: addDays(today2, n), rank: 1 };
    });
    if (!cands.length) return null;
    cands.sort((a, b) => b.rank - a.rank || a.from - b.from || b.to - b.from - (a.to - a.from));
    return cands[0];
  }
  function findTime(f) {
    const tries = [
      [/(?<![\w:])(?:de\s+)?(\d{1,2}):(\d{2})\s*(?:-|a|hasta)\s*(\d{1,2})(?::(\d{2}))?\s*h?(?![\w:])/g, (m) => ({ start: normHM(`${m[1]}:${m[2]}`), endTime: normHM(`${m[3]}:${m[4] || "00"}`) })],
      [/(?<![\w:])(\d{1,2})h\s*(?:-|a)\s*(\d{1,2})h(?![\w])/g, (m) => ({ start: normHM(`${m[1]}:00`), endTime: normHM(`${m[2]}:00`) })],
      [/(?<![\w:])(?:a\s+las\s+)?(\d{1,2}):(\d{2})(?![\w:])/g, (m) => ({ start: normHM(`${m[1]}:${m[2]}`) })],
      [/(?<![\w:])a\s+las\s+(\d{1,2})h(?![\w])/g, (m) => ({ start: normHM(`${m[1]}:00`) })],
      [/(?<![\w])a\s+las\s+(\d{1,2})(?![\w:])/g, (m) => ({ start: normHM(`${m[1]}:00`) })]
    ];
    for (const [re, fn] of tries) {
      re.lastIndex = 0;
      const m = re.exec(f);
      if (m) {
        const r = fn(m);
        if (r.start && (r.endTime !== null || !("endTime" in r))) return Object.assign({ from: m.index, to: m.index + m[0].length }, r);
      }
    }
    return null;
  }
  function cut(s, spans) {
    spans = spans.filter(Boolean).sort((a, b) => b.from - a.from);
    for (const sp of spans) s = s.slice(0, sp.from) + " " + s.slice(sp.to);
    return s.replace(/\s{2,}/g, " ").trim();
  }
  function extendBack(f, sp) {
    const m = /(?:^|\s)(para\s+el|para\s+la|para|antes\s+del|antes\s+de|hasta\s+el|desde\s+el|el|la|del|de)\s*$/.exec(f.slice(0, sp.from));
    if (m) sp.from = m.index + (m[0][0] === " " ? 1 : 0);
    return sp;
  }
  const uniqTags = (a) => [...new Set(a)];
  function parseQuick(input, ctx) {
    ctx = ctx || {};
    const today2 = ctx.today || todayISO();
    const out = { text: "", date: null, end: null, start: null, endTime: null, projects: [], persons: [], destacado: false, url: null, spans: [] };
    let s = String(input || "");
    s = s.replace(/(^|\s)(#[-━][^\s,;]+)/g, (m0, sp, code) => {
      out.projects.push(code);
      return sp;
    });
    const pers = ctx.persons || [];
    s = s.replace(/(^|\s)@([^\s@#,;:]+)/g, (m0, sp, w) => {
      const fw = fold(w);
      const hits = pers.filter((p) => fold(p).split(/[\s·/]+/).some((x) => x.startsWith(fw)) || foldKey(p).startsWith(foldKey(w)));
      out.persons.push(hits.length === 1 ? hits[0] : w);
      return sp;
    });
    s = s.replace(/(^|\s)!(?=\s|$)/g, (m0, sp) => {
      out.destacado = true;
      return sp;
    });
    const um = /https?:\/\/\S+/.exec(s);
    if (um) out.url = um[0];
    const f = fold(s);
    const spans = [];
    if (!ctx.ignoreDate) {
      const d = findDate(f, today2);
      if (d) {
        out.date = d.date;
        out.end = d.end || null;
        spans.push(extendBack(f, d));
        out.spans.push({ type: "fecha", text: s.slice(d.from, d.to).trim() });
      }
    }
    if (!ctx.ignoreTime) {
      let fT = f;
      if (spans.length) {
        const sp = spans[0];
        fT = f.slice(0, sp.from) + " ".repeat(sp.to - sp.from) + f.slice(sp.to);
      }
      const t = findTime(fT);
      if (t) {
        out.start = t.start;
        out.endTime = t.endTime || null;
        spans.push(t);
        out.spans.push({ type: "hora", text: s.slice(t.from, t.to).trim() });
      }
    }
    out.text = cut(s, spans).replace(/\s+([,.;:])/g, "$1");
    const tiposCfg = new Map(Object.keys(ctx.tipos || {}).map((k) => [fold(k), k]));
    const tags = [];
    out.text = out.text.replace(/(^|\s)#([^\s#\-━][^\s#]*)/g, (m0, sp, t) => {
      const k = tiposCfg.get(fold(t));
      if (!k) return m0;
      tags.push("#" + k);
      return sp;
    }).replace(/\s{2,}/g, " ").trim();
    const tieneTipo = tags.length > 0;
    let kind = ctx.kind || null;
    if (!kind) {
      const empiezaUrl = /^\s*https?:\/\//.test(String(input));
      if (out.end || out.start && out.endTime || tieneTipo) kind = "evento";
      else if (empiezaUrl && (!ctx.tabKind || ctx.tabKind === "tarea")) kind = "difusion";
      else kind = ctx.tabKind || "tarea";
    }
    out.kind = kind;
    if (!out.date && (kind === "evento" || ctx.forceDate || out.start && kind !== "espera")) out.date = ctx.defaultDate || today2;
    if (out.destacado && out.text && !/^==.*==$/.test(out.text)) out.text = `==${out.text}==`;
    if (tags.length) out.text = (uniqTags(tags).join(" ") + " " + out.text).trim();
    return out;
  }
  function fuzzyScore(q, target) {
    q = foldKey(q);
    const t = foldKey(target);
    if (!q) return 1;
    const i0 = t.indexOf(q);
    if (i0 === 0) return 1e3 - t.length;
    if (i0 > 0) return 800 - i0 - t.length / 10;
    let ti = 0, score = 0, run = 0, first = -1;
    for (const ch of q) {
      const j = t.indexOf(ch, ti);
      if (j < 0) return 0;
      if (first < 0) first = j;
      run = j === ti ? run + 1 : 0;
      score += 10 + run * 6 - Math.min(j - ti, 8);
      ti = j + 1;
    }
    return Math.max(1, score - first * 2 - t.length / 10);
  }
  const Core = {
    DIAS,
    DIAS_C,
    MESES,
    MESES_C,
    pad,
    ymd,
    addDays,
    diffDays,
    dow,
    monday,
    todayISO,
    parts,
    validDate,
    normDate,
    normHM,
    parseDateField,
    parseTimeField,
    fechaLarga,
    fechaCorta,
    fold,
    foldKey,
    catsDe,
    yamlParse,
    yamlSerialize,
    yamlKey,
    yQuote,
    MANAGED,
    parseItemLine,
    formatItem,
    mkItem,
    newId,
    parseDoc,
    serializeDoc,
    weekHeading,
    weekHeadingMonday,
    dayLabelIndex,
    cursoRange,
    festivosSet,
    mergeDocs,
    itemKey,
    parseQuick,
    findDate,
    findTime,
    fuzzyScore,
    sectionKind
  };
  root.Core = Core;
})(__raiz);
var C = __raiz.Core;
var agenda_core_default = C;

// src/rutas.js
var dentroDe = (ruta, base) => !!ruta && !!base && (ruta === base || ruta.startsWith(`${base}/`));
var rutaTrasMover = (ruta, desde, hasta) => dentroDe(ruta, desde) ? hasta + ruta.slice(desde.length) : null;

// src/agenda-edits.js
var S = { doc: null };
var Archivo = { texto: "" };
var FEST = /* @__PURE__ */ new Set();
var today = () => agenda_core_default.todayISO();
var cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
function preparar(texto, doc) {
  Archivo.texto = texto;
  S.doc = doc || agenda_core_default.parseDoc(texto, today());
  FEST = agenda_core_default.festivosSet((S.doc.yaml.data || {}).festivos);
  return S.doc;
}
function insercion(it, L0, notas = []) {
  const L = L0 || Archivo.texto.split("\n");
  const e = insercionBase(it, L);
  const k = e.nuevas.findIndex((x) => x.trim() === e.linea.trim());
  if (notas.length && k >= 0) {
    const ni = e.nuevas[k].match(/^ */)[0];
    e.nuevas.splice(k + 1, 0, ...notas.map((l) => l.trim() ? ni + l : l));
  }
  e.ir = e.l0 + Math.max(0, k);
  return e;
}
function insercionBase(it, L) {
  const linea = agenda_core_default.formatItem(it);
  const secs = [];
  L.forEach((l, i) => {
    if (/^##\s/.test(l)) {
      const t = l.replace(/^##\s+/, "").replace(/\s+#+\s*$/, "");
      secs.push({ k: agenda_core_default.sectionKind(t), t: agenda_core_default.fold(t.trim()), i });
    }
  });
  const finTexto = L.length && L[L.length - 1] === "" ? L.length - 1 : L.length;
  const finSec = (i) => {
    const n = secs.find((x) => x.i > i);
    return n ? n.i : finTexto;
  };
  const sinBlancosAl = (desde, hasta) => {
    let e = hasta;
    while (e - 1 > desde && !L[e - 1].trim()) e--;
    return e;
  };
  const ed = (l0, l1, nuevas) => ({ l0, l1, antes: L.slice(l0, l1), nuevas, linea, total: L.length, previa: l0 > 0 ? L[l0 - 1] : null, siguiente: l1 < L.length ? L[l1] : null });
  if (it.kind !== "evento") {
    const key = { tarea: "tareas", espera: "espera", difusion: "difusion" }[it.kind] || "tareas";
    const cat = it.kind === "tarea" && it.cat ? agenda_core_default.catsDe(S.doc.yaml).find((c) => agenda_core_default.fold(c) === agenda_core_default.fold(it.cat)) : null;
    const s = cat ? secs.find((x) => !x.k && x.t === agenda_core_default.fold(cat)) : secs.find((x) => x.k === key);
    if (!s) {
      const sig = secs.find((x) => x.k === "calendario" || x.k === "hecho" || x.k === "pasado");
      const at = sig ? sig.i : finTexto;
      const pre = at > 0 && L[at - 1].trim() ? [""] : [];
      return ed(at, at, [...pre, "## " + (cat || { tareas: "Tareas", espera: "En espera", difusion: "Difusi\xF3n" }[key]), "", linea, ""]);
    }
    const end2 = finSec(s.i);
    let last = -1;
    for (let i = s.i + 1; i < end2; i++) if (L[i].trim()) last = i;
    if (last >= 0) return ed(last + 1, last + 1, [linea]);
    let l1 = s.i + 1;
    while (l1 < end2 && !L[l1].trim()) l1++;
    return ed(s.i + 1, l1, ["", linea, ""]);
  }
  const D = it.date, mon = agenda_core_default.monday(D), k = (agenda_core_default.dow(D) + 6) % 7;
  const ind = "    " + linea;
  const dia = cap(agenda_core_default.DIAS[agenda_core_default.dow(D)]) + (FEST.has(D) ? " (festivo)" : "");
  const cal = secs.find((x) => x.k === "calendario");
  if (!cal) {
    const sig = secs.find((x) => x.k === "hecho" || x.k === "pasado");
    const at = sig ? sig.i : finTexto;
    const pre = at > 0 && L[at - 1].trim() ? [""] : [];
    return ed(at, at, [...pre, "## Calendario", "", agenda_core_default.weekHeading(mon), "", dia, ind, ""]);
  }
  const end = finSec(cal.i);
  const weeks = [];
  for (let i = cal.i + 1; i < end; i++) if (/^#{3,6}\s/.test(L[i])) weeks.push({ i, mon: agenda_core_default.weekHeadingMonday(L[i]) });
  const w = weeks.find((x) => x.mon === mon);
  if (!w) {
    const sig = weeks.find((x) => x.mon && x.mon > mon);
    const at = sig ? sig.i : sinBlancosAl(cal.i, end);
    const pre = L[at - 1] && L[at - 1].trim() ? [""] : [];
    return ed(at, at, [...pre, agenda_core_default.weekHeading(mon), "", dia, ind, ...sig ? [""] : []]);
  }
  const wEnd = (weeks.find((x) => x.i > w.i) || { i: end }).i;
  const dias = [];
  for (let i = w.i + 1; i < wEnd; i++) {
    if (/^\s/.test(L[i])) continue;
    const kk = agenda_core_default.dayLabelIndex(L[i]);
    if (kk >= 0) dias.push({ i, k: kk });
  }
  const dl = dias.find((x) => x.k === k);
  if (!dl) {
    const sig = dias.find((x) => x.k > k);
    const at = sig ? sig.i : sinBlancosAl(w.i, wEnd);
    return ed(at, at, [dia, ind]);
  }
  const dEnd = sinBlancosAl(dl.i, (dias.find((x) => x.i > dl.i) || { i: wEnd }).i);
  const items = [];
  for (let i = dl.i + 1; i < dEnd; i++) if (/^ {0,5}[-*+]\s/.test(L[i])) items.push(i);
  if (items.length === 1 && new RegExp("^\\s*[-*+]\\s+" + D + "\\s*$").test(L[items[0]])) return ed(items[0], items[0] + 1, [ind]);
  const clave2 = (x) => (/^\s*[-*+]\s+\d{4}-\d{2}-\d{2}--\d{4}-\d{2}-\d{2}/.test(x) ? "0" : "1") + ((/^\s*[-*+]\s+(?:\d{4}-\d{2}-\d{2}(?:--\d{4}-\d{2}-\d{2})?\s+)?(\d{1,2}:\d{2})/.exec(x) || [])[1] || "").padStart(5, "0").replace(/^0+$/, "");
  const mia = clave2(ind);
  const antesDe = items.find((i) => !new RegExp("^\\s*[-*+]\\s+" + D + "\\s*$").test(L[i]) && clave2(L[i]) > mia);
  return ed(antesDe ?? dEnd, antesDe ?? dEnd, [ind]);
}
var indentDe = (l) => l.replace(/\t/g, "    ").match(/^ */)[0].length;
var aplicarEd = (L, e) => L.slice(0, e.l0).concat(e.nuevas, L.slice(e.l1));
var secDe = (l) => agenda_core_default.sectionKind(l.replace(/^##\s+/, "").replace(/\s+#+\s*$/, ""));
function bloqueDe(L, ln) {
  const ind = indentDe(L[ln]);
  let e = ln + 1, ult = ln;
  while (e < L.length) {
    const l = L[e];
    if (!l.trim()) {
      e++;
      continue;
    }
    if (indentDe(l) > ind && !/^#{1,6}\s/.test(l)) {
      ult = e;
      e++;
    } else break;
  }
  return [ln, ult + 1];
}
var RE_SUB = /^(\s*)[-*+]\s+\[([ xX])\]\s?(.*)$/;
function subsDe(lineas) {
  const out = [], pila = [];
  lineas.forEach((l, i) => {
    const m = RE_SUB.exec(String(l).replace(/\t/g, "    "));
    if (!m) return;
    const ind = m[1].length;
    while (pila.length && pila[pila.length - 1] >= ind) pila.pop();
    pila.push(ind);
    out.push({ i, ind, nivel: pila.length, done: m[2] !== " ", text: m[3].trim() });
  });
  return out;
}
function subsEnArchivo(L, it) {
  if (it.ln == null || L[it.ln] == null) return [];
  const [a, b] = bloqueDe(L, it.ln);
  const subs = subsDe(L.slice(a + 1, b));
  subs.forEach((s, k) => {
    s.ln = a + 1 + s.i;
    let j = k + 1;
    while (j < subs.length && subs[j].ind > s.ind) j++;
    s.fin = a + 1 + subs[j - 1].i + 1;
  });
  return subs;
}
function enCalendario(L, i) {
  for (let j = i; j >= 0; j--) if (/^##\s/.test(L[j])) {
    const k = secDe(L[j]);
    return k === "calendario" || k === "pasado";
  }
  return false;
}
function diaDeLinea(L, i) {
  for (let j = i; j >= 0; j--) {
    const l = L[j];
    if (/^#/.test(l)) return null;
    if (!l.trim() || /^\s/.test(l)) continue;
    const k = agenda_core_default.dayLabelIndex(l);
    if (k < 0) return null;
    for (let h = j - 1; h >= 0; h--) {
      if (/^#{3,6}\s/.test(L[h])) {
        const mon = agenda_core_default.weekHeadingMonday(L[h]);
        return mon ? { i: j, d: agenda_core_default.addDays(mon, k) } : null;
      }
      if (/^##\s/.test(L[h])) return null;
    }
    return null;
  }
  return null;
}
function laborable(d) {
  const T = today(), cr = agenda_core_default.cursoRange(S.doc.yaml, T), k = (agenda_core_default.dow(d) + 6) % 7;
  return k < 5 && !FEST.has(d) && d >= agenda_core_default.monday(T) && d <= cr.end;
}
function notasRel(L, a, b) {
  const ind = indentDe(L[a]);
  return L.slice(a + 1, b).map((l) => l.trim() ? l.replace(/\t/g, "    ").slice(Math.min(ind, indentDe(l))) : l);
}
function quitar(L, it) {
  const [a, b] = bloqueDe(L, it.ln);
  const notas = notasRel(L, a, b);
  const L2 = L.slice(0, a).concat(L.slice(b));
  let dia = null;
  if (it.kind === "evento" && enCalendario(L, a)) {
    dia = diaDeLinea(L, a);
    if (dia && !/^\s+\S/.test(L2[dia.i + 1] || "")) {
      if (laborable(dia.d)) L2.splice(dia.i + 1, 0, "    - " + dia.d);
      else {
        L2.splice(dia.i, 1);
        dia.borrado = true;
      }
    }
  }
  return { L2, a, notas, dia };
}
function diffLineas(L, L2) {
  let i = 0;
  while (i < L.length && i < L2.length && L[i] === L2[i]) i++;
  let j = 0;
  while (j < L.length - i && j < L2.length - i && L[L.length - 1 - j] === L2[L2.length - 1 - j]) j++;
  const l1 = L.length - j;
  if (i === l1 && i === L2.length - j) return null;
  return { l0: i, l1, antes: L.slice(i, l1), nuevas: L2.slice(i, L2.length - j), total: L.length, previa: i > 0 ? L[i - 1] : null, siguiente: l1 < L.length ? L[l1] : null };
}
function editarVisor(it, a, v) {
  const L = Archivo.texto.split("\n"), T = today();
  if (it.ln == null || L[it.ln] == null) return null;
  const x = Object.assign(agenda_core_default.mkItem({}), it);
  const mover = () => {
    const q = quitar(L, it);
    const e = insercion(x, q.L2, q.notas);
    return { L2: aplicarEd(q.L2, e), ir: e.ir };
  };
  if (a === "subt" || a === "subdel" || a === "subadd" || a === "subtxt") {
    const [b0, b1] = bloqueDe(L, it.ln), subs = subsEnArchivo(L, it), L2 = L.slice();
    const s = v && v.ln != null ? subs.find((z) => z.ln === v.ln) : null;
    const limpio = (t) => String(t || "").replace(/\s*\n\s*/g, " ").trim();
    if (a === "subadd") {
      const txt = limpio(v.text);
      if (!txt) return null;
      if (v.ln != null && !s) return null;
      const ind = s ? s.ind + 4 : subs.length ? Math.min(...subs.map((z) => z.ind)) : indentDe(L[b0]) + 4;
      const at = s ? s.fin : subs.length ? subs[subs.length - 1].ln + 1 : b0 + 1;
      L2.splice(at, 0, " ".repeat(ind) + "- [ ] " + txt);
      return { L2, ir: at };
    }
    if (!s) return null;
    if (a === "subdel") {
      L2.splice(s.ln, s.fin - s.ln);
      return { L2, ir: it.ln };
    }
    if (a === "subtxt") {
      const txt = limpio(v.text);
      if (!txt) return null;
      L2[s.ln] = L[s.ln].replace(RE_SUB, (m, sp, x2) => `${sp}- [${x2}] ${txt}`);
      return { L2, ir: s.ln };
    }
    const hecha = !s.done;
    for (const z of subs) if (z.ln === s.ln || hecha && z.ln > s.ln && z.ln < s.fin) L2[z.ln] = L[z.ln].replace(/\[[ xX]\]/, hecha ? "[x]" : "[ ]");
    return { L2, ir: s.ln };
  }
  switch (a) {
    case "hoy":
    case "manana":
    case "lunes":
    case "semana":
    case "fecha": {
      const nd = a === "hoy" ? T : a === "manana" ? agenda_core_default.addDays(T, 1) : a === "lunes" ? nextMonday() : a === "semana" ? agenda_core_default.addDays(it.date && it.date > T ? it.date : T, 7) : v;
      if (!nd) return null;
      if (x.kind === "evento") shiftEvent(x, nd);
      else {
        if (x.kind === "espera") x.kind = "tarea";
        x.date = nd;
        x.done = false;
        x.doneDate = null;
      }
      break;
    }
    case "sinfecha":
      if (x.kind === "evento") return null;
      x.date = null;
      x.start = null;
      x.endTime = null;
      if (x.kind === "espera") x.kind = "tarea";
      break;
    case "hora":
      x.start = v.start || null;
      x.endTime = v.start ? v.end || null : null;
      break;
    case "tipo":
      if (String(v).startsWith("cat:")) {
        setKind(x, "tarea");
        x.cat = v.slice(4);
      } else {
        setKind(x, v);
        delete x.cat;
      }
      break;
    case "evento":
      setKind(x, "evento");
      break;
    case "desmarcar":
      x.done = false;
      x.doneDate = null;
      break;
    case "texto":
      Object.assign(x, v);
      break;
    case "cuenta": {
      const sin = String(x.text || "").replace(/(^|\s)#countdown(?=\s|$)/gi, " ").replace(/\s{2,}/g, " ").trim();
      if (v.on) {
        x.date = v.date;
        x.end = v.end;
        x.text = (sin + " #countdown").trim();
      } else x.text = sin;
      break;
    }
    case "hecha": {
      x.done = true;
      x.doneDate = T;
      const q = quitar(L, it), L1 = q.L2, linea = agenda_core_default.formatItem(x);
      const h = L1.findIndex((l) => /^##\s/.test(l) && secDe(l) === "hecho");
      if (h < 0) {
        const p2 = L1.findIndex((l) => /^##\s/.test(l) && secDe(l) === "pasado");
        const at = p2 >= 0 ? p2 : L1[L1.length - 1] === "" ? L1.length - 1 : L1.length;
        const pre = at > 0 && L1[at - 1].trim() ? [""] : [];
        return { L2: L1.slice(0, at).concat(pre, ["## Hecho", "", linea, ...q.notas, ""], L1.slice(at)), ir: at + pre.length + 2 };
      }
      let p = h + 1;
      while (p < L1.length && !L1[p].trim()) p++;
      if (p >= L1.length || /^##\s/.test(L1[p])) return { L2: L1.slice(0, h + 1).concat(["", linea, ...q.notas, ""], L1.slice(p)), ir: h + 2 };
      return { L2: L1.slice(0, p).concat([linea, ...q.notas], L1.slice(p)), ir: p };
    }
    case "duplicar": {
      const [d0, d1] = bloqueDe(L, it.ln);
      return { L2: L.slice(0, d1).concat(L.slice(d0, d1), L.slice(d1)), ir: d1 };
    }
    case "duplicaren": {
      if (!v) return null;
      const [d0, d1] = bloqueDe(L, it.ln);
      if (x.kind === "evento") shiftEvent(x, v);
      else x.date = v;
      x.done = false;
      x.doneDate = null;
      const e = insercion(x, L, notasRel(L, d0, d1));
      return { L2: aplicarEd(L, e), ir: e.ir };
    }
    case "eliminar": {
      const q = quitar(L, it);
      if (q.dia) return { L2: q.L2, ir: Math.min(q.dia.i, q.L2.length - 1) };
      return { L2: q.L2, ir: q.a < q.L2.length && q.L2[q.a].trim() ? q.a : Math.max(0, q.a - 1) };
    }
    default:
      return null;
  }
  if (a === "texto" || x.kind === it.kind && x.kind !== "evento" && x.done === it.done && (x.cat || "") === (it.cat || "")) {
    const L2 = L.slice();
    L2[it.ln] = L[it.ln].match(/^\s*/)[0] + agenda_core_default.formatItem(x);
    return { L2, ir: it.ln };
  }
  return mover();
}
function editarVarias(its, a, v) {
  const t0 = Archivo.texto, d0 = S.doc, claves = its.map((it) => agenda_core_default.itemKey(it));
  let txt = t0, n = 0;
  try {
    for (const k of claves) {
      const d = agenda_core_default.parseDoc(txt, today());
      const x = d.items.find((i) => agenda_core_default.itemKey(i) === k);
      if (!x) continue;
      Archivo.texto = txt;
      S.doc = d;
      const r = editarVisor(x, a, v);
      if (!r) continue;
      txt = r.L2.join("\n");
      n++;
    }
  } finally {
    Archivo.texto = t0;
    S.doc = d0;
  }
  return n ? { L2: txt.split("\n"), n } : null;
}
var nextMonday = () => agenda_core_default.addDays(agenda_core_default.monday(today()), 7);
function shiftEvent(it, d) {
  if (it.end) {
    const n = agenda_core_default.diffDays(it.date, it.end);
    it.date = d;
    it.end = agenda_core_default.addDays(d, n);
  } else it.date = d;
}
function setKind(it, k) {
  if (k === it.kind) return;
  if (k === "evento") {
    it.date = it.date || today();
    it.done = false;
    it.doneDate = null;
  }
  if (it.kind === "evento") it.end = null;
  if (k === "espera") it.date = it.date || today();
  if (k !== "difusion") it.nets = null;
  it.kind = k;
}
function lineaEditable(it) {
  const meta = [...it.projects, ...it.persons.map((p) => "@" + p)];
  let t = meta.length ? meta.join(" ") + " | " + (it.text || "") : it.text || "";
  if (it.nets) t += " \u{1F4E3}" + (it.nets.length ? " " + it.nets.join(", ") : "");
  return t.trim();
}
function leerEditable(it, v) {
  const ft = agenda_core_default.formatItem(Object.assign(agenda_core_default.mkItem({}), it, { projects: [], persons: [], text: "", nets: null, done: false, doneDate: null }));
  const pre = ft.replace(/^-\s*(\[[ xX]\]\s*)?/, "").replace(/\s*\|\s*$/, "").trim();
  const r = agenda_core_default.parseItemLine((pre ? pre + " " : "") + v.replace(/\s*\n\s*/g, " ").trim());
  return { projects: r.projects, persons: r.persons, text: r.text, nets: r.nets };
}
function accion(texto, doc, it, a, v) {
  preparar(texto, doc);
  const L = texto.split("\n");
  const r = editarVisor(it, a, v);
  if (!r) return null;
  const d = diffLineas(L, r.L2);
  if (d) d.ir = r.ir;
  return d;
}
function acciones(texto, doc, its, a, v) {
  preparar(texto, doc);
  const L = texto.split("\n");
  const r = editarVarias(its, a, v);
  const d = r && diffLineas(L, r.L2);
  if (d) d.ir = d.l0;
  return d;
}
function insertar(texto, doc, it, notas = []) {
  preparar(texto, doc);
  const e = insercion(it, null, notas);
  return e;
}
function subtareas(texto, doc, it) {
  preparar(texto, doc);
  return subsEnArchivo(texto.split("\n"), it);
}
function editable(it) {
  return lineaEditable(it);
}
function leerTexto(it, v) {
  return leerEditable(it, v);
}
var yCat = (n) => /^[\s\-?#&*!|>'"%@`\[{]|[:#]\s|[:\s]$|^$/.test(n) ? JSON.stringify(n) : n;
function textoConCategorias(L, lista, ren, borrar) {
  const L2 = L.slice();
  const idxSec = (n) => L2.findIndex((l) => /^##\s/.test(l) && !secDe(l) && agenda_core_default.fold(l.replace(/^##\s+/, "").replace(/\s+#+\s*$/, "").trim()) === agenda_core_default.fold(n));
  if (ren) {
    const i = idxSec(ren[0]);
    if (i >= 0) L2[i] = "## " + ren[1];
  }
  if (borrar) {
    const i = idxSec(borrar);
    if (i >= 0) {
      let j = i + 1;
      while (j < L2.length && !L2[j].trim()) j++;
      if (j < L2.length && !/^##\s/.test(L2[j])) return null;
      L2.splice(i, j - i);
    }
  }
  const bloque = lista.length ? ["categorias:", ...lista.map((n) => "  - " + yCat(n))] : [];
  if (L2[0] !== "---" || L2.indexOf("---", 1) < 0) return lista.length ? ["---", ...bloque, "---", ""].concat(L2) : L2;
  const fin = L2.indexOf("---", 1);
  let k = -1;
  for (let i = 1; i < fin; i++) if (/^categorias\s*:/.test(L2[i])) {
    k = i;
    break;
  }
  if (k < 0) L2.splice(fin, 0, ...bloque);
  else {
    let e = k + 1;
    while (e < fin && /^\s+\S/.test(L2[e])) e++;
    L2.splice(k, e - k, ...bloque);
  }
  return L2;
}
function categorias(texto, doc, op) {
  preparar(texto, doc);
  const y = S.doc.yaml?.data || {};
  const crudo = Array.isArray(y.categorias) ? y.categorias.map((x) => String(x ?? "").trim()).filter(Boolean) : [];
  const propias = agenda_core_default.catsDe(S.doc.yaml);
  let lista = crudo.slice();
  for (const c of propias) if (!lista.some((x) => agenda_core_default.fold(x) === agenda_core_default.fold(c))) lista.push(c);
  const igual = (a, b) => agenda_core_default.fold(a) === agenda_core_default.fold(b);
  let ren = null, borrar = null;
  if (op.tipo === "crear") lista.push(op.nombre);
  else if (op.tipo === "renombrar") {
    lista = lista.map((x) => igual(x, op.nombre) ? op.nuevo : x);
    ren = [op.nombre, op.nuevo];
  } else if (op.tipo === "borrar") {
    lista = lista.filter((x) => !igual(x, op.nombre));
    borrar = op.nombre;
  } else if (op.tipo === "mover") {
    const i = lista.findIndex((x) => igual(x, op.nombre));
    let j = i + op.paso;
    while (j >= 0 && j < lista.length && agenda_core_default.sectionKind(lista[j])) j += op.paso;
    if (i < 0 || j < 0 || j >= lista.length) return { error: "Ya est\xE1 en el extremo." };
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  const L = texto.split("\n");
  const L2 = textoConCategorias(L, lista, ren, borrar);
  if (!L2) return { error: "Esa secci\xF3n tiene l\xEDneas en el .md: vac\xEDala antes de borrarla." };
  const d = diffLineas(L, L2);
  if (d) d.ir = d.l0;
  return d;
}

// src/modelo.js
var hoy = () => agenda_core_default.todayISO();
var covers = (it, d) => it.date && it.date <= d && (it.end || it.date) >= d;
var isPeriod = (it) => it.kind === "evento" && it.end && !it.start && !it.endTime;
var plain = (t) => String(t || "").replace(/==/g, "").replace(/\s+/g, " ").trim();
var byTime = (a, b) => (a.start || "") < (b.start || "") ? -1 : (a.start || "") > (b.start || "") ? 1 : 0;
var byDate = (a, b) => (a.date || "9") < (b.date || "9") ? -1 : (a.date || "9") > (b.date || "9") ? 1 : byTime(a, b);
var shortCode = (c) => c.replace(/^#[-━]/, "").replace(/[·\-━_]+$/, "") || c;
var clavePer = (p) => [agenda_core_default.fold(plain(p.text)), p.projects.join(" "), p.persons.join(" "), p.end].join("|");
function unicosPer(list, d) {
  const g = /* @__PURE__ */ new Map();
  for (const p of list) {
    const k = clavePer(p);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(p);
  }
  const out = [];
  for (const copias of g.values()) {
    if (copias.length === 1) {
      out.push(copias[0]);
      continue;
    }
    const inicio = copias.reduce((m, p) => p.date < m ? p.date : m, copias[0].date);
    const elegida = d ? copias.filter((p) => p.date <= d).sort((a, b) => a.date < b.date ? 1 : -1)[0] || copias[0] : copias.find((p) => p.date === inicio);
    out.push(Object.assign(Object.create(elegida), { inicio }));
  }
  return out;
}
function dayItems(d, all, T = hoy()) {
  const evs = all.filter((i) => i.kind === "evento" && covers(i, d));
  const pend = (i) => d === T ? i.date && i.date <= T : d > T && i.date === d;
  const tasks = all.filter((i) => i.kind !== "evento" && i.kind !== "espera" && (!i.done && pend(i) || i.done && i.doneDate === d));
  return {
    per: unicosPer(evs.filter(isPeriod), d),
    ev: evs.filter((i) => !isPeriod(i)).sort((a, b) => (a.start ? 1 : 0) - (b.start ? 1 : 0) || byTime(a, b)),
    tasks: tasks.sort(byTime)
  };
}
function listas(doc, T = hoy()) {
  const open = doc.items.filter((i) => !i.done && i.kind !== "evento");
  const cats = agenda_core_default.catsDe(doc.yaml);
  const enCat = (i) => i.kind === "tarea" && i.cat && cats.some((c) => agenda_core_default.fold(c) === agenda_core_default.fold(i.cat));
  return {
    hoy: open.filter((i) => i.kind !== "espera" && i.date && i.date <= T).sort(byDate),
    proximas: open.filter((i) => i.kind === "tarea" && !enCat(i) && i.date && i.date > T).sort(byDate),
    sinFecha: open.filter((i) => i.kind === "tarea" && !enCat(i) && !i.date),
    espera: open.filter((i) => i.kind === "espera").sort(byDate),
    difusion: open.filter((i) => i.kind === "difusion" && (!i.date || i.date > T)),
    cats: cats.map((c) => ({ nombre: c, items: open.filter((i) => enCat(i) && agenda_core_default.fold(i.cat) === agenda_core_default.fold(c) && !(i.date && i.date <= T)) }))
  };
}
var atrasada = (it, T = hoy()) => !it.done && it.kind !== "evento" && it.date && it.date < T;
var personasPerfil = [];
function setPersonasPerfil(l) {
  personasPerfil = Array.isArray(l) ? l.map(String).filter(Boolean) : [];
}
function personasDe(doc, { soloAgenda = false } = {}) {
  const p = doc.yaml.data.personas;
  const out = [];
  const add = (x) => {
    const n = String(x || "").trim();
    if (n && !out.includes(n)) out.push(n);
  };
  if (Array.isArray(p)) p.forEach(add);
  else if (p && typeof p === "object") Object.values(p).forEach((l) => Array.isArray(l) ? l.forEach(add) : null);
  const roles = new Set(doc.yaml.roles || []);
  const propias = out.filter((x) => !roles.has(x));
  if (soloAgenda) return propias;
  const vistas = new Set(propias.map((x) => x.toLowerCase()));
  return [...propias, ...personasPerfil.filter((x) => !vistas.has(x.toLowerCase()))];
}
var proyectosDe = (doc) => Array.isArray(doc.yaml.data.proyectos) ? doc.yaml.data.proyectos.map(String) : [];
function coincide(it, q) {
  const toks = agenda_core_default.fold(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return true;
  const hay = agenda_core_default.fold([it.text, ...it.projects, ...it.persons.map((p) => `@${p}`), it.date || "", (it.notes || []).join(" ")].join(" "));
  return toks.every((t) => hay.includes(t.replace(/^#/, "")));
}
var fechaRel = (d, T = hoy()) => {
  const n = agenda_core_default.diffDays(T, d);
  if (n === 0) return "Hoy";
  if (n === 1) return "Ma\xF1ana";
  if (n === -1) return "Ayer";
  if (n > 1 && n < 7) return cap2(agenda_core_default.DIAS[agenda_core_default.dow(d)]);
  return agenda_core_default.fechaCorta ? agenda_core_default.fechaCorta(d, T) : d;
};
var cap2 = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
function aFecha(d, T = hoy()) {
  const n = agenda_core_default.diffDays(T, d);
  if (n === 0) return "para hoy";
  if (n === 1) return "para ma\xF1ana";
  if (n > 1 && n < 7) return `al ${agenda_core_default.DIAS[agenda_core_default.dow(d)]}`;
  const [, m, dd] = agenda_core_default.parts(d);
  return `al ${dd} ${agenda_core_default.MESES_C[m - 1]}${d.slice(0, 4) !== T.slice(0, 4) ? ` ${d.slice(0, 4)}` : ""}`;
}
function dudosa(it) {
  if (it.kind !== "evento") return null;
  const t = it.text || "";
  if (it.end && it.date && it.end < it.date) return "El periodo acaba antes de empezar.";
  if (/^\d{1,2}[:·h]\d{2}(\s|[-–·]|$)/.test(t)) return "La hora no se ha entendido: ha quedado en el texto.";
  if (/^\d{1,2}\.\d{2}\s*[-–]\s*\d{1,2}\.\d{2}(\s|$)/.test(t)) return "La hora no se ha entendido: ha quedado en el texto.";
  if (/^[-–]\s*\d{1,2}[:.h]\d{2}(\s|$)/.test(t)) return "La hora de fin no se ha entendido (\xBFespacios alrededor del guion?).";
  const m = /^(.*?)\s\|(\s|$)/.exec(t);
  if (m && (/(^|\s)[#@]\S/.test(m[1]) || /^[\s\d:.\-–·h]+$/.test(m[1]))) return "El \xAB|\xBB est\xE1 fuera de sitio: lo de delante no se ha le\xEDdo como etiquetas.";
  return null;
}
var ETIQUETA_CUENTA = /(^|\s)#countdown(?=\s|$)/i;
var tieneCuenta = (it) => ETIQUETA_CUENTA.test(it.text || "");
function cuentasAtras(doc) {
  if (!doc) return [];
  return doc.items.filter((it) => tieneCuenta(it) && it.date && it.end && it.end > it.date).map((it) => ({ id: String(it.ln), ln: it.ln, text: textoCuenta(it), start: it.date, end: it.end }));
}
function textoCuenta(it) {
  const cuerpo = plain(it.text).replace(/(^|\s)#countdown(?=\s|$)/gi, " ").replace(/\s{2,}/g, " ").replace(/^\|\s*/, "").trim();
  const cabeza = [...it.projects || [], ...it.persons || []].join(" ");
  return cabeza ? cuerpo ? `${cabeza} | ${cuerpo}` : cabeza : cuerpo;
}

// src/ui/toast.js
var caja = null;
var timer = null;
function toast(texto, accion2 = null, ms = 6e3) {
  if (!caja) {
    caja = document.createElement("div");
    caja.className = "ag-toast";
    caja.setAttribute("role", "status");
    document.body.appendChild(caja);
  }
  clearTimeout(timer);
  caja.replaceChildren();
  const t = document.createElement("span");
  t.textContent = texto;
  caja.appendChild(t);
  if (accion2) {
    const b = document.createElement("button");
    b.textContent = accion2.label;
    b.onclick = () => {
      cerrar();
      accion2.fn();
    };
    caja.appendChild(b);
  }
  caja.classList.add("ver");
  timer = setTimeout(cerrar, ms);
}
function cerrar() {
  clearTimeout(timer);
  caja?.classList.remove("ver");
}
function quitarToast() {
  cerrar();
  caja?.remove();
  caja = null;
}

// src/store.js
var AJUSTES = { archivo: "", vista: "tareas", tableros: {}, deslizarDer: "hoy", deslizarIzq: "eliminar", abrirAlDetectar: true };
var MAX_OTROS = 150;
var MAX_TAM = 4e5;
var MAX_TAM_NOMBRE = 5e6;
var ceder = () => new Promise((r) => setTimeout(r, 0));
function puntuaAgenda(t) {
  let p = 0;
  if (t.startsWith("---")) {
    const fin = t.indexOf("\n---", 3);
    if (fin > 0 && /\nproyectos:/.test(t.slice(0, fin))) p += 2;
  }
  if (/^## Calendario[ \t\r]*$/m.test(t)) p += 2;
  if (/^## (?:Tareas|En espera|Difusión)[ \t\r]*$/m.test(t)) p += 1;
  return p;
}
var Store = class {
  constructor(folio) {
    this.folio = folio;
    this.path = null;
    this.texto = "";
    this.doc = null;
    this.version = 0;
    this.subs = /* @__PURE__ */ new Set();
    this.ajustes = { ...AJUSTES };
    this.error = null;
  }
  async iniciar() {
    this.ajustes = { ...AJUSTES, ...await this.folio.loadData() || {} };
    let t = null;
    const recargar = (p) => {
      if (p && p === this.path) {
        clearTimeout(t);
        t = setTimeout(() => this.cargar(), 120);
      }
    };
    this.folio.on("editor-change", recargar);
    this.folio.on("modify", recargar);
    this.folio.on("file-open", (p, info) => {
      if (p && p === this.path) {
        if (this.ajustes.abrirAlDetectar && info?.abierta && !this.verMd) setTimeout(() => this.folio.openView("agenda"), 0);
      } else {
        this.verMd = false;
        if (p && !this.path) this.probar(p).then(() => {
          if (this.path === p && this.ajustes.abrirAlDetectar && info?.abierta) this.folio.openView("agenda");
        });
      }
    });
    this.folio.on("rename", (desde, hasta) => {
      const nueva = rutaTrasMover(this.path, desde, hasta);
      if (nueva == null) return;
      const ajuste = rutaTrasMover(this.ajustes.archivo, desde, hasta);
      this.path = nueva;
      if (ajuste != null) this.guardarAjustes({ archivo: ajuste });
      this.emitir();
    });
    this.folio.on("delete", (p) => {
      if (dentroDe(this.path, p)) {
        this.path = null;
        this.doc = null;
        this.emitir();
      }
    });
    this.folio.register(() => clearTimeout(t));
    await this.elegirArchivo();
  }
  // El archivo elegido en los ajustes o, si no, el que parece una agenda (YAML con «proyectos:» y «## Calendario»).
  // Se lee de la bóveda (no del índice, que puede estar aún construyéndose): primero los que tienen «agenda» en el nombre
  // y luego unos pocos más, sin los muy grandes, cediendo el paso para no congelar la app en bóvedas enormes.
  async candidatos() {
    const md = this.folio.vault.files().filter((f) => /\.md$/i.test(f));
    const conNombre = md.filter((f) => /agenda/i.test(f));
    const orden = [...conNombre, ...md.filter((f) => !/agenda/i.test(f)).slice(0, MAX_OTROS)];
    const out = [];
    let n = 0;
    for (const f of orden) {
      if (++n % 4 === 0) await ceder();
      let t = "";
      try {
        t = await this.folio.vault.read(f) || "";
      } catch {
        continue;
      }
      if (t.length > (/agenda/i.test(f) ? MAX_TAM_NOMBRE : MAX_TAM)) continue;
      const p = puntuaAgenda(t);
      if (p >= 3) out.push({ f, p });
      if (out.length && /agenda/i.test(f) && p >= 4) break;
    }
    return out.sort((a, b) => b.p - a.p || a.f.localeCompare(b.f)).map((x) => x.f);
  }
  // Al abrir una nota sin tener agenda todavía: se mira solo esa (no toda la bóveda otra vez).
  async probar(p) {
    if (this.path || !/\.md$/i.test(p)) return;
    let t = "";
    try {
      t = await this.folio.vault.read(p) || "";
    } catch {
      return;
    }
    if (this.path || t.length > MAX_TAM_NOMBRE || puntuaAgenda(t) < 3) return;
    this.path = p;
    await this.cargar();
  }
  async elegirArchivo() {
    const fijo = this.ajustes.archivo;
    this.path = fijo && this.folio.vault.exists(fijo) ? fijo : (await this.candidatos())[0] || null;
    if (this.path) await this.cargar();
    else {
      this.doc = null;
      this.emitir();
    }
  }
  async cargar() {
    if (!this.path) return;
    try {
      const texto = await this.folio.vault.read(this.path);
      if (texto === this.texto && this.doc) return;
      this.texto = texto;
      const nuevo = agenda_core_default.parseDoc(texto, hoy());
      this.estabilizar(this.doc, nuevo);
      this.doc = nuevo;
      this.fest = agenda_core_default.festivosSet((this.doc.yaml.data || {}).festivos);
      this.error = null;
    } catch (err) {
      this.error = err.message;
    }
    this.emitir();
  }
  // Cada lectura da ids nuevos: se conservan los de los elementos que siguen igual (misma clave, la línea más cercana),
  // para que la ficha abierta, la selección y el foco no se pierdan al cambiar otra cosa del archivo.
  estabilizar(viejo, nuevo) {
    if (!viejo) return;
    const porClave = /* @__PURE__ */ new Map();
    for (const it of viejo.items) {
      const k = agenda_core_default.itemKey(it);
      if (!porClave.has(k)) porClave.set(k, []);
      porClave.get(k).push(it);
    }
    for (const it of nuevo.items) {
      const l = porClave.get(agenda_core_default.itemKey(it));
      if (!l?.length) continue;
      let mejor = 0;
      l.forEach((o, i) => {
        if (Math.abs((o.ln ?? 0) - (it.ln ?? 0)) < Math.abs((l[mejor].ln ?? 0) - (it.ln ?? 0))) mejor = i;
      });
      it.id = l.splice(mejor, 1)[0].id;
    }
  }
  // Otra vista (Procesos) pide enseñar la agenda filtrada: la vista lo recoge al pintarse.
  filtrar(q) {
    this.filtroPedido = q;
    this.emitir();
  }
  porLinea(ln) {
    return this.doc?.items.find((i) => i.ln === ln) || null;
  }
  on(fn) {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
  emitir() {
    this.version++;
    for (const f of this.subs) {
      try {
        f();
      } catch (err) {
        console.error("[agenda]", err);
      }
    }
  }
  // Abre el .md (en una línea, si se da) sin que «abrir la agenda al abrir el .md» lo devuelva a la agenda.
  abrirMd(linea) {
    if (!this.path) return;
    this.verMd = true;
    return linea == null ? this.folio.vault.open(this.path) : this.folio.vault.openAt(this.path, linea);
  }
  async guardarAjustes(cambios) {
    Object.assign(this.ajustes, cambios);
    await this.folio.saveData(this.ajustes);
  }
  byId(id) {
    return this.doc?.items.find((i) => i.id === id) || null;
  }
  // ---------- Cambios ----------
  async aplicar(d, msg) {
    if (!d) {
      toast("No hay nada que cambiar.");
      return false;
    }
    const r = await this.folio.vault.applyLines(this.path, d);
    await this.cargar();
    if (!r.ok) {
      toast(`No se ha cambiado: ${r.motivo}. Prueba otra vez.`, null, 5e3);
      return false;
    }
    if (msg) toast(msg, { label: "Deshacer", fn: async () => {
      const u = await r.deshacer();
      await this.cargar();
      if (!u.ok) toast(`No se ha deshecho: ${u.motivo}`, null, 5e3);
    } });
    this.ultimo = d.ir != null ? this.porLinea(d.ir) : null;
    return this.ultimo || true;
  }
  accion(it, a, v, msg) {
    if (!it) return false;
    return this.aplicar(accion(this.texto, this.doc, it, a, v), msg);
  }
  acciones(its, a, v, msg) {
    if (!its.length) return false;
    return this.aplicar(acciones(this.texto, this.doc, its, a, v), msg);
  }
  insertar(it, notas = [], msg = "A\xF1adido.") {
    const d = insertar(this.texto, this.doc, it, notas);
    return this.aplicar(d, msg);
  }
  // Crear, renombrar, mover o borrar una categoría propia. Devuelve un texto de error o null.
  validarCategoria(nombre, actual = null) {
    const v = String(nombre || "").replace(/\s+/g, " ").trim();
    if (!v) return "Escribe un nombre.";
    if (/[#|]/.test(v)) return "El nombre no puede llevar # ni |.";
    if (agenda_core_default.sectionKind(v)) return "Ese nombre ya lo usa la agenda.";
    if (agenda_core_default.catsDe(this.doc.yaml).some((c) => c !== actual && agenda_core_default.fold(c) === agenda_core_default.fold(v))) return "Ya hay una categor\xEDa con ese nombre.";
    if ((this.doc.extra || []).some((x) => agenda_core_default.fold(String(x.title).replace(/^##\s+/, "").trim()) === agenda_core_default.fold(v))) return "Ya hay una secci\xF3n con ese nombre en el .md.";
    return null;
  }
  async categoria(op, msg) {
    const d = categorias(this.texto, this.doc, op);
    if (d && d.error) {
      toast(d.error, null, 5e3);
      return false;
    }
    return this.aplicar(d, msg);
  }
  subtareas(it) {
    return subtareas(this.texto, this.doc, it);
  }
  editable(it) {
    return editable(it);
  }
  leerTexto(it, v) {
    return leerTexto(it, v);
  }
};

// src/ui/filas.js
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function textoHTML(t, tipos = {}) {
  let h = esc(t || "");
  h = h.replace(/==([^=]+?)==/g, "<mark>$1</mark>");
  h = h.replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener" class="ag-url">${u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 42)}${u.length > 52 ? "\u2026" : ""}</a>`);
  h = h.replace(/(^|\s)#([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9_-]*)/g, (m, sp, tipo) => {
    const col = tipos[tipo];
    return `${sp}<span class="ag-tipo"${col ? ` style="--c:${esc(col)}"` : ""}>${tipo}</span>`;
  });
  return h;
}
var ICO = {
  sub: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 12h10M9 17h10M5 12v5"/></svg>',
  nota: '<svg viewBox="0 0 24 24"><path d="M6 4h9l4 4v12H6z"/><path d="M14 4v5h5"/></svg>'
};
function filaHTML(it, ctx, opts = {}) {
  const T = ctx.T || hoy();
  const per = isPeriod(it);
  const k = it.done ? "hecha" : per ? "periodo" : it.kind;
  const clases = ["ag-row", `k-${k}`];
  if (atrasada(it, T)) clases.push("vencida");
  if (ctx.sel?.has(it.id)) clases.push("sel");
  if (ctx.foco === it.id) clases.push("foco");
  const rara = dudosa(it);
  if (rara) clases.push("dudosa");
  let hora = "";
  if (it.start) hora = `${it.start}${it.endTime ? `<small>${it.endTime}</small>` : ""}`;
  else if (per) hora = '<span class="ag-per-i">\u2501</span>';
  let meta = "";
  if (opts.fecha && it.date) meta += `<span class="ag-fecha${atrasada(it, T) ? " mal" : ""}">${esc(fechaRel(it.date, T))}</span>`;
  if (per) meta += `<span class="ag-fecha">hasta ${esc(agenda_core_default.fechaCorta ? agenda_core_default.fechaCorta(it.end, T) : it.end)}</span>`;
  if (it.kind === "espera" && it.date) {
    const n = agenda_core_default.diffDays(it.date, T);
    if (n > 0) meta += `<span class="ag-fecha${n >= (ctx.aviso || 7) ? " mal" : ""}">hace ${n} ${n === 1 ? "d\xEDa" : "d\xEDas"}</span>`;
  }
  for (const p of it.projects) meta += `<span class="ag-pro" title="${esc(p)}">${esc(shortCode(p))}</span>`;
  for (const p of it.persons) meta += `<span class="ag-per">@${esc(p)}</span>`;
  const subs = (it.notes || []).filter((n) => /^\s*[-*+]\s+\[[ xX]\]/.test(n));
  if (subs.length) meta += `<span class="ag-subs">${ICO.sub}${subs.filter((n) => /\[[xX]\]/.test(n)).length}/${subs.length}</span>`;
  else if ((it.notes || []).some((n) => n.trim())) meta += `<span class="ag-subs">${ICO.nota}</span>`;
  const arrastrable = ctx.arrastrar && !it.done && !per;
  return `<div class="${clases.join(" ")}" data-id="${it.id}"${arrastrable ? ' data-drag="1"' : ""}${rara ? ` title="${esc(rara)}"` : ""} tabindex="-1">
    <span class="ag-hora">${hora}</span>
    <div class="ag-cuerpo"><div class="ag-txt">${textoHTML(it.text, ctx.tipos) || '<i class="ag-vacio">(sin asunto)</i>'}</div>${meta ? `<div class="ag-meta">${meta}</div>` : ""}</div>
  </div>`;
}
function grupoHTML(titulo, items, ctx, opts = {}) {
  if (!items.length && !opts.siempre) return "";
  const extra = opts.extra || "";
  return `<section class="ag-grupo${opts.cls ? ` ${opts.cls}` : ""}"${opts.drop ? ` data-drop="${esc(opts.drop)}"` : ""}>
    <header class="ag-gh"><span>${esc(titulo)}</span><span class="ag-n">${items.length}</span>${extra}</header>
    ${items.map((i) => filaHTML(i, ctx, opts)).join("") || `<p class="ag-nada">${esc(opts.vacio || "Nada.")}</p>`}
  </section>`;
}

// src/ui/categorias.js
var ABIERTA = null;
function abrirCategorias(store, { foco = null, nueva = false, alCerrar } = {}) {
  ABIERTA?.();
  const fondo = document.createElement("div");
  fondo.className = "ag-ficha-fondo";
  const caja2 = document.createElement("aside");
  caja2.className = "ag-ficha ag-cats";
  caja2.setAttribute("role", "dialog");
  caja2.setAttribute("aria-label", "Categor\xEDas");
  fondo.appendChild(caja2);
  document.body.appendChild(fondo);
  requestAnimationFrame(() => fondo.classList.add("ver"));
  const tareasDe = (c) => (store.doc?.items || []).filter((i) => i.kind === "tarea" && !i.done && i.cat && agenda_core_default.fold(i.cat) === agenda_core_default.fold(c)).length;
  const pintar = () => {
    if (!store.doc) {
      cerrar2();
      return;
    }
    const cats = agenda_core_default.catsDe(store.doc.yaml);
    caja2.innerHTML = `
      <header class="agf-cab"><span class="agf-tipo">Categor\xEDas</span><span class="grow"></span><button class="agf-ib" data-c="cerrar" aria-label="Cerrar">\u2715</button></header>
      <div class="agf-cuerpo">
        <p class="agc-nota">Adem\xE1s de Tareas, En espera y Difusi\xF3n. Cada una es una columna del tablero y un grupo de la lista; en el .md, una secci\xF3n \xAB## Nombre\xBB.</p>
        <div class="agc-lista">
          ${cats.map((c, i) => {
      const n = tareasDe(c);
      return `<div class="agc-fila" data-cat="${esc(c)}">
              <input class="agf-in agc-nombre" value="${esc(c)}" aria-label="Nombre de la categor\xEDa" spellcheck="false">
              <span class="agc-n" title="Tareas pendientes">${n}</span>
              <button class="agf-ib" data-c="subir" title="Subir"${i === 0 ? " disabled" : ""}>\u2191</button>
              <button class="agf-ib" data-c="bajar" title="Bajar"${i === cats.length - 1 ? " disabled" : ""}>\u2193</button>
              <button class="agf-ib agc-borrar" data-c="borrar" title="${n ? `Tiene ${n} ${n === 1 ? "tarea" : "tareas"}: p\xE1salas a otra para poder borrarla` : "Borrar la categor\xEDa"}"${n ? " disabled" : ""}>\u{1F5D1}</button>
            </div>`;
    }).join("") || '<p class="ag-nada">Todav\xEDa no hay categor\xEDas propias.</p>'}
        </div>
        <div class="agc-nueva">
          <input class="agf-in agc-nuevo" placeholder="Nueva categor\xEDa, por ejemplo Revisar" aria-label="Nombre de la categor\xEDa nueva" spellcheck="false">
          <button class="agf-b agc-crear" data-c="crear">Crear</button>
        </div>
        <p class="agc-error" hidden></p>
      </div>`;
  };
  const error = (t) => {
    const p = caja2.querySelector(".agc-error");
    if (p) {
      p.hidden = !t;
      p.textContent = t || "";
    }
    return !t;
  };
  const renombrar = async (input) => {
    const fila = input.closest(".agc-fila");
    const viejo = fila.dataset.cat;
    const v = input.value.replace(/\s+/g, " ").trim();
    if (v === viejo) return;
    const e = store.validarCategoria(v, viejo);
    if (!error(e)) {
      input.value = viejo;
      return;
    }
    await store.categoria({ tipo: "renombrar", nombre: viejo, nuevo: v }, `Ahora se llama \xAB${v}\xBB.`);
  };
  const crear = async () => {
    const inp = caja2.querySelector(".agc-nuevo");
    const v = inp.value.replace(/\s+/g, " ").trim();
    if (!error(store.validarCategoria(v))) {
      inp.focus();
      return;
    }
    await store.categoria({ tipo: "crear", nombre: v }, `Categor\xEDa \xAB${v}\xBB creada.`);
    caja2.querySelector(".agc-nuevo")?.focus();
  };
  caja2.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-c]");
    if (!b || b.disabled) return;
    const c = b.dataset.c;
    const nombre = b.closest(".agc-fila")?.dataset.cat;
    if (c === "cerrar") return cerrar2();
    if (c === "crear") return crear();
    if (c === "subir" || c === "bajar") return store.categoria({ tipo: "mover", nombre, paso: c === "subir" ? -1 : 1 }, "Categor\xEDa movida.");
    if (c === "borrar") return store.categoria({ tipo: "borrar", nombre }, `Categor\xEDa \xAB${nombre}\xBB borrada.`);
  });
  caja2.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    if (e.target.matches(".agc-nuevo")) {
      e.preventDefault();
      crear();
    } else if (e.target.matches(".agc-nombre")) {
      e.preventDefault();
      e.target.blur();
    }
  });
  caja2.addEventListener("focusout", (e) => {
    if (e.target.matches(".agc-nombre")) renombrar(e.target);
  });
  const tecla = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      cerrar2();
    }
  };
  document.addEventListener("keydown", tecla, true);
  fondo.addEventListener("pointerdown", (e) => {
    if (e.target === fondo) cerrar2();
  });
  const quitar2 = store.on(() => {
    if (fondo.isConnected && !caja2.querySelector("input:focus")) pintar();
  });
  function cerrar2() {
    quitar2();
    document.removeEventListener("keydown", tecla, true);
    fondo.classList.remove("ver");
    setTimeout(() => fondo.remove(), 160);
    if (ABIERTA === cerrar2) ABIERTA = null;
    alCerrar?.();
  }
  ABIERTA = cerrar2;
  pintar();
  setTimeout(() => {
    if (nueva) caja2.querySelector(".agc-nuevo")?.focus();
    else if (foco) caja2.querySelector(`.agc-fila[data-cat="${CSS.escape(foco)}"] .agc-nombre`)?.select();
  }, 60);
  return cerrar2;
}

// src/ui/rapido.js
function autocompletar(campo, store, modo = "rapido") {
  let lista = null, items = [], sel = 0, token = null;
  const cerrar2 = () => {
    lista?.remove();
    lista = null;
    delete campo.dataset.sugiriendo;
  };
  const tokenActual = () => {
    const pos = campo.selectionStart, antes = campo.value.slice(0, pos);
    const m = /(^|\s)([#@])([^\s#@]*)$/.exec(antes);
    return m ? { tipo: m[2], q: m[3], desde: pos - m[3].length - 1, hasta: pos } : null;
  };
  const pintar = () => {
    if (!lista) {
      lista = document.createElement("div");
      lista.className = "ag-sug";
      document.body.appendChild(lista);
    }
    const r = campo.getBoundingClientRect();
    lista.style.left = `${Math.max(6, r.left)}px`;
    lista.style.width = `${Math.min(420, Math.max(240, r.width))}px`;
    const abajo = window.innerHeight - r.bottom > 220;
    lista.style.top = abajo ? `${r.bottom + 4}px` : "";
    lista.style.bottom = abajo ? "" : `${window.innerHeight - r.top + 4}px`;
    lista.innerHTML = items.map((x, i) => `<button class="${i === sel ? "on" : ""}" data-i="${i}">${x.fecha ? `<b>\u{1F4C5} ${esc(x.etiqueta)}</b><small>${esc(x.fecha)}</small>` : token.tipo === "#" ? `<b>${esc(shortCode(x))}</b><small>${esc(x)}</small>` : `<b>@${esc(x)}</b>`}</button>`).join("");
    campo.dataset.sugiriendo = "1";
    lista.children[sel]?.scrollIntoView({ block: "nearest" });
  };
  const corto = (x) => {
    const pals = x.split(/\s+/), todas = personasDe(store.doc);
    for (let k = 1; k <= pals.length; k++) {
      const t = pals.slice(0, k).join("");
      if (todas.filter((p) => agenda_core_default.foldKey(p).startsWith(agenda_core_default.foldKey(t)) || agenda_core_default.fold(p).split(/[\s·/]+/).some((w) => w.startsWith(agenda_core_default.fold(t)))).length === 1) return t;
    }
    return pals.join("");
  };
  const elegir = (i) => {
    const x = items[i];
    if (x == null || !token) return;
    const ins = x.fecha ? `${x.fecha} ` : token.tipo === "#" ? `${x} ` : `@${modo === "linea" ? x : corto(x)} `;
    campo.value = campo.value.slice(0, token.desde) + ins + campo.value.slice(token.hasta);
    const pos = token.desde + ins.length;
    campo.setSelectionRange(pos, pos);
    cerrar2();
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    campo.focus();
  };
  campo.addEventListener("input", () => {
    token = tokenActual();
    if (!token || !store.doc) return cerrar2();
    const fuente = token.tipo === "#" ? proyectosDe(store.doc) : personasDe(store.doc);
    items = fuente.map((x) => ({ x, s: token.q ? agenda_core_default.fuzzyScore(token.q, token.tipo === "#" ? x.replace(/^#/, "") : x) : 1 })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s).slice(0, 8).map((y) => y.x);
    if (token.tipo === "@") items = [...fechasDe(token.q), ...items];
    sel = 0;
    if (!items.length) return cerrar2();
    pintar();
  });
  campo.addEventListener("keydown", (e) => {
    if (!lista) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      pintar();
    } else if (e.key === "Tab" || e.key === "Enter") {
      e.preventDefault();
      e.stopImmediatePropagation();
      elegir(sel);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      cerrar2();
    }
  }, true);
  campo.addEventListener("blur", () => setTimeout(cerrar2, 150));
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest?.(".ag-sug button");
    if (b && lista?.contains(b)) {
      e.preventDefault();
      elegir(Number(b.dataset.i));
    }
  }, true);
}
var TIPOS = [["", "Auto"], ["tarea", "Tarea"], ["evento", "Evento"], ["espera", "En espera"], ["difusion", "Difusi\xF3n"]];
var PALABRAS = ["hoy", "manana", "pasado manana", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo", "proxima semana"];
function fechasDe(q) {
  const T = hoy();
  const etiqueta = (d) => `${fechaRel(d, T)}${agenda_core_default.diffDays(T, d) > 1 || agenda_core_default.diffDays(T, d) < 0 ? "" : ` \xB7 ${agenda_core_default.fechaCorta ? agenda_core_default.fechaCorta(d, T) : d}`}`;
  if (!q) return [T, agenda_core_default.addDays ? agenda_core_default.addDays(T, 1) : null].filter(Boolean).map((d) => ({ fecha: d, etiqueta: etiqueta(d) }));
  const f = agenda_core_default.fold(q.replace(/_/g, " "));
  const r = agenda_core_default.findDate(f, T);
  if (r && r.date && r.from === 0 && r.to >= f.length) return [{ fecha: r.date, etiqueta: etiqueta(r.date) }];
  if (f.length < 2) return [];
  const vistas = /* @__PURE__ */ new Set();
  return PALABRAS.filter((w) => w.startsWith(f)).map((w) => agenda_core_default.findDate(w, T)?.date).filter((d) => d && !vistas.has(d) && vistas.add(d)).slice(0, 3).map((d) => ({ fecha: d, etiqueta: etiqueta(d) }));
}
function montarRapido(el, store, { alAnadir } = {}) {
  el.innerHTML = `
    <form class="ag-rapido" autocomplete="off">
      <div class="agr-linea">
        <svg class="agr-mas" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
        <input class="agr-in" placeholder="A\xF1adir\u2026  ma\xF1ana 17:00 #proyecto @persona asunto" enterkeyhint="done" spellcheck="false" aria-label="A\xF1adir a la agenda">
        <button class="agr-ok" type="submit" aria-label="A\xF1adir">\u21B5</button>
      </div>
      <div class="agr-pie"><div class="agr-tipos">${TIPOS.map(([k, n]) => `<button type="button" data-k="${k}" class="${k === "" ? "on" : ""}">${n}</button>`).join("")}</div><div class="agr-prev"></div></div>
    </form>`;
  const form = el.querySelector("form"), input = el.querySelector(".agr-in"), prev = el.querySelector(".agr-prev");
  let tipo = "", fechaFija = null;
  autocompletar(input, store);
  const leer = () => {
    if (!store.doc) return null;
    const [principal, ...subs] = input.value.split(/\s+>\s+/);
    const q = agenda_core_default.parseQuick(principal, { today: hoy(), persons: personasDe(store.doc), tipos: store.doc.yaml.data.tipos || {}, kind: tipo || null, defaultDate: fechaFija, forceDate: !!fechaFija });
    return { q, subs: subs.map((s) => s.trim()).filter(Boolean) };
  };
  const pintar = () => {
    const r = input.value.trim() && leer();
    el.querySelector(".ag-rapido").classList.toggle("escribiendo", !!input.value.trim() || !!fechaFija);
    if (!r) {
      prev.innerHTML = fechaFija ? `<span class="agr-c fecha">${esc(fechaRel(fechaFija))}</span><button type="button" class="agr-x" data-x="fecha">\u2715</button>` : "";
      return;
    }
    const { q, subs } = r;
    const nombre = { tarea: "Tarea", evento: "Evento", espera: "En espera", difusion: "Difusi\xF3n" }[q.kind] || "Tarea";
    prev.innerHTML = [
      `<span class="agr-c k-${q.kind}">${nombre}</span>`,
      q.date ? `<span class="agr-c fecha">${esc(fechaRel(q.date))}${q.end ? ` \u2192 ${esc(fechaRel(q.end))}` : ""}</span>` : "",
      q.start ? `<span class="agr-c hora">${q.start}${q.endTime ? `\u2013${q.endTime}` : ""}</span>` : "",
      ...q.projects.map((p) => `<span class="ag-pro">${esc(shortCode(p))}</span>`),
      ...q.persons.map((p) => `<span class="ag-per">@${esc(p)}</span>`),
      subs.length ? `<span class="agr-c">+${subs.length} ${subs.length === 1 ? "subtarea" : "subtareas"}</span>` : ""
    ].join("");
  };
  input.addEventListener("input", pintar);
  el.querySelector(".agr-tipos").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    tipo = b.dataset.k;
    el.querySelectorAll(".agr-tipos button").forEach((x) => x.classList.toggle("on", x === b));
    pintar();
    input.focus();
  });
  prev.addEventListener("click", (e) => {
    if (e.target.closest("[data-x=fecha]")) {
      fechaFija = null;
      pintar();
      input.focus();
    }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = leer();
    if (!r || !(r.q.text || r.q.projects.length)) return;
    const { q, subs } = r;
    const it = Object.assign(agenda_core_default.mkItem({}), { kind: q.kind, date: q.date, end: q.end, start: q.start, endTime: q.endTime, projects: q.projects, persons: q.persons, text: q.text });
    if (q.kind === "difusion" && q.url && !it.text) it.text = q.url;
    const notas = q.kind === "evento" ? [] : subs.map((s) => `    - [ ] ${s}`);
    const nombre = { tarea: "Tarea a\xF1adida", evento: "Evento a\xF1adido", espera: "A\xF1adido a En espera", difusion: "A\xF1adido a Difusi\xF3n" }[q.kind];
    const ok = await store.insertar(it, notas, `${nombre}${q.date ? ` \xB7 ${fechaRel(q.date)}` : ""}.`);
    if (ok) {
      input.value = "";
      fechaFija = null;
      pintar();
      alAnadir?.(it);
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !input.dataset.sugiriendo) {
      input.value = "";
      fechaFija = null;
      pintar();
      input.blur();
    }
  });
  return {
    foco: () => input.focus(),
    ponerFecha: (d) => {
      fechaFija = d;
      pintar();
      input.focus();
    },
    input
  };
}

// src/ui/ficha.js
var NOMBRE = { tarea: "Tarea", evento: "Evento", espera: "En espera", difusion: "Difusi\xF3n" };
function abrirFicha(store, folio, id, { alCerrar } = {}) {
  cerrarFicha();
  const fondo = document.createElement("div");
  fondo.className = "ag-ficha-fondo";
  const caja2 = document.createElement("aside");
  caja2.className = "ag-ficha";
  caja2.setAttribute("role", "dialog");
  caja2.setAttribute("aria-label", "Ficha");
  fondo.appendChild(caja2);
  document.body.appendChild(fondo);
  requestAnimationFrame(() => fondo.classList.add("ver"));
  let actualId = id;
  const it = () => store.byId(actualId);
  let estado = "ok";
  const TEXTO_ESTADO = { ok: "Guardado", pendiente: "Sin guardar", guardando: "Guardando\u2026", error: "No se ha guardado" };
  const ponerEstado = (e) => {
    estado = e;
    const el = caja2.querySelector(".agf-estado");
    if (!el) return;
    el.className = `agf-estado e-${e}`;
    el.textContent = TEXTO_ESTADO[e];
  };
  const pintar = () => {
    const x = it();
    if (!x) {
      cerrar2();
      return;
    }
    const T = hoy(), ev = x.kind === "evento", per = isPeriod(x);
    const cats = agenda_core_default.catsDe(store.doc.yaml);
    const subs = store.subtareas(x);
    const destinos = [["tarea", "Tareas"], ["espera", "En espera"], ["difusion", "Difusi\xF3n"], ...cats.map((c) => [`cat:${c}`, c]), ["evento", "Evento"]].filter(([k]) => k !== (x.kind === "tarea" && x.cat ? `cat:${x.cat}` : x.kind));
    caja2.innerHTML = `
      <header class="agf-cab">
        <span class="agf-tipo k-${x.done ? "hecha" : per ? "periodo" : x.kind}">${x.done ? "Hecha" : per ? "Periodo" : NOMBRE[x.kind] || "Tarea"}${x.cat ? ` \xB7 ${esc(x.cat)}` : ""}</span>
        <span class="agf-estado e-${estado}" role="status" aria-live="polite">${TEXTO_ESTADO[estado]}</span>
        <span class="grow"></span>
        <button class="agf-ib" data-f="md" title="Ir a su l\xEDnea del .md">.md</button>
        <button class="agf-ib" data-f="cerrar" aria-label="Cerrar">\u2715</button>
      </header>
      <div class="agf-cuerpo">
        <div class="agf-campo"><textarea class="agf-txt" rows="2" spellcheck="false" placeholder="#proyecto @persona | asunto">${esc(store.editable(x))}</textarea></div>
        <div class="agf-ayuda">Los cambios se guardan solos \xB7 # y @ sugieren</div>
        ${x.done ? "" : `
        <div class="agf-fila"><span class="agf-l">Fecha</span><div class="agf-c">
          <input type="date" class="agf-in" data-f="fecha" value="${x.date || ""}">
          <button class="agf-b" data-f="hoy"${x.date === T ? " disabled" : ""}>Hoy</button>
          <button class="agf-b" data-f="manana">Ma\xF1ana</button>
          <button class="agf-b" data-f="lunes">Lunes</button>
          ${ev ? "" : `<button class="agf-b" data-f="sinfecha"${x.date ? "" : " disabled"}>Sin fecha</button>`}
        </div></div>
        ${per ? "" : `<div class="agf-fila"><span class="agf-l">Hora</span><div class="agf-c">
          <input type="time" class="agf-in" data-f="h1" value="${x.start || ""}"><span class="agf-g">\u2013</span><input type="time" class="agf-in" data-f="h2" value="${x.endTime || ""}">
          ${x.start ? '<button class="agf-b" data-f="sinhora">Sin hora</button>' : ""}
        </div></div>`}
        <div class="agf-fila"><span class="agf-l">Pasar a</span><div class="agf-c">${destinos.map(([k, n]) => `<button class="agf-b" data-f="tipo" data-v="${esc(k)}">${esc(n)}</button>`).join("")}</div></div>`}
        <div class="agf-fila"><span class="agf-l">Cuenta atr\xE1s</span><div class="agf-c">
          <input type="date" class="agf-in" data-f="cinicio" aria-label="Inicio de la cuenta atr\xE1s" value="${x.end ? x.date || "" : x.date || T}">
          <span class="agf-g">\u2192</span>
          <input type="date" class="agf-in" data-f="cfin" aria-label="Fin de la cuenta atr\xE1s" value="${x.end || ""}">
          ${tieneCuenta(x) ? '<button class="agf-b" data-f="cuenta-quitar">Quitar</button>' : '<button class="agf-b" data-f="cuenta-poner">Activar</button>'}
        </div></div>
        ${x.kind !== "evento" ? `
        <div class="agf-subs">
          <div class="agf-l">Subtareas${subs.length ? ` \xB7 ${subs.filter((s) => s.done).length}/${subs.length}` : ""}</div>
          ${subs.map((s) => `<div class="agf-sub n${s.nivel}${s.done ? " hecha" : ""}" data-ln="${s.ln}">
            <button class="agf-check" data-f="subt" aria-label="${s.done ? "Desmarcar" : "Marcar"}">${s.done ? "\u2713" : ""}</button>
            <span class="agf-subt">${textoHTML(s.text, {})}</span>
            ${s.nivel < 2 ? '<button class="agf-mini" data-f="subdentro" title="A\xF1adir una dentro">+</button>' : ""}
            <button class="agf-mini" data-f="subdel" title="Quitar">\u2715</button></div>`).join("")}
          <input class="agf-in agf-nueva" placeholder="Subtarea nueva\u2026 (Intro)" data-dentro="">
        </div>` : ""}
        ${(x.notes || []).filter((n) => n.trim() && !/^\s*[-*+]\s+\[[ xX]\]/.test(n)).length ? `<div class="agf-notas">${x.notes.filter((n) => n.trim() && !/^\s*[-*+]\s+\[[ xX]\]/.test(n)).map((n) => textoHTML(n.trim(), {})).join("<br>")}</div>` : ""}
      </div>
      <footer class="agf-pie">
        ${x.done ? '<button class="agf-b" data-f="desmarcar">Volver a pendiente</button>' : ""}
        ${!x.done && !ev ? '<button class="agf-b" data-f="hecha">Hecha</button>' : ""}
        <button class="agf-b" data-f="duplicar">Duplicar</button>
        <button class="agf-b peligro" data-f="eliminar">${ev ? "Eliminar" : "Borrar"}</button>
        <span class="grow"></span>
        <button class="agf-b pri agf-listo" data-f="listo" title="Guardar y cerrar">Listo</button>
      </footer>`;
    if (!caja2.contains(document.activeElement)) caja2.focus({ preventScroll: true });
    const txt = caja2.querySelector(".agf-txt");
    const crecer = () => {
      txt.style.height = "auto";
      txt.style.height = `${Math.min(txt.scrollHeight + 2, 220)}px`;
    };
    txt.addEventListener("input", () => {
      crecer();
      ponerEstado(txt.value.trim() === store.editable(it() || x) ? "ok" : "pendiente");
    });
    requestAnimationFrame(crecer);
    autocompletar(txt, store, "linea");
    txt.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !txt.dataset.sugiriendo) {
        e.preventDefault();
        guardarTexto();
      }
    });
    txt.addEventListener("blur", () => setTimeout(() => {
      if (document.activeElement !== txt) guardarTexto();
    }, 120));
    const nueva = caja2.querySelector(".agf-nueva");
    nueva?.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter" || !nueva.value.trim()) return;
      e.preventDefault();
      const dentro = nueva.dataset.dentro;
      const x2 = it();
      await store.accion(x2, "subadd", { text: nueva.value, ln: dentro ? Number(dentro) : void 0 }, "Subtarea a\xF1adida.");
      if (!it()) {
        const y = store.porLinea(x2.ln);
        if (y) actualId = y.id;
      }
      pintar();
      caja2.querySelector(".agf-nueva")?.focus();
    });
  };
  const guardarTexto = async () => {
    const x = it(), txt = caja2.querySelector(".agf-txt");
    if (!x || !txt) return;
    const v = txt.value.trim();
    if (v === store.editable(x)) {
      if (estado === "pendiente") ponerEstado("ok");
      return;
    }
    const n = store.leerTexto(x, v);
    await tras(x, "texto", n, "Cambiado.");
  };
  const cerrarGuardando = async () => {
    try {
      await guardarTexto();
    } finally {
      if (estado !== "error") cerrar2();
    }
  };
  const tras = async (x, a, v, msg, { cierra = false } = {}) => {
    ponerEstado("guardando");
    const r = await store.accion(x, a, v, msg);
    estado = r ? "ok" : "error";
    if (cierra && r) {
      cerrar2();
      return;
    }
    if (r && r !== true && r.id) actualId = r.id;
    pintar();
  };
  caja2.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-f]");
    if (!b || b.tagName === "INPUT") return;
    const x = it();
    if (!x) return;
    const f = b.dataset.f;
    if (f === "cerrar" || f === "listo") return cerrarGuardando();
    if (f === "md") {
      cerrar2();
      store.abrirMd(x.ln ?? 0);
      return;
    }
    if (f === "subt" || f === "subdel") {
      const ln = Number(b.closest("[data-ln]").dataset.ln);
      await store.accion(x, f, { ln }, f === "subdel" ? "Subtarea quitada." : null);
      if (!it()) {
        const y = store.porLinea(x.ln);
        if (y) actualId = y.id;
      }
      pintar();
      return;
    }
    if (f === "subdentro") {
      const n = caja2.querySelector(".agf-nueva");
      n.dataset.dentro = b.closest("[data-ln]").dataset.ln;
      n.placeholder = "Dentro de esa subtarea\u2026 (Intro)";
      n.focus();
      return;
    }
    const msgs = { hoy: "Para hoy.", manana: "Para ma\xF1ana.", lunes: "Para el lunes.", sinfecha: "Sin fecha.", hecha: "Hecha.", duplicar: "Duplicada.", eliminar: x.kind === "evento" ? "Eliminado." : "Borrada.", desmarcar: "Pendiente otra vez." };
    if (f === "cuenta-poner" || f === "cuenta-quitar") {
      if (f === "cuenta-quitar") return tras(x, "cuenta", { on: false }, "Cuenta atr\xE1s quitada.");
      const date = caja2.querySelector("[data-f=cinicio]").value, end = caja2.querySelector("[data-f=cfin]").value;
      if (!date || !end || end <= date) {
        toast("Pon la fecha de inicio y una de fin posterior.", null, 4e3);
        return;
      }
      return tras(x, "cuenta", { on: true, date, end }, "Cuenta atr\xE1s activada.");
    }
    if (f === "tipo") return tras(x, "tipo", b.dataset.v === "evento" ? "evento" : b.dataset.v, "Cambiado de sitio.");
    if (f === "sinhora") return tras(x, "hora", { start: null, end: null }, "Sin hora.");
    if (msgs[f]) return tras(x, f, null, msgs[f], { cierra: f === "eliminar" || f === "hecha" });
  });
  caja2.addEventListener("change", async (e) => {
    const x = it();
    if (!x) return;
    const f = e.target.dataset.f;
    if ((f === "cinicio" || f === "cfin") && tieneCuenta(x)) {
      const date = caja2.querySelector("[data-f=cinicio]").value, end = caja2.querySelector("[data-f=cfin]").value;
      if (!date || !end || end <= date) {
        toast("El fin tiene que ser posterior al inicio.", null, 4e3);
        return;
      }
      return tras(x, "cuenta", { on: true, date, end }, "Cuenta atr\xE1s cambiada.");
    }
    if (f === "fecha" && e.target.value) return tras(x, "fecha", e.target.value, `${cap2(aFecha(e.target.value))}.`);
    if (f === "h1" || f === "h2") {
      const h1 = caja2.querySelector("[data-f=h1]").value || null, h2 = caja2.querySelector("[data-f=h2]").value || null;
      return tras(x, "hora", { start: h1, end: h1 ? h2 : null }, "Hora cambiada.");
    }
  });
  const tecla = (e) => {
    if (e.key === "Escape" && !e.target.dataset?.sugiriendo) {
      e.stopPropagation();
      e.preventDefault();
      cerrarGuardando();
    }
  };
  document.addEventListener("keydown", tecla, true);
  caja2.tabIndex = -1;
  fondo.addEventListener("pointerdown", (e) => {
    if (e.target === fondo) cerrarGuardando();
  });
  const quitar2 = store.on(() => {
    if (fondo.isConnected && !caja2.contains(document.activeElement)) pintar();
  });
  let cerrada2 = false;
  function cerrar2() {
    if (cerrada2) return;
    cerrada2 = true;
    quitar2();
    document.removeEventListener("keydown", tecla, true);
    fondo.classList.remove("ver");
    setTimeout(() => fondo.remove(), 160);
    if (ABIERTA2 === cerrar2) ABIERTA2 = null;
    alCerrar?.();
  }
  ABIERTA2 = cerrar2;
  pintar();
  setTimeout(() => {
    if (!matchMedia("(pointer: coarse)").matches) caja2.querySelector(".agf-txt")?.focus();
  }, 60);
  return cerrar2;
}
var ABIERTA2 = null;
function cerrarFicha() {
  ABIERTA2?.();
}
var fichaAbierta = () => !!ABIERTA2;

// src/ui/arrastre.js
function activarArrastre(raiz, opciones) {
  let estado = null;
  const LONG = 330;
  const abajo = (e) => {
    const fila = e.target.closest("[data-drag]");
    if (!fila || e.button > 0 || e.target.closest("a, button, input, textarea, select")) return;
    estado = { fila, id: fila.dataset.id, x: e.clientX, y: e.clientY, tipo: e.pointerType, activo: false, puntero: e.pointerId };
    if (e.pointerType !== "mouse") estado.timer = setTimeout(() => {
      if (estado) empezar(e);
    }, LONG);
  };
  const empezar = () => {
    const { fila } = estado;
    estado.activo = true;
    const r = fila.getBoundingClientRect();
    const fantasma = fila.cloneNode(true);
    fantasma.classList.add("ag-fantasma");
    fantasma.style.width = `${r.width}px`;
    document.body.appendChild(fantasma);
    estado.fantasma = fantasma;
    estado.dx = estado.x - r.left;
    estado.dy = estado.y - r.top;
    fila.classList.add("ag-origen");
    document.body.classList.add("ag-arrastrando");
    try {
      fila.setPointerCapture(estado.puntero);
    } catch {
    }
    navigator.vibrate?.(12);
    opciones.alEmpezar?.(estado.id);
    mover({ clientX: estado.x, clientY: estado.y });
  };
  const mover = (e) => {
    if (!estado) return;
    if (!estado.activo) {
      const d = Math.hypot(e.clientX - estado.x, e.clientY - estado.y);
      if (estado.tipo === "mouse" && d > 5) empezar();
      else if (estado.tipo !== "mouse" && d > 10) {
        clearTimeout(estado.timer);
        estado = null;
      }
      return;
    }
    e.preventDefault?.();
    estado.px = e.clientX;
    estado.py = e.clientY;
    estado.fantasma.style.transform = `translate(${e.clientX - estado.dx}px, ${e.clientY - estado.dy}px) rotate(1.5deg)`;
    const debajo = document.elementFromPoint(e.clientX, e.clientY);
    const destino = debajo?.closest("[data-drop]") || null;
    if (destino !== estado.destino) {
      estado.destino?.classList.remove("ag-sobre");
      destino?.classList.add("ag-sobre");
      estado.destino = destino;
    }
    autoDesplazar(e.clientX, e.clientY);
  };
  const autoDesplazar = (x, y) => {
    cancelAnimationFrame(estado?.raf);
    if (!estado) return;
    const cont = document.elementFromPoint(x, y)?.closest(".ag-scroll-x, .ag-scroll") || opciones.contenedor?.();
    if (!cont) return;
    const r = cont.getBoundingClientRect(), m = 48;
    let vx = 0, vy = 0;
    if (x < r.left + m) vx = -12;
    else if (x > r.right - m) vx = 12;
    if (y < r.top + m) vy = -12;
    else if (y > r.bottom - m) vy = 12;
    if (!vx && !vy) return;
    cont.scrollBy(vx, vy);
    estado.raf = requestAnimationFrame(() => estado && autoDesplazar(estado.px ?? x, estado.py ?? y));
  };
  const arriba = () => {
    if (!estado) return;
    clearTimeout(estado.timer);
    cancelAnimationFrame(estado.raf);
    const { activo, destino, id, fila, fantasma } = estado;
    estado = null;
    if (!activo) return;
    fantasma.remove();
    fila.classList.remove("ag-origen");
    destino?.classList.remove("ag-sobre");
    document.body.classList.remove("ag-arrastrando");
    const anular = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    window.addEventListener("click", anular, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", anular, { capture: true }), 50);
    opciones.alTerminar?.();
    if (destino) opciones.alSoltar(id, destino.dataset.drop, destino);
  };
  const cancelarToque = (e) => {
    if (estado?.activo) e.preventDefault();
  };
  raiz.addEventListener("pointerdown", abajo);
  window.addEventListener("pointermove", mover, { passive: false });
  window.addEventListener("pointerup", arriba);
  window.addEventListener("pointercancel", arriba);
  raiz.addEventListener("touchmove", cancelarToque, { passive: false });
  raiz.addEventListener("contextmenu", (e) => {
    if (e.target.closest("[data-drag]") && e.pointerType !== "mouse") e.preventDefault();
  });
  return () => {
    raiz.removeEventListener("pointerdown", abajo);
    window.removeEventListener("pointermove", mover);
    window.removeEventListener("pointerup", arriba);
    window.removeEventListener("pointercancel", arriba);
    raiz.removeEventListener("touchmove", cancelarToque);
  };
}
function activarDeslizar(raiz, { accion: accion2, etiqueta }) {
  let s = null;
  const TOPE = 90;
  raiz.addEventListener("touchstart", (e) => {
    const fila = e.target.closest(".ag-row");
    if (!fila || e.touches.length !== 1 || fila.classList.contains("k-periodo")) {
      s = null;
      return;
    }
    s = { fila, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, decidido: false, horizontal: false };
  }, { passive: true });
  raiz.addEventListener("touchmove", (e) => {
    if (!s || document.body.classList.contains("ag-arrastrando")) return;
    const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
    if (!s.decidido) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.decidido = true;
      s.horizontal = Math.abs(dx) > Math.abs(dy) * 1.4;
    }
    if (!s.horizontal) return;
    e.preventDefault();
    s.dx = dx;
    s.fila.style.transform = `translateX(${dx}px)`;
    s.fila.dataset.desliz = dx > 0 ? "der" : "izq";
    s.fila.style.setProperty("--etq", `"${etiqueta(dx > 0 ? "der" : "izq")}"`);
    s.fila.classList.toggle("pasado", Math.abs(dx) > TOPE);
  }, { passive: false });
  raiz.addEventListener("touchend", () => {
    if (!s) return;
    const { fila, dx, horizontal } = s;
    s = null;
    if (!horizontal) return;
    fila.style.transition = "transform .18s ease";
    fila.style.transform = "";
    setTimeout(() => {
      fila.style.transition = "";
      fila.classList.remove("pasado");
      delete fila.dataset.desliz;
    }, 200);
    if (Math.abs(dx) > TOPE) accion2(fila.dataset.id, dx > 0 ? "der" : "izq");
  });
}

// src/ui/vista.js
var VISTAS = [["tareas", "Tareas"], ["agenda", "Agenda"], ["semana", "Semana"], ["mes", "Mes"], ["ano", "A\xF1o"]];
var CON_TABLERO = /* @__PURE__ */ new Set(["tareas", "semana"]);
var ACCIONES_DESLIZ = { hoy: "Para hoy", manana: "Ma\xF1ana", semana: "+1 semana", sinfecha: "Sin fecha", hecha: "Hecha", eliminar: "Borrar", duplicar: "Duplicar", nada: "" };
var ICO2 = {
  izq: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  der: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  buscar: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  tablero: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  puntos: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>'
};
function montarVista(el, store, folio) {
  const S2 = {
    vista: store.ajustes.vista || "tareas",
    ancla: hoy(),
    selDia: hoy(),
    q: "",
    sel: /* @__PURE__ */ new Set(),
    foco: null,
    scroll: {}
  };
  el.classList.add("ag-app");
  el.tabIndex = -1;
  el.innerHTML = `
    <header class="ag-cab">
      <nav class="ag-vistas" role="tablist">${VISTAS.map(([k, n]) => `<button data-v="${k}" role="tab">${n}</button>`).join("")}</nav>
      <div class="ag-nav">
        <button class="ag-ib" data-a="prev" aria-label="Anterior">${ICO2.izq}</button>
        <button class="ag-hoy" data-a="hoy">Hoy</button>
        <button class="ag-ib" data-a="next" aria-label="Siguiente">${ICO2.der}</button>
        <span class="ag-titulo"></span>
      </div>
      <span class="grow"></span>
      <label class="ag-busca">${ICO2.buscar}<input type="search" placeholder="Buscar  # @" aria-label="Buscar en la agenda"></label>
      <button class="ag-ib ag-md" data-a="md" title="Ver el .md" aria-label="Ver el .md">.md</button>
      <div class="ag-modo" role="group" aria-label="Lista o tablero">
        <button data-a="lista" title="Lista (b)">${ICO2.lista}</button><button data-a="tablero" title="Tablero (b)">${ICO2.tablero}</button>
      </div>
    </header>
    <div class="ag-rap"></div>
    <div class="ag-aviso" hidden></div>
    <main class="ag-cuerpo-vista ag-scroll"></main>
    <div class="ag-varias" hidden></div>`;
  const $ = (s) => el.querySelector(s);
  const cuerpo = $(".ag-cuerpo-vista");
  const busca = $(".ag-busca input");
  const rapido = montarRapido($(".ag-rap"), store);
  const tablero = () => CON_TABLERO.has(S2.vista) && !!store.ajustes.tableros?.[S2.vista];
  const ctx = () => ({ T: hoy(), tipos: store.doc?.yaml.data.tipos || {}, sel: S2.sel, foco: S2.foco, aviso: +store.doc?.yaml.data.espera_aviso_dias || 7, arrastrar: true });
  const vis = () => store.doc ? store.doc.items.filter((i) => !S2.q || coincide(i, S2.q)) : [];
  function pintar() {
    const clave2 = `${S2.vista}:${tablero()}`;
    const antes = { y: cuerpo.scrollTop, x: cuerpo.querySelector(".ag-scroll-x")?.scrollLeft || 0 };
    el.querySelectorAll(".ag-vistas button").forEach((b) => b.setAttribute("aria-selected", b.dataset.v === S2.vista));
    $(".ag-modo").hidden = !CON_TABLERO.has(S2.vista) || !!S2.q;
    el.querySelectorAll(".ag-modo button").forEach((b) => b.classList.toggle("on", b.dataset.a === "tablero" === tablero()));
    $(".ag-nav").hidden = S2.vista === "tareas" || !!S2.q;
    el.dataset.vista = S2.vista;
    el.classList.toggle("con-tablero", tablero());
    $(".ag-titulo").textContent = titulo();
    const aviso = $(".ag-aviso");
    if (store.filtroPedido != null) {
      S2.q = store.filtroPedido;
      busca.value = S2.q;
      store.filtroPedido = null;
    }
    if (!store.path || !store.doc) {
      cuerpo.innerHTML = sinArchivo();
      aviso.hidden = true;
      return;
    }
    pintarAviso(aviso);
    const c = ctx();
    let h;
    if (S2.q) h = resultados(c);
    else if (S2.vista === "tareas") h = tablero() ? tareasTablero(c) : tareasLista(c);
    else if (S2.vista === "agenda") h = agenda(c);
    else if (S2.vista === "semana") h = tablero() ? semanaTablero(c) : semana(c);
    else if (S2.vista === "mes") h = mes(c);
    else h = ano(c);
    const teniaFoco = el.contains(document.activeElement) || document.activeElement === document.body;
    cuerpo.innerHTML = h;
    if (teniaFoco && (!document.activeElement || document.activeElement === document.body) && !fichaAbierta()) el.focus({ preventScroll: true });
    if (S2.scroll.clave === clave2) {
      cuerpo.scrollTop = antes.y;
      const sx = cuerpo.querySelector(".ag-scroll-x");
      if (sx) sx.scrollLeft = antes.x;
    }
    S2.scroll.clave = clave2;
    pintarVarias();
  }
  function pintarAviso(aviso) {
    if (store.error) {
      aviso.hidden = false;
      aviso.className = "ag-aviso";
      aviso.textContent = `No se ha podido leer: ${store.error}`;
      return;
    }
    const raras = store.doc.items.map((it) => ({ it, motivo: dudosa(it) })).filter((x) => x.motivo).sort((a, b) => a.it.ln - b.it.ln);
    aviso.hidden = !raras.length;
    aviso.className = "ag-aviso ag-raras";
    if (!raras.length) {
      aviso.innerHTML = "";
      S2.verRaras = false;
      return;
    }
    aviso.innerHTML = `<button class="ag-raras-b" data-a="raras" aria-expanded="${!!S2.verRaras}">\u26A0 ${raras.length === 1 ? "1 l\xEDnea" : `${raras.length} l\xEDneas`} que la agenda no entiende bien <span>${S2.verRaras ? "Ocultar" : "Ver"}</span></button>
      ${S2.verRaras ? `<ul class="ag-raras-l">${raras.map(({ it, motivo }) => `<li><button data-ln="${it.ln}" title="Ir a la l\xEDnea ${it.ln + 1} del .md"><b>${esc(it.date ? fechaRel(it.date, hoy()) : "")}</b> ${esc((it.text || "").slice(0, 90))}<small>${esc(motivo)}</small></button></li>`).join("")}</ul>` : ""}`;
  }
  function titulo() {
    const [y, m] = agenda_core_default.parts(S2.ancla);
    if (S2.vista === "semana") {
      const mon = agenda_core_default.monday(S2.ancla);
      const sun = agenda_core_default.addDays(mon, 6);
      const [, m1, d1] = agenda_core_default.parts(mon), [, m2, d2] = agenda_core_default.parts(sun);
      return m1 === m2 ? `${d1}\u2013${d2} ${agenda_core_default.MESES[m1 - 1]}` : `${d1} ${agenda_core_default.MESES_C[m1 - 1]} \u2013 ${d2} ${agenda_core_default.MESES_C[m2 - 1]}`;
    }
    if (S2.vista === "mes") return `${cap2(agenda_core_default.MESES[m - 1])} ${y}`;
    if (S2.vista === "ano") {
      if (!store.doc) return String(y);
      const i = inicioAno(), [yi, mi] = agenda_core_default.parts(i);
      return mi === 1 ? String(yi) : `Curso ${yi}-${String(yi + 1).slice(2)}`;
    }
    if (S2.vista === "agenda") return S2.ancla === hoy() ? "Desde hoy" : `Desde el ${fechaRel(S2.ancla)}`;
    return "";
  }
  function sinArchivo() {
    const mds = folio.vault.files().filter((f) => /\.md$/i.test(f));
    return `<div class="ag-vacio-app"><h2>No encuentro tu agenda</h2>
      <p>Elige el .md de la agenda (con \xABproyectos:\xBB en el YAML y una secci\xF3n \xAB## Calendario\xBB).</p>
      <select class="ag-elige"><option value="">Elegir archivo\u2026</option>${mds.map((f) => `<option>${esc(f)}</option>`).join("")}</select></div>`;
  }
  function tareasLista(c) {
    const L = listas({ ...store.doc, items: vis() }, c.T);
    const atr = L.hoy.filter((i) => i.date < c.T).length;
    const extraHoy = atr ? `<button class="ag-pill mal" data-a="todashoy">${atr} ${atr === 1 ? "atrasada" : "atrasadas"} \xB7 todas para hoy</button>` : "";
    return `<div class="ag-lista">
      ${grupoHTML("Para hoy", L.hoy, c, { fecha: true, siempre: true, vacio: "Nada para hoy.", extra: extraHoy, drop: "col:hoy", cls: "g-hoy" })}
      ${grupoHTML("Pr\xF3ximas", L.proximas, c, { fecha: true, drop: "col:tarea" })}
      ${grupoHTML("Sin fecha", L.sinFecha, c, { drop: "col:tarea" })}
      ${L.cats.map((k) => grupoHTML(k.nombre, k.items, c, { fecha: true, siempre: true, drop: `col:cat:${k.nombre}`, extra: botonCat(k.nombre) })).join("")}
      ${grupoHTML("En espera", L.espera, c, { drop: "col:espera" })}
      ${grupoHTML("Difusi\xF3n", L.difusion, c, { drop: "col:difusion" })}
      <button class="ag-nueva-cat" data-a="nuevacat">${ICO2.mas}Nueva categor\xEDa</button>
    </div>`;
  }
  const botonCat = (nombre) => `<button class="ag-ib mini ag-cat-b" data-cat="${esc(nombre)}" title="Renombrar, mover o borrar la categor\xEDa" aria-label="Opciones de la categor\xEDa ${esc(nombre)}">${ICO2.puntos}</button>`;
  function columna(titulo2, items, c, drop, opts = {}) {
    return `<section class="ag-col${opts.cls ? ` ${opts.cls}` : ""}" data-drop="${esc(drop)}">
      <header class="ag-colh"><span>${esc(titulo2)}</span><span class="ag-n">${items.length}</span>${opts.extra || ""}${opts.mas ? `<button class="ag-ib mini" data-mas="${esc(opts.mas)}" aria-label="A\xF1adir aqu\xED">${ICO2.mas}</button>` : ""}</header>
      <div class="ag-colb">${items.map((i) => filaHTML(i, c, { fecha: opts.fecha })).join("") || '<p class="ag-nada">\u2014</p>'}</div>
    </section>`;
  }
  function tareasTablero(c) {
    const L = listas({ ...store.doc, items: vis() }, c.T);
    return `<div class="ag-tablero ag-scroll-x">
      ${columna("Hoy", L.hoy, c, "col:hoy", { fecha: true, cls: "g-hoy" })}
      ${columna("Tareas", [...L.proximas, ...L.sinFecha], c, "col:tarea", { fecha: true })}
      ${L.cats.map((k) => columna(k.nombre, k.items, c, `col:cat:${k.nombre}`, { fecha: true, extra: botonCat(k.nombre) })).join("")}
      ${columna("En espera", L.espera, c, "col:espera")}
      ${columna("Difusi\xF3n", L.difusion, c, "col:difusion")}
      <button class="ag-col ag-col-nueva" data-a="nuevacat">${ICO2.mas}<span>Nueva categor\xEDa</span></button>
    </div>`;
  }
  function diaHTML(d, c, { siempre = false, compacto = false } = {}) {
    const x = dayItems(d, vis(), c.T);
    const filas = [...x.per.map((p) => filaHTML(p, c)), ...x.ev.map((i) => filaHTML(i, c)), ...x.tasks.map((i) => filaHTML(i, c, { fecha: i.date && i.date < c.T }))];
    if (!filas.length && !siempre) return "";
    const k = (agenda_core_default.dow(d) + 6) % 7, fest = store.fest?.has(d);
    const [, m, dd] = agenda_core_default.parts(d);
    const cls = ["ag-dia", d === c.T ? "hoy" : "", k >= 5 ? "finde" : "", fest ? "fest" : "", d < c.T ? "pasado" : ""].filter(Boolean).join(" ");
    return `<section class="${cls}" data-drop="dia:${d}" data-dia="${d}">
      <header class="ag-diah"><span class="ag-dn">${dd}</span><span class="ag-dd">${cap2(agenda_core_default.DIAS[agenda_core_default.dow(d)])}<small>${agenda_core_default.MESES_C[m - 1]}${d === c.T ? " \xB7 hoy" : fest ? " \xB7 festivo" : ""}</small></span><span class="grow"></span><button class="ag-ib mini" data-mas="${d}" aria-label="A\xF1adir este d\xEDa">${ICO2.mas}</button></header>
      ${filas.join("") || `<p class="ag-nada">${compacto ? "" : "Nada."}</p>`}
    </section>`;
  }
  function agenda(c) {
    let h = "";
    for (let i = 0; i < 42; i++) {
      const d = agenda_core_default.addDays(S2.ancla, i);
      h += diaHTML(d, c, { siempre: d === c.T });
    }
    return `<div class="ag-agenda">${h || '<p class="ag-nada">Nada en estas semanas.</p>'}<button class="ag-mas-dias" data-a="next">M\xE1s d\xEDas \u203A</button></div>`;
  }
  function semana(c) {
    const mon = agenda_core_default.monday(S2.ancla);
    let h = "";
    for (let k = 0; k < 7; k++) {
      const d = agenda_core_default.addDays(mon, k);
      const lab = k < 5 && !store.fest?.has(d);
      h += diaHTML(d, c, { siempre: lab || d === c.T });
    }
    return `<div class="ag-semana">${h}</div>`;
  }
  function semanaTablero(c) {
    const mon = agenda_core_default.monday(S2.ancla);
    let h = "";
    for (let k = 0; k < 7; k++) {
      const d = agenda_core_default.addDays(mon, k), x = dayItems(d, vis(), c.T);
      const items = [...x.per, ...x.ev, ...x.tasks];
      if (k >= 5 && !items.length && d !== c.T) continue;
      const [, m, dd] = agenda_core_default.parts(d);
      h += `<section class="ag-col${d === c.T ? " g-hoy" : ""}${store.fest?.has(d) ? " fest" : ""}" data-drop="dia:${d}">
        <header class="ag-colh"><span>${cap2(agenda_core_default.DIAS_C[agenda_core_default.dow(d)])} ${dd} <small>${agenda_core_default.MESES_C[m - 1]}</small></span><span class="ag-n">${items.length}</span><button class="ag-ib mini" data-mas="${d}" aria-label="A\xF1adir este d\xEDa">${ICO2.mas}</button></header>
        <div class="ag-colb">${items.map((i) => filaHTML(i, c)).join("") || '<p class="ag-nada">\u2014</p>'}</div></section>`;
    }
    return `<div class="ag-tablero ag-scroll-x">${h}</div>`;
  }
  function mes(c) {
    const [y, m] = agenda_core_default.parts(S2.ancla);
    const primero = agenda_core_default.ymd(y, m, 1), ini = agenda_core_default.monday(primero);
    const sel = S2.selDia && S2.selDia.slice(0, 7) === primero.slice(0, 7) ? S2.selDia : c.T.slice(0, 7) === primero.slice(0, 7) ? c.T : primero;
    S2.selDia = sel;
    const todos = vis();
    let celdas = "";
    for (let i = 0; i < 42; i++) {
      const d = agenda_core_default.addDays(ini, i);
      if (i === 35 && d.slice(0, 7) !== primero.slice(0, 7)) break;
      const x = dayItems(d, todos, c.T);
      const evs = [...x.per, ...x.ev], n = evs.length + x.tasks.length;
      const fuera = d.slice(0, 7) !== primero.slice(0, 7);
      const k = (agenda_core_default.dow(d) + 6) % 7;
      const cls = ["ag-cel", fuera ? "fuera" : "", d === c.T ? "hoy" : "", d === sel ? "sel" : "", k >= 5 ? "finde" : "", store.fest?.has(d) ? "fest" : ""].filter(Boolean).join(" ");
      const rayas = x.per.slice(0, 3).map((i2) => `<span class="ag-raya" title="${esc(shortCode(i2.projects[0] || ""))} ${esc(i2.text)}"></span>`).join("");
      const asunto = (i2) => i2.text.replace(/==|#[A-ZÁÉÍÓÚÑ]+\b|\[|\]/g, "").replace(/\s+/g, " ").trim() || shortCode(i2.projects[0] || "");
      const barras = x.ev.slice(0, 3).map((i2) => `<span class="ag-barra">${i2.start ? `<b>${esc(i2.start)}</b> ` : ""}${esc(asunto(i2))}</span>`).join("");
      const resto = x.ev.length - 3;
      celdas += `<button class="${cls}" data-dia="${d}" data-drop="dia:${d}"><span class="ag-celn">${agenda_core_default.parts(d)[2]}</span>${rayas ? `<span class="ag-rayas">${rayas}</span>` : ""}${barras}${resto > 0 ? `<span class="ag-celmas">+${resto}</span>` : ""}${x.tasks.length ? `<span class="ag-puntos t" title="${x.tasks.length} ${x.tasks.length === 1 ? "tarea" : "tareas"}">${"\u2022".repeat(Math.min(3, x.tasks.length))}</span>` : ""}</button>`;
    }
    return `<div class="ag-mes"><div class="ag-rejilla">${["L", "M", "X", "J", "V", "S", "D"].map((d) => `<span class="ag-semh">${d}</span>`).join("")}${celdas}</div>
      <div class="ag-mes-dia">${diaHTML(sel, c, { siempre: true })}</div></div>`;
  }
  function inicioAno() {
    const cr = agenda_core_default.cursoRange(store.doc.yaml, hoy());
    const mesIni = cr?.date ? agenda_core_default.parts(cr.date)[1] : 1;
    const [y, m] = agenda_core_default.parts(S2.ancla);
    return agenda_core_default.ymd(m >= mesIni ? y : y - 1, mesIni, 1);
  }
  function ano(c) {
    const ini0 = inicioAno(), todos = vis();
    const cuenta = /* @__PURE__ */ new Map();
    for (const it of todos) {
      if (it.done || !it.date) continue;
      if (isPeriod(it)) continue;
      cuenta.set(it.date, (cuenta.get(it.date) || 0) + 1);
    }
    let h = "";
    for (let k = 0; k < 12; k++) {
      const [y0, m0] = agenda_core_default.parts(ini0), mm = m0 - 1 + k, y = y0 + Math.floor(mm / 12), m = mm % 12 + 1;
      const primero = agenda_core_default.ymd(y, m, 1), ini = agenda_core_default.monday(primero);
      let dias = "";
      for (let i = 0; i < 42; i++) {
        const d = agenda_core_default.addDays(ini, i);
        if (d.slice(0, 7) !== primero.slice(0, 7)) {
          dias += '<span class="ag-ad vacio"></span>';
          continue;
        }
        const n = cuenta.get(d) || 0, k2 = (agenda_core_default.dow(d) + 6) % 7;
        const niv = n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4;
        dias += `<button class="ag-ad n${niv}${d === c.T ? " hoy" : ""}${k2 >= 5 ? " finde" : ""}${store.fest?.has(d) ? " fest" : ""}" data-dia="${d}" data-ir="mes" title="${agenda_core_default.parts(d)[2]} ${agenda_core_default.MESES_C[m - 1]}: ${n} ${n === 1 ? "cosa" : "cosas"}">${agenda_core_default.parts(d)[2]}</button>`;
      }
      h += `<section class="ag-am"><header>${cap2(agenda_core_default.MESES[m - 1])}${m === 1 || k === 0 ? ` <small>${y}</small>` : ""}</header><div class="ag-amg">${["L", "M", "X", "J", "V", "S", "D"].map((d) => `<span class="ag-semh">${d}</span>`).join("")}${dias}</div></section>`;
    }
    return `<div class="ag-ano">${h}</div>`;
  }
  function resultados(c) {
    const items = vis();
    const sinF = items.filter((i) => !i.date && !i.done);
    const conF = unicosPer(items.filter(isPeriod)).concat(items.filter((i) => i.date && !isPeriod(i) && !i.done)).sort(byDate);
    const futuras = conF.filter((i) => (i.end || i.date) >= c.T), pasadas = conF.filter((i) => (i.end || i.date) < c.T).reverse();
    if (!sinF.length && !conF.length) return `<p class="ag-nada grande">Nada coincide con \xAB${esc(S2.q)}\xBB.</p>`;
    return `<div class="ag-lista">${grupoHTML("Sin fecha", sinF, c)}${grupoHTML("Desde hoy", futuras, c, { fecha: true })}${grupoHTML("Antes", pasadas, c, { fecha: true })}</div>`;
  }
  function pintarVarias() {
    const b = $(".ag-varias");
    const n = [...S2.sel].filter((id) => store.byId(id)).length;
    b.hidden = !n;
    if (!n) return;
    b.innerHTML = `<span><b>${n}</b> ${n === 1 ? "elegida" : "elegidas"}</span>
      <button data-va="hoy">Hoy</button><button data-va="manana">Ma\xF1ana</button><button data-va="lunes">Lunes</button>
      <label class="ag-vf">Fecha\u2026<input type="date" data-va="fecha"></label><button data-va="sinfecha">Sin fecha</button>
      <button data-va="eliminar" class="peligro">Borrar</button><button data-va="fin" aria-label="Terminar">\u2715</button>`;
  }
  const elegidas = () => [...S2.sel].map((id) => store.byId(id)).filter(Boolean);
  async function enVarias(a, v) {
    const its = elegidas();
    if (a === "fin") {
      S2.sel.clear();
      pintar();
      return;
    }
    const msg = { hoy: "para hoy", manana: "para ma\xF1ana", lunes: "para el lunes", fecha: v ? aFecha(v) : "", sinfecha: "sin fecha", eliminar: "borradas" }[a];
    S2.sel.clear();
    await store.acciones(its, a, v, `${its.length} ${msg}.`);
  }
  async function soltar(id, destino) {
    const it = store.byId(id);
    if (!it) return;
    const grupo = S2.sel.has(id) && S2.sel.size > 1 ? elegidas() : [it];
    const hacer = (a, v, msg) => grupo.length > 1 ? store.acciones(grupo, a, v, `${grupo.length} \xB7 ${msg}`) : store.accion(it, a, v, msg);
    if (destino.startsWith("dia:")) {
      const d = destino.slice(4);
      if (grupo.length === 1 && it.date === d) return;
      return hacer("fecha", d, `${cap2(aFecha(d))}.`);
    }
    const col = destino.slice(4);
    if (col === "hoy") return hacer("hoy", null, "Para hoy.");
    if (col === "tarea") {
      if (it.kind === "tarea" && !it.cat) return it.date && it.date <= hoy() ? hacer("sinfecha", null, "Sin fecha.") : null;
      return hacer("tipo", "tarea", "A Tareas.");
    }
    if (col === "espera" || col === "difusion") return it.kind === col ? null : hacer("tipo", col, col === "espera" ? "A En espera." : "A Difusi\xF3n.");
    if (col.startsWith("cat:")) return hacer("tipo", col, `A ${col.slice(4)}.`);
  }
  function irVista(v) {
    if (!VISTAS.some(([k]) => k === v)) return;
    S2.vista = v;
    store.guardarAjustes({ vista: v });
    pintar();
  }
  function navegar(n) {
    if (S2.vista === "semana" || S2.vista === "agenda") S2.ancla = agenda_core_default.addDays(S2.ancla, n * (S2.vista === "agenda" ? 28 : 7));
    else if (S2.vista === "mes") {
      const [y, m] = agenda_core_default.parts(S2.ancla), nm = m + n;
      S2.ancla = agenda_core_default.ymd(y + Math.floor((nm - 1) / 12), ((nm - 1) % 12 + 12) % 12 + 1, 1);
      S2.selDia = null;
    } else if (S2.vista === "ano") {
      const [y] = agenda_core_default.parts(S2.ancla);
      S2.ancla = agenda_core_default.ymd(y + n, 1, 1);
    }
    pintar();
    cuerpo.scrollTop = 0;
  }
  el.addEventListener("click", async (e) => {
    const t = e.target;
    const vb = t.closest(".ag-vistas button");
    if (vb) return irVista(vb.dataset.v);
    const a = t.closest("[data-a]")?.dataset.a;
    if (a === "prev" || a === "next") return navegar(a === "prev" ? -1 : 1);
    if (a === "hoy") {
      S2.ancla = hoy();
      S2.selDia = hoy();
      pintar();
      cuerpo.scrollTop = 0;
      return;
    }
    if (a === "md") {
      store.abrirMd();
      return;
    }
    if (a === "lista" || a === "tablero") {
      await store.guardarAjustes({ tableros: { ...store.ajustes.tableros, [S2.vista]: a === "tablero" } });
      pintar();
      return;
    }
    if (a === "raras") {
      S2.verRaras = !S2.verRaras;
      pintarAviso($(".ag-aviso"));
      return;
    }
    const raraLn = t.closest(".ag-raras-l [data-ln]");
    if (raraLn) {
      store.abrirMd(Number(raraLn.dataset.ln));
      return;
    }
    if (a === "nuevacat") {
      abrirCategorias(store, { nueva: true, alCerrar: () => el.focus({ preventScroll: true }) });
      return;
    }
    const cb = t.closest("[data-cat]");
    if (cb) {
      abrirCategorias(store, { foco: cb.dataset.cat, alCerrar: () => el.focus({ preventScroll: true }) });
      return;
    }
    if (a === "todashoy") {
      const its = listas(store.doc, hoy()).hoy.filter((i) => i.date < hoy());
      return store.acciones(its, "hoy", null, `${its.length} para hoy.`);
    }
    const mas = t.closest("[data-mas]");
    if (mas) {
      const v = mas.dataset.mas;
      if (/^\d{4}-/.test(v)) rapido.ponerFecha(v);
      else rapido.foco();
      return;
    }
    const va = t.closest("[data-va]");
    if (va && va.tagName !== "INPUT" && !va.closest("label")) return enVarias(va.dataset.va);
    const fila = t.closest(".ag-row");
    if (fila && !t.closest("a")) {
      const id = fila.dataset.id;
      if (e.ctrlKey || e.metaKey || S2.sel.size) {
        S2.sel.has(id) ? S2.sel.delete(id) : S2.sel.add(id);
        pintar();
        return;
      }
      S2.foco = id;
      abrirFicha(store, folio, id, { alCerrar: () => el.focus({ preventScroll: true }) });
      return;
    }
    const dia = t.closest("[data-dia]");
    if (dia && !t.closest(".ag-dia")) {
      S2.selDia = dia.dataset.dia;
      if (dia.dataset.ir === "mes") {
        S2.ancla = agenda_core_default.ymd(...agenda_core_default.parts(S2.selDia).slice(0, 2), 1);
        S2.vista = "mes";
        store.guardarAjustes({ vista: "mes" });
      }
      pintar();
    }
  });
  el.addEventListener("change", async (e) => {
    if (e.target.matches(".ag-elige") && e.target.value) {
      await store.guardarAjustes({ archivo: e.target.value });
      await store.elegirArchivo();
    }
    if (e.target.matches("[data-va=fecha]") && e.target.value) enVarias("fecha", e.target.value);
  });
  let largo = null;
  el.addEventListener("pointerdown", (e) => {
    const fila = e.target.closest(".ag-row");
    if (!fila || e.pointerType === "mouse" || tablero()) return;
    largo = setTimeout(() => {
      S2.sel.add(fila.dataset.id);
      navigator.vibrate?.(15);
      pintar();
      largo = null;
    }, 520);
  });
  ["pointerup", "pointermove", "pointercancel"].forEach((ev) => el.addEventListener(ev, (e) => {
    if (largo && (ev !== "pointermove" || Math.abs(e.movementX) + Math.abs(e.movementY) > 6)) {
      clearTimeout(largo);
      largo = null;
    }
  }));
  busca.addEventListener("input", () => {
    S2.q = busca.value.trim();
    pintar();
  });
  busca.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      busca.value = "";
      S2.q = "";
      pintar();
      el.focus();
    }
  });
  el.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey || fichaAbierta()) return;
    const k = e.key;
    if (/^[1-5]$/.test(k)) {
      irVista(VISTAS[Number(k) - 1][0]);
      e.preventDefault();
      return;
    }
    if (k === "n") {
      rapido.foco();
      e.preventDefault();
      return;
    }
    if (k === "/") {
      busca.focus();
      e.preventDefault();
      return;
    }
    if (k === "b" && CON_TABLERO.has(S2.vista)) {
      el.querySelector(`[data-a=${tablero() ? "lista" : "tablero"}]`).click();
      return;
    }
    if (k === "t") {
      el.querySelector("[data-a=hoy]").click();
      return;
    }
    if ((k === "ArrowLeft" || k === "ArrowRight") && S2.vista !== "tareas") {
      navegar(k === "ArrowLeft" ? -1 : 1);
      e.preventDefault();
      return;
    }
    if (k === "Escape" && S2.sel.size) {
      S2.sel.clear();
      pintar();
      return;
    }
    const filas = [...cuerpo.querySelectorAll(".ag-row")];
    if (k === "j" || k === "k" || k === "ArrowDown" || k === "ArrowUp") {
      if (!filas.length) return;
      e.preventDefault();
      let i = filas.findIndex((f) => f.dataset.id === S2.foco);
      i = i < 0 ? 0 : Math.max(0, Math.min(filas.length - 1, i + (k === "j" || k === "ArrowDown" ? 1 : -1)));
      S2.foco = filas[i].dataset.id;
      filas.forEach((f) => f.classList.toggle("foco", f.dataset.id === S2.foco));
      filas[i].scrollIntoView({ block: "nearest" });
      return;
    }
    const it = S2.foco && store.byId(S2.foco);
    if (!it) return;
    if (k === "Enter") {
      abrirFicha(store, folio, it.id, { alCerrar: () => el.focus({ preventScroll: true }) });
      e.preventDefault();
    }
    if (k === "Delete" || k === "Backspace") {
      store.accion(it, "eliminar", null, it.kind === "evento" ? "Eliminado." : "Borrada.");
      e.preventDefault();
    }
  });
  const quitarArrastre = activarArrastre(el, { contenedor: () => cuerpo.querySelector(".ag-scroll-x") || cuerpo, alSoltar: soltar });
  activarDeslizar(cuerpo, {
    etiqueta: (lado) => ACCIONES_DESLIZ[lado === "der" ? store.ajustes.deslizarDer : store.ajustes.deslizarIzq] || "",
    accion: (id, lado) => {
      const a = lado === "der" ? store.ajustes.deslizarDer : store.ajustes.deslizarIzq;
      const it = store.byId(id);
      if (!it || a === "nada") return;
      store.accion(it, a, null, `${ACCIONES_DESLIZ[a]}.`);
    }
  });
  const quitar2 = store.on(pintar);
  pintar();
  return {
    destruir() {
      quitar2();
      quitarArrastre();
      cerrarFicha();
    },
    mostrar() {
      pintar();
    },
    foco() {
      el.focus({ preventScroll: true });
    },
    rapido
  };
}

// src/ui/estilos.js
var CSS2 = `
.ag-app { --ag-tarea: var(--accent); --ag-evento: #3daee9; --ag-espera: #f6a623; --ag-difusion: #27ae60; --ag-mal: #e5484d; --ag-r: 0.7143rem;
  --ag-pro-bg: color-mix(in srgb, var(--accent) 14%, transparent); --ag-pro-tx: var(--text); --ag-mark-bg: color-mix(in srgb, #fce5a8 70%, transparent);
  flex: 1; display: flex; flex-direction: column; min-height: 0; background: var(--bg); color: var(--text); font: 1rem/1.45 var(--font-ui); outline: none; position: relative; }
.ag-app .grow { flex: 1; }
.ag-app svg { width: 1.2857rem; height: 1.2857rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ag-cab { display: flex; align-items: center; gap: 0.7143rem; padding: 0.7143rem 1.1429rem 0.4286rem; flex-wrap: wrap; }
.ag-cab > .grow { display: none; }
.ag-vistas { display: flex; background: var(--bg-3); border-radius: 0.6429rem; padding: 0.2143rem; gap: 2px; }
.ag-vistas button { padding: 0.3571rem 0.8571rem; border-radius: 0.5rem; color: var(--text-muted); font-weight: 550; font-size: 0.9643rem; transition: background .12s, color .12s; }
.ag-vistas button:hover { color: var(--text); }
.ag-vistas button[aria-selected=true] { background: var(--bg); color: var(--text); box-shadow: 0 1px 0.2143rem rgba(0,0,0,.18); }
.ag-nav { display: flex; align-items: center; gap: 0.2857rem; min-width: 0; max-width: 100%; }
.ag-nav[hidden], .ag-modo[hidden] { display: none; }
.ag-ib { width: 2.2857rem; height: 2.2857rem; display: inline-grid; place-items: center; border-radius: 0.5714rem; color: var(--text-muted); flex: none; }
.ag-ib:hover { background: var(--bg-hover); color: var(--text); }
.ag-ib.mini { width: 1.8571rem; height: 1.8571rem; opacity: .55; }
.ag-md { width: auto; padding: 0 0.6429rem; font-size: 0.8571rem; font-weight: 600; margin-right: 0.4286rem; }
.ag-ib.mini svg { width: 1.0714rem; height: 1.0714rem; }
.ag-ib.mini:hover { opacity: 1; }
.ag-hoy { padding: 0.3571rem 0.8571rem; border-radius: 0.5714rem; border: 1px solid var(--border); font-weight: 550; font-size: 0.9286rem; }
.ag-hoy:hover { background: var(--bg-hover); }
.ag-titulo { font-weight: 650; font-size: 1.0714rem; margin-left: 0.4286rem; white-space: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ag-busca { display: flex; align-items: center; gap: 0.4286rem; background: var(--bg-3); border-radius: 0.6429rem; padding: 0 0.7143rem; height: 2.4286rem; color: var(--text-muted); min-width: 7.8571rem; flex: 1 1 10rem; max-width: 18.5714rem; margin-left: auto; }
.ag-busca input { border: 0; background: none; outline: none; color: var(--text); font: inherit; width: 100%; min-width: 0; }
.ag-busca:focus-within { box-shadow: 0 0 0 2px var(--accent); }
.ag-modo { display: flex; background: var(--bg-3); border-radius: 0.6429rem; padding: 0.2143rem; }
.ag-modo button { width: 2.2857rem; height: 2rem; display: grid; place-items: center; border-radius: 0.5rem; color: var(--text-muted); }
.ag-modo button.on { background: var(--bg); color: var(--text); box-shadow: 0 1px 0.2143rem rgba(0,0,0,.18); }

/* A\xF1adir */
.ag-rap { padding: 2px 1.1429rem 0.5714rem; }
.ag-rapido { background: var(--bg-2); border: 1px solid var(--border); border-radius: 0.8571rem; transition: box-shadow .15s, border-color .15s; }
.ag-rapido:focus-within { border-color: var(--accent); box-shadow: 0 0 0 0.2143rem color-mix(in srgb, var(--accent) 22%, transparent); }
.agr-linea { display: flex; align-items: center; gap: 0.5714rem; padding: 0.2857rem 0.4286rem 0.2857rem 0.8571rem; }
.agr-mas { color: var(--accent); flex: none; }
.agr-in { flex: 1; min-width: 0; border: 0; background: none; outline: none; font: inherit; font-size: 1.0714rem; color: var(--text); padding: 0.5rem 0; }
.agr-ok { width: 2.2857rem; height: 2.2857rem; border-radius: 0.5714rem; background: var(--accent-strong, var(--accent)); color: #fff; font-weight: 700; opacity: 0; transition: opacity .12s; }
.ag-rapido.escribiendo .agr-ok { opacity: 1; }
.agr-pie { display: none; align-items: center; gap: 0.5714rem; padding: 0 0.7143rem 0.5714rem 0.8571rem; flex-wrap: wrap; }
.ag-rapido.escribiendo .agr-pie { display: flex; } /* solo mientras se escribe: al salir del campo no se mueve nada */
.agr-tipos { display: flex; gap: 2px; background: var(--bg-3); border-radius: 0.5rem; padding: 2px; }
.agr-tipos button { padding: 2px 0.6429rem; border-radius: 0.3571rem; font-size: 0.8571rem; color: var(--text-muted); }
.agr-tipos button.on { background: var(--bg); color: var(--text); font-weight: 600; }
.agr-prev { display: flex; gap: 0.3571rem; flex-wrap: wrap; align-items: center; }
.agr-c { font-size: 0.8571rem; padding: 1px 0.5714rem; border-radius: 0.4286rem; background: var(--bg-3); font-weight: 550; }
.agr-c.k-evento { background: color-mix(in srgb, var(--ag-evento) 22%, transparent); }
.agr-c.k-tarea { background: color-mix(in srgb, var(--ag-tarea) 20%, transparent); }
.agr-c.k-espera { background: color-mix(in srgb, var(--ag-espera) 25%, transparent); }
.agr-c.k-difusion { background: color-mix(in srgb, var(--ag-difusion) 25%, transparent); }
.agr-c.fecha, .agr-c.hora { background: color-mix(in srgb, var(--text) 9%, transparent); }
.agr-x { font-size: 0.7857rem; color: var(--text-muted); padding: 0 0.2857rem; }

.ag-aviso { margin: 0 1.1429rem 0.5714rem; padding: 0.5714rem 0.8571rem; border-radius: 0.5714rem; background: color-mix(in srgb, var(--ag-mal) 14%, transparent); }
.ag-aviso[hidden] { display: none; }
.ag-raras { padding: 0; overflow: hidden; }
.ag-raras-b { display: flex; width: 100%; align-items: center; gap: 0.5rem; padding: 0.5714rem 0.8571rem; text-align: left; font-weight: 550; color: var(--text); }
.ag-raras-b span { margin-left: auto; font-weight: 500; color: var(--text-muted); font-size: 0.8571rem; }
.ag-raras-l { list-style: none; margin: 0; padding: 0 0.4286rem 0.4286rem; max-height: 14rem; overflow: auto; }
.ag-raras-l button { display: block; width: 100%; text-align: left; padding: 0.4286rem 0.5714rem; border-radius: 0.4286rem; color: var(--text); font-size: 0.9286rem; }
.ag-raras-l button:hover { background: color-mix(in srgb, var(--ag-mal) 16%, transparent); }
.ag-raras-l small { display: block; color: var(--text-muted); font-size: 0.8rem; }
.ag-row.dudosa { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ag-mal) 60%, transparent); background: color-mix(in srgb, var(--ag-mal) 7%, transparent); }
.ag-nueva-cat { display: inline-flex; align-items: center; gap: 0.4286rem; margin: 0.5714rem 0 1rem; padding: 0.4286rem 0.8571rem; border-radius: 0.5714rem; border: 1px dashed var(--border); color: var(--text-muted); font-weight: 550; }
.ag-nueva-cat:hover, .ag-col-nueva:hover { color: var(--text); border-color: var(--accent); }
.ag-nueva-cat svg, .ag-col-nueva svg { width: 1rem; height: 1rem; }
.ag-col.ag-col-nueva { flex: 0 0 11rem; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.4286rem; min-height: 6rem; border: 1px dashed var(--border); background: transparent; color: var(--text-muted); font-weight: 550; cursor: pointer; align-self: flex-start; }
.ag-cat-b { margin-left: auto; }
.ag-cats .agc-nota { color: var(--text-muted); font-size: 0.9rem; margin: 0 0 0.8571rem; }
.agc-lista { display: flex; flex-direction: column; gap: 0.4286rem; margin-bottom: 1rem; }
.agc-fila { display: flex; align-items: center; gap: 0.2857rem; }
.agc-fila .agc-nombre { flex: 1; min-width: 0; }
.agc-n { min-width: 1.8rem; text-align: center; color: var(--text-muted); font-size: 0.8571rem; font-variant-numeric: tabular-nums; }
.agc-fila .agf-ib:disabled { opacity: .3; cursor: default; }
.agc-nueva { display: flex; gap: 0.4286rem; }
.agc-nueva .agf-in { flex: 1; min-width: 0; }
.agc-error { color: var(--ag-mal); margin: 0.5714rem 0 0; font-size: 0.9rem; }
.ag-cuerpo-vista { flex: 1; min-height: 0; overflow: auto; padding: 0.2857rem 1.1429rem 6.4286rem; }
.ag-app.con-tablero .ag-cuerpo-vista { overflow: hidden; display: flex; padding-bottom: 0.8571rem; }

/* Grupos y filas */
.ag-lista { max-width: 61.4286rem; }
.ag-grupo { margin: 0.2857rem 0 1.2857rem; border-radius: var(--ag-r); transition: background .12s; }
.ag-gh { display: flex; align-items: center; gap: 0.5714rem; padding: 0.4286rem 0.2857rem; font-size: 0.8571rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--text-muted); }
.ag-n { font-weight: 600; font-size: 0.7857rem; color: var(--text-faint); background: var(--bg-3); border-radius: 0.7143rem; padding: 0 0.5rem; letter-spacing: 0; }
.ag-pill { text-transform: none; letter-spacing: 0; font-size: 0.8571rem; font-weight: 600; padding: 2px 0.7143rem; border-radius: 0.8571rem; background: var(--bg-3); }
.ag-pill.mal { color: var(--ag-mal); background: color-mix(in srgb, var(--ag-mal) 13%, transparent); }
.ag-nada { color: var(--text-faint); font-size: 0.9286rem; padding: 0.4286rem 0.8571rem; margin: 0; }
.ag-nada.grande { padding: 2.8571rem; text-align: center; }
.ag-row { --c: var(--ag-tarea); position: relative; display: flex; gap: 0.7143rem; align-items: flex-start; padding: 0.5rem 0.8571rem 0.5rem 1rem; margin: 0.2143rem 0; border-radius: 0.6429rem; background: var(--bg-2); cursor: pointer; transition: background .1s, transform .12s, box-shadow .12s; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
.ag-row::before { content: ''; position: absolute; left: 0; top: 0.4286rem; bottom: 0.4286rem; width: 0.2857rem; border-radius: 0.2143rem; background: var(--c); }
.ag-row:hover { background: var(--bg-hover); }
.ag-row.k-evento { --c: var(--ag-evento); }
.ag-row.k-espera { --c: var(--ag-espera); }
.ag-row.k-difusion { --c: var(--ag-difusion); }
.ag-row.k-periodo { --c: color-mix(in srgb, var(--ag-evento) 50%, transparent); background: color-mix(in srgb, var(--ag-evento) 8%, var(--bg-2)); }
.ag-row.k-hecha { --c: var(--text-faint); opacity: .55; }
.ag-row.k-hecha .ag-txt { text-decoration: line-through; }
.ag-row.vencida { --c: var(--ag-mal); }
.ag-row.sel { background: color-mix(in srgb, var(--accent) 22%, var(--bg-2)); box-shadow: inset 0 0 0 1.5px var(--accent); }
.ag-row.foco { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--accent) 70%, transparent); }
.ag-hora { flex: none; width: 3.1429rem; font: 600 0.8929rem/1.6 var(--font-mono); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.ag-hora small { display: block; font-weight: 400; color: var(--text-faint); font-size: 0.7857rem; line-height: 1.2; }
.ag-hora:empty { width: 0; margin-right: -0.7143rem; }
.ag-per-i { color: var(--ag-evento); }
.ag-cuerpo { flex: 1; min-width: 0; }
.ag-txt { overflow-wrap: anywhere; }
.ag-txt mark { background: var(--ag-mark-bg); color: inherit; border-radius: 0.2143rem; padding: 0 2px; }
.ag-url { color: var(--accent); text-decoration: none; }
.ag-url:hover { text-decoration: underline; }
.ag-tipo { --c: var(--text-muted); display: inline-block; font-size: 0.75rem; font-weight: 750; letter-spacing: .03em; padding: 0 0.4286rem; border-radius: 0.2857rem; color: #fff; background: var(--c); vertical-align: 1px; }
.ag-vacio { color: var(--text-faint); }
.ag-meta { display: flex; flex-wrap: wrap; gap: 0.2857rem 0.4286rem; margin-top: 0.2857rem; align-items: center; }
.ag-pro { font: 600 0.7857rem/1.6 var(--font-mono); padding: 0 0.4286rem; border-radius: 0.3571rem; background: var(--ag-pro-bg); color: var(--ag-pro-tx); white-space: nowrap; }
.ag-per { font-size: 0.8571rem; color: var(--accent); white-space: nowrap; }
.ag-fecha { font-size: 0.8571rem; font-weight: 600; color: var(--text-muted); }
.ag-fecha.mal { color: var(--ag-mal); }
.ag-subs { display: inline-flex; gap: 0.2143rem; align-items: center; font-size: 0.8214rem; color: var(--text-muted); }
.ag-subs svg { width: 0.9286rem; height: 0.9286rem; }
/* Deslizar */
.ag-row[data-desliz]::after { content: var(--etq); position: absolute; top: 50%; transform: translateY(-50%); font-size: 0.8571rem; font-weight: 700; color: var(--text-muted); white-space: nowrap; }
.ag-row[data-desliz=der]::after { right: calc(100% + 1rem); }
.ag-row[data-desliz=izq]::after { left: calc(100% + 1rem); }
.ag-row.pasado[data-desliz=der]::after { color: var(--ag-difusion); }
.ag-row.pasado[data-desliz=izq]::after { color: var(--ag-mal); }

/* Arrastrar */
.ag-fantasma { position: fixed; left: 0; top: 0; z-index: 1000; pointer-events: none; box-shadow: 0 1rem 2.1429rem rgba(0,0,0,.35); opacity: .96; margin: 0 !important; }
.ag-origen { opacity: .35; }
body.ag-arrastrando, body.ag-arrastrando * { cursor: grabbing !important; user-select: none !important; }
.ag-sobre { background: color-mix(in srgb, var(--accent) 12%, transparent) !important; box-shadow: inset 0 0 0 2px var(--accent) !important; }

/* D\xEDas */
.ag-agenda, .ag-semana { max-width: 61.4286rem; }
.ag-dia { margin: 2px 0 1rem; padding: 2px 0.2857rem 0.4286rem; border-radius: var(--ag-r); transition: background .12s; }
.ag-diah { display: flex; align-items: center; gap: 0.7143rem; padding: 0.4286rem 2px; position: sticky; top: -0.2857rem; background: var(--bg); z-index: 1; }
.ag-dn { font-size: 1.5714rem; font-weight: 750; width: 2.4286rem; text-align: center; line-height: 1; }
.ag-dd { display: flex; flex-direction: column; font-weight: 650; font-size: 0.9643rem; line-height: 1.15; }
.ag-dd small { font-weight: 500; color: var(--text-muted); font-size: 0.8214rem; }
.ag-dia.hoy .ag-dn { color: #fff; background: var(--accent); border-radius: 50%; width: 2.4286rem; height: 2.4286rem; display: grid; place-items: center; font-size: 1.2143rem; }
.ag-dia.finde .ag-dn, .ag-dia.fest .ag-dn { color: var(--text-faint); }
.ag-dia.pasado { opacity: .7; }
.ag-dia > .ag-row, .ag-dia > .ag-nada { margin-left: 3.1429rem; }
.ag-mas-dias { margin: 0.4286rem 0 1.4286rem 3.1429rem; color: var(--accent); font-weight: 600; }

/* Tablero */
.ag-tablero { display: flex; gap: 0.8571rem; overflow-x: auto; flex: 1; align-items: stretch; padding-bottom: 0.4286rem; scroll-snap-type: x proximity; }
.ag-col { flex: 0 0 21.4286rem; display: flex; flex-direction: column; background: var(--bg-2); border-radius: 0.8571rem; min-height: 0; scroll-snap-align: start; transition: background .12s; }
.ag-col.g-hoy .ag-colh span:first-child { color: var(--accent); }
.ag-col.fest { opacity: .8; }
.ag-colh { display: flex; align-items: center; gap: 0.5714rem; padding: 0.7143rem 0.8571rem 0.4286rem; font-weight: 700; font-size: 0.9643rem; }
.ag-colh small { color: var(--text-muted); font-weight: 500; }
.ag-colh .ag-ib { margin-left: auto; }
.ag-colb { flex: 1; overflow-y: auto; padding: 0 0.5714rem 0.7143rem; min-height: 4.2857rem; }
.ag-col .ag-row { background: var(--bg); box-shadow: 0 1px 2px rgba(0,0,0,.12); }
.ag-col .ag-row:hover { background: var(--bg-hover); }

/* Mes */
.ag-mes { display: grid; grid-template-columns: minmax(0, 1fr) 24.2857rem; gap: 1.2857rem; align-items: start; }
.ag-rejilla { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 0.2143rem; }
.ag-semh { text-align: center; font-size: 0.7857rem; font-weight: 700; color: var(--text-faint); padding: 2px 0 0.2857rem; }
.ag-cel { min-height: 6.5714rem; text-align: left; padding: 0.2857rem 0.3571rem; border-radius: 0.5714rem; background: var(--bg-2); display: flex; flex-direction: column; gap: 2px; overflow: hidden; transition: background .1s; }
.ag-cel:hover { background: var(--bg-hover); }
.ag-cel.fuera { opacity: .4; }
.ag-cel.finde, .ag-cel.fest { background: color-mix(in srgb, var(--bg-2) 60%, var(--bg)); }
.ag-cel.sel { box-shadow: inset 0 0 0 2px var(--accent); }
.ag-celn { font-weight: 700; font-size: 0.8929rem; }
.ag-cel.hoy .ag-celn { color: #fff; background: var(--accent); border-radius: 0.7143rem; padding: 0 0.5rem; align-self: flex-start; }
.ag-barra { font-size: 0.75rem; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 0.2857rem; border-radius: 0.2857rem; background: color-mix(in srgb, var(--ag-evento) 18%, transparent); }
.ag-barra b { font-weight: 700; font-variant-numeric: tabular-nums; }
.ag-rayas { display: flex; flex-direction: column; gap: 2px; margin: 1px 0 2px; }
.ag-raya { height: 0.2143rem; border-radius: 2px; background: color-mix(in srgb, var(--ag-evento) 55%, transparent); }
.ag-celmas { font-size: 0.75rem; color: var(--text-muted); }
.ag-puntos { font-size: 1rem; line-height: .6; color: var(--ag-tarea); letter-spacing: 1px; }
.ag-mes-dia .ag-dia { position: sticky; top: 0; }
.ag-mes-dia .ag-dia > .ag-row, .ag-mes-dia .ag-dia > .ag-nada { margin-left: 0; }

/* A\xF1o */
.ag-ano { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1.2857rem 1.5714rem; }
.ag-am header { font-weight: 700; margin-bottom: 0.4286rem; }
.ag-am header small { color: var(--text-muted); font-weight: 500; }
.ag-amg { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
.ag-ad { aspect-ratio: 1; display: grid; place-items: center; font-size: 0.75rem; border-radius: 0.3571rem; color: var(--text-muted); }
.ag-ad.vacio { visibility: hidden; }
.ag-ad.finde, .ag-ad.fest { color: var(--text-faint); }
.ag-ad.n1 { background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--text); }
.ag-ad.n2 { background: color-mix(in srgb, var(--accent) 35%, transparent); color: var(--text); }
.ag-ad.n3 { background: color-mix(in srgb, var(--accent) 55%, transparent); color: #fff; }
.ag-ad.n4 { background: var(--accent); color: #fff; }
.ag-ad.hoy { box-shadow: 0 0 0 2px var(--text); font-weight: 800; }
.ag-ad:hover { outline: 2px solid var(--accent); }

/* Varias a la vez */
.ag-varias { position: absolute; left: 50%; bottom: 1.2857rem; transform: translateX(-50%); display: flex; align-items: center; gap: 0.2857rem; background: var(--bg-3); border: 1px solid var(--border); border-radius: 0.8571rem; padding: 0.4286rem 0.5714rem; box-shadow: 0 0.7143rem 2.1429rem rgba(0,0,0,.3); z-index: 5; max-width: calc(100% - 1.4286rem); overflow-x: auto; }
.ag-varias[hidden] { display: none; }
.ag-varias > span { padding: 0 0.5714rem; white-space: nowrap; }
.ag-varias button, .ag-vf { padding: 0.3571rem 0.7143rem; border-radius: 0.5714rem; white-space: nowrap; font-size: 0.9286rem; cursor: pointer; }
.ag-varias button:hover, .ag-vf:hover { background: var(--bg-hover); }
.ag-vf input { width: 0; height: 0; opacity: 0; position: absolute; }
.peligro { color: var(--ag-mal, #e5484d) !important; }

/* Sin archivo */
.ag-vacio-app { max-width: 32.8571rem; margin: 4.2857rem auto; text-align: center; display: grid; gap: 0.7143rem; justify-items: center; color: var(--text-muted); }
.ag-vacio-app h2 { color: var(--text); margin: 0; }
.ag-elige { padding: 0.5714rem 0.7143rem; border-radius: 0.5714rem; background: var(--bg-3); color: var(--text); border: 1px solid var(--border); max-width: 100%; }

/* Aviso */
.ag-toast { position: fixed; left: 50%; bottom: 1.7143rem; transform: translate(-50%, 1.4286rem); opacity: 0; pointer-events: none; z-index: 2000; display: flex; align-items: center; gap: 1rem; background: #1f2329; color: #f2f2f2; border-radius: 0.7143rem; padding: 0.7143rem 1rem; box-shadow: 0 0.7143rem 2.1429rem rgba(0,0,0,.35); transition: opacity .16s, transform .16s; font: 1rem var(--font-ui); max-width: calc(100vw - 1.7143rem); }
.ag-toast.ver { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
.ag-toast button { color: #8ab4ff; font-weight: 700; }

/* Sugerencias # @ */
.ag-sug { position: fixed; z-index: 2100; background: var(--bg-2); border: 1px solid var(--border); border-radius: 0.7143rem; box-shadow: 0 0.7143rem 2.1429rem rgba(0,0,0,.3); padding: 0.2857rem; max-height: 20rem; overflow-y: auto; }
.ag-sug button { display: flex; flex-direction: column; align-items: flex-start; width: 100%; text-align: left; padding: 0.4286rem 0.7143rem; border-radius: 0.5rem; }
.ag-sug button.on, .ag-sug button:hover { background: var(--accent-soft, var(--bg-hover)); }
.ag-sug b { font-weight: 600; font-size: 0.9643rem; }
.ag-sug small { font: 0.7857rem var(--font-mono); color: var(--text-muted); }

/* Ficha */
.ag-ficha-fondo { --ag-tarea: var(--accent); --ag-evento: #3daee9; --ag-espera: #f6a623; --ag-difusion: #27ae60; --ag-mal: #e5484d; }
.ag-ficha-fondo { position: fixed; inset: 0; z-index: 1500; background: rgba(0,0,0,0); transition: background .16s; }
.ag-ficha-fondo.ver { background: rgba(0,0,0,.28); }
.ag-ficha { position: absolute; top: 0; right: 0; bottom: 0; width: min(31.4286rem, 100vw); background: var(--bg); border-left: 1px solid var(--border); box-shadow: -0.8571rem 0 2.1429rem rgba(0,0,0,.25); display: flex; flex-direction: column; transform: translateX(2.1429rem); opacity: 0; transition: transform .18s ease, opacity .18s ease; font: 1rem/1.45 var(--font-ui); color: var(--text); }
.ag-ficha-fondo.ver .ag-ficha { transform: none; opacity: 1; }
.ag-ficha .grow { flex: 1; }
.agf-cab { display: flex; align-items: center; gap: 0.4286rem; padding: 0.8571rem 1rem 0.5714rem; }
.agf-tipo { font-size: 0.8571rem; font-weight: 750; letter-spacing: .04em; text-transform: uppercase; padding: 2px 0.6429rem; border-radius: 0.4286rem; background: color-mix(in srgb, var(--ag-tarea, var(--accent)) 18%, transparent); }
.agf-tipo.k-evento { background: color-mix(in srgb, #3daee9 22%, transparent); }
.agf-tipo.k-espera { background: color-mix(in srgb, #f6a623 25%, transparent); }
.agf-tipo.k-difusion { background: color-mix(in srgb, #27ae60 25%, transparent); }
.agf-ib { min-width: 2.2857rem; height: 2.2857rem; border-radius: 0.5714rem; color: var(--text-muted); font-weight: 650; font-size: 0.8929rem; padding: 0 0.5714rem; }
.agf-ib:hover { background: var(--bg-hover); color: var(--text); }
.agf-cuerpo { flex: 1; overflow-y: auto; padding: 0.2857rem 1rem 1rem; display: flex; flex-direction: column; gap: 0.8571rem; }
.agf-chips { display: flex; flex-wrap: wrap; gap: 0.3571rem; }
.agf-chips:empty { display: none; }
.agf-txt { width: 100%; box-sizing: border-box; font: 1.0714rem/1.45 var(--font-ui); color: var(--text); background: var(--bg-2); border: 1px solid var(--border); border-radius: 0.7143rem; padding: 0.7143rem 0.8571rem; resize: vertical; outline: none; min-height: 4.5714rem; }
.agf-txt:focus { border-color: var(--accent); }
.agf-ayuda { font-size: 0.8214rem; color: var(--text-faint); margin-top: -0.5714rem; }
.agf-fila { display: grid; grid-template-columns: 5rem 1fr; gap: 0.5714rem; align-items: center; }
.agf-l { font-size: 0.8571rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: .04em; }
.agf-c { display: flex; flex-wrap: wrap; gap: 0.3571rem; align-items: center; }
.agf-in { padding: 0.4286rem 0.5714rem; border-radius: 0.5714rem; border: 1px solid var(--border); background: var(--bg-2); color: var(--text); font: inherit; color-scheme: light dark; }
.agf-g { color: var(--text-faint); }
.agf-b { padding: 0.4286rem 0.7857rem; border-radius: 0.5714rem; background: var(--bg-3); font-size: 0.9286rem; font-weight: 550; }
.agf-b:hover:not(:disabled) { background: var(--bg-hover); }
.agf-b:disabled { opacity: .4; }
.agf-subs { display: flex; flex-direction: column; gap: 0.2857rem; }
.agf-sub { display: flex; align-items: center; gap: 0.5714rem; padding: 0.2143rem 0; }
.agf-sub.n2 { padding-left: 1.8571rem; }
.agf-sub.hecha .agf-subt { text-decoration: line-through; color: var(--text-muted); }
.agf-check { width: 1.4286rem; height: 1.4286rem; border-radius: 0.4286rem; border: 1.5px solid var(--text-muted); display: grid; place-items: center; font-size: 0.9286rem; font-weight: 800; color: #fff; flex: none; }
.agf-sub.hecha .agf-check { background: var(--accent); border-color: var(--accent); }
.agf-subt { flex: 1; }
.agf-mini { width: 1.7143rem; height: 1.7143rem; border-radius: 0.4286rem; color: var(--text-faint); opacity: 0; }
.agf-sub:hover .agf-mini { opacity: 1; }
.agf-mini:hover { background: var(--bg-hover); color: var(--text); }
.agf-nueva { width: 100%; box-sizing: border-box; }
.agf-notas { font-size: 0.9286rem; color: var(--text-muted); background: var(--bg-2); border-radius: 0.5714rem; padding: 0.5714rem 0.7143rem; }
.agf-estado { display: inline-flex; align-items: center; gap: 0.3571rem; font-size: 0.8214rem; font-weight: 600; color: var(--text-faint); padding: 2px 0.5rem; border-radius: 99px; transition: color .15s, background .15s; }
.agf-estado::before { content: ''; width: 0.4286rem; height: 0.4286rem; border-radius: 50%; background: currentColor; }
.agf-estado.e-ok { color: var(--ag-difusion); }
.agf-estado.e-pendiente { color: var(--ag-espera); background: color-mix(in srgb, var(--ag-espera) 14%, transparent); }
.agf-estado.e-guardando { color: var(--text-muted); }
.agf-estado.e-error { color: var(--ag-mal); background: color-mix(in srgb, var(--ag-mal) 14%, transparent); }
.agf-listo { padding-left: 1.2857rem; padding-right: 1.2857rem; font-weight: 650; }
.agf-pie { display: flex; gap: 0.4286rem; padding: 0.7143rem 1rem calc(0.7143rem + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); }

/* Pantallas estrechas y t\xE1ctiles */
@media (max-width: 720px) {
  .ag-cab { padding: 0.5714rem 0.7143rem 0.2857rem; gap: 0.4286rem; }
  .ag-vistas { order: 1; width: 100%; overflow-x: auto; }
  .ag-vistas button { flex: 1; padding: 0.4286rem 0.5714rem; }
  .ag-nav { order: 2; }
  .ag-busca { order: 3; flex: 1 1 8.5714rem; margin-left: 0; max-width: none; }
  .ag-modo { order: 4; }
  .ag-rap { padding: 2px 0.7143rem 0.4286rem; }
  .ag-cuerpo-vista { padding: 0.2857rem 0.7143rem 6.4286rem; }
  .ag-mes { grid-template-columns: 1fr; }
  .ag-cel { min-height: 3.5714rem; }
  .ag-barra { display: none; }
  .ag-cel .ag-celmas { display: none; }
  .ag-col { flex-basis: 84vw; }
  .ag-ficha { top: auto; width: 100vw; max-height: 88vh; border-left: 0; border-radius: 1.1429rem 1.1429rem 0 0; transform: translateY(2.8571rem); }
  .ag-dia > .ag-row, .ag-dia > .ag-nada { margin-left: 0; }
  .agf-mini { opacity: 1; }
}
@media (pointer: coarse) {
  .ag-row { padding-top: 0.7143rem; padding-bottom: 0.7143rem; }
  .ag-ib.mini { opacity: .8; width: 2.4286rem; height: 2.4286rem; }
}

/* ---------- Procesos ---------- */
.pr-cab { display: flex; align-items: center; gap: 0.5714rem; padding: 0.7143rem 1.1429rem 0.5714rem; flex-wrap: wrap; }
.pr-busca { flex: 1 1 14rem; max-width: none; }
.pr-busca kbd { font: 600 0.7857rem var(--font-mono, monospace); color: var(--text-faint); border: 1px solid var(--border); border-radius: 0.3571rem; padding: 0 0.3571rem; }
.pr-busca:focus-within kbd { display: none; }
.pr-cab .ag-ib.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
.pr-res { position: absolute; z-index: 40; left: 1.1429rem; right: 1.1429rem; top: 3.6rem; max-height: min(60vh, 30rem); overflow: auto; background: var(--bg); border: 1px solid var(--border); border-radius: 0.8571rem; box-shadow: 0 1rem 2.5rem rgba(0,0,0,.25); padding: 0.2857rem; }
.pr-res[hidden] { display: none; }
.pr-r { display: grid; grid-template-columns: 5.7rem 1fr; column-gap: 0.5714rem; width: 100%; text-align: left; padding: 0.4286rem 0.6429rem; border-radius: 0.5714rem; color: var(--text); }
.pr-r em { font-style: normal; font-size: 0.7857rem; font-weight: 650; text-transform: uppercase; letter-spacing: .04em; color: var(--text-faint); grid-row: span 2; align-self: center; }
.pr-r small { color: var(--text-muted); font-size: 0.8214rem; }
.pr-r.on, .pr-r:hover { background: color-mix(in srgb, var(--accent) 14%, transparent); }
.pr-aviso button { text-decoration: underline; font-weight: 600; }
.pr-cuerpo { flex: 1; min-height: 0; overflow: auto; padding: 0 1.1429rem 2rem; outline: none; }
.pr-vacio { padding: 3rem 1rem; text-align: center; color: var(--text-muted); display: grid; gap: 1rem; justify-items: center; }
.pr-ents { display: flex; gap: 0.4286rem; overflow-x: auto; padding: 0.2857rem 0 0.7143rem; scrollbar-width: thin; position: sticky; top: 0; z-index: 3; background: var(--bg); }
.pr-ent { flex: none; position: relative; padding: 0.4286rem 0.7857rem 0.5714rem; border-radius: 0.6429rem; background: var(--bg-2); border: 1px solid transparent; font-size: 0.8929rem; font-weight: 600; color: var(--text-muted); overflow: hidden; font-family: var(--font-mono, monospace); }
.pr-ent:hover { color: var(--text); }
.pr-ent.on { border-color: var(--accent); color: var(--text); background: color-mix(in srgb, var(--accent) 10%, var(--bg-2)); }
.pr-ent i { position: absolute; left: 0; bottom: 0; height: 3px; width: var(--p); background: var(--ag-difusion); opacity: .8; }
.pr-ficha { background: var(--bg-2); border-radius: 0.8571rem; padding: 0.5714rem 0.8571rem 0.7143rem; margin-bottom: 0.8571rem; }
.pr-ficha-l1, .pr-ficha-l2 { display: flex; align-items: center; gap: 0.2857rem; min-width: 0; }
.pr-ficha .ag-ib:disabled { opacity: .25; }
.pr-nombre { margin: 0; font-size: 1.2143rem; font-weight: 700; font-family: var(--font-mono, monospace); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.pr-tareas { display: inline-flex; align-items: center; gap: 0.3571rem; padding: 0.3571rem 0.7143rem; border-radius: 0.5714rem; font-size: 0.8571rem; font-weight: 600; color: var(--accent); }
.pr-tareas:hover { background: color-mix(in srgb, var(--accent) 12%, transparent); }
.pr-tareas svg { width: 1.0714rem; height: 1.0714rem; }
.pr-ficha-l2 { padding: 0 0.4286rem; font-size: 0.8929rem; color: var(--text-muted); }
.pr-cuenta { font-variant-numeric: tabular-nums; font-weight: 600; }
.pr-barra { height: 0.3571rem; border-radius: 1rem; background: var(--bg-3); margin: 0.4286rem 0.4286rem 0; overflow: hidden; }
.pr-barra i { display: block; height: 100%; background: var(--ag-difusion); border-radius: inherit; transition: width .25s; }
.pr-bloque { margin-bottom: 0.8571rem; }
.pr-bloque > header { display: flex; align-items: baseline; gap: 0.5714rem; padding: 0.4286rem 0.2857rem; position: relative; }
.pr-bloque > header b { font-size: 0.8571rem; font-weight: 750; letter-spacing: .05em; text-transform: uppercase; color: var(--text-muted); }
.pr-bloque > header span { font-size: 0.8214rem; color: var(--text-faint); display: inline-flex; align-items: center; gap: 0.2143rem; }
.pr-bloque > header span svg { width: 0.9286rem; height: 0.9286rem; color: var(--ag-difusion); }
.pr-bloque > header i { position: absolute; left: 0.2857rem; right: 0.2857rem; bottom: 0; height: 2px; background: linear-gradient(90deg, var(--ag-difusion) var(--p), var(--bg-3) var(--p)); border-radius: 2px; opacity: .7; }
.pr-sub { height: 0; border-top: 1px dashed var(--border); margin: 0.4286rem 0.5714rem; position: relative; }
.pr-sub:not(:empty) { height: auto; border-top: 0; font-size: 0.7857rem; color: var(--text-faint); text-transform: uppercase; letter-spacing: .05em; padding-top: 0.2857rem; }
.pr-pon { margin: 0.7143rem 0.2857rem 0.2857rem; font-size: 0.8571rem; color: var(--text-muted); }
.pr-pon b { color: var(--text); }
.pr-paso { display: flex; align-items: center; gap: 0.7143rem; width: 100%; text-align: left; padding: 0.4286rem 0.4286rem 0.4286rem 0.5714rem; border-radius: 0.5714rem; cursor: pointer; color: var(--text); outline: none; user-select: none; }
.pr-paso:hover { background: var(--bg-hover); }
.pr-paso:focus-visible, .pr-paso:focus { box-shadow: inset 0 0 0 2px var(--accent); }
.pr-caja { flex: none; width: 1.4286rem; height: 1.4286rem; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--text) 35%, transparent); display: grid; place-items: center; color: #fff; font-weight: 700; transition: background .12s, border-color .12s; }
.pr-caja svg { width: 0.9286rem; height: 0.9286rem; stroke-width: 3; }
.pr-paso.st-done .pr-caja { background: var(--ag-difusion); border-color: var(--ag-difusion); }
.pr-paso.st-done .pr-txt { color: var(--text-muted); }
.pr-paso.st-na { opacity: .85; background: color-mix(in srgb, #f5d547 20%, transparent); }
.pr-paso.st-na .pr-caja { border-style: dashed; color: var(--text-muted); }
.pr-paso.valor .pr-caja { border-radius: 0.3571rem; }
.pr-paso.st-value .pr-caja { border-color: var(--ag-evento); }
.pr-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.pr-txt small { font-size: 0.7857rem; color: var(--text-faint); font-family: var(--font-mono, monospace); }
.pr-paso.dep .pr-txt small { color: var(--ag-espera); }
.pr-v { flex: none; font-family: var(--font-mono, monospace); font-size: 0.8929rem; padding: 0.0714rem 0.4286rem; border-radius: 0.3571rem; background: var(--bg-3); white-space: nowrap; }
.pr-mas { flex: none; width: 2rem; height: 2rem; display: grid; place-items: center; border-radius: 0.5rem; color: var(--text-faint); opacity: 0; }
.pr-paso:hover .pr-mas, .pr-paso:focus .pr-mas { opacity: 1; }
.pr-mas:hover { background: var(--bg-3); color: var(--text); }
.pr-mas svg { width: 1.0714rem; height: 1.0714rem; }
.pr-menu { position: fixed; z-index: 1600; min-width: 13rem; max-width: min(22rem, calc(100vw - 1rem)); max-height: calc(100vh - 1rem); overflow-y: auto; flex: none; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 0.7143rem; box-shadow: 0 0.8571rem 2.1429rem rgba(0,0,0,.3); padding: 0.2857rem; }
.pr-menu-t { padding: 0.4286rem 0.7143rem; font-size: 0.8214rem; color: var(--text-muted); border-bottom: 1px solid var(--border); margin-bottom: 0.2857rem; }
.pr-menu button { display: block; width: 100%; text-align: left; padding: 0.5rem 0.7143rem; border-radius: 0.5rem; color: var(--text); }
.pr-menu button:hover, .pr-menu button:focus { background: var(--bg-hover); outline: none; }
.pr-menu hr { border: 0; border-top: 1px solid var(--border); margin: 0.2857rem 0; }
.pr-hoja-sub { margin: 0 1.1429rem; color: var(--text-muted); font-size: 0.9rem; }
.pr-hoja .agf-cuerpo { display: flex; flex-direction: column; gap: 0.4286rem; }
.pr-et { font-size: 0.8571rem; color: var(--text-muted); margin-top: 0.5714rem; }
.pr-seg { align-self: flex-start; }
.pr-seg button { padding: 0.3571rem 0.8571rem; }
.pr-res-ens { font-family: var(--font-mono, monospace); margin: 0.2857rem 0; min-height: 1.4em; }
.pr-botones { display: flex; gap: 0.4286rem; flex-wrap: wrap; margin-top: 0.4286rem; }
.agf-b.pri { background: var(--accent); color: #fff; }
.pr-todos { gap: 2px !important; }
.pr-tabla-c { overflow: auto; max-height: 100%; border-radius: 0.7143rem; border: 1px solid var(--border); }
.pr-modo-tabla { display: flex; flex-direction: column; }
.pr-modo-tabla .pr-tabla-c { flex: 1; min-height: 0; }
.pr-tabla { border-collapse: separate; border-spacing: 0; font-size: 0.8571rem; }
.pr-tabla th, .pr-tabla td { padding: 0.2143rem 0.4286rem; border-bottom: 1px solid var(--border); white-space: nowrap; }
.pr-tabla thead th { position: sticky; top: 0; z-index: 2; background: var(--bg-2); font-family: var(--font-mono, monospace); cursor: pointer; }
.pr-tabla thead th.sel { color: var(--accent); }
.pr-tabla thead th.ext { color: var(--text-faint); font-weight: 500; }
.pr-tabla tbody th { position: sticky; left: 0; z-index: 1; background: var(--bg); text-align: left; font-weight: 500; max-width: 18rem; overflow: hidden; text-overflow: ellipsis; }
.pr-tabla th.pr-esq { left: 0; z-index: 3; text-align: left; }
.pr-tabla .pr-tproc th { background: var(--bg-3); font-size: 0.7857rem; text-transform: uppercase; letter-spacing: .05em; color: var(--text-muted); position: static; }
.pr-tabla .pr-tsub th { height: 0.3rem; padding: 0; background: var(--bg-2); font-size: 0; position: static; }
.pr-tabla td { text-align: center; cursor: pointer; min-width: 4.5rem; font-family: var(--font-mono, monospace); }
.pr-tabla td:hover { outline: 2px solid var(--accent); outline-offset: -2px; }
.pr-tabla td i { display: inline-block; width: 0.8571rem; height: 0.8571rem; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--text) 35%, transparent); vertical-align: middle; }
.pr-tabla td.st-done { background: color-mix(in srgb, var(--ag-difusion) 26%, transparent); color: var(--ag-difusion); font-weight: 700; }
.pr-tabla td.st-na { color: var(--text-muted); background: color-mix(in srgb, #f5d547 24%, transparent); }
.pr-tabla .pr-flash { animation: pr-flash 2.2s ease-out; }
@keyframes pr-flash { 0%, 60% { background: color-mix(in srgb, var(--accent) 38%, transparent); } 100% { } }
.pr-tabla td.st-value span, .pr-tabla td.v { color: var(--ag-evento); }
.pr-tabla .pr-gap { width: 0.5rem; min-width: 0.5rem; padding: 0; background: var(--bg-3); cursor: default; border: 0; }
.pr-tabla td.pr-gap:hover { outline: 0; }
.pr-pon { display: flex; align-items: center; gap: 0.5714rem; }
.pr-link { color: var(--accent); font-size: 0.8571rem; font-weight: 600; padding: 0.1429rem 0.4286rem; border-radius: 0.3571rem; }
.pr-link:hover { background: color-mix(in srgb, var(--accent) 12%, transparent); }
.pr-pon .pr-link { margin-left: auto; color: var(--text-muted); }
.pr-mas-pon { margin: 0.4286rem 0.2857rem; }
.pr-chips { display: flex; flex-wrap: wrap; gap: 0.2857rem; }
.pr-chips .agr-c { font-family: var(--font-mono, monospace); cursor: pointer; }
.pr-chips .agr-c:hover { background: color-mix(in srgb, var(--accent) 18%, transparent); }
.pr-op { display: block; width: 100%; text-align: left; padding: 0.5rem 0.7143rem; border-radius: 0.5rem; }
.pr-op:hover { background: var(--bg-hover); }
.agf-b.pel { background: var(--ag-mal); color: #fff; }
.pr-chk { display: flex; gap: 0.5714rem; align-items: flex-start; padding: 0.3571rem 0.2857rem; }
.pr-chk span { display: flex; flex-direction: column; }
.pr-chk small { color: var(--text-muted); font-size: 0.8214rem; }
.pr-chk.vacio { opacity: .45; }
.pr-banda { display: flex; align-items: center; gap: 0.7143rem; flex-wrap: wrap; padding: 0.5rem 0.8571rem; margin-bottom: 0.5714rem; border-radius: 0.5714rem; background: color-mix(in srgb, var(--ag-espera) 22%, var(--bg)); font-size: 0.9rem; }
.pr-fila-ed { cursor: pointer; }
.pr-fila-ed:hover, .pr-cuerpo .pr-paso:hover { }
.pr-sub.pr-fila-ed { height: auto; border-top: 1px dashed var(--ag-espera); color: var(--ag-espera); padding-top: 0.2857rem; font-size: 0.7857rem; text-transform: uppercase; }
.pr-bloque > header.pr-fila-ed b { text-decoration: underline dotted var(--ag-espera); }
/* Modo edici\xF3n */
.pr-botones-vac\xEDo { display: none; }
.pr-b { width: 1.7143rem; height: 1.7143rem; display: inline-grid; place-items: center; border-radius: 0.4286rem; color: var(--text-muted); flex: none; }
.pr-b svg, .pr-asa svg { width: 1.0714rem; height: 1.0714rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.pr-asa svg { fill: currentColor; stroke: none; }
.pr-b:hover { background: var(--bg-hover); color: var(--text); }
.pr-b[data-a=colQuitar]:hover, .pr-b[data-a=filaQuitar]:hover, .pr-b[data-a=quitarPonente]:hover { color: var(--danger, #e5534b); }
.pr-asa { width: 1.4286rem; height: 1.7143rem; display: inline-grid; place-items: center; color: var(--text-faint); cursor: grab; border-radius: 0.4286rem; flex: none; }
.pr-asa:hover { color: var(--text); background: var(--bg-hover); }
.pr-asa:active { cursor: grabbing; }
.pr-herr { display: inline-flex; align-items: center; gap: 0.0714rem; }
.pr-cc { display: flex; flex-direction: column; align-items: center; gap: 0.1429rem; padding: 0.1429rem 0; min-width: 8.5rem; }
.pr-cc .pr-cn { font-weight: 700; }
.pr-fc { display: flex; align-items: center; gap: 0.2857rem; }
.pr-fc .pr-fn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.pr-fc .pr-herr:last-child { opacity: .55; }
.pr-tabla tbody tr:hover .pr-fc .pr-herr:last-child, .pr-fc .pr-herr:focus-within { opacity: 1; }
.pr-tabla.pr-ed tbody th { max-width: 26rem; }
.pr-tabla.pr-ed thead th { cursor: default; }
.pr-tabla.pr-ed .pr-tsub.ed th { height: auto; }
.pr-nueva { margin-left: 0.4286rem; font-size: 0.7857rem; padding: 0.2143rem 0.5rem; display: inline-flex; align-items: center; gap: 0.2143rem; }
.pr-nueva svg { width: 0.9286rem; height: 0.9286rem; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
.pr-banda b { color: var(--text); }
.pr-banda i { font-style: normal; font-weight: 700; padding: 0 0.1429rem; }
.pr-drop-antes { box-shadow: inset 3px 0 0 var(--accent); }
.pr-drop-despues { box-shadow: inset -3px 0 0 var(--accent); }
tr.pr-drop-antes > * { box-shadow: inset 0 3px 0 var(--accent); }
tr.pr-drop-despues > * { box-shadow: inset 0 -3px 0 var(--accent); }
/* Teclado y selecci\xF3n en la tabla */
.pr-tabla td { user-select: none; -webkit-user-select: none; }
.pr-tabla td:focus { outline: 2px solid var(--accent); outline-offset: -2px; }
.pr-tabla td.sel-cel { background-image: linear-gradient(color-mix(in srgb, var(--accent) 30%, transparent), color-mix(in srgb, var(--accent) 30%, transparent)); box-shadow: inset 0 0 0 1px var(--accent); }
.pr-tabla-c { scroll-padding: 3rem 4rem 2rem 15rem; }
.pr-selbar { display: flex; align-items: center; gap: 0.4286rem; flex-wrap: wrap; padding: 0.5rem 1.1429rem; border-top: 1px solid var(--border); background: var(--bg-2); }
.pr-selbar[hidden] { display: none; }
.pr-sel-n { font-weight: 650; margin-right: 0.5714rem; color: var(--accent); }
.pr-tabla th.pr-fila-ed { text-decoration: underline dotted var(--ag-espera); }
.pr-tabla .pr-tsub.ed th { height: auto; font-size: 0.7857rem; padding: 0.1429rem 0.4286rem; color: var(--ag-espera); }
@media (pointer: coarse) {
  .pr-paso { padding-top: 0.6429rem; padding-bottom: 0.6429rem; }
  .pr-mas { opacity: .7; width: 2.4286rem; height: 2.4286rem; }
  .pr-busca kbd { display: none; }
}
.pr-app { container-type: inline-size; }
.pr-cab .pr-hueco { flex: 1; display: none; }
@container (max-width: 560px) {
  .pr-cab .pr-hueco { display: block; }
  .pr-busca { order: 5; flex-basis: 100%; }
  .pr-cab .ag-vistas { order: 0; width: auto; flex: 0 1 auto; }
  .pr-cab .ag-vistas button { flex: none; }
  .pr-cab, .pr-cuerpo { padding-left: 0.7143rem; padding-right: 0.7143rem; }
  .pr-res { left: 0.5rem; right: 0.5rem; }
}

/* ---------- Procesos: aspecto moderno (tarjetas como en Tareas). Va al final: manda sobre lo anterior. ---------- */
.pr-app { --pr-ok: var(--ag-difusion); --pr-linea: color-mix(in srgb, var(--border) 70%, transparent); }
/* Centros / actividades: pastillas con su avance debajo */
.pr-ents { gap: 0.3571rem; padding: 0.3571rem 0 0.8571rem; }
.pr-ent { overflow: hidden; padding: 0.4286rem 0.9286rem 0.6429rem; border-radius: 99px; border: 1px solid var(--pr-linea); background: var(--bg-2);
  font: 650 0.8571rem/1.2 var(--font-ui, inherit); letter-spacing: .03em; color: var(--text-muted); transition: background .12s, color .12s, border-color .12s, transform .12s; }
.pr-ent:hover { color: var(--text); background: var(--bg-hover); }
.pr-ent:active { transform: scale(.97); }
.pr-ent.on { color: var(--text); border-color: color-mix(in srgb, var(--accent) 70%, transparent); background: color-mix(in srgb, var(--accent) 16%, var(--bg-2)); box-shadow: 0 1px 6px color-mix(in srgb, var(--accent) 22%, transparent); }
.pr-ent::after { content: ''; position: absolute; left: 0.9286rem; right: 0.9286rem; bottom: 0.3rem; height: 3px; border-radius: 3px; background: color-mix(in srgb, var(--text) 14%, transparent); }
.pr-ent i { left: 0.9286rem; bottom: 0.3rem; height: 3px; width: calc((100% - 1.8571rem) * var(--f, 0)); border-radius: 3px; background: var(--pr-ok); opacity: 1; z-index: 1; }
/* Cabecera del centro o actividad */
.pr-ficha { position: relative; border-radius: 1rem; padding: 0.7143rem 1rem 0.9286rem; margin-bottom: 1.1429rem; border: 1px solid var(--pr-linea);
  background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, var(--bg-2)), var(--bg-2) 60%); }
.pr-nombre { font: 750 1.4286rem/1.2 var(--font-ui, inherit); letter-spacing: .01em; }
.pr-ficha-l2 { margin-top: 0.1429rem; }
.pr-cuenta { color: var(--text-muted); font-weight: 600; }
.pr-pct { margin-left: 0.5rem; font-size: 0.8214rem; font-weight: 750; padding: 0.0714rem 0.5rem; border-radius: 99px; color: var(--accent); background: color-mix(in srgb, var(--accent) 15%, transparent); font-variant-numeric: tabular-nums; }
.pr-pct.ok { color: var(--pr-ok); background: color-mix(in srgb, var(--pr-ok) 16%, transparent); }
.pr-barra { height: 0.5rem; margin: 0.6429rem 0.4286rem 0; background: color-mix(in srgb, var(--text) 9%, transparent); }
.pr-barra i { background: linear-gradient(90deg, color-mix(in srgb, var(--pr-ok) 75%, var(--accent)), var(--pr-ok)); }
/* Cada proceso, una tarjeta */
.pr-bloque { background: var(--bg-2); border: 1px solid var(--pr-linea); border-radius: 0.9286rem; padding: 0.2857rem 0.3571rem 0.3571rem; margin-bottom: 0.8571rem; }
.pr-bloque > header { align-items: center; padding: 0.5714rem 0.5714rem 0.4286rem; }
.pr-bloque > header b { font-size: 0.8214rem; letter-spacing: .06em; color: var(--text); }
.pr-bloque > header span { font-size: 0.7857rem; font-weight: 650; padding: 0.0714rem 0.5rem; border-radius: 99px; background: var(--bg-3); color: var(--text-muted); }
.pr-bloque.completo > header span { background: color-mix(in srgb, var(--pr-ok) 16%, transparent); color: var(--pr-ok); }
.pr-bloque > header i { position: static; order: 9; margin-left: auto; width: 4.2857rem; height: 0.3571rem; border-radius: 99px; opacity: 1;
  background: linear-gradient(90deg, var(--pr-ok) var(--p), color-mix(in srgb, var(--text) 16%, transparent) var(--p)); }
.pr-bloque.completo { opacity: .85; }
/* Pasos */
.pr-paso { padding: 0.5714rem 0.5rem 0.5714rem 0.6429rem; border-radius: 0.6429rem; transition: background .1s; }
.pr-paso + .pr-paso { box-shadow: 0 -1px 0 var(--pr-linea); }
.pr-paso:hover, .pr-paso:hover + .pr-paso { box-shadow: none; }
.pr-paso:hover { background: var(--bg-hover); }
.pr-paso:focus-visible, .pr-paso:focus { box-shadow: inset 0 0 0 2px var(--accent); }
.pr-caja { width: 1.3571rem; height: 1.3571rem; border: 1.5px solid color-mix(in srgb, var(--text) 32%, transparent); transition: background .15s, border-color .15s, transform .15s; }
.pr-paso:hover .pr-caja { border-color: var(--pr-ok); }
.pr-paso.st-done .pr-caja { background: var(--pr-ok); border-color: var(--pr-ok); box-shadow: 0 0 0 3px color-mix(in srgb, var(--pr-ok) 18%, transparent); }
.pr-paso.st-done .pr-txt { color: var(--text-muted); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--text-muted) 50%, transparent); }
.pr-paso.st-na { background: none; opacity: .6; }
.pr-paso.st-na .pr-caja { border-style: dashed; }
.pr-paso.st-na .pr-txt::after { content: 'No aplica'; align-self: flex-start; margin-top: 0.1429rem; font-size: 0.7143rem; font-weight: 650; padding: 0 0.4286rem; border-radius: 99px; background: color-mix(in srgb, #f5d547 24%, transparent); color: var(--text-muted); }
.pr-txt small { font-family: var(--font-ui, inherit); }
.pr-paso.dep .pr-txt small { align-self: flex-start; margin-top: 0.1429rem; font-size: 0.7143rem; font-weight: 650; padding: 0 0.4286rem; border-radius: 99px; color: var(--ag-espera); background: color-mix(in srgb, var(--ag-espera) 14%, transparent); }
.pr-v { border-radius: 99px; padding: 0.0714rem 0.5714rem; background: color-mix(in srgb, var(--ag-evento) 14%, transparent); color: var(--ag-evento); font-size: 0.8214rem; }
.pr-sub { border-top: 0; height: auto; margin: 0.2857rem 0.6429rem; display: flex; align-items: center; gap: 0.5rem; }
.pr-sub::after { content: ''; flex: 1; border-top: 1px dashed var(--pr-linea); }
.pr-sub:not(:empty) { font-size: 0.7143rem; font-weight: 700; padding-top: 0.2857rem; }
.pr-pon { margin: 0.5714rem 0.5714rem 0.2857rem; }
/* Tabla */
.pr-tabla-c { border-radius: 0.9286rem; border-color: var(--pr-linea); background: var(--bg-2); }
.pr-tabla { font-size: 0.8571rem; }
.pr-tabla th, .pr-tabla td { border-bottom: 1px solid var(--pr-linea); padding: 0.3571rem 0.5rem; }
.pr-tabla thead th { background: var(--bg-2); font: 700 0.7857rem var(--font-ui, inherit); letter-spacing: .04em; color: var(--text-muted); padding-top: 0.5714rem; padding-bottom: 0.5714rem; border-bottom: 1px solid var(--border); }
.pr-tabla thead th.sel { color: var(--accent); box-shadow: inset 0 -2px 0 var(--accent); }
.pr-tabla tbody th { background: var(--bg-2); font-weight: 500; }
.pr-tabla tbody tr:hover th, .pr-tabla tbody tr:hover td:not(.pr-gap) { background-color: color-mix(in srgb, var(--text) 4%, var(--bg-2)); }
.pr-tabla .pr-tproc th { background: color-mix(in srgb, var(--accent) 9%, var(--bg-2)); color: var(--text); font-weight: 750; font-size: 0.75rem; letter-spacing: .07em; padding-top: 0.5rem; padding-bottom: 0.5rem; }
.pr-tabla .pr-tsub th { background: var(--bg-2); height: 0.3571rem; }
.pr-tabla td { font-family: var(--font-ui, inherit); }
.pr-tabla td:hover { outline-color: color-mix(in srgb, var(--accent) 70%, transparent); border-radius: 0.3571rem; }
.pr-tabla td i { width: 0.9286rem; height: 0.9286rem; border-width: 1.5px; border-color: color-mix(in srgb, var(--text) 25%, transparent); }
.pr-tabla td.st-done { background: color-mix(in srgb, var(--pr-ok) 7%, transparent); color: transparent; font-size: 0; }
.pr-tabla td.st-done::before { content: '\u2713'; display: inline-grid; place-items: center; width: 1.1429rem; height: 1.1429rem; border-radius: 50%; background: var(--pr-ok); color: #fff; font: 800 0.7143rem/1 var(--font-ui, inherit); vertical-align: middle; }
.pr-tabla td.st-done span { font-size: 0.8571rem; color: var(--pr-ok); margin-left: 0.2857rem; vertical-align: middle; }
.pr-tabla td.st-na { background: color-mix(in srgb, #f5d547 8%, transparent); color: var(--text-faint); }
.pr-tabla td.v, .pr-tabla td.st-value span { color: var(--ag-evento); font-variant-numeric: tabular-nums; }
.pr-tabla .pr-gap { background: color-mix(in srgb, var(--text) 6%, transparent); }
.pr-tabla.pr-ed .pr-gap-ed { width: 2rem; min-width: 2rem; padding: 0; vertical-align: bottom; }
.pr-tabla.pr-ed .pr-gap-ed .pr-b { width: 1.5rem; height: 1.5rem; opacity: .55; }
.pr-tabla.pr-ed .pr-gap-ed .pr-b:hover { opacity: 1; color: var(--ag-mal); }
`;

// src/procesos-core.js
var ProcesosCore = (function() {
  "use strict";
  const FULL = "\u2588", NA = "\u2592", GAP = "\u2591", PROC = "\u2500", SUB = "-";
  const TAG_LEN = 21;
  const chars = (s) => Array.from(s);
  const len = (s) => chars(s).length;
  const all = (s, ch) => s.length > 0 && chars(s).every((c) => c === ch);
  const norm2 = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[·\s]/g, "").toUpperCase();
  class ProcesosError extends Error {
  }
  const fail = (m) => {
    throw new ProcesosError(m);
  };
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
        if (t) {
          t.index = tables.length;
          tables.push(t);
        }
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
      width: Math.max(len(c) - 2, 1)
    }));
    const errors = [];
    let seenProc = false;
    rows.forEach((r, k) => {
      if (r.cells.length !== n) {
        errors.push({ line: r.line, msg: "La fila tiene " + r.cells.length + " celdas y la cabecera " + n });
        r.kind = "rota";
        return;
      }
      const code = r.cells[legend].trim();
      r.code = code;
      r.desc = r.cells[desc].trim();
      if (k === 0) r.kind = "header";
      else if (k === 1) r.kind = "md";
      else if (all(code, PROC)) {
        r.kind = "process";
        seenProc = true;
      } else if (all(code, SUB)) r.kind = "sub";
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
    cols.filter((x) => x.kind === "data").forEach((x) => c[x.width] = (c[x.width] || 0) + 1);
    return +Object.keys(c).sort((x, y) => c[y] - c[x])[0] || 8;
  }
  function entities(t) {
    const out = [];
    const vrows = t.rows.filter((r) => r.kind === "value");
    let last = null;
    t.cols.forEach((c) => {
      if (c.kind === "gap") {
        last = null;
        return;
      }
      if (c.kind !== "data") return;
      if (c.name) {
        last = { col: c.idx, name: c.name, extras: [], values: vrows.map((r) => ({ code: r.code, text: r.cells[c.idx].trim() })) };
        last.tag = tagOf(t.kind, last);
        out.push(last);
      } else if (last) last.extras.push(c.idx);
    });
    return out;
  }
  function tagOf(kind, e) {
    if (kind !== "act") return "#-" + e.name + "-".repeat(Math.max(TAG_LEN - 2 - len(e.name), 0));
    const tipo = (e.values[0] || {}).text || "";
    const tit = (e.values[1] || {}).text || "";
    return "#-" + e.name + "\xB7" + tipo + "\xB7" + tit + "\xB7".repeat(Math.max(8 - len(tit), 0));
  }
  function parseTag(tag) {
    let s = String(tag).trim().replace(/^#-?/, "");
    if (!s) return null;
    if (s.includes("\xB7")) {
      const p = s.split("\xB7");
      const centro = p[0], tipo = p[1] || "", titulo = p.slice(2).join("\xB7").replace(/·+$/, "");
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
      if (t.kind === "act" !== !!p.tipo) continue;
      for (const e of t.entities) {
        if (norm2(e.name) !== norm2(p.centro)) continue;
        if (!p.tipo) return { t: t.index, col: e.col };
        if (norm2((e.values[0] || {}).text) === norm2(p.tipo) && norm2((e.values[1] || {}).text) === norm2(p.titulo))
          return { t: t.index, col: e.col };
      }
    }
    return null;
  }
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
    if (L > w) fail("\xAB" + text + "\xBB no cabe: la celda mide " + w + " caracteres");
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
  function resetRows(doc, ti, rowIdxs) {
    const t = doc.tables[ti], lines = doc.lines.slice(), changed = [];
    rowIdxs.forEach((r) => {
      const row = t.rows[r];
      if (!row || row.kind !== "step") return;
      const cells = row.cells.slice();
      let touched = false;
      t.cols.forEach((c) => {
        if (c.kind === "data" && state(t, r, c.idx).state === "done") {
          cells[c.idx] = fmt(row.code, c.width);
          touched = true;
        }
      });
      if (touched) {
        lines[row.line] = joinLine(row, cells);
        changed.push(row.line);
      }
    });
    return result(doc, lines, changed);
  }
  function setCells(doc, ti, list) {
    const t = doc.tables[ti], lines = doc.lines.slice(), changed = [];
    const porFila = /* @__PURE__ */ new Map();
    list.forEach((x) => {
      if (!porFila.has(x.r)) porFila.set(x.r, /* @__PURE__ */ new Map());
      porFila.get(x.r).set(x.c, x.state);
    });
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
      if (touched) {
        lines[row.line] = joinLine(row, cells);
        changed.push(row.line);
      }
    });
    return result(doc, lines, changed);
  }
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
    const largo = h + "h " + tarifa + "\u20AC";
    return len(largo) <= (w || 8) ? largo : h + " " + tarifa + "\u20AC";
  }
  function rowType(row) {
    if (row.kind !== "step") return row.kind;
    if (RE_ENS.test(row.code)) return "ens";
    if (/^DESP/.test(row.code)) return "desp";
    if (/^€/.test(row.code)) return "importe";
    return "step";
  }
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
        case "header":
          return fmt(spec.extra ? "" : spec.header, W);
        case "md":
          return " " + "-".repeat(W) + " ";
        case "value": {
          const x = spec.extra ? "" : (spec.values || [])[v] || "";
          v++;
          return fmt(x, W);
        }
        case "process":
          return dentro ? " " + PROC.repeat(W) + " " : fmt("", W);
        case "sub":
          return dentro ? " " + SUB.repeat(W) + " " : fmt("", W);
        case "step":
          return dentro ? fmt(r.code, W) : fmt("", W);
        default:
          fail("La tabla tiene una fila rota (l\xEDnea " + (r.line + 1) + "); arr\xE9glala antes de cambiar la estructura");
      }
    });
  }
  function insertColumn(doc, ti, at, spec) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    if (at < 0 || at > t.legend) fail("Posici\xF3n no v\xE1lida");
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
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    idxs.forEach((j) => {
      if (!t.cols[j] || t.cols[j].kind !== "data") fail("Esa columna no se puede quitar");
    });
    const set = new Set(idxs), lines = doc.lines.slice(), changed = [];
    t.rows.forEach((r) => {
      lines[r.line] = joinLine(r, r.cells.filter((_, j) => !set.has(j)));
      changed.push(r.line);
    });
    return result(doc, lines, changed);
  }
  function addGap(doc, ti, at) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    const legend = t.cols.find((c) => c.kind === "legend").idx;
    if (!(at >= 0 && at <= legend)) fail("Ese sitio no vale");
    if ((t.cols[at - 1] || {}).kind === "gap" || (t.cols[at] || {}).kind === "gap") fail("Ah\xED ya hay una separaci\xF3n");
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
  function removeGap(doc, ti, at) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    if ((t.cols[at] || {}).kind !== "gap") fail("Esa columna no es una separaci\xF3n");
    const legend = t.cols.find((c) => c.kind === "legend").idx;
    const ultima = t.cols.filter((c) => c.kind === "gap" && c.idx < legend).pop();
    if (ultima && ultima.idx === at) fail("Esa separaci\xF3n marca el final de la tabla: no se quita");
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
    if (/[|\n]/.test(s)) fail(que + " no puede llevar \xAB|\xBB");
    if (len(s) > w) fail(que + " \xAB" + s + "\xBB pasa de " + w + " caracteres");
    return s;
  }
  function sitio(t, at, habitual) {
    if (at == null) return habitual;
    const c = t.cols[at];
    if (!c || !(c.kind === "gap" || c.kind === "data" && t.entities.some((e) => e.col === at))) fail("Ese sitio no vale");
    return at;
  }
  function sitios(t) {
    const out = [];
    let prev = null;
    t.cols.forEach((c) => {
      if (c.kind === "gap") {
        out.push({ at: c.idx, antes: null, tras: prev });
        return;
      }
      const e = c.kind === "data" && t.entities.find((x) => x.col === c.idx);
      if (e) {
        out.push({ at: e.col, antes: e, tras: prev });
        prev = e;
      }
    });
    return out;
  }
  function moveEntity(doc, ti, col, at) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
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
  function addCenter(doc, o) {
    const t = tableOf(doc, "cen");
    const p = o.tag ? parseTag(o.tag) : null;
    if (o.tag && (!p || p.tipo)) fail("Esa etiqueta no es de un centro");
    const name = checkName(p ? p.centro : o.name, t.width, "el nombre del centro");
    if (t.entities.some((e) => norm2(e.name) === norm2(name))) fail("El centro " + name + " ya est\xE1");
    return insertColumn(doc, t.index, sitio(t, o.at, firstGap(t)), { header: name, values: o.values });
  }
  function addActivity(doc, o) {
    const t = tableOf(doc, "act");
    const p = o.tag ? parseTag(o.tag) : o;
    if (!p || !p.tipo) fail("Esa etiqueta no es de una actividad");
    const centro = checkName(p.centro, t.width, "el centro");
    const tipo = checkName(p.tipo, t.width, "el tipo");
    const titulo = checkName(p.titulo, t.width, "el t\xEDtulo");
    const tit = titulo + "\xB7".repeat(Math.max(t.width - len(titulo), 0));
    if (t.entities.some((e) => norm2(e.name) === norm2(centro) && norm2(e.values[0].text) === norm2(tipo) && norm2(e.values[1].text) === norm2(titulo)))
      fail("Esa actividad ya est\xE1");
    const mismos = t.entities.filter((e) => norm2(e.name) === norm2(centro));
    let at;
    if (mismos.length) at = lastCol(mismos[mismos.length - 1]) + 1;
    else {
      const g = firstGap(t);
      const sig = t.entities.find((e) => e.col < g && e.name.localeCompare(centro, "es") > 0);
      at = sig ? sig.col : g;
    }
    return insertColumn(doc, t.index, sitio(t, o.at, at), { header: centro, values: [tipo, tit, o.refo || ""] });
  }
  function addPonente(doc, col) {
    const t = tableOf(doc, "act");
    const e = t.entities.find((x) => x.col === col) || fail("No encuentro esa actividad");
    return insertColumn(doc, t.index, lastCol(e) + 1, { extra: true });
  }
  function removePonente(doc, col) {
    const t = tableOf(doc, "act");
    if (!t.entities.some((e) => e.extras.includes(col))) fail("Ese es el ponente principal: no se quita la columna, se marca como \xABno aplica\xBB");
    return removeColumns(doc, t.index, [col]);
  }
  function removeEntity(doc, ti, col) {
    const t = doc.tables[ti];
    const e = t.entities.find((x) => x.col === col) || fail("No encuentro esa columna");
    return removeColumns(doc, ti, [e.col].concat(e.extras));
  }
  function renameEntity(doc, ti, col, name) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    const e = t.entities.find((x) => x.col === col) || fail("No encuentro esa columna");
    name = checkName(name, t.cols[col].width, t.kind === "act" ? "el centro" : "el nombre del centro");
    const igual = (x) => norm2(x.name) === norm2(name);
    if (t.kind === "cen" ? t.entities.some((x) => x !== e && igual(x)) : t.entities.some((x) => x !== e && igual(x) && norm2((x.values[0] || {}).text) === norm2((e.values[0] || {}).text) && norm2((x.values[1] || {}).text) === norm2((e.values[1] || {}).text)))
      fail(t.kind === "act" ? "Esa actividad ya est\xE1" : "El centro " + name + " ya est\xE1");
    const head = t.rows[0], cells = head.cells.slice(), lines = doc.lines.slice();
    cells[col] = fmt(name, t.cols[col].width);
    lines[head.line] = joinLine(head, cells);
    return result(doc, lines, [head.line]);
  }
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
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    if (afterRow < 1 || afterRow >= t.rows.length) fail("Posici\xF3n no v\xE1lida");
    const lines = doc.lines.slice();
    const row = build(lines);
    lines.splice(t.rows[afterRow].line + 1, 0, row);
    const changed = [];
    for (let i = t.start; i <= t.end; i++) changed.push(i);
    return result(doc, lines, changed);
  }
  function addStep(doc, ti, afterRow, o) {
    const t = doc.tables[ti];
    const code = checkName(o.code, t.width, "el c\xF3digo");
    const desc = String(o.desc || "").trim();
    if (/[|\n]/.test(desc)) fail("La descripci\xF3n no puede llevar \xAB|\xBB");
    if (t.rows.some((r) => r.kind === "step" && r.code === code)) fail("Ya hay un paso con el c\xF3digo " + code);
    let ref = t.rows[afterRow];
    if (!ref || ref.kind !== "step") ref = t.rows.slice(afterRow + 1).find((r) => r.kind === "step") || t.rows.slice().reverse().find((r) => r.kind === "step");
    if (!ref) fail("No hay una fila de referencia");
    return insertLine(doc, t, afterRow, (lines) => {
      const w = widenDesc(t, lines, len(desc));
      const cells = t.cols.map((c) => c.kind === "gap" ? ref.cells[c.idx] : c.kind === "legend" ? fmt(code, c.width) : c.kind === "desc" ? " " + desc + " ".repeat(w - len(desc)) + " " : ref.cells[c.idx].trim() ? fmt(code, c.width) : fmt("", c.width));
      return joinLine(ref, cells);
    });
  }
  function addSeparator(doc, ti, afterRow, kind, name) {
    const t = doc.tables[ti], ch = kind === "process" ? PROC : SUB;
    name = String(name || "").trim();
    if (/[|\n=]/.test(name)) fail("El nombre no puede llevar \xAB|\xBB ni \xAB=\xBB");
    const desc = name ? "==" + name.toUpperCase() + "==" : "";
    const ref = t.rows[0];
    return insertLine(doc, t, afterRow, (lines) => {
      const w = widenDesc(t, lines, len(desc));
      const cells = t.cols.map((c) => c.kind === "gap" ? ref.cells[c.idx] : c.kind === "desc" ? " " + desc + " ".repeat(w - len(desc)) + " " : c.kind === "data" && !c.name ? fmt("", c.width) : " " + ch.repeat(c.width) + " ");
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
  function blockEnd(t, r) {
    const k = t.rows[r].kind;
    if (k === "step") return r + 1;
    let e = r + 1;
    while (e < t.rows.length && t.rows[e].kind !== "process" && !(k === "sub" && t.rows[e].kind === "sub")) e++;
    return e;
  }
  const firstProcess = (t) => t.rows.findIndex((x) => x.kind === "process");
  function snapMove(t, r, before) {
    const row = t.rows[r];
    if (!row || !["step", "sub", "process"].includes(row.kind)) return null;
    const fp = firstProcess(t);
    if (fp < 0) return null;
    if (row.kind === "step") return before > fp ? Math.min(before, t.rows.length) : null;
    const frontera = (x) => x >= t.rows.length || t.rows[x].kind === "process" || row.kind === "sub" && t.rows[x].kind === "sub";
    let b = Math.min(Math.max(before, fp), t.rows.length);
    if (row.kind === "sub" && b <= fp) return null;
    while (b < t.rows.length && !frontera(b)) b++;
    if (row.kind === "sub" && b <= fp) return null;
    return b;
  }
  function moveRows(doc, ti, r, before) {
    const t = doc.tables[ti];
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    const row = t.rows[r];
    if (!row || !["step", "sub", "process"].includes(row.kind)) fail("Esa fila no se puede mover");
    const b = snapMove(t, r, before);
    if (b == null) fail("Ah\xED no puede ir: un paso no puede quedar antes del primer proceso");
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
  function destinoMover(t, r, dir) {
    const row = t.rows[r];
    if (!row || !["step", "sub", "process"].includes(row.kind)) return null;
    if (row.kind === "step") return dir < 0 ? r - 1 > firstProcess(t) ? r - 1 : null : r + 1 < t.rows.length ? r + 2 : null;
    const fin = blockEnd(t, r);
    if (dir > 0) {
      if (fin >= t.rows.length) return null;
      if (t.rows[fin].kind === row.kind || row.kind === "sub" && t.rows[fin].kind === "sub") return blockEnd(t, fin);
      return row.kind === "sub" ? fin + 1 : null;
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
    if (b == null) fail(dir < 0 ? "Ya est\xE1 arriba del todo" : "Ya est\xE1 abajo del todo");
    return moveRows(doc, ti, r, b);
  }
  function editRow(doc, ti, r, o) {
    const t = doc.tables[ti], row = t.rows[r];
    if (t.errors.length) fail("La tabla tiene errores; arr\xE9glala antes de cambiar la estructura");
    if (!row || !["step", "sub", "process"].includes(row.kind)) fail("Esa fila no se puede editar");
    const lines = doc.lines.slice();
    if (row.kind === "step") {
      const code = checkName(o.code != null ? o.code : row.code, t.width, "el c\xF3digo");
      const desc = String(o.desc != null ? o.desc : row.desc).trim();
      if (/[|\n]/.test(desc)) fail("La descripci\xF3n no puede llevar \xAB|\xBB");
      if (code !== row.code && t.rows.some((x) => x.kind === "step" && x.code === code)) fail("Ya hay un paso con el c\xF3digo " + code);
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
      if (/[|\n=]/.test(name)) fail("El nombre no puede llevar \xAB|\xBB ni \xAB=\xBB");
      const desc = name ? "==" + name.toUpperCase() + "==" : "";
      const w = widenDesc(t, lines, len(desc));
      const cells = splitLine(lines[row.line]).cells;
      cells[t.desc] = " " + desc + " ".repeat(w - len(desc)) + " ";
      lines[row.line] = joinLine(row, cells);
    }
    return result(doc, lines, [row.line]);
  }
  function validate(doc) {
    const out = [];
    doc.tables.forEach((t) => {
      t.errors.forEach((e) => out.push(Object.assign({ table: t.title, grave: true }, e)));
      t.rows.forEach((r) => {
        if (r.kind === "rota") return;
        r.cells.forEach((c, j) => {
          const col = t.cols[j];
          if (col.kind === "desc" || col.kind === "gap") return;
          if (len(c) !== col.width + 2 || c.trim() && (c[0] !== " " || c[c.length - 1] !== " "))
            out.push({ table: t.title, line: r.line, msg: "Celda descuadrada: \xAB" + c.trim() + "\xBB" });
        });
      });
    });
    return out;
  }
  function progress(t, col) {
    const p = { done: 0, pending: 0, na: 0, total: 0 };
    t.rows.forEach((r, i) => {
      if (r.kind !== "step") return;
      const s = state(t, i, col).state;
      if (s === "none") return;
      if (s === "na") {
        p.na++;
        return;
      }
      p.total++;
      if (s === "pending") p.pending++;
      else p.done++;
    });
    return p;
  }
  return {
    parse,
    state,
    setCell,
    resetRows,
    progress,
    validate,
    rowType,
    parseEns,
    calcEns,
    fmtEns,
    tagOf,
    parseTag,
    findByTag,
    norm: norm2,
    addCenter,
    addActivity,
    addPonente,
    removePonente,
    removeEntity,
    addStep,
    addSeparator,
    addGap,
    removeGap,
    removeRow,
    extraBlockStart,
    moveEntity,
    sitios,
    setCells,
    renameEntity,
    moveRows,
    moverFila,
    snapMove,
    destinoMover,
    editRow,
    blockEnd,
    ProcesosError,
    FULL,
    NA
  };
})();
var procesos_core_default = ProcesosCore;

// src/procesos-store.js
var AJ_PROC = {
  procArchivo: "",
  procOcultar: false,
  // ocultar los pasos hechos
  procOcultarNA: false,
  // ocultar también «no aplica»
  procTarifa: 60,
  // tarifa de ponente por defecto
  procVista: "auto",
  // auto (tabla en pantalla ancha) · lista · tabla
  procAncho: 900,
  // ancho (px) a partir del que «auto» usa la tabla
  procCodigo: false,
  // enseñar el código de cada paso
  procBuscadorFoco: true,
  // el cursor entra en el buscador al abrir
  procTabla: "cen",
  // pestaña: cen · act
  procSel: {},
  // centro / actividad elegido en cada pestaña
  procRecientes: []
};
var MAX_OTROS2 = 150;
var MAX_TAM2 = 4e5;
var MAX_TAM_NOMBRE2 = 5e6;
var ceder2 = () => new Promise((r) => setTimeout(r, 0));
function puntuaProcesos(t, f) {
  if (!t.includes("\u2591")) return 0;
  let doc;
  try {
    doc = procesos_core_default.parse(t);
  } catch {
    return 0;
  }
  const cen = doc.tables.some((x) => x.kind === "cen");
  const act = doc.tables.some((x) => x.kind === "act");
  return cen || act ? (cen ? 2 : 0) + (act ? 2 : 0) + (/proceso/i.test(f) ? 1 : 0) : 0;
}
var ProcStore = class {
  constructor(folio, agenda) {
    this.folio = folio;
    this.agenda = agenda;
    this.path = null;
    this.texto = "";
    this.doc = null;
    this.error = null;
    this.avisos = [];
    this.version = 0;
    this.subs = /* @__PURE__ */ new Set();
  }
  get aj() {
    return this.agenda.ajustes;
  }
  guardarAjustes(c) {
    return this.agenda.guardarAjustes(c);
  }
  async iniciar() {
    for (const [k, v] of Object.entries(AJ_PROC)) if (this.aj[k] === void 0) this.aj[k] = structuredClone(v);
    let t = null;
    const recargar = (p) => {
      if (p && p === this.path) {
        clearTimeout(t);
        t = setTimeout(() => this.cargar(), 120);
      }
    };
    this.folio.on("editor-change", recargar);
    this.folio.on("modify", recargar);
    this.folio.on("file-open", (p, info) => {
      if (p && p === this.path) {
        if (this.aj.abrirAlDetectar && info?.abierta && !this.verMd) setTimeout(() => this.folio.openView("procesos"), 0);
      } else {
        this.verMd = false;
        if (p && !this.path) this.probar(p).then(() => {
          if (this.path === p && this.aj.abrirAlDetectar && info?.abierta) this.folio.openView("procesos");
        });
      }
    });
    this.folio.on("rename", (desde, hasta) => {
      const nueva = rutaTrasMover(this.path, desde, hasta);
      if (nueva == null) return;
      const ajuste = rutaTrasMover(this.aj.procArchivo, desde, hasta);
      this.path = nueva;
      if (ajuste != null) this.guardarAjustes({ procArchivo: ajuste });
      this.emitir();
    });
    this.folio.on("delete", (p) => {
      if (dentroDe(this.path, p)) {
        this.path = null;
        this.doc = null;
        this.emitir();
      }
    });
    this.folio.register(() => clearTimeout(t));
    await this.elegirArchivo();
  }
  // El archivo elegido en los ajustes o el que tiene las tablas de procesos (primero los que llevan «proceso» en el nombre
  // y luego unos pocos más, sin los muy grandes, cediendo el paso para no congelar la app en bóvedas enormes).
  async candidatos() {
    const md = this.folio.vault.files().filter((f) => /\.md$/i.test(f) && f !== this.agenda.path);
    const orden = [...md.filter((f) => /proceso/i.test(f)), ...md.filter((f) => !/proceso/i.test(f)).slice(0, MAX_OTROS2)];
    const out = [];
    let n = 0;
    for (const f of orden) {
      if (++n % 4 === 0) await ceder2();
      let t = "";
      try {
        t = await this.folio.vault.read(f) || "";
      } catch {
        continue;
      }
      if (t.length > (/proceso/i.test(f) ? MAX_TAM_NOMBRE2 : MAX_TAM2)) continue;
      const p = puntuaProcesos(t, f);
      if (p) out.push({ f, p });
      if (out.length && /proceso/i.test(f) && p >= 4) break;
    }
    return out.sort((a, b) => b.p - a.p || a.f.localeCompare(b.f)).map((x) => x.f);
  }
  // Al abrir una nota sin tener archivo de procesos todavía: se mira solo esa.
  async probar(p) {
    if (this.path || !/\.md$/i.test(p) || p === this.agenda.path) return;
    let t = "";
    try {
      t = await this.folio.vault.read(p) || "";
    } catch {
      return;
    }
    if (this.path || t.length > MAX_TAM_NOMBRE2 || !puntuaProcesos(t, p)) return;
    this.path = p;
    await this.cargar();
  }
  async elegirArchivo() {
    const fijo = this.aj.procArchivo;
    this.path = fijo && this.folio.vault.exists(fijo) ? fijo : (await this.candidatos())[0] || null;
    if (this.path) await this.cargar();
    else {
      this.doc = null;
      this.emitir();
    }
  }
  async cargar() {
    if (!this.path) return;
    try {
      const texto = await this.folio.vault.read(this.path);
      if (texto === this.texto && this.doc) return;
      this.texto = texto;
      this.doc = procesos_core_default.parse(texto);
      this.avisos = procesos_core_default.validate(this.doc);
      this.error = this.doc.tables.length ? null : "no hay tablas de procesos en el archivo";
    } catch (err) {
      this.error = err.message;
    }
    this.emitir();
  }
  tabla(kind) {
    return this.doc?.tables.find((t) => t.kind === kind) || null;
  }
  on(fn) {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
  emitir() {
    this.version++;
    for (const f of this.subs) {
      try {
        f();
      } catch (err) {
        console.error("[procesos]", err);
      }
    }
  }
  abrirMd(linea) {
    if (!this.path) return;
    this.verMd = true;
    return linea == null ? this.folio.vault.open(this.path) : this.folio.vault.openAt(this.path, linea);
  }
  // fn(doc) devuelve { text } (las funciones del núcleo). Se escribe solo lo que cambia y sale «Deshacer».
  async hacer(fn, msg) {
    if (!this.doc) return false;
    let res;
    try {
      res = fn(this.doc);
    } catch (err) {
      toast(err.message || String(err), null, 5e3);
      return false;
    }
    const d = diffLineas(this.texto.split("\n"), res.text.split("\n"));
    if (!d) return true;
    const r = await this.folio.vault.applyLines(this.path, d);
    await this.cargar();
    if (!r.ok) {
      toast(`No se ha cambiado: ${r.motivo}. Prueba otra vez.`, null, 5e3);
      return false;
    }
    if (msg) toast(msg, { label: "Deshacer", fn: async () => {
      const u = await r.deshacer();
      await this.cargar();
      if (!u.ok) toast(`No se ha deshecho: ${u.motivo}`, null, 5e3);
    } }, 4e3);
    return true;
  }
};

// src/ui/procesos.js
var ICO3 = {
  buscar: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  ojo: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  ojoNo: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
  tabla: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></svg>',
  puntos: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  izq: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  der: '<svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  agenda: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  lapiz: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/></svg>',
  cruz: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  asa: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/></svg>',
  arr: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  abj: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  masIzq: '<svg viewBox="0 0 24 24"><path d="M10 12h10M15 7v10"/><path d="M5 7l-3 5 3 5"/></svg>',
  masDer: '<svg viewBox="0 0 24 24"><path d="M4 12h10M9 7v10"/><path d="M19 7l3 5-3 5"/></svg>',
  sep: '<svg viewBox="0 0 24 24"><path d="M12 3v3M12 10v4M12 18v3"/><path d="M4 9l-2 3 2 3M20 9l2 3-2 3"/></svg>'
};
var bt = (a, ico, titulo, extra = "") => `<button class="pr-b" data-a="${a}" title="${esc(titulo)}" aria-label="${esc(titulo)}"${extra}>${ICO3[ico]}</button>`;
var SIGUIENTE = { pending: "done", done: "na", na: "pending" };
var NOMBRE_DATO = { NUM_PLAN: "Plan", INIC_FIN: "Curso", NUM_REFO: "REFO" };
var TABLAS = [["cen", "Centros"], ["act", "Actividades"]];
var colsDe = (e) => [e.col, ...e.extras];
var clave = (t, e) => t.kind === "act" ? nombreEnt(t, e) : e.name;
function nombreEnt(t, e) {
  if (t.kind !== "act") return e.name;
  return `${e.name}\xB7${(e.values[0] || {}).text || ""}\xB7${((e.values[1] || {}).text || "").replace(/·+$/, "")}`;
}
function detalleEnt(t, e) {
  const filas = t.rows.filter((r) => r.kind === "value");
  const con = (v, k) => {
    const c = filas[k] ? String(filas[k].code || "").replace(/^'/, "").toUpperCase() : "";
    return NOMBRE_DATO[c] ? `${NOMBRE_DATO[c]} ${v.text}` : v.text;
  };
  return e.values.map((v, k) => ({ v, k })).filter((x) => x.v.text && (t.kind !== "act" || x.k >= 2)).map((x) => con(x.v, x.k)).filter((v, i, a) => a.indexOf(v) === i).join(" \xB7 ");
}
var cacheTexto = /* @__PURE__ */ new WeakMap();
function tipoFila(t, i) {
  const k = procesos_core_default.rowType(t.rows[i]);
  if (k !== "step") return k;
  let m = cacheTexto.get(t);
  if (!m) cacheTexto.set(t, m = {});
  if (!(i in m)) m[i] = t.cols.some((c) => c.kind === "data" && procesos_core_default.state(t, i, c.idx).state === "value");
  return m[i] ? "texto" : "step";
}
var cerrada = (s, tp) => s.state === "done" || s.state === "value" && !(tp === "ens" && procesos_core_default.parseEns(s.text));
function progreso(t, e) {
  const p = { hechos: 0, total: 0 };
  t.rows.forEach((r, i) => {
    if (r.kind !== "step") return;
    const tp = tipoFila(t, i);
    for (const c of colsDe(e)) {
      const s = procesos_core_default.state(t, i, c);
      if (s.state === "none" || s.state === "na") continue;
      p.total++;
      if (cerrada(s, tp)) p.hechos++;
    }
  });
  return p;
}
function bloques(t) {
  const out = [];
  let cur = null;
  t.rows.forEach((r, i) => {
    if (r.kind === "process") out.push(cur = { i, name: r.name, items: [] });
    else if (r.kind === "sub" || r.kind === "step") {
      if (!cur) out.push(cur = { i: -1, name: "", items: [] });
      cur.items.push(i);
    }
  });
  return out;
}
function nombrePonente(t, b, c) {
  return b.items.filter((i) => t.rows[i].kind === "step").slice(0, 2).map((i) => procesos_core_default.state(t, i, c)).filter((s) => s.state === "value").map((s) => s.text).join(" ");
}
function valorVisible(s, tp) {
  if (s.state === "na") return tp === "ens" ? "no cobra" : tp === "desp" ? "sin desplaz." : "no aplica";
  if (tp === "ens") return s.state === "pending" ? "" : s.text;
  return s.state === "value" ? s.text : "";
}
var plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
var norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function encaja(q, texto) {
  const t = norm(texto).replace(/[·\-_#]+/g, " ");
  let total = 0;
  for (const tok of norm(q).replace(/[·\-_#]+/g, " ").split(/\s+/).filter(Boolean)) {
    const i = t.indexOf(tok);
    if (i >= 0) {
      total += i === 0 || t[i - 1] === " " ? 3 : 2;
      continue;
    }
    let k = 0;
    for (const ch of t) if (ch === tok[k]) k++;
    if (k < tok.length) return 0;
    total += 1;
  }
  return total;
}
function montarProcesos(el, ps, folio) {
  const aj = ps.aj;
  const S2 = { ti: aj.procTabla === "act" ? "act" : "cen", q: "", res: [], act: 0, foco: null, scroll: {}, edit: false, sel: /* @__PURE__ */ new Set(), ancla: null, arr: null };
  el.classList.add("ag-app", "pr-app");
  el.tabIndex = -1;
  el.innerHTML = `
    <header class="pr-cab">
      <nav class="ag-vistas" role="tablist">${TABLAS.map(([k, n]) => `<button data-t="${k}" role="tab">${n}</button>`).join("")}</nav>
      <span class="pr-hueco"></span>
      <label class="ag-busca pr-busca">${ICO3.buscar}<input type="search" placeholder="Centro, actividad, ponente o paso" aria-label="Buscar en procesos"><kbd>/</kbd></label>
      <button class="ag-ib" data-a="ocultar" aria-pressed="false"></button>
      <button class="ag-ib" data-a="editar" aria-pressed="false"></button>
      <div class="ag-modo" role="group" aria-label="Lista o tabla">
        <button data-a="lista" title="Lista">${ICO3.lista}</button><button data-a="tabla" title="Tabla">${ICO3.tabla}</button>
      </div>
      <button class="ag-ib" data-a="menu" title="M\xE1s" aria-label="M\xE1s opciones">${ICO3.puntos}</button>
    </header>
    <div class="pr-res" role="listbox" hidden></div>
    <div class="ag-aviso pr-aviso" hidden></div>
    <main class="pr-cuerpo ag-scroll" tabindex="-1"></main>
    <div class="pr-selbar" role="toolbar" aria-label="Casillas elegidas" hidden>
      <span class="pr-sel-n"></span>
      <button class="agf-b pri" data-a="selCiclo" title="Pasa las casillas al siguiente estado (Espacio)">Cambiar</button>
      <button class="agf-b" data-a="selDone" title="Marcarlas como hechas (D)">Hecho</button>
      <button class="agf-b" data-a="selPending" title="Dejarlas pendientes (P)">Pendiente</button>
      <button class="agf-b" data-a="selNa" title="Marcarlas como no aplica (N)">No aplica</button>
      <button class="pr-b" data-a="selNada" title="Quitar la selecci\xF3n (Esc)" aria-label="Quitar la selecci\xF3n">${ICO3.cruz}</button>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const cuerpo = $(".pr-cuerpo");
  const busca = $(".pr-busca input");
  const res = $(".pr-res");
  const selbar = $(".pr-selbar");
  const tabla = () => ps.tabla(S2.ti) || ps.doc?.tables[0] || null;
  const ent = (t = tabla()) => t ? t.entities.find((e) => clave(t, e) === aj.procSel?.[t.kind]) || t.entities[0] || null : null;
  const esTabla = () => aj.procVista === "tabla" || aj.procVista === "auto" && el.clientWidth >= (+aj.procAncho || 900);
  const elegirEnt = (t, e) => {
    aj.procSel = { ...aj.procSel, [t.kind]: clave(t, e) };
    ps.guardarAjustes({ procSel: aj.procSel });
  };
  function pintar() {
    const t = tabla();
    el.querySelectorAll("[data-t]").forEach((b) => b.setAttribute("aria-selected", String(t?.kind === b.dataset.t)));
    el.querySelectorAll("[data-t]").forEach((b) => {
      b.hidden = !ps.tabla(b.dataset.t);
    });
    const ojo = $("[data-a=ocultar]");
    ojo.innerHTML = aj.procOcultar ? ICO3.ojoNo : ICO3.ojo;
    ojo.setAttribute("aria-pressed", String(!!aj.procOcultar));
    ojo.title = aj.procOcultar ? "Ense\xF1ar los pasos hechos" : "Ocultar los pasos hechos";
    ojo.classList.toggle("on", !!aj.procOcultar);
    const lap = $("[data-a=editar]");
    lap.innerHTML = ICO3.lapiz;
    lap.setAttribute("aria-pressed", String(S2.edit));
    lap.title = S2.edit ? "Terminar el modo edici\xF3n (E)" : "Modo edici\xF3n: columnas y filas (E)";
    lap.classList.toggle("on", S2.edit);
    const tab = esTabla();
    $("[data-a=lista]").classList.toggle("on", !tab);
    $("[data-a=tabla]").classList.toggle("on", tab);
    const aviso = $(".pr-aviso");
    const graves = ps.avisos.filter((a) => a.grave);
    aviso.hidden = !ps.error && !ps.avisos.length;
    aviso.innerHTML = ps.error ? `No se ha podido leer: ${esc(ps.error)}` : ps.avisos.length ? `\u26A0 ${plural(ps.avisos.length, "fila", "filas")} de las tablas ${graves.length ? "est\xE1n rotas" : "tienen celdas descuadradas"}: <button data-ln="${ps.avisos[0].line}">ir a la primera</button>` : "";
    if (!ps.path || !ps.doc || !t) {
      cuerpo.innerHTML = sinArchivo();
      return;
    }
    const banda = !S2.edit ? "" : tab ? `<div class="pr-banda"><b>Modo edici\xF3n.</b> Cada columna y cada fila tiene sus botones: <i>\u2039 \u203A</i> las mueven, <i>\u283F</i> se arrastra, <i>\uFF0B</i> a\xF1ade, <i>\u270E</i> cambia el nombre o los datos, <i>\u2039\xA6\u203A</i> a\xF1ade una separaci\xF3n entre grupos y <i>\u2715</i> quita (tambi\xE9n las separaciones). Todo se puede deshacer. <button class="agf-b" data-a="finFilas">Terminar</button></div>` : '<div class="pr-banda"><b>Modo edici\xF3n.</b> Toca un paso, un proceso o un subproceso para a\xF1adir debajo, cambiarlo o quitarlo. Para las columnas, usa el \u22EF de arriba o la vista tabla. <button class="agf-b" data-a="finFilas">Terminar</button></div>';
    const teniaFoco = el.contains(document.activeElement) && document.activeElement !== busca && !!document.activeElement.closest?.("main");
    const sc = cuerpo.scrollTop;
    const tc0 = cuerpo.querySelector(".pr-tabla-c");
    const tcPos = tc0 ? [tc0.scrollTop, tc0.scrollLeft] : null;
    cuerpo.innerHTML = banda + (tab ? vistaTabla(t) : vistaLista(t));
    cuerpo.classList.toggle("pr-modo-tabla", tab);
    cuerpo.classList.toggle("pr-edicion", S2.edit);
    cuerpo.scrollTop = sc;
    const tc1 = cuerpo.querySelector(".pr-tabla-c");
    if (tc1 && tcPos) {
      tc1.scrollTop = tcPos[0];
      tc1.scrollLeft = tcPos[1];
    }
    if (S2.foco) {
      const f = cuerpo.querySelector(`[data-r="${S2.foco.r}"][data-c="${S2.foco.c}"]`);
      if (f && teniaFoco) f.focus({ preventScroll: true });
    }
    if (S2.q) buscar();
    pintarSel();
  }
  function sinArchivo() {
    return `<div class="pr-vacio"><p>No encuentro el .md de procesos (el de las tablas de centros y de actividades).</p>
      <button class="agf-b" data-a="elegir">Elegir el archivo\u2026</button></div>`;
  }
  function vistaLista(t) {
    const e = ent(t);
    if (!e) return '<p class="ag-nada grande">La tabla no tiene columnas.</p>';
    const pr = progreso(t, e);
    const pct = pr.total ? Math.round(pr.hechos / pr.total * 100) : 100;
    const idx = t.entities.indexOf(e);
    let h = `<div class="pr-ents" role="tablist" aria-label="${t.kind === "act" ? "Actividades" : "Centros"}">${t.entities.map((x) => {
      const p = progreso(t, x);
      const pc = p.total ? p.hechos / p.total * 100 : 100;
      return `<button class="pr-ent${x === e ? " on" : ""}" data-k="${esc(clave(t, x))}" role="tab" aria-selected="${x === e}" title="${esc(nombreEnt(t, x))} \xB7 ${p.hechos} de ${p.total}"><span>${esc(t.kind === "act" ? `${x.name}\xB7${((x.values[1] || {}).text || "").replace(/·+$/, "")}` : x.name)}</span><i style="--p:${pc.toFixed(0)}%;--f:${(pc / 100).toFixed(3)}"></i></button>`;
    }).join("")}</div>
    <section class="pr-ficha">
      <div class="pr-ficha-l1">
        <button class="ag-ib" data-a="ant" aria-label="Anterior"${idx <= 0 ? " disabled" : ""}>${ICO3.izq}</button>
        <h2 class="pr-nombre">${esc(nombreEnt(t, e))}</h2>
        <button class="ag-ib" data-a="sig" aria-label="Siguiente"${idx >= t.entities.length - 1 ? " disabled" : ""}>${ICO3.der}</button>
        <span class="grow"></span>
        <button class="pr-tareas" data-a="tareas" title="Ver sus tareas y eventos en la agenda, al lado">${ICO3.agenda}<span>En la agenda</span></button>
      </div>
      <div class="pr-ficha-l2"><span class="pr-det">${esc(detalleEnt(t, e))}</span><span class="grow"></span><span class="pr-cuenta">${pr.hechos} de ${pr.total}</span><span class="pr-pct${pct === 100 ? " ok" : ""}">${pct}%</span></div>
      <div class="pr-barra"><i style="width:${pct}%"></i></div>
    </section>`;
    const eb = t.kind === "act" ? procesos_core_default.extraBlockStart(t) : -1;
    let algo = false;
    for (const b of bloques(t)) {
      const esPon = b.i === eb && eb >= 0;
      const cols = esPon ? colsDe(e) : [e.col];
      let filas2 = "";
      let pend = 0;
      let tot = 0;
      cols.forEach((c, k) => {
        let sub = null;
        let primera = true;
        let parte = "";
        for (const i of b.items) {
          const r = t.rows[i];
          if (r.kind === "sub") {
            sub = r.name || "";
            if (S2.edit && k === 0) {
              parte += `<div class="pr-sub pr-fila-ed" data-fila="${i}">${esc(sub || "subproceso")}</div>`;
              sub = null;
            }
            continue;
          }
          const f = filaPaso(t, i, c);
          if (f.cuenta) tot++;
          if (f.pend) pend++;
          if (!f.html) continue;
          if (sub != null && !primera) parte += `<div class="pr-sub">${esc(sub)}</div>`;
          sub = null;
          primera = false;
          parte += f.html;
        }
        if (esPon && (parte || !aj.procOcultar)) {
          const nom = nombrePonente(t, b, c);
          filas2 += `<div class="pr-pon"><span>Ponente${cols.length > 1 ? ` ${k + 1}` : ""}${nom ? ` \xB7 <b>${esc(nom)}</b>` : ""}</span>${k > 0 ? `<button class="pr-link" data-a="quitarPonente" data-col="${c}">Quitar</button>` : ""}</div>`;
        }
        filas2 += parte;
      });
      if (esPon) filas2 += '<button class="pr-link pr-mas-pon" data-a="masPonente">+ A\xF1adir ponente</button>';
      if (!filas2 && aj.procOcultar) continue;
      algo = true;
      h += `<section class="pr-bloque${pend ? "" : " completo"}">
        <header${S2.edit && b.i >= 0 ? ` class="pr-fila-ed" data-fila="${b.i}"` : ""}><b>${esc(b.name || "Pasos")}</b><span>${pend ? plural(pend, "pendiente", "pendientes") : `${ICO3.check} completo`}</span>${tot ? `<i style="--p:${((tot - pend) / tot * 100).toFixed(0)}%"></i>` : ""}</header>
        ${filas2 || '<p class="ag-nada">Todo hecho.</p>'}
      </section>`;
    }
    return algo ? h : `${h}<p class="ag-nada grande">Todo hecho. ${aj.procOcultar ? "Pulsa el ojo para verlo." : ""}</p>`;
  }
  function filaPaso(t, i, c) {
    const r = t.rows[i];
    const s = procesos_core_default.state(t, i, c);
    if (s.state === "none") return { html: "" };
    const tp = tipoFila(t, i);
    const cer = cerrada(s, tp);
    const out = { cuenta: s.state !== "na", pend: !cer && s.state !== "na" };
    if (aj.procOcultar && (cer || s.state === "na" && aj.procOcultarNA)) return { ...out, html: "" };
    const v = tp === "step" ? "" : valorVisible(s, tp);
    const cod = aj.procCodigo || !r.desc;
    const st = cer ? "done" : s.state;
    out.html = `<div class="pr-paso st-${st}${r.dep ? " dep" : ""}${tp !== "step" ? " valor" : ""}" data-r="${i}" data-c="${c}" tabindex="-1" role="checkbox" aria-checked="${cer}">
      <span class="pr-caja">${cer ? ICO3.check : s.state === "na" ? "\u2013" : ""}</span>
      <span class="pr-txt">${esc(r.desc || r.code)}${cod || r.dep ? `<small>${cod ? esc(r.code.replace(/^'/, "")) : ""}${cod && r.dep ? " \xB7 " : ""}${r.dep ? "depende de otros" : ""}</small>` : ""}</span>
      ${v ? `<span class="pr-v">${esc(v)}</span>` : ""}
      <button class="pr-mas" data-a="mas" tabindex="-1" aria-label="M\xE1s opciones">${ICO3.puntos}</button>
    </div>`;
    return out;
  }
  const herrFila = (i, nombre) => `<div class="pr-fc"><span class="pr-herr"><span class="pr-asa" draggable="true" data-asa="fila" data-fila="${i}" title="Arrastra para mover" aria-label="Arrastrar para mover">${ICO3.asa}</span>${bt("filaArr", "arr", "Subir", ` data-fila="${i}"`)}${bt("filaAbj", "abj", "Bajar", ` data-fila="${i}"`)}</span><span class="pr-fn">${nombre}</span><span class="pr-herr">${bt("filaNueva", "mas", "A\xF1adir debajo\u2026", ` data-fila="${i}"`)}${bt("filaEditar", "lapiz", "Cambiar el nombre o el c\xF3digo", ` data-fila="${i}"`)}${bt("filaQuitar", "cruz", "Quitar esta fila", ` data-fila="${i}"`)}</span></div>`;
  const herrCol = (t, e) => `<div class="pr-cc"><span class="pr-herr" data-col="${e.col}">${bt("colIzq", "izq", "Mover a la izquierda")}<span class="pr-asa" draggable="true" data-asa="col" title="Arrastra para mover la columna" aria-label="Arrastrar para mover">${ICO3.asa}</span>${bt("colDer", "der", "Mover a la derecha")}</span><span class="pr-cn">${esc(e.name)}</span><span class="pr-herr" data-col="${e.col}">${bt("colNuevaIzq", "masIzq", `A\xF1adir ${t.kind === "act" ? "una actividad" : "un centro"} a la izquierda\u2026`)}${bt("colEditar", "lapiz", "Cambiar el nombre y los datos\u2026")}${bt("colQuitar", "cruz", "Quitar la columna\u2026")}${bt("colNuevaDer", "masDer", `A\xF1adir ${t.kind === "act" ? "una actividad" : "un centro"} a la derecha\u2026`)}${t.kind === "act" ? bt("colPonente", "mas", "A\xF1adir un ponente a esta actividad") : ""}${bt("colSep", "sep", "A\xF1adir una separaci\xF3n a la derecha")}</span></div>`;
  function vistaTabla(t) {
    const cols = t.cols.filter((c) => c.kind === "data" || c.kind === "gap");
    const sel = ent(t);
    const duenoDe = (c) => t.entities.find((e) => e.col === c || e.extras.includes(c));
    let h = `<div class="pr-tabla-c"><table class="pr-tabla${S2.edit ? " pr-ed" : ""}"><thead><tr><th class="pr-esq">${esc(t.kind === "act" ? "Actividades" : "Centros")}${S2.edit ? `<button class="agf-b pri pr-nueva" data-a="colNueva">${ICO3.mas} ${t.kind === "act" ? "Actividad" : "Centro"}</button>` : ""}</th>`;
    for (const c of cols) {
      if (c.kind === "gap") {
        const final = c === cols.filter((x) => x.kind === "gap").pop() && !cols.some((x) => x.kind === "data" && x.idx > c.idx);
        h += S2.edit && !final ? `<th class="pr-gap pr-gap-ed" data-gap="${c.idx}">${bt("sepQuitar", "cruz", "Quitar esta separaci\xF3n", ` data-gap="${c.idx}"`)}</th>` : '<th class="pr-gap"></th>';
        continue;
      }
      const e = duenoDe(c.idx);
      const ext = e && e.col !== c.idx;
      const dentro = ext ? `<small>ponente</small>${S2.edit ? bt("quitarPonente", "cruz", "Quitar este ponente", ` data-col="${c.idx}"`) : ""}` : S2.edit && e ? herrCol(t, e) : esc(c.name);
      h += `<th class="${e === sel ? "sel" : ""}${ext ? " ext" : ""}${S2.edit ? " pr-col-ed" : ""}" data-k="${e ? esc(clave(t, e)) : ""}" data-ci="${c.idx}" title="${e ? esc(nombreEnt(t, e)) : ""}">${dentro}</th>`;
    }
    h += "</tr></thead><tbody>";
    const eb = t.kind === "act" ? procesos_core_default.extraBlockStart(t) : -1;
    t.rows.forEach((r, i) => {
      if (r.kind === "header" || r.kind === "md" || r.kind === "rota") return;
      if (r.kind === "process") {
        h += `<tr class="pr-tproc" data-ri="${i}"><th colspan="${cols.length + 1}">${S2.edit ? herrFila(i, esc(r.name || "proceso")) : esc(r.name || "")}</th></tr>`;
        return;
      }
      if (r.kind === "sub") {
        h += `<tr class="pr-tsub${S2.edit ? " ed" : ""}" data-ri="${i}"><th colspan="${cols.length + 1}">${S2.edit ? herrFila(i, esc(r.name || "subproceso")) : esc(r.name || "subproceso")}</th></tr>`;
        return;
      }
      const tp = r.kind === "value" ? "valor" : tipoFila(t, i);
      if (aj.procOcultar && r.kind === "step" && cols.every((c) => c.kind === "gap" || ["none", "done"].includes(procesos_core_default.state(t, i, c.idx).state) || cerrada(procesos_core_default.state(t, i, c.idx), tp) || aj.procOcultarNA && procesos_core_default.state(t, i, c.idx).state === "na")) return;
      const nom = `${esc(r.desc || r.code)}${r.dep ? " <em>\xB7dep</em>" : ""}`;
      h += `<tr class="${r.kind === "value" ? "pr-tval" : ""}" data-ri="${i}"><th title="${esc(r.code)}"${S2.edit && r.kind === "step" ? ' class="pr-fila-ed"' : ""}>${S2.edit && r.kind === "step" ? herrFila(i, nom) : nom}</th>`;
      for (const c of cols) {
        if (c.kind === "gap") {
          h += '<td class="pr-gap"></td>';
          continue;
        }
        const s = procesos_core_default.state(t, i, c.idx);
        if (s.state === "none") {
          h += "<td></td>";
          continue;
        }
        if (r.kind === "value") {
          h += `<td class="v" data-r="${i}" data-c="${c.idx}" tabindex="-1">${esc(s.text)}</td>`;
          continue;
        }
        const cer = cerrada(s, tp);
        const txt = tp === "step" ? "" : valorVisible(s, tp);
        h += `<td class="st-${cer ? "done" : s.state}${i >= eb && eb >= 0 ? " pon" : ""}" data-r="${i}" data-c="${c.idx}" tabindex="-1" title="${esc(r.code)}">${txt ? `<span>${esc(txt)}</span>` : cer ? "\u2713" : s.state === "na" ? "\u2013" : "<i></i>"}</td>`;
      }
      h += "</tr>";
    });
    return `${h}</tbody></table></div>`;
  }
  const etiquetaCelda = (t, i, c) => {
    const e = t.entities.find((x) => x.col === c || x.extras.includes(c));
    return e ? nombreEnt(t, e) + (e.col !== c ? ` \xB7 ponente ${e.extras.indexOf(c) + 2}` : "") : "";
  };
  const marcar = (i, c, st) => ps.hacer((doc) => procesos_core_default.setCell(doc, tabla().index, i, c, { state: st }), st === "done" ? "Hecho." : st === "na" ? "Marcado como no aplica." : "Pendiente.");
  const poner = (i, c, text, msg = "Guardado.") => ps.hacer((doc) => procesos_core_default.setCell(doc, tabla().index, i, c, { text }), msg);
  function tocar(i, c) {
    const t = tabla();
    const r = t.rows[i];
    if (r.kind === "value") {
      editor(i, c);
      return;
    }
    const s = procesos_core_default.state(t, i, c);
    if (s.state === "none") return;
    S2.foco = { r: i, c };
    const tp = tipoFila(t, i);
    if (tp === "step") return marcar(i, c, SIGUIENTE[s.state] || "done");
    editor(i, c);
  }
  function menuPaso(i, c, ancla) {
    const t = tabla();
    const r = t.rows[i];
    const s = procesos_core_default.state(t, i, c);
    const tp = r.kind === "value" ? "valor" : tipoFila(t, i);
    const op = [];
    if (tp !== "step") op.push(["Editar el valor\u2026", () => editor(i, c)]);
    if (tp === "step" && s.state !== "done") op.push(["Hecho", () => marcar(i, c, "done")]);
    if (r.kind === "step" && s.state !== "pending") op.push(["Pendiente", () => marcar(i, c, "pending")]);
    if (r.kind === "step" && s.state !== "na") op.push([tp === "ens" ? "No cobra" : tp === "desp" ? "Sin desplazamiento" : "No aplica", () => marcar(i, c, "na")]);
    if (tp === "step") op.push(["Escribir un valor\u2026", () => editor(i, c)]);
    if (r.kind === "step") op.push([`Este paso en todos ${t.kind === "act" ? "las actividades" : "los centros"}\u2026`, () => pasoTodos(i)]);
    op.push(["Ir a su l\xEDnea del .md", () => ps.abrirMd(r.line)]);
    menu(op, ancla, `${r.desc || r.code} \xB7 ${etiquetaCelda(t, i, c)}`);
  }
  let quitarMenu = null;
  function menu(opciones, ancla, titulo) {
    quitarMenu?.();
    const m = document.createElement("div");
    m.className = "ag-app pr-menu";
    m.setAttribute("role", "menu");
    m.innerHTML = `${titulo ? `<div class="pr-menu-t">${esc(titulo)}</div>` : ""}${opciones.map(([n], k) => n === "-" ? "<hr>" : `<button role="menuitem" data-k="${k}">${esc(n)}</button>`).join("")}`;
    document.body.appendChild(m);
    const r = (ancla || el).getBoundingClientRect();
    const w = m.offsetWidth;
    const hgt = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
    m.style.top = `${r.bottom + hgt + 8 > innerHeight ? Math.max(8, r.top - hgt - 4) : r.bottom + 4}px`;
    const fuera = (e) => {
      if (!m.contains(e.target)) cerrar2();
    };
    const tecla = (e) => {
      const bs = [...m.querySelectorAll("button")];
      const k = bs.indexOf(document.activeElement);
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cerrar2();
        el.focus({ preventScroll: true });
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        bs[(k + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]?.focus();
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        bs[e.key === "Home" ? 0 : bs.length - 1]?.focus();
      }
    };
    function cerrar2() {
      m.remove();
      document.removeEventListener("pointerdown", fuera, true);
      document.removeEventListener("keydown", tecla, true);
      quitarMenu = null;
    }
    m.addEventListener("click", (e) => {
      const b = e.target.closest("[data-k]");
      if (!b) return;
      cerrar2();
      opciones[+b.dataset.k][1]();
    });
    setTimeout(() => {
      document.addEventListener("pointerdown", fuera, true);
      document.addEventListener("keydown", tecla, true);
      m.querySelector("button")?.focus();
    }, 0);
    quitarMenu = cerrar2;
  }
  let quitarHoja = null;
  function hoja(html, montar) {
    quitarHoja?.();
    const fondo = document.createElement("div");
    fondo.className = "ag-ficha-fondo";
    fondo.innerHTML = `<aside class="ag-ficha ag-app pr-hoja" role="dialog">${html}</aside>`;
    document.body.appendChild(fondo);
    requestAnimationFrame(() => fondo.classList.add("ver"));
    const caja2 = fondo.firstElementChild;
    const tecla = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cerrar2();
      }
    };
    function cerrar2() {
      fondo.classList.remove("ver");
      setTimeout(() => fondo.remove(), 160);
      document.removeEventListener("keydown", tecla, true);
      quitarHoja = null;
      el.focus({ preventScroll: true });
    }
    fondo.addEventListener("pointerdown", (e) => {
      if (e.target === fondo) cerrar2();
    });
    caja2.addEventListener("click", (e) => {
      if (e.target.closest("[data-h=cerrar]")) cerrar2();
    });
    document.addEventListener("keydown", tecla, true);
    quitarHoja = cerrar2;
    montar?.(caja2, cerrar2);
    setTimeout(() => caja2.querySelector("[autofocus]")?.focus(), 60);
    return cerrar2;
  }
  const cabHoja = (titulo, sub) => `<header class="agf-cab"><span class="agf-tipo">${esc(titulo)}</span><span class="grow"></span><button class="agf-ib" data-h="cerrar" aria-label="Cerrar">\u2715</button></header>${sub ? `<p class="pr-hoja-sub">${esc(sub)}</p>` : ""}`;
  const importe = (v) => {
    const n = parseFloat(String(v).trim().replace(",", "."));
    if (!isFinite(n) || n < 0) throw new Error("Escribe un importe, por ejemplo 42,93");
    return n.toFixed(2).replace(".", ",");
  };
  function editor(i, c) {
    const t = tabla();
    const r = t.rows[i];
    const s = procesos_core_default.state(t, i, c);
    const tp = r.kind === "value" ? "valor" : tipoFila(t, i);
    const w = t.cols[c].width;
    const sub = etiquetaCelda(t, i, c);
    if (tp === "ens") {
      const e = procesos_core_default.parseEns(s.text) || procesos_core_default.parseEns(r.code) || { horas: "", tarifa: +aj.procTarifa || 60 };
      let tarifa = +e.tarifa || 60;
      const imp = s.state === "value" && !procesos_core_default.parseEns(s.text) ? s.text : "";
      hoja(`${cabHoja(r.desc || "Importe ense\xF1anzas", sub)}<div class="agf-cuerpo">
        <label class="pr-et">Horas</label><input class="agf-in" data-h="horas" inputmode="decimal" autofocus value="${esc(String(e.horas).replace(".", ","))}">
        <label class="pr-et">Tarifa</label><div class="agr-tipos pr-seg">${[60, 48].map((v) => `<button data-tarifa="${v}" class="${v === tarifa ? "on" : ""}">${v} \u20AC/h</button>`).join("")}</div>
        <p class="pr-res-ens" data-h="res"></p>
        <div class="pr-botones"><button class="agf-b" data-h="prev">Guardar previsi\xF3n</button><button class="agf-b pri" data-h="cerrarImp">Cerrar con el importe</button></div>
        <label class="pr-et">O el importe a mano</label><input class="agf-in" data-h="imp" inputmode="decimal" value="${esc(imp)}">
        <div class="pr-botones"><button class="agf-b" data-h="impGuardar">Guardar importe</button><button class="agf-b" data-h="na">No cobra</button></div></div>`, (caja2, cerrar2) => {
        const horas = () => {
          const n = parseFloat((caja2.querySelector("[data-h=horas]").value || "").trim().replace(",", "."));
          if (!isFinite(n) || n <= 0) throw new Error("Escribe las horas, por ejemplo 2,5");
          return n;
        };
        const res2 = () => {
          try {
            const txt = procesos_core_default.fmtEns(horas(), tarifa, w);
            caja2.querySelector("[data-h=res]").textContent = `${txt} = ${procesos_core_default.calcEns(txt)} \u20AC`;
          } catch {
            caja2.querySelector("[data-h=res]").textContent = "";
          }
        };
        res2();
        caja2.addEventListener("input", res2);
        caja2.addEventListener("click", async (ev) => {
          const b = ev.target.closest("button");
          if (!b) return;
          if (b.dataset.tarifa) {
            tarifa = +b.dataset.tarifa;
            caja2.querySelectorAll("[data-tarifa]").forEach((x) => x.classList.toggle("on", x === b));
            res2();
            return;
          }
          try {
            if (b.dataset.h === "prev") {
              const txt = procesos_core_default.fmtEns(horas(), tarifa, w);
              cerrar2();
              await poner(i, c, txt, `Previsi\xF3n: ${txt}.`);
            } else if (b.dataset.h === "cerrarImp") {
              const txt = procesos_core_default.calcEns(procesos_core_default.fmtEns(horas(), tarifa, w));
              cerrar2();
              await poner(i, c, txt, `Importe: ${txt} \u20AC.`);
            } else if (b.dataset.h === "impGuardar") {
              const v = importe(caja2.querySelector("[data-h=imp]").value);
              cerrar2();
              await poner(i, c, v, `Importe: ${v} \u20AC.`);
            } else if (b.dataset.h === "na") {
              cerrar2();
              await marcar(i, c, "na");
            }
          } catch (err) {
            toast(err.message, null, 4e3);
          }
        });
        caja2.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            caja2.querySelector(ev.target.dataset.h === "imp" ? "[data-h=impGuardar]" : "[data-h=prev]").click();
          }
        });
      });
      return;
    }
    const esImporte = tp === "desp" || tp === "importe";
    hoja(`${cabHoja(r.desc || r.code, sub)}<div class="agf-cuerpo">
      <label class="pr-et">${esImporte ? "Importe" : `Valor (hasta ${w} caracteres)`}</label>
      <input class="agf-in" data-h="val" autofocus ${esImporte ? 'inputmode="decimal"' : `maxlength="${w}"`} value="${esc(s.state === "value" ? s.text : "")}">
      <div class="pr-botones"><button class="agf-b pri" data-h="guardar">Guardar</button>
      ${r.kind === "step" ? `<button class="agf-b" data-h="pending">Pendiente</button><button class="agf-b" data-h="na">${tp === "desp" ? "Sin desplazamiento" : "No aplica"}</button>` : ""}</div></div>`, (caja2, cerrar2) => {
      const guardar = async () => {
        try {
          const raw = caja2.querySelector("[data-h=val]").value;
          const v = esImporte ? importe(raw) : raw.trim();
          if (!v && r.kind === "step") throw new Error("Escribe un valor o marca el paso como pendiente.");
          cerrar2();
          await poner(i, c, v);
        } catch (err) {
          toast(err.message, null, 4e3);
        }
      };
      caja2.addEventListener("click", async (ev) => {
        const h = ev.target.closest("button")?.dataset.h;
        if (h === "guardar") guardar();
        else if (h === "pending" || h === "na") {
          cerrar2();
          await marcar(i, c, h);
        }
      });
      caja2.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          guardar();
        }
      });
    });
  }
  function pasoTodos(i) {
    const t = tabla();
    const r = t.rows[i];
    hoja(`${cabHoja(r.desc || r.code, `${r.code.replace(/^'/, "")} \xB7 en todos ${t.kind === "act" ? "las actividades" : "los centros"}`)}<div class="agf-cuerpo pr-todos"></div>`, (caja2) => {
      const pintarTodos = () => {
        const tt = tabla();
        const tp = tipoFila(tt, i);
        caja2.querySelector(".pr-todos").innerHTML = tt.entities.flatMap((e) => colsDe(e).map((c, k) => ({ e, c, k }))).map(({ e, c, k }) => {
          const s = procesos_core_default.state(tt, i, c);
          if (s.state === "none") return "";
          const cer = cerrada(s, tp);
          return `<button class="pr-paso st-${cer ? "done" : s.state}" data-r="${i}" data-c="${c}"><span class="pr-caja">${cer ? ICO3.check : s.state === "na" ? "\u2013" : ""}</span><span class="pr-txt">${esc(nombreEnt(tt, e))}${k ? ` \xB7 ponente ${k + 1}` : ""}</span>${tp !== "step" ? `<span class="pr-v">${esc(valorVisible(s, tp))}</span>` : ""}</button>`;
        }).join("");
      };
      pintarTodos();
      const quitar3 = ps.on(() => {
        if (caja2.isConnected) pintarTodos();
        else quitar3();
      });
      caja2.addEventListener("click", (ev) => {
        const b = ev.target.closest(".pr-paso");
        if (b) tocar(+b.dataset.r, +b.dataset.c);
      });
    });
  }
  function indice() {
    const out = [];
    for (const t of ps.doc?.tables || []) {
      for (const e of t.entities) out.push({ tipo: t.kind === "act" ? "Actividad" : "Centro", t, e, texto: `${nombreEnt(t, e)} ${detalleEnt(t, e)}`, label: nombreEnt(t, e), det: detalleEnt(t, e) });
      const eb = t.kind === "act" ? procesos_core_default.extraBlockStart(t) : -1;
      if (eb >= 0) {
        const b = bloques(t).find((x) => x.i === eb);
        for (const e of t.entities) colsDe(e).forEach((c) => {
          const n = nombrePonente(t, b, c);
          if (n && !/^ponente/i.test(n)) out.push({ tipo: "Ponente", t, e, texto: n, label: n, det: nombreEnt(t, e) });
        });
      }
      const vistos = /* @__PURE__ */ new Set();
      t.rows.forEach((r, i) => {
        if (r.kind !== "step" || vistos.has(r.code)) return;
        vistos.add(r.code);
        out.push({ tipo: "Paso", t, i, texto: `${r.desc} ${r.code}`, label: r.desc || r.code, det: `${r.code.replace(/^'/, "")} \xB7 ${t.kind === "act" ? "actividades" : "centros"}` });
      });
    }
    return out;
  }
  function buscar() {
    const q = S2.q.trim();
    if (!q) {
      res.hidden = true;
      res.innerHTML = "";
      S2.res = [];
      return;
    }
    S2.res = indice().map((x) => ({ x, p: encaja(q, x.texto) })).filter((y) => y.p > 0).sort((a, b) => b.p - a.p).slice(0, 30).map((y) => y.x);
    S2.act = Math.min(S2.act, Math.max(0, S2.res.length - 1));
    res.hidden = false;
    const cab = $(".pr-cab");
    res.style.top = `${cab.offsetTop + cab.offsetHeight}px`;
    res.innerHTML = S2.res.length ? S2.res.map((x, k) => `<button role="option" class="pr-r${k === S2.act ? " on" : ""}" data-k="${k}"><em>${x.tipo}</em><span>${esc(x.label)}</span><small>${esc(x.det || "")}</small></button>`).join("") : `<p class="ag-nada">Nada coincide con \xAB${esc(q)}\xBB.</p>`;
  }
  function ir(x) {
    limpiarBusca();
    S2.ti = x.t.kind;
    ps.guardarAjustes({ procTabla: S2.ti });
    if (x.tipo === "Paso") {
      pintar();
      const fila = esTabla() ? cuerpo.querySelector(`.pr-tabla td[data-r="${x.i}"]`)?.closest("tr") : null;
      if (fila) destacar([fila.querySelector("th"), ...fila.querySelectorAll("td")], fila);
      else pasoTodos(x.i);
      return;
    }
    elegirEnt(x.t, x.e);
    pintar();
    if (esTabla()) {
      const k = clave(x.t, x.e);
      const ths = [...cuerpo.querySelectorAll(".pr-tabla thead th[data-k]")].filter((h) => h.dataset.k === k);
      const th = (x.tipo === "Ponente" ? ths.find((h) => h.classList.contains("ext")) : null) || ths.find((h) => !h.classList.contains("ext")) || ths[0];
      if (th) {
        const idx = th.cellIndex;
        const celdas = [th, ...[...cuerpo.querySelectorAll(".pr-tabla tbody tr")].map((tr) => tr.cells[idx]).filter((c) => c && c.colSpan <= 1)];
        destacar(celdas, th);
      }
      return;
    }
    cuerpo.scrollTop = 0;
    if (x.tipo === "Ponente") cuerpo.querySelector(".pr-pon")?.scrollIntoView({ block: "start" });
    primeraFila()?.focus({ preventScroll: true });
  }
  function destacar(celdas, ancla) {
    const cs = celdas.filter(Boolean);
    ancla?.scrollIntoView({ block: "center", inline: "center" });
    cs.forEach((c) => c.classList.add("pr-flash"));
    setTimeout(() => cs.forEach((c) => c.classList.remove("pr-flash")), 2200);
  }
  function limpiarBusca() {
    busca.value = "";
    S2.q = "";
    S2.act = 0;
    buscar();
  }
  busca.addEventListener("input", () => {
    S2.q = busca.value;
    S2.act = 0;
    buscar();
  });
  busca.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!S2.res.length) return;
      e.preventDefault();
      S2.act = (S2.act + (e.key === "ArrowDown" ? 1 : -1) + S2.res.length) % S2.res.length;
      res.querySelectorAll(".pr-r").forEach((b, k) => b.classList.toggle("on", k === S2.act));
      res.querySelector(".pr-r.on")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (S2.res[S2.act]) ir(S2.res[S2.act]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (busca.value) limpiarBusca();
      else {
        busca.blur();
        primeraFila()?.focus();
      }
    }
  });
  res.addEventListener("pointerdown", (e) => e.preventDefault());
  el.addEventListener("pointerdown", (e) => {
    if (!res.hidden && !res.contains(e.target) && !e.target.closest(".pr-busca")) res.hidden = true;
  });
  res.addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]");
    if (b) ir(S2.res[+b.dataset.k]);
  });
  busca.addEventListener("blur", () => setTimeout(() => {
    if (!el.contains(document.activeElement) || document.activeElement !== busca) {
      res.hidden = true;
    }
  }, 120));
  busca.addEventListener("focus", () => {
    if (S2.q) buscar();
  });
  const filas = () => [...cuerpo.querySelectorAll(".pr-paso, .pr-tabla td[data-r]")];
  const primeraFila = () => cuerpo.querySelector(".pr-paso.st-pending") || filas()[0];
  const otraEnt = (d) => {
    const t = tabla();
    const e = ent(t);
    const k = t.entities.indexOf(e) + d;
    if (k < 0 || k >= t.entities.length) return;
    elegirEnt(t, t.entities[k]);
    S2.foco = null;
    pintar();
    cuerpo.scrollTop = 0;
    cuerpo.querySelector(".pr-ent.on")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  };
  function menuGeneral(ancla) {
    const t = tabla();
    const e = ent(t);
    const op = [];
    if (e) op.push([`Ver ${t.kind === "act" ? "la actividad" : "el centro"} en la agenda`, () => verEnAgenda(t, e)]);
    op.push(["Agenda y Procesos lado a lado", () => folio.openView("agenda", { split: "right" })]);
    op.push(["Abrir el .md de procesos", () => ps.abrirMd(e ? t.rows[0].line : null)]);
    op.push(["-"]);
    op.push([aj.procCodigo ? "Ocultar el c\xF3digo de cada paso" : "Ense\xF1ar el c\xF3digo de cada paso", async () => {
      await ps.guardarAjustes({ procCodigo: !aj.procCodigo });
      pintar();
    }]);
    op.push([aj.procOcultarNA ? "Al ocultar, ense\xF1ar \xABno aplica\xBB" : "Al ocultar, ocultar tambi\xE9n \xABno aplica\xBB", async () => {
      await ps.guardarAjustes({ procOcultarNA: !aj.procOcultarNA });
      pintar();
    }]);
    op.push(["Elegir otro .md de procesos\u2026", () => elegirArchivo()]);
    op.push(["-"]);
    const que = t.kind === "act" ? "actividad" : "centro";
    op.push([`A\xF1adir ${que}\u2026`, () => nuevaEnt()]);
    if (e) {
      op.push([`Datos de ${nombreEnt(t, e)}\u2026`, () => datosEnt()]);
      op.push([`Mover ${nombreEnt(t, e)}\u2026`, () => moverEnt()]);
      if (t.kind === "act") op.push(["A\xF1adir ponente a esta actividad", () => ps.hacer((doc) => procesos_core_default.addPonente(doc, e.col), "Ponente a\xF1adido.")]);
    }
    op.push(["Reiniciar a\xF1o formativo\u2026", () => reiniciar()]);
    op.push([S2.edit ? "Terminar el modo edici\xF3n" : "Modo edici\xF3n (columnas y filas)", () => {
      S2.edit = !S2.edit;
      S2.sel.clear();
      pintar();
    }]);
    if (e) {
      op.push(["-"]);
      op.push([`Quitar ${nombreEnt(t, e)}\u2026`, () => quitarEnt()]);
    }
    menu(op, ancla);
  }
  function etiquetasAgenda(kind) {
    const ag = ps.agenda;
    const vistas = /* @__PURE__ */ new Set();
    for (const x of ag.doc?.yaml?.data?.proyectos || []) vistas.add(String(x).trim());
    for (const m of (ag.texto || "").matchAll(/#-[^\s|,;]+/g)) vistas.add(m[0]);
    return [...vistas].filter((x) => {
      const p = procesos_core_default.parseTag(x);
      return p && !!p.tipo === (kind === "act") && !procesos_core_default.findByTag(ps.doc, x);
    }).sort((a, b) => a.localeCompare(b, "es"));
  }
  const opcionesSitio = (t, menos) => {
    const yo = menos != null ? t.entities.find((e) => e.col === menos) : null;
    return procesos_core_default.sitios(t).filter((x) => !yo || x.antes !== yo && x.tras !== yo).map((x) => `<option value="${x.at}">${esc(x.antes ? `Antes de ${nombreEnt(t, x.antes)}` : `Al final${x.tras ? `, despu\xE9s de ${nombreEnt(t, x.tras)}` : ""}`)}</option>`).join("");
  };
  function nuevaEnt(previo = null) {
    const t = tabla();
    const act = t.kind === "act";
    const sug = etiquetasAgenda(t.kind);
    const vr = t.rows.filter((r) => r.kind === "value");
    const campos = (act ? vr.slice(2) : vr).map((r, k) => `<label class="pr-et">${esc(r.code)} (opcional)</label><input class="agf-in" data-v="${act ? k + 2 : k}" maxlength="${t.width}">`).join("");
    hoja(`${cabHoja(act ? "A\xF1adir actividad" : "A\xF1adir centro", `Su etiqueta de la agenda, por ejemplo ${act ? "#-ESGUEV\xB7sem\xB7ESCUELA\xB7" : "#-ESGUEV-------------"}`)}<div class="agf-cuerpo">
      <input class="agf-in" data-h="tag" autofocus autocomplete="off" autocapitalize="characters" spellcheck="false" value="#-" list="pr-sug-${t.kind}">
      <datalist id="pr-sug-${t.kind}">${sug.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
      ${sug.length ? `<div class="pr-chips">${sug.slice(0, 12).map((x) => `<button class="agr-c" data-sug="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}
      <p class="pr-hoja-sub" data-h="res"></p>
      ${campos}
      <label class="pr-et">D\xF3nde</label>
      <select class="agf-in" data-h="at"><option value="">En su sitio habitual${act ? " (junto a las de su centro)" : " (al final)"}</option>${opcionesSitio(t).replace(`value="${previo}"`, `value="${previo}" selected`)}</select>
      <div class="pr-botones"><button class="agf-b pri" data-h="crear">A\xF1adir</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja2, cerrar2) => {
      const inp = caja2.querySelector("[data-h=tag]");
      const leer = () => {
        let v = inp.value.trim();
        if (v && !v.startsWith("#")) v = `#-${v}`;
        return v;
      };
      const res2 = () => {
        const p = procesos_core_default.parseTag(leer());
        caja2.querySelector("[data-h=res]").textContent = !p ? "" : act && !p.tipo ? "Falta el tipo y el t\xEDtulo: #-CENTRO\xB7tipo\xB7T\xCDTULO" : !act && p.tipo ? "Esa etiqueta es de una actividad; aqu\xED va la de un centro" : act ? `Centro ${p.centro} \xB7 tipo ${p.tipo} \xB7 t\xEDtulo ${p.titulo}` : `Centro ${p.centro}`;
      };
      inp.addEventListener("input", res2);
      const crear = async () => {
        const at = caja2.querySelector("[data-h=at]").value;
        const vals = {};
        caja2.querySelectorAll("[data-v]").forEach((x2) => {
          vals[x2.dataset.v] = x2.value.trim();
        });
        const tag = leer();
        const ok = await ps.hacer((doc) => {
          if (act) return procesos_core_default.addActivity(doc, { tag, refo: vals[2] || "", at: at === "" ? null : +at });
          const values = vr.map((_, k) => vals[k] || "");
          return procesos_core_default.addCenter(doc, { tag, values, at: at === "" ? null : +at });
        }, act ? "Actividad a\xF1adida." : "Centro a\xF1adido.");
        if (!ok) return;
        cerrar2();
        const tt = tabla();
        const x = tt && tt.entities.find((y) => y.tag && procesos_core_default.parseTag(y.tag) && procesos_core_default.findByTag(ps.doc, tag)?.col === y.col);
        if (x) {
          elegirEnt(tt, x);
          pintar();
        }
      };
      caja2.addEventListener("click", (ev) => {
        const b = ev.target.closest("button");
        if (!b) return;
        if (b.dataset.sug) {
          inp.value = b.dataset.sug;
          res2();
          inp.focus();
        } else if (b.dataset.h === "crear") crear();
        else if (b.dataset.h === "cerrar") cerrar2();
      });
      caja2.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && ev.target.matches("input")) {
          ev.preventDefault();
          crear();
        }
      });
    });
  }
  function datosEnt(col = null) {
    const t = tabla();
    const e = col != null ? t.entities.find((x) => x.col === col) : ent(t);
    if (!e) return;
    const vr = t.rows.map((r, i) => ({ r, i })).filter((x) => x.r.kind === "value");
    hoja(`${cabHoja(nombreEnt(t, e), e.tag)}<div class="agf-cuerpo">
      <label class="pr-et">${t.kind === "act" ? "Centro" : "Nombre del centro"}</label><input class="agf-in" data-h="nombre" maxlength="${t.cols[e.col].width}" value="${esc(e.name)}" autocapitalize="characters" spellcheck="false">
      <p class="pr-hoja-sub">Al cambiar el nombre cambia tambi\xE9n su etiqueta de la agenda; las tareas que ya la usen no se actualizan solas.</p>
      ${vr.map((x) => `<label class="pr-et">${esc(x.r.desc || x.r.code)}</label><input class="agf-in" data-r="${x.i}" maxlength="${t.cols[e.col].width}" value="${esc(procesos_core_default.state(t, x.i, e.col).text)}">`).join("")}
      <div class="pr-botones"><button class="agf-b pri" data-h="guardar">Guardar</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja2, cerrar2) => {
      const guardar = async () => {
        const cambios = [...caja2.querySelectorAll("input[data-r]")].map((x) => ({ i: +x.dataset.r, v: x.value.trim() })).filter((x) => x.v !== procesos_core_default.state(t, x.i, e.col).text);
        const nombre = caja2.querySelector("[data-h=nombre]").value.trim();
        const renombra = nombre !== e.name;
        if (!cambios.length && !renombra) {
          cerrar2();
          return;
        }
        const eraSel = ent(t) === e;
        const ok = await ps.hacer((doc) => {
          let d = doc;
          let out = null;
          if (renombra) {
            out = procesos_core_default.renameEntity(d, tabla().index, e.col, nombre);
            d = procesos_core_default.parse(out.text);
          }
          for (const c of cambios) {
            out = procesos_core_default.setCell(d, tabla().index, c.i, e.col, { text: c.v });
            d = procesos_core_default.parse(out.text);
          }
          return out;
        }, renombra ? "Cambiado." : "Datos guardados.");
        if (!ok) return;
        cerrar2();
        if (renombra && eraSel) {
          const tt = tabla();
          const x = tt?.entities.find((y) => y.col === e.col);
          if (x) {
            elegirEnt(tt, x);
            pintar();
          }
        }
      };
      caja2.addEventListener("click", (ev) => {
        const h = ev.target.closest("button")?.dataset.h;
        if (h === "guardar") guardar();
        else if (h === "cerrar") cerrar2();
      });
      caja2.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          guardar();
        }
      });
    });
  }
  function moverEnt() {
    const t = tabla();
    const e = ent(t);
    hoja(`${cabHoja(`Mover ${nombreEnt(t, e)}`, "Elige d\xF3nde ponerlo. Sus ponentes van con \xE9l.")}<div class="agf-cuerpo pr-todos">
      ${procesos_core_default.sitios(t).filter((x) => x.antes !== e && x.tras !== e).map((x) => `<button class="pr-op" data-at="${x.at}">${esc(x.antes ? `Antes de ${nombreEnt(t, x.antes)}` : `Al final${x.tras ? `, despu\xE9s de ${nombreEnt(t, x.tras)}` : ""}`)}</button>`).join("")}</div>`, (caja2, cerrar2) => {
      caja2.addEventListener("click", async (ev) => {
        const b = ev.target.closest("[data-at]");
        if (!b) return;
        cerrar2();
        await ps.hacer((doc) => procesos_core_default.moveEntity(doc, tabla().index, e.col, +b.dataset.at), "Movido.");
      });
    });
  }
  function quitarEnt(col = null) {
    const t = tabla();
    const e = col != null ? t.entities.find((x) => x.col === col) : ent(t);
    if (!e) return;
    const p = progreso(t, e);
    hoja(`${cabHoja(`Quitar ${nombreEnt(t, e)}`)}<div class="agf-cuerpo">
      <p>Se borra su columna de la tabla${e.extras.length ? ` y la de sus ${plural(e.extras.length, "ponente m\xE1s", "ponentes m\xE1s")}` : ""}. Tiene ${p.hechos} de ${p.total} pasos hechos. Se puede deshacer justo despu\xE9s.</p>
      <div class="pr-botones"><button class="agf-b pel" data-h="si">Quitar</button><button class="agf-b" data-h="cerrar" autofocus>Cancelar</button></div></div>`, (caja2, cerrar2) => {
      caja2.addEventListener("click", async (ev) => {
        const h = ev.target.closest("button")?.dataset.h;
        if (h === "cerrar") cerrar2();
        if (h !== "si") return;
        cerrar2();
        await ps.hacer((doc) => procesos_core_default.removeEntity(doc, tabla().index, e.col), `${nombreEnt(t, e)} quitado.`);
      });
    });
  }
  function grupos(t) {
    const out = [];
    for (const b of bloques(t)) {
      let g = null;
      const abre = (n) => out.push(g = { proc: b.name, sub: n, rows: [] });
      for (const i of b.items) {
        const r = t.rows[i];
        if (r.kind === "sub") abre(r.name || "");
        else {
          if (!g) abre("");
          g.rows.push(i);
        }
      }
    }
    return out.filter((g) => g.rows.length);
  }
  function reiniciar() {
    const t = tabla();
    const gs = grupos(t);
    const filasG = gs.map((g, k) => {
      let n = 0;
      g.rows.forEach((i) => t.cols.forEach((c) => {
        if (c.kind === "data" && procesos_core_default.state(t, i, c.idx).state === "done") n++;
      }));
      const a = t.rows[g.rows[0]];
      const z = t.rows[g.rows[g.rows.length - 1]];
      const nom = `${g.proc || "Pasos"}${g.sub ? ` \u203A ${g.sub}` : ""}`;
      return `<label class="pr-chk${n ? "" : " vacio"}"><input type="checkbox" data-k="${k}"${n ? "" : " disabled"}><span>${esc(nom)}<small>${esc(a.code.replace(/^'/, ""))}${z !== a ? ` \u2026 ${esc(z.code.replace(/^'/, ""))}` : ""} \xB7 ${plural(n, "hecho", "hechos")}</small></span></label>`;
    }).join("");
    hoja(`${cabHoja("Reiniciar a\xF1o formativo", `Vuelve a pendiente los pasos hechos de los bloques que elijas, en todas las columnas de ${t.kind === "act" ? "Actividades" : "Centros"}. Respeta \xABno aplica\xBB y los importes.`)}<div class="agf-cuerpo">${filasG}
      <div class="pr-botones"><button class="agf-b pri" data-h="si">Desmarcar lo elegido</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja2, cerrar2) => {
      caja2.addEventListener("click", async (ev) => {
        const h = ev.target.closest("button")?.dataset.h;
        if (h === "cerrar") cerrar2();
        if (h !== "si") return;
        const filasR = [...caja2.querySelectorAll("input[data-k]:checked")].flatMap((x) => gs[+x.dataset.k].rows);
        if (!filasR.length) {
          toast("Elige al menos un bloque.", null, 3e3);
          return;
        }
        cerrar2();
        await ps.hacer((doc) => procesos_core_default.resetRows(doc, tabla().index, filasR), "Pasos desmarcados.");
      });
    });
  }
  function menuFila(i, ancla) {
    const t = tabla();
    const r = t.rows[i];
    const nombre = r.kind === "step" ? r.desc || r.code : r.name || (r.kind === "sub" ? "subproceso" : "proceso");
    menu([
      ["Cambiar el nombre o el c\xF3digo\u2026", () => editarFila(i)],
      ["-"],
      ["A\xF1adir un paso debajo\u2026", () => nuevaFila(i, "step")],
      ["A\xF1adir un subproceso debajo\u2026", () => nuevaFila(i, "sub")],
      ["A\xF1adir un proceso debajo\u2026", () => nuevaFila(i, "process")],
      ["-"],
      [`Quitar esta fila (${r.kind === "step" ? "paso" : r.kind === "sub" ? "subproceso" : "proceso"})\u2026`, () => quitarFila(i)]
    ], ancla, nombre);
  }
  function nuevaFila(i, kind) {
    const t = tabla();
    const paso = kind === "step";
    hoja(`${cabHoja(paso ? "Paso nuevo" : kind === "sub" ? "Subproceso nuevo" : "Proceso nuevo", `Debajo de \xAB${t.rows[i].desc || t.rows[i].name || t.rows[i].code}\xBB`)}<div class="agf-cuerpo">
      ${paso ? `<label class="pr-et">C\xF3digo (hasta ${t.width} caracteres; con ' delante si depende de otros)</label><input class="agf-in" data-h="code" autofocus maxlength="${t.width}" autocapitalize="characters" spellcheck="false">
      <label class="pr-et">Descripci\xF3n</label><input class="agf-in" data-h="desc">` : `<label class="pr-et">Nombre${kind === "sub" ? " (opcional)" : ""}</label><input class="agf-in" data-h="name" autofocus>`}
      <div class="pr-botones"><button class="agf-b pri" data-h="si">A\xF1adir</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja2, cerrar2) => {
      const crear = async () => {
        const v = (k) => caja2.querySelector(`[data-h=${k}]`)?.value || "";
        const ok = await ps.hacer((doc) => paso ? procesos_core_default.addStep(doc, tabla().index, i, { code: v("code").trim(), desc: v("desc") }) : procesos_core_default.addSeparator(doc, tabla().index, i, kind, v("name")), "Fila a\xF1adida.");
        if (ok) cerrar2();
      };
      caja2.addEventListener("click", (ev) => {
        const h = ev.target.closest("button")?.dataset.h;
        if (h === "si") crear();
        else if (h === "cerrar") cerrar2();
      });
      caja2.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          crear();
        }
      });
    });
  }
  function editarFila(i) {
    const t = tabla();
    const r = t.rows[i];
    const paso = r.kind === "step";
    hoja(`${cabHoja(paso ? "Cambiar el paso" : r.kind === "sub" ? "Cambiar el subproceso" : "Cambiar el proceso", paso ? "Si cambias el c\xF3digo, se cambia tambi\xE9n en la leyenda y en las casillas pendientes." : "")}<div class="agf-cuerpo">
      ${paso ? `<label class="pr-et">C\xF3digo (hasta ${t.width} caracteres)</label><input class="agf-in" data-h="code" autofocus maxlength="${t.width}" autocapitalize="characters" spellcheck="false" value="${esc(r.code)}">
      <label class="pr-et">Descripci\xF3n</label><input class="agf-in" data-h="desc" value="${esc(r.desc || "")}">` : `<label class="pr-et">Nombre</label><input class="agf-in" data-h="name" autofocus value="${esc(r.name || "")}">`}
      <div class="pr-botones"><button class="agf-b pri" data-h="si">Guardar</button><button class="agf-b" data-h="cerrar">Cancelar</button></div></div>`, (caja2, cerrar2) => {
      const guardar = async () => {
        const v = (k) => caja2.querySelector(`[data-h=${k}]`)?.value || "";
        const ok = await ps.hacer((doc) => procesos_core_default.editRow(doc, tabla().index, i, paso ? { code: v("code").trim(), desc: v("desc") } : { name: v("name") }), "Cambiado.");
        if (ok) cerrar2();
      };
      caja2.addEventListener("click", (ev) => {
        const h = ev.target.closest("button")?.dataset.h;
        if (h === "si") guardar();
        else if (h === "cerrar") cerrar2();
      });
      caja2.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          guardar();
        }
      });
    });
  }
  function quitarFila(i) {
    const t = tabla();
    const r = t.rows[i];
    let hechos = 0;
    if (r.kind === "step") t.cols.forEach((c) => {
      if (c.kind === "data" && procesos_core_default.state(t, i, c.idx).state === "done") hechos++;
    });
    hoja(`${cabHoja("Quitar fila", r.desc || r.name || r.code)}<div class="agf-cuerpo">
      <p>Se borra la fila entera del .md${r.kind === "step" ? `, en todas las columnas (${plural(hechos, "celda hecha", "celdas hechas")})` : ""}. Se puede deshacer justo despu\xE9s.</p>
      <div class="pr-botones"><button class="agf-b pel" data-h="si">Quitar</button><button class="agf-b" data-h="cerrar" autofocus>Cancelar</button></div></div>`, (caja2, cerrar2) => {
      caja2.addEventListener("click", async (ev) => {
        const h = ev.target.closest("button")?.dataset.h;
        if (h === "cerrar") cerrar2();
        if (h !== "si") return;
        cerrar2();
        await ps.hacer((doc) => procesos_core_default.removeRow(doc, tabla().index, i), "Fila quitada.");
      });
    });
  }
  function verEnAgenda(t, e) {
    const tag = e.tag || procesos_core_default.tagOf(t.kind, e);
    folio.openView("agenda", { split: "right" });
    ps.agenda.filtrar?.(tag.replace(/[-·]+$/, ""));
  }
  async function elegirArchivo() {
    const mds = folio.vault.files().filter((f2) => /\.md$/i.test(f2));
    const f = await folio.ui.suggest(mds, { placeholder: "El .md de procesos\u2026" });
    if (!f) return;
    await ps.guardarAjustes({ procArchivo: f });
    await ps.elegirArchivo();
  }
  const sitioDe = (t, e) => procesos_core_default.sitios(t).findIndex((x) => x.antes === e);
  async function moverCol(col, dir) {
    const t = tabla();
    const e = t.entities.find((x) => x.col === col);
    const ss = procesos_core_default.sitios(t);
    const k = sitioDe(t, e);
    if (!e || k < 0) return;
    const a = ss[k + dir * (dir < 0 ? 1 : 1)];
    if (dir < 0) {
      if (k === 0) {
        toast("Ya est\xE1 la primera.");
        return;
      }
      await ps.hacer((doc) => procesos_core_default.moveEntity(doc, tabla().index, col, ss[k - 1].at), "Columna movida.");
    } else if (a && a.antes) await ps.hacer((doc) => procesos_core_default.moveEntity(doc, tabla().index, a.antes.col, col), "Columna movida.");
    else if (ss[k + 2]) await ps.hacer((doc) => procesos_core_default.moveEntity(doc, tabla().index, col, ss[k + 2].at), "Columna movida.");
    else toast("Ya est\xE1 la \xFAltima.");
    S2.foco = null;
  }
  async function accionEdicion(b, t) {
    const a = b.dataset.a;
    const tt = tabla();
    const col = b.closest("[data-col]") ? +b.closest("[data-col]").dataset.col : null;
    const fila = b.dataset.fila != null ? +b.dataset.fila : null;
    if (a === "colIzq") await moverCol(col, -1);
    else if (a === "colDer") await moverCol(col, 1);
    else if (a === "colNuevaIzq") nuevaEnt(col);
    else if (a === "colNuevaDer") {
      const e = tt.entities.find((x) => x.col === col);
      const sig = procesos_core_default.sitios(tt)[sitioDe(tt, e) + 1];
      nuevaEnt(sig ? sig.at : null);
    } else if (a === "colNueva") nuevaEnt();
    else if (a === "colEditar") datosEnt(col);
    else if (a === "colQuitar") quitarEnt(col);
    else if (a === "colPonente") await ps.hacer((doc) => procesos_core_default.addPonente(doc, col), "Ponente a\xF1adido.");
    else if (a === "colSep") {
      const e = tt.entities.find((x) => x.col === col);
      if (e) await ps.hacer((doc) => procesos_core_default.addGap(doc, tabla().index, Math.max(e.col, ...e.extras) + 1), "Separaci\xF3n a\xF1adida.");
    } else if (a === "sepQuitar") await ps.hacer((doc) => procesos_core_default.removeGap(doc, tabla().index, +b.dataset.gap), "Separaci\xF3n quitada.");
    else if (a === "quitarPonente") {
      const c = +b.dataset.col;
      if (await folio.ui.confirm("\xBFQuitar este ponente? Se borra su columna de la tabla.", { aceptar: "Quitar", peligro: true })) await ps.hacer((doc) => procesos_core_default.removePonente(doc, c), "Ponente quitado.");
    } else if (a === "filaArr") await ps.hacer((doc) => procesos_core_default.moverFila(doc, tabla().index, fila, -1), "Fila movida.");
    else if (a === "filaAbj") await ps.hacer((doc) => procesos_core_default.moverFila(doc, tabla().index, fila, 1), "Fila movida.");
    else if (a === "filaNueva") menuFila(fila, b);
    else if (a === "filaEditar") editarFila(fila);
    else if (a === "filaQuitar") quitarFila(fila);
    else if (a === "finFilas") {
      S2.edit = false;
      pintar();
    }
  }
  const entDeCol = (t, ci) => t.entities.find((e) => e.col === ci || e.extras.includes(ci));
  const limpiarDrop = () => cuerpo.querySelectorAll(".pr-drop-antes, .pr-drop-despues").forEach((x) => x.classList.remove("pr-drop-antes", "pr-drop-despues"));
  cuerpo.addEventListener("dragstart", (e) => {
    const asa = e.target.closest?.(".pr-asa[draggable]");
    if (!asa || !S2.edit) return;
    const col = asa.closest("[data-col]");
    S2.arr = asa.dataset.asa === "col" ? { tipo: "col", id: +col.dataset.col } : { tipo: "fila", id: +asa.dataset.fila };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", "x");
  });
  cuerpo.addEventListener("dragend", () => {
    S2.arr = null;
    limpiarDrop();
  });
  cuerpo.addEventListener("dragover", (e) => {
    if (!S2.arr) return;
    const x = S2.arr.tipo === "col" ? e.target.closest("thead th[data-ci]") : e.target.closest("tbody tr[data-ri]");
    if (!x) return;
    e.preventDefault();
    limpiarDrop();
    const r = x.getBoundingClientRect();
    const antes = S2.arr.tipo === "col" ? e.clientX < r.left + r.width / 2 : e.clientY < r.top + r.height / 2;
    x.classList.add(antes ? "pr-drop-antes" : "pr-drop-despues");
  });
  cuerpo.addEventListener("drop", async (e) => {
    if (!S2.arr) return;
    const arr = S2.arr;
    const x = arr.tipo === "col" ? e.target.closest("thead th[data-ci]") : e.target.closest("tbody tr[data-ri]");
    if (!x) return;
    e.preventDefault();
    const antes = x.classList.contains("pr-drop-antes");
    limpiarDrop();
    S2.arr = null;
    const t = tabla();
    if (arr.tipo === "col") {
      const dest = entDeCol(t, +x.dataset.ci);
      const orig = t.entities.find((y) => y.col === arr.id);
      if (!dest || !orig || dest === orig) return;
      const ss = procesos_core_default.sitios(t);
      if (antes) await ps.hacer((doc) => procesos_core_default.moveEntity(doc, tabla().index, orig.col, dest.col), "Columna movida.");
      else {
        const sig = ss[sitioDe(t, dest) + 1];
        if (!sig) {
          toast("Ah\xED al final no se puede soltar; mueve la otra columna hacia la izquierda.");
          return;
        }
        await ps.hacer((doc) => procesos_core_default.moveEntity(doc, tabla().index, orig.col, sig.at), "Columna movida.");
      }
    } else {
      const i2 = +x.dataset.ri;
      const orig = t.rows[arr.id];
      if (!orig || i2 === arr.id) return;
      const destino = antes ? i2 : t.rows[i2].kind !== "step" && orig.kind === "process" ? procesos_core_default.blockEnd(t, i2) : i2 + 1;
      await ps.hacer((doc) => procesos_core_default.moveRows(doc, tabla().index, arr.id, destino), "Fila movida.");
    }
  });
  const clv = (r, c) => `${r},${c}`;
  const esPaso = (td) => td && td.dataset.r != null && !td.classList.contains("v") && /\bst-(pending|done|na)\b/.test(td.className);
  function grid() {
    const rows = [];
    cuerpo.querySelectorAll(".pr-tabla tbody tr[data-ri]").forEach((tr) => {
      const m = /* @__PURE__ */ new Map();
      tr.querySelectorAll("td[data-r]").forEach((td) => m.set(+td.dataset.c, td));
      if (m.size) rows.push({ r: +tr.dataset.ri, m });
    });
    const cs = [...new Set(rows.flatMap((x) => [...x.m.keys()]))].sort((a, b) => a - b);
    return { rows, cs };
  }
  function pintarSel() {
    cuerpo.querySelectorAll("td.sel-cel").forEach((x) => {
      x.classList.remove("sel-cel");
      x.removeAttribute("aria-selected");
    });
    const ok = /* @__PURE__ */ new Set();
    for (const k of S2.sel) {
      const [r, c] = k.split(",");
      const td = cuerpo.querySelector(`td[data-r="${r}"][data-c="${c}"]`);
      if (esPaso(td)) {
        td.classList.add("sel-cel");
        td.setAttribute("aria-selected", "true");
        ok.add(k);
      }
    }
    S2.sel = ok;
    selbar.hidden = !ok.size;
    selbar.querySelector(".pr-sel-n").textContent = plural(ok.size, "casilla elegida", "casillas elegidas");
  }
  function rect(a, b) {
    const { rows, cs } = grid();
    const ra = rows.findIndex((x) => x.r === a.r), rb = rows.findIndex((x) => x.r === b.r);
    const ca = cs.indexOf(a.c), cb = cs.indexOf(b.c);
    if (ra < 0 || rb < 0 || ca < 0 || cb < 0) return;
    S2.sel = /* @__PURE__ */ new Set();
    for (let i = Math.min(ra, rb); i <= Math.max(ra, rb); i++) for (let j = Math.min(ca, cb); j <= Math.max(ca, cb); j++) {
      const td = rows[i].m.get(cs[j]);
      if (esPaso(td)) S2.sel.add(clv(rows[i].r, cs[j]));
    }
    pintarSel();
  }
  const ponerFoco = (td) => {
    if (!td) return;
    td.focus({ preventScroll: true });
    td.scrollIntoView({ block: "nearest", inline: "nearest" });
    S2.foco = { r: +td.dataset.r, c: +td.dataset.c };
  };
  const tdActual = () => document.activeElement?.closest?.("td[data-r][data-c]");
  function selColumna(ci, suma) {
    if (!suma) S2.sel = /* @__PURE__ */ new Set();
    cuerpo.querySelectorAll(`.pr-tabla td[data-c="${ci}"]`).forEach((td) => {
      if (esPaso(td)) S2.sel.add(clv(td.dataset.r, ci));
    });
    pintarSel();
  }
  function selFilaTh(tr, suma) {
    const t = tabla();
    const i = +tr.dataset.ri;
    const hasta = t.rows[i].kind === "step" || t.rows[i].kind === "value" ? i + 1 : procesos_core_default.blockEnd(t, i);
    if (!suma) S2.sel = /* @__PURE__ */ new Set();
    cuerpo.querySelectorAll(".pr-tabla tbody tr[data-ri]").forEach((x) => {
      const n = +x.dataset.ri;
      if (n >= i && n < hasta) x.querySelectorAll("td[data-r]").forEach((td) => {
        if (esPaso(td)) S2.sel.add(clv(td.dataset.r, td.dataset.c));
      });
    });
    pintarSel();
  }
  function selTodo() {
    S2.sel = /* @__PURE__ */ new Set();
    cuerpo.querySelectorAll(".pr-tabla td[data-r]").forEach((td) => {
      if (esPaso(td)) S2.sel.add(clv(td.dataset.r, td.dataset.c));
    });
    pintarSel();
  }
  const estadoDe = (k) => {
    const [r, c] = k.split(",").map(Number);
    return procesos_core_default.state(tabla(), r, c).state;
  };
  async function aplicarSel(st) {
    if (!S2.sel.size) return;
    const lista = [...S2.sel];
    const ref = tdActual() && S2.sel.has(clv(tdActual().dataset.r, tdActual().dataset.c)) ? clv(tdActual().dataset.r, tdActual().dataset.c) : lista[0];
    const nuevo = st || SIGUIENTE[estadoDe(ref)] || "done";
    const cambios = lista.map((k) => {
      const [r, c] = k.split(",").map(Number);
      return { r, c, state: nuevo };
    });
    const n = cambios.length;
    await ps.hacer((doc) => procesos_core_default.setCells(doc, tabla().index, cambios), `${plural(n, "casilla", "casillas")} \xB7 ${nuevo === "done" ? "hecho" : nuevo === "na" ? "no aplica" : "pendiente"}.`);
  }
  const accionSel = (a) => {
    if (a === "selNada") {
      S2.sel = /* @__PURE__ */ new Set();
      pintarSel();
      return;
    }
    aplicarSel(a === "selDone" ? "done" : a === "selPending" ? "pending" : a === "selNa" ? "na" : null);
  };
  function clicCelda(e, td) {
    if (S2.arrastrado) return;
    const r = +td.dataset.r, c = +td.dataset.c;
    if (td.classList.contains("v")) {
      S2.sel = /* @__PURE__ */ new Set();
      pintarSel();
      tocar(r, c);
      return;
    }
    S2.foco = { r, c };
    if (e.shiftKey && S2.ancla) {
      rect(S2.ancla, { r, c });
      return;
    }
    if (e.ctrlKey || e.metaKey || S2.sel.size && e.pointerType === "touch" || S2.sel.size && S2.tactil) {
      const k = clv(r, c);
      if (S2.sel.has(k)) S2.sel.delete(k);
      else S2.sel.add(k);
      S2.ancla = { r, c };
      pintarSel();
      return;
    }
    S2.ancla = { r, c };
    if (S2.sel.size) {
      S2.sel = /* @__PURE__ */ new Set();
      pintarSel();
    }
    tocar(r, c);
  }
  let pulsa = null;
  cuerpo.addEventListener("pointerdown", (e) => {
    const td = e.target.closest("td[data-r][data-c]");
    if (!td || !esTabla() || e.button !== 0 || td.classList.contains("v")) return;
    S2.tactil = e.pointerType === "touch";
    pulsa = { r: +td.dataset.r, c: +td.dataset.c, x: e.clientX, y: e.clientY, mov: false, td };
    if (S2.tactil) pulsa.timer = setTimeout(() => {
      if (!pulsa || pulsa.mov) return;
      S2.sel.add(clv(pulsa.r, pulsa.c));
      S2.ancla = { r: pulsa.r, c: pulsa.c };
      S2.arrastrado = true;
      pintarSel();
      navigator.vibrate?.(15);
    }, 450);
  });
  cuerpo.addEventListener("pointermove", (e) => {
    if (!pulsa) return;
    if (Math.hypot(e.clientX - pulsa.x, e.clientY - pulsa.y) > 8) {
      pulsa.mov = true;
      clearTimeout(pulsa.timer);
    }
    if (S2.tactil || !pulsa.mov || e.buttons !== 1) return;
    const td = document.elementFromPoint(e.clientX, e.clientY)?.closest("td[data-r][data-c]");
    if (!td || td.classList.contains("v")) return;
    S2.ancla = { r: pulsa.r, c: pulsa.c };
    rect(S2.ancla, { r: +td.dataset.r, c: +td.dataset.c });
    S2.arrastrado = true;
  });
  const sueltaPuntero = () => {
    if (!pulsa) return;
    clearTimeout(pulsa.timer);
    pulsa = null;
    if (S2.arrastrado) setTimeout(() => {
      S2.arrastrado = false;
    }, 0);
  };
  cuerpo.addEventListener("pointerup", sueltaPuntero);
  cuerpo.addEventListener("pointercancel", sueltaPuntero);
  el.addEventListener("click", async (e) => {
    const t = e.target;
    const ln = t.closest(".pr-aviso [data-ln]");
    if (ln) {
      ps.abrirMd(+ln.dataset.ln);
      return;
    }
    const ac = t.closest(".pr-b[data-a], .pr-nueva[data-a]");
    if (ac && S2.edit) {
      await accionEdicion(ac, t);
      return;
    }
    const tb = t.closest("[data-t]");
    if (tb) {
      S2.ti = tb.dataset.t;
      S2.foco = null;
      ps.guardarAjustes({ procTabla: S2.ti });
      pintar();
      cuerpo.scrollTop = 0;
      return;
    }
    const cab = t.closest(".pr-tabla thead th[data-ci]");
    if (cab && !S2.edit && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      selColumna(+cab.dataset.ci, e.ctrlKey || e.metaKey);
      return;
    }
    const filaTh = t.closest(".pr-tabla tbody th");
    if (filaTh && !S2.edit) {
      selFilaTh(filaTh.closest("tr"), e.ctrlKey || e.metaKey || e.shiftKey);
      return;
    }
    const entB = !S2.edit && t.closest(".pr-ent, .pr-tabla th[data-k]");
    if (entB && entB.dataset.k) {
      const tt = tabla();
      const x = tt.entities.find((y) => clave(tt, y) === entB.dataset.k);
      if (x) {
        elegirEnt(tt, x);
        if (entB.matches("th")) {
          await ps.guardarAjustes({ procVista: "lista" });
        }
        pintar();
        cuerpo.scrollTop = 0;
      }
      return;
    }
    const ed = S2.edit && !esTabla() && t.closest("[data-fila], .pr-paso[data-r]");
    if (ed) {
      menuFila(+(ed.dataset.fila ?? ed.dataset.r), ed);
      return;
    }
    const a = t.closest("[data-a]")?.dataset.a;
    if (a === "finFilas") {
      S2.edit = false;
      pintar();
      return;
    }
    if (a === "editar") {
      S2.edit = !S2.edit;
      S2.sel.clear();
      pintar();
      return;
    }
    if (a && a.startsWith("sel")) {
      accionSel(a);
      return;
    }
    if (a === "masPonente") {
      const tt = tabla();
      await ps.hacer((doc) => procesos_core_default.addPonente(doc, ent(tt).col), "Ponente a\xF1adido.");
      return;
    }
    if (a === "quitarPonente") {
      const col = +t.closest("[data-col]").dataset.col;
      if (await folio.ui.confirm("\xBFQuitar este ponente? Se borra su columna de la tabla.", { aceptar: "Quitar", peligro: true })) await ps.hacer((doc) => procesos_core_default.removePonente(doc, col), "Ponente quitado.");
      return;
    }
    const fila = t.closest("[data-r][data-c]");
    if (a === "mas" && fila) {
      menuPaso(+fila.dataset.r, +fila.dataset.c, t.closest("[data-a]"));
      return;
    }
    if (fila && fila.matches("td") && esTabla()) {
      clicCelda(e, fila);
      return;
    }
    if (fila) {
      tocar(+fila.dataset.r, +fila.dataset.c);
      return;
    }
    if (a === "ocultar") {
      await ps.guardarAjustes({ procOcultar: !aj.procOcultar });
      pintar();
      return;
    }
    if (a === "lista" || a === "tabla") {
      await ps.guardarAjustes({ procVista: a });
      pintar();
      return;
    }
    if (a === "menu") {
      menuGeneral(t.closest("[data-a]"));
      return;
    }
    if (a === "ant" || a === "sig") {
      otraEnt(a === "ant" ? -1 : 1);
      return;
    }
    if (a === "tareas") {
      const tt = tabla();
      verEnAgenda(tt, ent(tt));
      return;
    }
    if (a === "elegir") {
      elegirArchivo();
    }
  });
  el.addEventListener("contextmenu", (e) => {
    const fila = e.target.closest("[data-r][data-c]");
    if (!fila) return;
    e.preventDefault();
    menuPaso(+fila.dataset.r, +fila.dataset.c, fila);
  });
  el.addEventListener("keydown", (e) => {
    if (e.target === busca || e.target.closest("input, textarea, select")) return;
    const tab = esTabla();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "a" && tab && !e.target.closest(".pr-res")) {
      e.preventDefault();
      selTodo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === "/") {
      e.preventDefault();
      busca.focus();
      busca.select();
      return;
    }
    if (k === "e") {
      e.preventDefault();
      S2.edit = !S2.edit;
      S2.sel = /* @__PURE__ */ new Set();
      pintar();
      return;
    }
    if (k === "h") {
      e.preventDefault();
      ps.guardarAjustes({ procOcultar: !aj.procOcultar }).then(pintar);
      return;
    }
    const act = document.activeElement?.closest?.("[data-r][data-c]");
    const estado = k === "d" ? "done" : k === "p" ? "pending" : k === "n" ? "na" : null;
    if (estado) {
      if (tab && S2.sel.size) {
        e.preventDefault();
        aplicarSel(estado);
      } else if (act && esPaso(act) || act?.classList.contains("pr-paso")) {
        e.preventDefault();
        marcar(+act.dataset.r, +act.dataset.c, estado);
      }
      return;
    }
    if (k === "Escape" && S2.sel.size) {
      e.preventDefault();
      S2.sel = /* @__PURE__ */ new Set();
      pintarSel();
      return;
    }
    if ((k === "m" || k === "ContextMenu") && act) {
      e.preventDefault();
      menuPaso(+act.dataset.r, +act.dataset.c, act);
      return;
    }
    if (tab) {
      const { rows, cs } = grid();
      if (!rows.length) return;
      const nav = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "j", "k", "Home", "End", "PageDown", "PageUp"].includes(k);
      if (nav) {
        e.preventDefault();
        const td0 = tdActual();
        let ri = td0 ? rows.findIndex((x) => x.r === +td0.dataset.r) : -1;
        let ci = td0 ? cs.indexOf(+td0.dataset.c) : -1;
        if (ri < 0 || ci < 0) {
          const f = S2.foco ? rows.findIndex((x) => x.r === S2.foco.r) : -1;
          const ini = f >= 0 ? f : rows.findIndex((x) => [...x.m.values()].some((td2) => td2.classList.contains("st-pending")));
          ri = ini >= 0 ? ini : 0;
          const cc = S2.foco ? cs.indexOf(S2.foco.c) : -1;
          ci = cc >= 0 && rows[ri].m.has(cs[cc]) ? cc : Math.max(0, cs.findIndex((c) => rows[ri].m.has(c)));
        } else {
          const vert = (d) => {
            let n = ri + d;
            while (n >= 0 && n < rows.length && !rows[n].m.has(cs[ci])) n += d;
            if (n >= 0 && n < rows.length) ri = n;
          };
          const horiz = (d) => {
            let n = ci + d;
            while (n >= 0 && n < cs.length && !rows[ri].m.has(cs[n])) n += d;
            if (n >= 0 && n < cs.length) ci = n;
          };
          if (k === "ArrowDown" || k === "j") vert(1);
          else if (k === "ArrowUp" || k === "k") vert(-1);
          else if (k === "ArrowLeft") horiz(-1);
          else if (k === "ArrowRight") horiz(1);
          else if (k === "PageDown") for (let q = 0; q < 10; q++) vert(1);
          else if (k === "PageUp") for (let q = 0; q < 10; q++) vert(-1);
          else if (k === "Home") {
            ci = cs.findIndex((c) => rows[ri].m.has(c));
          } else if (k === "End") {
            for (let n = cs.length - 1; n >= 0; n--) if (rows[ri].m.has(cs[n])) {
              ci = n;
              break;
            }
          }
        }
        const td = rows[ri].m.get(cs[ci]);
        if (!td) return;
        const pos = { r: +td.dataset.r, c: +td.dataset.c };
        if (e.shiftKey) {
          if (!S2.ancla) S2.ancla = td0 ? { r: +td0.dataset.r, c: +td0.dataset.c } : pos;
          ponerFoco(td);
          rect(S2.ancla, pos);
        } else {
          S2.ancla = pos;
          if (S2.sel.size) {
            S2.sel = /* @__PURE__ */ new Set();
            pintarSel();
          }
          ponerFoco(td);
        }
        return;
      }
      if ((k === " " || k === "Enter") && (S2.sel.size || act)) {
        e.preventDefault();
        if (S2.sel.size) aplicarSel(null);
        else tocar(+act.dataset.r, +act.dataset.c);
      }
      return;
    }
    const fs = filas();
    const kk = act ? fs.indexOf(act) : -1;
    const foco = (n) => {
      const f = fs[Math.max(0, Math.min(fs.length - 1, n))];
      if (f) {
        f.tabIndex = -1;
        f.focus();
        f.scrollIntoView({ block: "nearest" });
        S2.foco = { r: +f.dataset.r, c: +f.dataset.c };
      }
    };
    if (k === "ArrowDown" || k === "j") {
      e.preventDefault();
      foco(kk + 1);
    } else if (k === "ArrowUp" || k === "k") {
      e.preventDefault();
      foco(kk < 0 ? 0 : kk - 1);
    } else if ((k === " " || k === "Enter") && act) {
      e.preventDefault();
      tocar(+act.dataset.r, +act.dataset.c);
    } else if (k === "ArrowLeft" || k === "ArrowRight") {
      e.preventDefault();
      otraEnt(k === "ArrowLeft" ? -1 : 1);
    }
  });
  const quitar2 = ps.on(pintar);
  const ro = new ResizeObserver(() => {
    if (aj.procVista === "auto") {
      const ahora = esTabla();
      if (ahora !== cuerpo.classList.contains("pr-modo-tabla")) pintar();
    }
  });
  ro.observe(el);
  pintar();
  if (aj.procBuscadorFoco && !matchMedia("(pointer: coarse)").matches) setTimeout(() => busca.focus({ preventScroll: true }), 60);
  return () => {
    quitar2();
    ro.disconnect();
    quitarMenu?.();
    quitarHoja?.();
  };
}

// src/cuentas.js
function montarCuentas(store, folio) {
  if (!folio.countdowns) return () => {
  };
  const abrir = (ln) => () => {
    const it = store.doc?.items.find((i) => i.ln === ln);
    if (!it) {
      folio.notice("Esa tarea ya no est\xE1 en la agenda.");
      return;
    }
    folio.openView("agenda");
    setTimeout(() => abrirFicha(store, folio, it.id), 60);
  };
  let ultimo = "";
  const enviar = () => {
    const l = cuentasAtras(store.doc);
    const f = JSON.stringify(l);
    if (f === ultimo) return;
    ultimo = f;
    folio.countdowns.set(l.map((c) => ({ ...c, open: abrir(c.ln) })));
  };
  enviar();
  const quitar2 = store.on(enviar);
  return () => {
    quitar2();
    folio.countdowns.clear();
  };
}

// src/personas.js
function montarPersonas(store, folio) {
  let quitarPerfil = () => {
  };
  if (folio.profile?.persons) {
    const tomar = () => {
      setPersonasPerfil(folio.profile.persons().map((p) => p.name));
    };
    tomar();
    quitarPerfil = folio.profile.onChange(tomar);
  }
  if (!folio.completions?.persons) return () => {
    quitarPerfil();
    setPersonasPerfil([]);
  };
  let ultimo = "";
  const enviar = () => {
    const l = store.doc ? personasDe(store.doc, { soloAgenda: true }) : [];
    const f = JSON.stringify(l);
    if (f === ultimo) return;
    ultimo = f;
    folio.completions.persons.set(l.map((name) => ({ name, detail: "Agenda" })));
  };
  enviar();
  const quitar2 = store.on(enviar);
  return () => {
    quitar2();
    quitarPerfil();
    setPersonasPerfil([]);
    folio.completions.persons.clear();
  };
}

// src/main.js
var ICONO_CAL = '<rect x="3" y="5" width="18" height="16" rx="2.5"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/><path d="M8 14h3v3H8z"/>';
var ICONO_PROC = '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9l1.5 1.5L11 8M7 15l1.5 1.5L11 14M14 9.5h4M14 15.5h4"/>';
var ICONO_LADO = '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/>';
var ICONO_MAS = '<rect x="3" y="5" width="18" height="16" rx="2.5"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="13" x2="12" y2="19"/><line x1="9" y1="16" x2="15" y2="16"/>';
function anadirRapido(store) {
  if (!store.doc) {
    store.folio.notice("No encuentro el .md de la agenda: \xE1brela y el\xEDgelo.");
    return;
  }
  const fondo = document.createElement("div");
  fondo.className = "ag-modal-fondo";
  fondo.innerHTML = '<div class="ag-modal ag-app"><div class="ag-modal-t">A\xF1adir a la agenda</div><div class="ag-modal-r"></div><div class="ag-modal-a">Intro a\xF1ade \xB7 Esc cierra \xB7 # proyecto \xB7 @ persona \xB7 \xABma\xF1ana 17:00\xBB \xB7 \xABA > subtarea\xBB</div></div>';
  document.body.appendChild(fondo);
  const cerrar2 = () => fondo.remove();
  const r = montarRapido(fondo.querySelector(".ag-modal-r"), store, { alAnadir: cerrar2 });
  fondo.addEventListener("pointerdown", (e) => {
    if (e.target === fondo) cerrar2();
  });
  r.input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !r.input.value && !r.input.dataset.sugiriendo) cerrar2();
  });
  setTimeout(() => r.foco(), 20);
}
var main_default = {
  async onload(folio) {
    const estilo = document.createElement("style");
    estilo.textContent = `${CSS2}
.ag-modal-fondo { position: fixed; inset: 0; z-index: 1400; background: rgba(0,0,0,.3); display: flex; justify-content: center; align-items: flex-start; padding-top: 14vh; }
.ag-modal { width: min(44.2857rem, calc(100vw - 1.4286rem)); flex: none; background: var(--bg); border-radius: 1rem; box-shadow: 0 1.4286rem 3.5714rem rgba(0,0,0,.4); padding: 0.8571rem; }
.ag-modal-t { font-weight: 700; margin: 2px 0.2857rem 0.7143rem; }
.ag-modal .agr-pie { display: flex; }
.ag-modal-a { font-size: 0.8571rem; color: var(--text-faint); margin: 0.5714rem 0.2857rem 0; }`;
    document.head.appendChild(estilo);
    folio.register(() => {
      estilo.remove();
      quitarToast();
      cerrarFicha();
    });
    const store = new Store(folio);
    await store.iniciar();
    folio.register(montarCuentas(store, folio));
    folio.register(montarPersonas(store, folio));
    const colores = () => {
      const c = store.doc?.yaml.data.colores || {};
      document.querySelectorAll(".ag-app").forEach((el) => {
        if (c.proyecto_fondo) el.style.setProperty("--ag-pro-bg", `color-mix(in srgb, ${c.proyecto_fondo} 26%, transparent)`);
        if (c.destacado) el.style.setProperty("--ag-mark-bg", `color-mix(in srgb, ${c.destacado} 55%, transparent)`);
      });
    };
    folio.register(store.on(colores));
    folio.addView({
      id: "agenda",
      title: "Agenda",
      render(el) {
        const v = montarVista(el, store, folio);
        colores();
        return v;
      }
    });
    folio.addCommand({ id: "abrir", name: "Abrir la agenda", hotkeys: ["Mod+Alt+A"], icon: ICONO_CAL, toolbar: true, run: async () => {
      if (!store.path) await store.elegirArchivo();
      folio.openView("agenda");
    } });
    folio.addCommand({ id: "anadir", name: "A\xF1adir a la agenda\u2026", hotkeys: ["Mod+Alt+Q"], icon: ICONO_MAS, toolbar: true, run: async () => {
      if (!store.path) await store.elegirArchivo();
      anadirRapido(store);
    } });
    folio.addCommand({ id: "ir-md", name: "Abrir el .md de la agenda", run: () => store.abrirMd() });
    const procesos = new ProcStore(folio, store);
    await procesos.iniciar();
    folio.addView({ id: "procesos", title: "Procesos", render(el) {
      return montarProcesos(el, procesos, folio);
    } });
    const abrirProcesos = async () => {
      if (!procesos.path) await procesos.elegirArchivo();
      folio.openView("procesos");
    };
    folio.addCommand({ id: "procesos", name: "Abrir Procesos", hotkeys: ["Mod+Alt+P"], icon: ICONO_PROC, toolbar: true, run: abrirProcesos });
    folio.addCommand({ id: "lado-a-lado", name: "Agenda y Procesos lado a lado", icon: ICONO_LADO, run: async () => {
      if (!store.path) await store.elegirArchivo();
      if (!procesos.path) await procesos.elegirArchivo();
      folio.openView("agenda");
      folio.openView("procesos", { split: "right" });
    } });
    folio.addCommand({ id: "procesos-md", name: "Abrir el .md de procesos", run: () => procesos.abrirMd() });
    folio.addSettingTab((el) => {
      const mds = folio.vault.files().filter((f) => /\.md$/i.test(f));
      const auto = store.path && !store.ajustes.archivo ? store.path : "";
      const opciones = (sel) => `<option value="">Autom\xE1tico${auto ? ` (${auto})` : ""}</option>${mds.map((f) => `<option${f === sel ? " selected" : ""}>${f.replace(/</g, "&lt;")}</option>`).join("")}`;
      const acc = Object.entries({ hoy: "Pasar a hoy", manana: "A ma\xF1ana", semana: "Una semana m\xE1s tarde", sinfecha: "Quitar la fecha", hecha: "Marcar como hecha", duplicar: "Duplicar", eliminar: "Borrar", nada: "Nada" });
      el.innerHTML = `<div style="display:grid;gap:0.7143rem">
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="abrirAlDetectar"${store.ajustes.abrirAlDetectar ? " checked" : ""}> Mostrar la agenda siempre que se abra su .md</label>
        <label style="display:grid;gap:0.2857rem">Archivo de la agenda <select data-k="archivo">${opciones(store.ajustes.archivo)}</select></label>
        <label style="display:grid;gap:0.2857rem">Deslizar una fila a la derecha <select data-k="deslizarDer">${acc.map(([k, n]) => `<option value="${k}"${k === store.ajustes.deslizarDer ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label style="display:grid;gap:0.2857rem">Deslizar una fila a la izquierda <select data-k="deslizarIzq">${acc.map(([k, n]) => `<option value="${k}"${k === store.ajustes.deslizarIzq ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <h3 style="margin:0.8571rem 0 0;font-size:1rem">Procesos</h3>
        <label style="display:grid;gap:0.2857rem">Archivo de procesos <select data-k="procArchivo"><option value="">Autom\xE1tico${procesos.path && !store.ajustes.procArchivo ? ` (${procesos.path.replace(/</g, "&lt;")})` : ""}</option>${mds.map((f) => `<option${f === store.ajustes.procArchivo ? " selected" : ""}>${f.replace(/</g, "&lt;")}</option>`).join("")}</select></label>
        <label style="display:grid;gap:0.2857rem">Vista <select data-k="procVista">${[["auto", "Autom\xE1tica (tabla en pantalla ancha)"], ["lista", "Siempre lista"], ["tabla", "Siempre tabla"]].map(([k, n]) => `<option value="${k}"${k === store.ajustes.procVista ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label style="display:grid;gap:0.2857rem">Ancho a partir del que se usa la tabla (px) <input type="number" min="400" max="3000" step="50" data-k="procAncho" value="${+store.ajustes.procAncho || 900}"></label>
        <label style="display:grid;gap:0.2857rem">Tarifa de ponente por defecto <select data-k="procTarifa">${[60, 48].map((v) => `<option value="${v}"${+store.ajustes.procTarifa === v ? " selected" : ""}>${v} \u20AC/h</option>`).join("")}</select></label>
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="procOcultarNA"${store.ajustes.procOcultarNA ? " checked" : ""}> Al ocultar los hechos, ocultar tambi\xE9n \xABno aplica\xBB</label>
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="procCodigo"${store.ajustes.procCodigo ? " checked" : ""}> Ense\xF1ar el c\xF3digo de cada paso</label>
        <label style="display:flex;gap:0.5714rem;align-items:center"><input type="checkbox" data-k="procBuscadorFoco"${store.ajustes.procBuscadorFoco !== false ? " checked" : ""}> Cursor en el buscador al abrir (en el ordenador)</label></div>`;
      el.querySelectorAll("select, input[type=number]").forEach((s) => {
        s.style.cssText = "padding:0.4286rem;border-radius:0.4286rem;background:var(--bg-2);color:var(--text);border:1px solid var(--border)";
      });
      el.addEventListener("change", async (e) => {
        const k = e.target.dataset.k;
        const v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "number" || k === "procTarifa" ? +e.target.value : e.target.value;
        await store.guardarAjustes({ [k]: v });
        if (k === "archivo") await store.elegirArchivo();
        if (k === "procArchivo") await procesos.elegirArchivo();
        if (k.startsWith("proc")) procesos.emitir();
      });
    });
    window.__agendaFolio = { store, C: agenda_core_default, procesos };
  }
};
export {
  main_default as default
};
