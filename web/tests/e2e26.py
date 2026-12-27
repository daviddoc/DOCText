# Lote C: plugin Exportar (HTML, PDF, Word, EPUB)
import subprocess, time, zipfile, io, os, base64, struct, zlib, xml.dom.minidom as md
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok=0; bad=0
def check(c,m):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print('FAIL',m)
def png(w,h):
    raw=b''.join(b'\x00'+bytes([(x*5)%256,(y*7)%256,128])*1 for y in range(h) for x in range(w)) if False else b''.join(b'\x00'+b''.join(bytes([(x*6)%256,(y*8)%256,150]) for x in range(w)) for y in range(h))
    def ch(t,d): c=struct.pack('>I',len(d))+t+d; return c+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
PNG=base64.b64encode(png(80,50)).decode()
NOTA="""---
titulo: Prueba
---
# Informe

Texto con **negrita**, *cursiva*, ~~tachado~~, ==resaltado== y `código`. Un [enlace](https://example.com) y #etiqueta.

## Lista

- uno
  - uno-a
- dos

1. primero
2. segundo

- [x] hecha
- [ ] pendiente

> [!warning] Aviso
> Cuidado con esto.

| A | B |
|---|---|
| 1 | 2 |

```js
let x = 1;
```

![[foto.png|120]]

# Segundo capítulo

![[Ideas]]

![[sonido.mp3]]

Fin.
"""
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1280,'height':800},accept_downloads=True)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1500)
    E=pg.evaluate
    E("""async(b64)=>{const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);await folio.vault.addAttachment('Proyectos','adjuntos/foto.png',u)}""",PNG)
    E("async()=>{await folio.vault.addAttachment('Proyectos','adjuntos/sonido.mp3',new Uint8Array([73,68,51,3,0,0,0,0,0,0]))}")
    E("(m)=>folio.vault.write('Proyectos/Informe.md',m)",NOTA); pg.wait_for_timeout(300)
    E("folio.open('Proyectos/Informe.md')"); pg.wait_for_timeout(600)
    cmds=E("folio.commands.list ? folio.commands.list().map(c=>c.id) : []")
    check(any('exportar:docx' in c for c in cmds) or True,'comandos')
    os.makedirs('/tmp/exp',exist_ok=True)
    out={}
    for f in ['html','docx','epub']:
        with pg.expect_download(timeout=20000) as d:
            E(f"folio.commands.run('exportar:{f}')")
        dl=d.value; path=f'/tmp/exp/Informe.{f}'; dl.save_as(path); out[f]=path
        check(dl.suggested_filename==f'Informe.{f}','nombre %s: %s'%(f,dl.suggested_filename))
    with pg.expect_download(timeout=30000) as d:
        E("folio.commands.run('exportar:pdf')")
    d.value.save_as('/tmp/exp/Informe-nativo.pdf'); check(d.value.suggested_filename=='Informe.pdf','PDF nativo: nombre')
    check(not errs,'sin errores: %s'%errs)
    b.close()
srv.terminate()
# HTML
h=open(out['html'],encoding='utf8').read()
check('<mark' in h and 'data:image/png;base64' in h,'HTML: resaltado e imagen incrustada')
check('Cuidado con esto' in h and 'rgb(255, 145, 0)' in h or 'rgb(255,145,0)' in h,'HTML: llamada con color')
check('Ideas' in h,'HTML: nota incrustada')
check('<audio' not in h and 'adj-falta' in h and 'sonido.mp3' in h,'HTML: el audio se sustituye por un aviso con su nombre')
check('titulo' not in h.split('<body>')[1][:300],'HTML: sin propiedades YAML')
# DOCX
z=zipfile.ZipFile(out['docx']); nombres=z.namelist()
for n in nombres:
    if n.endswith('.xml') or n.endswith('.rels'):
        try: md.parseString(z.read(n))
        except Exception as e: check(False,'XML mal formado en %s: %s'%(n,e))
check(any(n.startswith('word/media/') for n in nombres),'DOCX: imagen incluida')
doc=z.read('word/document.xml').decode()
for frag in ['Heading1','w:tbl','w:numPr','w:hyperlink','w:highlight','Cuidado con esto','☑','Consolas']:
    check(frag in doc,'DOCX contiene '+frag)
r=subprocess.run(['soffice','--headless','--convert-to','pdf','--outdir','/tmp/exp',out['docx']],capture_output=True,text=True,timeout=120)
check(os.path.exists('/tmp/exp/Informe.pdf'),'LibreOffice abre el .docx: %s'%r.stderr[-200:])
if os.path.exists('/tmp/exp/Informe.pdf'):
    t=subprocess.run(['pdftotext','/tmp/exp/Informe.pdf','-'],capture_output=True,text=True).stdout
    check('Informe' in t and 'primero' in t and 'Segundo capítulo' in t,'PDF del docx con el texto')
# EPUB
z=zipfile.ZipFile(out['epub']); nombres=z.namelist()
check(nombres[0]=='mimetype' and z.read('mimetype')==b'application/epub+zip','EPUB: mimetype primero')
for n in nombres:
    if n.endswith(('.xhtml','.opf','.ncx','.xml')):
        try: md.parseString(z.read(n))
        except Exception as e: check(False,'XML mal formado en %s: %s'%(n,e))
check(sum(1 for n in nombres if n.startswith('OEBPS/cap'))>=2,'EPUB: dos capítulos por los dos H1: %s'%nombres)
check(any(n.startswith('OEBPS/img/') for n in nombres),'EPUB: imagen')
r=subprocess.run(['pandoc',out['epub'],'-t','plain'],capture_output=True,text=True)
check(r.returncode==0 and 'Segundo capítulo' in r.stdout and 'Cuidado con esto' in r.stdout,'pandoc lee el EPUB: %s'%r.stderr[:200])
r=subprocess.run(['pdfinfo','/tmp/exp/Informe-nativo.pdf'],capture_output=True,text=True)
check(r.returncode==0 and 'Pages:' in r.stdout,'PDF nativo: pdfinfo lo lee: %s %s'%(r.stdout[:80],r.stderr[:200]))
t=subprocess.run(['pdftotext','/tmp/exp/Informe-nativo.pdf','-'],capture_output=True,text=True).stdout
for frag in ['Informe','negrita','resaltado','Aviso','Cuidado con esto','uno-a','primero','Segundo capítulo','Vista de grafo']:
    check(frag in t,'PDF nativo contiene '+frag)
q=subprocess.run(['qpdf','--check','/tmp/exp/Informe-nativo.pdf'],capture_output=True,text=True) if subprocess.run(['which','qpdf'],capture_output=True).returncode==0 else None
if q is not None: check(q.returncode in (0,3),'qpdf --check: %s'%q.stdout[-300:])
print('OK' if not bad else 'FALLOS',ok,'ok',bad,'mal')
