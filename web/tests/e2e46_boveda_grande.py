import subprocess,time,sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8766','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
SIN = len(sys.argv)>1
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: print('  ',m.text[:150]) if '[markdocs]' in m.text or m.type=='error' else None)
    pg.add_init_script("""window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory();return r.getDirectoryHandle('EST',{create:true})};
      window.__largas=[]; new PerformanceObserver(l=>{for(const e of l.getEntries()) window.__largas.push(Math.round(e.duration))}).observe({entryTypes:['longtask']});""")
    pg.goto('http://localhost:8766/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("""async()=>{const r=await (await navigator.storage.getDirectory()).getDirectoryHandle('EST',{create:true});
      const w=async(d,n,c)=>{const f=await d.getFileHandle(n,{create:true});const s=await f.createWritable();await s.write(c);await s.close()};
      const tabla = Array.from({length:30000},(_, i)=>'---|---|--- fila '+i+' [[enlace '+(i%50)+']] #tag'+(i%30)).join('\\n');
      const normal = '# Nota\\n\\n'+Array.from({length:200},(_, i)=>'- punto '+i+' con [[otra '+i+']]').join('\\n');
      for(let i=0;i<60;i++){const a=await r.getDirectoryHandle('C'+i,{create:true}); for(let j=0;j<40;j++){ await w(a,'n'+j+'.md', (j===0&&i<10)? tabla : normal); }}}""")
    if SIN: E("""async()=>{const r=await (await navigator.storage.getDirectory()).getDirectoryHandle('EST');const m=await r.getDirectoryHandle('.doctext',{create:true});const f=await m.getFileHandle('plugins.json',{create:true});const s=await f.createWritable();await s.write(JSON.stringify({enabled:[],disabled:['agenda','contador','exportar','tarjetas']}));await s.close()}""")
    E("window.__t0=performance.now(); window.__arbol=null; new MutationObserver(()=>{ if(!window.__arbol && document.querySelectorAll('.tree-item, .tree-row, .tree .item').length>20) window.__arbol=performance.now()-window.__t0 }).observe(document.body,{subtree:true,childList:true})")
    t=time.time(); E("folio.addVault()")
    for _ in range(600):
        pg.wait_for_timeout(100)
        if E("folio.vault && folio.vault.files.length")==2400: break
    print('explorador: %.1fs'%(time.time()-t), 'árbol pintado a los', E("window.__arbol"), 'ms')
    for _ in range(600):
        pg.wait_for_timeout(200)
        if E("!document.querySelector('#st-index')?.textContent"): break
    print('índice: %.1fs'%(time.time()-t))
    pg.wait_for_timeout(3000)
    l=E("window.__largas"); print('tareas largas:', len(l), 'máx', max(l or [0]), 'ms, total', sum(l), 'ms', sorted(l)[-8:])
    print('plugins', E("[...folio.plugins.activos.keys()]"), errs[:3])
finally: srv.terminate()
