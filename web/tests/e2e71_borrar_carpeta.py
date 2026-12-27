# Borrar una carpeta con una pestaña abierta que no es una nota (visor de adjunto, Agenda…: no tienen ruta).
import subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1100,'height':750}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor&&folio.editor.view")
    E=pg.evaluate
    E("""async()=>{await folio.loadVault(new folio.adapters.MemoryAdapter('B',{'raiz.md':'# r','Carpeta/a.md':'# a','Carpeta/sub/b.md':'# b','foto.svg':'<svg xmlns="http://www.w3.org/2000/svg"/>'}));
      await folio.open('raiz.md'); folio.openVista('adjunto:foto.svg'); await folio.open('Carpeta/a.md');}""")
    pg.wait_for_timeout(800)
    check(E("[...folio.docs.values()].some(d=>d.vista&&d.path==null)"), 'hay una pestaña abierta sin ruta (visor de adjunto)')
    E("()=>{folio.remove('Carpeta','folder');}"); pg.wait_for_timeout(500)
    pg.locator('.modal button', has_text='Eliminar').click(); pg.wait_for_timeout(1000)
    check(not any(f.startswith('Carpeta/') for f in E("folio.vault.files")), 'la carpeta se ha borrado: '+str(E("folio.vault.files")))
    check(not E("[...document.querySelectorAll('.notice')].some(x=>x.textContent.startsWith('Error'))"), 'sin aviso de error')
    check(not errs, 'sin errores JS '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(ok,'ok',mal,'mal')
