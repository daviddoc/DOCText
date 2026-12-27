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
    partes=[f"## Sección {i}\n\nPárrafo {i}. "+("texto largo "*30)+"\n\n- uno\n- dos\n\n| a | b |\n|---|---|\n| 1 | 2 |\n" for i in range(30)]
    E("(m)=>folio.vault.write('L.md',m)","# Largo\n\n"+"\n".join(partes))
    E("folio.open('L.md')"); pg.wait_for_timeout(300); E("folio.setMode('split')"); pg.wait_for_timeout(1000)
    top_ed=lambda: E("(()=>{const v=folio.group.editor.view;const sd=v.scrollDOM;const b=v.lineBlockAtHeight(sd.getBoundingClientRect().top-v.documentTop+2);return v.state.doc.lineAt(b.from).number-1})()")
    top_rd=lambda: E("(()=>{const pane=folio.group.previewEl.parentElement;const t=pane.getBoundingClientRect().top;const el=[...folio.group.previewEl.querySelectorAll('[data-sl]')].find(e=>e.getBoundingClientRect().bottom>t+2);return +el.dataset.sl})()")
    # el usuario baja el editor
    pg.mouse.move(300,400)
    for _ in range(8): pg.mouse.wheel(0,500); pg.wait_for_timeout(60)
    pg.wait_for_timeout(400)
    a,b_=top_ed(),top_rd()
    check(a>20 and abs(a-b_)<=4, f'rueda en el editor: la lectura le sigue (editor {a}, lectura {b_})')
    pg.mouse.move(800,400)
    for _ in range(6): pg.mouse.wheel(0,600); pg.wait_for_timeout(60)
    pg.wait_for_timeout(400)
    a2,b2=top_ed(),top_rd()
    check(b2>b_ and abs(a2-b2)<=4, f'rueda en la lectura: el editor le sigue (editor {a2}, lectura {b2})')
    cur=E("folio.group.editor.view.state.selection.main.head")
    check(cur==0,'el cursor no se mueve')
    for _ in range(40): pg.mouse.wheel(0,2000); pg.wait_for_timeout(30)
    pg.wait_for_timeout(400)
    check(E("(()=>{const sd=folio.group.editor.view.scrollDOM;return sd.scrollTop+sd.clientHeight>=sd.scrollHeight-4})()"),'al final de la lectura, el editor también al final')
    E("(()=>{localStorage.setItem('x','1')})()")
    E("folio.setMode('edit')"); pg.wait_for_timeout(300)
    check(not errs,'sin errores '+str(errs))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
