import subprocess, time, sys
sys.path.insert(0,'/home/claude/folio/tests')
from agenda_util import instalar
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    instalar(pg); E=pg.evaluate
    md=lambda: E("folio.vault.read('__01_AGENDA.md')")
    E("folio.open('__01_AGENDA.md')"); pg.wait_for_timeout(900)
    pg.locator('.ag-vistas button[data-v=tareas]').click(); pg.wait_for_timeout(300)
    if pg.locator('.ag-modo button[data-a=lista]').count(): pg.locator('.ag-modo button[data-a=lista]').click(); pg.wait_for_timeout(300)
    check(pg.locator('.ag-nueva-cat').count()==1,'lista: botón «Nueva categoría»')
    pg.locator('.ag-nueva-cat').click(); pg.wait_for_timeout(400)
    check(pg.locator('.ag-cats').count()==1,'se abre la hoja de categorías')
    pg.locator('.agc-nuevo').fill('Revisar'); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
    t=md()
    check('## Revisar' not in t and '  - Revisar' in t,'crear: «Revisar» en la lista del YAML')
    pg.locator('.agc-nuevo').fill('Llamar'); pg.locator('.agc-crear').click(); pg.wait_for_timeout(700)
    check('  - Llamar' in md(),'crear con el botón')
    pg.locator('.agc-nuevo').fill('tareas'); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check(pg.locator('.agc-error').is_visible(),'no deja usar el nombre de una de siempre')
    nombres=lambda: E("[...document.querySelectorAll('.agc-nombre')].map(x=>x.value)")
    print('  categorías:',nombres())
    # renombrar
    inp=pg.locator('.agc-fila[data-cat="Revisar"] .agc-nombre'); inp.fill('Revisar ya'); pg.keyboard.press('Enter'); pg.wait_for_timeout(800)
    check('  - Revisar ya' in md() and '  - Revisar\n' not in md(),'renombrar')
    # mover
    antes=nombres()
    pg.locator('.agc-fila[data-cat="Llamar"] [data-c=subir]').click(); pg.wait_for_timeout(700)
    despues=nombres(); print('  ',antes,'→',despues)
    check(despues.index('Llamar')<despues.index('Revisar ya'),'subir una categoría')
    # tarea en la categoría: no se puede borrar
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    E("""(()=>{})()""")
    check(pg.locator('.ag-grupo .ag-cat-b[data-cat="Llamar"]').count()==1,'el grupo de la categoría tiene su botón ⋯')
    # borrar
    pg.locator('.ag-cat-b[data-cat="Llamar"]').click(); pg.wait_for_timeout(400)
    pg.locator('.agc-fila[data-cat="Llamar"] [data-c=borrar]').click(); pg.wait_for_timeout(700)
    check('  - Llamar' not in md(),'borrar una categoría vacía')
    pg.locator('.agf-ib[data-c=cerrar]').click(); pg.wait_for_timeout(300)
    # tablero
    pg.locator('.ag-modo button[data-a=tablero]').click(); pg.wait_for_timeout(400)
    check(pg.locator('.ag-col-nueva').count()==1 and pg.locator('.ag-colh .ag-cat-b[data-cat="Revisar ya"]').count()==1,'tablero: columna «Nueva categoría» y ⋯ en las propias')
    # rarezas
    viejo=md(); nuevo=viejo.replace('## Calendario\n', '## Calendario\n\n### Diciembre 2026 · semana del 07 - 11\n\nMiércoles\n    - 2026-12-09 9h30 reunión rara\n    - 2026-12-09 10:00 - 11:00 otra rara\n',1)
    E("([a,b])=>folio.escribirNota('__01_AGENDA.md', a, b)", [viejo, nuevo]); pg.wait_for_timeout(900)
    print('  store:', E("(()=>{const i=folio.plugins.activos.get('agenda').instancia;const st=i.store||Object.values(i).find(v=>v&&v.doc);if(!st)return Object.keys(i);const its=st.doc.items.filter(x=>/rara|raya/.test(x.text));return its.map(x=>[x.kind,x.text,x.start,x.date])})()"))
    print('  instancias:', E("(()=>{const p=folio.plugins.activos.get('agenda');return p?Object.keys(p):null})()"))
    pg.locator('.ag-vistas button[data-v=agenda]').click(); pg.wait_for_timeout(400); pg.locator('.ag-vistas button[data-v=tareas]').click(); pg.wait_for_timeout(400)
    print("  md:", [l for l in md().split("\n") if "rara" in l or "raya" in l]); print("  aviso html:", E("document.querySelector('.ag-aviso')?.outerHTML.slice(0,200)"))
    av=E("document.querySelector('.ag-aviso')?.innerText||''")
    print('  aviso:',repr(av[:120]))
    check('no entiende bien' in av,'aviso de líneas raras')
    pg.locator('.ag-raras-b').click(); pg.wait_for_timeout(300)
    n=pg.locator('.ag-raras-l button').count()
    check(n>=1,f'la lista enseña las líneas ({n})')
    pg.locator('.ag-raras-l button').first.click(); pg.wait_for_timeout(800)
    check(E("folio.current?.doc.path")=='__01_AGENDA.md' and E("!document.querySelector('.ag-app:not([hidden])')?.offsetParent || folio.group.mode")!=None,'pulsar una lleva al .md')
    print('  línea del cursor:', E("(()=>{const v=folio.group.editor.view;return v.state.doc.lineAt(v.state.selection.main.head).text})()"))
    check(not errs,'sin errores '+str(errs))
finally:
    srv.terminate()
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
