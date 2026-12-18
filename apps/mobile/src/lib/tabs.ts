/** Pestañas de la app, de izquierda a derecha. Fuente única para la barra y el paginador. */
export const TABS: readonly { key: string; path: string; noWaves?: boolean }[] = [
  { key: 'index', path: '/' },
  // Sin ondas: suben fuera de la pantalla al entrar (la línea de tiempo ocupa toda la pantalla) y bajan al salir.
  { key: 'calendario', path: '/calendario', noWaves: true },
  { key: 'entrenamientos', path: '/entrenamientos' },
  { key: 'dieta', path: '/dieta' },
  { key: 'amigos', path: '/amigos' },
  { key: 'yo', path: '/yo' },
] as const;

/** Índice de la pestaña a la que corresponde la ruta, o -1 si no es una pestaña. */
export function tabIndexFromPath(pathname: string): number {
  const last = pathname.split('/').filter(Boolean).pop();
  if (last === undefined) return 0;
  return TABS.findIndex((tab) => tab.key === last);
}
