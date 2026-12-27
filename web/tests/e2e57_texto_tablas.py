# Pestañas cerradas, órdenes de texto, pegar de PDF y CSV, transponer, barra de ubicación, archivos de texto plano,
# teclado en menús y @ con fechas en la Agenda.
import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
AG=open('/home/claude/agenda-plugin/test/AGENDA.md').read()
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1200,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.clock.install(time='2026-12-12T10:00:00')
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    def boveda(f):
        E("async (f)=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('Prueba', f)); }", f); pg.wait_for_timeout(700)
    txt=lambda: E("folio.editor.view.state.doc.toString()")
    def poner(t, a=None, h=None):
        E("([t,a,h])=>{const v=folio.editor.view; v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}, selection: a==null?{anchor:0}:{anchor:a,head:h==-1?t.length:(h??a)}}); v.focus();}", [t,a,h])
    cmd=lambda c: E(f"folio.commands.run('{c}')")
    def pegar(t):
        E("(t)=>{const dt=new DataTransfer(); dt.setData('text/plain',t); folio.editor.view.contentDOM.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}", t); pg.wait_for_timeout(200)

    boveda({'a.md':'a','b.md':'b','c.md':'c','Carpeta/Sub/nota.md':'# Uno\n\ntexto\n\n## Dos\n\nmás\n\n### Tres\n\nfin\n\n## Cuatro\n','datos.csv':'a;b\n1;2','conf.json':'{"x": 1}'})
    # ---- Pestañas
    for n in 'abc': E(f"folio.open('{n}.md',{{newTab:true}})"); pg.wait_for_timeout(120)
    E("(()=>{folio.closeTab()})()"); pg.wait_for_timeout(300)
    check(not E("folio.group.tabs.some(t=>t.doc.path==='c.md')"),'pestañas: c cerrada')
    cmd('reabrir-pestana'); pg.wait_for_timeout(400)
    check(E("folio.current.doc.path")=='c.md' and E("folio.group.tabs.findIndex(t=>t.doc.path==='c.md')")==E("folio.group.tabs.length-1"),'reabrir la última cerrada, en su sitio')
    E("(()=>{const g=folio.group; folio.activate(g, g.tabs.findIndex(t=>t.doc.path==='a.md'))})()"); pg.wait_for_timeout(150)
    E("folio.cerrarVarias(folio.group, folio.group.tabs.slice(folio.group.active+1))"); pg.wait_for_timeout(500)
    check([t for t in E("folio.group.tabs.map(t=>t.doc.path)")]==['a.md'] or E("folio.group.tabs.map(t=>t.doc.path)")[-1]=='a.md','cerrar las de la derecha')

    # ---- Órdenes de texto
    poner('pera\nmanzana\nuva\n\nzeta\nalfa', 2)
    cmd('texto-ordenar-az'); pg.wait_for_timeout(100)
    check(txt()=='manzana\npera\nuva\n\nzeta\nalfa','ordenar A→Z sin selección: solo el bloque del cursor')
    poner('- [ ] 15/12 b\n- [ ] 2026-12-01 a\n- sin fecha', 0, -1)
    cmd('texto-ordenar-fecha'); pg.wait_for_timeout(100)
    check(txt()=='- [ ] 2026-12-01 a\n- [ ] 15/12 b\n- sin fecha','ordenar por fecha')
    poner('uno\ndos\ntres', 0)
    cmd('texto-unir-lineas'); pg.wait_for_timeout(100)
    check(txt()=='uno dos\ntres','unir líneas sin selección: con la siguiente')
    poner('a\nb\n\nc\nd', 0, -1)
    cmd('texto-unir-parrafos'); pg.wait_for_timeout(100)
    check(txt()=='a b\n\nc d','unir párrafos')
    poner('a\n\nb\n\n\nc', 0, -1)
    cmd('texto-quitar-vacias'); pg.wait_for_timeout(100)
    check(txt()=='a\nb\nc','quitar líneas en blanco')
    poner('Dijo "hola" y `"x"`.', 0)
    cmd('texto-comillas-es'); pg.wait_for_timeout(100)
    check(txt()=='Dijo «hola» y `"x"`.','comillas españolas (sin tocar el código)')
    E("folio.editor.view.dispatch({selection:{anchor:0}}); 0")

    # ---- Pegar de PDF
    poner('')
    PDF='La psicología educativa investiga los cambios\nresultantes en el co-\nnocimiento del alumno y su capacidad de\nautorregulación ante las tareas.'
    pegar(PDF)
    check(txt()==PDF,'PDF: se pega tal cual')
    check(pg.locator('.notice.show .notice-accion').count()==1,'PDF: aviso con «Limpiar»')
    pg.locator('.notice.show .notice-accion').click(); pg.wait_for_timeout(200)
    check(txt()=='La psicología educativa investiga los cambios resultantes en el conocimiento del alumno y su capacidad de autorregulación ante las tareas.','PDF: «Limpiar» une palabras partidas y líneas')
    E("folio.commands.run('deshacer')"); pg.wait_for_timeout(150)
    check(txt()==PDF,'PDF: Ctrl+Z vuelve al texto pegado')
    poner('')
    pegar('# Título\n\n- uno\n- dos\n- tres')
    check(pg.locator('.notice.show .notice-accion').count()==0 or 'PDF' not in pg.locator('.notice').inner_text(),'Markdown normal: sin aviso de PDF')

    # ---- Pegar CSV
    poner('Antes\n')
    E("folio.editor.view.dispatch({selection:{anchor:6}}); 0")
    pegar('Nombre;Fecha;Horas\nAna;15/11/2026;3\nJuan;02/01/2027;10\nEva;01/12/2026;2')
    t=txt()
    check('| Nombre' in t and '| Juan' in t and ';' not in t,'CSV con ; → tabla directa')
    E("folio.commands.run('deshacer')"); pg.wait_for_timeout(150)
    check('Ana;15/11/2026;3' in txt(),'CSV: Ctrl+Z devuelve el CSV pegado')
    E("folio.commands.run('rehacer')"); pg.wait_for_timeout(150)
    poner('')
    pegar('Hola, qué tal\nBien, gracias')
    check('|' not in txt(),'frase con comas: no se toma por CSV')
    # ordenar por fecha y transponer
    poner('| Nombre | Fecha | Horas |\n| --- | --- | --- |\n| Ana | 15/11/2026 | 3 |\n| Juan | 02/01/2027 | 10 |\n| Eva | 01/12/2026 | 2 |\n', 60)
    E("(()=>{const v=folio.editor.view; const l=v.state.doc.line(3); v.dispatch({selection:{anchor:l.from+9}})})()")
    cmd('tabla-ordenar-asc'); pg.wait_for_timeout(150)
    filas=[l.split('|')[1].strip() for l in txt().split('\n')[2:5]]
    check(filas==['Ana','Eva','Juan'],f'ordenar por columna de fechas dd/mm/aaaa: {filas}')
    cmd('tabla-transponer'); pg.wait_for_timeout(150)
    t=txt().split('\n')
    check(t[0].replace(' ','')=='|Nombre|Ana|Eva|Juan|' and t[2].replace(' ','')=='|Fecha|15/11/2026|01/12/2026|02/01/2027|' and t[3].replace(' ','')=='|Horas|3|2|10|','transponer: filas ↔ columnas')

    # ---- Barra de ubicación
    E("folio.open('Carpeta/Sub/nota.md')"); pg.wait_for_timeout(300)
    E("(()=>{const v=folio.editor.view; const l=v.state.doc.line(11); v.dispatch({selection:{anchor:l.from}}); v.focus();})()"); pg.wait_for_timeout(300)
    ub=E("[...folio.group.el.querySelectorAll('.g-ubicacion .ub-i')].map(b=>b.textContent)")
    check(ub==['Carpeta','Sub','nota','Uno','Dos','Tres'],f'barra de ubicación: {ub}')
    pg.locator('.g-ubicacion .ub-enc', has_text='Dos').click(); pg.wait_for_timeout(200)
    menu=E("[...document.querySelectorAll('.menu .menu-item')].map(b=>b.textContent)")
    check('Dos' in menu and 'Cuatro' in menu and any('Tres' in x for x in menu),f'menú de un encabezado: hermanos e hijos {menu}')
    pg.keyboard.press('ArrowDown'); pg.keyboard.press('ArrowDown')
    check(E("document.activeElement.classList.contains('menu-item')"),'menú: ↓ entra en las opciones')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    pg.locator('.g-ubicacion .ub-enc', has_text='Dos').click(); pg.wait_for_timeout(150)
    pg.locator('.menu .menu-item', has_text='Cuatro').click(); pg.wait_for_timeout(250)
    check(E("folio.editor.view.state.doc.lineAt(folio.editor.view.state.selection.main.head).text")=='## Cuatro','saltar a un encabezado desde el menú')
    E("folio.app=0; window.folio.settings=0; 0")
    E("(()=>{localStorage.setItem('folio:barraUbicacion','false'); folio.groups().forEach(g=>g.ubic.pintar());})()")
    check(E("folio.group.el.querySelector('.g-ubicacion').hidden")==True,'se puede desactivar en Ajustes')
    E("(()=>{localStorage.setItem('folio:barraUbicacion','true'); folio.groups().forEach(g=>g.ubic.pintar());})()")

    # ---- Menús largos con teclado: la opción que estaba oculta se desplaza a la vista
    E("""(()=>{const items=[]; for(let i=0;i<80;i++) items.push({label:'Opción '+i, run:()=>{}}); folio.mostrarMenu(100,100,items);})()"""); pg.wait_for_timeout(150)
    for i in range(60): pg.keyboard.press('ArrowDown')
    vis=E("(()=>{const m=document.querySelector('.menu'), a=document.activeElement; const r=a.getBoundingClientRect(), mr=m.getBoundingClientRect(); return [a.textContent, r.top>=mr.top-1 && r.bottom<=mr.bottom+1]})()")
    check(vis[0]=='Opción 59' and vis[1],f'menú largo: la opción 60 está enfocada y a la vista {vis}')
    pg.keyboard.press('End'); 
    check(E("document.activeElement.textContent")=='Opción 79','Fin va a la última')
    pg.keyboard.press('Escape')

    # ---- Archivos de texto plano
    check(pg.locator('#tree .tree-item[data-path="datos.csv"], #tree [data-path="datos.csv"]').count()>0,'el .csv sale en el explorador')
    E("folio.open('datos.csv')"); pg.wait_for_timeout(300)
    check(E("folio.current.doc.path")=='datos.csv' and txt()=='a;b\n1;2','se abre en el editor')
    check(E("folio.group.el.classList.contains('texto-plano')"),'como texto plano (sin lectura)')
    E("(t)=>{const v=folio.editor.view; v.dispatch({changes:{from:v.state.doc.length,insert:'\\n3;4'}})}"); pg.wait_for_timeout(1000)
    check(E("folio.vault.adapter.files.get('datos.csv')")=='a;b\n1;2\n3;4','y se guarda')
    E("folio.open('a.md')"); pg.wait_for_timeout(200)
    check(not E("folio.group.el.classList.contains('texto-plano')"),'las notas siguen siendo Markdown')

    # ---- Agenda: @ con fechas
    boveda({'__01_AGENDA.md':AG}); pg.wait_for_timeout(800)
    E("folio.commands.run('agenda:abrir')"); pg.wait_for_timeout(700)
    campo=pg.locator('.agr-in').first
    campo.click(); campo.type('Reunión @mañ'); pg.wait_for_timeout(250)
    sug=E("[...document.querySelectorAll('.ag-sug button')].map(b=>b.textContent)")
    check(any('2026-12-13' in s for s in sug),f'Agenda: @mañ sugiere mañana {sug}')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    check('2026-12-13' in campo.input_value(),f'Agenda: elige la fecha → {campo.input_value()}')
    campo.fill(''); campo.type('@mar'); pg.wait_for_timeout(250)
    sug=E("[...document.querySelectorAll('.ag-sug button')].map(b=>b.textContent)")
    check(any('2026-12-15' in s for s in sug),f'Agenda: @mar sugiere martes {sug}')
    check(not errs,'sin errores: '+str(errs[:3]))
finally: srv.kill()
print(f'\n{ok} OK, {mal} fallos'); sys.exit(1 if mal else 0)
