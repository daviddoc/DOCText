from playwright.sync_api import sync_playwright
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
FAKE = """
window.__guardados = {};
window.showSaveFilePicker = async (o) => {
  const name = window.__nombreElegido || o.suggestedName; window.__sugerido = o.suggestedName;
  return { kind: 'file', name,
    getFile: async () => new File([window.__guardados[name] || ''], name),
    createWritable: async () => ({ write: async (t) => { window.__guardados[name] = t; }, close: async () => {} }),
    queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    isSameEntry: async (h) => h?.name === name };
};
"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1280,'height':800})
    ctx.add_init_script(FAKE)
    pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    V="folio.editor.view"
    # --- con bóveda: va a la raíz de la bóveda ---
    E("folio.commands.run('nota-suelta')"); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Sin título.md','con bóveda: nota en la raíz de la bóveda')
    E("folio.closeTab()"); pg.wait_for_timeout(400)
    check('Sin título.md' not in E("folio.vault.files"),'cerrada vacía: se borra')
    E("folio.commands.run('nota-suelta')"); pg.wait_for_timeout(400)
    pg.keyboard.type('# Idea para el curso\nTexto'); pg.wait_for_timeout(900)
    check(E("folio.vault.files.includes('Sin título.md')"),'con texto: se queda')
    E("folio.commands.run('guardar-como')"); pg.wait_for_timeout(800)
    check(E("window.__sugerido")=='Idea para el curso.md','propone el nombre del título ('+str(E("window.__sugerido"))+')')
    check(E("window.__guardados['Idea para el curso.md']")=='# Idea para el curso\nTexto','guardado en el archivo elegido')
    check(E("folio.current.doc.file?.name")=='Idea para el curso.md','se sigue editando el archivo guardado')
    check(not E("folio.vault.files.includes('Sin título.md')"),'el borrador de la bóveda desaparece')
    pg.keyboard.type(' más'); pg.wait_for_timeout(1000)
    check(E("window.__guardados['Idea para el curso.md']").endswith('Texto más'),'los cambios van al archivo guardado')
    # --- sin bóveda: borrador local ---
    E("folio.closeVault()"); pg.wait_for_timeout(600)
    E("folio.commands.run('nota-suelta')"); pg.wait_for_timeout(500)
    check(E("folio.current.doc.file?.borrador")==True and E("folio.docTitle(folio.current.doc)")=='Sin título','sin bóveda: borrador local «Sin título»')
    pg.keyboard.type('Apuntes de la reunión'); pg.wait_for_timeout(1000)
    E("folio.commands.run('nota-suelta')"); pg.wait_for_timeout(500)
    check(E("folio.docTitle(folio.current.doc)")=='Sin título 2','el segundo se llama «Sin título 2»')
    E("folio.closeTab()"); pg.wait_for_timeout(400)
    # recargar: sigue ahí
    pg.reload(); pg.wait_for_timeout(1800)
    if E("!!folio.vault"): E("folio.closeVault()"); pg.wait_for_timeout(600)
    btns=E("[...document.querySelectorAll('.link-btn')].map(b=>b.textContent)")
    check(any('Sin título' == x for x in btns) and not any('Sin título 2' in x for x in btns),'tras recargar: en la pantalla de inicio (la vacía no) '+str(btns))
    E("[...document.querySelectorAll('.link-btn')].find(b=>b.textContent==='Sin título').click()"); pg.wait_for_timeout(600)
    check(E(f"{V}.state.doc.toString()")=='Apuntes de la reunión','se abre con su texto')
    # contador sin bóveda
    E("(()=>{const v=folio.editor.view;v.dispatch({changes:{from:v.state.doc.length,insert:'\\n```contador:50\\nhola\\n```'}})})()"); pg.wait_for_timeout(500)
    check(E("document.querySelector('.cm-content .ctr')?.textContent")=='4/50','el contador funciona sin bóveda')
    # Ctrl+S → guardar como
    E("window.__nombreElegido='Reunión.md'")
    pg.keyboard.press('Control+s'); pg.wait_for_timeout(900)
    check(E("window.__guardados['Reunión.md']||''").startswith('Apuntes de la reunión'),'Ctrl+S en la nota suelta: guardar como')
    check(E("folio.current.doc.file?.borrador")!=True and E("folio.current.doc.file?.name")=='Reunión.md','ahora es el archivo')
    left=E("(async()=>{const {listaBorradores}=await import('/dev/null').catch(()=>({}));return null})()")
    pg.reload(); pg.wait_for_timeout(1800)
    if E("!!folio.vault"): E("folio.closeVault()"); pg.wait_for_timeout(600)
    btns=E("[...document.querySelectorAll('.link-btn')].map(b=>b.textContent)")
    check(not any(x.startswith('Sin título') for x in btns),'el borrador ya no está '+str(btns))
    check(not errs,'sin errores '+str(errs))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
