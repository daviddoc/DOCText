# Cambio de nombre: la app se llama DOCText y la configuración de la bóveda está en .doctext (se migra .markdocs y .folio).
import subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1000,'height':750}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    check('DOCText' in pg.title(), 'título de la ventana: '+pg.title())
    check(E("document.querySelector('#vault-name').textContent")!='' , 'nombre visible: '+E("document.querySelector('#vault-name').textContent"))
    check('MarkDocs' not in E("document.body.innerText"), 'el texto visible ya no dice MarkDocs')
    # 1) .markdocs antigua: se pasa a .doctext antes de leer el perfil
    E("""async()=>{await folio.loadVault(new folio.adapters.MemoryAdapter('V1', {'nota.md':'# nota','.markdocs/snippets.md':'## hola\\nTexto del snippet','.markdocs/plugins.json':'{"enabled":[]}'}))}""")
    pg.wait_for_timeout(1500)
    r=E("""async()=>({nuevo:(await folio.vault.listDir('.doctext')).map(x=>x.name).sort(), viejo:(await folio.vault.listDir('.markdocs')).length, snippets:(folio.perfil.snippets||[]).map(s=>s.nombre||s.name||s.titulo||JSON.stringify(s)).join(',')})""")
    check(r['nuevo']==['plugins.json','snippets.md'] and r['viejo']==0, 'desde .markdocs: '+str(r))
    check('hola' in r['snippets'], 'el perfil lee el snippet de la carpeta migrada: '+r['snippets'])
    # 2) .folio muy antigua
    E("""async()=>{await folio.loadVault(new folio.adapters.MemoryAdapter('V2', {'nota.md':'# nota','.folio/plugins.json':'{"enabled":[]}'}))}""")
    pg.wait_for_timeout(1200)
    r=E("""async()=>({nuevo:(await folio.vault.listDir('.doctext')).map(x=>x.name), viejo:(await folio.vault.listDir('.folio')).length})""")
    check(r['nuevo']==['plugins.json'] and r['viejo']==0, 'desde .folio: '+str(r))
    # 3) Ya hay .doctext: no se toca la antigua
    E("""async()=>{await folio.loadVault(new folio.adapters.MemoryAdapter('V3', {'nota.md':'# nota','.doctext/plugins.json':'{"enabled":[]}','.markdocs/snippets.md':'## viejo\\nx'}))}""")
    pg.wait_for_timeout(1200)
    r=E("""async()=>({nuevo:(await folio.vault.listDir('.doctext')).map(x=>x.name), viejo:(await folio.vault.listDir('.markdocs')).map(x=>x.name)})""")
    check(r['nuevo']==['plugins.json'] and r['viejo']==['snippets.md'], 'con .doctext ya hecha no se mueve nada: '+str(r))
    # 4) Escribir snippets: va a .doctext
    E("""async()=>{await folio.loadVault(new folio.adapters.MemoryAdapter('V4', {'nota.md':'# nota'}))}"""); pg.wait_for_timeout(1000)
    E("""async()=>{await folio.perfil.setSnippets([{nombre:'uno',texto:'cuerpo'}])}""") if E("typeof folio.perfil.setSnippets")=='function' else None
    pg.wait_for_timeout(1500)
    names=E("""async()=>[...folio.vault.adapter.files.keys()].filter(k=>k.startsWith('.'))""")
    check(all(n.startswith('.doctext/') for n in names) and names, 'los archivos nuevos del perfil van a .doctext: '+str(names))
    check(not errs, 'sin errores JS '+str(errs))
finally: srv.terminate()
print(ok,'ok',mal,'mal')
