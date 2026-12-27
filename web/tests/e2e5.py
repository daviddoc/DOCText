import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m)
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  pg = b.new_page(viewport={'width':1280,'height':800})
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(600)
  ed = '.group.is-active .cm-content'
  pg.evaluate("folio.editor.view.dispatch({changes:{from:0,to:folio.editor.view.state.doc.length,insert:'uno gato\\ndos gato\\ntres gato\\ncuatro'}})")
  doc = lambda: pg.evaluate("folio.editor.view.state.doc.toString()")
  nsel = lambda: pg.evaluate("folio.editor.view.state.selection.ranges.length")
  pg.click(ed); pg.keyboard.press('Control+Home')
  pg.keyboard.press('Control+Alt+ArrowDown'); pg.keyboard.press('Control+Alt+ArrowDown')
  check(nsel()==3, f'Ctrl+Alt+↓ añade cursores ({nsel()})')
  pg.keyboard.type('> ')
  check(doc().startswith('> uno gato\n> dos gato\n> tres gato'), 'escribir en tres cursores a la vez')
  pg.wait_for_timeout(300); pg.keyboard.press('Escape'); check(nsel()==1, 'Esc deja un solo cursor')
  pg.keyboard.press('Control+z')
  check(doc().startswith('uno gato\ndos'), 'deshacer revierte todos los cursores de una vez')
  # Ctrl+D
  pg.evaluate("(()=>{const v=folio.editor.view; const i=v.state.doc.toString().indexOf('gato'); v.dispatch({selection:{anchor:i, head:i+4}}); v.focus();})()")
  pg.keyboard.press('Control+KeyD'); pg.keyboard.press('Control+KeyD')
  check(nsel()==3, f'Ctrl+D añade apariciones ({nsel()})')
  pg.keyboard.type('perro')
  check(doc().count('perro')==3, 'reemplazar en todas las selecciones')
  pg.keyboard.press('Control+z')
  pg.evaluate("(()=>{const v=folio.editor.view; const i=v.state.doc.toString().indexOf('gato'); v.dispatch({selection:{anchor:i, head:i+4}}); v.focus();})()")
  pg.keyboard.press('Control+Shift+KeyL')
  check(nsel()==3, f'Ctrl+Shift+L selecciona todas ({nsel()})')
  pg.keyboard.press('Escape')
  # Ctrl+clic
  pg.keyboard.press('Control+Home')
  box = pg.locator('.group.is-active .cm-line').nth(2).bounding_box()
  pg.keyboard.down('Control'); pg.mouse.click(box['x']+5, box['y']+box['height']/2); pg.keyboard.up('Control')
  check(nsel()==2, f'Ctrl+clic añade un cursor ({nsel()})')
  pg.keyboard.press('Escape')
  # comandos de Folio con varios cursores
  pg.keyboard.press('Control+Home'); pg.keyboard.press('Control+Alt+ArrowDown')
  pg.keyboard.press('Control+KeyL')
  check(doc().startswith('- [ ] uno gato\n- [ ] dos gato'), 'Ctrl+L en varios cursores')
  # paneles con las teclas nuevas
  pg.keyboard.press('Control+Alt+KeyV'); pg.wait_for_timeout(200)
  g = pg.evaluate("folio.groups().indexOf(folio.group)")
  pg.keyboard.press('Control+Alt+PageDown'); pg.wait_for_timeout(100)
  check(pg.evaluate("folio.groups().indexOf(folio.group)")!=g, 'Ctrl+Alt+AvPág cambia de panel')
  hk = pg.evaluate("[folio.commands.hotkeys('cursor-arriba'), folio.commands.hotkeys('panel-siguiente'), folio.commands.hotkeys('seleccionar-siguiente')]")
  check(hk==[['Mod+Alt+ArrowUp'],['Mod+Alt+PageDown'],['Mod+D']], f'atajos configurables: {hk}')
  b.close()
finally:
  srv.terminate()
print('ERRORES', errs)
