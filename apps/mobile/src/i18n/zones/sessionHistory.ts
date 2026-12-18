import { zone } from '../zone';

/** Textos de `components/session-history.tsx`. */
export const sessionHistory = zone(
  {
    couldnTLoadThe: 'No se ha podido cargar el historial',
    filterByRoutine: 'Filtrar por rutina',
    youHavenTFinished: 'Todavía no has terminado ningún entreno. Cuando finalices uno, aparecerá aquí.',
    thatRoutineHasNo: 'Esa rutina no tiene entrenos en lo cargado. Prueba con «Cargar más».',
    sets: (a: string | number, b: string | number, c: string | number, d: string | number, e: string | number) => `${a} ${b} · ${c} series ${d} ${e}`,
    loadingTheHistory: 'Cargando el historial',
    loadMore: 'Cargar más',
    allRoutines: 'Todas las rutinas',
    workout: 'Entreno',
    exercise: 'ejercicio',
    exercises: 'ejercicios',
    minutesShort: (a: string | number) => ` · ${a} min`,
  },
  {
    couldnTLoadThe: 'Couldn\'t load the history',
    filterByRoutine: 'Filter by routine',
    youHavenTFinished: 'You haven\'t finished any workout yet. When you finish one, it will appear here.',
    thatRoutineHasNo: 'That routine has no workouts in what\'s loaded. Try "Load more".',
    sets: (a: string | number, b: string | number, c: string | number, d: string | number, e: string | number) => `${a} ${b} · ${c} sets ${d} ${e}`,
    loadingTheHistory: 'Loading the history',
    loadMore: 'Load more',
    allRoutines: 'All routines',
    workout: 'Workout',
    exercise: 'exercise',
    exercises: 'exercises',
    minutesShort: (a: string | number) => ` · ${a} min`,
  },
);
