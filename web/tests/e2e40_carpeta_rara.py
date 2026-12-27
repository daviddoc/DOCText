import subprocess,time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("""window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory();return r.getDirectoryHandle('BW',{create:true})};
      const orig=FileSystemDirectoryHandle.prototype.entries;
      FileSystemDirectoryHandle.prototype.entries=function(){ if(this.name==='Rara'){ return (async function*(){ throw new DOMException('A requested file or directory could not be found at the time an operation was processed.','NotFoundError'); })(); } return orig.call(this); };""")
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("""async()=>{const r=await (await navigator.storage.getDirectory()).getDirectoryHandle('BW',{create:true});
      const w=async(d,n,c)=>{const f=await d.getFileHandle(n,{create:true});const s=await f.createWritable();await s.write(c);await s.close()};
      await w(r,'Uno.md','# uno'); const rara=await r.getDirectoryHandle('Rara',{create:true}); await w(rara,'x.md','x'); const ok=await r.getDirectoryHandle('Buena',{create:true}); await w(ok,'Dos.md','# dos');}""")
    E("folio.addVault()"); pg.wait_for_timeout(2000)
    print('archivos:', E("folio.vault && folio.vault.files"))
    print('aviso:', E("document.querySelector('.notice')?.textContent"))
    print('OK' if E("folio.vault && folio.vault.files.includes('Buena/Dos.md')") else 'FALLO', errs)
finally: srv.terminate()
