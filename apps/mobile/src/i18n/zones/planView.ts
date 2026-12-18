import { zone } from '../zone';

/** Textos de `components/plan-view.tsx`. */
export const planView = zone(
  {
    startsOn: (a: string | number) => `Empieza el ${a}`,
    thePlanHasEnded: 'El plan ha terminado',
    next: (a: string | number, b: string | number, c: string | number) => ` · Próximo: ${a}${b} (${c})`,
    weekOfDaysLeft: (a: string | number, b: string | number, c: string | number, d: string | number, e: string | number) => `${a}, semana ${b} de ${c} · quedan ${d} días${e}`,
  },
  {
    startsOn: (a: string | number) => `Starts on ${a}`,
    thePlanHasEnded: 'The plan has ended',
    next: (a: string | number, b: string | number, c: string | number) => ` · Next: ${a}${b} (${c})`,
    weekOfDaysLeft: (a: string | number, b: string | number, c: string | number, d: string | number, e: string | number) => `${a}, week ${b} of ${c} · ${d} days left${e}`,
  },
);
