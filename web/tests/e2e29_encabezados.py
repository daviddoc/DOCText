from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    E("(m)=>folio.vault.write('Ag.md',m)","# Agenda\n\nVer [[#-ABIERT·cur·VIBE-COD]] y [[#Notas: varias]]\n\n"+"relleno\n\n"*80+"## #-ABIERT·cur·VIBE-COD\n\nfin\n\n"+"x\n\n"*40+"## Notas: varias\n\nz\n")
    for modo in ['read','edit']:
        for i in range(2):
            E("folio.open('Ag.md')"); pg.wait_for_timeout(300); E(f"folio.setMode('{modo}')"); pg.wait_for_timeout(600)
            E("folio.group.previewEl.parentElement.scrollTop=0; folio.group.editor.view.scrollDOM.scrollTop=0"); pg.wait_for_timeout(200)
            if modo=='read': pg.locator('.preview a.wikilink').nth(i).click()
            else:
                pg.keyboard.down('Control'); pg.locator('.cm-content .cm-enlace').nth(i).click(); pg.keyboard.up('Control')
            pg.wait_for_timeout(700)
            if modo=='read': r=E("(()=>{const pane=folio.group.previewEl.parentElement;const t=pane.getBoundingClientRect().top;const el=[...folio.group.previewEl.querySelectorAll('h2,p')].find(e=>e.getBoundingClientRect().bottom>t+2);return el.textContent.slice(0,30)})()")
            else: r=E("(()=>{const v=folio.group.editor.view;return v.state.doc.lineAt(v.state.selection.main.head).text})()")
            print(modo,i,'->',r, '| aviso:', E("document.querySelector('.notice')?.textContent||''"))
