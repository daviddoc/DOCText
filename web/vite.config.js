import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Un único HTML autocontenido: sirve para abrirlo en el navegador
// y, más adelante, como interfaz de la app de Tauri.
export default defineConfig({
  plugins: [viteSingleFile()],
  // Fecha y hora de la compilación: se ve en Ajustes, para saber qué versión se está usando.
  define: { __COMPILACION__: JSON.stringify(new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' })) },
  build: { target: 'es2020', outDir: 'dist' },
});
