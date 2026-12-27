import json
PLUG='/home/claude/agenda-plugin/dist/'
AG=open('/home/claude/agenda-plugin/test/AGENDA.md').read()
def instalar(pg, hoy='2026-12-07'):
    # Fecha fija: la agenda de prueba es de diciembre de 2026
    pg.evaluate("""([m,j,ag]) => Promise.all([
      folio.vault.writeRaw('.doctext/plugins/agenda/manifest.json', m),
      folio.vault.writeRaw('.doctext/plugins/agenda/main.js', j),
      folio.vault.writeRaw('.doctext/plugins.json', JSON.stringify({enabled:['agenda']})),
      folio.vault.writeRaw('.doctext/plugins/agenda/data.json', JSON.stringify({archivo:'__01_AGENDA.md'})),
      folio.vault.write('__01_AGENDA.md', ag)])""", [open(PLUG+'manifest.json').read(), open(PLUG+'main.js').read(), AG])
    pg.wait_for_timeout(500)
    pg.evaluate("folio.plugins.iniciar()")
    pg.wait_for_timeout(500)
