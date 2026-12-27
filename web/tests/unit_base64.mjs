import { bytesAb64, b64aBytes, comprobarTamano, LIMITE_BINARIO } from '../src/vault/base64.js';
let ok = 0, mal = 0; const t = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); c ? ok++ : mal++; };
for (const n of [0, 1, 2, 3, 4, 49151, 49152, 49153, 100003, 5_000_000]) {
  const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (i * 31 + 7) & 255;
  const ref = Buffer.from(b).toString('base64');
  const s = bytesAb64(b);
  const v = b64aBytes(s);
  t(s === ref && v.length === n && Buffer.compare(Buffer.from(v), Buffer.from(b)) === 0, `ida y vuelta, ${n} bytes, igual que Buffer`);
}
let e = null; try { comprobarTamano({ length: LIMITE_BINARIO + 1 }, 'video.mp4'); } catch (x) { e = x.message; }
t(/video\.mp4.*49,?\.?\d* MB|demasiado grande/.test(e || ''), 'por encima del límite avisa: ' + e);
try { comprobarTamano({ length: LIMITE_BINARIO }); t(true, 'justo el límite pasa'); } catch { t(false, 'justo el límite pasa'); }
// cola de guardados con un «nativo» simulado
globalThis.window = { MarkDocsAndroid: null };
const { guardarComoNativo } = await import('../src/vault/android-adapter.js');
const llamadas = [];
window.MarkDocsAndroid = { guardarComo: (n) => { llamadas.push(n); setTimeout(() => window.markdocsGuardado(JSON.stringify({ ok: true, datos: n })), 20); } };
const [a, b, c] = await Promise.all([guardarComoNativo('a.pdf', 'x', new Uint8Array(3)), guardarComoNativo('b.pdf', 'x', new Uint8Array(3)), guardarComoNativo('c.pdf', 'x', new Uint8Array(3))]);
t(a.datos === 'a.pdf' && b.datos === 'b.pdf' && c.datos === 'c.pdf' && llamadas.join() === 'a.pdf,b.pdf,c.pdf', 'tres guardados a la vez: se hacen uno tras otro y todos terminan');
console.log(`\n${ok} OK, ${mal} fallos`); process.exit(mal ? 1 : 0);
