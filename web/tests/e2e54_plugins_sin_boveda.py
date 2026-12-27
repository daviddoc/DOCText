import subprocess, time, sys
sys.path.insert(0,'/home/claude/folio/tests')
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
AG=open('/home/claude/agenda-plugin/test/AGENDA.md').read()
PR=open('/home/claude/agenda-plugin/test/PROCESOS.md').read()
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1200,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("delete window.showDirectoryPicker; delete window.showOpenFilePicker;")
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("folio.commands.run('cerrar-boveda')"); pg.wait_for_timeout(800)
    check(E("folio.vault")==None,'sin bóveda')
    check(set(E("[...folio.plugins.activos.keys()]"))>={'agenda','contador','exportar'},'Agenda, Contador y Exportar cargados sin bóveda')
    # abrir un archivo suelto con la agenda (como al elegirlo con el selector, solo lectura)
    E("""async (t)=>{const f=new File([t],'mi agenda.md',{type:'text/markdown'});await folio.openFile(new folio.adapters.ExternalFile({file:f}));}""",AG); pg.wait_for_timeout(1200)
    pg.wait_for_timeout(500)
    check(pg.locator('.ag-app').count()>0 and not pg.locator('.cm-content').is_visible(),'al abrir el archivo se muestra la vista de la Agenda, no el .md')
    check(E("!!window.__agendaFolio.store.doc")==True,'Agenda detecta el archivo suelto como su .md')
    check(E("window.__agendaFolio.store.path")=='ext:mi agenda.md','ruta ext:mi agenda.md')
    n0=E("window.__agendaFolio.store.doc.items.length")
    check(n0>20,f'ha leído la agenda ({n0} elementos)')
    # un cambio desde la Agenda va al archivo abierto
    E("""async()=>{const s=window.__agendaFolio.store;const it=s.doc.items.find(i=>i.kind==='tarea'&&!i.done);await s.accion(it,'hecha',null,null);}"""); pg.wait_for_timeout(800)
    txt=E("folio.docText([...folio.docs.values()].find(d=>d.file))")
    check(txt!=AG and '✅' in txt,'«hecha» se escribe en el archivo abierto')
    # la vista de la agenda se abre
    E("folio.commands.run('agenda:abrir')"); pg.wait_for_timeout(800)
    check(pg.locator('.ag-app').count()>0,'la vista de la Agenda se abre')
    # procesos
    E("""async (t)=>{const f=new File([t],'procesos.md',{type:'text/markdown'});await folio.openFile(new folio.adapters.ExternalFile({file:f}));}""",PR); pg.wait_for_timeout(1200)
    check(E("window.__agendaFolio.procesos.path")=='ext:procesos.md','Procesos detecta su archivo suelto')
    E("folio.commands.run('agenda:procesos')"); pg.wait_for_timeout(900)
    check(pg.locator('.pr-cuerpo, .pr-tabla').count()>0,'la vista de Procesos se abre')
    check(not errs,'sin errores: '+str(errs[:2]))
finally: srv.kill()
print(f'\n{ok} OK, {mal} fallos'); sys.exit(1 if mal else 0)
