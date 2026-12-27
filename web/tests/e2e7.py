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
  largo = 'palabra ' * 120
  pg.evaluate("([t]) => { const v = folio.editor.view; v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}}); v.focus(); }", [largo])
  pg.wait_for_timeout(200)
  envuelta = lambda: pg.evaluate("document.querySelector('.is-active .cm-content').classList.contains('cm-lineWrapping')")
  alto = lambda: pg.locator('.group.is-active .cm-line').first.bounding_box()['height']
  check(envuelta() and alto() > 40, f'con ajuste: la línea larga ocupa varias filas ({alto():.0f}px)')
  pg.keyboard.press('Alt+KeyZ'); pg.wait_for_timeout(200)
  check(not envuelta() and alto() < 40, f'Alt+Z quita el ajuste ({alto():.0f}px)')
  pg.keyboard.press('Control+Alt+KeyV'); pg.wait_for_timeout(300)
  check(not pg.evaluate("[...document.querySelectorAll('.cm-content')].some(c => c.classList.contains('cm-lineWrapping'))"), 'también en un panel nuevo')
  pg.reload(); pg.wait_for_timeout(600)
  check(not envuelta(), 'se recuerda al recargar')
  pg.keyboard.press('Control+Comma'); pg.click('.settings-tab[data-s=apariencia]'); pg.wait_for_timeout(100)
  check('Alt+Z' in pg.locator('.settings').inner_text(), 'aparece en Ajustes → General con su atajo')
  pg.click('label.setting-check:has-text("Ajuste de línea") input'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
  check(envuelta(), 'la casilla de Ajustes lo vuelve a activar')
  check(pg.evaluate("folio.commands.hotkeys('ajuste-linea')")==['Alt+Z'], 'atajo configurable')
  b.close()
finally: srv.terminate()
print('ERRORES', errs)
