# «Compartir…» en Android: menú de los tres puntos, como texto y como archivo; no sale en el ordenador.
from pathlib import Path
from playwright.sync_api import sync_playwright
W=Path(__file__).resolve().parent.parent
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':412,'height':860},has_touch=True,is_mobile=True).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(path=str(W/'tests/fake_android.js'))
    pg.add_init_script("localStorage.setItem('folio:androidCarpetaOfrecida','true')")
    pg.goto(f'file://{W}/dist/index.html'); pg.wait_for_timeout(1800)
    E=pg.evaluate
    def abrir(nombre,texto):
        E("([n,t])=>{window.__uris.set('content://x/'+n,t); window.markdocsAbrirNativo({uri:'content://x/'+n,nombre:n,escritura:true})}",[nombre,texto]); pg.wait_for_timeout(900)
    def menu():
        E("folio.groupMenu(folio.group, document.querySelector('.cm-content'))"); pg.wait_for_timeout(150)
        return pg.locator('.menu .menu-item').all_inner_texts()
    def elegir(t): pg.locator('.menu .menu-item',has_text=t).first.click(); pg.wait_for_timeout(200)
    ult=lambda:E("(window.__compartido||[]).at(-1)")
    abrir('Acta ñ.md','# Acta\ntexto')
    m=menu(); print(m)
    check(m[:3]==['Guardar como…','Compartir…','Nota suelta nueva'],'en los tres puntos, junto a Guardar como…')
    elegir('Compartir…')
    check(pg.locator('.menu .menu-item').all_inner_texts()==['Como texto','Como archivo .md'],'da a elegir texto o archivo')
    pg.screenshot(path='/tmp/compartir.png')
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:v.state.doc.length,insert:' sin guardar'}})}")
    pg.keyboard.press('Escape'); menu(); elegir('Compartir…'); elegir('Como texto')
    check(ult()==['texto','Acta ñ','# Acta\ntexto sin guardar'],'como texto, con los cambios sin guardar')
    check(E("window.__uris.get('content://x/Acta ñ.md')")=='# Acta\ntexto','compartir no toca el original')
    menu(); elegir('Compartir…'); elegir('Como archivo')
    check(ult()==['archivo','Acta ñ.md','text/markdown','# Acta\ntexto sin guardar'],'como archivo, con su nombre')
    abrir('datos.csv','a,b\n1,2\n')
    if E("!!folio.current && !folio.current.doc.vista"):
        menu(); elegir('Compartir…'); elegir('Como archivo .csv')
        check(ult()[1:3]==['datos.csv','text/csv'],'un csv conserva su extensión')
    E("folio.notaSuelta()"); pg.wait_for_timeout(700)
    n=E("window.__compartido.length"); E("folio.commands.run('compartir')"); pg.wait_for_timeout(200)
    check(E("window.__compartido.length")==n and 'vacía' in pg.inner_text('body'),'una nota vacía avisa')
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:0,insert:'# Idea nueva\\nhola'}})}"); pg.wait_for_timeout(200)
    E("folio.commands.run('compartir')"); elegir('Como archivo')
    check(ult()[1]=='Idea nueva.md','nota suelta: nombre sacado del título ('+ult()[1]+')')
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:0,insert:'x'.repeat(200001)}})}")
    n=E("window.__compartido.length"); E("folio.commands.run('compartir')"); elegir('Como texto')
    check(E("window.__compartido.length")==n and 'demasiado larga' in pg.inner_text('body'),'texto enorme: propone el archivo')
    check(not errs,'sin errores '+str(errs[:3]))
    pg=b.new_page(); pg.goto(f'file://{W}/dist/index.html'); pg.wait_for_timeout(1500)
    pg.evaluate("folio.groupMenu(folio.group, document.body)")
    t=pg.locator('.menu').inner_text(); check('Compartir' not in t and 'Nota suelta' in t,'en el ordenador no sale')
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
