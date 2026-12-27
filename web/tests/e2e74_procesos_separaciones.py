# Procesos, modo edición: añadir y quitar separaciones (columnas ░░░) entre grupos de actividades.
import subprocess, time, sys
sys.path.insert(0,'/home/claude/folio/tests')
from agenda_util import instalar
from playwright.sync_api import sync_playwright
PROC=open('/home/claude/agenda-plugin/test/PROCESOS.md').read()
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1400,'height':820},color_scheme='dark').new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    E=pg.evaluate
    E("(t)=>folio.vault.write('02_PROCESOS.md', t)", PROC); pg.wait_for_timeout(200)
    instalar(pg)
    md=lambda: E("folio.vault.read('02_PROCESOS.md')")
    E("folio.commands.run('agenda:procesos')"); pg.wait_for_timeout(900)
    E("(()=>{const ps=window.__agendaFolio.procesos; return ps.guardarAjustes({procVista:'tabla'}).then(()=>ps.emitir())})()"); pg.wait_for_timeout(500)
    pg.locator('.ag-vistas button', has_text='Actividades').first.click(); pg.wait_for_timeout(500)
    pg.locator('[data-a=editar]').first.click(); pg.wait_for_timeout(500)
    huecos=lambda: E("document.querySelectorAll('.pr-tabla thead th.pr-gap').length")
    h0=huecos(); antes=md()
    check(pg.locator('.pr-tabla thead [data-a=colSep]').count()>=3, 'cada actividad tiene «Añadir una separación a la derecha»')
    pg.locator('.pr-tabla thead [data-a=colSep]').nth(1).click(); pg.wait_for_timeout(800)
    check(huecos()==h0+1, f'se añade una separación ({h0} → {huecos()})')
    d=[(a,b2) for a,b2 in zip(antes.split('\n'),md().split('\n')) if a!=b2]
    check(len(d)>5 and all(b2.count('░░░')==a.count('░░░')+1 for a,b2 in d if '░' in a), f'en el .md: una columna ░░░ más en cada fila de la tabla ({len(d)} filas)')
    pg.screenshot(path='/tmp/bench/pr_separacion.png')
    pg.locator('.pr-tabla thead [data-a=colSep]').nth(1).click(); pg.wait_for_timeout(800)
    toast=E("[...document.querySelectorAll('.ag-toast, .toast, [class*=toast]')].map(x=>x.textContent).join(' | ')")
    check(huecos()==h0+1 and 'ya hay una separación' in toast.lower(), 'no deja poner dos seguidas: '+toast[:80])
    check(pg.locator('.pr-tabla thead [data-a=sepQuitar]').count()==h0, 'cada separación (menos la final) se puede quitar')
    pg.locator('.pr-tabla thead [data-a=sepQuitar]').first.click(); pg.wait_for_timeout(800)
    check(md()==antes and huecos()==h0, 'al quitarla, el .md queda como estaba')
    check(not errs, 'sin errores '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(ok,'ok',mal,'mal')
