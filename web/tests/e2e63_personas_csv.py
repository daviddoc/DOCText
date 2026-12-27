# Personas desde .doctext/personas.csv (exportación de contactos): se leen, se conservan todas las columnas y se editan.
import subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
CSV='﻿Nombre Completo,Centro,Mail 1,Teléfono 1,Notas,DNI / CIF\r\nAna López,CEIP Los Rosales,ana@x.es,600111222,"dice ""hola"", y\nmás",12345678Z\r\nLuis Pérez,CFIE,,,,\r\n'
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1300,'height':850}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__sinRecargaPerfil=true")
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    E=pg.evaluate
    E("""async (csv)=>{ await folio.loadVault(new folio.adapters.MemoryAdapter('Prueba', {'z.md':'','.doctext/personas.csv':csv})); }""",CSV); pg.wait_for_timeout(900)
    check(E("folio.perfil.personas.filas.length")==2,'lee las personas del CSV')
    check(E("folio.perfil.personas.campos.length")==6,'conserva las 6 columnas')
    check(E("folio.perfil.archivoPersonas")=='personas.csv','usa personas.csv')
    E("folio.perfil.setPersonas({...folio.perfil.personas, filas: folio.perfil.personas.filas.map((f,i)=> i===0 ? f.map((c,k)=> k===2 ? 'ana@nueva.es' : c) : f)})"); pg.wait_for_timeout(900); E("folio.flushAll()"); pg.wait_for_timeout(300)
    disco=E("folio.vault.adapter.files.get('.doctext/personas.csv')")
    check(disco==CSV.replace('ana@x.es','ana@nueva.es'),'al editar solo cambia la celda, con comillas y BOM intactos' + ' ' + repr(disco)[:300])
    check(not E("folio.vault.adapter.files.has('.doctext/personas.md')"),'no crea personas.md')
    # Elegir una sugerencia de la lista del campo lanza un «keydown» sin tecla: no debe dar error
    E("(document.querySelector('.pf-ficha [data-k]')||document.body).dispatchEvent(new Event('keydown',{bubbles:true}))"); pg.wait_for_timeout(300)
    check(not E("[...document.querySelectorAll('.notice')].some(x=>x.textContent.startsWith('Error'))"), 'elegir una sugerencia no da error')
    check(not errs,'sin errores '+str(errs[:3]))
    b.close()
finally:
    srv.terminate()
print(f'{ok} ok {mal} mal')
