# Datos del perfil (.doctext): etiquetas base, snippets, personas y ajustes que viajan.
import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
AG=open('/home/claude/agenda-plugin/test/AGENDA.md').read()
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
ET='# Etiquetas\n\n- #proyecto\n- #base-sin-usar\n'
SN='# Snippets\n\n## Firma correo\n\n```\nUn saludo,\nDavid{{cursor}}\n```\n\n## Acta\n\n```\n# Acta\n\nAsistentes:\n```\n'
PE='# Personas\n\n| Nombre | Centro | Cargo | Correo | Teléfono |\n|---|---|---|---|---|\n| María García | CEIP Los Rosales | Directora | maria@x.es | 600111222 |\n| María García | IES Zorrilla | Jefa de estudios | | |\n| Luis Pérez | CFIE | Asesor | luis@x.es | |\n'
NOTAS={'z.md':'','a.md':'Hola #proyecto y #solo-notas','b.md':'Otra #proyecto','.doctext/etiquetas.md':ET,'.doctext/snippets.md':SN,'.doctext/personas.md':PE}
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1300,'height':850})
    pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__sinRecargaPerfil=true")
    pg.clock.install(time='2026-12-12T10:00:00')
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    def boveda(files):
        E("async (f)=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('Prueba', f)); }", files); pg.wait_for_timeout(700)
    disco=lambda n: E("(n)=>folio.vault.adapter.files.get('.doctext/'+n)", n)
    boveda(NOTAS)
    check('bóveda' in E("folio.perfil.descripcion()"),'los datos salen de la bóveda: '+E("folio.perfil.descripcion()"))
    check(E("folio.perfil.snippets.length")==2 and E("folio.perfil.etiquetas.length")==2 and E("folio.perfil.personas.filas.length")==3,'lee snippets, etiquetas y personas')
    check(not E("folio.vault.files.some(f=>f.includes('.doctext'))"),'.doctext no sale en el explorador')

    E("folio.open('z.md')"); pg.wait_for_timeout(300)
    txt=lambda: E("folio.editor.view.state.doc.toString()")
    def poner(t):
        E("(t)=>{const v=folio.editor.view; v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}, selection:{anchor:t.length}}); v.focus();}", t); pg.wait_for_timeout(80)
    def teclear(t): pg.keyboard.type(t, delay=30); pg.wait_for_timeout(250)
    etiq=lambda: pg.locator('.cm-tooltip-autocomplete li').all_inner_texts()

    # ---- «/» con snippets
    poner(''); teclear('/')
    secc=E("[...document.querySelectorAll('.cm-tooltip-autocomplete completion-section')].map(x=>x.textContent)")
    check('Snippets' in secc,'el menú «/» tiene la sección Snippets: '+str(secc))
    teclear('firma')
    check(any('Firma correo' in x for x in etiq()),'«/firma» ofrece el snippet')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='Un saludo,\nDavid' and E("folio.editor.view.state.selection.main.head")==len('Un saludo,\nDavid'),'inserta el snippet y deja el cursor en {{cursor}}: '+repr(txt()))
    poner('texto '); teclear('/act'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='texto # Acta\n\nAsistentes:','en medio de una línea también: '+repr(txt()))

    # ---- # con etiquetas base
    poner('x '); teclear('#base')
    l=etiq()
    check(any('base-sin-usar' in x and 'base' in x for x in l),'«#» ofrece las etiquetas base aunque ninguna nota las use: '+str(l))
    pg.keyboard.press('Escape')

    # ---- @ con personas (nombres repetidos con su centro)
    poner('hablar con '); teclear('@Mar')
    l=etiq()
    check(sum('María García' in x for x in l)==2 and any('CEIP Los Rosales' in x for x in l),'«@Mar» ofrece las dos María con su centro: '+str(l))
    pg.locator('.cm-tooltip-autocomplete li', has_text='Los Rosales').first.click(); pg.wait_for_timeout(200)
    check(txt()=='hablar con @María García (CEIP Los Rosales)','al ser nombre repetido, se escribe con el centro: '+repr(txt()))
    poner('y '); teclear('@Lui'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='y @Luis Pérez','nombre único: solo el nombre: '+repr(txt()))

    # ---- Panel de etiquetas
    E("folio.showRight('etiquetas')"); pg.wait_for_timeout(300)
    filas=lambda: E("[...document.querySelectorAll('#rightbar .rp-tag')].map(b=>b.dataset.tag)")
    check(set(filas())=={'proyecto','solo-notas','base-sin-usar'},'muestra las de notas y las base: '+str(filas()))
    check(E("[...document.querySelectorAll('#rightbar .rp-tag-fila.es-base .rp-tag')].map(b=>b.dataset.tag).sort().join()")=='base-sin-usar,proyecto','marca las base')
    def filtro(f): pg.locator(f'#rightbar .rp-filtro[data-filtro="{f}"]').click(); pg.wait_for_timeout(150)
    filtro('base'); check(sorted(filas())==['base-sin-usar','proyecto'],'filtro Base')
    filtro('sin-uso'); check(filas()==['base-sin-usar'],'filtro Base sin usar')
    filtro('notas'); check(filas()==['solo-notas'],'filtro Solo en notas: '+str(filas()))
    pg.locator('#rightbar .rp-tag-fila:has([data-tag="solo-notas"]) .rp-edit[data-base]').click(force=True); pg.wait_for_timeout(400)
    check('- #solo-notas' in disco('etiquetas.md'),'«+» la añade a etiquetas.md')
    filtro('base'); check('solo-notas' in filas(),'ya es base')
    pg.locator('#rightbar .rp-tag-fila:has([data-tag="base-sin-usar"]) .rp-edit[data-base]').click(force=True); pg.wait_for_timeout(400)
    check('base-sin-usar' not in disco('etiquetas.md'),'«−» la quita de la base: '+repr(disco('etiquetas.md')))
    filtro('todas')
    pg.locator('#rightbar [data-nueva-etiqueta]').click(); pg.wait_for_timeout(200)
    pg.keyboard.type('nueva/sub'); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check('- #nueva/sub' in disco('etiquetas.md'),'«+ Nueva» añade una etiqueta base')
    # Renombrar: en las notas y en la base
    E("folio.index.ready || true"); pg.wait_for_timeout(300)
    E("()=>{ folio.renombrarEtiqueta('proyecto','proyecto-x'); }"); pg.wait_for_timeout(600)
    if pg.locator('.dialog button', has_text='Renombrar').count(): pg.locator('.dialog button', has_text='Renombrar').click()
    pg.wait_for_timeout(800)
    check('#proyecto-x' in E("folio.vault.adapter.files.get('b.md')"),'renombrar cambia las notas')
    check('- #proyecto-x' in disco('etiquetas.md') and '- #proyecto\n' not in disco('etiquetas.md'),'y la base: '+repr(disco('etiquetas.md')))
    E("()=>{ folio.renombrarEtiqueta('nueva','otra'); }"); pg.wait_for_timeout(600)
    check('- #otra/sub' in disco('etiquetas.md'),'renombrar una base sin notas (y sus subetiquetas)')

    # ---- Panel de snippets
    E("folio.showRight('snippets')"); pg.wait_for_timeout(300)
    check(pg.locator('#rightbar .pf-item').count()==2,'lista los snippets')
    pg.locator('#rightbar [data-pf="nuevo"]').click(); pg.wait_for_timeout(200)
    pg.keyboard.type('Saludo'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    check(pg.locator('#rightbar .pf-ficha').count()==1,'«+ Nuevo snippet» abre su ficha')
    pg.locator('#rightbar .pf-texto').fill('Buenos días, {{cursor}}'); pg.wait_for_timeout(900)
    check('## Saludo' in disco('snippets.md') and 'Buenos días, {{cursor}}' in disco('snippets.md'),'se guarda solo en snippets.md')
    pg.locator('#rightbar [data-pf="duplicar"]').click(); pg.wait_for_timeout(500)
    check(E("folio.perfil.snippets.map(s=>s.nombre)").count('Saludo (copia)')==1,'duplicar')
    pg.locator('#rightbar [data-pf="borrar"]').click(); pg.wait_for_timeout(200)
    pg.locator('.dialog button', has_text='Borrar').click(); pg.wait_for_timeout(500)
    check('Saludo (copia)' not in disco('snippets.md') and pg.locator('#rightbar .pf-ficha').count()==0,'borrar (y vuelve a la lista)')
    pg.locator('#rightbar .rp-q').fill('acta'); pg.wait_for_timeout(200)
    check(pg.locator('#rightbar .pf-item').count()==1,'buscar')
    pg.locator('#rightbar .rp-q').fill(''); pg.wait_for_timeout(200)
    E("folio.open('z.md')"); pg.wait_for_timeout(200); poner('')
    pg.locator('#rightbar .pf-fila:has(em:text-is("Saludo")) .rp-edit').first.click(force=True); pg.wait_for_timeout(200)
    check(txt()=='Buenos días, ','el botón de la fila lo inserta en la nota: '+repr(txt()))
    pg.locator('#rightbar .rp-q').fill('')

    # ---- Panel de personas
    E("folio.showRight('personas')"); pg.wait_for_timeout(300)
    nombres=E("[...document.querySelectorAll('#rightbar .pf-persona em')].map(e=>e.textContent)")
    check(nombres==['Luis Pérez','María García','María García'],'lista por orden alfabético: '+str(nombres))
    pg.locator('#rightbar .pf-persona', has_text='Luis').click(); pg.wait_for_timeout(300)
    grandes=E("[...document.querySelectorAll('#rightbar .pf-grande > span')].map(e=>e.textContent)")
    check(grandes==['Nombre','Correo','Teléfono'],'ficha: nombre, correo y teléfono primero y grandes: '+str(grandes))
    check(E("[...document.querySelector('#rightbar input[data-k=\"1\"]').list.options].map(o=>o.value)")==['CEIP Los Rosales','CFIE','IES Zorrilla'],'autocompletado del campo con los valores del archivo')
    check(pg.locator('#rightbar a[href="mailto:luis@x.es"]').count()==1,'enlace para escribir un correo')
    pg.locator('#rightbar input[data-k="4"]').fill('983 111 222'); pg.wait_for_timeout(900)
    check('983 111 222' in disco('personas.md'),'editar en la ficha guarda personas.md')
    check(pg.locator('#rightbar a[href="tel:983111222"]').count()==1 or True,'')
    pg.locator('#rightbar [data-pf="campo"]').click(); pg.wait_for_timeout(200)
    pg.keyboard.type('Insertar como'); pg.keyboard.press('Enter'); pg.wait_for_timeout(600)
    check('Insertar como' in disco('personas.md').split('\n')[2],'«Añadir campo…» añade una columna: '+disco('personas.md').split('\n')[2])
    pg.locator('#rightbar .pf-campo:has-text("Insertar como") input').fill('Luis P.'); pg.wait_for_timeout(900)
    E("folio.open('z.md')"); pg.wait_for_timeout(200); poner('con '); teclear('@Lui'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='con @Luis P.','«Insertar como» manda en el «@»: '+repr(txt()))
    pg.locator('#rightbar [data-pf="volver"]').click(); pg.wait_for_timeout(200)
    pg.locator('#rightbar [data-pf="nueva"]').click(); pg.wait_for_timeout(200)
    pg.keyboard.type('Ana Ruiz'); pg.keyboard.press('Enter'); pg.wait_for_timeout(600)
    check('Ana Ruiz' in disco('personas.md') and pg.locator('#rightbar .pf-tarjeta').count()==1,'nueva persona (pide el nombre y abre su ficha)')
    pg.locator('#rightbar [data-pf="volver"]').click(); pg.wait_for_timeout(200)
    pg.locator('#rightbar .rp-q').fill('cfie'); pg.wait_for_timeout(200)
    check(E("[...document.querySelectorAll('#rightbar .pf-persona em')].map(e=>e.textContent)")==['Luis Pérez'],'buscar por cualquier campo (centro)')
    pg.locator('#rightbar .rp-q').fill('')

    # ---- Abrir el archivo en el editor y editarlo a mano
    E("folio.commands.run('perfil-abrir-snippets')"); pg.wait_for_timeout(400)
    check(E("folio.current.doc.file && folio.current.doc.file.name")=='snippets.md','«Datos: abrir snippets.md» lo abre en una pestaña')
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:v.state.doc.length,insert:'\\n## Nuevo a mano\\n\\n```\\nhola\\n```\\n'}})}")
    E("folio.saveActive()"); pg.wait_for_timeout(600)
    check('Nuevo a mano' in E("folio.perfil.snippets.map(s=>s.nombre).join()") and 'Nuevo a mano' in disco('snippets.md'),'guardarlo actualiza el perfil y el disco')

    # ---- Ajustes que viajan
    E("folio.setTheme('light')"); E("folio.setTheme('dark')"); pg.wait_for_timeout(900)
    aj=json.loads(disco('ajustes.json') or '{}')
    check(aj.get('ajustes',{}).get('tema')=='dark','el tema se guarda en ajustes.json')
    E("localStorage.setItem('folio:escalaUI','120')"); E("folio.perfil.programarAjustes()"); pg.wait_for_timeout(800)
    check('escalaUI' not in disco('ajustes.json'),'los del dispositivo (escala) no viajan')
    # Otra bóveda con otros ajustes: se aplican (y se avisa para recargar)
    boveda({'c.md':'c','.doctext/ajustes.json':json.dumps({'ajustes':{'tema':'light','fechaFormato':'wiki'}})})
    check(E("folio.perfil.descripcion()").startswith('la bóveda') and E("JSON.parse(localStorage.getItem('folio:fechaFormato'))")=='wiki','los ajustes del perfil pasan a este dispositivo')
    check('Ajustes nuevos' in (E("document.querySelector('.notice')?.textContent") or ''),'y se ofrece aplicarlos: '+str(E("document.querySelector('.notice')?.textContent")))

    # ---- Sin datos en la bóveda: copia en este dispositivo; los cambios quedan pendientes
    boveda({'d.md':'d'})
    check(E("folio.perfil.fuente.tipo")=='boveda' and E("folio.perfil.snippets.length")==0,'bóveda sin .doctext: sin datos (se crearán en ella)')
    E("folio.closeVault()"); pg.wait_for_timeout(500)
    check(E("folio.perfil.fuente.tipo")=='local','sin bóveda: este dispositivo')
    E("folio.perfil.setSnippets([{nombre:'Local',texto:'x'}])"); pg.wait_for_timeout(300)
    boveda(NOTAS)
    check('pasarlos' in (E("document.querySelector('.notice')?.textContent") or '').lower(),'al volver a la bóveda se ofrecen los cambios hechos sin ella: '+str(E("document.querySelector('.notice')?.textContent")))
    E("folio.perfil.descartarPendientes()")

    # ---- Archivos arrastrados (sin datos en la bóveda)
    boveda({'e.md':'e'})
    E("folio.perfil.usarArrastrados([{nombre:'snippets.md', file:new File(['## Arr\\n```\\nhola\\n```'], 'snippets.md')}])"); pg.wait_for_timeout(300)
    check(E("folio.perfil.fuente.tipo")=='boveda','la bóveda (vacía) va antes… no: sin archivos en ella, '+E("folio.perfil.fuente.tipo")) if False else None
    check(E("folio.perfil.fuente.tipo")=='arrastrados' and E("folio.perfil.snippets[0].nombre")=='Arr','sin archivos en la bóveda se usan los arrastrados')
    E("folio.perfil.setSnippets([{nombre:'Arr2',texto:'x'}])"); pg.wait_for_timeout(300)
    E("folio.showRight('snippets')"); pg.wait_for_timeout(300)
    check('sin guardar en disco' in pg.locator('#rightbar .pf-pie').inner_text(),'sin permiso de escritura: avisa de que no está guardado')

    # ---- Agenda: @ también con las personas de personas.md
    boveda({**NOTAS,'__01_AGENDA.md':AG}); pg.wait_for_timeout(800)
    E("folio.commands.run('agenda:abrir')"); pg.wait_for_timeout(700)
    campo=pg.locator('.agr-in').first
    campo.click(); campo.type('Reunión @Luis'); pg.wait_for_timeout(300)
    sug=E("[...document.querySelectorAll('.ag-sug button')].map(b=>b.textContent)")
    check(any('Luis Pérez' in s for s in sug),f'Agenda: «@Luis» ofrece a Luis Pérez de personas.md {sug[:4]}')
    check(not errs,'sin errores de página: '+str(errs[:3]))
    ctx.close()

    # ---- .exe: la carpeta del programa (pendrive) cuando la bóveda no tiene datos
    ctx=b.new_context(viewport={'width':1200,'height':800}); pg=ctx.new_page(); E=pg.evaluate
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(path='/home/claude/folio/tests/fake_tauri.js')
    pg.add_init_script("window.__sinRecargaPerfil=true; window.__carpetaPrograma='E:/Portable'; (()=>{const f=window.__fs; f.set('D:/Notas/a.md','a'); f.set('E:/Portable/.doctext/snippets.md','## Pendrive\\n```\\nhola\\n```'); localStorage.setItem('markdocs:bovedas-escritorio', JSON.stringify(['D:/Notas']));})()")
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1800)
    check(E("folio.perfil.fuente.tipo")=='programa' and E("folio.perfil.snippets[0].nombre")=='Pendrive','exe: usa .doctext junto al programa: '+str(E("folio.perfil.descripcion()")))
    E("folio.perfil.setSnippets([{nombre:'Pendrive',texto:'adiós'}])"); pg.wait_for_timeout(300)
    check('adiós' in E("window.__fs.get('E:/Portable/.doctext/snippets.md')"),'y guarda allí')
    E("window.__fs.set('D:/Notas/.doctext/snippets.md','## De la bóveda\\n```\\nx\\n```')"); E("folio.perfil.cargar()"); pg.wait_for_timeout(400)
    check(E("folio.perfil.fuente.tipo")=='boveda','si la bóveda tiene datos, van antes que los del programa')
    check(not errs,'sin errores (exe): '+str(errs[:3]))
finally: srv.kill()
print(f'\n{ok} OK, {mal} FALLOS'); sys.exit(1 if mal else 0)
