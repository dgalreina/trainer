/**
 * Avisa a la pantalla de arranque de que ya hay algo que enseñar. Esa pantalla va escrita en el HTML de la web
 * (`scripts/splash.mjs`); en desarrollo y en nativo no existe y esto no hace nada.
 */
export function appReady(): void {
  (globalThis as { __splashDone?: () => void }).__splashDone?.();
}
