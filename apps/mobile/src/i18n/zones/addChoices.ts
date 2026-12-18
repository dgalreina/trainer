import { zone as makeZone } from '../zone';

export const addChoices = makeZone(
  {
    meal: 'Comida',
    weight: 'Peso',
    steps: 'Pasos',
    workout: 'Entreno',
  },
  {
    meal: 'Meal',
    weight: 'Weight',
    steps: 'Steps',
    workout: 'Workout',
  },
);
