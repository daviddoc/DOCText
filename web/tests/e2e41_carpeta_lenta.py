import subprocess,time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: print('  ',m.text) if '[markdocs]' in m.text else None)
    pg.add_init_script("""window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory();return r.getDirectoryHandle('BP',{create:true})};
      const orig=FileSystemDirectoryHandle.prototype.entries;
      // Windows lento: 25 ms por carpeta
      FileSystemDirectoryHandle.prototype.entries=async function*(){ await new Promise(r=>setTimeout(r,25)); yield* orig.call(this); };""")
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("""async()=>{const r=await (await navigator.storage.getDirectory()).getDirectoryHandle('BP',{create:true});
      const w=async(d,n,c)=>{const f=await d.getFileHandle(n,{create:true});const s=await f.createWritable();await s.write(c);await s.close()};
      for(let i=0;i<40;i++){const a=await r.getDirectoryHandle('A'+i,{create:true}); for(let j=0;j<10;j++){const c=await a.getDirectoryHandle('B'+j,{create:true}); await w(c,'n.md','# '+i+'-'+j); await w(c,'img.png','x');}}}""")
    t=time.time(); E("folio.addVault()")
    seen=[]
    for _ in range(100):
        pg.wait_for_timeout(100); txt=E("document.querySelector('.tree-leyendo')?.textContent||''")
        if txt: seen.append(txt)
        if E("folio.vault && folio.vault.files.length")==400: break
    print('tiempo hasta el explorador: %.1fs'%(time.time()-t), '| progreso visto:', seen[-1:] )
    print('notas', E("folio.vault.files.length"), 'carpetas', E("folio.vault.folders.length"), 'adjuntos', E("folio.vault.attachments.length"), errs)
finally: srv.terminate()
