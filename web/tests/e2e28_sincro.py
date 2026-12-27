from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    partes=[]
    for i in range(40):
        partes.append(f"## Sección {i}\n\nPárrafo de la sección {i}. "+("texto largo "*40)+"\n\n- uno\n- dos\n  - tres\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nlet x = 1;\n```\n")
    E("(m)=>folio.vault.write('Largo.md',m)","# Largo\n\n"+"\n".join(partes))
    E("folio.open('Largo.md')"); pg.wait_for_timeout(500); E("folio.setMode('edit')"); pg.wait_for_timeout(500)
    def top_edit():
        return E("(()=>{const v=folio.group.editor.view;const sd=v.scrollDOM;const b=v.lineBlockAtHeight(sd.getBoundingClientRect().top-v.documentTop+2);return v.state.doc.lineAt(b.from).text.slice(0,40)})()")
    def top_read():
        return E("(()=>{const pane=folio.group.previewEl.parentElement;const t=pane.getBoundingClientRect().top;const el=[...folio.group.previewEl.querySelectorAll('h2,p,li,table,pre')].find(e=>e.getBoundingClientRect().bottom>t+2);return el.tagName+': '+el.textContent.slice(0,40)})()")
    for linea in [130, 400, 33]:
        E(f"(()=>{{const v=folio.group.editor.view;v.dispatch({{effects: window.__EV?[]:[]}});const l=v.state.doc.line({linea});v.scrollDOM.scrollTop=v.lineBlockAt(l.from).top}})()"); pg.wait_for_timeout(300)
        a=top_edit()
        E("folio.setMode('read')"); pg.wait_for_timeout(1200)
        r=top_read()
        print('EDIT→READ', repr(a),'=>',repr(r))
        E("folio.group.previewEl.parentElement.scrollTop+=937"); pg.wait_for_timeout(300)
        r=top_read()
        E("folio.setMode('edit')"); pg.wait_for_timeout(800)
        print('READ→EDIT', repr(r),'=>',repr(top_edit()))
    # split
    E("folio.setMode('split')"); pg.wait_for_timeout(1000)
    print('EDIT→SPLIT', top_edit(), '|', top_read())
    pg.screenshot(path='/tmp/t14.png')
