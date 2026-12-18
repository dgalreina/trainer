import { zone } from '../zone';

/** Textos de `components/training-badge.tsx`. */
export const trainingBadge = zone(
  {
    currentTrainingPlan: (a: string | number, b: string | number) => `Entrenamiento actual: ${a}. ${b}`,
  },
  {
    currentTrainingPlan: (a: string | number, b: string | number) => `Current training plan: ${a}. ${b}`,
  },
);
