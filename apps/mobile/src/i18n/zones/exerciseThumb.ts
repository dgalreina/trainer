import { zone } from '../zone';

/** Textos de `components/exercise-thumb.tsx`. */
export const exerciseThumb = zone(
  {
    viewLarger: (a: string | number) => `Ver en grande: ${a}`,
  },
  {
    viewLarger: (a: string | number) => `View larger: ${a}`,
  },
);
