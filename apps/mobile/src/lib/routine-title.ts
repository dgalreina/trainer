import type { Routine } from '@trainer/shared';

import { tr } from '@/i18n';

/** «Día 1», «Día 2»…: el lugar de la rutina dentro de su entrenamiento (índice desde 0), en el idioma en uso. */
export const dayLabel = (index: number): string => tr().sharedLabels.routine.day(index + 1);

/** Cómo se llama una rutina en pantalla: su nombre, o su día si todavía no tiene. */
export function routineTitle(routines: Routine[], routineId: string): string {
  const index = routines.findIndex((r) => r.id === routineId);
  const routine = routines[index];
  return routine?.name || (index >= 0 ? dayLabel(index) : tr().sharedLabels.routine.fallback);
}
