import { zone } from '../zone';

/** Textos de `components/avatar.tsx`. */
export const avatar = zone(
  {
    photoOf: (a: string | number) => `Foto de ${a}`,
  },
  {
    photoOf: (a: string | number) => `Photo of ${a}`,
  },
);
