import { zone } from '../zone';

/** Textos de `lib/training-progress.ts`. */
export const trainingProgress = zone(
  {
    startsOn: (a: string | number) => `Empieza el ${a}`,
    endedOn: (a: string | number) => `Terminado el ${a}`,
    weekOf: (a: string | number, b: string | number) => `Semana ${a} de ${b}`,
    startsShort: (a: string | number) => `Empieza ${a}`,
    finishedShort: 'Terminado',
    weekShort: (a: string | number, b: string | number) => `Semana ${a}/${b}`,
  },
  {
    startsOn: (a: string | number) => `Starts on ${a}`,
    endedOn: (a: string | number) => `Ended on ${a}`,
    weekOf: (a: string | number, b: string | number) => `Week ${a} of ${b}`,
    startsShort: (a: string | number) => `Starts ${a}`,
    finishedShort: 'Finished',
    weekShort: (a: string | number, b: string | number) => `Week ${a}/${b}`,
  },
);
