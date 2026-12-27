# Android: bóvedas en carpetas del móvil (permiso, selector, cambio de bóveda, copia de las notas de la app)
# y notas nuevas en la raíz de la bóveda.
from playwright.sync_api import sync_playwright
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':412,'height':860},has_touch=True,is_mobile=True).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.set_default_timeout(5000)
    pg.add_init_script(path='/home/claude/folio/tests/fake_android.js')
    pg.add_init_script("window.__interno.set('Nota de la app.md','hola'); window.__interno.set('Ideas/otra.md','x')")
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1800)
    E=pg.evaluate
    aceptar=lambda: pg.locator('.modal .btn.primary, .modal button.primary').first.click()
    # 1. Primera vez: se ofrece una carpeta
    check(pg.locator('.modal').count()==1 and 'carpeta del móvil' in pg.locator('.modal').inner_text(), 'ofrece una carpeta la primera vez')
    aceptar(); pg.wait_for_timeout(300)
    items=E("[...document.querySelectorAll('.switcher-list li')].map(x=>x.textContent)")
    check(any('Documentos/DOCText' in i for i in items) and any('Elegir otra carpeta' in i for i in items), 'propone Documentos/DOCText u otra: '+str(items))
    pg.locator('.switcher-list li').first.click(); pg.wait_for_timeout(300)
    # 2. Falta el permiso: se pide (simulado) y se concede
    check('Acceso a todos los archivos' in pg.locator('.modal').inner_text(), 'pide el permiso')
    aceptar(); pg.wait_for_timeout(700)
    check(E("window.__permiso"), 'permiso concedido')
    # 3. Ofrece copiar las notas de la app
    txt=pg.locator('.modal').inner_text() if pg.locator('.modal').count() else ''
    check('2 archivos' in txt, 'ofrece copiar las notas de la app: '+txt[:90])
    aceptar(); pg.wait_for_timeout(800)
    check(E("folio.vault.adapter.carpeta")=='/storage/emulated/0/Documents/DOCText', 'bóveda activa: Documentos/DOCText')
    check(E("folio.vault.adapter.name")=='DOCText' and pg.locator('#vault-name').inner_text()=='DOCText', 'nombre de la bóveda')
    check(set(E("folio.vault.files"))>={'Nota de la app.md','Ideas/otra.md'}, 'las notas copiadas se ven (todas, no solo las de la sesión)')
    check(E("window.__interno.has('Nota de la app.md')"), 'las originales siguen en la app')
    # 4. Nota nueva: en la raíz de la bóveda (en la carpeta del móvil)
    E("()=>{folio.commands.run('nota-suelta');}"); pg.wait_for_timeout(600)
    check(E("folio.current.doc.path")=='Sin título.md', 'nota nueva en la raíz: '+E("folio.current.doc.path"))
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:0,insert:'texto nuevo'}});}"); pg.wait_for_timeout(200); E("()=>{folio.flushAll();}"); pg.wait_for_timeout(500)
    check(E("window.__carpetas.get('/storage/emulated/0/Documents/DOCText').get('Sin título.md')")=='texto nuevo', 'se guarda en la carpeta del móvil')
    check(not E("window.__interno.has('Sin título.md')"), 'y no dentro de la app')
    # 5. Archivos externos se siguen abriendo
    E("()=>{window.__uris.set('content://mix/x', 'externo'); window.markdocsAbrirNativo({uri:'content://mix/x', nombre:'Externo.md', escritura:true})}"); pg.wait_for_timeout(900)
    check(E("folio.current.doc.path")=='Externo.md' and E("folio.vault.adapter.carpeta")!='', 'archivo externo abierto sin salir de la bóveda')
    # 6. Añadir otra carpeta con el selector y cambiar de bóveda; los cambios pendientes van a la bóveda correcta
    E("()=>{folio.open('Nota de la app.md');}"); pg.wait_for_timeout(500)
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:v.state.doc.length,insert:' cambiado'}});}"); pg.wait_for_timeout(50)
    E("()=>{folio.addVault();}"); pg.wait_for_timeout(900)
    if pg.locator('.modal').count(): aceptar(); pg.wait_for_timeout(600)   # copiar notas de la app: también
    check(E("folio.vault.adapter.carpeta")=='/storage/emulated/0/Notas', 'segunda bóveda elegida con el selector')
    check(E("window.__carpetas.get('/storage/emulated/0/Documents/DOCText').get('Nota de la app.md')")=='hola cambiado', 'lo pendiente de la bóveda anterior se guardó en su carpeta')
    check(not (E("window.__carpetas.get('/storage/emulated/0/Notas').get('Nota de la app.md')") or '').endswith('cambiado'), 'y no en la nueva')
    lista=E("folio.listaBovedas().then(l=>l.map(x=>x.name))")
    check(lista==['Notas de la app','Notas','DOCText'], 'lista de bóvedas: '+str(lista))
    # 7. Volver a las notas de la app y a la carpeta
    E("()=>{folio.listaBovedas().then(l=>l[0].abrir());}"); pg.wait_for_timeout(900)
    check(E("folio.vault.adapter.carpeta")=='' and E("window.__raizNativa()")=='', 'vuelve a las notas de la app')
    E("()=>{folio.listaBovedas().then(l=>l[2].abrir());}"); pg.wait_for_timeout(900)
    check(E("folio.vault.adapter.carpeta")=='/storage/emulated/0/Documents/DOCText', 'vuelve a la carpeta')
    # 8. Se recuerda al reiniciar la app (la carpeta activa)
    check(E("JSON.parse(localStorage.getItem('markdocs:bovedaAndroid'))")=='/storage/emulated/0/Documents/DOCText', 'recuerda la bóveda activa')
    check(not errs, 'sin errores '+str(errs[:3]))
    b.close()
print(f'{ok} ok {mal} mal')
