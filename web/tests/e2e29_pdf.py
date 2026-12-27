import subprocess,time,base64,sys
from playwright.sync_api import sync_playwright
pdf=base64.b64encode(open('/tmp/pdfp/d.pdf','rb').read()).decode()
CASOS={
 'normal':"",
 'worker_falla':"window.Worker=function(){throw new Error('bloqueado')}",
 'worker_mudo':"window.Worker=function(){const t=new EventTarget();t.postMessage=()=>{};t.terminate=()=>{};t.removeEventListener=t.removeEventListener.bind(t);return t}",
}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for nombre,js in CASOS.items():
        pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
        pg.on('pageerror',lambda e:print('ERR',e)); pg.on('console',lambda m:print('  C',m.text[:150]) if '[folio] PDF' in m.text else None)
        if js: pg.add_init_script(js)
        pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1500)
        E=pg.evaluate
        E("""async(pdf)=>{await folio.vault.addAttachment('','adjuntos/d.pdf',Uint8Array.from(atob(pdf),c=>c.charCodeAt(0)));await folio.vault.write('P.md','![[d.pdf]]\\n')}""",pdf)
        E("folio.open('P.md')"); pg.wait_for_timeout(400); E("folio.setMode('read')"); pg.wait_for_timeout(800)
        t0=time.time(); pg.locator('.preview .pdf-tarjeta').click()
        try: pg.wait_for_selector('.pdfv-pagina canvas',timeout=30000)
        except Exception: pass
        print(nombre,'canvas',E("document.querySelectorAll('.pdfv-pagina canvas').length"),'texto',E("document.querySelectorAll('.pdfv-pagina span').length"),'%.1fs'%(time.time()-t0), E("document.querySelector('.pdfv-estado')?.textContent||''"))
