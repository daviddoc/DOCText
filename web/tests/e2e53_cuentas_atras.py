import subprocess, time, sys, json
sys.path.insert(0,'/home/claude/folio/tests')
from agenda_util import instalar
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1300,'height':800})
    pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.clock.install(time='2026-11-10T10:00:00')   # 10 días de 10 a 20/11
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    E=pg.evaluate
    instalar(pg)
    md=lambda: E("folio.vault.read('__01_AGENDA.md')")
    check(E("document.querySelector('#cuentas').hidden")==True,'sin #countdown: el panel no se ve')
    # añadir tareas con la etiqueta (una en el meta con barra, otras en el texto, una sin fin, una hecha)
    t=md()
    nuevas=['- [ ] 2026-11-10--2026-11-20 | Entregar la memoria #countdown',
            '- [ ] 2026-11-01--2026-11-12 | Curso IA #countdown',
            '- [ ] 2026-11-10 | Sin fin #countdown',
            '- [x] 2026-11-10--2026-11-20 | Hecha #countdown',
            '- [ ] 2026-11-05--2026-11-30 | Una más #countdown',
            '- [ ] 2026-11-05--2026-11-25 | Otra más #countdown',
            '- [ ] 2026-11-10--2026-11-20 | Sin etiqueta']
    t=t.replace('## Tareas\n','## Tareas\n\n'+'\n'.join(nuevas)+'\n',1)
    t=t.replace('Miércoles\n','Miércoles\n    - 2026-11-10--2026-11-28 ----------- | Jornada evento #countdown\n    - 2026-11-12--2026-12-19 ----------- #-ABIERT·cur·VIBE-COD | [PERIODO INSCRIPCIÓN] #countdown\n',1)
    E("(t)=>folio.vault.write('__01_AGENDA.md', t)",t); pg.wait_for_timeout(1200)
    check(E("document.querySelector('#cuentas').hidden")==False,'con #countdown: aparece el panel bajo el explorador')
    items=lambda: E("[...document.querySelectorAll('.ca-item')].map(e=>e.querySelector('.ca-txt').textContent+'|'+e.querySelector('.ca-dias').textContent+'|'+e.querySelector('.ca-fecha').textContent+'|'+e.querySelector('.ca-barra').dataset.estado+'|'+e.querySelector('.ca-relleno').style.width)")
    l=items(); print(l)
    check(len(l)==3,'3 visibles; sin fin y sin etiqueta no cuentan')
    check(l[0].startswith('Curso IA|Faltan 2 días|12/11|naranja|18.18%'),'la más urgente primero: Curso IA, naranja al 18 %')
    check(any(x.startswith('Entregar la memoria|Faltan 10 días|20/11|verde|100%') for x in l),'primer día: verde al 100 %, límite dd/MM')
    check(pg.locator('.ca-mas').inner_text()=='+4 más','«+4 más» (5 tareas con la hecha + 2 eventos)')
    pg.locator('.ca-mas').click(); pg.wait_for_timeout(200)
    check(pg.locator('.ca-item').count()==7,'desplegado: 7')
    check(any('#-ABIERT·cur·VIBE-COD | [PERIODO INSCRIPCIÓN]' in x for x in items()),'evento: el panel enseña proyecto y texto, sin fecha ni #countdown')
    check(any('Jornada evento' in x for x in items()) and any(x.startswith('Hecha|') for x in items()),'el evento y la hecha con #countdown salen')
    # tamaño: se redimensiona arrastrando el separador
    h0=E("document.querySelector('.cuentas-lista').offsetHeight")
    box=pg.locator('.cuentas-sep').bounding_box()
    pg.mouse.move(box['x']+40,box['y']+3); pg.mouse.down(); pg.mouse.move(box['x']+40,box['y']-60,steps=5); pg.mouse.up(); pg.wait_for_timeout(200)
    h1=E("document.querySelector('.cuentas-lista').offsetHeight")
    check(h1>h0+30 or h0>=E("Math.round(document.querySelector('#sidebar').clientHeight*0.7)")-2,f'arrastrar el separador cambia la altura ({h0}→{h1})')
    # la altura se recuerda
    check(E("localStorage.getItem('folio:cuentasAlto')")!=None,'altura guardada en ajustes')
    # paso del tiempo: 15/11 → 50 % (amarillo), 20/11 → rojo, 23/11 → vencida
    def en(fecha):
        pg.clock.set_fixed_time(fecha); pg.evaluate("window.dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(300)
        return E("(()=>{const e=[...document.querySelectorAll('.ca-item')].find(e=>e.querySelector('.ca-txt').textContent.startsWith('Entregar'));return e&&[e.querySelector('.ca-dias').textContent,e.querySelector('.ca-barra').dataset.estado,e.querySelector('.ca-relleno').style.width,e.querySelector('.ca-barra').getAttribute('aria-valuenow')]})()")
    pg.wait_for_timeout(500)
    check(en('2026-11-14T10:00:00')[1:3]==['verde','60%'],'14/11: verde 60 %')
    r=en('2026-11-15T10:00:00'); check(r[1]=='amarillo' and r[2]=='50%','15/11: amarillo en el 50 % justo')
    r=en('2026-11-18T10:00:00'); check(r[1]=='naranja' and r[0]=='Faltan 2 días','18/11: naranja')
    r=en('2026-11-19T10:00:00'); check(r[0]=='Falta 1 día','19/11: «Falta 1 día»')
    r=en('2026-11-20T10:00:00'); check(r[0]=='Termina hoy' and r[1]=='rojo' and r[2]=='100%','20/11: rojo, barra entera, «Termina hoy»')
    r=en('2026-11-22T10:00:00'); check(r[0]=='Venció hace 2 días' and r[1]=='rojo','22/11: vencida en rojo')
    # clic abre la tarea en la Agenda
    pg.locator('.ca-item', has_text='Entregar').click(); pg.wait_for_timeout(700)
    check(pg.locator('.ag-ficha').count()==1 and 'Entregar la memoria' in pg.locator('.agf-txt').input_value(),'clic: abre la ficha de esa tarea en la Agenda')
    # quitar la etiqueta desde la ficha: desaparece del panel
    pg.locator('[data-f=cuenta-quitar]').click(); pg.wait_for_timeout(900)
    check('#countdown' not in [l for l in md().split('\n') if 'Entregar la memoria' in l][0],'ficha: «Quitar» borra la etiqueta del .md')
    check(not any(x.startswith('Entregar') for x in items()),'sin etiqueta: desaparece del panel')
    # activar desde la ficha en una tarea sin etiqueta
    pg.locator('.agf-b[data-f=cerrar], .agf-ib[data-f=cerrar]').first.click(); pg.wait_for_timeout(300)
    E("(()=>{const a=window.__agendaFolio.store;const it=a.doc.items.find(i=>i.text==='Sin etiqueta');window.__id=it.id})()")
    E("import('/index.html').catch(()=>0)") if False else None
    # (se abre la ficha por la vista de la agenda: clic en la fila)
    E("folio.commands.run('agenda:abrir')"); pg.wait_for_timeout(700)
    pg.locator('text=Sin etiqueta').first.click(); pg.wait_for_timeout(700)
    if pg.locator('.ag-ficha').count()==0: pg.locator('text=Sin etiqueta').first.dblclick(); pg.wait_for_timeout(700)
    check(pg.locator('.ag-ficha').count()==1,'ficha de «Sin etiqueta» abierta')
    pg.locator('[data-f=cinicio]').fill('2026-11-20'); pg.locator('[data-f=cfin]').fill('2026-12-05'); pg.locator('[data-f=cuenta-poner]').click(); pg.wait_for_timeout(900)
    linea=[l for l in md().split('\n') if 'Sin etiqueta' in l][0]; print(linea)
    check('#countdown' in linea and '2026-11-20--2026-12-05' in linea,'ficha: «Activar» escribe etiqueta y periodo')
    # móvil: chip con la más próxima
    pg.set_viewport_size({'width':420,'height':800}); pg.wait_for_timeout(500)
    chip=pg.locator('#st-cuentas')
    check(chip.is_visible() and chip.inner_text().startswith('⏳'),f'móvil: chip en la barra de estado ({chip.inner_text()})')
    # quitar con la orden «ocultar»
    pg.set_viewport_size({'width':1300,'height':800})
    E("folio.commands.run('cuentas-atras')"); pg.wait_for_timeout(300)
    check(E("document.querySelector('#cuentas').hidden")==True,'orden «Mostrar u ocultar las cuentas atrás» lo oculta')
    check(not errs,'sin errores de página: '+str(errs[:2]))
finally:
    srv.kill()
print(f'\n{ok} OK, {mal} fallos'); sys.exit(1 if mal else 0)
