import agendaManifest from '../../examples/plugins/agenda/manifest.json?raw';
import agendaMain from '../../examples/plugins/agenda/main.js?raw';
import contadorManifest from '../../examples/plugins/contador/manifest.json?raw';
import contadorMain from '../../examples/plugins/contador/main.js?raw';
import exportarManifest from '../../examples/plugins/exportar/manifest.json?raw';
import exportarMain from '../../examples/plugins/exportar/main.js?raw';
import tarjetasManifest from '../../examples/plugins/tarjetas/manifest.json?raw';
import tarjetasMain from '../../examples/plugins/tarjetas/main.js?raw';

// Plugins de serie: van dentro del programa y están activados salvo que se desactiven en Ajustes → Plugins.
// Una copia en .doctext/plugins/<id>/ de la bóveda solo se usa si es de una versión más nueva (para probar cambios).
export const PLUGINS_SERIE = {
  agenda: { manifest: agendaManifest, main: agendaMain },
  contador: { manifest: contadorManifest, main: contadorMain },
  exportar: { manifest: exportarManifest, main: exportarMain },
  tarjetas: { manifest: tarjetasManifest, main: tarjetasMain },
};

// «1.10.0» > «1.9.3»
export function versionMayor(a, b) {
  const pa = String(a || '0').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}
