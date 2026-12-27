import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    E=pg.evaluate
    # ---------- duplicar pestaña ----------
    E("""async()=>{const t=Array.from({length:300},(_, i)=>'Línea número '+i).join('\\n'); await folio.vault.write('Larga.md', t); await folio.open('Larga.md',{newTab:true});}"""); pg.wait_for_timeout(500)
    E("document.querySelector('.cm-scroller').scrollTop=2400"); pg.wait_for_timeout(300)
    n0=E("folio.group.tabs.length")
    E("folio.commands.run('duplicar-pestana')"); pg.wait_for_timeout(700)
    check(E("folio.group.tabs.length")==n0+1,'duplicar crea otra pestaña')
    nombres=E("[...document.querySelectorAll('.tab-name')].map(x=>x.textContent)")
    print('  pestañas:',nombres)
    check(any(n.endswith('· 1') for n in nombres) and any(n.endswith('· 2') for n in nombres),'las dos llevan número (· 1, · 2)')
    st=E("document.querySelector('.cm-scroller').scrollTop")
    check(abs(st-2400)<120,f'la copia empieza en el mismo sitio ({st})')
    E("document.querySelector('.cm-scroller').scrollTop=0"); pg.wait_for_timeout(300)
    # escribir en la copia
    E("(()=>{const v=folio.group.editor.view; v.dispatch({changes:{from:0,insert:'ABC '}, selection:{anchor:0}})})()"); pg.wait_for_timeout(300)
    # pasar a la pestaña 1: debe recordar dónde iba (≈2400) y ver el cambio
    E("folio.activate(folio.group, folio.group.tabs.length-2)"); pg.wait_for_timeout(800)
    st=E("document.querySelector('.cm-scroller').scrollTop")
    txt=E("folio.group.editor.view.state.doc.line(1).text")
    check(txt.startswith('ABC '),'el cambio hecho en una pestaña se ve en la otra')
    check(abs(st-2400)<150,f'cada pestaña recuerda su posición ({st})')
    E("folio.activate(folio.group, folio.group.tabs.length-1)"); pg.wait_for_timeout(800)
    st=E("document.querySelector('.cm-scroller').scrollTop")
    check(st<150,f'la otra sigue arriba ({st})')
    # menú contextual
    pg.locator('.tab').first.click(button='right'); pg.wait_for_timeout(200)
    check(pg.locator('.menu >> text=Duplicar pestaña').count()>=1,'el menú de la pestaña ofrece «Duplicar pestaña»')
    pg.keyboard.press('Escape'); pg.mouse.click(5,5)
    # cerrar duplicadas
    E("folio.closeTab(folio.group, folio.group.tabs.length-1)"); pg.wait_for_timeout(300)
    check(E("folio.group.tabs.length")==n0+0 or E("folio.group.tabs.length")==n0,'se cierra una y queda la otra')
    # ---------- cursor de bloque y multicursor ----------
    E("document.documentElement.dataset.cursor='bloque'; document.documentElement.dataset.parpadeo='si'")
    E("folio.activate(folio.group, folio.group.active)"); pg.wait_for_timeout(300)
    E("(()=>{const v=folio.group.editor.view; v.dispatch({selection:{anchor:3}}); v.focus()})()")
    pg.keyboard.press('Control+Alt+ArrowDown'); pg.keyboard.press('Control+Alt+ArrowDown'); pg.keyboard.press('Control+Alt+ArrowDown'); pg.wait_for_timeout(300)
    nsel=E("folio.group.editor.view.state.selection.ranges.length")
    check(nsel>=3,f'multicursor activo ({nsel} cursores)')
    muestras=E("""async()=>{const out=[];const t0=performance.now();
      while(performance.now()-t0<3000){
        const est=[...document.querySelectorAll('.cm-cursor-char')].map(e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)');
        const capa=[...document.querySelectorAll('.cm-cursorLayer .cm-cursor')].filter(e=>getComputedStyle(e).display!=='none').map(e=>getComputedStyle(e).opacity!=='0');
        out.push({n:est.length+capa.length, v:[...est,...capa]});
        await new Promise(r=>setTimeout(r,50));}
      return out}""")
    todos_igual=all(len(set(m['v']))<=1 for m in muestras if m['n']>1)
    cambia=len({m['v'][0] for m in muestras if m['n']})>1
    print('  cursores visibles por muestra:',sorted({m['n'] for m in muestras}))
    check(todos_igual,'todos los cursores parpadean a la vez')
    check(cambia,'y el parpadeo existe (se apagan y se encienden)')
    E("document.documentElement.dataset.cursor='barra'")
    # ---------- carpetas ----------
    E("""async()=>{await folio.vault.createFolder('','Proyectos'); await folio.vault.createFolder('Proyectos','Erasmus'); await folio.vault.createFolder('Proyectos/Erasmus','Estonia 2026'); await folio.vault.write('Proyectos/Erasmus/Estonia 2026/Diario.md','x')}"""); pg.wait_for_timeout(500)
    E("folio.commands.run('ir-carpeta')"); pg.wait_for_timeout(300)
    pg.keyboard.type('estonia'); pg.wait_for_timeout(300)
    items=E("[...document.querySelectorAll('.switcher-item')].map(x=>x.innerText.replace(/\\n/g,' | '))")
    print('  resultados:',items[:3])
    check(len(items)>=1 and 'Estonia 2026' in items[0],'el buscador de carpetas encuentra «Estonia 2026»')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    r=E("""(()=>{const f=document.querySelector('.tree-row.hallada');if(!f)return null;const c=document.querySelector('#tree, .tree, #explorer')||f.parentElement;const a=f.getBoundingClientRect(),b=c.getBoundingClientRect();return {p:f.dataset.path,visible:a.top>=b.top-2&&a.bottom<=b.bottom+2}})()""")
    print('  ',r)
    check(r and r['p']=='Proyectos/Erasmus/Estonia 2026' and r['visible'],'el explorador se despliega hasta la carpeta y la marca')
    check(E("!!document.querySelector('.tree-row.folder.open[data-path=\"Proyectos/Erasmus\"]')"),'las carpetas del camino quedan abiertas')
    # Ctrl+O con «/»
    E("folio.explorer.carpetaMarcada=null; folio.explorer.abiertas.clear(); folio.explorer.render()")
    E("folio.commands.run('abrir-rapido')"); pg.wait_for_timeout(300)
    pg.keyboard.type('/erasm'); pg.wait_for_timeout(300)
    items=E("[...document.querySelectorAll('.switcher-item')].map(x=>x.innerText.replace(/\\n/g,' | '))")
    check(items and 'Erasmus' in items[0],'Ctrl+O con «/» también busca carpetas')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check(E("document.querySelector('.tree-row.hallada')?.dataset.path")=='Proyectos/Erasmus','y lleva a la carpeta elegida')
    check(not errs,'sin errores JS '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(f'\n{ok} OK, {mal} fallos')
