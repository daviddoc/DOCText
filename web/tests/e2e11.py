import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
def check(c,m): print(('OK   ' if c else 'FAIL ')+m)
# visualViewport simulado y controlable: _set(alto, offsetTop) dispara «resize»
INIT = """
(() => { const real = window.visualViewport; const l = [];
  const vv = { _h: null, get height() { return this._h ?? innerHeight; }, set height(v) { this._h = v; }, offsetTop: 0, scale: 1, addEventListener(t, f) { l.push(f); }, removeEventListener() {},
    _set(h, top = 0) { this.height = h; this.offsetTop = top; l.forEach((f) => f()); } };
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true }); })();
"""
try:
 with sync_playwright() as p:
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width':390,'height':780}, has_touch=True, is_mobile=True)
  ctx.add_init_script(INIT)
  m = ctx.new_page(); m.on('pageerror', lambda e: errs.append(str(e)))
  m.goto('http://localhost:8765/index.html'); m.wait_for_timeout(700)
  m.locator('.group.is-active .cm-content').tap(); m.wait_for_timeout(300)
  R = lambda s, k='bottom': m.evaluate("([s,k])=>Math.round(document.querySelector(s).getBoundingClientRect()[k])", [s,k])
  check(m.evaluate("document.querySelector('meta[name=viewport]').content").find('interactive-widget=resizes-content')>=0, 'viewport: el teclado encoge la página (interactive-widget)')
  check(R('.mobile-toolbar')==780, f'sin teclado: la barra acaba en el borde visible ({R(".mobile-toolbar")})')
  check(R('#app')==R('.mobile-toolbar','top'), 'la app termina donde empieza la barra (no queda texto debajo)')
  # barra inferior del navegador visible: zona visible de 740
  m.evaluate("visualViewport._set(740)"); m.wait_for_timeout(100)
  check(R('.mobile-toolbar')==740, f'con la barra de Vivaldi abajo (zona visible 740): no se corta ({R(".mobile-toolbar")})')
  # teclado abierto: zona visible de 430
  m.evaluate("visualViewport._set(430)"); m.wait_for_timeout(100)
  check(R('.mobile-toolbar')==430, f'con teclado: pegada al teclado, sin hueco ({R(".mobile-toolbar")})')
  check(R('#app')==R('.mobile-toolbar','top'), 'con teclado: la app se encoge hasta la barra')
  check(m.evaluate("getComputedStyle(document.querySelector('#status')).display")=='none', 'barra de estado oculta mientras se edita')
  # página desplazada por el navegador
  m.evaluate("visualViewport._set(430, 50)"); m.wait_for_timeout(100)
  check(R('.mobile-toolbar')==480, 'si el navegador desplaza la vista, la barra la acompaña')
  m.evaluate("visualViewport._set(780, 0)"); m.wait_for_timeout(100)
  check(R('.mobile-toolbar')==780, 'al cerrar el teclado vuelve abajo')
  m.evaluate("localStorage.setItem('folio:barraMovilAjuste','10'); folio.toolbar.colocar()")
  check(R('.mobile-toolbar')==770, 'ajuste manual: +10 la sube 10 px')
  m.evaluate("localStorage.removeItem('folio:barraMovilAjuste'); document.activeElement.blur()"); m.wait_for_timeout(300)
  check(not m.locator('.mobile-toolbar').is_visible() and R('#app')==780, 'sin editar: barra oculta y app a pantalla completa')
  d = m.evaluate("folio.toolbar.colocar(), folio.toolbar.diag")
  check('vvH' in d and 'barraTop' in d, f'diagnóstico: {d}')
  b.close()
  # escritorio: no cambia nada
  b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
  pg = b.new_page(viewport={'width':1280,'height':800}); pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(600)
  pg.click('.group.is-active .cm-content')
  check(pg.evaluate("document.documentElement.style.getPropertyValue('--app-h')")=='' and pg.evaluate("Math.round(document.querySelector('#app').getBoundingClientRect().height)")==800, 'escritorio: altura normal, sin barra')
  b.close()
finally: srv.terminate()
print('ERRORES', errs)
