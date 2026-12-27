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
W=int(sys.argv[1]) if len(sys.argv)>1 else 1280
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':W,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'agent-proxy' not in m.text and 'favicon' not in m.text else None)
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    E=pg.evaluate
    E("(t)=>folio.vault.write('02_PROCESOS.md', t)", PROC); pg.wait_for_timeout(200)
    instalar(pg)
    md=lambda: E("folio.vault.read('02_PROCESOS.md')")
    check(E("window.__agendaFolio.procesos.path")=='02_PROCESOS.md','detecta el .md de procesos')
    E("folio.commands.run('agenda:procesos')"); pg.wait_for_timeout(900)
    check(pg.locator('.pr-app:visible').count()==1,'se abre la vista Procesos')
    E("folio.vault && 0")
    # lista
    E("(()=>{const ps=window.__agendaFolio.procesos; return ps.guardarAjustes({procVista:'lista'}).then(()=>ps.emitir())})()"); pg.wait_for_timeout(400)
    n_ents=pg.locator('.pr-ent').count()
    check(n_ents>=5,f'lista: chips de centros ({n_ents})')
    nombre=E("document.querySelector('.pr-nombre').textContent")
    print('  centro:',nombre, '|', E("document.querySelector('.pr-ficha-l2').textContent.trim()"))
    paso=pg.locator('.pr-paso.st-pending').first
    r,c=paso.get_attribute('data-r'),paso.get_attribute('data-c')
    antes=md()
    paso.click(); pg.wait_for_timeout(700)
    t2=md()
    dif=[(a,b2) for a,b2 in zip(antes.split('\n'),t2.split('\n')) if a!=b2]
    print('  cambio:',[ (a[:60],b2[:60]) for a,b2 in dif])
    check(len(dif)==1 and '████████' in dif[0][1] and len(antes)==len(t2),'un toque marca el paso como hecho (solo esa celda)')
    check(pg.locator(f'.pr-paso[data-r="{r}"][data-c="{c}"].st-done').count()==1,'la fila sale hecha')
    pg.locator(f'.pr-paso[data-r="{r}"][data-c="{c}"]').click(); pg.wait_for_timeout(700)
    check(pg.locator(f'.pr-paso[data-r="{r}"][data-c="{c}"].st-na').count()==1,'otro toque: no aplica (ciclo de 3)')
    pg.locator(f'.pr-paso[data-r="{r}"][data-c="{c}"]').click(); pg.wait_for_timeout(700)
    check(md()==antes,'y otro la devuelve a pendiente')
    # teclado
    pg.locator('.pr-paso').first.focus(); pg.keyboard.press('ArrowDown'); pg.keyboard.press('Space'); pg.wait_for_timeout(700)
    check(md()!=antes,'flecha + espacio marca')
    pg.locator('.ag-toast button').click(); pg.wait_for_timeout(700)
    check(md()==antes,'Deshacer')
    # menú
    pg.locator('.pr-paso.st-pending').first.hover(); pg.locator('.pr-paso.st-pending .pr-mas').first.click(); pg.wait_for_timeout(300)
    ops=E("[...document.querySelectorAll('.pr-menu button')].map(b=>b.textContent)")
    print('  menú:',ops)
    check('No aplica' in ops and any('todos' in o for o in ops),'menú del paso')
    pg.locator('.pr-menu button', has_text='No aplica').click(); pg.wait_for_timeout(700)
    check('▒▒▒▒▒▒▒▒' in [b2 for a,b2 in zip(antes.split('\n'),md().split('\n')) if a!=b2][0],'no aplica')
    pg.locator('.ag-toast button').click(); pg.wait_for_timeout(600)
    # siguiente centro
    pg.locator('.pr-ficha [data-a=sig]').click(); pg.wait_for_timeout(400)
    check(E("document.querySelector('.pr-nombre').textContent")!=nombre,'› pasa al siguiente centro')
    # ocultar hechos
    n1=pg.locator('.pr-paso').count()
    pg.locator('[data-a=ocultar]').click(); pg.wait_for_timeout(400)
    n2=pg.locator('.pr-paso').count()
    check(n2<n1 and pg.locator('.pr-paso.st-done').count()==0,f'ocultar hechos ({n1}→{n2})')
    pg.locator('[data-a=ocultar]').click(); pg.wait_for_timeout(300)
    # buscador
    pg.locator('.pr-busca input').fill('cdo'); pg.wait_for_timeout(300)
    rs=E("[...document.querySelectorAll('.pr-r')].map(b=>b.innerText.replace(/\\n/g,' '))")
    print('  busca cdo:',rs[:3])
    check(any('CAÑODO' in x for x in rs[:3]),'buscador con letras salteadas')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check('CAÑODO' in E("document.querySelector('.pr-nombre').textContent"),'Intro abre el centro')
    # actividades + ponentes + importe
    pg.locator('[data-t=act]').click(); pg.wait_for_timeout(400)
    check(pg.locator('.pr-pon').count()>=1,'actividades: bloque de ponentes')
    ens=pg.locator('.pr-paso.valor').filter(has_text='mporte ense')
    print('  filas de valor:',pg.locator('.pr-paso.valor').count(), ens.count())
    # paso en todos
    pg.locator('[data-t=cen]').click(); pg.wait_for_timeout(300)
    pg.locator('.pr-busca input').fill('memoria del equipo en comun'); pg.wait_for_timeout(300)
    rs=E("[...document.querySelectorAll('.pr-r')].map(b=>b.innerText.replace(/\\n/g,' '))"); print('  paso:',rs[:2])
    pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    nt=pg.locator('.pr-hoja .pr-paso').count()
    check(nt>=5,f'«este paso en todos» ({nt})')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # tabla
    E("(()=>{const ps=window.__agendaFolio.procesos; return ps.guardarAjustes({procVista:'tabla'}).then(()=>ps.emitir())})()"); pg.wait_for_timeout(500)
    check(pg.locator('.pr-tabla td[data-r]').count()>50,'tabla')
    td=pg.locator('.pr-tabla td.st-pending').first; r=td.get_attribute('data-r'); c=td.get_attribute('data-c')
    td.click(); pg.wait_for_timeout(700)
    check(pg.locator(f'.pr-tabla td[data-r="{r}"][data-c="{c}"].st-done').count()==1,'tabla: un clic marca')
    pg.screenshot(path='/tmp/proc_tabla.png')
    E("(()=>{const ps=window.__agendaFolio.procesos; return ps.guardarAjustes({procVista:'lista'}).then(()=>ps.emitir())})()"); pg.wait_for_timeout(500)
    pg.screenshot(path='/tmp/proc_lista.png')
    # ver en la agenda
    pg.locator('[data-a=tareas]').click(); pg.wait_for_timeout(900)
    q=E("[...document.querySelectorAll('.ag-busca input')].map(i=>i.value)")
    print('  agenda filtrada por:',q, 'paneles:',E("folio.groups().length"))
    check(any(x.startswith('#-') for x in q) and E("folio.groups().length")>=2,'«En la agenda» abre la agenda al lado filtrada')
    pg.screenshot(path='/tmp/proc_lado.png')
    check(not errs,'sin errores '+str(errs[:3]))
finally:
    srv.terminate()
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
