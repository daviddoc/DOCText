# Escritorio (Tauri simulado): los enlaces web se mandan al navegador del sistema con la orden «abrir_web».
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
    ctx=b.new_context(viewport={'width':1200,'height':800})
    ctx.add_init_script("""window.__inv=[];window.__TAURI__={core:{invoke:async(c,a)=>{window.__inv.push([c,a]);
      if(c==='carpeta_programa'||c==='elegir_carpeta')return null; if(c==='listar_dir')return []; if(c==='carpeta_borradores')return '/tmp/b';
      if(c==='existe')return false; if(c==='leer')throw new Error('no'); return null;}}};""")
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pages=[]; ctx.on('page',lambda x:pages.append(x))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor&&folio.editor.view")
    E=pg.evaluate
    web=lambda: [a['url'] for c,a in E("window.__inv") if c=='abrir_web']
    E("""async()=>{await folio.loadVault(new folio.adapters.MemoryAdapter('W',{'n.md':'Ver [la web](https://educa.jcyl.es/) y <https://example.org/a> y [correo](mailto:x@y.es)'})); await folio.open('n.md')}""")
    pg.wait_for_timeout(600)
    # 1) Editor: Alt+Enter sobre el enlace
    E("const v=folio.editor.view; const i=v.state.doc.toString().indexOf('la web'); v.dispatch({selection:{anchor:i+2}}); v.focus()")
    pg.keyboard.press('Alt+Enter'); pg.wait_for_timeout(300)
    check(web()==['https://educa.jcyl.es/'], 'Alt+Enter en el editor abre en el navegador: '+str(web()))
    # 2) Vista de lectura: clic en el enlace
    pg.locator('button', has_text='Leer').first.click(); pg.wait_for_timeout(500)
    pg.locator('a[href="https://example.org/a"]').first.click(); pg.wait_for_timeout(300)
    check(web()[-1:]==['https://example.org/a'], 'clic en la vista de lectura: '+str(web()))
    pg.locator('a[href^="mailto:"]').first.click(); pg.wait_for_timeout(300)
    check(web()[-1:]==['mailto:x@y.es'], 'enlace de correo: '+str(web()[-1:]))
    # 3) window.open de un plugin
    E("window.open('https://ejemplo.es/plugin','_blank')"); pg.wait_for_timeout(300)
    check(web()[-1:]==['https://ejemplo.es/plugin'], 'window.open de un plugin: '+str(web()[-1:]))
    check(not pages, 'no se abre ninguna ventana dentro del programa')
    check(not errs, 'sin errores '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(ok,'ok',mal,'mal')
