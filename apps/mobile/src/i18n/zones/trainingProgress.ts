import { zone } from '../zone';

/** Textos de `lib/training-progress.ts`. */
export const trainingProgress = zone(
  {
    startsOn: (a: string | number) => `Empieza el ${a}`,
    finished: 'Terminado',
    weekOf: (a: string | number, b: string | number) => `Ciclo ${a} de ${b}`,
    startsShort: (a: string | number) => `Empieza ${a}`,
    finishedShort: 'Terminado',
    weekShort: (a: string | number, b: string | number) => `Ciclo ${a}/${b}`,
  },
  {
    startsOn: (a: string | number) => `Starts on ${a}`,
    finished: 'Finished',
    weekOf: (a: string | number, b: string | number) => `Cycle ${a} of ${b}`,
    startsShort: (a: string | number) => `Starts ${a}`,
    finishedShort: 'Finished',
    weekShort: (a: string | number, b: string | number) => `Cycle ${a}/${b}`,
  },
);
