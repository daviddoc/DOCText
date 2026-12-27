import subprocess, time, sys
sys.path.insert(0,'/home/claude/folio/tests')
from agenda_util import instalar
from playwright.sync_api import sync_playwright
PROC=open('/home/claude/agenda-plugin/test/PROCESOS.md').read()
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1100,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    E=pg.evaluate
    E("(t)=>folio.vault.write('02_PROCESOS.md', t)", PROC); pg.wait_for_timeout(200)
    instalar(pg)
    md=lambda: E("folio.vault.read('02_PROCESOS.md')")
    E("folio.commands.run('agenda:procesos')"); pg.wait_for_timeout(900)
    E("(()=>{const ps=window.__agendaFolio.procesos; return ps.guardarAjustes({procVista:'lista',procTabla:'act'}).then(()=>ps.emitir())})()"); pg.wait_for_timeout(400)
    pg.locator('[data-t=act]').click(); pg.wait_for_timeout(300)
    # elegir una actividad con importe pendiente (8h 60€)
    pg.locator('.pr-busca input').fill('robot_3d sem'); pg.wait_for_timeout(300); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    print('  actividad:',E("document.querySelector('.pr-nombre').textContent"))
    filas=E("[...document.querySelectorAll('.pr-paso.valor')].map(x=>x.innerText.replace(/\\n/g,' | '))"); print('  valores:',filas[:6])
    ens=pg.locator('.pr-paso.valor').filter(has_text='8h 60€').first
    if ens.count()==0: ens=pg.locator('.pr-paso.valor').nth(2)
    ens.click(); pg.wait_for_timeout(400)
    check(pg.locator('.pr-hoja [data-h=horas]').count()==1,'importe enseñanzas: hoja con horas y tarifa')
    pg.locator('.pr-hoja [data-h=horas]').fill('2,5'); pg.wait_for_timeout(100)
    print('  cálculo:',E("document.querySelector('[data-h=res]').textContent"))
    pg.locator('.pr-hoja [data-h=prev]').click(); pg.wait_for_timeout(700)
    check('2,5h 60€' in md(),'guardar previsión «2,5h 60€»')
    pg.locator('.pr-paso.valor').filter(has_text='2,5h 60€').first.click(); pg.wait_for_timeout(400)
    pg.locator('.pr-hoja [data-h=cerrarImp]').click(); pg.wait_for_timeout(700)
    check('  150,00 |' in md(),'cerrar con el importe «150,00»')
    # desplazamiento
    d=pg.locator('.pr-paso.valor').filter(has_text='desplaz').first
    print('  desp:', d.count())
    # valor de cabecera (NUM_REFO) editable
    pg.screenshot(path='/tmp/proc_act.png')
    check(not errs,'sin errores '+str(errs[:3]))
finally:
    srv.terminate()
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
