# Lote B: plegado, listas tipo Outliner, pegar URL, fechas con @, recuento de selección
import subprocess, time, datetime
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; bad=0
def check(c,m):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',m)
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1280,'height':800}); ctx.grant_permissions(['clipboard-read','clipboard-write'])
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    doc="# Uno\ntexto\n## Sub\nmás\n# Dos\nfin\n"
    E("(m)=>folio.vault.write('Prueba.md',m)",doc); pg.wait_for_timeout(300)
    E("folio.open('Prueba.md')"); pg.wait_for_timeout(500); E("folio.setMode('edit')"); pg.wait_for_timeout(300)
    V="folio.editor.view"
    def setdoc(t,pos=0):
        E("(a)=>{const v=folio.editor.view;v.dispatch({changes:{from:0,to:v.state.doc.length,insert:a[0]},selection:{anchor:a[1]}})}",[t,pos])
    def txt(): return E(V+".state.doc.toString()")
    # plegado
    setdoc(doc,0)
    E("folio.commands.run('plegar')"); pg.wait_for_timeout(200)
    check(E("document.querySelectorAll('.cm-foldPlaceholder').length")==1,'plegar encabezado crea marcador')
    check('más' not in E("document.querySelector('.cm-content').innerText"),'contenido oculto')
    E("folio.commands.run('plegar')"); pg.wait_for_timeout(200)
    check(E("document.querySelectorAll('.cm-foldPlaceholder').length")==0,'desplegar')
    E("folio.commands.run('plegar-todo')"); pg.wait_for_timeout(200)
    check(E("document.querySelectorAll('.cm-foldPlaceholder').length")>=2,'plegar todo')
    E("folio.commands.run('desplegar-todo')"); pg.wait_for_timeout(200)
    check(E("document.querySelectorAll('.cm-foldPlaceholder').length")==0,'desplegar todo')
    setdoc("- a\n  - a1\n  - a2\n- b\n- c\n",0)
    E("folio.commands.run('plegar')"); pg.wait_for_timeout(200)
    check(E("document.querySelectorAll('.cm-foldPlaceholder').length")==1,'plegar elemento de lista con hijos')
    E("folio.commands.run('desplegar-todo')")
    # mover item con hijos
    setdoc("- a\n  - a1\n- b\n- c\n",0)
    E("folio.commands.run('mover-linea-abajo')"); pg.wait_for_timeout(100)
    check(txt()=="- b\n- a\n  - a1\n- c\n",'mover abajo con hijos: %r'%txt())
    E("folio.commands.run('mover-linea-arriba')"); pg.wait_for_timeout(100)
    check(txt()=="- a\n  - a1\n- b\n- c\n",'mover arriba vuelve: %r'%txt())
    setdoc("- a\n  - a1\n- b\n- c\n",E(V+".state.doc.line(3).from"))
    E("folio.commands.run('mover-linea-arriba')")
    check(txt()=="- b\n- a\n  - a1\n- c\n",'mover arriba pasa por encima de hijos: %r'%txt())
    setdoc("texto\notra\n",0); E("folio.commands.run('mover-linea-abajo')")
    check(txt()=="otra\ntexto\n",'fuera de lista mueve la línea')
    # sangrar con hijos
    setdoc("- a\n- b\n  - b1\n",E(V+".state.doc.line(2).from")); E("folio.commands.run('sangrar')")
    check(txt().startswith("- a\n  - b\n    - b1"),'sangrar con hijos: %r'%txt())
    E("folio.commands.run('desangrar')")
    check(txt()=="- a\n- b\n  - b1\n",'desangrar con hijos: %r'%txt())
    # Tab real
    setdoc("- a\n- b\n  - b1\n",E(V+".state.doc.line(2).to")); pg.locator('.cm-content').first.click(); pg.keyboard.press('Control+Home'); pg.keyboard.press('ArrowDown'); pg.keyboard.press('Tab')
    check(txt().startswith("- a\n  - b\n    - b1"),'Tab sangra con hijos: %r'%txt())
    # pegar URL sobre selección
    setdoc("mira esto",5)
    pg.evaluate("""()=>{const v=folio.editor.view;v.dispatch({selection:{anchor:5,head:9}});v.focus();
      const dt=new DataTransfer();dt.setData('text/plain','https://example.com/a');
      v.contentDOM.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}""")
    check(txt()=="mira [esto](https://example.com/a)",'URL sobre selección: %r'%txt())
    setdoc("mira esto",5)
    pg.evaluate("""()=>{const v=folio.editor.view;v.dispatch({selection:{anchor:5,head:9}});v.focus();
      const dt=new DataTransfer();dt.setData('text/plain','no es url');
      v.contentDOM.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}""")
    check(txt()=='mira no es url','texto normal se pega tal cual: %r'%txt())
    # fechas con @
    hoy=datetime.date.today(); man=hoy+datetime.timedelta(days=1)
    setdoc("Reunión ",8); pg.locator('.cm-content').first.click(); pg.keyboard.press('Control+End'); pg.keyboard.press('ArrowUp'); pg.keyboard.press('End')
    pg.keyboard.type('@ma'); pg.wait_for_timeout(700)
    check(pg.locator('.cm-tooltip-autocomplete').count()>=1,'menú de fechas visible')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(txt().startswith('Reunión '+man.isoformat()),'@mañana → %s: %r'%(man,txt()))
    pg.keyboard.type(' y @en 3 d'); pg.wait_for_timeout(700); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check((hoy+datetime.timedelta(days=3)).isoformat() in txt(),'@en 3 d: %r'%txt())
    # recuento de selección
    setdoc("uno dos tres cuatro",0); E("(()=>{const v=folio.editor.view;v.dispatch({selection:{anchor:0,head:7}})})()"); pg.wait_for_timeout(300)
    t=E("document.querySelector('#st-words').textContent")
    check('2 de 4' in t,'recuento de selección: %r'%t)
    E("(()=>{const v=folio.editor.view;v.dispatch({selection:{anchor:0}})})()"); pg.wait_for_timeout(300)
    check('4 palabras' in E("document.querySelector('#st-words').textContent"),'recuento total sin selección')
    check(not errs,'sin errores: %s'%errs)
    b.close()
srv.terminate()
print('OK' if not bad else 'FALLOS',ok,'ok',bad,'mal')
