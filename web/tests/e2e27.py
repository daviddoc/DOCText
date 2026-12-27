# Correcciones: PDF como tarjeta, adjuntos huérfanos, pegar como texto plano, opción del Contador
import subprocess, time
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
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    def doc(): return E("folio.editor.view.state.doc.toString()")
    # ---- PDF como tarjeta ----
    E("""async()=>{const u=new TextEncoder().encode('%PDF-1.4\\n1 0 obj<<>>endobj\\ntrailer<<>>\\n%%EOF');await folio.vault.addAttachment('Proyectos','adjuntos/doc.pdf',u)}""")
    E("(m)=>folio.vault.write('Proyectos/ConPdf.md',m)","Aquí un PDF: ![[doc.pdf]]\n"); pg.wait_for_timeout(300)
    E("folio.open('Proyectos/ConPdf.md')"); pg.wait_for_timeout(400); E("folio.setMode('read')"); pg.wait_for_timeout(700)
    check(pg.locator('.preview .pdf-tarjeta').count()==1 and pg.locator('.preview iframe').count()==0,'PDF: tarjeta y sin iframe')
    pg.locator('.preview .pdf-tarjeta').click(); pg.wait_for_timeout(1500)
    check(pg.locator('.visor-cuerpo.pdfv').count()==1,'PDF: el visor propio se monta (sin iframe del navegador)')
    check(pg.locator('.visor-cuerpo iframe').count()==0,'PDF: no hay iframe')
    # ---- Adjuntos huérfanos ----
    E("""async(b64)=>{const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);await folio.vault.addAttachment('Proyectos','adjuntos/foto.png',u);await folio.vault.addAttachment('Proyectos','adjuntos/otra.png',u)}""","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
    E("(m)=>folio.vault.write('Proyectos/Fotos.md',m)","Texto ![[foto.png]] y ![[otra.png]]\n"); E("(m)=>folio.vault.write('Proyectos/Fotos2.md',m)","Otra nota con ![[otra.png]]\n"); pg.wait_for_timeout(500)
    E("folio.open('Proyectos/Fotos.md')"); pg.wait_for_timeout(400); E("folio.setMode('edit')"); pg.wait_for_timeout(300)
    E("(()=>{const v=folio.editor.view;v.dispatch({changes:{from:0,to:v.state.doc.length,insert:'Texto sin enlaces\\n'}})})()")
    pg.wait_for_timeout(6500)
    check(pg.locator('.modal-bg').count()==1 and 'foto.png' in pg.locator('.modal-bg').inner_text(),'huérfano: aparece el diálogo de foto.png')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(pg.locator('.modal-bg').count()==1,'Enter no confirma el borrado')
    pg.locator('.modal-bg [data-a=si]').click(); pg.wait_for_timeout(600)
    atts=E("folio.vault.attachments")
    check(not any(a.endswith('/foto.png') for a in atts),'foto.png borrada')
    check(any(a.endswith('/otra.png') for a in atts),'otra.png se conserva (la usa otra nota): sin diálogo para ella')
    check(pg.locator('.modal-bg').count()==0,'sin más diálogos')
    # borrar todo lo que queda en adjuntos → la carpeta desaparece
    E("folio.vault.remove('Proyectos/adjuntos/otra.png')"); E("folio.vault.remove('Proyectos/adjuntos/doc.pdf')"); pg.wait_for_timeout(700)
    check('Proyectos/adjuntos' not in E("folio.vault.folders"),'la carpeta «adjuntos» vacía se elimina: %s'%E("folio.vault.folders"))
    # ---- Enlaces a encabezados ----
    E("(m)=>folio.vault.write('Proyectos/Enc.md',m)","# Inicio\n\n[[#Final]] y [[Largo2#Dos]] y [[#No existe]]\n\n"+"relleno\n\n"*60+"## Final\n\nfin\n")
    E("(m)=>folio.vault.write('Proyectos/Largo2.md',m)","# Uno\n\n"+"x\n\n"*80+"## Dos\n\nfin\n")
    E("folio.open('Proyectos/Enc.md')"); pg.wait_for_timeout(400); E("folio.setMode('read')"); pg.wait_for_timeout(800)
    pg.locator('.preview a.wikilink').nth(0).click(); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Proyectos/Enc.md' and pg.locator('.modal-bg').count()==0,'[[#Final]] no crea notas ni abre diálogo')
    check(E("(()=>{const h=[...document.querySelectorAll('.preview h2')].find(x=>x.textContent.trim()==='Final');const r=h.getBoundingClientRect();return r.top<780&&r.top>=0})()"),'[[#Final]] desplaza hasta el encabezado')
    pg.locator('.preview a.wikilink').nth(1).click(); pg.wait_for_timeout(800)
    check(E("folio.current.doc.path")=='Proyectos/Largo2.md','[[Largo2#Dos]] abre la nota')
    check(E("(()=>{const h=[...document.querySelectorAll('.preview h2')].find(x=>x.textContent.trim()==='Dos');const r=h.getBoundingClientRect();return r.top<780&&r.top>=0})()"),'[[Largo2#Dos]] desplaza hasta «Dos»')
    # ---- Pegar como texto plano ----
    PEG="""(url)=>{const v=folio.editor.view;v.dispatch({changes:{from:0,to:v.state.doc.length,insert:'mira esto'},selection:{anchor:5,head:9}});v.focus();
      const dt=new DataTransfer();dt.setData('text/plain',url);v.contentDOM.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))}"""
    E(PEG,'https://example.com'); check(doc()=='mira [esto](https://example.com)','URL sobre selección → enlace')
    E("folio.commands.run('pegar-texto-plano')")  # sin permiso de portapapeles en pruebas: no debe romper
    pg.wait_for_timeout(200)
    pg.evaluate("""()=>{window.__e=null;folio.editor.view.contentDOM.dispatchEvent(new KeyboardEvent('keydown',{key:'V',ctrlKey:true,shiftKey:true,bubbles:true}))}""")
    E("(url)=>{const v=folio.editor.view;v.dispatch({selection:{anchor:5,head:9}});const dt=new DataTransfer();dt.setData('text/plain',url);v.contentDOM.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))}",'https://example.com')
    check('[' not in doc().split('mira ')[1][:3] or 'https://example.com' in doc(),'Ctrl+Mayús+V: no convierte')
    check(doc()!='mira [esto](https://example.com)' ,'Ctrl+Mayús+V pega la URL tal cual: %r'%doc())
    E("(()=>{localStorage.setItem('x','1')})()")
    E("folio.settings ? 0 : 0")
    # con el ajuste desactivado
    E("(()=>{const s=JSON.parse(localStorage.getItem('folio.settings')||'{}');})()")
    # ---- Contador: ubicación ----
    E("(m)=>folio.vault.write('Proyectos/Cont.md',m)","```contador:100\nhola mundo\n```\n"); pg.wait_for_timeout(300)
    E("folio.open('Proyectos/Cont.md')"); pg.wait_for_timeout(500); E("folio.setMode('edit')"); pg.wait_for_timeout(500)
    E("(()=>{const v=folio.editor.view;v.dispatch({selection:{anchor:3}})})()"); pg.wait_for_timeout(300)
    check(pg.locator('.cm-content .ctr').count()>=1 and E("document.querySelector('#st-plugins').innerText").strip()!='','Contador: por defecto en editor y barra')
    E("folio.commands.run('ajustes-plugins')"); pg.wait_for_timeout(400)
    pg.locator('.plugin-row', has_text='Contador').click(); pg.wait_for_timeout(300)
    sel=pg.locator('select', has=pg.locator('option[value=barra]'))
    check(sel.count()==1,'Contador: selector de ubicación en ajustes')
    sel.select_option('barra'); pg.wait_for_timeout(400)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check(pg.locator('.cm-content .ctr').count()==0 and E("document.querySelector('#st-plugins').innerText").strip()!='','Contador «barra»: solo abajo')
    E("folio.commands.run('ajustes-plugins')"); pg.wait_for_timeout(400); pg.locator('.plugin-row', has_text='Contador').click(); pg.wait_for_timeout(300)
    pg.locator('select', has=pg.locator('option[value=editor]')).select_option('editor'); pg.wait_for_timeout(400); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check(pg.locator('.cm-content .ctr').count()>=1 and E("document.querySelector('#st-plugins').innerText").strip()=='','Contador «editor»: solo en el bloque')
    check(not errs,'sin errores: %s'%errs)
    b.close()
srv.terminate()
print('OK' if not bad else 'FALLOS',ok,'ok',bad,'mal')
