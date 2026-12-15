import type { CoachPlan } from '@trainer/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface CoachPlanValue {
  /** El plan hasta una fecha (null = no tiene). */
  plan: CoachPlan | null;
  loaded: boolean;
  reload: () => Promise<void>;
  remove: () => Promise<void>;
}

const CoachPlanContext = createContext<CoachPlanValue | null>(null);

/** El plan hasta una fecha, pedido una sola vez y compartido (Yo > Ficha técnica, calendario, tarjeta del chat). */
export function CoachPlanProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [plan, setPlan] = useState<CoachPlan | null>(null);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      setPlan((await api.get<{ plan: CoachPlan | null }>('/coach/plan')).plan);
    } catch {
      // Sin red se queda lo que hubiera: el plan no es crítico.
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (status === 'signedIn') void reload();
    else {
      setPlan(null);
      setLoaded(false);
    }
  }, [status, reload]);

  const remove = useCallback(async () => {
    await api.delete('/coach/plan');
    setPlan(null);
  }, []);

  const value = useMemo(() => ({ plan, loaded, reload, remove }), [plan, loaded, reload, remove]);
  return <CoachPlanContext.Provider value={value}>{children}</CoachPlanContext.Provider>;
}

export function useCoachPlan(): CoachPlanValue {
  const ctx = useContext(CoachPlanContext);
  if (!ctx) throw new Error('useCoachPlan debe usarse dentro de <CoachPlanProvider>');
  return ctx;
}
