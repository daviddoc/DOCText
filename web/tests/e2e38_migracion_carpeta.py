import subprocess,time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
M=open('/home/claude/folio/examples/plugins/contador/manifest.json').read(); J=open('/home/claude/folio/examples/plugins/contador/main.js').read()
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("""window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory();return r.getDirectoryHandle('BM',{create:true})}""")
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("""async([m,j])=>{const r=await (await navigator.storage.getDirectory()).getDirectoryHandle('BM',{create:true});
      const w=async(d,n,c)=>{const f=await d.getFileHandle(n,{create:true});const s=await f.createWritable();await s.write(c);await s.close()};
      const cfg=await r.getDirectoryHandle('.folio',{create:true}); const pl=await (await cfg.getDirectoryHandle('plugins',{create:true})).getDirectoryHandle('contador',{create:true});
      await w(pl,'manifest.json',m); await w(pl,'main.js',j); await w(pl,'data.json','{"ubicacion":"editor"}'); await w(cfg,'plugins.json','{"enabled":["contador"]}'); await w(r,'Nota.md','# hola\\n');}""",[M,J])
    E("folio.addVault()"); pg.wait_for_timeout(2500)
    r=E("""async()=>({markdocs:(await folio.vault.listDir('.doctext')).map(x=>x.name), folio:(await folio.vault.listDir('.folio')).length, data: await folio.vault.readRaw('.doctext/plugins/contador/data.json'), activos:[...folio.plugins.activos.keys()], aviso: document.querySelector('.notice')?.textContent})""")
    print(r); print('OK' if r['folio']==0 and 'contador' in r['activos'] and 'editor' in r['data'] else 'FALLO', errs)
finally: srv.terminate()
