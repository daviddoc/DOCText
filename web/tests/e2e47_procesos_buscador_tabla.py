import subprocess, time, sys
sys.path.insert(0,'/home/claude/folio/tests')
from agenda_util import instalar
from playwright.sync_api import sync_playwright
PROC=open('/home/claude/agenda-plugin/test/PROCESOS.md').read()
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; mal=0
def check(c,m):
    global ok,mal
    print(('OK   ' if c else 'FAIL ')+m); ok+=bool(c); mal+=(not c)
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':700,'height':700}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    E=pg.evaluate
    E("(t)=>folio.vault.write('02_PROCESOS.md', t)", PROC); pg.wait_for_timeout(200)
    instalar(pg)
    E("folio.commands.run('agenda:procesos')"); pg.wait_for_timeout(900)
    E("(()=>{const ps=window.__agendaFolio.procesos; return ps.guardarAjustes({procVista:'tabla'}).then(()=>ps.emitir())})()"); pg.wait_for_timeout(500)
    check(pg.locator('.pr-tabla').count()==1,'vista tabla activa')
    ths=E("[...document.querySelectorAll('.pr-tabla thead th[data-k]:not(.ext)')].map(h=>h.dataset.k)")
    ultimo=ths[-1]; print('  centros:',len(ths),'último:',ultimo)
    pg.locator('.pr-busca input').fill(ultimo[:6]); pg.wait_for_timeout(300)
    pg.locator('.pr-r').first.click(); pg.wait_for_timeout(500)
    r=E("""(()=>{const th=document.querySelector('.pr-tabla thead th.sel');const c=document.querySelector('.pr-tabla-c').getBoundingClientRect();const t=th.getBoundingClientRect();return {k:th.dataset.k,dentro:t.left>=c.left-2&&t.right<=c.right+2,flash:th.classList.contains('pr-flash')}})()""")
    print('  ',r)
    check(r['k']==ultimo,'elige el centro buscado')
    check(r['dentro'],'la tabla se desplaza hasta su columna')
    check(r['flash'],'la columna se resalta')
    # paso
    pg.locator('.pr-busca input').fill('memoria'); pg.wait_for_timeout(300)
    rs=E("[...document.querySelectorAll('.pr-r')].map(b=>b.innerText.replace(/\\n/g,' '))"); print('  ',rs[:3])
    k=[i for i,x in enumerate(rs) if x.upper().startswith('PASO')]
    pg.locator('.pr-r').nth(k[0]).click(); pg.wait_for_timeout(500)
    r=E("""(()=>{const f=document.querySelector('.pr-tabla tbody tr th.pr-flash');if(!f)return null;const c=document.querySelector('.pr-cuerpo').getBoundingClientRect();const t=f.getBoundingClientRect();return {txt:f.textContent,dentro:t.top>=c.top-2&&t.bottom<=c.bottom+2,hoja:!!document.querySelector('.pr-todos')}})()""")
    print('  ',r)
    check(r is not None and r['dentro'],'el paso: se va a su fila y se resalta')
    check(r is not None and not r['hoja'],'en tabla no se abre la hoja')
    na=E("(()=>{const td=document.querySelector('.pr-tabla td.st-na');return td?getComputedStyle(td).backgroundColor:null})()")
    print('  fondo no aplica:',na)
    check(na is None or '0.96' in na and '0.83' in na,'«no aplica» en amarillo suave')
    check(not errs,'sin errores JS '+str(errs[:2]))
    b.close()
finally:
    srv.terminate()
print(f'\n{ok} OK, {mal} fallos')
