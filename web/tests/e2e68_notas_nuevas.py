# Notas nuevas con bóveda abierta: en la raíz por defecto; ajuste «carpeta de la nota abierta» o «carpeta concreta».
import subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1100,'height':760}).new_page()
    pg.set_default_timeout(5000)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("async ()=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('P', {'Proyectos/Plan.md':'x'})); }"); pg.wait_for_timeout(600)
    E("()=>{folio.open('Proyectos/Plan.md');}"); pg.wait_for_timeout(400)
    # Nota en blanco: raíz
    E("()=>{folio.commands.run('nota-suelta');}"); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Sin título.md', 'nota en blanco en la raíz: '+E("folio.current.doc.path"))
    # Si se cierra vacía, se borra
    E("()=>{folio.closeTab(folio.group, folio.group.active);}"); pg.wait_for_timeout(500)
    check(not E("folio.vault.files.includes('Sin título.md')"), 'cerrada vacía: se borra')
    # Con texto, se queda
    E("()=>{folio.commands.run('nota-suelta');}"); pg.wait_for_timeout(500)
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:0,insert:'algo'}});}"); pg.wait_for_timeout(100)
    E("()=>{folio.closeTab(folio.group, folio.group.active);}"); pg.wait_for_timeout(600)
    check(E("folio.vault.files.includes('Sin título.md')"), 'con texto: se queda en la raíz')
    # Nueva nota (Ctrl+N) también en la raíz, aunque la nota abierta esté en una carpeta
    E("()=>{folio.open('Proyectos/Plan.md');}"); pg.wait_for_timeout(400)
    E("()=>{folio.newNote();}"); pg.wait_for_timeout(400)
    pg.keyboard.type('Reunión'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Reunión.md', 'Nueva nota en la raíz: '+E("folio.current.doc.path"))
    # Ajuste: carpeta de la nota abierta
    E("()=>{localStorage.setItem('folio:carpetaNotasNuevas', JSON.stringify('actual'));}")
    E("()=>{folio.open('Proyectos/Plan.md');}"); pg.wait_for_timeout(400)
    E("()=>{folio.commands.run('nota-suelta');}"); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Proyectos/Sin título.md', 'ajuste «carpeta de la nota abierta»: '+E("folio.current.doc.path"))
    # Ajuste: carpeta concreta (se crea si no existe)
    E("()=>{localStorage.setItem('folio:carpetaNotasNuevas', JSON.stringify('carpeta')); localStorage.setItem('folio:carpetaNotasNuevasRuta', JSON.stringify('Entrada/Hoy'));}")
    E("()=>{folio.commands.run('nota-suelta');}"); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Entrada/Hoy/Sin título.md', 'ajuste «carpeta concreta»: '+E("folio.current.doc.path"))
    check(not errs, 'sin errores '+str(errs[:3]))
    b.close()
finally:
    srv.terminate()
print(f'{ok} ok {mal} mal')
