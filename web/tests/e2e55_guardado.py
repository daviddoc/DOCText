# Integridad del guardado: fallos de escritura y lectura, escrituras cruzadas, cierre, navegación, cambio de bóveda y deshacer.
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
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    def boveda(archivos):
        E("""async (f)=>{ const { MemoryAdapter } = folio.adapters; await folio.loadVault(new MemoryAdapter('Prueba', f)); }""", archivos); pg.wait_for_timeout(600)
    def escribir(txt):
        E("(t)=>{const v=folio.editor.view;v.dispatch({changes:{from:v.state.doc.length,insert:t}})}",txt)
    disco=lambda p: E("(p)=>folio.vault.adapter.files.get(p)",p)
    dialogo=lambda: pg.locator('.dialog-title').count()>0
    boton=lambda a: pg.locator(f'.dialog [data-a="{a}"]').click()

    check(E("!!folio.adapters?.MemoryAdapter"),'MemoryAdapter accesible para la prueba')
    boveda({'a.md':'uno','b.md':'dos','c.md':'tres'})
    E("folio.open('a.md')"); pg.wait_for_timeout(300)

    # 1. Fallo de escritura: no se cierra sin preguntar
    E("folio.vault.adapter._w=folio.vault.adapter.write; folio.vault.adapter.write=async()=>{throw new Error('disco lleno')}; 0")
    escribir(' X'); pg.wait_for_timeout(900)
    check('Error al guardar' in pg.locator('#st-save, .save-state, #status').first.inner_text() or E("[...folio.docs.values()].find(d=>d.path==='a.md').dirty"),'fallo de escritura: sigue sin guardar')
    E("(()=>{folio.closeTab()})()"); pg.wait_for_timeout(300)
    check(dialogo(),'cerrar una nota que no se pudo guardar pregunta')
    boton('no'); pg.wait_for_timeout(300)
    check(E("folio.current?.doc.path")=='a.md' and E("folio.docText(folio.current.doc)")=='uno X','al cancelar, la pestaña y su texto siguen ahí')

    # 2. Navegar en la misma pestaña con el guardado roto: la nota nueva se abre en otra pestaña
    n0=E("folio.group.tabs.length")
    E("folio.open('b.md')"); pg.wait_for_timeout(500)
    check(E("folio.group.tabs.length")==n0+1 and E("folio.group.tabs.some(t=>t.doc.path==='a.md')"),'navegar sin poder guardar: la nota anterior no se sustituye')
    # 3. Cambiar de bóveda con el guardado roto: pregunta
    E("(()=>{const { MemoryAdapter } = folio.adapters; folio.loadVault(new MemoryAdapter('Otra',{'z.md':'z'}))})()")
    pg.wait_for_timeout(400)
    check(dialogo(),'cambiar de bóveda con cambios sin guardar pregunta')
    boton('no'); pg.wait_for_timeout(400)
    check(E("folio.vault.name")=='Prueba','al cancelar, se queda en la misma bóveda')
    # se arregla el disco: el reintento guarda solo
    E("folio.vault.adapter.write=folio.vault.adapter._w; 0")
    E("folio.save([...folio.docs.values()].find(d=>d.path==='a.md'))"); pg.wait_for_timeout(300)
    check(disco('a.md')=='uno X','al volver a funcionar, se guarda')

    # 4. Escrituras cruzadas: la primera tarda más que la segunda; gana la última edición
    E("folio.open('c.md')"); pg.wait_for_timeout(300)
    E("""(()=>{const a=folio.vault.adapter; a._w=a.write; let n=0; a.orden=[]; a.write=async(p,c)=>{const i=++n; a.orden.push('ini'+i); await new Promise(r=>setTimeout(r, i===1?700:50)); await a._w(p,c); a.orden.push('fin'+i);};})()""")
    escribir('1'); E("folio.save(folio.current.doc,true)")
    pg.wait_for_timeout(100); escribir('2'); E("folio.save(folio.current.doc,true)")
    pg.wait_for_timeout(1500)
    check(E("folio.vault.adapter.orden.join()")=='ini1,fin1,ini2,fin2','las escrituras de una nota van una detrás de otra')
    check(disco('c.md')=='tres12' and not E("folio.current.doc.dirty"),'el disco acaba con la última edición y la nota queda guardada')
    # 5. Editar durante una escritura: no se marca como guardada la versión vieja
    E("(()=>{const a=folio.vault.adapter; a.write=async(p,c)=>{await new Promise(r=>setTimeout(r,500)); await a._w(p,c);};})()")
    escribir('3'); E("folio.save(folio.current.doc,true)"); pg.wait_for_timeout(150); escribir('4')
    pg.wait_for_timeout(250)
    check(E("folio.current.doc.dirty")==True,'tras escribir durante el guardado, la nota sigue «sin guardar»')
    pg.wait_for_timeout(2000)
    check(disco('c.md')=='tres1234' and not E("folio.current.doc.dirty"),'y luego se guarda la versión nueva')
    # 6. flushAll espera a la escritura en curso
    escribir('5'); E("window._a=folio.vault.adapter; folio.save(folio.current.doc,true); 0")
    E("(()=>{folio.closeVault()})()"); pg.wait_for_timeout(1200)
    E("folio.vault||0")
    check(E("folio.vault")==None and E("window._a.files.get('c.md')")=='tres12345','cerrar la bóveda espera a la escritura en curso y la nota queda en disco')
    E("folio.vault=null")

    # 7. Lectura previa fallida (error pasajero): no se escribe encima
    boveda({'a.md':'uno'}); E("folio.open('a.md')"); pg.wait_for_timeout(300)
    E("""(()=>{const a=folio.vault.adapter; a._r=a.read; a._w=a.write; a.escritas=0; a.write=async(p,c)=>{a.escritas++; return a._w(p,c)}; a.read=async()=>{throw new Error('E/S: el archivo está en uso')};})()""")
    escribir('!'); pg.wait_for_timeout(1000)
    check(E("folio.vault.adapter.escritas")==0 and E("folio.current.doc.dirty"),'si no se puede leer para comprobar, no se guarda encima y sigue sin guardar')
    E("""(()=>{const a=folio.vault.adapter; a.read=async()=>{const e=new Error('A requested file or directory could not be found'); e.name='NotFoundError'; throw e;};})()""")
    E("folio.save(folio.current.doc)"); pg.wait_for_timeout(400)
    check(E("folio.vault.adapter.escritas")==1 and disco('a.md')=='uno!','si ya no existe, se vuelve a crear con el texto de aquí')
    E("(()=>{const a=folio.vault.adapter; a.read=a._r;})()")

    # 8. Renombrar con la vista de la Agenda abierta
    boveda({'n.md':'x','m.md':'y'}); E("folio.open('n.md')"); pg.wait_for_timeout(300)
    E("folio.commands.run('agenda:abrir')"); pg.wait_for_timeout(600)
    E("folio.open('n.md',{newTab:true})"); pg.wait_for_timeout(300)
    E("folio.renameWithLinks('n.md','n2.md')"); pg.wait_for_timeout(600)
    check(E("[...folio.docs.values()].some(d=>d.path==='n2.md')") and not any('startsWith' in e for e in errs),'renombrar con la Agenda abierta actualiza la pestaña sin error')

    # 9. Deshacer reemplazo en otra bóveda: no toca la nota homónima
    boveda({'a.md':'uno'}); E("folio.ultimoReemplazo={vault:folio.vault,lista:[{path:'a.md',antes:'uno',despues:'otro'}]}")
    boveda({'a.md':'otro'})
    E("folio.deshacerReemplazoGlobal()"); pg.wait_for_timeout(400)
    check(disco('a.md')=='otro','deshacer un reemplazo no cruza de bóveda')

    # 10. Deshacer un borrado de líneas cuando el resto cambió después
    boveda({'l.md':'aa\nbb'})
    r=pg.evaluate_handle("folio.aplicarLineas('l.md',{l0:0,l1:1,antes:['aa'],nuevas:[]})")
    pg.wait_for_timeout(300)
    check(disco('l.md')=='bb','aplicar líneas borra «aa»')
    E("folio.vault.write('l.md','cc')"); pg.wait_for_timeout(200)
    res=E("(r)=>r.deshacer()",r); pg.wait_for_timeout(200)
    check(res['ok']==False and disco('l.md')=='cc','deshacer el borrado se rechaza si el archivo cambió después')
    r=pg.evaluate_handle("folio.aplicarLineas('l.md',{l0:0,l1:1,antes:['cc'],nuevas:['dd']})"); pg.wait_for_timeout(200)
    res=E("(r)=>r.deshacer()",r); pg.wait_for_timeout(200)
    check(res['ok']==True and disco('l.md')=='cc','deshacer sin cambios posteriores sigue funcionando')
    check(not errs,'sin errores de página: '+str(errs[:3]))
finally: srv.kill()
print(f'\n{ok} OK, {mal} fallos'); sys.exit(1 if mal else 0)
