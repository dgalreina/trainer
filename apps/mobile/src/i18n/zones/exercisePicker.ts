import { zone } from '../zone';

/** Textos de `components/exercise-picker.tsx`. */
export const exercisePicker = zone(
  {
    chooseExercise: 'Elegir ejercicio',
    close: 'Cerrar',
    searchForOrCreate: 'Buscar o crear un ejercicio…',
    createInOther: (a: string | number) => `Crear «${a}» en Otros`,
    searchExercise: 'Buscar ejercicio',
    goTo: (a: string | number) => `Ir a ${a}`,
    noExercisesWithThat: 'No hay ejercicios con ese nombre.',
    viewLarger: (a: string | number) => `Ver en grande: ${a}`,
    delete: (a: string | number) => `Borrar ${a}`,
    pressBenchSquat: 'Press banca, sentadilla…',
  },
  {
    chooseExercise: 'Choose exercise',
    close: 'Close',
    searchForOrCreate: 'Search for or create an exercise…',
    createInOther: (a: string | number) => `Create "${a}" in Other`,
    searchExercise: 'Search exercise',
    goTo: (a: string | number) => `Go to ${a}`,
    noExercisesWithThat: 'No exercises with that name.',
    viewLarger: (a: string | number) => `View larger: ${a}`,
    delete: (a: string | number) => `Delete ${a}`,
    pressBenchSquat: 'Bench press, squat…',
  },
);
