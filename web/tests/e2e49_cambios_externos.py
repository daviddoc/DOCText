import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    E=pg.evaluate
    def abrir(nombre,texto):
        E("async([n,t])=>{await folio.vault.write(n,t); await folio.open(n,{newTab:true});}",[nombre,texto]); pg.wait_for_timeout(400)
    fuera=lambda n,t: E("([n,t])=>folio.vault.adapter.write(n,t)",[n,t])   # cambio «desde fuera»: sin avisar al programa
    disco=lambda n: E("(n)=>folio.vault.adapter.read(n)",n)
    ed=lambda: E("folio.group.editor.view.state.doc.toString()")
    # 1) sin cambios aquí: se recarga sola
    abrir('A.md','uno\ndos\ntres')
    fuera('A.md','uno\nDOS CAMBIADO\ntres'); E("folio.revisarExternos()"); pg.wait_for_timeout(400)
    check(ed()=='uno\nDOS CAMBIADO\ntres','sin cambios aquí, la nota se recarga sola')
    check(pg.locator('.conflicto-dif').count()==0,'sin preguntar nada')
    pg.wait_for_timeout(1000)
    check(disco('A.md')=='uno\nDOS CAMBIADO\ntres','y no se vuelve a escribir encima')
    # 2) cambios aquí y fuera: aviso, y NO se guarda encima
    E("folio.group.editor.view.dispatch({changes:{from:0,insert:'MIO '}})")
    fuera('A.md','uno\nDOS CAMBIADO\ntres\nde fuera'); pg.wait_for_timeout(1500)   # el guardado automático salta solo
    check(pg.locator('.conflicto-dif').count()==1,'el guardado automático detecta el cambio externo y avisa')
    check(disco('A.md')=='uno\nDOS CAMBIADO\ntres\nde fuera','el archivo de fuera NO se ha pisado')
    dif=E("[...document.querySelectorAll('.cf-l')].map(x=>x.textContent)")
    print('  diferencias:',dif)
    check(any(l.startswith('- MIO') for l in dif) and any(l.startswith('+ uno') or l.startswith('+ de fuera') for l in dif),'se enseñan las diferencias (rojo lo de aquí, verde lo del disco)')
    check(E("!!document.querySelector('.tab.conflicto')"),'la pestaña se marca con ⚠')
    # 2a) cargar la del disco
    pg.locator('.conflicto [data-a=disco]').click(); pg.wait_for_timeout(400)
    check(ed()=='uno\nDOS CAMBIADO\ntres\nde fuera','«Cargar la del disco» pone la versión del disco')
    check(E("!document.querySelector('.tab.conflicto')"),'y la marca desaparece')
    pg.wait_for_timeout(900)
    check(disco('A.md')=='uno\nDOS CAMBIADO\ntres\nde fuera','sin escribir de más')
    # 3) quedarme con la mía
    E("folio.group.editor.view.dispatch({changes:{from:0,insert:'MIA '}})")
    fuera('A.md','otra cosa'); pg.wait_for_timeout(1500)
    check(pg.locator('.conflicto-dif').count()==1,'otro conflicto')
    pg.locator('.conflicto [data-a=mia]').click(); pg.wait_for_timeout(700)
    check(disco('A.md').startswith('MIA '),'«Quedarme con la mía» guarda la mía')
    # 4) copia aparte
    E("folio.group.editor.view.dispatch({changes:{from:0,insert:'TEXTO MIO '}})")
    fuera('A.md','versión de otro'); pg.wait_for_timeout(1500)
    pg.locator('.conflicto [data-a=copia]').click(); pg.wait_for_timeout(700)
    check(ed()=='versión de otro','copia: carga la del disco')
    files=E("folio.vault.files")
    copia=[f for f in files if 'mi versión' in f]
    print('  copia:',copia)
    check(len(copia)==1 and disco(copia[0]).startswith('TEXTO MIO '),'copia: guarda la mía como otra nota')
    # 5) «Decidir luego» no pierde nada y Ctrl+S vuelve a preguntar
    E("folio.group.editor.view.dispatch({changes:{from:0,insert:'LUEGO '}})")
    fuera('A.md','cambio 5'); pg.wait_for_timeout(1500)
    pg.locator('.conflicto [data-a=luego]').click(); pg.wait_for_timeout(300)
    check(ed().startswith('LUEGO '),'«Decidir luego» no toca el texto')
    check(disco('A.md')=='cambio 5','ni el archivo')
    E("folio.commands.run('guardar')"); pg.wait_for_timeout(400)
    check(pg.locator('.conflicto-dif').count()==1,'Ctrl+S vuelve a preguntar')
    pg.locator('.conflicto [data-a=disco]').click(); pg.wait_for_timeout(300)
    # 6) cambio externo que no cambia nada de lo mío / archivo igual
    fuera('A.md',ed()); E("folio.revisarExternos()"); pg.wait_for_timeout(300)
    check(pg.locator('.conflicto-dif').count()==0,'si el archivo coincide con lo de aquí, no hay aviso')
    # 7) final de línea CRLF: no es un cambio
    abrir('B.md','a\nb')
    fuera('B.md','a\r\nb'); E("folio.revisarExternos()"); pg.wait_for_timeout(300)
    check(pg.locator('.conflicto-dif').count()==0 and ed()=='a\nb','CRLF frente a LF no cuenta como cambio')
    # 8) el índice se entera del cambio recargado
    fuera('B.md','a\nb\npalabra_rara_xyz'); E("folio.revisarExternos()"); pg.wait_for_timeout(500)
    check(E("folio.index.search('palabra_rara_xyz').length")==1,'el índice (búsqueda) ve el texto recargado')
    check(not errs,'sin errores JS '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(f'\n{ok} OK, {mal} fallos')
