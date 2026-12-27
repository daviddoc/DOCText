export const CSS = `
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

/* Añadir */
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

/* Días */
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

/* Año */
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

/* Pantallas estrechas y táctiles */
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
/* Modo edición */
.pr-botones-vacío { display: none; }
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
/* Teclado y selección en la tabla */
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
.pr-tabla td.st-done::before { content: '✓'; display: inline-grid; place-items: center; width: 1.1429rem; height: 1.1429rem; border-radius: 50%; background: var(--pr-ok); color: #fff; font: 800 0.7143rem/1 var(--font-ui, inherit); vertical-align: middle; }
.pr-tabla td.st-done span { font-size: 0.8571rem; color: var(--pr-ok); margin-left: 0.2857rem; vertical-align: middle; }
.pr-tabla td.st-na { background: color-mix(in srgb, #f5d547 8%, transparent); color: var(--text-faint); }
.pr-tabla td.v, .pr-tabla td.st-value span { color: var(--ag-evento); font-variant-numeric: tabular-nums; }
.pr-tabla .pr-gap { background: color-mix(in srgb, var(--text) 6%, transparent); }
.pr-tabla.pr-ed .pr-gap-ed { width: 2rem; min-width: 2rem; padding: 0; vertical-align: bottom; }
.pr-tabla.pr-ed .pr-gap-ed .pr-b { width: 1.5rem; height: 1.5rem; opacity: .55; }
.pr-tabla.pr-ed .pr-gap-ed .pr-b:hover { opacity: 1; color: var(--ag-mal); }
`;
