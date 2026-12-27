import subprocess, time, json
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m)
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  pg = b.new_page(viewport={'width':1280,'height':800})
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(900)
  E = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  # --- el plugin de ejemplo de la demo
  check(E("folio.plugins.activos.has('ejemplo')"), 'la demo carga el plugin de ejemplo (activado en .doctext/plugins.json)')
  check(not any('.folio' in f for f in E("folio.vault.files")) and not E("[...folio.index.notes.keys()].some(p=>p.startsWith('.folio'))"), '.folio no aparece en el explorador ni en el índice')
  check(pg.locator('.tree-row', has_text='.folio').count()==0, 'tampoco en el árbol')
  # comando con atajo
  E("folio.open('Bienvenida.md')"); pg.wait_for_timeout(300)
  E("(()=>{const v=folio.editor.view; v.dispatch({selection:{anchor:0}}); v.focus();})()")
  pg.keyboard.press('Control+Shift+KeyD'); pg.wait_for_timeout(150)
  import re
  check(re.match(r'^\d{2}/\d{2}/\d{4}#', E("folio.editor.view.state.doc.toString()")) is not None, 'Ctrl+Mayús+D (atajo del plugin) inserta la fecha')
  check(E("folio.commands.get('ejemplo:fecha-hoy').name").startswith('Ejemplo: tareas y fecha: '), 'el comando lleva el nombre del plugin en la paleta')
  # barra de estado
  pg.wait_for_timeout(400)
  check('pendientes' in pg.locator('#st-plugins').inner_text(), 'barra de estado del plugin: '+pg.locator('#st-plugins').inner_text())
  # panel derecho
  E("folio.toggleRight(false)"); pg.wait_for_timeout(100)
  check(pg.locator('.rp-tab[data-v="ejemplo:tareas"]').count()==1, 'pestaña «Tareas» en el panel derecho')
  pg.click('.rp-tab[data-v="ejemplo:tareas"]'); pg.wait_for_timeout(150)
  check(pg.locator('#rightbar .rp-line').count()>=3, f'lista tareas de la bóveda ({pg.locator("#rightbar .rp-line").count()})')
  # bloque de código
  E("folio.open('Plugins.md')"); pg.wait_for_timeout(300); E("folio.setMode('read')"); pg.wait_for_timeout(200)
  bloque = pg.locator('.group.is-active .plugin-block')
  check(bloque.count()==1 and 'Proyectos' in bloque.inner_text() and bloque.locator('a').count()==2, 'bloque «lista-notas» pintado por el plugin: '+bloque.inner_text().replace('\n',' | '))
  bloque.locator('a').first.click(); pg.wait_for_timeout(300)
  check(E("folio.current.doc.path").startswith('Proyectos/'), 'los enlaces del bloque abren la nota')
  # ajustes del plugin
  E("folio.commands.run('ajustes-plugins')"); pg.wait_for_timeout(300)
  check(pg.locator('.plugin-row').count()==5 and 'activo' in pg.locator('.plugin-row', has_text='Ejemplo').inner_text(), 'Ajustes → Plugins lista los plugins activos')
  pg.locator('.plugin-settings select').last.select_option('iso'); pg.wait_for_timeout(300)
  data = E("folio.vault.readRaw('.doctext/plugins/ejemplo/data.json')")
  check(json.loads(data)['formato']=='iso', 'las opciones se guardan en data.json')
  # desactivar
  pg.locator('.plugin-row', has_text='Ejemplo').locator('.plugin-switch').uncheck(); pg.wait_for_timeout(400)
  check(not E("folio.plugins.activos.has('ejemplo')"), 'desactivado')
  check(E("folio.commands.get('ejemplo:fecha-hoy')") is None, 'su comando desaparece')
  check(pg.locator('.rp-tab[data-v="ejemplo:tareas"]').count()==0 and pg.locator('#st-plugins').inner_text()=='', 'su pestaña y su barra de estado desaparecen')
  check(json.loads(E("folio.vault.readRaw('.doctext/plugins.json')"))['enabled']==['agenda','contador','exportar'], 'se guarda en .doctext/plugins.json')
  # reactivar (pide confirmación)
  pg.locator('.plugin-row', has_text='Ejemplo').locator('.plugin-switch').check(); pg.wait_for_timeout(200)
  check(pg.locator('.dialog').count()==1, 'activar pide confirmación')
  pg.click('.dialog [data-a=si]'); pg.wait_for_timeout(500)
  check(E("folio.plugins.activos.has('ejemplo')") and E("folio.commands.get('ejemplo:fecha-hoy')") is not None, 'reactivado con sus comandos')
  pg.keyboard.press('Escape')
  E("folio.setMode('edit')")

  # --- plugin con extensión de editor, evento modify y botón de barra
  ext = r'''
export default {
  onload(folio) {
    const { ViewPlugin, Decoration } = folio.cm.view;
    const marca = Decoration.mark({ class: 'cm-todo-plugin' });
    folio.registerEditorExtension(ViewPlugin.fromClass(class {
      constructor(v) { this.decorations = this.b(v); }
      update(u) { if (u.docChanged) this.decorations = this.b(u.view); }
      b(v) { const r = []; const t = v.state.doc.toString(); for (const m of t.matchAll(/TODO/g)) r.push(marca.range(m.index, m.index + 4)); return Decoration.set(r); }
    }, { decorations: (x) => x.decorations }));
    window.__mods = [];
    folio.on('modify', (p) => window.__mods.push(p));
    folio.addCommand({ id: 'hola', name: 'Hola', icon: 'Hi', run: () => folio.notice('hola') });
    folio.addCommand({ id: 'falla', name: 'Falla', run: () => { throw new Error('ups'); } });
  },
};'''
  E("([m,j])=>Promise.all([folio.vault.writeRaw('.doctext/plugins/todo/manifest.json', m), folio.vault.writeRaw('.doctext/plugins/todo/main.js', j)])", [json.dumps({'id':'todo','name':'Resaltar TODO','version':'0.1.0'}), ext])
  E("([m,j])=>Promise.all([folio.vault.writeRaw('.doctext/plugins/roto/manifest.json', m), folio.vault.writeRaw('.doctext/plugins/roto/main.js', j)])", [json.dumps({'id':'roto','name':'Roto'}), "export default { onload() { throw new Error('fallo a propósito'); } }"])
  E("([m])=>folio.vault.writeRaw('.doctext/plugins/futuro/manifest.json', m)", [json.dumps({'id':'futuro','name':'Futuro','minApi':9})])
  E("folio.plugins.recargar()"); pg.wait_for_timeout(400)
  check(E("folio.plugins.instalados.length")==8, 'recargar descubre los plugins nuevos')
  E("void folio.plugins.activar('todo', true)"); pg.wait_for_timeout(200); pg.click('.dialog [data-a=si]'); pg.wait_for_timeout(400)
  check(E("folio.plugins.activos.has('todo')"), 'plugin «todo» activado')
  E("folio.open('Bienvenida.md')"); pg.wait_for_timeout(200)
  E("(()=>{const v=folio.editor.view; v.dispatch({changes:{from:0,insert:'TODO revisar\\n'}}); })()"); pg.wait_for_timeout(150)
  check(pg.locator('.group.is-active .cm-todo-plugin').count()>=1, 'extensión de editor del plugin aplicada a la pestaña abierta')
  E("folio.open('Ideas.md',{newTab:true})") ; pg.wait_for_timeout(200)
  E("(()=>{const v=folio.editor.view; v.dispatch({changes:{from:0,insert:'TODO otra\\n'}}); })()"); pg.wait_for_timeout(150)
  check(pg.locator('.group.is-active .cm-todo-plugin').count()>=1, 'y a las pestañas que se abren después')
  pg.wait_for_timeout(1500)
  check(len(E("window.__mods"))>=1, f'evento «modify» al guardarse ({E("window.__mods")})')
  E("localStorage.setItem('folio:barraMovil','\"siempre\"'); folio.toolbar.render()")
  check(E("folio.toolbar.el.querySelector('[data-bar=\"todo:hola\"]')") is None, 'el botón del plugin no se añade solo a la barra')
  E("localStorage.setItem('folio:barraMovilBotones', JSON.stringify(['todo:hola','negrita'])); folio.toolbar.render()")
  check(E("folio.toolbar.el.firstChild.dataset.bar")=='todo:hola' and 'Hi' in E("folio.toolbar.el.firstChild.innerHTML"), 'pero se puede elegir en la barra móvil, con su icono')
  E("folio.commands.run('todo:falla')"); pg.wait_for_timeout(200)
  check('ups' in pg.locator('.notice').last.inner_text(), 'un comando que falla avisa sin romper la app')
  # roto: se desactiva solo
  E("void folio.plugins.activar('roto', true)"); pg.wait_for_timeout(200); pg.click('.dialog [data-a=si]'); pg.wait_for_timeout(400)
  check(not E("folio.plugins.activos.has('roto')") and 'fallo a propósito' in E("folio.plugins.errores.get('roto')"), 'un plugin que falla al arrancar no se activa y queda el error')
  check(not E("folio.plugins.activados.has('roto')"), '…y queda desactivado')
  check('API 9' in (E("folio.plugins.instalados.find(p=>p.id==='futuro').error") or ''), 'un plugin que pide una API más nueva se rechaza')
  # desactivar todo → extensión fuera
  E("folio.plugins.activar('todo', false)"); pg.wait_for_timeout(300)
  check(pg.locator('.group.is-active .cm-todo-plugin').count()==0, 'al desactivar, la extensión sale del editor')
  # cerrar la bóveda descarga todo
  E("folio.closeVault()"); pg.wait_for_timeout(300)
  check(set(E("[...folio.plugins.activos.keys()]"))=={'agenda','contador','exportar','tarjetas'} and E("folio.commands.get('ejemplo:fecha-hoy')") is None, 'cerrar la bóveda descarga los plugins de la carpeta (quedan los de serie, que van dentro del HTML)')
  b.close()

  # --- carpeta real (OPFS → BrowserAdapter): .folio oculto y plugin cargado desde disco
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  pg = b.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(700)
  res = pg.evaluate("""async () => {
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry('bov', { recursive: true }); } catch {}
    const d = await root.getDirectoryHandle('bov', { create: true });
    const w = async (dir, n, t) => { const f = await dir.getFileHandle(n, { create: true }); const s = await f.createWritable(); await s.write(t); await s.close(); };
    await w(d, 'Nota.md', '# Nota\\n');
    const fo = await d.getDirectoryHandle('.folio', { create: true });
    await w(fo, 'plugins.json', '{"enabled":["disco"]}');
    const pd = await (await fo.getDirectoryHandle('plugins', { create: true })).getDirectoryHandle('disco', { create: true });
    await w(pd, 'manifest.json', '{"id":"disco","name":"Desde disco"}');
    await w(pd, 'main.js', 'export default (folio) => { folio.addCommand({ id: "x", name: "X", run() {} }); folio.saveData({ ok: 1 }); }');
    return true;
  }""")
  cargado = pg.evaluate("""async () => {
    const root = await navigator.storage.getDirectory();
    const d = await root.getDirectoryHandle('bov');
    await folio.loadVault(await folio.adapters.BrowserAdapter.fromHandle(d));
    await new Promise(r => setTimeout(r, 400));
    return { files: folio.vault.files, activo: folio.plugins.activos.has('disco'), cmd: !!folio.commands.get('disco:x'),
             data: await folio.vault.readRaw('.doctext/plugins/disco/data.json').catch(e => 'ERR ' + e.message) };
  }""")
  check(cargado['files']==['Nota.md'], f'carpeta real: .folio oculto ({cargado["files"]})')
  check(cargado['activo'] and cargado['cmd'], 'carpeta real: plugin cargado desde .doctext/plugins (función por defecto)')
  check('"ok": 1' in cargado['data'], 'carpeta real: saveData escribe data.json en disco')
  b.close()
finally: srv.terminate()
print('ERRORES', errs)
