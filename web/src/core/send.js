// Enviar texto a otras notas: dónde se inserta y cómo se junta con lo que ya hay.

// Posición de inserción en `texto` para «principio» o «final». Al principio se respeta el bloque
// de propiedades YAML (---…---) y se inserta justo después.
export function puntoDeInsercion(texto, donde) {
  if (donde === 'final') return texto.length;
  const m = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(texto);
  return m ? m[0].length : 0;
}

// Devuelve { at, insert } para añadir `bloque` a `texto` separado por una línea en blanco.
export function planInsercion(texto, bloque, donde = 'final') {
  const limpio = bloque.replace(/^\n+|\n+$/g, '');
  if (!texto.trim()) return { at: 0, insert: `${limpio}\n` };
  if (donde === 'final') {
    const fin = texto.replace(/\s+$/, '').length;
    return { at: fin, insert: `\n\n${limpio}`, to: texto.length, tail: '\n' };
  }
  const at = puntoDeInsercion(texto, 'principio');
  const resto = texto.slice(at);
  const sep = at > 0 && !/\n$/.test(texto.slice(0, at)) ? '\n' : '';
  return { at, insert: `${sep}${limpio}\n\n`, to: at + (resto.length - resto.replace(/^\s+/, '').length) };
}

// Aplica el plan a un texto completo (para notas que no están abiertas).
export function aplicarPlan(texto, plan) {
  const to = plan.to ?? plan.at;
  return texto.slice(0, plan.at) + plan.insert + (plan.tail || '') + texto.slice(to);
}

// El plan como cambio de CodeMirror.
export const cambioDe = (plan) => ({ from: plan.at, to: plan.to ?? plan.at, insert: plan.insert + (plan.tail || '') });
