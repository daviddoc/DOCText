import { personasDe, setPersonasPerfil } from './modelo.js';

// Pasa a Folio las personas del YAML de la agenda (API 1.7): el «@» del editor las ofrece junto a las fechas.
// Y al revés (API 1.8): las personas de personas.md del perfil se ofrecen también en el «@» de la Agenda.
export function montarPersonas(store, folio) {
  let quitarPerfil = () => {};
  if (folio.profile?.persons) {
    const tomar = () => { setPersonasPerfil(folio.profile.persons().map((p) => p.name)); };
    tomar();
    quitarPerfil = folio.profile.onChange(tomar);
  }
  if (!folio.completions?.persons) return () => { quitarPerfil(); setPersonasPerfil([]); }; // Folio sin API 1.7
  let ultimo = '';
  const enviar = () => {
    const l = store.doc ? personasDe(store.doc, { soloAgenda: true }) : [];
    const f = JSON.stringify(l);
    if (f === ultimo) return;
    ultimo = f;
    folio.completions.persons.set(l.map((name) => ({ name, detail: 'Agenda' })));
  };
  enviar();
  const quitar = store.on(enviar);
  return () => { quitar(); quitarPerfil(); setPersonasPerfil([]); folio.completions.persons.clear(); };
}
