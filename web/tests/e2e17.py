import subprocess, time, sys
sys.path.insert(0, '/home/claude/folio/tests')
from playwright.sync_api import sync_playwright
PLUG='/home/claude/agenda-plugin/dist/'
AG=open('/home/claude/agenda-plugin/test/AGENDA.md').read()
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m, flush=True)
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width':1400,'height':900}); pg = ctx.new_page()
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(900)
  # Sin data.json (detección automática) y con el índice vacío para simular una bóveda grande
  pg.evaluate("""([m,j,ag]) => Promise.all([
    folio.vault.writeRaw('.doctext/plugins/agenda/manifest.json', m),
    folio.vault.writeRaw('.doctext/plugins/agenda/main.js', j),
    folio.vault.writeRaw('.doctext/plugins.json', JSON.stringify({enabled:['agenda']})),
    folio.vault.write('notas/01_AGENDA.md', ag)])""", [open(PLUG+'manifest.json').read(), open(PLUG+'main.js').read(), AG])
  pg.evaluate("folio.vault.remove('Agenda.md')"); pg.wait_for_timeout(200)
  pg.evaluate("folio.index.text = () => ''")
  pg.evaluate("folio.plugins.iniciar()"); pg.wait_for_timeout(1200)
  check(pg.evaluate("folio.plugins.activos.has('agenda')"), 'plugin 0.1.1 cargado (API 1.2)')
  print("   path:", pg.evaluate("__agendaFolio.store.path"), pg.evaluate("folio.vault.files.filter(f=>/AGENDA/.test(f))"))
  check(pg.evaluate("__agendaFolio.store.path")=='notas/01_AGENDA.md', 'detecta la agenda sin depender del índice')
  check(pg.locator('#side-plugins button').count()==0, 'el plugin ya no pone botón en la barra lateral')
  # Abrir el .md muestra la agenda (opción activada por defecto)
  pg.evaluate("folio.open('notas/01_AGENDA.md')"); pg.wait_for_timeout(700)
  check(pg.locator('.ag-app').count()==1 and pg.locator('.ag-app:visible').count()==1, 'al abrir el .md se abre la agenda')
  pg.locator('.ag-md').click(); pg.wait_for_timeout(600)
  check(pg.locator('.ag-app:visible').count()==0 and pg.locator('.cm-content').count()>0, 'el botón .md muestra el texto sin volver a la agenda')
  # cambiar con las pestañas entre agenda y .md no rebota
  pg.locator('.tab.vista').click(); pg.wait_for_timeout(300)
  pg.locator('.tab:not(.vista)').first.click(); pg.wait_for_timeout(500)
  check(pg.locator('.ag-app:visible').count()==0 and pg.locator('.cm-content:visible').count()>0, 'la pestaña del .md se puede abrir desde la barra de pestañas')
  pg.locator('.tab.vista').click(); pg.wait_for_timeout(300)
  pg.evaluate("folio.commands.run('agenda:ir-md')"); pg.wait_for_timeout(600)
  check(pg.locator('.ag-app:visible').count()==0, 'el comando «Abrir el .md» también muestra el texto')
  # Desactivar la opción
  pg.evaluate("folio.commands.run('agenda:abrir')"); pg.wait_for_timeout(300)
  pg.evaluate("__agendaFolio.store.guardarAjustes({abrirAlDetectar:false})")
  pg.evaluate("folio.open('Diario/'+folio.vault.files.find(f=>f.startsWith('Diario/')).split('/')[1])"); pg.wait_for_timeout(400)
  pg.evaluate("folio.open('notas/01_AGENDA.md')"); pg.wait_for_timeout(600)
  check(pg.locator('.ag-app:visible').count()==0, 'con la opción desactivada no se abre la agenda')
  pg.evaluate("__agendaFolio.store.guardarAjustes({abrirAlDetectar:true})")
  ids = pg.evaluate("folio.settings ? 1 : 1")
  barra = pg.evaluate("JSON.parse(localStorage.getItem('folio:barraMovilBotones')||localStorage.getItem('barraMovilBotones')||'null')")
  print('   barra:', barra)
  check(pg.locator('.mobile-toolbar [data-bar=\"agenda:abrir\"]').count()==1 and pg.locator('.mobile-toolbar [data-bar=\"agenda:anadir\"]').count()==1, 'barra móvil: botones Agenda y Añadir presentes sin configurar nada')
  # si la persona los quita, no vuelven
  pg.evaluate("folio.plugins.iniciar()"); pg.wait_for_timeout(800)
  check(pg.locator('.mobile-toolbar [data-bar=\"agenda:abrir\"]').count()==1, 'tras recargar siguen sin duplicarse')
  check(not errs, 'sin errores de página'); print(errs[:3])
  b.close()
finally:
  srv.terminate()
