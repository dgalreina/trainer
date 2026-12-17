import { mayUseStudy } from '@trainer/shared';

import { todayISO } from '@/lib/dates';
import { useMe } from '@/lib/me';

/** Si en el plan se puede hablar de fotos del Estudio (a un menor, solo peso y marcas). */
export function usePlanPhotosAllowed(): boolean {
  return mayUseStudy(useMe().profile.birthDate, todayISO());
}
