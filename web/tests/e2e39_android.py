from playwright.sync_api import sync_playwright
AG=open('/home/claude/agenda-plugin/test/AGENDA.md').read()
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':412,'height':860},has_touch=True,is_mobile=True).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(path='/home/claude/folio/tests/fake_android.js')
    pg.add_init_script("window.__uris && 0")
    pg.add_init_script("localStorage.setItem('folio:androidCarpetaOfrecida','true')")  # sin el ofrecimiento de carpeta de la primera vez
    # Para simular que la app se cierra y se vuelve a abrir: los archivos «de fuera» y los internos sobreviven.
    pg.add_init_script("""(()=>{try{for(const [k,v] of JSON.parse(localStorage.getItem('test:uris')||'[]')) window.__uris.set(k,v);
      for(const [k,v] of JSON.parse(localStorage.getItem('test:interno')||'[]')) window.__interno.set(k,v);}catch{}})()""")
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1800)
    E=pg.evaluate
    check(E("folio.vault.adapter.kind")=='android','arranca en modo Android')
    check(set(E("[...folio.plugins.activos.keys()]"))>={'agenda','contador','exportar'},'plugins de serie activos')
    check(not E("[...window.__interno.keys()].some(k=>k.startsWith('.doctext/plugins/agenda/'))"),'son de serie: ya no se copian a .doctext')
    # llega la agenda desde MiXplorer
    E("(t)=>{window.__uris.set('content://mix/tmp1', t); window.markdocsAbrirNativo({uri:'content://mix/tmp1', nombre:'! ≡ 01 AGENDA.md', escritura:true})}", AG); pg.wait_for_timeout(1500)
    check('! ≡ 01 AGENDA.md' in E("folio.vault.files"),'«Abrir con»: el archivo aparece en la lista')
    check(E("window.__agendaFolio.store.path")=='! ≡ 01 AGENDA.md','la Agenda lo reconoce')
    check(pg.locator('.ag-app:visible').count()==1,'y se abre la vista de la agenda')
    # cambio desde la agenda: se escribe en la uri
    antes=E("window.__uris.get('content://mix/tmp1')")
    E("window.__agendaFolio.store.insertar(window.__agendaFolio.C.mkItem({kind:'tarea',text:'Tarea desde Android'}))"); pg.wait_for_timeout(800)
    check('Tarea desde Android' not in E("window.__uris.get('content://mix/tmp1')"),'guardado diferido: mientras se usa la app no se escribe en el archivo de MiXplorer')
    check('Tarea desde Android' in E("window.__agendaFolio.store.texto"),'pero la app ve sus cambios')
    E("window.markdocsAlSalir()"); pg.wait_for_timeout(500)
    check('Tarea desde Android' in E("window.__uris.get('content://mix/tmp1')"),'al salir de la app se escriben en el archivo de MiXplorer')
    # vuelve a llegar con otra copia temporal (ya subida a OneDrive y con otro cambio)
    nuevo=E("window.__uris.get('content://mix/tmp1')")+"\n"
    E("(t)=>{window.__uris.set('content://mix/tmp2', t.replace('Tarea desde Android','Tarea cambiada en el PC')); window.markdocsAbrirNativo({uri:'content://mix/tmp2', nombre:'! ≡ 01 AGENDA.md'})}", nuevo); pg.wait_for_timeout(1500)
    check(E("folio.vault.files.filter(f=>f.includes('AGENDA')).length")==1,'la segunda vez sustituye a la anterior (mismo nombre)')
    check('Tarea cambiada en el PC' in E("window.__agendaFolio.store.texto"),'y se lee el texto nuevo')
    E("window.__agendaFolio.store.insertar(window.__agendaFolio.C.mkItem({kind:'tarea',text:'Otra tarea'}))"); pg.wait_for_timeout(800)
    E("window.markdocsAlSalir()"); pg.wait_for_timeout(500)
    check('Otra tarea' in E("window.__uris.get('content://mix/tmp2')") and 'Otra tarea' not in E("window.__uris.get('content://mix/tmp1')"),'y escribe en la copia nueva')
    # selector
    E("window.__uris.set('content://onedrive/elegido','# Elegido\\n')")
    E("folio.commands.run('abrir-archivo')"); pg.wait_for_timeout(900)
    check(E("folio.current && folio.current.doc.path")=='Elegido.md','«Abrir archivo…» desde el selector')
    # escribir en un archivo suelto: no llega al original hasta Guardar, cerrar la nota o salir
    pg.locator('.cm-content').first.click(); pg.keyboard.press('Control+End'); pg.keyboard.type('linea uno'); pg.wait_for_timeout(1200)
    check('linea uno' not in E("window.__uris.get('content://onedrive/elegido')"),'al escribir no se toca el original')
    check(E("document.querySelector('#st-save').textContent")=='Se guardará al salir','el estado dice «Se guardará al salir»')
    check(E("JSON.parse(localStorage.getItem('markdocs:pendientes'))['Elegido.md'].texto").endswith('linea uno'),'los cambios quedan guardados en la app por si se cierra de golpe')
    E("folio.commands.run('guardar')"); pg.wait_for_timeout(700)
    check(E("window.__uris.get('content://onedrive/elegido')").endswith('linea uno'),'«Guardar» lo escribe en el original')
    check(E("document.querySelector('#st-save').textContent")=='Guardado','y el estado vuelve a «Guardado»')
    pg.locator('.cm-content').first.click(); pg.keyboard.type(' y dos'); pg.wait_for_timeout(1200)
    E("folio.closeTab()"); pg.wait_for_timeout(700)
    check(E("window.__uris.get('content://onedrive/elegido')").endswith('linea uno y dos'),'cerrar la nota también lo escribe')
    E("folio.open('Elegido.md')"); pg.wait_for_timeout(500)
    # audio que llega de fuera: al minirreproductor, no al editor
    E("window.__uris.set('content://kdrive/audio','xx')")
    E("window.markdocsAbrirNativo({uri:'content://kdrive/audio', nombre:'Clase 3.m4a', escritura:false})"); pg.wait_for_timeout(1000)
    check(E("folio.reproductor.path")=='Clase 3.m4a','un audio abierto desde fuera va al minirreproductor')
    check('No existe' not in (E("[...document.querySelectorAll('.notice')].map(n=>n.textContent).join(' ')") or ''),'y no dice «No existe»')
    check(E("folio.current.doc.path")=='Elegido.md','la nota abierta sigue siendo la misma')
    E("folio.reproductor.cerrar && folio.reproductor.cerrar()")
    # sin bóveda (cerrada): lo que llega se sigue abriendo
    E("folio.closeVault()"); pg.wait_for_timeout(800)
    check(E("folio.vault && folio.vault.adapter.kind")=='android','cerrar la bóveda en Android vuelve a la lista de archivos de la app')
    E("folio.commands.run('demo')"); pg.wait_for_timeout(800)
    E("window.__uris.set('content://onedrive/otro','# Otro\\n')")
    E("window.markdocsAbrirNativo({uri:'content://onedrive/otro', nombre:'Otro.md', escritura:true})"); pg.wait_for_timeout(1200)
    check(E("folio.vault.adapter.kind")=='android' and E("folio.current && folio.current.doc.path")=='Otro.md','sin la lista de la app (demostración), un archivo que llega vuelve a ella y se abre')
    E("()=>{folio.addVault();}"); pg.wait_for_timeout(400)
    check('Acceso a todos los archivos' in (E("document.querySelector('.modal')?.textContent") or ''),'«Añadir carpeta como bóveda» pide el permiso de archivos')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    E("folio.open('Elegido.md')"); pg.wait_for_timeout(300)
    # nota nueva: en el almacenamiento de la app
    E("folio.vault.createNote('', 'Nota local', 'hola')"); pg.wait_for_timeout(500)
    check(E("window.__interno.has('Nota local.md')"),'las notas nuevas van al almacenamiento de la app')
    # quitar de la lista
    E("folio.vault.remove('Elegido.md')"); pg.wait_for_timeout(500)
    check('Elegido.md' not in E("folio.vault.files") and E("window.__uris.has('content://onedrive/elegido')"),'«Quitar de la lista» no borra el original')
    # exportar a PDF → guardar como
    E("folio.open('Nota local.md')"); pg.wait_for_timeout(500)
    E("folio.plugins.activos.get('exportar').api.exportar.descargar('x.pdf', new Uint8Array([1,2,3]), 'application/pdf')"); pg.wait_for_timeout(400)
    check(E("window.__guardados.length")==1,'exportar usa «guardar como» del sistema')
    # atrás
    check(E("window.markdocsAtras()") in ('true','false'),'botón atrás responde')
    check(E("window.markdocsAlSalir()")=='ok','al salir guarda')
    pg.screenshot(path='/tmp/android.png')
    # nota suelta → raíz de la bóveda (almacenamiento de la app) → Guardar como (selector del sistema) → archivo suelto
    E("folio.commands.run('nota-suelta')"); pg.wait_for_timeout(500)
    check(E("folio.current.doc.path")=='Sin título.md','nota suelta en la raíz de la bóveda')
    pg.keyboard.type('# Acta rápida\nhola'); pg.wait_for_timeout(900)
    E("folio.commands.run('guardar-como')"); pg.wait_for_timeout(1200)
    check(E("window.__uris.get('content://guardado/Acta rápida.md')")=='# Acta rápida\nhola','guardar como: selector de Android con el nombre del título')
    check(E("folio.current.doc.path")=='Acta rápida.md' and not E("folio.vault.files.includes('Sin título.md')"),'se sigue editando el archivo elegido; el borrador desaparece')
    # nueva sesión: la lista empieza vacía; las notas de la app siguen ahí, ocultas
    pg.keyboard.type('pendiente al cerrar'); pg.wait_for_timeout(1200)
    E("localStorage.setItem('test:interno', JSON.stringify([...window.__interno]))")
    E("window.__uris.delete('content://guardado/Acta rápida.md')")  # la copia temporal ya no existe al volver
    E("localStorage.setItem('test:uris', JSON.stringify([...window.__uris]))")
    pg.reload(); pg.wait_for_function("window.folio && folio.vault && folio.vault.adapter", timeout=20000); pg.wait_for_timeout(2500)
    check(E("folio.vault.adapter.kind")=='android','vuelve a arrancar')
    check(E("folio.vault.files.length")==0,'la lista empieza vacía '+str(E("folio.vault.files")))
    check(E("window.__interno.has('Nota local.md')"),'las notas de la app no se borran')
    check('Acta rápida' in (E("[...document.querySelectorAll('.notice')].map(n=>n.textContent).join(' ')") or ''),'avisa de los cambios que no llegaron a guardarse')
    E("folio.commands.run('android-notas-app')"); pg.wait_for_timeout(500)
    check('Nota local.md' in E("folio.vault.files"),'«Mostrar las notas guardadas en la app» las enseña')
    E("folio.commands.run('android-notas-app')"); pg.wait_for_timeout(500)
    check('Nota local.md' not in E("folio.vault.files"),'y se pueden volver a ocultar')
    E("folio.vault.createNote('', 'Nota de hoy', 'x'); 0"); pg.wait_for_timeout(800)
    check('Nota de hoy.md' in E("folio.vault.files"),'las notas nuevas de la sesión sí se ven')
    # el archivo vuelve a llegar (otra copia): se ofrece recuperar lo que no se guardó
    E("window.__uris.set('content://guardado/Acta2','# Acta rápida\\nhola')")
    E("window.markdocsAbrirNativo({uri:'content://guardado/Acta2', nombre:'Acta rápida.md', escritura:true}); 0"); pg.wait_for_timeout(800)
    check(pg.locator('.modal-bg').count()==1 and 'Recuperar' in pg.locator('.modal-bg').inner_text(),'pregunta si recuperar los cambios')
    pg.locator('.modal-bg button', has_text='Recuperar').click(); pg.wait_for_timeout(900)
    check('pendiente al cerrar' in E("folio.docText(folio.current.doc)"),'recuperados en el editor')
    E("window.markdocsAlSalir()"); pg.wait_for_timeout(500)
    check('pendiente al cerrar' in E("window.__uris.get('content://guardado/Acta2')"),'y se escriben en el archivo nuevo al salir')
    check(not errs,'sin errores '+str(errs[:3]))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
