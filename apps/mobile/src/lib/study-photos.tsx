import type { StudyOverview, StudyPhoto } from '@trainer/shared';
import { useEffect, useState } from 'react';

import { api } from '@/lib/api';
import { useCoachPlan } from '@/lib/coach-plan';
import { useStudyVersion } from '@/lib/study-events';

/**
 * Las fotos del Estudio, solo para el calendario y solo si hay un plan (sin plan no hay controles que ilustrar). Se vuelven a
 * pedir cuando se sube o borra una. Los enlaces caducan: se recargan también al volver a la app.
 */
export function usePlanStudyPhotos(): StudyPhoto[] {
  const { plan } = useCoachPlan();
  const version = useStudyVersion();
  const [photos, setPhotos] = useState<StudyPhoto[]>([]);

  useEffect(() => {
    if (!plan) {
      setPhotos([]);
      return;
    }
    let cancelled = false;
    const load = () => {
      api
        .get<StudyOverview>('/me/study')
        .then((overview) => !cancelled && setPhotos(overview.photos))
        .catch(() => undefined);
    };
    load();
    const onVisible = () => document.visibilityState === 'visible' && load();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    };
  }, [plan, version]);

  return photos;
}
