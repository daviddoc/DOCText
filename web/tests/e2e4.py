import subprocess, time
from playwright.sync_api import sync_playwright
SH='/home/claude/shots/'
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m)
ngroups = lambda pg: pg.locator('#workspace .group').count()
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width':1440,'height':860}, color_scheme='dark')
  pg = ctx.new_page()
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
  U='http://localhost:8765/index.html'
  pg.goto(U); pg.wait_for_function('folio.index && folio.index.ready')
  pg.click('.group.is-active .cm-content')
  pg.keyboard.press('Control+Alt+KeyV'); pg.wait_for_timeout(300)
  check(ngroups(pg)==2, 'Ctrl+Alt+V divide a la derecha')
  check(pg.evaluate("folio.groups().map(g=>g.tabs[g.active]?.doc.path)")==['Bienvenida.md','Bienvenida.md'], 'la nota se abre también en el panel nuevo')
  check(pg.evaluate("folio.groups().indexOf(folio.group)")==1, 'el panel nuevo queda activo')
  # sincronización
  pg.keyboard.press('Control+End'); pg.keyboard.type('\nEscrito en el panel 2'); pg.wait_for_timeout(200)
  t1 = pg.evaluate("folio.groups()[0].editor.view.state.doc.toString()")
  check(t1.endswith('Escrito en el panel 2'), 'lo escrito en un panel aparece en el otro')
  pg.wait_for_timeout(900)
  check(pg.evaluate("folio.vault.read('Bienvenida.md')").endswith('Escrito en el panel 2'), 'y se guarda')
  # deshacer en el panel 1 también deshace? (cada panel tiene su historial) -> el texto sigue igual en ambos
  # otra nota en el panel 2
  pg.keyboard.press('Control+o'); pg.wait_for_selector('.switcher'); pg.keyboard.type('atajos'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
  check(pg.evaluate("folio.groups().map(g=>g.tabs[g.active]?.doc.path)")==['Bienvenida.md','Atajos de teclado.md'], 'cada panel muestra su nota')
  # dividir abajo
  pg.keyboard.press('Control+o'); pg.wait_for_selector('.switcher'); pg.keyboard.type('ideas'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
  pg.keyboard.press('Control+Alt+KeyH'); pg.wait_for_timeout(300)
  check(ngroups(pg)==3, 'Ctrl+Alt+H divide abajo')
  lay = pg.evaluate("JSON.stringify(folio.layout.serialize(g=>g.id))")
  check('"d":"row"' in lay and '"d":"col"' in lay, f'distribución fila + columna: {lay}')
  pg.locator('.group').nth(0).locator('.mode-switch button[data-mode=read]').click(); pg.wait_for_timeout(200)
  check(pg.evaluate("folio.groups().map(g=>g.mode)")[0]=='read' and pg.evaluate("folio.groups().map(g=>g.mode)")[1]=='edit', 'cada panel tiene su modo')
  pg.screenshot(path=SH+'40-tres-paneles.png')
  # arrastrar pestaña del panel 3 a la barra del panel 1
  src = pg.locator('.group').nth(2).locator('.tab').first
  dst = pg.locator('.group').nth(0).locator('.tabs')
  src.drag_to(dst); pg.wait_for_timeout(300)
  check(ngroups(pg)==2, f'al arrastrar la única pestaña, el panel vacío se cierra ({ngroups(pg)})')
  check(pg.evaluate("folio.groups()[0].tabs.map(t=>t.doc.path)")==['Bienvenida.md','Proyectos/Ideas.md'], f"pestaña movida al panel 1: {pg.evaluate('folio.groups()[0].tabs.map(t=>t.doc.path)')}")
  # arrastrar al borde inferior del panel 2 → divide abajo
  src = pg.locator('.group').nth(0).locator('.tab').nth(1)
  body = pg.locator('.group').nth(1).locator('.group-body')
  bb = body.bounding_box()
  src.drag_to(body, target_position={'x': bb['width']/2, 'y': bb['height']-20}); pg.wait_for_timeout(300)
  check(ngroups(pg)==3, 'arrastrar al borde inferior divide ese panel')
  lay2 = pg.evaluate("JSON.stringify(folio.layout.serialize(g=>g.tabs.map(t=>t.doc.path)))")
  check('"d":"col"' in lay2 and 'Ideas' in lay2, f'nuevo panel con la pestaña: {lay2}')
  # reordenar en la misma barra
  pg.locator('.group').nth(0).locator('.tab').first.click()
  # separador
  d = pg.locator('.divider-row').first; db = d.bounding_box()
  pg.mouse.move(db['x']+0.5, db['y']+200); pg.mouse.down(); pg.mouse.move(db['x']-150, db['y']+200, steps=5); pg.mouse.up(); pg.wait_for_timeout(200)
  sizes = pg.evaluate("folio.layout.root.sizes")
  check(sizes[0] < 0.45, f'el separador cambia el tamaño: {sizes}')
  # recargar: se recupera la distribución
  pg.wait_for_timeout(300)
  antes = pg.evaluate("JSON.stringify(folio.layout.serialize(g=>({t:g.tabs.map(t=>t.doc.path), m:g.mode})))")
  pg.reload(); pg.wait_for_function('folio.index && folio.index.ready'); pg.wait_for_timeout(400)
  despues = pg.evaluate("JSON.stringify(folio.layout.serialize(g=>({t:g.tabs.map(t=>t.doc.path), m:g.mode})))")
  check(antes==despues, f'la distribución se recupera al recargar')
  check(abs(pg.evaluate("folio.layout.root.sizes")[0]-sizes[0])<0.01, 'y los tamaños')
  # panel siguiente
  g0 = pg.evaluate("folio.groups().indexOf(folio.group)")
  pg.keyboard.press('Control+Alt+PageDown'); pg.wait_for_timeout(100)
  check(pg.evaluate("folio.groups().indexOf(folio.group)")==(g0+1)%3, 'Ctrl+Alt+AvPág pasa al panel siguiente')
  # cerrar panel por menú
  pg.locator('.group.is-active .g-menu').click(); pg.click('.menu-item:has-text("Cerrar este panel")'); pg.wait_for_timeout(300)
  check(ngroups(pg)==2, 'cerrar panel desde el menú')
  pg.keyboard.press('Control+p'); pg.keyboard.type('juntar'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
  check(ngroups(pg)==1, 'juntar todos los paneles')
  # --- enlaces al renombrar ---
  pg.keyboard.press('Control+o'); pg.wait_for_selector('.switcher'); pg.keyboard.type('bienv'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
  pg.keyboard.press('Control+Alt+KeyV'); pg.wait_for_timeout(300)
  pg.keyboard.press('Control+o'); pg.wait_for_selector('.switcher'); pg.keyboard.type('atajos'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
  pg.keyboard.press('F2'); pg.wait_for_selector('.dialog-input'); pg.keyboard.press('Control+a'); pg.keyboard.type('Atajos'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
  bien = pg.evaluate("folio.groups()[0].editor.view.state.doc.toString()")
  check('[[Atajos]]' in bien and '[[Atajos de teclado]]' not in bien, 'renombrar actualiza el enlace en la nota abierta')
  check('[[Atajos]]' in pg.evaluate("folio.vault.read('Bienvenida.md')"), 'y lo guarda en disco')
  check(pg.locator('.notice').inner_text().startswith('Enlaces actualizados: 1'), f"aviso: {pg.locator('.notice').inner_text()}")
  # md link + carpeta
  pg.evaluate("folio.vault.write('Indice.md', 'Ver [ideas](Proyectos/Ideas.md) y [[Proyectos/Plan DOCText#Fase 1|plan]] y [[Ideas]]\\n`[[Proyectos/Ideas]]` en código')"); pg.wait_for_timeout(300)
  pg.click('.tree-row.folder[data-path=Proyectos]', button='right'); pg.click('.menu-item:has-text("Renombrar")')
  pg.keyboard.press('Control+a'); pg.keyboard.type('Trabajo'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
  ind = pg.evaluate("folio.vault.read('Indice.md')")
  print('     ', repr(ind))
  check('[ideas](Trabajo/Ideas.md)' in ind and '[[Trabajo/Plan DOCText#Fase 1|plan]]' in ind and '[[Ideas]]' in ind, 'mover carpeta actualiza enlaces por ruta y Markdown')
  check('`[[Proyectos/Ideas]]`' in ind, 'no toca enlaces dentro de código')
  diario = pg.evaluate("folio.vault.read('Diario/2026-12-06.md')")
  check('[[Trabajo/Plan DOCText|DOCText]]' in diario, 'enlace con alias actualizado')
  plan = pg.evaluate("folio.vault.read('Trabajo/Plan DOCText.md')")
  check('[[Trabajo/Ideas|las ideas]]' in plan, 'enlace dentro de la carpeta movida actualizado')
  # desactivar ajuste
  pg.evaluate("localStorage.setItem('folio:actualizarEnlaces','false')")
  pg.click('.tree-row[data-path=Indice\\.md]', button='right'); pg.click('.menu-item:has-text("Renombrar")')
  pg.keyboard.press('Control+a'); pg.keyboard.type('Indice2'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
  pg.evaluate("localStorage.setItem('folio:actualizarEnlaces','true')")
  check(pg.evaluate("folio.vault.files.includes('Indice2.md')"), 'renombrar con el ajuste desactivado')
  pg.screenshot(path=SH+'41-dos-paneles.png')
  # --- arrastrar al menú y abrir a la derecha desde el explorador
  pg.click('.tree-row[data-path="Atajos.md"]', button='right'); pg.click('.menu-item:has-text("Abrir a la derecha")'); pg.wait_for_timeout(300)
  check(ngroups(pg)==3, 'explorador: abrir a la derecha')
  # móvil
  m = ctx.new_page(); m.set_viewport_size({'width':400,'height':820}); m.goto(U); m.wait_for_timeout(700)
  m.evaluate("folio.splitGroup(folio.group, 'right'); folio.splitGroup(folio.group, 'down')"); m.wait_for_timeout(300)
  vis = m.evaluate("[...document.querySelectorAll('#workspace .group')].filter(g=>g.offsetParent!==null).length")
  check(vis==1, f'móvil: solo se ve un panel ({vis})')
  txt = m.locator('.group.is-active .g-cycle').inner_text()
  check(txt.endswith('/3'), f'móvil: selector de panel {txt}')
  m.locator('.group.is-active .g-cycle').click(); m.wait_for_timeout(200)
  check(m.evaluate("folio.groups().indexOf(folio.group)")!=-1 and m.locator('.group.is-active .g-cycle').inner_text()!=txt, 'móvil: cambiar de panel')
  m.screenshot(path=SH+'42-movil-paneles.png')
  b.close()
finally:
  srv.terminate()
print('ERRORES', errs)
