import { zone } from '../zone';

/** Textos de `lib/routine-summary.ts`. */
export const routineSummary = zone(
  {
    andMore: (a: string | number) => ` y ${a} más`,
    counts: (exercises: number, sets: number) =>
      `${exercises} ${exercises === 1 ? 'ejercicio' : 'ejercicios'} · ${sets} ${sets === 1 ? 'serie' : 'series'}`,
  },
  {
    andMore: (a: string | number) => ` and ${a} more`,
    counts: (exercises: number, sets: number) =>
      `${exercises} ${exercises === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'}`,
  },
);
