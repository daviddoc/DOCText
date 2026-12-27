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
    E("(m)=>folio.vault.write('Tags/#-ABIERT·cur·VIBE-COD.md',m)","# Abierto\n\nx\n\n"+"r\n\n"*60+"## Sección\n\nfin\n")
    E("(m)=>folio.vault.write('Hoy.md',m)","# Agenda\n\nA [[#-ABIERT·cur·VIBE-COD]] B [[#-ABIERT·cur·VIBE-COD#Sección]] C [[#Propio]] D [[#-ABIERT·cur·VIBE-COD|alias]]\n\n![[#-ABIERT·cur·VIBE-COD]]\n\n"+"r\n\n"*60+"## #-ABIERT·cur·VIBE-COD\n\n## Propio\n\nfin\n")
    pg.wait_for_timeout(500)
    E("folio.open('Hoy.md')"); pg.wait_for_timeout(300); E("folio.setMode('read')"); pg.wait_for_timeout(800)
    check(E("document.querySelectorAll('.preview > p a.wikilink.unresolved').length")==0,'ningún enlace sale como inexistente')
    check(E("!!document.querySelector('.preview .embed-nota .embed-cuerpo h1')"),'la incrustación ![[#-ABIERT…]] muestra la nota')
    def clic(i,modo):
        E("folio.open('Hoy.md')"); pg.wait_for_timeout(300); E(f"folio.setMode('{modo}')"); pg.wait_for_timeout(600)
        print('   scroll al abrir:', E("[folio.group.editor.view.scrollDOM.scrollTop, folio.group.previewEl.parentElement.scrollTop]"))
        E("folio.group.editor.view.scrollDOM.scrollTop=0; folio.group.previewEl.parentElement.scrollTop=0"); pg.wait_for_timeout(200)
        if modo=='read': pg.locator('.preview > p a.wikilink').nth(i).click()
        else:
            pg.keyboard.down('Control'); pg.locator('.cm-content .cm-enlace').nth(i).click(); pg.keyboard.up('Control')
        pg.wait_for_timeout(700)
        return E("folio.current.doc.path")
    for modo in ['read','edit']:
        check(clic(0,modo)=='Tags/#-ABIERT·cur·VIBE-COD.md',f'{modo}: [[#-ABIERT…]] abre la nota con ese nombre (no el encabezado)')
        check(clic(1,modo)=='Tags/#-ABIERT·cur·VIBE-COD.md',f'{modo}: [[#-ABIERT…#Sección]] abre la nota')
        if modo=='read': check(E("(()=>{const h=[...document.querySelectorAll('.preview h2')].find(x=>x.textContent==='Sección');const r=h.getBoundingClientRect();return r.top>=0&&r.top<780})()"),'read: y baja hasta «Sección»')
        else: check(E("(()=>{const v=folio.group.editor.view;return v.state.doc.lineAt(v.state.selection.main.head).text})()")=='## Sección','edit: cursor en «## Sección»')
        check(clic(2,modo)=='Hoy.md' and pg.locator('.modal-bg').count()==0,f'{modo}: [[#Propio]] sigue siendo encabezado de la propia nota')
        check(clic(3,modo)=='Tags/#-ABIERT·cur·VIBE-COD.md',f'{modo}: con alias también')
    # panel derecho
    E("folio.open('Hoy.md')"); pg.wait_for_timeout(500)
    sal=E("folio.vault && (()=>{const n=folio.index.notes.get('Hoy.md');return n.links.map(l=>[l.target, folio.vault.resolve(l.target,'Hoy.md')])})()")
    print(sal)
    check(all(r for t,r in sal if not t.startswith('#Propio')),'índice: los enlaces a la nota con «#» se resuelven')
    bl=0
    print('backlinks', bl)
    # renombrar
    E("folio.renameWithLinks('Tags/#-ABIERT·cur·VIBE-COD.md','Tags/#-CERRAD·cur·VIBE-COD.md')"); pg.wait_for_timeout(1500)
    txt=E("folio.vault.read('Hoy.md')")
    print(txt.split('\n')[2])
    check('[[#-CERRAD·cur·VIBE-COD]]' in txt and '[[#-CERRAD·cur·VIBE-COD#Sección]]' in txt and '[[#Propio]]' in txt and '[[#-CERRAD·cur·VIBE-COD|alias]]' in txt,'renombrar la nota actualiza los enlaces con «#»')
    # autocompletado
    E("folio.open('Hoy.md')"); pg.wait_for_timeout(300); E("folio.setMode('edit')"); pg.wait_for_timeout(300)
    E("(()=>{const v=folio.group.editor.view;v.dispatch({selection:{anchor:v.state.doc.length}});v.focus()})()")
    pg.keyboard.type('\n[[#-CER'); pg.wait_for_timeout(800)
    opts=E("[...document.querySelectorAll('.cm-tooltip-autocomplete li')].map(x=>x.textContent)")
    print(opts[:4])
    check(any('#-CERRAD' in o for o in opts),'autocompletado: [[#-… propone la nota con nombre de etiqueta')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(E("folio.group.editor.view.state.doc.toString().trimEnd().endsWith('[[#-CERRAD·cur·VIBE-COD]]')"),'y la inserta bien')
    check(not errs,'sin errores '+str(errs))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
