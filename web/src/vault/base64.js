// Paso de binarios entre la web y el código nativo (Android, Windows, Linux) como Base64.
// Todo el archivo pasa por memoria como texto: más de ~48 MB puede cerrar el WebView, así que se avisa en vez de arriesgarse.
export const LIMITE_BINARIO = 48 * 1024 * 1024;

export function comprobarTamano(bytes, nombre = 'el archivo') {
  if (bytes.length > LIMITE_BINARIO) {
    const mb = (bytes.length / 1048576).toFixed(1);
    throw new Error(`«${nombre}» pesa ${mb} MB: es demasiado grande para pasarlo por la aplicación (máximo ${LIMITE_BINARIO / 1048576} MB). Copia el archivo directamente a la carpeta.`);
  }
}

// Por trozos múltiplos de 3 bytes (sin relleno intermedio): sin cadenas gigantes intermedias ni apply() con listas enormes.
export function bytesAb64(bytes) {
  const trozos = [];
  const N = 3 * 16384;
  for (let i = 0; i < bytes.length; i += N) {
    let s = '';
    const fin = Math.min(i + N, bytes.length);
    for (let j = i; j < fin; j += 0x2000) s += String.fromCharCode.apply(null, bytes.subarray(j, Math.min(j + 0x2000, fin)));
    trozos.push(btoa(s));
  }
  return trozos.join('');
}

export function b64aBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
