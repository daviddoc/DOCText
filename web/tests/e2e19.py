import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m, flush=True)
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width':1400,'height':800}, permissions=['clipboard-read','clipboard-write']); pg = ctx.new_page()
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
  E = pg.evaluate
  # ================= secciones =================
  doc = "Intro\n\n# A\ntexto A\n\n## A1\nsub 1\n\n## A2\nsub 2\n\n# B\ntexto B\n\n```md\n# no es encabezado\n```\n"
  E("([t])=>folio.vault.write('Secc.md', t)", [doc]); pg.wait_for_timeout(300)
  E("folio.open('Secc.md')"); pg.wait_for_timeout(500)
  def cursor_en(txt): E("(t)=>{const v=folio.editor.view; const i=v.state.doc.toString().indexOf(t); v.focus(); v.dispatch({selection:{anchor:i}});}", txt) if False else E("(t)=>{const v=folio.editor.view; const i=v.state.doc.toString().indexOf(t); v.focus(); v.dispatch({selection:{anchor:i}});}", txt)
  cursor_en('texto A'); pg.keyboard.press('Control+Alt+s'); pg.wait_for_timeout(300)
  sel = E("(()=>{const v=folio.editor.view; const r=v.state.selection.main; return v.state.sliceDoc(r.from,r.to)})()")
  check(sel=="# A\ntexto A\n\n## A1\nsub 1\n\n## A2\nsub 2\n\n", f'seleccionar: «# A» con sus subencabezados ({sel!r})')
  cursor_en('## A1'); pg.keyboard.press('Control+Alt+s'); pg.wait_for_timeout(200)
  sel = E("(()=>{const v=folio.editor.view; const r=v.state.selection.main; return v.state.sliceDoc(r.from,r.to)})()")
  check(sel=="## A1\nsub 1\n\n", f'un subencabezado solo llega hasta el siguiente del mismo nivel ({sel!r})')
  cursor_en('texto B'); pg.keyboard.press('Control+Alt+s'); pg.wait_for_timeout(200)
  sel = E("(()=>{const v=folio.editor.view; const r=v.state.selection.main; return v.state.sliceDoc(r.from,r.to)})()")
  check(sel.startswith('# B') and '# no es encabezado' in sel and sel.endswith('```\n'), 'la última sección llega al final y no confunde el código con encabezados')
  cursor_en('Intro'); pg.keyboard.press('Control+Alt+s'); pg.wait_for_timeout(200)
  check(E("folio.editor.view.state.selection.main.empty") and pg.locator('.notice.show').count()==1, 'antes del primer encabezado: avisa y no selecciona')
  cursor_en('sub 2'); pg.keyboard.press('Control+Alt+x'); pg.wait_for_timeout(500)
  tex = E("folio.editor.view.state.doc.toString()")
  portap = E("navigator.clipboard.readText()")
  check('A2' not in tex and 'sub 2' not in tex and '# A\n' in tex and '## A1' in tex and '# B' in tex, 'cortar: desaparece la sección y no se toca el resto')
  check(portap=="## A2\nsub 2\n\n", f'el portapapeles lleva la sección ({portap!r})')
  pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
  check('## A2\nsub 2' in E("folio.editor.view.state.doc.toString()"), 'Ctrl+Z la devuelve')
  cursor_en('texto B'); pg.keyboard.press('Control+Alt+c'); pg.wait_for_timeout(300)
  check(E("navigator.clipboard.readText()").startswith('# B') and '# B' in E("folio.editor.view.state.doc.toString()"), 'copiar: queda en su sitio')
  # pegar en otra nota
  E("folio.vault.write('Destino.md','Destino\\n')"); pg.wait_for_timeout(200)
  E("folio.open('Destino.md')"); pg.wait_for_timeout(400)
  E("(()=>{const v=folio.editor.view; v.focus(); v.dispatch({selection:{anchor:v.state.doc.length}});})()"); pg.keyboard.press('Control+v'); pg.wait_for_timeout(300)
  check('# B\ntexto B' in E("folio.editor.view.state.doc.toString()"), 'se pega en otra nota con Ctrl+V')
  # menú contextual del esquema
  E("folio.open('Secc.md')"); pg.wait_for_timeout(400)
  E("folio.right.show('esquema')"); pg.wait_for_timeout(300)
  pg.locator('.rp-heading', has_text='A1').click(button='right'); pg.wait_for_timeout(250)
  check(pg.locator('.menu').count()>0 and 'Cortar la sección' in pg.locator('.menu').inner_text(), 'clic derecho en el esquema: menú de sección')
  pg.get_by_text('Cortar la sección').click(); pg.wait_for_timeout(400)
  check('## A1' not in E("folio.editor.view.state.doc.toString()") and E("navigator.clipboard.readText()").startswith('## A1'), 'cortar desde el esquema')
  # ================= contador =================
  E("folio.open('Contador de caracteres.md')"); pg.wait_for_timeout(700)
  check(E("folio.plugins.activos.has('contador')"), 'plugin contador cargado')
  badges = pg.locator('.cm-content .ctr').all_inner_texts(); print('   etiquetas:', badges)
  check(len(badges)==2, 'una etiqueta junto a cada bloque')
  lineas_et = pg.locator('.cm-line:has(.ctr)').all_inner_texts()
  check(all(l.replace('\n','').strip().startswith('```') for l in lineas_et), f'la etiqueta va tras las comillas de cierre ({[l[:12] for l in lineas_et]})')
  check(badges[1].startswith('67/40') or '/40' in badges[1], 'el segundo muestra n/40')
  clases = pg.locator('.cm-content .ctr').evaluate_all("els=>els.map(e=>e.className)")
  check('pasado' in clases[1] and 'verde' not in clases[1], f'pasado del máximo: {clases[1]}')
  cb = pg.locator('.cm-content .ctr.pasado').evaluate("e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).color]")
  check('224' in cb[0] and cb[1] in ('rgb(0, 0, 0)',), f'fondo rojo y letra negra ({cb})')
  # estado: poner cursor dentro del primer bloque
  E("(()=>{const v=folio.editor.view; const i=v.state.doc.toString().indexOf('Escribe aquí')+3; v.focus(); v.dispatch({selection:{anchor:i}});})()"); pg.wait_for_timeout(300)
  est = pg.locator('.ctr-estado').inner_text(); print('   estado:', est)
  check('/280' in est, 'barra de estado: n/280 con el cursor dentro del bloque')
  # con el cursor fuera de todos los bloques, la barra muestra el más cercano
  E("(()=>{const v=folio.editor.view; v.focus(); v.dispatch({selection:{anchor:0}});})()"); pg.wait_for_timeout(300)
  est2 = pg.locator('.ctr-estado').inner_text()
  check(est2.endswith('/280') and 'fuera' in pg.locator('.ctr-estado').get_attribute('class'), f'cursor fuera: la barra muestra el bloque más cercano ({est2})')
  # umbrales con textos de longitud exacta
  def probar(n, max_, esperado):
    texto = f"x\n```contador:{max_}\n{'a'*n}\n```\n"
    nombre = f'U{n}_{max_}.md'
    E("([n,t])=>folio.vault.write(n, t)", [nombre, texto]); pg.wait_for_timeout(150)
    E("(n)=>folio.open(n)", nombre); pg.wait_for_timeout(350)
    c = pg.locator('.cm-content .ctr').first.get_attribute('class')
    check(esperado in c.split() and f'{n}/{max_}' == pg.locator('.cm-content .ctr').first.inner_text(), f'{n}/{max_} → {esperado}')
  probar(0,100,'verde'); probar(59,100,'verde'); probar(60,100,'naranja'); probar(79,100,'naranja'); probar(80,100,'amarillo'); probar(89,100,'amarillo'); probar(90,100,'rojo'); probar(100,100,'rojo'); probar(101,100,'pasado')
  # saltos de línea y emoji
  E("([t])=>folio.vault.write('Emoji.md', t)", ["x\n```contador:50\nhola\n🙂ñ\n```\n"]); pg.wait_for_timeout(150)
  E("folio.open('Emoji.md')"); pg.wait_for_timeout(350)
  check(pg.locator('.cm-content .ctr').first.inner_text()=='7/50', 'cuenta caracteres reales (emoji = 1) y el salto de línea = 1 (hola, \\n, 🙂, ñ = 7)')
  # con espacio tras los dos puntos, en el editor y en lectura
  E("([t])=>folio.vault.write('Espacio.md', t)", ["```contador: 300\nAbuelo\n```\n"]); pg.wait_for_timeout(150)
  E("folio.open('Espacio.md')"); pg.wait_for_timeout(350)
  check(pg.locator('.cm-content .ctr').first.inner_text()=='6/300', 'vale «contador: 300» (con espacio): 6/300')
  E("folio.setMode('read')"); pg.wait_for_timeout(500)
  check(pg.locator('.preview .ctr').first.inner_text()=='6/300', 'y también en la vista de lectura')
  E("folio.setMode('edit')"); pg.wait_for_timeout(200)
  # bloque sin cerrar: la etiqueta va tras la última línea
  E("([t])=>folio.vault.write('SinCerrar.md', t)", ["```contador:50\nabierto\n"]); pg.wait_for_timeout(150)
  E("folio.open('SinCerrar.md')"); pg.wait_for_timeout(350)
  check(pg.locator('.cm-content .ctr').first.inner_text().startswith('7/50') or pg.locator('.cm-content .ctr').first.inner_text().startswith('8/50'), 'bloque sin cerrar: cuenta hasta el final')
  # no cuenta bloques normales ni los que están dentro de otro bloque
  E("([t])=>folio.vault.write('Ninguno.md', t)", ["```js\n```contador:5\n```\n\n```md\ntexto\n```\n"]); pg.wait_for_timeout(150)
  E("folio.open('Ninguno.md')"); pg.wait_for_timeout(350)
  check(pg.locator('.cm-content .ctr').count()==0, 'solo los bloques «contador:N» llevan contador')
  # vista de lectura
  E("folio.open('Contador de caracteres.md')"); pg.wait_for_timeout(400)
  E("folio.setMode('read')"); pg.wait_for_timeout(600)
  lect = pg.locator('.preview .ctr').all_inner_texts(); print('   lectura:', lect)
  check(len(lect)==2 and '/280' in lect[0] and '/40' in lect[1], 'vista de lectura: contador en cada bloque')
  pg.screenshot(path='/home/claude/out/contador-lectura.png', clip={'x':260,'y':40,'width':900,'height':420})
  E("folio.setMode('edit')"); pg.wait_for_timeout(300)
  check(not errs, 'sin errores de página'); print(errs[:3])
  b.close()
finally: srv.terminate()
