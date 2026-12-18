import type { Training, TrainingProgress } from '@trainer/shared';

import { formatDay } from '@/lib/dates';
import { tr } from '@/i18n';

/** "Semana 2 de 8", "Empieza el 10 nov" o "Terminado el 28 dic". */
export function progressLabel(training: Training, progress: TrainingProgress): string {
  if (progress.status === 'upcoming') return tr().trainingProgress.startsOn(formatDay(training.startDate));
  if (progress.status === 'finished') return tr().trainingProgress.endedOn(formatDay(progress.endDate));
  return tr().trainingProgress.weekOf(progress.week, progress.totalWeeks);
}

/** Versión corta para espacios pequeños (el círculo de Hoy). */
export function progressShort(training: Training, progress: TrainingProgress): string {
  if (progress.status === 'upcoming') return tr().trainingProgress.startsShort(formatDay(training.startDate));
  if (progress.status === 'finished') return tr().trainingProgress.finishedShort;
  return tr().trainingProgress.weekShort(progress.week, progress.totalWeeks);
}
