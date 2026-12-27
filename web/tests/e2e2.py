import subprocess, time
from playwright.sync_api import sync_playwright
SH='/home/claude/shots/'
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m)
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width':1280,'height':800}, color_scheme='dark')
  pg = ctx.new_page()
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
  U='http://localhost:8765/index.html'
  pg.goto(U); pg.wait_for_timeout(500)
  check(pg.locator('#vault-name').inner_text()=='Demostración', 'arranca con la demo')
  # --- Ajustes / atajos ---
  pg.keyboard.press('Control+Comma'); pg.wait_for_timeout(200)
  check(pg.locator('.settings').count()==1, 'Ctrl+, abre ajustes')
  pg.click('.settings-tab[data-s=atajos]'); pg.wait_for_timeout(100)
  pg.fill('.settings-search', 'negrita'); pg.wait_for_timeout(100)
  check(pg.locator('.settings-row').count()==1, 'filtro de comandos')
  pg.click('.settings-row[data-cmd=negrita] .hk-add'); pg.wait_for_timeout(100)
  pg.screenshot(path=SH+'20-grabando.png')
  pg.keyboard.press('Control+Shift+KeyB'); pg.wait_for_timeout(150)
  hk = pg.evaluate("folio.commands.hotkeys('negrita')")
  check(hk==['Mod+B','Mod+Shift+B'], f'atajo añadido: {hk}')
  # conflicto
  pg.fill('.settings-search', 'cursiva'); pg.wait_for_timeout(100)
  pg.click('.settings-row[data-cmd=cursiva] .hk-add'); pg.keyboard.press('Control+KeyO'); pg.wait_for_timeout(150)
  msg = pg.locator('.hk-message').inner_text()
  check('Apertura rápida' in msg, f'aviso de conflicto: {msg[:70]}')
  pg.screenshot(path=SH+'21-conflicto.png')
  pg.click('.hk-message button.primary'); pg.wait_for_timeout(150)
  check(pg.evaluate("folio.commands.hotkeys('abrir-rapido')")==[] and 'Mod+O' in pg.evaluate("folio.commands.hotkeys('cursiva')"), 'reasignado')
  # reservada
  pg.fill('.settings-search', 'nueva nota'); pg.wait_for_timeout(100)
  pg.click('.settings-row[data-cmd=nueva-nota] .hk-add'); pg.keyboard.press('Control+KeyN'); pg.wait_for_timeout(150)
  check('reservada' in pg.locator('.hk-message').inner_text(), 'aviso de combinación reservada')
  pg.click('.hk-message button.primary'); pg.wait_for_timeout(100)
  # inválida
  pg.click('.settings-row[data-cmd=nueva-nota] .hk-add'); pg.keyboard.press('KeyQ'); pg.wait_for_timeout(100)
  check('no vale' in pg.locator('.hk-message').inner_text(), 'rechaza tecla sin modificador')
  pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
  check(pg.locator('.settings').count()==1 and pg.locator('.hk-message').count()==0, 'Esc cancela grabación sin cerrar ajustes')
  pg.fill('.settings-search', ''); pg.wait_for_timeout(100)
  pg.screenshot(path=SH+'22-atajos.png')
  # quitar con ×
  pg.fill('.settings-search', 'negrita')
  pg.click('.settings-row[data-cmd=negrita] .hk-remove >> nth=0'); pg.wait_for_timeout(100)
  check(pg.evaluate("folio.commands.hotkeys('negrita')")==['Mod+Shift+B'], 'quitar atajo con ×')
  pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
  check(pg.locator('.settings').count()==0, 'Esc cierra ajustes')
  # usar los atajos nuevos
  pg.click('.group.is-active .cm-content'); pg.keyboard.press('Control+End'); pg.keyboard.type('\nhola'); pg.keyboard.press('Shift+Home')
  pg.keyboard.press('Control+Shift+KeyB'); pg.wait_for_timeout(50)
  check(pg.evaluate("folio.editor.view.state.doc.toString()").endswith('**hola**'), 'Ctrl+Shift+B pone negrita')
  pg.keyboard.press('Control+KeyL'); pg.wait_for_timeout(50)
  check(pg.evaluate("folio.editor.view.state.doc.toString()").endswith('- [ ] **hola**'), 'Ctrl+L crea casilla')
  pg.keyboard.press('Control+KeyL')
  check(pg.evaluate("folio.editor.view.state.doc.toString()").endswith('- [x] **hola**'), 'Ctrl+L marca casilla')
  pg.keyboard.press('Control+KeyO'); pg.wait_for_timeout(100)
  check(pg.locator('.switcher').count()==0, 'Ctrl+O ya no abre la apertura rápida (reasignado)')
  # persistencia
  pg.reload(); pg.wait_for_timeout(500)
  check(pg.evaluate("folio.commands.hotkeys('cursiva')")==['Mod+I','Mod+O'], 'atajos persisten tras recargar')
  check('Ctrl+Alt+N' in (pg.get_attribute('[data-cmd=nueva-nota]','title') or ''), f"tooltip con atajo: {pg.get_attribute('[data-cmd=nueva-nota]','title')}")
  # restaurar todos
  pg.keyboard.press('Control+Comma'); pg.click('.settings-tab[data-s=atajos]'); pg.click('text=Restaurar todos los atajos'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
  check(pg.evaluate("folio.commands.hotkeys('abrir-rapido')")==['Mod+O'], 'restaurar todos')
  pg.keyboard.press('Escape')
  # --- bóvedas y externos con OPFS ---
  r = pg.evaluate('''async () => {
    const root = await navigator.storage.getDirectory();
    for await (const [n] of root.entries()) await root.removeEntry(n, {recursive:true});
    const mk = async (dir, path, txt) => { const parts = path.split('/'); let d = dir; for (const p of parts.slice(0,-1)) d = await d.getDirectoryHandle(p,{create:true}); const w = await (await d.getFileHandle(parts.at(-1),{create:true})).createWritable(); await w.write(txt); await w.close(); return d.getFileHandle(parts.at(-1)); };
    await mk(root, 'Trabajo/Inicio.md', '# Trabajo\\n[[Actas/Acta 1]]');
    await mk(root, 'Trabajo/Actas/Acta 1.md', 'acta');
    await mk(root, 'Personal/Lista.md', '- [ ] pan');
    const ext = await mk(root, 'Descargas/notas sueltas.md', '# Externo\\ntexto');
    const dentro = await (await (await root.getDirectoryHandle('Trabajo')).getDirectoryHandle('Actas')).getFileHandle('Acta 1.md');
    const {BrowserAdapter, ExternalFile} = folio.adapters;
    await folio.loadVault(await BrowserAdapter.fromHandle(await root.getDirectoryHandle('Trabajo')));
    const out = {v1: folio.vault.name, files: folio.vault.files};
    await folio.openFile(await ExternalFile.fromHandle(ext));
    out.ext = folio.current.doc.file?.name;
    folio.editor.view.dispatch({changes:{from: folio.editor.view.state.doc.length, insert:'\\nañadido'}});
    await new Promise(r => setTimeout(r, 900));
    out.extDisk = await (await ext.getFile()).text();
    await folio.openFile(await ExternalFile.fromHandle(dentro));
    out.dentro = folio.current.doc.file ? 'externo' : folio.current.doc.path;
    await folio.loadVault(await BrowserAdapter.fromHandle(await root.getDirectoryHandle('Personal')));
    out.v2 = folio.vault.name;
    out.tabsTrasCambio = folio.allTabs().map(t => t.doc.file ? 'ext:' + t.doc.file.name : t.doc.path);
    return out;
  }''')
  for k,v in r.items(): print('   ', k, v)
  check(r['extDisk'].endswith('añadido'), 'archivo externo guardado en su sitio')
  check(r['dentro']=='Actas/Acta 1.md', 'archivo dentro de la bóveda se abre como nota')
  check(r['tabsTrasCambio']==['ext:notas sueltas.md'], 'el externo sigue abierto al cambiar de bóveda')
  pg.wait_for_timeout(200)
  pg.click('#vault-switch'); pg.wait_for_timeout(200)
  items = pg.locator('.menu-item').all_inner_texts()
  check('Trabajo' in items and 'Personal' in items, f'menú de bóvedas: {items}')
  pg.screenshot(path=SH+'23-menu-bovedas.png')
  pg.click('.menu-item:has-text("Cerrar la bóveda")'); pg.wait_for_timeout(300)
  check(pg.locator('#vault-name').inner_text()=='Sin bóveda', 'sin bóveda')
  check(pg.locator('.tab.external').count()==1, 'externo abierto sin bóveda')
  pg.screenshot(path=SH+'24-sin-boveda-externo.png')
  pg.keyboard.press('Control+Alt+KeyW'); pg.wait_for_timeout(300)
  pg.screenshot(path=SH+'25-sin-boveda.png')
  btns = pg.locator('.group.is-active .empty .link-btn').all_inner_texts()
  check(any('Trabajo' in x for x in btns), f'pantalla de inicio lista bóvedas: {btns}')
  pg.keyboard.press('Control+KeyO'); pg.wait_for_timeout(300)
  check('notas sueltas' in pg.locator('.switcher-list').inner_text(), 'Ctrl+O sin bóveda muestra externos recientes')
  pg.keyboard.press('Escape')
  pg.click('.group.is-active .empty .link-btn:has-text("Trabajo")'); pg.wait_for_timeout(400)
  check(pg.locator('#vault-name').inner_text()=='Trabajo', 'reabrir bóveda desde la lista')
  # ajustes bóvedas
  pg.keyboard.press('Control+Comma'); pg.wait_for_timeout(300)
  check(pg.locator('.settings-row').count()>=3, 'ajustes lista bóvedas y recientes')
  pg.screenshot(path=SH+'26-ajustes-bovedas.png')
  pg.keyboard.press('Escape')
  # reinicio: reabre la última bóveda automáticamente
  pg.reload(); pg.wait_for_timeout(700)
  check(pg.locator('#vault-name').inner_text()=='Trabajo', f'al recargar reabre la última bóveda: {pg.locator("#vault-name").inner_text()}')
  # solo lectura
  pg.evaluate("folio.openFile(new folio.adapters.ExternalFile({file: new File(['# RO'], 'ro.md')}))"); pg.wait_for_timeout(300)
  pg.click('.group.is-active .cm-content'); pg.keyboard.type('x'); pg.wait_for_timeout(900)
  check(pg.locator('#st-save').inner_text()=='Sin guardar', 'solo lectura no se autoguarda')
  # móvil ajustes
  m = ctx.new_page(); m.set_viewport_size({'width':400,'height':820}); m.goto(U); m.wait_for_timeout(500)
  m.keyboard.press('Control+Comma'); m.click('.settings-tab[data-s=atajos]'); m.wait_for_timeout(200)
  m.screenshot(path=SH+'27-movil-atajos.png')
  b.close()
finally:
  srv.terminate()
print('ERRORES', errs)
