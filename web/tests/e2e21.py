from playwright.sync_api import sync_playwright
import subprocess,time
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; bad=0
def check(c,m):
    global ok,bad
    if c: ok+=1; print('OK  ',m)
    else: bad+=1; print('FAIL',m)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':360,'height':780},has_touch=True,is_mobile=True,device_scale_factor=2)
    pg=c.new_page(); pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    for n in ['Bienvenida.md','Atajos de teclado.md']:
        E(f"folio.open({n!r},{{newTab:true}})"); pg.wait_for_timeout(300)
    check(not pg.locator('.group.is-active .tabs').is_visible(), 'la tira de pestañas no se ve en móvil')
    check(pg.locator('.g-titulo').first.is_visible(), 'se ve el título de la nota activa')
    t=pg.locator('.g-titulo-n').first.inner_text(); check('Atajos' in t, f'título = nota activa ({t})')
    check(pg.locator('.g-titulo-c').first.inner_text()=='2', 'contador de notas abiertas = 2')
    check(E("document.documentElement.scrollWidth")==360, 'la página no desborda en horizontal')
    # menú del título
    pg.locator('.g-titulo').first.click(); pg.wait_for_timeout(200)
    items=pg.locator('.menu button, .menu .menu-item, .menu [role=menuitem]').all_inner_texts()
    check(any('Bienvenida' in i for i in items) and any('anterior' in i.lower() for i in items), f'menú lista notas y «Nota anterior» ({items})')
    pg.locator('.menu >> text=Bienvenida').first.click(); pg.wait_for_timeout(300)
    check('Bienvenida' in pg.locator('.g-titulo-n').first.inner_text(), 'elegir una nota del menú la activa')
    E("folio.commands.run('nota-anterior')"); pg.wait_for_timeout(300)
    check('Atajos' in pg.locator('.g-titulo-n').first.inner_text(), 'volver a la nota anterior alterna')
    # panel lateral
    E("folio.toggleSidebar(false)"); pg.wait_for_timeout(300)
    check(pg.locator('#abiertas').is_visible(), 'sección «Abiertas» visible en el panel')
    check(pg.locator('.abierta').count()==2, 'dos filas abiertas')
    check(pg.locator('.abierta.on .abierta-n').inner_text().startswith('Atajos'), 'la activa está marcada')
    pg.locator('.abierta-n', has_text='Bienvenida').click(); pg.wait_for_timeout(400)
    check('Bienvenida' in pg.locator('.g-titulo-n').first.inner_text(), 'pulsar una fila abre la nota')
    check(E("document.querySelector('#app').classList.contains('side-hidden')"), 'y cierra el panel en móvil')
    E("folio.toggleSidebar(false)"); pg.wait_for_timeout(300)
    pg.locator('.abiertas-cab').click(); pg.wait_for_timeout(150)
    check(not pg.locator('.abierta').first.is_visible(), 'la sección se pliega')
    pg.locator('.abiertas-cab').click(); pg.wait_for_timeout(150)
    pg.locator('.abierta-x').last.click(); pg.wait_for_timeout(400)
    check(pg.locator('.abierta').count()==1, 'la × cierra la nota')
    # ancho del texto
    E("folio.toggleSidebar(true)"); pg.wait_for_timeout(300)
    r=E("(()=>{const c=document.querySelector('.cm-content');const s=getComputedStyle(c);return [c.getBoundingClientRect().right, s.paddingRight]})()")
    check(r[0]==360 and r[1]=='8px', f'texto a todo el ancho, margen derecho 8px ({r})')
    sh=E("getComputedStyle(document.querySelector('#rightbar')).boxShadow")
    check(sh=='none', 'sin sombra del panel derecho oculto')
    # escritorio: sin cambios
    c2=b.new_context(viewport={'width':1200,'height':800}); p2=c2.new_page(); p2.goto('http://localhost:8765/index.html'); p2.wait_for_timeout(1500)
    p2.evaluate("folio.open('Bienvenida.md')"); p2.wait_for_timeout(300)
    check(p2.locator('.group.is-active .tabs').is_visible() and not p2.locator('.g-titulo').first.is_visible() and not p2.locator('#abiertas').is_visible(), 'en escritorio siguen las pestañas')
    b.close()
srv.terminate()
print(f'\n{ok} OK, {bad} FAIL')
