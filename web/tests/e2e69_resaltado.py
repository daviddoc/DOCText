# Resaltado de sintaxis en archivos de texto que no son Markdown; SVG editable como texto.
import subprocess, time, json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
F={
 'web.html':'<!DOCTYPE html>\n<html lang="es">\n<body class="x">\n  <p>Hola <b>mundo</b></p>\n  <style>p { color: red; }</style>\n</body>\n</html>',
 'datos.xml':'<?xml version="1.0"?>\n<curso id="3">\n  <titulo>IA</titulo>\n</curso>',
 'estilo.css':'.nota h1 {\n  color: #c00;\n  margin: 4px 0;\n}',
 'config.json':'{\n  "nombre": "MarkDocs",\n  "version": 2,\n  "activo": true,\n  "tags": null\n}',
 'tabla.csv':'Nombre;Centro;Horas\nAna;"CEIP ""Los Pinos"", Valladolid";20\nLuis;IES Zorrilla;15',
 'conf.yaml':'nombre: MarkDocs\nversion: 2\nlista:\n  - uno\n  - dos\n1. a\n3. b',
 'script.py':'import os\n\ndef saludar(nombre):\n    # comentario\n    return f"Hola {nombre}" + str(42)\n',
 'nota.md':'# Título\n\nTexto **negrita**.',
 'dibujo.svg':'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><circle cx="5" cy="5" r="4" fill="red"/></svg>',
}
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1100,'height':760}).new_page()
    pg.set_default_timeout(5000)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("async (f)=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('P', f)); }", F); pg.wait_for_timeout(700)
    # colores distintos en la vista: número de colores diferentes entre los fragmentos de texto
    colores="()=>{const s=new Set(); for(const el of document.querySelectorAll('.cm-content .cm-line span')) s.add(getComputedStyle(el).color); return s.size}"
    idioma="()=>{const v=folio.editor.view; const l=v.state.facet(folio.__lenguaje ?? (window.__lf||null)); return l}"
    for nombre, esperado in [('web.html','html'),('datos.xml','xml'),('estilo.css','css'),('config.json','json'),('tabla.csv','csv'),('conf.yaml','yaml'),('script.py','python')]:
        E("(n)=>{folio.open(n);}", nombre); pg.wait_for_timeout(500)
        n=E(colores)
        check(n>=3, f'{nombre}: {n} colores distintos')
        if nombre in ('web.html','script.py'): pg.screenshot(path=f'/tmp/res_{nombre}.png')
    # CSV: columnas de distinto color, cabecera en negrita, comillas con ; dentro siguen siendo una columna
    E("()=>{folio.open('tabla.csv');}"); pg.wait_for_timeout(400)
    info=E("""()=>{ const ls=[...document.querySelectorAll('.cm-content .cm-line')];
       const spans=(l)=>[...l.querySelectorAll('span')].filter(s=>s.textContent!==';').map(s=>[s.textContent,getComputedStyle(s).color,getComputedStyle(s).fontWeight]);
       return [spans(ls[0]), spans(ls[1])]; }""")
    cab, fila = info
    check(len({c for _,c,_ in cab})==3 and all(w in ('700','bold') for _,_,w in cab), 'CSV: cabecera con 3 colores y en negrita: '+json.dumps(cab)[:160])
    check(len(fila)==3 and fila[1][0].startswith('"CEIP') and fila[0][1]==cab[0][1] and fila[1][1]==cab[1][1], 'CSV: el campo entre comillas con ; es una sola columna, mismo color que su cabecera')
    pg.screenshot(path='/tmp/res_csv.png')
    # YAML: no se renumeran «listas» en código
    E("()=>{folio.open('conf.yaml');}"); pg.wait_for_timeout(300)
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:v.state.doc.length,insert:'x'}, userEvent:'input.type'});}"); pg.wait_for_timeout(200)
    check(E("folio.editor.view.state.doc.toString()").endswith('1. a\n3. bx'), 'en YAML no se renumera')
    # Markdown sigue igual (y renumera)
    E("()=>{folio.open('nota.md');}"); pg.wait_for_timeout(300)
    t=E("""()=>{ const sp=[...document.querySelectorAll('.cm-content .cm-line span')].find(x=>x.textContent.includes('Título'));
        const base=parseFloat(getComputedStyle(document.querySelector('.cm-content')).fontSize);
        return sp ? [parseFloat(getComputedStyle(sp).fontSize)/base, getComputedStyle(sp).color] : null }""")
    check(t and t[0]>1.4, 'Markdown sigue igual: el título se ve grande ('+str(t)+')')
    # SVG: en el visor, botón «Editar como texto»
    E("()=>{folio.openAdjunto('dibujo.svg');}"); pg.wait_for_timeout(600)
    bt=pg.locator('.visor-acciones [data-a=texto]')
    check(bt.count()==1, 'visor del SVG con «Editar como texto»')
    bt.click(); pg.wait_for_timeout(600)
    check(E("folio.current.doc.path")=='dibujo.svg' and E(colores)>=3, 'SVG abierto en el editor con resaltado')
    E("()=>{const v=folio.editor.view; v.dispatch({changes:{from:v.state.doc.toString().indexOf('red'),to:v.state.doc.toString().indexOf('red')+3,insert:'blue'}});}"); pg.wait_for_timeout(200)
    E("()=>{folio.flushAll();}"); pg.wait_for_timeout(500)
    check('fill="blue"' in E("folio.vault.adapter.files.get('dibujo.svg')"), 'guardar el SVG editado')
    check(not errs, 'sin errores '+str(errs[:3]))
    b.close()
finally:
    srv.terminate()
print(f'{ok} ok {mal} mal')
