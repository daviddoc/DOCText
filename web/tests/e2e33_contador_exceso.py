from playwright.sync_api import sync_playwright
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    print('plugin activo:', E("[...folio.plugins.activos.keys()]"))
    E("(m)=>folio.vault.write('C.md',m)","```contador:10\nHola mundo 😀 extra\nsigue\n```\n\n```contador:50\ncorto\n```\n")
    E("folio.open('C.md')"); pg.wait_for_timeout(300); E("folio.setMode('edit')"); pg.wait_for_timeout(600)
    ex=E("[...document.querySelectorAll('.cm-content .ctr-exceso')].map(x=>x.textContent).join('|')")
    print(repr(ex))
    check(ex.replace('|','\n').startswith(' 😀 extra') and 'sigue' in ex,'editor: lo que pasa de 10 caracteres va en rojo')
    check(E("document.querySelectorAll('.cm-content .ctr-exceso').length")>0 and 'corto' not in ex,'el bloque que no se pasa no se marca')
    E("folio.setMode('read')"); pg.wait_for_timeout(800)
    rx=E("[...document.querySelectorAll('.preview .ctr-exceso')].map(x=>x.textContent).join('|')")
    check(rx==' 😀 extra\nsigue','lectura: también ('+repr(rx)+')')
    check(not errs,'sin errores '+str(errs))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
