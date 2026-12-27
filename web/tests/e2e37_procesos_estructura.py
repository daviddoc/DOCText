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
    hdr=lambda: [l for l in md().split('\n') if '░░░ | CENTRO ' in l][0]
    ancho=lambda: [len(l) for l in md().split('\n') if l.startswith('| ')]
    E("folio.commands.run('agenda:procesos')"); pg.wait_for_timeout(900)
    E("(()=>{const ps=window.__agendaFolio.procesos; return ps.guardarAjustes({procVista:'lista',procTabla:'cen',procEstructura:true}).then(()=>ps.emitir())})()"); pg.wait_for_timeout(400)
    menu=lambda txt: (pg.locator('.pr-cab [data-a=menu]').click(), pg.wait_for_timeout(250), pg.locator('.pr-menu button', has_text=txt).first.click(), pg.wait_for_timeout(350))
    # añadir centro
    n0=pg.locator('.pr-ent').count()
    menu('Añadir centro')
    sug=pg.locator('.pr-chips .agr-c').count(); print('  sugerencias de la agenda:',sug)
    pg.locator('.pr-hoja [data-h=tag]').fill('#-NUEVOC-------------'); pg.wait_for_timeout(100)
    print('  ',E("document.querySelector('.pr-hoja [data-h=res]').textContent"))
    pg.locator('.pr-hoja [data-v="0"]').fill('9999')
    pg.locator('.pr-hoja [data-h=crear]').click(); pg.wait_for_timeout(800)
    check(pg.locator('.pr-ent').count()==n0+1 and 'NUEVOC' in hdr(),'añadir centro')
    check(E("document.querySelector('.pr-nombre').textContent")=='NUEVOC','y queda elegido')
    check(len(set(ancho()[:3]))==1,'las filas siguen cuadradas')
    # datos
    menu('Datos de')
    pg.locator('.pr-hoja input[data-r]').nth(1).fill('26-28'); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
    check('26-28' in E("document.querySelector('.pr-det').textContent"),'datos del centro')
    # mover
    menu('Mover')
    pg.locator('.pr-hoja .pr-op').first.click(); pg.wait_for_timeout(700)
    check(hdr().startswith('| NUEVOC'),'mover al principio')
    # quitar
    menu('Quitar NUEVOC')
    pg.locator('.pr-hoja [data-h=si]').click(); pg.wait_for_timeout(700)
    check('NUEVOC' not in md() and pg.locator('.pr-ent').count()==n0,'quitar centro')
    check(md()==PROC,'el archivo queda exactamente como estaba')
    # actividad + ponente
    pg.locator('[data-t=act]').click(); pg.wait_for_timeout(300)
    menu('Añadir actividad')
    pg.locator('.pr-hoja [data-h=tag]').fill('#-ESGUEV·cur·PRUEBA··'); pg.wait_for_timeout(100)
    pg.locator('.pr-hoja [data-h=crear]').click(); pg.wait_for_timeout(800)
    check('PRUEBA' in md() and 'PRUEBA' in E("document.querySelector('.pr-nombre').textContent"),'añadir actividad')
    np=pg.locator('.pr-pon').count()
    pg.locator('[data-a=masPonente]').click(); pg.wait_for_timeout(700)
    check(pg.locator('.pr-pon').count()==np+1,'añadir ponente')
    E("folio.ui && 0")
    pg.once('dialog', lambda d: d.accept())
    pg.locator('[data-a=quitarPonente]').last.click(); pg.wait_for_timeout(300)
    if pg.locator('.modal-bg').count(): pg.locator('.modal-bg button', has_text='Quitar').click()
    pg.wait_for_timeout(700)
    check(pg.locator('.pr-pon').count()==np,'quitar ponente')
    menu('Quitar ')
    pg.locator('.pr-hoja [data-h=si]').click(); pg.wait_for_timeout(700)
    check(md()==PROC,'quitar actividad: archivo igual que al principio')
    # reiniciar
    pg.locator('[data-t=cen]').click(); pg.wait_for_timeout(300)
    menu('Reiniciar')
    nb=pg.locator('.pr-hoja input[data-k]:not([disabled])').count(); print('  bloques con hechos:',nb)
    pg.locator('.pr-hoja input[data-k]:not([disabled])').first.check()
    antes=md().count('████████')
    pg.locator('.pr-hoja [data-h=si]').click(); pg.wait_for_timeout(700)
    check(md().count('████████')<antes,'reiniciar desmarca los hechos del bloque')
    pg.locator('.ag-toast button').click(); pg.wait_for_timeout(700)
    check(md()==PROC,'y se deshace')
    # editar filas
    menu('Modo edición')
    check(pg.locator('.pr-banda').count()==1,'modo editar filas')
    pg.locator('.pr-paso').first.click(); pg.wait_for_timeout(300)
    pg.locator('.pr-menu button', has_text='Añadir un paso debajo').click(); pg.wait_for_timeout(300)
    pg.locator('.pr-hoja [data-h=code]').fill('NUEVO_PS'); pg.locator('.pr-hoja [data-h=desc]').fill('Paso de prueba nuevo')
    pg.locator('.pr-hoja [data-h=si]').click(); pg.wait_for_timeout(700)
    check('NUEVO_PS' in md() and len(md().split('\n'))==len(PROC.split('\n'))+1,'añadir un paso')
    pg.locator('.pr-paso', has_text='Paso de prueba nuevo').click(); pg.wait_for_timeout(300)
    pg.locator('.pr-menu button', has_text='Quitar esta fila').click(); pg.wait_for_timeout(300)
    pg.locator('.pr-hoja [data-h=si]').click(); pg.wait_for_timeout(700)
    check(md()==PROC,'quitar la fila: archivo como al principio')
    pg.screenshot(path='/tmp/proc_filas.png')
    pg.locator('[data-a=finFilas]').click(); pg.wait_for_timeout(300)
    check(pg.locator('.pr-banda').count()==0,'terminar')
    check(not errs,'sin errores '+str(errs[:3]))
finally:
    srv.terminate()
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
