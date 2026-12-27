import sys, time
from playwright.sync_api import sync_playwright
URL = 'file:///home/claude/folio/dist/index.html'
SH = '/home/claude/shots/'
errs = []
def check(cond, msg):
    print(('OK   ' if cond else 'FAIL ') + msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(500)
    check(pg.locator('.tab').count() == 1, 'una pestaña abierta al inicio')
    check(pg.locator('.tree-row').count() == 8, f'árbol con filas (sin .folio): {pg.locator(".tree-row").count()}')
    pg.screenshot(path=SH + '01-inicio-oscuro.png')
    # Ctrl+O
    pg.keyboard.press('Control+o'); pg.wait_for_timeout(100)
    check(pg.locator('.switcher').count() == 1, 'Ctrl+O abre la apertura rápida')
    pg.keyboard.type('atjs'); pg.wait_for_timeout(100)
    first = pg.locator('.switcher-item .si-label').first.inner_text()
    check(first == 'Atajos de teclado', f'difuso "atjs" → {first}')
    pg.screenshot(path=SH + '02-apertura-rapida.png')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(pg.locator('.tab.active .tab-name').inner_text() == 'Atajos de teclado', 'nota abierta en la pestaña')
    # Ctrl+E lectura
    pg.keyboard.press('Control+e'); pg.wait_for_timeout(200)
    check(pg.locator('.group.is-active.mode-read').count() == 1, 'Ctrl+E → lectura')
    check(pg.locator('.group.is-active .preview table').count() == 1, 'tabla renderizada')
    pg.screenshot(path=SH + '03-lectura-tabla.png')
    pg.click('.group.is-active .preview a.wikilink'); pg.wait_for_timeout(200)
    check(pg.locator('.tab.active .tab-name').inner_text() == 'Bienvenida', 'wikilink abre Bienvenida')
    tasks = pg.locator('.group.is-active .preview input.task')
    check(tasks.count() == 7, f'7 casillas: {tasks.count()}')
    tasks.nth(1).click(); pg.wait_for_timeout(200)
    doc = pg.evaluate('folio.editor.view.state.doc.toString()')
    check('- [x] Probar la apertura rápida' in doc, 'casilla marcada desde lectura cambia el archivo')
    check(pg.locator('.group.is-active .preview a.tag').count() == 2, 'etiquetas renderizadas')
    pg.screenshot(path=SH + '04-lectura-bienvenida.png')
    # split + escribir
    pg.click('.group.is-active .mode-switch button[data-mode=split]'); pg.wait_for_timeout(100)
    pg.click('.group.is-active .cm-content'); pg.keyboard.press('Control+End')
    pg.keyboard.type('\n## Sección nueva\n\nTexto con **negrita** y [[Ideas]].')
    pg.wait_for_timeout(300)
    check('Sección nueva' in pg.locator('.group.is-active .preview').inner_text(), 'vista previa se actualiza al escribir')
    check(pg.locator('.tab.dirty').count() == 1, 'pestaña marcada sin guardar')
    pg.wait_for_timeout(800)
    check(pg.locator('#st-save').inner_text() == 'Guardado', 'guardado automático')
    saved = pg.evaluate("folio.vault.read('Bienvenida.md')")
    check('Sección nueva' in saved, 'contenido escrito en la bóveda')
    pg.screenshot(path=SH + '05-lado-a-lado.png')
    # Ctrl+B
    pg.keyboard.press('Shift+Home'); pg.keyboard.press('Control+b'); pg.wait_for_timeout(50)
    check(pg.evaluate("folio.editor.view.state.doc.toString()").endswith('**Texto con **negrita** y [[Ideas]].**'), 'Ctrl+B envuelve la selección')
    pg.keyboard.press('Control+z')
    # Ctrl+P tema
    pg.keyboard.press('Control+p'); pg.keyboard.type('tema'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    check(pg.evaluate('document.documentElement.dataset.theme') == 'dark', 'paleta → cambia el tema')
    pg.screenshot(path=SH + '06-claro.png')
    # Nueva nota via menú contextual en carpeta Proyectos
    pg.click('.tree-row.folder[data-path=Proyectos]', button='right'); pg.wait_for_timeout(100)
    pg.screenshot(path=SH + '07-menu.png')
    pg.click('.menu-item:has-text("Nueva nota aquí")'); pg.wait_for_timeout(100)
    pg.keyboard.press('Control+a'); pg.keyboard.type('Reunión CFIE'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(pg.evaluate("folio.vault.files.includes('Proyectos/Reunión CFIE.md')"), 'nota creada en Proyectos')
    check(pg.locator('.tab').count() == 2, f'pestañas: {pg.locator(".tab").count()}')
    # F2 renombrar
    pg.keyboard.press('F2'); pg.wait_for_timeout(100)
    pg.keyboard.press('Control+a'); pg.keyboard.type('Reunión equipo'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(pg.evaluate("folio.vault.files.includes('Proyectos/Reunión equipo.md')"), 'F2 renombra')
    check(pg.locator('.tab.active .tab-name').inner_text() == 'Reunión equipo', 'pestaña actualizada tras renombrar')
    # renombrar carpeta con nota abierta
    pg.click('.tree-row.folder[data-path=Proyectos]', button='right'); pg.click('.menu-item:has-text("Renombrar")')
    pg.keyboard.press('Control+a'); pg.keyboard.type('Trabajo'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(pg.evaluate("folio.current.doc.path") == 'Trabajo/Reunión equipo.md', f'renombrar carpeta mueve pestaña: {pg.evaluate("folio.current.doc.path")}')
    # eliminar
    pg.keyboard.press('Control+p'); pg.keyboard.type('eliminar nota'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    pg.screenshot(path=SH + '08-confirmar.png')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(not pg.evaluate("folio.vault.files.includes('Trabajo/Reunión equipo.md')"), 'nota eliminada')
    check(pg.locator('.tab').count() == 1, 'pestaña cerrada')
    # wikilink a nota inexistente
    pg.keyboard.press('Control+o'); pg.keyboard.type('ideas'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    pg.click('.group.is-active .mode-switch button[data-mode=read]'); pg.wait_for_timeout(100)
    check(pg.locator('.group.is-active .preview a.wikilink.unresolved').count() == 1, 'enlace sin resolver marcado')
    pg.click('.group.is-active .preview a.wikilink.unresolved'); pg.wait_for_timeout(100); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check(pg.locator('.tab.active .tab-name').inner_text() == 'Nota pendiente', 'crea y abre la nota pendiente')
    # Ctrl+O crear
    pg.keyboard.press('Control+o'); pg.keyboard.type('Idea suelta'); pg.wait_for_timeout(100)
    check('Crear' in pg.locator('.switcher-item').last.inner_text(), 'opción crear en Ctrl+O')
    pg.keyboard.press('Escape')
    # cerrar todas
    pg.keyboard.press('Control+Alt+w'); pg.keyboard.press('Control+Alt+w'); pg.wait_for_timeout(200)
    pg.screenshot(path=SH + '09-vacio.png')
    check(pg.locator('.group.is-active.no-tabs').count() == 1, f'sin pestañas → pantalla vacía ({pg.locator(".tab").count()})')
    # propiedades
    pg.keyboard.press('Control+o'); pg.keyboard.type('2026'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    check(pg.locator('.group.is-active .preview .props .prop').count() == 2, 'propiedades YAML')
    pg.screenshot(path=SH + '10-propiedades.png')
    # móvil
    m = b.new_page(viewport={'width': 400, 'height': 820})
    m.on('pageerror', lambda e: errs.append(str(e)))
    m.goto(URL); m.wait_for_timeout(400)
    m.screenshot(path=SH + '11-movil.png')
    m.click('[data-cmd=explorador]'); m.wait_for_timeout(300)
    m.screenshot(path=SH + '12-movil-explorador.png')
    b.close()
print('ERRORES:', errs)
