import subprocess, time, json
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m, flush=True)
PLUGIN = r'''
export default {
  onload(folio) {
    window.__montajes = 0; window.__destruidas = 0;
    folio.addView({ id: 'tablero', title: 'Tablero', render(el) {
      window.__montajes++;
      el.innerHTML = '<div class="mi-vista"><input class="mi-input" placeholder="escribe"><button class="mi-btn">+1</button><span class="mi-n">0</span></div>';
      let n = 0;
      el.querySelector('.mi-btn').onclick = () => { n++; el.querySelector('.mi-n').textContent = n; };
      return { destruir() { window.__destruidas++; }, foco() { el.querySelector('.mi-input').focus(); } };
    } });
    folio.addCommand({ id: 'abrir', name: 'Abrir tablero', run: () => folio.openView('tablero') });
    window.__api = folio;
  },
};'''
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  pg = b.new_page(viewport={'width':1280,'height':800})
  pg.on('pageerror', lambda e: errs.append(str(e)+(getattr(e,'stack','') or '')))
  pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(800)
  E = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  E("([m,j])=>Promise.all([folio.vault.writeRaw('.doctext/plugins/vt/manifest.json', m), folio.vault.writeRaw('.doctext/plugins/vt/main.js', j), folio.vault.writeRaw('.doctext/plugins.json', JSON.stringify({enabled:['ejemplo','vt']}))])", [json.dumps({'id':'vt','name':'Vista test','minApi':1.2}), PLUGIN])
  E("folio.plugins.iniciar()"); pg.wait_for_timeout(400)
  check(E("folio.plugins.activos.has('vt')"), 'plugin con minApi 1.2 cargado')
  check(E("__api.apiVersion")=='1.9', 'apiVersion 1.9')
  # abrir vista
  E("folio.commands.run('vt:abrir')"); pg.wait_for_timeout(300)
  check(pg.locator('.group.is-active .tab.vista.active').count()==1, 'la vista se abre como pestaña')
  check(pg.locator('.group.is-active .mi-vista').is_visible() and not pg.locator('.group.is-active .editor-pane').is_visible(), 'se ve la vista y no el editor')
  check(pg.evaluate("document.activeElement.classList.contains('mi-input')"), 'foco() del plugin al activarla')
  check(E("folio.current")==None and E("folio.currentTab.doc.vista")=='vt:tablero', 'current es null con una vista (los comandos de nota no actúan)')
  pg.click('.group.is-active .mi-btn'); pg.click('.group.is-active .mi-btn')
  # cambiar de pestaña y volver: conserva su estado
  pg.locator('.group.is-active .tab').first.click(); pg.wait_for_timeout(150)
  check(pg.locator('.group.is-active .editor-pane').is_visible(), 'al volver a una nota se ve el editor')
  pg.locator('.group.is-active .tab.vista').click(); pg.wait_for_timeout(150)
  check(pg.locator('.group.is-active .mi-n').inner_text()=='2' and E("__montajes")==1, 'al volver a la vista conserva su estado (no se vuelve a montar)')
  # abrir otra vez la trae al frente
  pg.locator('.group.is-active .tab').first.click(); E("folio.commands.run('vt:abrir')"); pg.wait_for_timeout(150)
  check(pg.locator('.tab.vista').count()==1, 'abrirla otra vez no duplica la pestaña')
  # abrir nota con la vista activa no la sustituye
  E("folio.open('Proyectos/Ideas.md')"); pg.wait_for_timeout(200)
  check(pg.locator('.tab.vista').count()==1 and E("folio.current.doc.path")=='Proyectos/Ideas.md', 'abrir una nota con la vista delante no la sustituye')
  # vista en panel dividido
  E("__api.openView('tablero', {split:'right'})"); pg.wait_for_timeout(300)
  check(pg.locator('.group').count()==2 and pg.locator('.tab.vista').count()==2, 'se puede abrir en un panel a la derecha')
  check(E("__montajes")==2, 'cada pestaña tiene su propio montaje')
  # sesión
  pg.wait_for_timeout(300)
  pg.reload(); pg.wait_for_timeout(1200)
  check(pg.locator('.tab.vista').count()==2, 'las pestañas de vista se recuerdan al recargar')
  check(pg.locator('.vista-falta:visible').count()>=1, 'mientras su plugin no está, muestran el aviso')
  # la demo vuelve a empezar en memoria: se reinstala el plugin
  E("([m,j])=>Promise.all([folio.vault.writeRaw('.doctext/plugins/vt/manifest.json', m), folio.vault.writeRaw('.doctext/plugins/vt/main.js', j), folio.vault.writeRaw('.doctext/plugins.json', JSON.stringify({enabled:['ejemplo','vt']}))])", [json.dumps({'id':'vt','name':'Vista test','minApi':1.2}), PLUGIN])
  E("folio.plugins.iniciar()"); pg.wait_for_timeout(400)
  check(pg.locator('.mi-vista:visible').count()>=1, 'y se montan en cuanto el plugin carga')
  # desactivar: placeholder
  E("folio.plugins.activar('vt', false)"); pg.wait_for_timeout(300)
  check(E("__destruidas")>=1, 'al desactivar se llama a destruir()')
  check(pg.locator('.vista-falta:visible').count()>=1, 'la pestaña queda con «El plugin de esta vista no está activo»')
  pg.locator('.vista-falta:visible button').first.click(); pg.wait_for_timeout(200)
  check(pg.locator('.tab.vista').count()==1, '«Cerrar la pestaña» la cierra')
  E("void folio.plugins.activar('vt', true)"); pg.wait_for_timeout(200); pg.click('.dialog [data-a=si]'); pg.wait_for_timeout(400)
  pg.locator('.tab.vista').click(); pg.wait_for_timeout(200)
  check(pg.locator('.mi-vista:visible').count()==1, 'al reactivar, la pestaña que quedaba se monta al verla')

  # --- applyLines
  E("folio.vault.write('Lineas.md', 'uno\\ndos\\ntres\\ncuatro\\n')"); pg.wait_for_timeout(300)
  r = E("__api.vault.applyLines('Lineas.md', {l0:1, l1:2, antes:['dos'], nuevas:['DOS','dos y medio'], total:5}).then(r=>({ok:r.ok}))")
  check(r['ok'] and E("folio.vault.read('Lineas.md')")=='uno\nDOS\ndos y medio\ntres\ncuatro\n', 'applyLines en nota cerrada: escribe el archivo')
  r = E("__api.vault.applyLines('Lineas.md', {l0:0, l1:1, antes:['otra cosa'], nuevas:['x']}).then(r=>r)")
  check(not r['ok'] and 'cambiado' in r['motivo'], 'si las líneas no coinciden, no escribe: '+r['motivo'])
  # abierta: pasa por el editor y se deshace
  E("folio.open('Lineas.md')"); pg.wait_for_timeout(300)
  E("(async()=>{ window.__r = await __api.vault.applyLines('Lineas.md', {l0:4, l1:4, antes:[], nuevas:['cinco']}); })()"); pg.wait_for_timeout(200)
  check(E("folio.editor.view.state.doc.toString()")=='uno\nDOS\ndos y medio\ntres\ncinco\ncuatro\n', 'applyLines en nota abierta: cambia el editor')
  pg.wait_for_timeout(1500)
  check(E("folio.vault.read('Lineas.md')").count('cinco')==1, 'y se guarda solo')
  E("__r.deshacer()"); pg.wait_for_timeout(200)
  check('cinco' not in E("folio.editor.view.state.doc.toString()"), 'deshacer() lo quita')
  E("(async()=>{ window.__r = await __api.vault.applyLines('Lineas.md', {l0:0, l1:1, antes:['uno'], nuevas:['UNO']}); })()"); pg.wait_for_timeout(200)
  E("folio.editor.view.focus()"); pg.keyboard.press('Control+KeyZ'); pg.wait_for_timeout(150)
  check(E("folio.editor.view.state.doc.toString()").startswith('uno\n'), 'Ctrl+Z en el editor también lo deshace')
  E("(async()=>{ window.__r = await __api.vault.applyLines('Lineas.md', {l0:0, l1:1, antes:['uno'], nuevas:['UNO']}); })()"); pg.wait_for_timeout(200)
  E("(()=>{const v=folio.editor.view; v.dispatch({changes:{from:0,to:3,insert:'cambiado a mano'}});})()")
  r = E("__r.deshacer()")
  check(not r['ok'], 'deshacer no pisa lo que se ha cambiado después')
  b.close()
finally: srv.terminate()
print('ERRORES', errs)
