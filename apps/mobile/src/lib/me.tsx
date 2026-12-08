import {
  EMPTY_PROFILE,
  type CreateWeightEntry,
  type Profile,
  type UpdateProfile,
  type UpdateWeightEntry,
  type WeightEntry,
} from '@trainer/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface MeValue {
  profile: Profile;
  loading: boolean;
  /** No se pudo cargar el perfil o el último peso. */
  error: boolean;
  /** Guarda solo lo que se pasa; `null` borra un dato. Devuelve el perfil completo. */
  saveProfile: (changes: UpdateProfile) => Promise<Profile>;
  /** Vuelve a pedir el perfil (el entrenador puede haber guardado cosas en él). */
  refreshProfile: () => Promise<void>;
  /** La pesada más reciente, o null si nunca se ha pesado. */
  latestWeight: WeightEntry | null;
  addWeight: (entry: CreateWeightEntry) => Promise<WeightEntry>;
  removeWeight: (id: string) => Promise<void>;
  /** Cambia la fecha/hora (o el peso) de una pesada ya guardada. */
  updateWeight: (id: string, changes: UpdateWeightEntry) => Promise<void>;
  /** Cambia cada vez que se añade o borra una pesada: el calendario lo usa para recargarse. */
  weightsVersion: number;
  /** Vuelve a pedir las pesadas (las ha apuntado el entrenador). */
  refreshWeights: () => Promise<void>;
  /** Las pesadas de las últimas semanas (null hasta que alguien las pide con `useRecentWeights`). */
  recentWeights: WeightEntry[] | null;
  wantRecentWeights: () => void;
}

/** Cuántos días atrás llegan las pesadas recientes. */
const RECENT_DAYS = 84;

const MeContext = createContext<MeValue | null>(null);

/** Los datos personales del usuario y su última pesada, compartidos por todas las pantallas. */
export function MeProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [latestWeight, setLatestWeight] = useState<WeightEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [weightsVersion, setWeightsVersion] = useState(0);

  const [recentWeights, setRecentWeights] = useState<WeightEntry[] | null>(null);
  const [wantsRecent, setWantsRecent] = useState(false);
  const wantRecentWeights = useCallback(() => setWantsRecent(true), []);

  useEffect(() => {
    if (status !== 'signedIn') {
      setWantsRecent(false);
      setRecentWeights(null);
      return;
    }
    if (!wantsRecent) return;
    let current = true;
    const from = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
    api
      .get<WeightEntry[]>(`/me/weights?from=${encodeURIComponent(from)}`)
      .then((list) => current && setRecentWeights(list))
      .catch(() => current && setRecentWeights((before) => before ?? []));
    return () => {
      current = false;
    };
  }, [status, wantsRecent, weightsVersion]);

  const loadLatest = useCallback(
    async () => setLatestWeight((await api.get<WeightEntry | null>('/me/weights/latest')) ?? null),
    [],
  );

  useEffect(() => {
    if (status !== 'signedIn') {
      setProfile(EMPTY_PROFILE);
      setLatestWeight(null);
      return;
    }
    setLoading(true);
    // `allSettled`: «cargando» solo termina cuando han acabado las dos peticiones. Con `Promise.all`,
    // si una fallaba se marcaba como cargado con la otra aún en vuelo y los formularios se rellenaban
    // con el perfil vacío. Si alguna falla, la app sigue funcionando con ese dato vacío.
    setError(false);
    Promise.allSettled([api.get<Profile>('/me/profile').then(setProfile), loadLatest()]).then((results) => {
      setError(results.some((r) => r.status === 'rejected'));
      setLoading(false);
    });
  }, [status, loadLatest]);

  const saveProfile = useCallback(async (changes: UpdateProfile) => {
    const saved = await api.put<Profile>('/me/profile', changes);
    setProfile(saved);
    return saved;
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const next = await api.get<Profile>('/me/profile');
      // Sin cambios se deja el mismo objeto: así no se pisa lo que haya a medio escribir en Ficha técnica.
      setProfile((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    } catch {
      // Se queda con el que había.
    }
  }, []);

  const addWeight = useCallback(
    async (entry: CreateWeightEntry) => {
      const saved = await api.post<WeightEntry>('/me/weights', entry);
      await loadLatest();
      setWeightsVersion((v) => v + 1);
      return saved;
    },
    [loadLatest],
  );

  const updateWeight = useCallback(
    async (id: string, changes: UpdateWeightEntry) => {
      await api.patch(`/me/weights/${id}`, changes);
      // Mover una pesada puede cambiar cuál es la última.
      await loadLatest();
      setWeightsVersion((v) => v + 1);
    },
    [loadLatest],
  );

  const removeWeight = useCallback(
    async (id: string) => {
      await api.delete(`/me/weights/${id}`);
      await loadLatest();
      setWeightsVersion((v) => v + 1);
    },
    [loadLatest],
  );

  const refreshWeights = useCallback(async () => {
    await loadLatest().catch(() => {});
    setWeightsVersion((v) => v + 1);
  }, [loadLatest]);

  const value = useMemo<MeValue>(
    () => ({ profile, loading, error, saveProfile, refreshProfile, latestWeight, addWeight, removeWeight, updateWeight, weightsVersion, refreshWeights, recentWeights, wantRecentWeights }),
    [profile, loading, error, saveProfile, refreshProfile, latestWeight, addWeight, removeWeight, updateWeight, weightsVersion, refreshWeights, recentWeights, wantRecentWeights],
  );

  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}

/** Las pesadas de las últimas semanas, pidiéndolas la primera vez que se usan. */
export function useRecentWeights(): WeightEntry[] | null {
  const { recentWeights, wantRecentWeights } = useMe();
  useEffect(() => wantRecentWeights(), [wantRecentWeights]);
  return recentWeights;
}

export function useMe(): MeValue {
  const ctx = useContext(MeContext);
  if (!ctx) throw new Error('useMe debe usarse dentro de MeProvider');
  return ctx;
}
