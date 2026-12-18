import { zone } from '../zone';

/** Textos de `screens/exercises.tsx`. */
export const screensExercises = zone(
  {
    couldnTCreateThe: 'No se ha podido crear el ejercicio',
    couldnTDeleteIt: 'No se ha podido borrar',
    exercises: 'Ejercicios',
    searchForOrCreate: 'Buscar o crear un ejercicio…',
    createInOther: (a: string | number) => `Crear «${a}» en Otros`,
  },
  {
    couldnTCreateThe: 'Couldn\'t create the exercise',
    couldnTDeleteIt: 'Couldn\'t delete it',
    exercises: 'Exercises',
    searchForOrCreate: 'Search for or create an exercise…',
    createInOther: (a: string | number) => `Create "${a}" in Other`,
  },
);
