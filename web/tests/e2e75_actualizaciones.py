# Actualizaciones: aviso en la barra, sección de Ajustes y flujo de «Actualizar» en escritorio (Tauri) y Android
# simulados; en el navegador no aparece nada.
import subprocess, time, json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
INFO={'version':'0.2.0','completa':'0.2.0 · compilación 3 · d37286a','local':False}
NUEVA={'version':'0.3.0','tag':'v0.3.0','fecha':'2026-12-26T12:00:00Z','archivo':'DOCText-0.3.0-linux-x86_64','tamano':10187264,'sha256':'x','pagina':'https://github.com/daviddoc/DOCText/releases/tag/v0.3.0','notas':'### Mejoras\n\n- **Más rápido** con `Ctrl+F` <img src=x onerror="window.__xss=1">\n- Otra'}
TAURI="""window.__inv=[];window.__oy={};window.__TAURI__={event:{listen:async(n,f)=>{window.__oy[n]=f;return ()=>{}}},core:{invoke:async(c,a)=>{window.__inv.push([c,a]);
  if(c==='actualizacion_info')return {version:'0.2.0',completa:'0.2.0 · compilación 3 · d37286a',local:false};
  if(c==='actualizacion_comprobar')return window.__nueva;
  if(c==='actualizacion_instalar'){window.__oy['actualizacion-avance']?.({payload:'Descargando la versión 0.3.0… 42 %'});if(window.__falla)throw 'no se puede escribir en /opt';return new Promise(()=>{});}
  if(c==='carpeta_programa'||c==='elegir_carpeta')return null; if(c==='listar_dir')return []; if(c==='carpeta_borradores')return '/tmp/b';
  if(c==='existe')return false; if(c==='leer')throw new Error('no'); return null;}}};"""
ANDROID_EXTRA="""window.__and=[];"""
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    # --- Escritorio con una compilación nueva
    ctx=b.new_context(viewport={'width':1200,'height':800}); ctx.add_init_script(TAURI+"window.__nueva="+json.dumps(NUEVA)+";")
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor&&folio.editor.view"); pg.wait_for_timeout(6200)
    E=pg.evaluate
    inv=lambda c: [a for x,a in E("window.__inv") if x==c]
    check(len(inv('actualizacion_comprobar'))==1, 'comprueba solo al abrir')
    bt=pg.locator('#st-actualizar')
    check(bt.is_visible() and 'Versión 0.3.0 disponible' in bt.inner_text() and 'Actualizar y reiniciar' in bt.inner_text(), 'aviso en la barra: '+bt.inner_text())
    check('0.3.0' in E("document.querySelector('.notice')?.textContent||''"), 'y un aviso emergente con «Actualizar»')
    E("folio.abrirAjustes('actualizaciones')"); pg.wait_for_timeout(300)
    txt=pg.locator('.settings-body').inner_text()
    check('0.2.0 · compilación 3 · d37286a' in txt, 'Ajustes: versión instalada completa')
    check('Versión 0.3.0 disponible · 26 de diciembre de 2026 · 10,2 MB (instalada: 0.2.0)' in txt, 'Ajustes: versión nueva, fecha y tamaño')
    check(pg.locator('.act-notas h4').inner_text()=='Mejoras' and pg.locator('.act-notas strong').count()==1 and pg.locator('.act-notas code').count()==1 and pg.locator('.act-notas li').count()==2, 'novedades con títulos, listas, negrita y código')
    check(pg.locator('.act-notas img').count()==0 and not E('window.__xss'), 'el HTML de las notas se escapa')
    pg.locator('.settings-body button', has_text='Ver las versiones en GitHub').click(); pg.wait_for_timeout(200)
    check(len(inv('actualizacion_pagina'))==1, '«Ver las versiones en GitHub»')
    pg.screenshot(path='/tmp/bench/act_ajustes.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    bt.locator('button').click(); pg.wait_for_timeout(300)
    check(pg.locator('.dialog').count()==1 and '0.3.0' in pg.locator('.dialog').inner_text(), 'pregunta antes de actualizar')
    pg.locator('.dialog button', has_text='Actualizar y reiniciar').click(); pg.wait_for_timeout(600)
    ins=inv('actualizacion_instalar')
    check(len(ins)==1, 'llama a instalar')
    check('42 %' in bt.inner_text() and bt.locator('button').is_hidden(), 'se ve el avance: '+bt.inner_text())
    check(not errs, 'sin errores '+str(errs[:2]))
    ctx.close()
    # --- Escritorio: falla la instalación
    ctx=b.new_context(); ctx.add_init_script(TAURI+"window.__falla=1;window.__nueva="+json.dumps(NUEVA)+";")
    pg=ctx.new_page(); pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor"); pg.wait_for_timeout(6000)
    pg.locator('#st-actualizar button').click(); pg.wait_for_timeout(300)
    pg.locator('.dialog button', has_text='Actualizar y reiniciar').click(); pg.wait_for_timeout(500)
    tx=pg.evaluate("[...document.querySelectorAll('.notice')].map(x=>x.textContent).join('|')")
    check('no se puede escribir en /opt' in tx and 'Abrir la página' in tx, 'si falla, dice por qué y ofrece la página')
    check(pg.locator('#st-actualizar button').is_visible(), 'y se puede reintentar')
    ctx.close()
    # --- Escritorio sin nada nuevo: búsqueda manual
    ctx=b.new_context(); ctx.add_init_script(TAURI+"window.__nueva=null;")
    pg=ctx.new_page(); pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor"); pg.wait_for_timeout(6000)
    E=pg.evaluate
    check(pg.locator('#st-actualizar').is_hidden(), 'sin compilación nueva, no hay aviso')
    E("folio.abrirAjustes('actualizaciones')"); pg.wait_for_timeout(300)
    pg.locator('.settings-body button', has_text='Buscar actualizaciones').click(); pg.wait_for_timeout(500)
    check('Tienes la última versión (0.2.0).' in pg.locator('.settings-body').inner_text(), 'buscar a mano: «Tienes la última versión»')
    ctx.close()
    # --- Comprobar al abrir desactivado
    ctx=b.new_context(); ctx.add_init_script(TAURI+"window.__nueva="+json.dumps(NUEVA)+";localStorage.setItem('folio:buscarActualizaciones','false');")
    pg=ctx.new_page(); pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor"); pg.wait_for_timeout(6000)
    check(not [1 for c,a in pg.evaluate("window.__inv") if c=='actualizacion_comprobar'], 'con «Comprobar al abrir» quitado, no mira')
    ctx.close()
    # --- Android
    ctx=b.new_context(); ctx.add_init_script("""window.__and=[];window.MarkDocsAndroid=new Proxy({},{get:(o,k)=>{
      if(k==='actualizacionInfo')return ()=>JSON.stringify({ok:true,datos:{version:'0.2.0',completa:'0.2.0 · compilación 3 · d37286a',local:false}});
      if(k==='actualizacionComprobar')return ()=>{window.__and.push(['comprobar']);setTimeout(()=>window.markdocsActualizacion(%s,null),50)};
      if(k==='actualizacionDescargar')return ()=>{window.__and.push(['descargar']);setTimeout(()=>window.markdocsActualizacionAvance('Descargando la versión 0.3.0… 30 %%',false),50)};
      if(k==='actualizacionPagina')return ()=>window.__and.push(['pagina']);
      return undefined;}});""" % json.dumps({**NUEVA,'plataforma':'android','archivo':'DOCText-0.3.0-android-universal.apk'}))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor"); pg.wait_for_timeout(6000)
    E=pg.evaluate
    check(pg.locator('#st-actualizar').is_visible(), 'Android: aviso en la barra')
    pg.locator('#st-actualizar button').click(); pg.wait_for_timeout(300)
    pg.locator('.dialog button', has_text='Descargar').click(); pg.wait_for_timeout(500)
    check(['descargar'] in E("window.__and"), 'Android: pide la descarga')
    check('30 %' in pg.locator('#st-actualizar').inner_text(), 'Android: se ve el avance: '+pg.locator('#st-actualizar').inner_text())
    check(not [e for e in errs if 'ctualiz' in e], 'sin errores de las actualizaciones (la simulación de Android no imita el resto del móvil)')
    ctx.close()
    # --- Navegador
    ctx=b.new_context(); pg=ctx.new_page(); pg.goto('http://localhost:8765/index.html'); pg.wait_for_function("window.folio&&folio.editor"); pg.wait_for_timeout(800)
    pg.evaluate("folio.abrirAjustes()"); pg.wait_for_timeout(300)
    check(pg.locator('.settings-tab', has_text='Actualizaciones').count()==0 and pg.locator('#st-actualizar').is_hidden(), 'navegador: ni aviso ni sección')
    b.close()
finally: srv.terminate()
print(ok,'ok',mal,'mal')
