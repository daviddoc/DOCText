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
    txt = "# Título\n\n## Sección\n\n- uno\n- dos\n  - dos.a\n  - dos.b\n    - hondo\n- tres\n\n1. primero\n2. segundo\n\nTexto normal\n"
    E("(m)=>folio.vault.write('L.md',m)", txt)
    E("folio.open('L.md')"); pg.wait_for_timeout(300); E("folio.setMode('edit')"); pg.wait_for_timeout(500)
    V="folio.editor.view"
    def ir(linea, col=None):
        E(f"(()=>{{const v={V};const l=v.state.doc.line({linea});v.dispatch({{selection:{{anchor:l.from+({col} ?? l.length)}}}});v.focus();}})()".replace('None','null'))
    def linea(n): return E(f"{V}.state.doc.line({n}).text")
    # --- 2 espacios (por defecto) ---
    ir(13); pg.keyboard.press('Tab'); check(linea(13)=='   1. segundo', 'bajo «1. » el subnivel lleva 3 espacios y empieza en 1 ('+repr(linea(13))+')')
    pg.keyboard.press('Shift+Tab'); check(linea(13)=='2. segundo', 'Mayús+Tab lo devuelve')
    ir(6); pg.keyboard.press('Tab'); check(linea(6)=='  - dos' and linea(7)=='    - dos.a' and linea(9)=='      - hondo', 'Tab en «dos» mueve sus hijos (2 espacios)')
    pg.keyboard.press('Shift+Tab'); check(linea(6)=='- dos' and linea(9)=='    - hondo','y Mayús+Tab los devuelve')
    ir(15,5); pg.keyboard.press('Tab'); check(linea(15)=='Texto   normal','fuera de listas: 2 espacios en el cursor ('+repr(linea(15))+')')
    pg.keyboard.press('Control+z')
    # --- 4 espacios ---
    E("folio.setSangria('4')"); pg.wait_for_timeout(100)
    ir(15,5); pg.keyboard.press('Tab'); check(linea(15)=='Texto     normal','4 espacios en el cursor')
    pg.keyboard.press('Control+z')
    ir(6); pg.keyboard.press('Tab'); check(linea(6)=='    - dos' and linea(7)=='      - dos.a','Tab en lista: 4 espacios')
    pg.keyboard.press('Shift+Tab'); check(linea(6)=='- dos','Mayús+Tab')
    # --- tabulador ---
    E("folio.setSangria('tab')"); pg.wait_for_timeout(100)
    ir(6); pg.keyboard.press('Tab'); check(linea(6)=='\t- dos' and linea(7)=='\t  - dos.a','tabulador real ('+repr(linea(7))+')')
    pg.keyboard.press('Shift+Tab'); check(linea(6)=='- dos' and linea(7)=='  - dos.a','y vuelve')
    E("folio.setSangria('2')")
    # --- guías ---
    check(E("document.querySelectorAll('.cm-guias').length")==0,'sin guías por defecto')
    E("folio.setGuias(true)"); pg.wait_for_timeout(300)
    n=E("document.querySelectorAll('.cm-guias').length")
    check(n==3,'guías en las 3 líneas sangradas ('+str(n)+')')
    ir(9); pg.wait_for_timeout(200)
    st=E("[...document.querySelectorAll('.cm-guias')].map(x=>x.getAttribute('style'))")
    check(any('--guia-activa' in s for s in st),'rama del cursor resaltada')
    # --- niveles ---
    check(E("document.querySelector('.cm-encabezado')?.dataset.nivel")=='H1','marca H1 en el editor')
    vis=E("getComputedStyle(document.querySelector('.cm-encabezado'),'::before').content")
    check(vis in ('none','normal'),'oculta por defecto ('+vis+')')
    E("localStorage.setItem('folio:nivelEncabezado','\"izquierda\"')"); E("folio.setGuias(true)")
    vis=E("getComputedStyle(document.querySelector('.cm-encabezado'),'::before').content")
    check(vis=='"H1"' or vis=='attr(data-nivel)','se ve a la izquierda ('+vis+')')
    pg.screenshot(path='/tmp/editor_guias.png')
    E("folio.setMode('read')"); pg.wait_for_timeout(600)
    pv=E("getComputedStyle(document.querySelector('.preview h2'),'::before').content")
    check(pv=='"H2"','lectura: H2 ('+pv+')')
    bl=E("getComputedStyle(document.querySelector('.preview li > ul')).borderLeftStyle")
    check(bl=='solid','lectura: guía en la sublista')
    pg.screenshot(path='/tmp/lectura_guias.png')
    E("localStorage.setItem('folio:nivelEncabezado','\"final\"')"); E("folio.setGuias(true)")
    pv=E("getComputedStyle(document.querySelector('.preview h2'),'::after').content")
    check(pv=='"H2"','al final: H2 ('+pv+')')
    E("localStorage.setItem('folio:nivelEncabezado','\"no\"')"); E("folio.setGuias(false)")
    check(not errs,'sin errores '+str(errs))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
