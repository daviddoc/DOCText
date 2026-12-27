import { cuentasAtras } from './modelo.js';
import { abrirFicha } from './ui/ficha.js';

// Pasa a Folio las tareas con #countdown (panel «Cuentas atrás» bajo el explorador). Al quitar la etiqueta, desaparecen.
export function montarCuentas(store, folio) {
  if (!folio.countdowns) return () => {}; // Folio sin API 1.6
  const abrir = (ln) => () => {
    const it = store.doc?.items.find((i) => i.ln === ln);
    if (!it) { folio.notice('Esa tarea ya no está en la agenda.'); return; }
    folio.openView('agenda');
    setTimeout(() => abrirFicha(store, folio, it.id), 60);
  };
  let ultimo = '';
  const enviar = () => {
    const l = cuentasAtras(store.doc);
    const f = JSON.stringify(l);
    if (f === ultimo) return;
    ultimo = f;
    folio.countdowns.set(l.map((c) => ({ ...c, open: abrir(c.ln) })));
  };
  enviar();
  const quitar = store.on(enviar);
  return () => { quitar(); folio.countdowns.clear(); };
}
