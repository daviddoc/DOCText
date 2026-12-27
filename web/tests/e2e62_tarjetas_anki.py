# Tarjetas con la exportación de Anki / NotebookLM (líneas #, sin cabecera, HTML).
import subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
CSV=open('/home/claude/folio/tests/datos/Inter_D_01_Anki.csv',encoding='utf-8').read()
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1300,'height':850}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__sinRecargaPerfil=true")
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("""async (csv)=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('Prueba', {'z.md':'','Estudio/Inter_D_01_Anki.csv':csv})); }""",CSV); pg.wait_for_timeout(900)
    E("folio.open('Estudio/Inter_D_01_Anki.csv')"); pg.wait_for_timeout(900)
    check(E("folio.currentTab?.doc.vista")=='tarjetas:estudio','el CSV de Anki se abre en la vista Tarjetas')
    check(E("[...document.querySelectorAll('.tj-stat b')].map(b=>b.textContent)")[0]=='30','30 tarjetas nuevas')
    pg.locator('.tj [data-a="estudiar"]').click(); pg.wait_for_timeout(300)
    check(pg.locator('.tj-op').count()==4 and '<' not in pg.locator('.tj-preg').inner_text(),'tarjeta con pregunta y cuatro opciones, sin HTML')
    pg.keyboard.press('h'); pg.wait_for_timeout(200)
    check(pg.locator('.tj-pista').count()==1 and 'details' not in pg.locator('.tj-pista').inner_text(),'pista aparte')
    pg.keyboard.press('Space'); pg.wait_for_timeout(300)
    check(pg.locator('.tj-op.bien').count()==1 and pg.locator('.tj-expl').count()==1,'respuesta correcta marcada y explicación')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # test
    pg.locator('.tj [data-a="test"]').click(); pg.wait_for_timeout(200)
    pg.locator('.tj select[data-t="cuantas"]').select_option('10'); pg.locator('.tj [data-a="empezar-test"]').click(); pg.wait_for_timeout(300)
    check(pg.locator('.tj-opciones .tj-op').count()==4,'el test muestra las opciones')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # editar y guardar
    pg.locator('.tj [data-a="editar"]').click(); pg.wait_for_timeout(200)
    pg.locator('.tj-item').first.click(); pg.wait_for_timeout(200)
    pg.locator('.tj-form textarea').nth(3).fill('Explicación editada <b> & mas'); pg.wait_for_timeout(900); E("folio.flushAll()"); pg.wait_for_timeout(300)
    disco=E("folio.vault.adapter.files.get('Estudio/Inter_D_01_Anki.csv')")
    check(disco.startswith('\ufeff# Quiz exported by NotebookLM Tools') and '#separator:Comma' in disco and '#deck:NotebookLM::00 UNED MICROGRADO::Inter_D_01' in disco,'al guardar se conservan las líneas #')
    check('Explicación editada &lt;b&gt; &amp; mas' in disco,'la edición se escribe como HTML válido')
    check(disco.split('\n')[53:]==CSV.split('\n')[53:],'las demás tarjetas quedan idénticas')
    check(not errs,'sin errores '+str(errs[:3]))
    b.close()
finally:
    srv.terminate()
print(f'{ok} ok {mal} mal')
