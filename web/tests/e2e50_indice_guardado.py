import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8766','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
N=1200
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1280,'height':800})
    pg=ctx.new_page(); errs=[]; logs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: logs.append(m.text) if '[markdocs]' in m.text else None)
    pg.add_init_script("window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory();return r.getDirectoryHandle('EST',{create:true})};")
    pg.goto('http://localhost:8766/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("""async(n)=>{const r=await navigator.storage.getDirectory(); try{await r.removeEntry('EST',{recursive:true})}catch{}
      const d=await r.getDirectoryHandle('EST',{create:true});
      const w=async(dd,nm,c)=>{const f=await dd.getFileHandle(nm,{create:true});const s=await f.createWritable();await s.write(c);await s.close()};
      for(let i=0;i<n/20;i++){const a=await d.getDirectoryHandle('C'+i,{create:true}); for(let j=0;j<20;j++) await w(a,'n'+j+'.md','# Nota '+i+'-'+j+'\\nTexto con [[n'+((j+1)%20)+']] #etiqueta'+(i%7)+'\\n'+'palabra'+(i*20+j)+'\\n');}}""",N)
    # 1) apertura en frío
    E("folio.addVault()")
    for _ in range(300):
        pg.wait_for_timeout(100)
        if any('índice hecho' in l for l in logs): break
    frio=[l for l in logs if 'índice hecho' in l][-1]; print('  frío :',frio)
    check(f'{N} notas, 0 de la copia' in frio,'primera vez: se leen todas las notas')
    pg.wait_for_timeout(4500)   # la copia se guarda unos segundos después
    n=E("""async()=>new Promise((ok)=>{const q=indexedDB.open('folio');q.onsuccess=()=>{const g=q.result.transaction('indice').objectStore('indice').getAllKeys();g.onsuccess=()=>ok(g.result.length)}})""")
    check(n==1,'la copia del índice queda guardada')
    # 2) se cambia una nota desde fuera y se reabre (recargando la página)
    E("""async()=>{const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('EST');const a=await d.getDirectoryHandle('C3');const f=await a.getFileHandle('n4.md');const s=await f.createWritable();await s.write('# Cambiada\\nfrase_unica_nueva\\n');await s.close();}""")
    logs.clear()
    pg.reload(); pg.wait_for_timeout(500)
    for _ in range(300):
        pg.wait_for_timeout(100)
        if any('índice hecho' in l for l in logs): break
    caliente=[l for l in logs if 'índice hecho' in l]
    print('  tibio:',caliente[-1] if caliente else logs[-5:])
    check(caliente and f'{N-1} de la copia guardada' in caliente[-1],'segunda vez: todas menos la cambiada salen de la copia')
    check(E("folio.index.search('frase_unica_nueva').length")==1,'la nota cambiada se ha vuelto a leer (se encuentra su texto nuevo)')
    check(E("folio.index.search('palabra5').length")>0,'las demás se buscan igual que antes')
    check(E("folio.index.tags().length")==7,'etiquetas bien (7)')
    check(E("folio.index.backlinks('C0/n1.md').length")>=1,'enlaces entrantes bien')
    # 3) nota nueva y nota borrada entre aperturas
    E("""async()=>{const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('EST');const a=await d.getDirectoryHandle('C1');await a.removeEntry('n2.md');const f=await a.getFileHandle('nueva.md',{create:true});const s=await f.createWritable();await s.write('nueva');await s.close();}""")
    pg.wait_for_timeout(4500)
    logs.clear(); pg.reload(); pg.wait_for_timeout(500)
    for _ in range(300):
        pg.wait_for_timeout(100)
        if any('índice hecho' in l for l in logs): break
    l=[x for x in logs if 'índice hecho' in x][-1]; print('  tras añadir y borrar:',l)
    check(E("folio.vault.files.length")==N and E("folio.index.notes.size")==N,'una nota nueva y una borrada: el índice cuadra')
    check(E("folio.index.notes.has('C1/n2.md')")==False and E("folio.index.notes.has('C1/nueva.md')")==True,'la borrada ya no está y la nueva sí')
    check(not errs,'sin errores JS '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(f'\n{ok} OK, {mal} fallos')
