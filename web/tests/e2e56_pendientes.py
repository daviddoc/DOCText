# Pendientes de la auditoría: 07 externos vigilados, 08 mover selección, 11 carpeta de la agenda, 13 teclado en pestañas, 14 repintado, 16 escuchas del menú.
import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
AG=open('/home/claude/agenda-plugin/test/AGENDA.md').read()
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
    def boveda(f):
        E("async (f)=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('Prueba', f)); }", f); pg.wait_for_timeout(700)
    disco=lambda p: E("(p)=>folio.vault.adapter.files.get(p)",p)
    def escribir(t): E("(t)=>{const v=folio.editor.view;v.dispatch({changes:{from:v.state.doc.length,insert:t}})}",t)

    # ---- 07: archivo suelto con escritura que cambia fuera
    E("""async()=>{ window._ext={id:'x1',name:'suelto.md',readonly:false,handle:null,contenido:'hola',escrituras:0,
        async read(){return this.contenido}, async write(t){this.escrituras++;this.contenido=t}, async isSame(o){return o===this}};
      await folio.openFile(window._ext); }"""); pg.wait_for_timeout(400)
    E("window._ext.contenido='cambiado fuera'; 0")
    E("folio.revisarExternos()"); pg.wait_for_timeout(400)
    check(E("folio.docText(folio.current.doc)")=='cambiado fuera','07: sin cambios aquí, se recarga lo que cambió fuera')
    E("window._ext.contenido='otra vez fuera'; 0")
    escribir(' + mío'); pg.wait_for_timeout(1000)
    check(E("window._ext.contenido")=='otra vez fuera' and E("!!folio.current.doc.conflicto"),'07: con cambios a ambos lados, no se pisa y se pregunta')
    check(pg.locator('.dialog.conflicto').count()==1,'07: sale el diálogo de conflicto')
    pg.locator('.dialog.conflicto [data-a=luego]').click(); pg.wait_for_timeout(200)
    E("(()=>{folio.closeTab()})()"); pg.wait_for_timeout(300)
    if pg.locator('.dialog [data-a=si]').count(): pg.locator('.dialog [data-a=si]').click(); pg.wait_for_timeout(300)

    # ---- 08: mover selección con el destino abierto y su guardado roto
    boveda({'origen.md':'Inicio\nMOVER\nFin','destino.md':'Cuerpo'})
    E("folio.open('destino.md',{newTab:true})"); pg.wait_for_timeout(200)
    E("folio.open('origen.md',{newTab:true})"); pg.wait_for_timeout(300)
    def mover():
        E("folio.editor.view.dispatch({selection:{anchor:7,head:12}}); 0")
        E("(()=>{folio.commands.run('mover-a-notas')})()"); pg.wait_for_timeout(300)
        pg.fill('.send input','destino'); pg.wait_for_timeout(150)
        pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    E("(()=>{const a=folio.vault.adapter; a._w=a.write; a.write=async(p,c)=>{ if(p==='destino.md') throw new Error('disco lleno'); return a._w(p,c); };})()")
    mover()
    check(E("folio.docText(folio.current.doc)")=='Inicio\nMOVER\nFin','08: si el destino no se puede guardar, el original no se toca')
    check('MOVER' not in (disco('destino.md') or ''),'08: (el destino no llegó al disco)')
    E("(()=>{const a=folio.vault.adapter; a.write=a._w;})()")
    # el destino tiene ya el texto en el editor; se guarda y se vuelve a probar en limpio
    boveda({'origen.md':'Inicio\nMOVER\nFin','destino.md':'Cuerpo'})
    E("folio.open('destino.md',{newTab:true})"); pg.wait_for_timeout(200)
    E("folio.open('origen.md',{newTab:true})"); pg.wait_for_timeout(300)
    mover()
    check('MOVER' in disco('destino.md') and E("folio.docText(folio.current.doc)")=='Inicio\n\nFin','08: con el destino guardado, se mueve')

    # ---- 11: renombrar la carpeta que contiene la agenda
    boveda({'Trabajo/__01_AGENDA.md':AG,'otra.md':'x'}); pg.wait_for_timeout(1200)
    check(E("window.__agendaFolio.store.path")=='Trabajo/__01_AGENDA.md','11: la Agenda encuentra su archivo')
    E("folio.renameWithLinks('Trabajo','Curro','folder')"); pg.wait_for_timeout(800)
    check(E("window.__agendaFolio.store.path")=='Curro/__01_AGENDA.md','11: al renombrar la carpeta, la Agenda sigue a su archivo')
    E("folio.vault.remove('Curro')"); pg.wait_for_timeout(600)
    check(E("window.__agendaFolio.store.path")==None,'11: al borrar la carpeta, la Agenda lo suelta')

    # ---- 13: teclado en las pestañas
    boveda({'a.md':'a','b.md':'b','c.md':'c'})
    for n in ['a','b','c']: E(f"folio.open('{n}.md',{{newTab:true}})"); pg.wait_for_timeout(150)
    E("(()=>{const g=folio.group; folio.activate(g, g.tabs.findIndex(t=>t.doc.path==='a.md'))})()"); pg.wait_for_timeout(200)
    pg.locator('.tab.active').focus()
    check(E("document.activeElement.getAttribute('role')")=='tab' and E("document.activeElement.tabIndex")==0,'13: la pestaña activa recibe el foco (tabindex 0)')
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(250)
    check(E("folio.current.doc.path")=='b.md' and E("document.activeElement.classList.contains('active')"),'13: → pasa a la siguiente y el foco la sigue')
    pg.keyboard.press('End'); pg.wait_for_timeout(250)
    check(E("folio.current.doc.path")=='c.md','13: Fin va a la última')
    pg.keyboard.press('Home'); pg.wait_for_timeout(250)
    check(E("folio.current.doc.path")=='a.md','13: Inicio va a la primera')
    n=E("folio.group.tabs.length"); pg.keyboard.press('Delete'); pg.wait_for_timeout(300)
    check(E("folio.group.tabs.length")==n-1 and E("document.activeElement.getAttribute('role')")=='tab','13: Supr cierra y el foco sigue en las pestañas')
    E("folio.setSideView('search')")
    check(E("document.querySelector('.side-view[data-view=search]').getAttribute('aria-selected')")=='true' and E("document.querySelector('.side-view[data-view=files]').getAttribute('aria-selected')")=='false','13: Archivos/Buscar dicen cuál está activa')
    E("folio.setSideView('files')")

    # ---- 14: escribir no repinta las pestañas en cada pulsación
    E("(()=>{window._n=0; const f=folio.renderAllTabs.bind(folio); folio.renderAllTabs=(...a)=>{window._n++; return f(...a)};})()")
    for ch in 'abcdefghij': escribir(ch); pg.wait_for_timeout(20)
    n=E("window._n")
    check(n<=2,f'14: 10 pulsaciones, {n} repintado(s) de pestañas')
    pg.wait_for_timeout(1000)

    # ---- 16: abrir y cerrar menús no acumula escuchas de teclado
    E("""(()=>{window._k=0; const add=document.addEventListener.bind(document), rem=document.removeEventListener.bind(document);
      document.addEventListener=(t,f,o)=>{ if(t==='keydown') window._k++; return add(t,f,o) };
      document.removeEventListener=(t,f,o)=>{ if(t==='keydown') window._k--; return rem(t,f,o) };})()""")
    for i in range(30):
        pg.locator('.tab.active').click(button='right'); pg.wait_for_timeout(30)
        pg.mouse.click(600,500); pg.wait_for_timeout(30)
    check(E("window._k")<=1,f'16: 30 menús cerrados con clic fuera dejan {E("window._k")} escucha(s)')
    check(not errs,'sin errores de página: '+str(errs[:3]))
finally: srv.kill()
print(f'\n{ok} OK, {mal} fallos'); sys.exit(1 if mal else 0)
