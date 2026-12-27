# Panel de etiquetas: se ven como están escritas (etiquetas.md manda; si no, como en las notas), no en minúsculas.
import subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1200,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor&&folio.editor.view")
    E=pg.evaluate
    E("""async()=>{await folio.loadVault(new folio.adapters.MemoryAdapter('T',{
      '.doctext/etiquetas.md':'- #-CFIEVA·tic·ASESORÍA\\n- #-GALILE·cur·IA\\n',
      'a.md':'Con #-cfieva·tic·asesoría en minúsculas y #Proyecto/Sub',
      'b.md':'Otra #-GALILE·cur·IA y #proyecto/sub'}));
      while(!folio.index.ready) await new Promise(r=>setTimeout(r,30)); await folio.open('a.md')}""")
    pg.wait_for_timeout(400)
    E("folio.showRight('etiquetas')"); pg.wait_for_timeout(500)
    vis=E("[...document.querySelectorAll('.rp-tag')].map(b=>b.dataset.tag)")
    print('   panel:',vis)
    check('-CFIEVA·tic·ASESORÍA' in vis and '-cfieva·tic·asesoría' not in vis, 'la etiqueta base se ve como en etiquetas.md')
    check('-GALILE·cur·IA' in vis, 'mayúsculas de etiquetas.md')
    check('Proyecto' in vis and 'Proyecto/Sub' in vis, 'etiqueta solo de notas: como está escrita la primera vez')
    check(len([t for t in vis if t.lower()=='proyecto/sub'])==1, 'las dos formas cuentan como una sola etiqueta')
    cnt=E("folio.index.tags().find(t=>t.tag.toLowerCase()==='proyecto/sub').count")
    check(cnt==2, f'cuenta las dos notas: {cnt}')
    # búsqueda sigue sin distinguir mayúsculas
    r=E("folio.index.search('#-CFIEVA·TIC·asesoría')")
    check(len(r)==1, 'la búsqueda no distingue mayúsculas: '+str(len(r)))
    check(not errs, 'sin errores '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(ok,'ok',mal,'mal')
