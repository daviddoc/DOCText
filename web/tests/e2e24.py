# Lote A: adjuntos, incrustaciones, llamadas, resaltado
import subprocess, time, base64
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; bad=0
def check(c,m):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',m)
PNG="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("folio.open('Proyectos/Ideas.md')"); pg.wait_for_timeout(300)
    # guardar un adjunto junto a la nota
    r=E("""async(b64)=>{const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const f=await folio.vault.addAttachment('Proyectos','adjuntos/foto.png',u);return f}""",PNG)
    check(r is not None,'addAttachment devuelve algo: %s'%r)
    atts=E("folio.vault.attachments")
    check(any(a.endswith('foto.png') for a in atts),'attachments lista foto.png: %s'%atts)
    # nota con todo
    md="# T\n\n==resaltado== y ![[foto.png|120]]\n\n> [!tip]- Plegada\n> cuerpo\n\n> [!warning] Aviso\n> otro\n\n![[Ideas]]\n"
    E("(m)=>folio.vault.write('Proyectos/Prueba.md',m)",md); pg.wait_for_timeout(300)
    E("folio.open('Proyectos/Prueba.md')"); pg.wait_for_timeout(400)
    E("folio.setMode('read')"); pg.wait_for_timeout(1200)
    html=E("document.querySelector('.preview')?.innerHTML||''")
    check('<mark' in html,'mark renderizado')
    check('callout' in html,'callout renderizado')
    check(E("document.querySelectorAll('.preview details.callout').length")==1,'una llamada plegable')
    check(E("document.querySelectorAll('.preview .callout-warning, .preview .callout[data-callout=warning]').length")>=1,'llamada warning')
    check(E("document.querySelectorAll('.preview img').length")>=1,'imagen presente')
    check('embed-nota' in html,'nota incrustada')
    check(E("[...document.querySelectorAll('.preview img')].some(i=>i.naturalWidth>0)"),'imagen cargada (blob)')
    check(E("document.querySelector('.preview img')?.getAttribute('width')||document.querySelector('.preview img')?.style.width")in('120','120px'),'ancho 120')
    # bucle de incrustación
    E("(m)=>folio.vault.write('Proyectos/A.md',m)","# A\n\n![[B]]\n"); E("(m)=>folio.vault.write('Proyectos/B.md',m)","# B\n\n![[A]]\n")
    E("folio.open('Proyectos/A.md')"); pg.wait_for_timeout(1200)
    check(E("document.querySelectorAll('.preview .embed-nota').length")<5,'bucle de incrustación contenido')
    # pegar imagen en el editor
    E("folio.open('Proyectos/Prueba.md')"); pg.wait_for_timeout(500)
    E("folio.setMode('edit')"); pg.wait_for_timeout(500)
    pg.evaluate("""async(b64)=>{const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const f=new File([u],'image.png',{type:'image/png'});const dt=new DataTransfer();dt.items.add(f);
      folio.editor.view.focus();folio.editor.view.dispatch({selection:{anchor:0}});
      const ev=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});
      folio.editor.view.contentDOM.dispatchEvent(ev);}""",PNG); pg.wait_for_timeout(800)
    txt=E("folio.editor.view.state.doc.toString()")
    check(txt.startswith('![[') ,'pegado inserta enlace: %r'%txt[:40])
    check(any('Proyectos/adjuntos/' in a for a in E("folio.vault.attachments")),'adjunto guardado junto a la nota')
    # @ abre menú de llamadas
    E("folio.editor.view.dispatch({changes:{from:0,to:folio.editor.view.state.doc.length,insert:''}})"); pg.locator('.cm-content').first.click(); pg.keyboard.type('@'); pg.wait_for_timeout(900)
    check(pg.locator('.cm-tooltip-autocomplete').count()>=1,'menú @ visible')
    pg.keyboard.type('avi'); pg.wait_for_timeout(300); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(E("folio.editor.view.state.doc.line(1).text").startswith('> [!'),'@ inserta llamada: %r'%E("folio.editor.view.state.doc.line(1).text"))
    # visor y renombrado
    E("(m)=>folio.vault.write('Proyectos/Enlaza.md',m)",'![[foto.png|120]]\n'); pg.wait_for_timeout(400)
    adj=[a for a in E("folio.vault.attachments") if a.endswith('foto.png')][0]
    E("(a)=>folio.openAdjunto(a)",adj); pg.wait_for_timeout(600)
    check(E("document.querySelectorAll('.visor-adjunto img').length")==1,'visor de imagen abierto')
    E("(a)=>folio.renameWithLinks(a,'Proyectos/adjuntos/logo.png','attachment')",adj); pg.wait_for_timeout(900)
    check('![[logo.png|120]]' in E("folio.vault.read('Proyectos/Enlaza.md')"),'renombrar actualiza ![[ ]]: %r'%E("folio.vault.read('Proyectos/Enlaza.md')")[:80])
    check(E("document.querySelectorAll('.visor-adjunto').length")==0,'visor se cierra al renombrar')
    check(not errs,'sin errores de página: %s'%errs)
    b.close()
srv.terminate()
print('OK' if not bad else 'FALLOS',ok,'ok',bad,'mal')
