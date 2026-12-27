# Listas en el editor: renumeración al mover y borrar, sangría colgante, Mayús+Intro, Intro en vacío y botón numerado.
import subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
LARGO='palabra '*40
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':900,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("async ()=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('P', {'z.md':''})); }"); pg.wait_for_timeout(600)
    E("folio.open('z.md')"); pg.wait_for_timeout(400)
    def poner(t, cur=None):
        E("([t,c])=>{const v=folio.editor.view; v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}, selection:{anchor: c==null? t.length : c}}); v.focus();}", [t, cur]); pg.wait_for_timeout(200)
    doc=lambda: E("folio.editor.view.state.doc.toString()")
    # 1. Mover con Alt+↑ renumera
    poner('1. uno\n2. dos\n3. tres', cur=len('1. uno\n2. dos\n3. '))
    pg.keyboard.press('Alt+ArrowUp'); pg.wait_for_timeout(200)
    check(doc()=='1. uno\n2. tres\n3. dos', 'Alt+↑ renumera: '+repr(doc()))
    # 2. Borrar una línea renumera
    poner('1. a\n2. b\n3. c', cur=len('1. a\n2. '))
    pg.keyboard.press('Home'); pg.keyboard.press('Shift+End'); pg.keyboard.press('Shift+ArrowRight'); pg.keyboard.press('Backspace'); pg.wait_for_timeout(200)
    check(doc()=='1. a\n2. c', 'borrar renumera: '+repr(doc()))
    # 3. Deshacer vuelve atrás en un paso
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
    check(doc()=='1. a\n2. b\n3. c', 'deshacer en un paso: '+repr(doc()))
    # 4. Sangría colgante: la segunda línea visual empieza alineada con el texto, no con el guion
    poner('- '+LARGO+'\n1. '+LARGO+'\n- [ ] '+LARGO, cur=0)
    pg.wait_for_timeout(300)
    r=E("""()=>{ const out=[]; for (const el of document.querySelectorAll('.cm-content .cm-line')) {
        const t=document.createRange(); const nodo=el.firstChild; 
        const rects=[...el.getClientRects()]; const caja=el.getBoundingClientRect();
        // posición x del primer carácter de texto y del primer carácter de la 2.ª línea visual
        const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT); let n, xs=[]; 
        while((n=w.nextNode())){ for(let i=0;i<n.length;i++){ const rg=document.createRange(); rg.setStart(n,i); rg.setEnd(n,i+1); const b=rg.getBoundingClientRect(); if(b.width) xs.push([b.left,b.top,n.data[i]]); } }
        out.push(xs); } return out; }""")
    for i,xs in enumerate(r):
        # primer carácter tras la marca: el primero que es 'p' (de «palabra»)
        primero=[x for x in xs if x[2]=='p'][0]
        segunda=[x for x in xs if x[1]>xs[0][1]+5][0]
        check(abs(segunda[0]-primero[0])<1.5, f'colgante línea {i+1}: 2.ª línea en x={segunda[0]:.1f}, texto en x={primero[0]:.1f}, marca en x={xs[0][0]:.1f}')
    # 5. Mayús+Intro dentro de un elemento: sin marca nueva, alineado
    poner('- abc')
    pg.keyboard.press('Shift+Enter'); pg.keyboard.type('def'); pg.wait_for_timeout(150)
    check(doc()=='- abc\n  def', 'Mayús+Intro: '+repr(doc()))
    # 6. Intro normal continúa la lista y numera
    poner('1. a\n2. b')
    pg.keyboard.press('Enter'); pg.keyboard.type('c'); pg.wait_for_timeout(150)
    check(doc()=='1. a\n2. b\n3. c', 'Intro continúa: '+repr(doc()))
    # 7. Intro en elemento vacío anidado sube de nivel; en el primer nivel sale
    poner('- a\n  - b\n  - ')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    check(doc()=='- a\n  - b\n- ', 'Intro vacío anidado: '+repr(doc()))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    check(doc()=='- a\n  - b\n', 'Intro vacío primer nivel: '+repr(doc()))
    # 8. Tab en un elemento numerado: el hijo empieza en 1 y los demás se renumeran
    poner('1. a\n2. b\n3. c', cur=len('1. a\n2. b'))
    pg.keyboard.press('Tab'); pg.wait_for_timeout(200)
    check(doc()=='1. a\n   1. b\n2. c', 'Tab renumera: '+repr(doc()))
    # 9. Botón/comando de lista numerada por niveles
    poner('a\n  b\n  c\nd', cur=0)
    E("()=>{const v=folio.editor.view; v.dispatch({selection:{anchor:0, head:v.state.doc.length}});}")
    E("folio.commands.run('lista-numerada')"); pg.wait_for_timeout(200)
    check(doc()=='1. a\n  1. b\n  2. c\n2. d', 'lista numerada por niveles: '+repr(doc()))
    # 10. Tab en un elemento bajo una sublista existente continúa su numeración
    poner('1. a\n   1. x\n2. b\n3. c', cur=len('1. a\n   1. x\n2. b'))
    pg.keyboard.press('Tab'); pg.wait_for_timeout(200)
    check(doc()=='1. a\n   1. x\n   2. b\n2. c', 'Tab continúa sublista: '+repr(doc()))
    # 11. Nota en la que todas las líneas son de lista: escribir no debe ir aumentando la sangría
    poner('\n'.join('- etiqueta %d' % i for i in range(30)), cur=len('- etiqueta 0'))
    pad = lambda: E("getComputedStyle(document.querySelectorAll('.cm-content .cm-line')[2]).paddingLeft")
    p0 = pad()
    for _ in range(10): pg.keyboard.type('x'); pg.wait_for_timeout(30)
    check(pad() == p0, f'la sangría no crece al escribir: {p0} → {pad()}')
    check(not errs, 'sin errores '+str(errs[:3]))
    b.close()
finally:
    srv.terminate()
print(f'{ok} ok {mal} mal')
