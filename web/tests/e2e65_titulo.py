# Nombre del archivo como título de la nota: se ve, se edita y renombra el archivo.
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
    E("async ()=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('P', {'Notas/Reunión.md':'# Reunión\\ntexto', 'otra.md':'ver [[Reunión]]', 'Notas/Existe.md':'x'})); }"); pg.wait_for_timeout(700)
    E("folio.open('Notas/Reunión.md')"); pg.wait_for_timeout(500)
    ta=pg.locator('.cm-titulo-nota textarea')
    check(ta.count()==1 and ta.input_value()=='Reunión', 'se ve el nombre: '+(ta.input_value() if ta.count() else '—'))
    check(E("folio.editor.view.state.doc.toString()")=='# Reunión\ntexto', 'el título no entra en el texto')
    pg.screenshot(path='/tmp/titulo.png')
    # Renombrar
    ta.click(); ta.fill('Reunión equipo'); pg.keyboard.press('Enter'); pg.wait_for_timeout(900)
    check(E("folio.vault.exists('Notas/Reunión equipo.md') && !folio.vault.exists('Notas/Reunión.md')"), 'renombra el archivo')
    check(E("folio.current.doc.path")=='Notas/Reunión equipo.md', 'la pestaña sigue en la nota renombrada')
    otra=E("folio.vault.adapter.files.get('otra.md')")
    check('[[Reunión equipo]]' in otra, 'actualiza enlaces: '+otra)
    check(E("document.activeElement.classList.contains('cm-content') && folio.editor.view.state.selection.main.head===0"), 'Intro lleva al principio de la nota')
    check(ta.input_value()=='Reunión equipo', 'el título muestra el nombre nuevo')
    # Nombre que ya existe: no se renombra y vuelve al anterior
    ta.click(); ta.fill('Existe'); pg.keyboard.press('Enter'); pg.wait_for_timeout(800)
    check(E("folio.current.doc.path")=='Notas/Reunión equipo.md' and ta.input_value()=='Reunión equipo', 'nombre repetido: no cambia')
    # Escape deshace
    ta.click(); ta.fill('Otro'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Notas/Reunión equipo.md' and ta.input_value()=='Reunión equipo', 'Escape deshace')
    # Flecha arriba en la primera línea sube al título
    E("()=>{const v=folio.editor.view; v.focus(); v.dispatch({selection:{anchor:2}});}"); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(200)
    check(E("document.activeElement.tagName")!='TEXTAREA' and E("folio.editor.view.state.selection.main.head")==0, 'primera ↑: al principio de la nota')
    pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(200)
    check(E("document.activeElement.tagName")=='TEXTAREA', 'segunda ↑: sube al título')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # Cambiar de pestaña cambia el título
    E("folio.open('otra.md')"); pg.wait_for_timeout(500)
    check(ta.input_value()=='otra', 'otra pestaña: '+ta.input_value())
    # Lectura
    E("folio.setMode ? folio.setMode('read') : folio.commands.run('alternar-lectura')"); pg.wait_for_timeout(500)
    lect=E("[...document.querySelectorAll('.titulo-lectura')].map(x=>x.textContent)")
    check('otra' in lect, 'título en la lectura: '+str(lect))
    E("folio.setMode ? folio.setMode('edit') : folio.commands.run('alternar-lectura')"); pg.wait_for_timeout(300)
    # Ajuste desactivado: desaparece
    E("folio.setTituloEnNota(false)"); pg.wait_for_timeout(300)
    check(pg.locator('.cm-titulo-nota').count()==0, 'ajuste desactivado: no se ve')
    E("folio.setTituloEnNota(true)"); pg.wait_for_timeout(300)
    check(pg.locator('.cm-titulo-nota textarea').count()==1, 'ajuste activado: se ve')
    # Nombre largo (el título ocupa dos líneas): el editor sabe dónde está cada línea (si no, la selección de varias
    # líneas se dibuja mal: solo la primera)
    largo='Acta de la reunión del equipo asesor del CFIE de Valladolid sobre la formación en centros del curso 2026-2027.md'
    E("(n)=>{folio.vault.adapter.write(n, 'uno\\ndos\\ntres\\ncuatro\\ncinco').then(()=>folio.vault.refresh()).then(()=>folio.open(n));}", largo); pg.wait_for_timeout(900)
    dif=E("""()=>{const v=folio.editor.view; let m=0; for (const el of v.contentDOM.querySelectorAll('.cm-line')) { const pos=v.posAtDOM(el); const real=el.getBoundingClientRect().top - v.documentTop; m=Math.max(m, Math.abs(real - v.lineBlockAt(pos).top - (v.lineBlockAt(pos).from===0 ? v.lineBlockAt(pos).height - el.getBoundingClientRect().height : 0))); } return Math.round(m*10)/10 }""")
    check(E("document.querySelector('.cm-titulo-nota textarea').getBoundingClientRect().height") > 60 and dif < 1, f'título de dos líneas: el editor coloca bien las líneas (desfase {dif} px)')
    E("()=>{const v=folio.editor.view; v.focus(); v.dispatch({selection:{anchor:1, head:v.state.doc.line(5).from+2}});}"); pg.wait_for_timeout(300)
    r=E("[...document.querySelectorAll('.cm-selectionBackground')].map(e=>Math.round(e.getBoundingClientRect().height))")
    check(len(r)==3 and r[1]>40, 'selección de 5 líneas: tres trozos, el del medio cubre las líneas intermedias '+str(r))
    check(not errs, 'sin errores '+str(errs[:3]))
    b.close()
finally:
    srv.terminate()
print(f'{ok} ok {mal} mal')
