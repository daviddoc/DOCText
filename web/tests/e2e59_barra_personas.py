# Menú «/» (bloques y elementos) y «@» con personas de la Agenda en el editor.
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
    E("async (f)=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('Prueba', f)); }", {'a.md':'a','AGENDA.md':AG}); pg.wait_for_timeout(800)
    E("folio.open('a.md')"); pg.wait_for_timeout(300)
    txt=lambda: E("folio.editor.view.state.doc.toString()")
    def poner(t, pos=None):
        E("([t,p])=>{const v=folio.editor.view; v.dispatch({changes:{from:0,to:v.state.doc.length,insert:t}, selection:{anchor:p==null?t.length:p}}); v.focus();}", [t,pos]); pg.wait_for_timeout(80)
    menu=lambda: pg.locator('.cm-tooltip-autocomplete')
    def teclear(t): pg.keyboard.type(t, delay=30); pg.wait_for_timeout(250)
    etiquetas=lambda: pg.locator('.cm-tooltip-autocomplete li').all_inner_texts()

    # ---- Al principio de una línea, «/» abre el menú entero
    poner(''); teclear('/')
    check(menu().count()==1,'«/» al principio de línea abre el menú')
    et=' | '.join(etiquetas())
    check('Encabezado 1' in et and 'Tabla' in et and 'Fecha de hoy' in et and 'Bloque de código' in et,'ofrece bloques y elementos: '+et[:120])
    check(pg.locator('.cm-tooltip-autocomplete completion-section').count()>=2,'con secciones (Bloques / Insertar)')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    check(menu().count()==0 and txt()=='/','Esc cierra el menú y deja la «/»')

    poner(''); teclear('/h2'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='## ','«/h2» + Intro → encabezado 2: '+repr(txt()))
    poner(''); teclear('/tarea'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='- [ ] ','«/tarea» → casilla: '+repr(txt()))
    poner('- '); teclear('/tarea'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='- [ ] ','tras una viñeta, «/tarea» la convierte en casilla: '+repr(txt()))
    poner(''); teclear('/tabl'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt().startswith('| Columna 1 |') and '/' not in txt(),'«/tabla» inserta una tabla')
    poner(''); teclear('/cita'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='> ','«/cita»: '+repr(txt()))
    poner(''); teclear('/codi'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='```\n\n```' and E("folio.editor.view.state.selection.main.head")==4,'«/codigo»: bloque con el cursor dentro: '+repr(txt()))
    poner(''); teclear('/sepa'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt().startswith('---'),'«/separador»: '+repr(txt()))
    poner(''); teclear('/llam'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(txt()=='@' and menu().count()==1,'«/llamada» abre la lista de llamadas: '+repr(txt()))
    pg.keyboard.press('Escape')

    # ---- En medio de una línea: solo con letra y solo elementos de línea
    poner('hola'); teclear(' /')
    check(menu().count()==0,'en medio de una línea, «/» sola no abre nada')
    teclear('fec')
    et=' | '.join(etiquetas())
    check(menu().count()==1 and 'Encabezado' not in et and 'Fecha de hoy' in et,'«/fec» en medio ofrece solo elementos de línea: '+et)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt()=='hola 2026-12-12','la fecha de hoy se escribe en su sitio: '+repr(txt()))
    poner('hola'); teclear(' /enl'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(txt()=='hola [[]]' and menu().count()==1,'«/enlace»: [[ ]] y lista de notas: '+repr(txt()))
    pg.keyboard.press('Escape')

    # ---- Dónde NO se abre
    def sin_menu(t, m, pos=None, extra=''):
        poner(t, pos); teclear(extra or '/')
        check(menu().count()==0, 'no se abre '+m)
        pg.keyboard.press('Escape')
    sin_menu('```\ncodigo ', 'en un bloque de código', None, '/h')
    sin_menu('x `codigo ` y', 'en código en línea', 10, '/h')
    sin_menu('| a | b ', 'en una tabla', None, '/h')
    sin_menu('---\ntitulo: x \n---\ntexto', 'en la cabecera YAML', 14, '/h')
    sin_menu('[[nota ', 'dentro de un enlace [[…]]', None, '/h')
    sin_menu('[texto](http://x.com ', 'en el destino de un enlace', None, '/h')
    sin_menu('ver https://x.com', 'dentro de una dirección web (sin espacio)', None, '/doc')
    sin_menu('12', 'en una fecha 12/12', None, '/12')
    sin_menu('y', 'en «y/o»', None, '/o')
    # Lo que no encaja con nada no molesta
    poner('hola '); teclear('/usr')
    check(menu().count()==0,'«/usr» no encaja con nada: sin menú')
    # Ajuste para desactivarlo
    E("localStorage.setItem('folio:menuBarra','false')")
    poner(''); teclear('/')
    check(menu().count()==0,'con el ajuste desactivado no se abre')
    E("localStorage.removeItem('folio:menuBarra')")
    # Comando para el botón móvil
    poner('texto'); E("folio.commands.run('menu-barra')"); pg.wait_for_timeout(300)
    check(txt()=='texto /' and menu().count()==1,'comando «Insertar bloque»: pone « /» y abre el menú: '+repr(txt()))
    pg.keyboard.press('Escape')
    poner(''); E("folio.commands.run('menu-barra')"); pg.wait_for_timeout(300)
    check(txt()=='/' and menu().count()==1,'comando en línea vacía: «/» y menú')
    pg.keyboard.press('Escape')
    # Texto plano: sin menú
    E("async()=>{ await folio.vault.writeRaw('datos.csv','a;b'); await folio.vault.refresh(); }"); pg.wait_for_timeout(500)
    E("folio.open('datos.csv')"); pg.wait_for_timeout(500)
    poner(''); teclear('/')
    check(menu().count()==0,'en archivos de texto plano no se abre')
    E("folio.open('a.md')"); pg.wait_for_timeout(300)

    # ---- Personas con «@»
    check(E("folio.plugins.activos.has('agenda')"),'Agenda activa')
    pg.wait_for_timeout(600)
    n=E("(folio.plugins.registros('personas')||[]).reduce((a,r)=>a+r.items.length,0)")
    check(n>=3,f'Agenda aporta sus personas al editor ({n})')
    nombres=E("(folio.plugins.registros('personas')||[]).flatMap(r=>r.items.map(i=>i.name))")
    print('   personas:',nombres[:6])
    primero=nombres[0]; ini=primero.split()[0][:3]
    poner('hablar con '); teclear('@'+ini)
    et=etiquetas()
    check(menu().count()==1 and any(primero in x for x in et),f'«@{ini}» ofrece a {primero}: {et[:4]}')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(txt().startswith('hablar con @'+primero.split()[0]) and primero in txt(),'al elegir se escribe «@Nombre completo»: '+repr(txt()))
    poner('hablar con '); teclear('@')
    et=etiquetas()
    check(any('hoy' in x for x in et) and any(primero in x for x in et),'«@» solo muestra fechas y personas: '+str(et[:5]))
    pg.keyboard.press('Escape')
    poner(''); teclear('@')
    check(menu().count()==1 and any('Aviso' in x for x in etiquetas()) and not any(primero in x for x in etiquetas()),'«@» al principio de línea sigue ofreciendo llamadas, sin personas')
    pg.keyboard.press('Escape')
    # Al desactivar Agenda desaparecen
    E("folio.plugins.activar('agenda', false)"); pg.wait_for_timeout(500)
    check(E("(folio.plugins.registros('personas')||[]).length")==0,'sin Agenda no hay personas')
    check(not errs,'sin errores de página: '+str(errs[:2]))
    b.close()
finally:
    srv.terminate()
print(f'\n{ok} OK, {mal} FALLOS'); sys.exit(1 if mal else 0)
