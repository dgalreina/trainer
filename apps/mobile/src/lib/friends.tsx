import type { FriendsOverview, PushContentMode } from '@trainer/shared';
import { usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface FriendsValue {
  /** Null mientras no se haya cargado. */
  overview: FriendsOverview | null;
  error: boolean;
  reload: () => Promise<void>;
  setUsername: (username: string) => Promise<void>;
  /** Las confirmaciones de lectura (los dos ticks de color): enviarlas y verlas. */
  setReceipts: (enabled: boolean) => Promise<void>;
  /** Qué dicen los avisos de mensajes nuevos: con texto, solo quién, o nada. */
  setPushContent: (mode: PushContentMode) => Promise<void>;
  /** Pide amistad (o acepta, si ya la había pedido la otra persona). */
  add: (id: string) => Promise<void>;
  accept: (id: string) => Promise<void>;
  /** Eliminar amigo, cancelar la solicitud enviada o rechazar la recibida. */
  remove: (id: string) => Promise<void>;
  block: (id: string) => Promise<void>;
  unblock: (id: string) => Promise<void>;
  /** Silenciar (o no) los avisos de una conversación. */
  setMuted: (id: string, muted: boolean) => Promise<void>;
}

/** Cada cuánto se vuelve a mirar si hay algo nuevo (ms). */
const POLL_MS = 30_000;

const FriendsContext = createContext<FriendsValue | null>(null);

/** Los amigos del usuario, compartidos por la pestaña, la barra (el punto de aviso) y «Mi cuenta». */
export function FriendsProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const pathname = usePathname();
  const [overview, setOverview] = useState<FriendsOverview | null>(null);
  const [error, setError] = useState(false);

  // Cada petición lleva un número: una respuesta vieja (de antes de bloquear a alguien, o de la cuenta anterior) no
  // pisa lo último.
  const turn = useRef(0);
  // Con un cambio en camino no se vuelve a mirar: la respuesta de la consulta podría ser de antes y taparlo.
  const changing = useRef(0);
  const reload = useCallback(async () => {
    if (changing.current > 0) return;
    const mine = ++turn.current;
    try {
      const next = await api.get<FriendsOverview>('/friends');
      if (mine !== turn.current) return;
      setOverview(next);
      setError(false);
    } catch {
      if (mine === turn.current) setError(true);
    }
  }, []);

  // Se mira al entrar en la app, al volver a ella y cada vez que se abre Amigos: no hay avisos del servidor.
  const onFriends = pathname === '/amigos';
  useEffect(() => {
    if (status !== 'signedIn') {
      turn.current += 1;
      setOverview(null);
      setError(false);
      return;
    }
    void reload();
  }, [status, onFriends, reload]);
  // Mientras no haya avisos del sistema, se mira cada medio minuto: así el punto de un mensaje nuevo sale solo.
  useEffect(() => {
    if (status !== 'signedIn') return;
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) void reload();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [status, reload]);
  useEffect(() => {
    if (status !== 'signedIn') return;
    const subscription = AppState.addEventListener('change', (next) => next === 'active' && void reload());
    return () => subscription.remove();
  }, [status, reload]);

  const value = useMemo<FriendsValue>(() => {
    // Cada cambio devuelve cómo queda todo; si falla, se vuelve a mirar (quizá la otra persona hizo algo).
    const change = async (request: Promise<FriendsOverview>) => {
      const mine = ++turn.current;
      changing.current += 1;
      try {
        const next = await request;
        if (mine === turn.current) setOverview(next);
      } catch (e) {
        changing.current -= 1;
        await reload();
        changing.current += 1;
        throw e;
      } finally {
        changing.current -= 1;
      }
    };
    return {
      overview,
      error,
      reload,
      setUsername: (username) => change(api.put<FriendsOverview>('/friends/username', { username })),
      setReceipts: (enabled) => change(api.put<FriendsOverview>('/friends/receipts', { enabled })),
      setPushContent: (mode) => change(api.put<FriendsOverview>('/friends/push-content', { mode })),
      add: (id) => change(api.post<FriendsOverview>('/friends/requests', { id })),
      accept: (id) => change(api.post<FriendsOverview>(`/friends/${id}/accept`, {})),
      remove: (id) => change(api.delete<FriendsOverview>(`/friends/${id}`)),
      block: (id) => change(api.post<FriendsOverview>(`/friends/${id}/block`, {})),
      unblock: (id) => change(api.delete<FriendsOverview>(`/friends/${id}/block`)),
      setMuted: (id, muted) => change(api.put<FriendsOverview>(`/friends/${id}/mute`, { muted })),
    };
  }, [overview, error, reload]);

  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>;
}

export function useFriends(): FriendsValue {
  const ctx = useContext(FriendsContext);
  if (!ctx) throw new Error('useFriends debe usarse dentro de FriendsProvider');
  return ctx;
}
