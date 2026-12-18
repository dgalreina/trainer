import type { ActivityLevel, ExperienceLevel, Goal, Sex, TrainingPlace } from '@trainer/shared';

import { zone } from '../zone';

type Titled = { title: string; hint: string };

/** Cómo se llaman las opciones de la ficha (sexo, actividad, objetivo, experiencia, lugar). */
export const profile = zone(
  {
    sex: { mujer: 'Mujer', hombre: 'Hombre', no_indicado: 'Prefiero no decirlo' } as Record<Sex, string>,
    activity: {
      sedentario: { title: 'Sedentario', hint: 'Trabajo sentado y poco movimiento' },
      ligero: { title: 'Ligero', hint: 'Te mueves o entrenas 1-3 días a la semana' },
      moderado: { title: 'Moderado', hint: 'Entrenas o te mueves 3-5 días a la semana' },
      intenso: { title: 'Intenso', hint: 'Entrenas fuerte 6-7 días a la semana' },
      muy_intenso: { title: 'Muy intenso', hint: 'Trabajo físico o doble sesión diaria' },
    } as Record<ActivityLevel, Titled>,
    goal: { perder_grasa: 'Perder grasa', mantener: 'Mantener', ganar_musculo: 'Ganar músculo' } as Record<Goal, string>,
    experience: {
      principiante: { title: 'Principiante', hint: 'Empiezo ahora o llevo mucho tiempo sin entrenar' },
      intermedio: { title: 'Intermedio', hint: 'Entreno desde hace meses y conozco los ejercicios' },
      avanzado: { title: 'Avanzado', hint: 'Años entrenando en serio' },
    } as Record<ExperienceLevel, Titled>,
    place: {
      gimnasio: { title: 'En el gimnasio', hint: 'Con máquinas, barras y mancuernas' },
      casa_material: { title: 'En casa, con material', hint: 'Mancuernas, gomas, banco… tu entrenador te preguntará qué tienes' },
      casa_sin_material: { title: 'En casa, sin material', hint: 'Solo con el peso del cuerpo' },
    } as Record<TrainingPlace, Titled>,
  },
  {
    sex: { mujer: 'Woman', hombre: 'Man', no_indicado: 'Prefer not to say' },
    activity: {
      sedentario: { title: 'Sedentary', hint: 'Desk job and very little movement' },
      ligero: { title: 'Light', hint: 'You move or train 1–3 days a week' },
      moderado: { title: 'Moderate', hint: 'You train or move 3–5 days a week' },
      intenso: { title: 'Intense', hint: 'You train hard 6–7 days a week' },
      muy_intenso: { title: 'Very intense', hint: 'Physical job or two sessions a day' },
    },
    goal: { perder_grasa: 'Lose fat', mantener: 'Maintain', ganar_musculo: 'Build muscle' },
    experience: {
      principiante: { title: 'Beginner', hint: "I'm just starting or haven't trained in a long time" },
      intermedio: { title: 'Intermediate', hint: "I've trained for months and know the exercises" },
      avanzado: { title: 'Advanced', hint: 'Years of serious training' },
    },
    place: {
      gimnasio: { title: 'At the gym', hint: 'With machines, barbells and dumbbells' },
      casa_material: { title: 'At home, with equipment', hint: 'Dumbbells, bands, a bench… your coach will ask what you have' },
      casa_sin_material: { title: 'At home, no equipment', hint: 'Bodyweight only' },
    },
  },
);
