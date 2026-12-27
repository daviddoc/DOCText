# Historial de versiones: cuándo guarda, reemplazos, renombrar, notas borradas, restaurar, en la bóveda y desactivado.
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
    pg=b.new_context(viewport={'width':1200,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.clock.install(time='2026-12-12T10:00:00')
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    def boveda(f, nombre='Hist'):
        E("async ([f,n])=>{ await folio.loadVault(new folio.adapters.MemoryAdapter(n, f)); }", [f, nombre]); pg.wait_for_timeout(600)
    def escribir(t): E("(t)=>{const v=folio.editor.view;v.dispatch({changes:{from:v.state.doc.length,insert:t}})}",t)
    lista=lambda p: E("async (p)=>(await folio.historial.lista(p)).map(m=>m.motivo)", p)
    boveda({'n.md':'uno','m.md':'otra nota con palabra'})
    E("folio.open('n.md')"); pg.wait_for_timeout(300)
    escribir(' dos'); pg.wait_for_timeout(1200)
    check(lista('n.md')==['Automática'],'al guardar por primera vez: se guarda la versión anterior')
    texto=E("async()=>{const l=await folio.historial.lista('n.md'); return folio.historial.leer(l[0])}")
    check(texto=='uno','la versión guardada es la del disco antes de editar')
    escribir(' tres'); pg.wait_for_timeout(1200)
    check(len(lista('n.md'))==1,'dentro de 10 minutos no se guarda otra')
    pg.clock.fast_forward('11:00'); pg.wait_for_timeout(300)
    escribir(' cuatro'); pg.wait_for_timeout(1500)
    check(len(lista('n.md'))==2,'pasados 10 minutos, otra')
    # reemplazo global
    E("async()=>{ await folio.aplicarReemplazos([{path:'m.md', matches:[{from:14,to:21,orig:'palabra',ins:'PALABRA'}]}]) }"); pg.wait_for_timeout(500)
    check(lista('m.md')==['Antes de reemplazar'],'antes de un reemplazo global')
    # renombrar: el historial sigue a la nota
    E("folio.renameWithLinks('n.md','Carpeta/n2.md')"); pg.wait_for_timeout(800)
    check(len(lista('Carpeta/n2.md'))==2 and lista('n.md')==[],'al renombrar, el historial sigue a la nota')
    # ventana del historial y restaurar
    E("(()=>{folio.commands.run('historial-nota')})()"); pg.wait_for_timeout(600)
    check(pg.locator('.historial .hi-v').count()==2,'la ventana lista las versiones')
    check(pg.locator('.historial .hi-dif .cf-l').count()>0,'y compara con la actual')
    pg.locator('.historial .hi-v').last.click(); pg.wait_for_timeout(300)
    pg.locator('.historial [data-a=restaurar]').click(); pg.wait_for_timeout(200)
    pg.locator('.dialog [data-a=si]').click(); pg.wait_for_timeout(1200)
    check(E("folio.vault.adapter.files.get('Carpeta/n2.md')")=='uno','restaurar pone la versión elegida')
    check(lista('Carpeta/n2.md')[0]=='Antes de restaurar','y guarda antes lo que había')
    # borrar y recuperar
    E("(()=>{folio.closeTab()})()"); pg.wait_for_timeout(300)
    E("folio.vault.remove('Carpeta/n2.md')"); pg.wait_for_timeout(400)
    br=E("async()=>(await folio.historial.borradas()).map(x=>x.path)")
    check(br==['Carpeta/n2.md'],'las notas borradas con historial se pueden recuperar')
    E("async()=>{const l=await folio.historial.lista('Carpeta/n2.md'); await folio.restaurarVersion('Carpeta/n2.md', await folio.historial.leer(l[0]))}"); pg.wait_for_timeout(600)
    check(E("folio.vault.editable('Carpeta/n2.md')"),'restaurar una borrada la vuelve a crear')
    # comparar con otra nota
    E("folio.open('m.md')"); pg.wait_for_timeout(300)
    E("(()=>{folio.compararCon()})()"); pg.wait_for_timeout(300)
    pg.locator('.switcher-item').first.click(); pg.wait_for_timeout(500)
    check(pg.locator('.historial.comparar .hi-dif del, .historial.comparar .hi-dif ins, .historial.comparar .cf-menos').count()>0,'comparar con otra nota')
    pg.keyboard.press('Escape')
    # en la bóveda
    E("localStorage.setItem('folio:historial', JSON.stringify('boveda'))")
    boveda({'x.md':'equis'}, 'Otra')
    E("folio.open('x.md')"); pg.wait_for_timeout(300)
    escribir(' más'); pg.wait_for_timeout(1300)
    fs=E("[...folio.vault.adapter.files.keys()].filter(k=>k.startsWith('.doctext/historial'))")
    check(any(f.endswith('indice.json') for f in fs) and any('/v/' in f for f in fs),f'en la bóveda: .doctext/historial ({len(fs)} archivos)')
    check(not any(f.startswith('.doctext') for f in E("[...folio.vault.files, ...folio.vault.textos, ...folio.vault.attachments]")),'la carpeta no sale en el explorador ni en el índice')
    check(lista('x.md')==['Automática'],'y se lee desde la bóveda')
    # desactivado
    E("localStorage.setItem('folio:historial', JSON.stringify('desactivado'))")
    boveda({'y.md':'ye'}, 'Tercera')
    E("folio.open('y.md')"); pg.wait_for_timeout(300)
    escribir(' z'); pg.wait_for_timeout(1300)
    E("localStorage.setItem('folio:historial', JSON.stringify('dispositivo'))")
    check(lista('y.md')==[],'desactivado: no guarda nada')
    check(not errs,'sin errores: '+str(errs[:3]))
finally: srv.kill()
print(f'\n{ok} OK, {mal} fallos'); sys.exit(1 if mal else 0)
