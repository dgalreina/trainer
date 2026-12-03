import type { ActivityLevel, ExperienceLevel, Goal, Sex, TrainingPlace } from '@trainer/shared';

export const SEX_LABELS: Record<Sex, string> = {
  mujer: 'Mujer',
  hombre: 'Hombre',
  no_indicado: 'Prefiero no decirlo',
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { title: string; hint: string }> = {
  sedentario: { title: 'Sedentario', hint: 'Trabajo sentado y poco movimiento' },
  ligero: { title: 'Ligero', hint: 'Te mueves o entrenas 1-3 días a la semana' },
  moderado: { title: 'Moderado', hint: 'Entrenas o te mueves 3-5 días a la semana' },
  intenso: { title: 'Intenso', hint: 'Entrenas fuerte 6-7 días a la semana' },
  muy_intenso: { title: 'Muy intenso', hint: 'Trabajo físico o doble sesión diaria' },
};

export const GOAL_LABELS: Record<Goal, string> = {
  perder_grasa: 'Perder grasa',
  mantener: 'Mantener',
  ganar_musculo: 'Ganar músculo',
};

export const EXPERIENCE_LABELS: Record<ExperienceLevel, { title: string; hint: string }> = {
  principiante: { title: 'Principiante', hint: 'Empiezo ahora o llevo mucho tiempo sin entrenar' },
  intermedio: { title: 'Intermedio', hint: 'Entreno desde hace meses y conozco los ejercicios' },
  avanzado: { title: 'Avanzado', hint: 'Años entrenando en serio' },
};

export const PLACE_LABELS: Record<TrainingPlace, { title: string; hint: string }> = {
  gimnasio: { title: 'En el gimnasio', hint: 'Con máquinas, barras y mancuernas' },
  casa_material: { title: 'En casa, con material', hint: 'Mancuernas, gomas, banco… tu entrenador te preguntará qué tienes' },
  casa_sin_material: { title: 'En casa, sin material', hint: 'Solo con el peso del cuerpo' },
};
