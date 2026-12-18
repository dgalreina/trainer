import { zone } from '../zone';

/** Textos de `components/template-card.tsx`. */
export const templateCard = zone(
  {
    weeks: (a: string | number, b: string | number, c: string | number) => `${a} ${b} · ${c} semanas`,
    dayExercises: (a: string | number, b: string | number, c: string | number) => `Día ${a} · ${b} · ${c} ejercicios`,
    unnamed: 'Sin nombre',
    useThisTemplate: 'Usar esta plantilla',
    routine: 'rutina',
    routines: 'rutinas',
  },
  {
    weeks: (a: string | number, b: string | number, c: string | number) => `${a} ${b} · ${c} weeks`,
    dayExercises: (a: string | number, b: string | number, c: string | number) => `Day ${a} · ${b} · ${c} exercises`,
    unnamed: 'Unnamed',
    useThisTemplate: 'Use this template',
    routine: 'routine',
    routines: 'routines',
  },
);
