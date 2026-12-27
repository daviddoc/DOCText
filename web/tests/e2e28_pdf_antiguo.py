import subprocess,time,base64,sys
from playwright.sync_api import sync_playwright
pdf=base64.b64encode(open('/tmp/pdfp/d.pdf','rb').read()).decode()
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
VIEJO="""(()=>{const q=['getOrInsertComputed','getOrInsert'];for(const k of q){delete Map.prototype[k];delete WeakMap.prototype[k]}delete Promise.withResolvers;delete Promise.try;
const W=window.Worker;window.Worker=function(url,o){const del=URL.createObjectURL(new Blob([`for(const k of ['getOrInsertComputed','getOrInsert']){delete Map.prototype[k];delete WeakMap.prototype[k]}delete Promise.withResolvers;delete Promise.try;`],{type:'text/javascript'}));const pre=`import ${JSON.stringify(del)};import ${JSON.stringify(String(url))};`;return new W(URL.createObjectURL(new Blob([pre],{type:'text/javascript'})),o)}})();"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    pg.on('pageerror',lambda e:print('ERR',e)); pg.on('console',lambda m:print('C',m.type,m.text[:300]) if m.type in('error','warning') else None)
    pg.add_init_script(VIEJO)
    pg.add_init_script("""window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory();return r.getDirectoryHandle('B2',{create:true})}""")
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    print('withResolvers borrado:', E("Promise.withResolvers===undefined"))
    E("""async(pdf)=>{const r=await (await navigator.storage.getDirectory()).getDirectoryHandle('B2',{create:true});
      const w=async(d,n,c)=>{const f=await d.getFileHandle(n,{create:true});const s=await f.createWritable();await s.write(c);await s.close()};
      const adj=await r.getDirectoryHandle('adjuntos',{create:true});
      await w(adj,'d.pdf',Uint8Array.from(atob(pdf),c=>c.charCodeAt(0)));
      await w(r,'ConPdf.md','PDF: ![[d.pdf]]\\n\\nY [[Otra]] y https://example.com\\n'); await w(r,'Otra.md','# Otra\\n');}""",pdf)
    E("folio.addVault()"); pg.wait_for_timeout(1500)
    E("folio.open('ConPdf.md')"); pg.wait_for_timeout(500); E("folio.setMode('read')"); pg.wait_for_timeout(800)
    pg.locator('.preview .pdf-tarjeta').click(); pg.wait_for_timeout(22000)
    print('PDF (navegador antiguo simulado): canvas', E("document.querySelectorAll('.pdfv-pagina canvas').length"), '|', E("document.querySelector('.visor-cuerpo')?.innerText.slice(0,80)"))
    # Ctrl+clic en edición
    E("folio.open('ConPdf.md')"); pg.wait_for_timeout(400); E("folio.setMode('edit')"); pg.wait_for_timeout(400)
    enl=pg.locator('.cm-content .cm-enlace').nth(1)
    print('enlaces marcados en el editor:', pg.locator('.cm-content .cm-enlace').count())
    pg.keyboard.down('Control'); enl.click(); pg.keyboard.up('Control'); pg.wait_for_timeout(700)
    print('Ctrl+clic [[Otra]] ->', E("folio.current.doc.path"))
    E("folio.open('ConPdf.md')"); pg.wait_for_timeout(400)
    pg.keyboard.down('Control'); pg.locator('.cm-content .cm-enlace').nth(0).click(); pg.keyboard.up('Control'); pg.wait_for_timeout(2500)
    print('Ctrl+clic ![[d.pdf]] -> canvas', E("document.querySelectorAll('.pdfv-pagina canvas').length"))
srv.terminate()
