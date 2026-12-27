from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file:///home/claude/folio/dist/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    print('título:',pg.title(), '| plugins activos:', E("[...folio.plugins.activos.keys()]"))
    r=E("""async()=>{const v=folio.vault; const antes=(await v.listDir('.doctext')).map(x=>x.name);
      await v.adapter.rename('.doctext','.folio'); const tras=(await v.listDir('.doctext')).length;
      await folio.migrarConfig(); const nuevo=(await v.listDir('.doctext')).map(x=>x.name); const viejo=(await v.listDir('.folio')).length;
      return {antes, tras, nuevo, viejo, plugins: await v.readRaw('.doctext/plugins.json')}}""")
    print(r)
    print('OK' if r['nuevo']==r['antes'] and r['viejo']==0 and r['tras']==0 else 'FALLO', errs)
