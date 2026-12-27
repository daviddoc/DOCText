import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
MD="""# Acta de la reunión

Texto con **negrita**, *cursiva* y un [enlace](https://example.com).

## Acuerdos
- Primero
- Segundo

| Nombre | Valor |
|---|---|
| A | 1 |
| B | 2 |

```js
const x = 1;
```
"""
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1280,'height':800},accept_downloads=True).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("async(t)=>{await folio.vault.write('Acta.md',t); await folio.open('Acta.md',{newTab:true});}",MD); pg.wait_for_timeout(600)
    pg.locator('.tab.active').click(button='right'); pg.wait_for_timeout(200)
    check(pg.locator('.menu >> text=Exportar a Word (.docx)').count()>=1,'el menú de la pestaña ofrece «Exportar a Word (.docx)»')
    with pg.expect_download(timeout=20000) as d:
        pg.locator('.menu >> text=Exportar a Word (.docx)').click()
    path='/tmp/e2e51.docx'; d.value.save_as(path)
    check(d.value.suggested_filename=='Acta.docx','se descarga «Acta.docx»')
    import docx
    doc=docx.Document(path)
    estilos=[(q.style.name,q.text) for q in doc.paragraphs]
    check(('Heading 1','Acta de la reunión') in estilos and ('Heading 2','Acuerdos') in estilos,'títulos de Word')
    check(len(doc.tables)==1 and [[c.text for c in r.cells] for r in doc.tables[0].rows]==[['Nombre','Valor'],['A','1'],['B','2']],'la tabla')
    check(any('Primero' in t for _,t in estilos),'las listas')
    check(any(r.bold and r.text=='negrita' for q in doc.paragraphs for r in q.runs),'la negrita')
    check(not errs,'sin errores JS '+str(errs[:2]))
    b.close()
finally: srv.terminate()
print(f'\n{ok} OK, {mal} fallos')
