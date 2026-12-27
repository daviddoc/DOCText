# Escala de la interfaz: sin desbordes en ningún panel, menú ni diálogo (móvil estrecho y escritorio)
from playwright.sync_api import sync_playwright
import subprocess,time
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; bad=0
def check(c,m):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',m)
JS_FUERA="""()=>{const vw=document.documentElement.clientWidth,vh=innerHeight;const mal=[];
 for(const sel of ['.modal-bg > *','.menu','.group-bar','#sidebar','#rightbar.visible','.notice']){
   for(const e of document.querySelectorAll(sel)){const r=e.getBoundingClientRect(); if(!r.width||getComputedStyle(e).visibility==='hidden')continue;
     if(sel==='#sidebar'&&document.querySelector('#app.side-hidden'))continue;
     if(r.left<-1||r.right>vw+1)mal.push(sel+' x '+Math.round(r.left)+'..'+Math.round(r.right)+' / '+vw);
     if(r.bottom>vh+1&&sel!=='.notice')mal.push(sel+' y '+Math.round(r.bottom)+' / '+vh);}}
 const bar=document.querySelector('.group.is-active .group-bar'); if(bar&&bar.scrollWidth>bar.clientWidth+1)mal.push('cabecera desborda '+bar.scrollWidth+'>'+bar.clientWidth);
 if(document.documentElement.scrollWidth>vw+1)mal.push('pagina desborda '+document.documentElement.scrollWidth);
 return mal}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for vw,vh,movil in [(320,640,True),(360,740,True),(412,860,True),(1280,800,False)]:
        for esc in [100,125,150,160]:
            c=b.new_context(viewport={'width':vw,'height':vh},has_touch=movil,is_mobile=movil)
            pg=c.new_page(); pg.add_init_script(f"localStorage.setItem('folio:escalaUI','{esc}')")
            pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
            E=pg.evaluate; tag=f'{vw}px/{esc}%'
            for n in ['Bienvenida.md','Atajos de teclado.md','Contador de caracteres.md']: E(f"folio.open({n!r},{{newTab:true}})"); pg.wait_for_timeout(120)
            check(abs(E("parseFloat(getComputedStyle(document.documentElement).fontSize)")-14*esc/100)<0.01, f'{tag}: raíz escalada')
            m=E(JS_FUERA); check(not m, f'{tag} editor: {m}')
            if movil:
                E("folio.toggleSidebar(false)"); pg.wait_for_timeout(250); m=E(JS_FUERA); check(not m, f'{tag} panel lateral: {m}')
                E("folio.toggleSidebar(true)"); pg.wait_for_timeout(200)
                pg.locator('.g-titulo').first.click(); pg.wait_for_timeout(200); m=E(JS_FUERA); check(not m, f'{tag} menú abiertas: {m}')
                pg.keyboard.press('Escape'); pg.mouse.click(5,300); pg.wait_for_timeout(150)
            E("folio.toggleRight(false)"); pg.wait_for_timeout(250); m=E(JS_FUERA); check(not m, f'{tag} panel derecho: {m}')
            E("folio.toggleRight(true)"); pg.wait_for_timeout(200)
            for cmd in ['paleta','abrir-rapido']:
                E(f"folio.commands.run({cmd!r})"); pg.wait_for_timeout(300); m=E(JS_FUERA); check(not m, f'{tag} {cmd}: {m}')
                pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
            for sec in ['bovedas','atajos','apariencia','barra','plugins']:
                E(f"openSettingsTest({sec!r})") if False else E(f"folio.commands.run('ajustes')"); pg.wait_for_timeout(300)
                if sec!='bovedas':
                    pg.locator('.settings-nav button, .settings-side button', has_text={'atajos':'Atajos','apariencia':'General','barra':'Barra','plugins':'Plugin'}[sec]).first.click(); pg.wait_for_timeout(250)
                m=E(JS_FUERA); check(not m, f'{tag} ajustes/{sec}: {m}')
                pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
                if E("!!document.querySelector('.modal-bg')"): E("document.querySelectorAll('.modal-bg').forEach(x=>x.remove())")
            c.close()
    b.close()
srv.terminate()
print(f'{ok} OK, {bad} FAIL')
