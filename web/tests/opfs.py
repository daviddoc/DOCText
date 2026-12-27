import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/folio/dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errs=[]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(400)
    r = pg.evaluate('''async () => {
      const root = await navigator.storage.getDirectory();
      for await (const [n] of root.entries()) await root.removeEntry(n, {recursive:true});
      const A = folio.adapters.BrowserAdapter;
      const a = new A(root);
      await a.write('Notas/Uno.md', '# Uno\\n[[Dos]]');
      await a.write('Notas/Sub/Dos.md', 'dos');
      await a.write('.obsidian/app.json', '{}');
      await a.write('imagen.png', 'x');
      await folio.loadVault(a);
      const out = {};
      out.files = [...folio.vault.files];
      out.folders = [...folio.vault.folders];
      await folio.vault.rename('Notas/Sub', 'Notas/Otra');
      out.trasRenombrar = [...folio.vault.files];
      out.leer = await folio.vault.read('Notas/Otra/Dos.md');
      await folio.vault.rename('Notas/Uno.md', 'Uno movida.md');
      await folio.vault.remove('Notas/Otra');
      out.final = [...folio.vault.files];
      out.resolve = folio.vault.resolve('uno movida');
      return out;
    }''')
    for k,v in r.items(): print(k, v)
    b.close()
finally:
  srv.terminate()
print('ERRORES', errs)
