import type { WorkoutSession } from '@trainer/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useSessionsVersion } from '@/lib/session-events';
import { useT } from '@/i18n';

const PAGE = 100;
/** Tope de páginas (1000 entrenos): más de lo que cabe en años de gimnasio, y evita un bucle si algo falla. */
const MAX_PAGES = 10;

interface AllSessionsValue {
  sessions: WorkoutSession[];
  loading: boolean;
  error: string | null;
  /** Alguien necesita los entrenos: hasta entonces no se piden. */
  want: () => void;
}

const AllSessionsContext = createContext<AllSessionsValue | null>(null);

/** Todos los entrenos terminados, del más reciente al más antiguo, compartidos entre pantallas. Se recarga al guardar uno. */
export function AllSessionsProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const { status } = useAuth();
  const version = useSessionsVersion();
  const [wanted, setWanted] = useState(false);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Cada carga lleva un número: la respuesta de una vieja no pisa a la nueva.
  const request = useRef(0);

  const load = useCallback(async () => {
    const mine = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const all: WorkoutSession[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const before = all.length > 0 ? `&to=${encodeURIComponent(all[all.length - 1].date)}` : '';
        const chunk = await api.get<WorkoutSession[]>(`/sessions?limit=${PAGE}${before}`);
        if (mine !== request.current) return;
        all.push(...chunk);
        if (chunk.length < PAGE) break;
      }
      setSessions(all);
    } catch (err) {
      if (mine !== request.current) return;
      setError(err instanceof Error ? err.message : t.allSessions.couldnTLoadThe);
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'signedIn') return;
    // Al cerrar sesión no queda nada de la cuenta anterior.
    request.current++;
    setWanted(false);
    setSessions([]);
    setLoading(true);
  }, [status]);

  useEffect(() => {
    if (wanted && status === 'signedIn') load();
  }, [wanted, status, load, version]);

  const want = useCallback(() => setWanted(true), []);
  const value = useMemo(() => ({ sessions, loading, error, want }), [sessions, loading, error, want]);
  return <AllSessionsContext.Provider value={value}>{children}</AllSessionsContext.Provider>;
}

export function useAllSessions() {
  const ctx = useContext(AllSessionsContext);
  if (!ctx) throw new Error('useAllSessions debe usarse dentro de AllSessionsProvider');
  const { want } = ctx;
  useEffect(() => want(), [want]);
  return ctx;
}
