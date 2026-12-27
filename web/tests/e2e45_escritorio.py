from playwright.sync_api import sync_playwright
import json
M=open('/home/claude/folio/examples/plugins/contador/manifest.json').read(); J=open('/home/claude/folio/examples/plugins/contador/main.js').read()
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1280,'height':800}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(path='/home/claude/folio/tests/fake_tauri.js')
    pg.add_init_script("(([m,j])=>{const f=window.__fs; f.set('D:/OneDrive/Notas/Inicio.md','# Inicio\\n\\nVer [[Otra]]'); f.set('D:/OneDrive/Notas/Sub/Otra.md','# Otra'); f.set('D:/OneDrive/Notas/.folio/plugins/contador/manifest.json',m); f.set('D:/OneDrive/Notas/.folio/plugins/contador/main.js',j); f.set('D:/OneDrive/Notas/.folio/plugins.json','{\"enabled\":[\"contador\"]}'); if(!localStorage.getItem('markdocs:bovedas-escritorio')) localStorage.setItem('markdocs:bovedas-escritorio', JSON.stringify(['D:/OneDrive/Notas']));})("+json.dumps([M,J])+")")
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1800)
    E=pg.evaluate
    check(E("folio.vault && folio.vault.adapter.kind")=='tauri','arranca con la última bóveda del .exe')
    check(sorted(E("folio.vault.files"))==['Inicio.md','Sub/Otra.md'],'lista los archivos')
    check({'contador','agenda','exportar'}<=set(E("[...folio.plugins.activos.keys()]")),'migra .folio y carga los plugins')
    check(E("[...window.__fs.keys()].some(k=>k.includes('/.doctext/plugins/contador'))") and not E("[...window.__fs.keys()].some(k=>k.includes('/.folio/'))"),'.folio → .doctext en el disco')
    E("folio.open('Inicio.md')"); pg.wait_for_timeout(400)
    E("folio.editor.view.dispatch({changes:{from:folio.editor.view.state.doc.length,insert:'\\nnuevo'}})"); E("folio.flushAll()"); pg.wait_for_timeout(600)
    check('nuevo' in E("window.__fs.get('D:/OneDrive/Notas/Inicio.md')"),'guarda en el disco')
    E("folio.setMode('read')"); pg.wait_for_timeout(500); pg.locator('.preview a.wikilink').first.click(); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Sub/Otra.md','enlaces')
    E("folio.addVault()"); pg.wait_for_timeout(1200)
    check(E("folio.vault.adapter.raiz")=='C:/Bovedas/Nueva','«Añadir carpeta como bóveda…» con el diálogo de Windows')
    check(E("JSON.parse(localStorage.getItem('markdocs:bovedas-escritorio'))[0]")=='C:/Bovedas/Nueva','se recuerda')
    pg.locator('#vault-name').click(); pg.wait_for_timeout(300)
    labs=E("[...document.querySelectorAll('.menu .menu-item, .menu button')].map(x=>x.textContent)")
    check(any('Notas' in l for l in labs),'el menú de bóvedas lista las recientes')
    pg.keyboard.press('Escape')
    # nota suelta sin bóveda: archivo en DOCText_datos/Borradores; Guardar como → archivo del disco
    E("folio.closeVault()"); pg.wait_for_timeout(600)
    E("folio.commands.run('nota-suelta')"); pg.wait_for_timeout(500)
    pg.keyboard.type('Lista de la compra'); pg.wait_for_timeout(1000)
    check(E("window.__fs.get('C:/Apps/DOCText_datos/Borradores/Sin título.md')")=='Lista de la compra','.exe: el borrador va junto al ejecutable')
    pg.keyboard.press('Control+s'); pg.wait_for_timeout(900)
    check(E("window.__fs.get('C:/Users/david/Documents/Lista de la compra.md')")=='Lista de la compra','Guardar como con el diálogo de Windows')
    check(not E("window.__fs.has('C:/Apps/DOCText_datos/Borradores/Sin título.md')"),'el borrador se borra')
    pg.keyboard.type(' y pan'); pg.wait_for_timeout(1000)
    check(E("window.__fs.get('C:/Users/david/Documents/Lista de la compra.md')")=='Lista de la compra y pan','se sigue editando el archivo guardado')
    check(not errs,'sin errores '+str(errs[:3]))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
