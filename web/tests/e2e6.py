import subprocess, time
from playwright.sync_api import sync_playwright
SH='/home/claude/shots/'
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m)
TABLA = "# Notas\\n\\nTexto antes.\\n\\n| Nombre | Nota | Grupo |\\n|---|---:|---|\\n| Ana | 7,5 | B |\\n| Luis | 10 | A |\\n| Eva | 9 | A |\\n| Juan | 6 | C |\\n\\nTexto después."
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width':1360,'height':820}, color_scheme='dark', permissions=['clipboard-read','clipboard-write'])
  pg = ctx.new_page()
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(600)
  v = "folio.editor.view"
  doc = lambda: pg.evaluate(f"{v}.state.doc.toString()")
  def poner(texto, buscar):
    pg.evaluate("""([t, q]) => { const v = folio.editor.view; v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}}); const i = v.state.doc.toString().indexOf(q); if (i < 0) throw new Error('no encontrado: ' + q); v.dispatch({selection:{anchor:i}}); v.focus(); }""", [texto, buscar])
    pg.wait_for_timeout(150)
  tabla = lambda: [l for l in doc().split('\n') if l.startswith('|')]
  sel = lambda: pg.evaluate(f"(()=>{{const s={v}.state; return s.sliceDoc(s.selection.main.from, s.selection.main.to)}})()")
  tb = '.group.is-active .cm-table-toolbar'
  poner(TABLA.replace('\\n','\n'), 'Texto antes')
  check(not pg.locator(tb).is_visible(), 'sin barra fuera de la tabla')
  poner(TABLA.replace('\\n','\n'), 'Luis')
  check(pg.locator(tb).is_visible(), 'barra visible con el cursor en la tabla')
  bb = pg.locator(tb).bounding_box(); fila = pg.locator('.group.is-active .cm-line:has-text("| Nombre")').bounding_box()
  check(bb['y'] + bb['height'] <= fila['y'] + 2, f'la barra queda encima de la tabla ({bb["y"]+bb["height"]:.0f} <= {fila["y"]:.0f})')
  pg.screenshot(path=SH+'50-barra-tabla.png')
  # Tab
  pg.keyboard.press('Tab')
  check(sel()=='10', f'Tab salta a la celda siguiente y la selecciona ({sel()!r})')
  check(tabla()[0]=='| Nombre | Nota | Grupo |' and tabla()[1]=='| ------ | ---: | ----- |', f'y alinea la tabla: {tabla()[:2]}')
  pg.keyboard.type('8'); pg.keyboard.press('Shift+Tab')
  check(sel()=='Luis', 'Shift+Tab vuelve atrás')
  check('| Luis   |    8 | A     |' in doc(), 'columna alineada a la derecha respetada')
  # Tab al final crea fila
  poner(doc(), 'Juan'); pg.keyboard.press('Tab'); pg.keyboard.press('Tab'); pg.keyboard.press('Tab')
  check(len(tabla())==7, f'Tab en la última celda crea una fila ({len(tabla())})')
  pg.keyboard.type('Rosa'); pg.keyboard.press('Enter'); pg.wait_for_timeout(50)
  check(len(tabla())==8, 'Intro baja a una fila nueva')
  pg.keyboard.press('Enter'); pg.wait_for_timeout(50)
  check(len(tabla())==7 and not pg.evaluate(f"{v}.state.doc.lineAt({v}.state.selection.main.head).text.startsWith('|')"), 'Intro en una fila vacía sale de la tabla')
  # botones
  poner(doc(), 'Eva')
  pg.click(f'{tb} button[data-op=rowBelow]')
  check(len(tabla())==8 and tabla()[5].replace(' ','')=='||||', f'insertar fila abajo: {tabla()[5]}')
  pg.click(f'{tb} button[data-op=deleteRow]')
  check(len(tabla())==7, 'eliminar fila')
  pg.click(f'{tb} button[data-op=colRight]')
  check(tabla()[0].count('|')==5, 'insertar columna a la derecha')
  pg.keyboard.type('Extra')
  pg.click(f'{tb} button[data-op=deleteCol]')
  check(tabla()[0].count('|')==4 and 'Extra' not in doc(), 'eliminar columna')
  poner(doc(), 'Juan')
  pg.click(f'{tb} button[data-op=duplicateRow]')
  check(doc().count('Juan')==2, 'duplicar fila')
  pg.keyboard.press('Control+z')
  # ordenar por nota (numérico con coma)
  poner(doc(), '7,5')
  pg.click(f'{tb} button[data-op=sortToggle]')
  notas = [l.split('|')[2].strip() for l in tabla()[2:]]
  check(notas[:5]==['6','7,5','8','9','Rosa'[:0] or notas[4]] and notas[0]=='6' and notas[1]=='7,5', f'ordenar A→Z numérico: {notas}')
  pg.click(f'{tb} button[data-op=sortToggle]')
  notas2 = [l.split('|')[2].strip() for l in tabla()[2:]]
  check(notas2[0]=='9' and notas2[-1]=='', f'segunda vez Z→A (vacías al final): {notas2}')
  # menú ⋯
  pg.click(f'{tb} button[data-op=more]'); pg.wait_for_timeout(100)
  pg.screenshot(path=SH+'51-menu-tabla.png')
  pg.click('.cm-table-menu .menu-item:has-text("Centrar columna")'); pg.wait_for_timeout(100)
  check(':--:' in tabla()[1] or ':-' in tabla()[1].split('|')[2], f'centrar columna: {tabla()[1]}')
  # atajos de tabla
  poner(doc(), 'Ana')
  pg.keyboard.press('Control+Enter')
  check(len(tabla())==8, 'Ctrl+Intro inserta fila abajo')
  pg.keyboard.press('Control+z')
  pg.keyboard.press('Alt+Shift+ArrowRight')
  check(tabla()[0].split('|')[1].strip()=='Nota', f'Alt+Shift+→ mueve la columna: {tabla()[0]}')
  pg.keyboard.press('Control+z')
  # filtro
  poner(doc(), 'Luis')
  pg.click(f'{tb} button[data-op=filter]'); pg.keyboard.type('an')
  pg.wait_for_timeout(150)
  cuenta = pg.locator(f'{tb} .tt-count').inner_text()
  vis = pg.locator('.group.is-active .cm-line').all_inner_texts()
  check('de 5 filas' in cuenta, f'contador del filtro: {cuenta}')
  check(not any('Luis' in x for x in vis) and any('Ana' in x for x in vis), 'el filtro oculta filas sin borrarlas')
  check('Luis' in doc(), 'Luis sigue en el texto')
  pg.screenshot(path=SH+'52-filtro.png')
  pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
  vis = pg.locator('.group.is-active .cm-line').all_inner_texts()
  check(any('Luis' in x for x in vis) and not pg.locator(f'{tb}.filtered').count(), 'Esc quita el filtro')
  # salir de la tabla quita el filtro
  pg.click(f'{tb} button[data-op=filter]'); pg.keyboard.type('zzz'); pg.wait_for_timeout(100)
  pg.evaluate(f"{v}.focus(); {v}.dispatch({{selection:{{anchor:0}}}})"); pg.wait_for_timeout(200)
  check(pg.evaluate(f"{v}.state.doc.toString()").count('|')>10 and any('Luis' in x for x in pg.locator('.group.is-active .cm-line').all_inner_texts()), 'al salir de la tabla vuelve a verse todo')
  # pegar desde Excel (TSV) fuera de la tabla
  poner('Antes\n\nDespués', 'Antes'); pg.keyboard.press('End'); pg.keyboard.press('Enter')
  pg.evaluate(f"""(()=>{{const dt=new DataTransfer(); dt.setData('text/plain','Curso\\tHoras\\tModalidad\\nIA aplicada\\t30\\tOnline\\n"Robótica\\neducativa"\\t20\\tPresencial\\n'); {v}.contentDOM.dispatchEvent(new ClipboardEvent('paste',{{clipboardData:dt, bubbles:true, cancelable:true}}));}})()""")
  pg.wait_for_timeout(100)
  t = tabla()
  print('     ', t)
  check(len(t)==4 and t[0].startswith('| Curso') and 'Robótica<br>educativa' in t[3], 'pegar celdas de Excel crea una tabla alineada')
  # pegar HTML dentro de una tabla
  poner(doc(), 'IA aplicada')
  pg.evaluate(f"""(()=>{{const dt=new DataTransfer(); dt.setData('text/html','<table><tr><td>Datos</td><td>40</td></tr><tr><td>Música</td><td>15</td></tr></table>'); dt.setData('text/plain','Datos\\t40\\nMúsica\\t15'); {v}.contentDOM.dispatchEvent(new ClipboardEvent('paste',{{clipboardData:dt, bubbles:true, cancelable:true}}));}})()""")
  pg.wait_for_timeout(100)
  t = tabla()
  check(len(t)==4 and 'Datos' in t[2] and '40' in t[2] and 'Música' in t[3] and 'Presencial' in t[3], f'pegar dentro de una tabla sobrescribe desde la celda (como Excel): {t}')
  # copiar para Excel
  pg.evaluate("folio.commands.run('tabla-copiar-excel')"); pg.wait_for_timeout(200)
  clip = pg.evaluate("navigator.clipboard.readText()")
  check(clip.startswith('Curso\tHoras\tModalidad\nDatos\t40'), f'copiar para Excel: {clip[:40]!r}')
  # comandos en la paleta y atajos configurables
  n = pg.evaluate("folio.commands.all().filter(c=>c.id.startsWith('tabla-')).length")
  check(n>=17, f'{n} comandos de tabla en la paleta')
  # tabla larga: barra fija arriba
  filas = '\n'.join(f'| fila {i} | {i} |' for i in range(80))
  poner(f'| A | B |\n|---|---|\n{filas}\n\nfin', 'fila 60')
  pg.evaluate(f"{v}.dispatch({{effects: folio.editor.view.constructor.scrollIntoView({v}.state.selection.main.head, {{y:'center'}})}})"); pg.wait_for_timeout(300)
  bb = pg.locator(tb).bounding_box(); sc = pg.locator('.group.is-active .cm-scroller').bounding_box()
  check(pg.locator(tb).is_visible() and abs(bb['y'] - sc['y']) < 12, f'en tablas largas la barra se queda arriba ({bb["y"]:.0f} vs {sc["y"]:.0f})')
  pg.screenshot(path=SH+'53-tabla-larga.png')
  # móvil
  m = ctx.new_page(); m.set_viewport_size({'width':400,'height':820}); m.goto('http://localhost:8765/index.html'); m.wait_for_timeout(600)
  m.evaluate("""([t]) => { const v = folio.editor.view; v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}}); const i = v.state.doc.toString().indexOf('Luis'); v.dispatch({selection:{anchor:i}}); v.focus(); }""", [TABLA.replace('\\n','\n')])
  m.wait_for_timeout(300); m.screenshot(path=SH+'54-movil-tabla.png')
  b.close()
finally:
  srv.terminate()
print('ERRORES', errs)
