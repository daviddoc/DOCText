# Agenda y menús del editor con la interfaz escalada: sin desbordes
import subprocess, time, sys
sys.path.insert(0,'/home/claude/folio/tests')
from agenda_util import instalar
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; bad=0
def check(c,m):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',m)
JS="""()=>{const vw=document.documentElement.clientWidth,vh=innerHeight,mal=[];
 const app=document.querySelector('.ag-app'); if(app&&app.offsetParent){ if(app.scrollWidth>app.clientWidth+1)mal.push('agenda desborda '+app.scrollWidth+'>'+app.clientWidth);
   for(const e of app.querySelectorAll('.ag-cab, .ag-vistas, .ag-nav')){ if(e.offsetParent&&e.getBoundingClientRect().right>vw+1)mal.push(e.className+' sale por la derecha'); } }
 const f=document.querySelector('.ag-ficha'); if(f&&f.offsetParent){const r=f.getBoundingClientRect(); if(r.left<-1||r.right>vw+1)mal.push('ficha x '+Math.round(r.left)+'..'+Math.round(r.right)); if(r.bottom>vh+1)mal.push('ficha y '+Math.round(r.bottom)+'/'+vh)}
 for(const m of document.querySelectorAll('.cm-tooltip,.ag-modal,.menu')){const r=m.getBoundingClientRect(); if(r.width&&(r.left<-1||r.right>vw+1))mal.push(m.className+' x '+Math.round(r.left)+'..'+Math.round(r.right))}
 if(document.documentElement.scrollWidth>vw+1)mal.push('pagina desborda');
 return mal}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for vw,vh,movil in [(360,740,True),(412,860,True),(1280,800,False)]:
        for esc in [100,130,160]:
            c=b.new_context(viewport={'width':vw,'height':vh},has_touch=movil,is_mobile=movil)
            pg=c.new_page(); pg.add_init_script(f"localStorage.setItem('folio:escalaUI','{esc}')")
            pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
            instalar(pg); E=pg.evaluate; tag=f'{vw}px/{esc}%'
            E("folio.open('__01_AGENDA.md')"); pg.wait_for_timeout(900)
            check(pg.locator('.ag-app:visible').count()==1, f'{tag}: se abre la agenda')
            botones=pg.locator('.ag-vistas button')
            for i in range(botones.count()):
                botones.nth(i).click(); pg.wait_for_timeout(350)
                m=E(JS); check(not m, f'{tag} vista {i}: {m}')
            # ficha
            fila=pg.locator('.ag-row').first
            if fila.count():
                fila.click(); pg.wait_for_timeout(500); m=E(JS); check(not m, f'{tag} ficha: {m}')
                pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            # ajustes del plugin
            E("folio.commands.run('ajustes')"); pg.wait_for_timeout(300)
            pg.locator('.settings-nav button, .settings-side button', has_text='Plugin').first.click(); pg.wait_for_timeout(300)
            m=E(JS); check(not m, f'{tag} ajustes de plugins: {m}')
            E("document.querySelectorAll('.modal-bg').forEach(x=>x.remove())")
            # completado del editor (tooltip) en una nota
            E("folio.vault.write('Comp.md','')"); E("folio.open('Comp.md',{newTab:true})"); pg.wait_for_timeout(400)
            pg.locator('.cm-content').first.click(); pg.keyboard.type('[[Bie'); pg.wait_for_timeout(500)
            check(pg.locator('.cm-tooltip-autocomplete').count()>=1, f'{tag}: aparece el completado de enlaces')
            m=E(JS); check(not m, f'{tag} completado: {m}')
            c.close()
    b.close()
srv.terminate()
print(f'{ok} OK, {bad} FAIL')
