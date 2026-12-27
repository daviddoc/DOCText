from playwright.sync_api import sync_playwright
import json
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1280,'height':800}); ctx.grant_permissions(['clipboard-read','clipboard-write'])
    pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    V="folio.editor.view"
    check(set(E("[...folio.plugins.activos.keys()]"))>={'agenda','contador','exportar','ejemplo'},'de serie + el de la bóveda activos')
    check(E("folio.plugins.instalados.filter(p=>p.serie).map(p=>p.id).sort().join()")=='agenda,contador,exportar,tarjetas','cuatro de serie')
    E("(m)=>folio.vault.write('T.md',m)","Primera línea\n\nUn tuit de prueba\n")
    E("folio.open('T.md')"); pg.wait_for_timeout(300); E("folio.setMode('edit')"); pg.wait_for_timeout(300)
    # insertar sin selección, en una línea con texto: debajo
    E(f"(()=>{{const v={V};v.dispatch({{selection:{{anchor:3}}}});v.focus()}})()")
    pg.keyboard.press('Control+Alt+i'); pg.wait_for_timeout(300)
    inp=pg.locator('.dialog input'); check(inp.count()==1 and inp.input_value()=='280','pregunta el máximo (280)')
    inp.fill('150'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    doc=E(f"{V}.state.doc.toString()")
    check(doc.startswith("Primera línea\n```contador:150\n\n```\n"),'bloque insertado debajo '+repr(doc[:60]))
    pg.keyboard.type('Hola'); pg.wait_for_timeout(200)
    check(E(f"{V}.state.doc.toString()").startswith("Primera línea\n```contador:150\nHola\n```"),'el cursor queda dentro')
    check(E("document.querySelector('.cm-content .ctr')?.textContent")=='4/150','contador 4/150')
    # copiar
    E("document.querySelector('.cm-content .ctr-copiar').click()"); pg.wait_for_timeout(300)
    check(E("navigator.clipboard.readText()")=='Hola','⧉ copia el texto del bloque')
    # con selección: lo envuelve
    E(f"(()=>{{const v={V};const l=v.state.doc.line(v.state.doc.lines-1);v.dispatch({{selection:{{anchor:l.from,head:l.to}}}});v.focus()}})()")
    print(repr(E(f"{V}.state.sliceDoc({V}.state.selection.main.from,{V}.state.selection.main.to)")))
    E("folio.commands.run('contador:insertar')"); pg.wait_for_timeout(300)
    check(pg.locator('.dialog input').input_value()=='150','recuerda el último máximo')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check('```contador:150\nUn tuit de prueba\n```' in E(f"{V}.state.doc.toString()"),'envuelve la selección')
    # autocompletado
    E(f"(()=>{{const v={V};const n=v.state.doc.length;v.dispatch({{changes:{{from:n,insert:'\\n'}},selection:{{anchor:n+1}}}});v.focus()}})()")
    pg.keyboard.type('```con'); pg.wait_for_timeout(600)
    opts=E("[...document.querySelectorAll('.cm-tooltip-autocomplete li')].map(x=>x.textContent)")
    check(any('```contador:150' in o for o in opts),'sugiere ```contador:150 '+str(opts))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(E(f"{V}.state.doc.toString()").endswith('```contador:150\n\n```'),'y escribe el bloque')
    # lectura: botón copiar
    E("folio.setMode('read')"); pg.wait_for_timeout(600)
    check(E("document.querySelectorAll('.preview .ctr-bloque .ctr-copiar').length")==3,'lectura: botón copiar en cada bloque')
    pg.screenshot(path='/tmp/contador_lectura.png')
    # desactivar un plugin de serie
    E("folio.plugins.activar('agenda', false)"); pg.wait_for_timeout(400)
    conf=json.loads(E("folio.vault.readRaw('.doctext/plugins.json')"))
    check(conf.get('disabled')==['agenda'] and 'agenda' not in E("[...folio.plugins.activos.keys()]"),'desactivar uno de serie: «disabled» '+str(conf))
    E("folio.plugins.activar('agenda', true)"); pg.wait_for_timeout(600)
    check('agenda' in E("[...folio.plugins.activos.keys()]") and pg.locator('.dialog').count()==0,'reactivarlo no pide confirmación')
    # copia más nueva en la bóveda: se usa
    E("""(async()=>{await folio.vault.writeRaw('.doctext/plugins/contador/manifest.json', JSON.stringify({id:'contador',name:'Contador PRUEBA',version:'9.0.0',minApi:'1.0'}));
          await folio.vault.writeRaw('.doctext/plugins/contador/main.js', "export default { onload(f){ window.__contadorPrueba = true; } }"); await folio.plugins.recargar();})()""")
    pg.wait_for_timeout(800)
    check(E("window.__contadorPrueba===true") and E("folio.plugins.instalados.find(p=>p.id==='contador').sustituye")=='1.3.0','una copia más nueva en la bóveda sustituye a la de serie')
    E("""(async()=>{await folio.vault.writeRaw('.doctext/plugins/contador/manifest.json', JSON.stringify({id:'contador',name:'Contador viejo',version:'1.0.0',minApi:'1.0'})); await folio.plugins.recargar();})()""")
    pg.wait_for_timeout(800)
    it=E("(()=>{const p=folio.plugins.instalados.find(p=>p.id==='contador'); return {s:p.sustituye||null, c:p.copiaVieja||null, n:p.manifest.name}})()")
    check(it['c']=='1.0.0' and it['s'] is None and it['n']=='Contador de caracteres','una copia más vieja se ignora '+str(it))
    # sin bóveda: el contador sigue funcionando
    E("folio.closeVault()"); pg.wait_for_timeout(800)
    act=E("[...folio.plugins.activos.keys()]")
    check(set(act)=={'agenda','contador','exportar','tarjetas'},'sin bóveda: los plugins de serie '+str(act))
    check(not errs,'sin errores '+str(errs))
print('OK' if not mal else 'FALLOS', ok,'ok',mal,'mal')
