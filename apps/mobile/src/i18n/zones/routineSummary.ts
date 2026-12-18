import { zone } from '../zone';

/** Textos de `lib/routine-summary.ts`. */
export const routineSummary = zone(
  {
    andMore: (a: string | number) => ` y ${a} más`,
  },
  {
    andMore: (a: string | number) => ` and ${a} more`,
  },
);
