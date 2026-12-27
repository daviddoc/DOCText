import subprocess, time, json
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m, flush=True)
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  pg = b.new_context(viewport={'width':1400,'height':800}).new_page()
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
  E = pg.evaluate
  notas = {
    'W1.md': "Texto #web aquí\n",
    'W2.md': "---\ntags: [web, otra]\n---\nSin más\n",
    'W3.md': "---\ntags:\n  - web\n  - algo\n---\nCuerpo\n",
    'W4.md': "---\r\ntags: web\r\n---\r\n- (#web) y #Web.\r\n",
    'W5.md': "Hijo #web/css y *#web*\n",
    'W6.md': "Ya con tag #-CAÑODO·cur·ROBOT-3D y #-CAÑODO·sem·ROBOT-3D, otra\n",
    'W7.md': "```\n#web\n```\ny `#web` en código, nada más\n",
    'W8.md': "Mañana #web, pasado #web.\n",
  }
  for n,t in notas.items(): E("([n,t])=>folio.vault.write(n,t)", [n,t])
  pg.wait_for_timeout(1200)
  E("folio.showRight('etiquetas')"); pg.wait_for_timeout(500)
  nombres = [t.split('\n')[0] for t in pg.locator('.rp-tag').all_inner_texts()]
  print('   etiquetas:', nombres)
  check('#-CAÑODO·cur·ROBOT-3D' in nombres and '#-CAÑODO·sem·ROBOT-3D' in nombres, 'aparecen las etiquetas con «·» (como en Obsidian)')
  cuenta = {t.split('\n')[0]: t.split('\n')[1] for t in pg.locator('.rp-tag').all_inner_texts() if '\n' in t}
  check(cuenta.get('#web')=='6', f'#web: 6 notas ({cuenta.get("#web")}); la nota con solo código no cuenta')
  fila = pg.locator('.rp-tag-fila', has=pg.locator('.rp-tag[data-tag="web"]'))
  fila.hover(); fila.locator('.rp-edit[data-editar]').click(); pg.keyboard.press('Control+a'); pg.keyboard.type('internet'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
  titulo = pg.locator('.dialog-title').inner_text(); print('   ', titulo)
  check('en 6 notas' in titulo and 'W1' in titulo and 'W5' in titulo, 'la confirmación lista las 6 notas')
  pg.keyboard.press('Enter'); pg.wait_for_timeout(1000)
  res = {n: E("(n)=>folio.vault.read(n)", n) for n in notas}
  check('#internet' in res['W1.md'] and 'web' not in res['W1.md'], 'W1 cuerpo')
  check('[internet, otra]' in res['W2.md'], 'W2 YAML entre corchetes')
  check('  - internet' in res['W3.md'], 'W3 YAML en lista')
  check('tags: internet' in res['W4.md'] and '(#internet) y #internet.' in res['W4.md'] and '\r\n' in res['W4.md'], 'W4 CRLF, YAML en línea, paréntesis y mayúscula')
  check('#internet/css' in res['W5.md'] and '*#internet*' in res['W5.md'], 'W5 hijas y cursiva')
  check(res['W7.md']==notas['W7.md'], 'W7 no toca el código')
  check('#internet, pasado #internet.' in res['W8.md'], 'W8 varias apariciones en una nota')
  quedan = E("[...folio.index.notes.entries()].filter(([p,n])=>n.tags.includes('web')||n.tags.some(t=>t.startsWith('web/'))).map(([p])=>p)")
  check(quedan==[], f'ya no queda #web en ninguna nota ({quedan})')
  n_aviso = pg.locator('.notice.show').inner_text() if pg.locator('.notice.show').count() else ''
  print('   aviso:', n_aviso)
  # renombrar una con ·
  E("folio.right.render()"); pg.wait_for_timeout(300)
  fila = pg.locator('.rp-tag-fila', has=pg.locator('.rp-tag[data-tag="-CAÑODO·cur·ROBOT-3D"]'))
  fila.hover(); fila.locator('.rp-edit[data-editar]').click(); pg.keyboard.press('Control+a'); pg.keyboard.type('-NUEVO·cur'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
  pg.keyboard.press('Enter'); pg.wait_for_timeout(800)
  r6 = E("folio.vault.read('W6.md')")
  check('#-NUEVO·cur y #-CAÑODO·sem·ROBOT-3D' in r6, f'renombrar una etiqueta con «·» y no tocar la hermana ({r6.strip()!r})')
  check(not errs, 'sin errores de página'); print(errs[:3])
  b.close()
finally: srv.terminate()
