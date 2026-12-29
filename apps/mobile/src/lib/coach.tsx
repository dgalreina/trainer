import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type {
  CoachJob,
  CoachJobStarted,
  CoachProposal,
  CoachReviewJob,
  CoachReviewStarted,
  CoachStoredMessage,
  CoachUsage,
  CoachWelcomeStarted,
  TrainingChart,
} from '@trainer/shared';
import { replacesMealCard } from '@trainer/shared';

import { Platform } from 'react-native';

import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMe } from '@/lib/me';
import { notifySessionsChanged } from '@/lib/session-events';
import { resetSpeech } from '@/lib/speech';
import { tr, useT } from '@/i18n';

/** Lo que se adjunta a un mensaje: una foto (con su vista previa) o un PDF. */
export type CoachAttachment = { image: string; url: string } | { pdf: string; name: string };

export interface CoachMessage {
  id: string;
  role: 'user' | 'coach';
  text: string;
  /** La respuesta aún está en camino (`text` es lo que lleva escrito). */
  streaming?: boolean;
  /** Mientras está en camino: qué está consultando o preparando el entrenador. */
  activity?: string;
  /** El hueco de un entreno que se está revisando («Parar» no lo quita: no es una respuesta del chat). */
  review?: boolean;
  /** Un aviso (sin conexión, tope del mes...) en vez de una respuesta: no se manda a la IA como parte de la conversación. */
  error?: boolean;
  /** El entrenamiento que el entrenador propone en este mensaje (se enseña como tarjeta). */
  proposal?: CoachProposal;
  /** La gráfica de radar de un análisis de entrenamientos. */
  chart?: TrainingChart;
  /** La foto que mandó el usuario con este mensaje. */
  imageUrl?: string;
  /** Mandó un PDF (su nombre, o «PDF» si ya no se sabe). */
  pdf?: string;
  /** Respuestas cortas que propone el propio entrenador (solo se enseñan las del último mensaje). */
  replies?: string[];
}

/** Cada cuánto se pregunta al servidor si ya hay respuesta, y cuánto se espera como máximo (ms). */
const POLL_MS = 500;
/** Tras varias respuestas sin novedades (por ejemplo, mientras prepara una propuesta) se pregunta más despacio (ms). */
const POLL_IDLE_MS = 1200;
const POLL_IDLE_AFTER = 4;
const POLL_TIMEOUT_MS = 4 * 60 * 1000;
/** Cuántos fallos de red seguidos se aguantan al preguntar por un análisis. */
const POLL_MAX_FAILURES = 5;
/** Cuánto se aguanta sin conseguir ninguna respuesta del servidor antes de rendirse en el chat (ms). */
const POLL_OFFLINE_MS = 20 * 1000;
/** Tras cada fallo se espera un poco más antes de volver a preguntar, hasta este máximo (ms). */
const POLL_RETRY_MAX_MS = 3000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** El análisis de un entreno: cada cuánto se pregunta y cuánto se espera como máximo (ms). */
const REVIEW_POLL_MS = 2000;
const REVIEW_TIMEOUT_MS = 3 * 60 * 1000;
/** Lo que dice al momento, mientras revisa el entreno (texto fijo: sale sin esperar a la IA y no cuesta nada). */
const reviewWaitPhrases = () => {
  const t = tr().coach;
  return [t.greatWorkoutILl, t.workoutDoneLetMe, t.wellDoneILl];
};
const reviewFailed = () => tr().coach.iCouldnTReview;
/** Se ha dejado de esperar (sin cobertura, o tarda demasiado): puede que el análisis sí termine en el servidor. */
const reviewUnseen = () => tr().coach.iCouldnTGet;

/** Lo que dice el entrenador en el bocadillo cuando habla él primero. */
export interface CoachNudge {
  text: string;
  /** Aún está pensando: se enseña con puntos animados. */
  thinking?: boolean;
}


interface CoachValue {
  /** El chat está abierto. */
  open: boolean;
  /**
   * Abre o cierra. Al abrir, siempre sale el chat completo (con su cuadro de texto): quien pulsa el icono quiere hablar.
   * Solo con `{ greeting: true }` sale el saludo pequeño, que es para cuando el entrenador habla primero (por ejemplo,
   * tras un entreno): lo dispara un evento de la app, nunca el usuario.
   */
  setOpen: (open: boolean, options?: { greeting?: boolean }) => void;
  /** Con el bocadillo abierto: false = solo el saludo pequeño; true = el chat completo. */
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  /** La conversación (sin el saludo, que se calcula con el nombre del usuario). */
  messages: CoachMessage[];
  /** El saludo del entrenador: «Hola Diego, ¿en qué puedo ayudarte?». */
  greeting: string;
  /** Hay una respuesta en curso. */
  busy: boolean;
  /** El icono está «excitado»: se acaba de pulsar (unos segundos) o está pensando. */
  excited: boolean;
  /** Está pensando: contestando en el chat o revisando un entreno. El icono va mucho más deprisa. */
  thinking: boolean;
  /** Manda un mensaje; con un adjunto lleva una foto (JPEG en base64, ya reducido) o un PDF (base64). */
  send: (text: string, attachment?: CoachAttachment) => void;
  /** El entrenador se presenta a un usuario nuevo (el servidor solo lo hace la primera vez) y se abre el chat. */
  welcome: () => void;
  /** Cambia la propuesta de un mensaje (por ejemplo, al guardarla o descartarla). */
  updateProposal: (messageId: string, proposal: CoachProposal) => void;
  /** Corta la respuesta en curso. */
  stop: () => void;
  /** Borra toda la conversación (también en el servidor). */
  clearConversation: () => Promise<void>;
  /** Lo que ha gastado de IA este mes (null hasta que se pide). */
  usage: CoachUsage | null;
  /** Lo que dice el entrenador en el saludo pequeño cuando habla primero (null = el saludo de siempre). */
  nudge: CoachNudge | null;
  /**
   * El usuario acaba de guardar un entreno: el entrenador lo analiza en segundo plano y, al acabar, habla él primero
   * (saludo pequeño junto al icono). Sin IA en el plan o sin cuota no pasa nada, ni se muestra ningún error.
   */
  reviewSession: (sessionId: string) => void;
  refreshUsage: () => Promise<void>;
}

const CoachContext = createContext<CoachValue | null>(null);

/** Cuánto tiempo se queda excitado el icono tras pulsarlo (ms). */
const POKE_MS = 3000;

let nextId = 1;
const newId = () => `m${nextId++}`;

/**
 * El entrenador de IA: el chat (abierto o cerrado, con su conversación) y el hueco que pide la pantalla actual. Vive
 * en el layout raíz, así la conversación sigue al cambiar de pantalla. Por ahora responde en modo de prueba.
 */
export function CoachProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const { profile, refreshProfile, refreshWeights } = useMe();
  const [open, setOpenState] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const [usage, setUsage] = useState<CoachUsage | null>(null);
  const [nudge, setNudge] = useState<CoachNudge | null>(null);
  // Cuántos entrenos está revisando ahora mismo.
  const [reviewing, setReviewing] = useState(0);
  const openRef = useRef(false);
  const expandedRef = useRef(false);
  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);
  // Cambia al cerrar sesión: lo que estuviera esperando un análisis ya no enseña nada.
  const sessionRef = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const [poked, setPoked] = useState(false);
  const pokeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (pokeTimer.current) clearTimeout(pokeTimer.current);
  }, []);

  // Al cerrar la sesión no queda nada de la conversación (otra persona podría entrar después en este dispositivo).
  const { status } = useAuth();
  useEffect(() => {
    if (status === 'signedIn') return;
    abort.current?.abort();
    abort.current = null;
    sessionRef.current += 1;
    setMessages([]);
    setUsage(null);
    setNudge(null);
    setReviewing(0);
    resetSpeech();
    setOpenState(false);
    setExpanded(false);
    setBusy(false);
  }, [status]);

  // La conversación vive en el servidor: al entrar se recupera, así sigue ahí al reabrir la app o desde otro dispositivo.
  useEffect(() => {
    if (status !== 'signedIn') return;
    let cancelled = false;
    api
      .get<CoachStoredMessage[]>('/coach/messages')
      .then((stored) => {
        if (cancelled) return;
        // Si el usuario ya ha escrito algo mientras tanto, no se pisa lo que lleva en pantalla.
        setMessages((current) =>
          current.length > 0
            ? current
            : stored.map((m) => ({
                id: m.id,
                role: m.role === 'user' ? 'user' : 'coach',
                text: m.content,
                proposal: m.proposal,
                chart: m.chart,
                imageUrl: m.imageUrl,
                replies: m.replies,
                ...(m.pdf ? { pdf: 'PDF' } : {}),
              })),
        );
      })
      .catch(() => {});
    // Al volver a la app, por si el entrenador ha escrito por su cuenta (un aviso antes de entrenar): solo si no hay nada en marcha.
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || busyRef.current) return;
      api
        .get<CoachStoredMessage[]>('/coach/messages')
        .then((stored) => {
          if (cancelled || busyRef.current) return;
          setMessages((current) => {
            const known = new Set(current.map((m) => m.id));
            if (stored.every((m) => known.has(m.id))) return current;
            return stored.map((m) => ({ id: m.id, role: m.role === 'user' ? 'user' : 'coach', text: m.content, proposal: m.proposal, chart: m.chart, imageUrl: m.imageUrl, replies: m.replies, ...(m.pdf ? { pdf: 'PDF' } : {}) }));
          });
        })
        .catch(() => {});
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    };
  }, [status]);

  const refreshUsage = useCallback(async () => {
    try {
      setUsage(await api.get<CoachUsage>('/coach/usage'));
    } catch {
      // El uso es informativo: si falla, se queda lo que había.
    }
  }, []);
  useEffect(() => {
    if (status === 'signedIn') void refreshUsage();
  }, [status, refreshUsage]);

  const firstName = profile.name?.trim().split(/\s+/)[0] ?? null;
  const greeting = firstName ? t.coach.hiHowCanI(firstName) : t.coach.hiHowCanI2;

  const stop = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
    // La respuesta a medias desaparece al momento, sin esperar a la siguiente consulta.
    setMessages((prev) => prev.filter((m) => !m.streaming || m.review));
  }, []);

  const setOpen = useCallback(
    (value: boolean, options?: { greeting?: boolean }) => {
      // Cerrar el chat NO corta la respuesta en camino: el servidor la sigue trabajando y aquí se sigue esperando, así
      // aparece al volver a abrirlo. Solo el botón de parar la descarta.
      // Al abrirlo, el icono se excita unos segundos y luego se calma solo.
      if (value) {
        setPoked(true);
        if (pokeTimer.current) clearTimeout(pokeTimer.current);
        pokeTimer.current = setTimeout(() => setPoked(false), POKE_MS);
      }
      // Abierto por el usuario: el chat entero. El saludo pequeño solo cuando habla primero el entrenador.
      setExpanded(value && !options?.greeting);
      // El comentario del entrenador solo vive mientras está su saludo a la vista.
      if (!value || !options?.greeting) setNudge(null);
      openRef.current = value;
      setOpenState(value);
    },
    [],
  );

  // Sigue un mensaje que el servidor está contestando en segundo plano, hasta pintar la respuesta en `replyId`.
  const follow = useCallback(
    async (start: () => Promise<string>, replyId: string, controller: AbortController) => {
      let result: { text: string; error?: boolean; proposal?: CoachProposal; chart?: TrainingChart; replies?: string[] };
      try {
        // El chat es asíncrono: se envía el mensaje, el servidor lo trabaja en segundo plano y aquí se pregunta por él.
        const jobId = await start();
        const startedAt = Date.now();
        let job: CoachJob = { status: 'running' };
        let failures = 0;
        let unchanged = 0;
        let seen = '';
        let answeredAt = Date.now();
        while (job.status === 'running' && !controller.signal.aborted && Date.now() - startedAt < POLL_TIMEOUT_MS) {
          await sleep(
            failures > 0
              ? Math.min(POLL_RETRY_MAX_MS, POLL_MS * (failures + 1))
              : unchanged >= POLL_IDLE_AFTER
                ? POLL_IDLE_MS
                : POLL_MS,
          );
          if (controller.signal.aborted) break;
          try {
            job = await api.get<CoachJob>(`/coach/jobs/${jobId}`);
            failures = 0;
            answeredAt = Date.now();
            // Lo que lleva escrito, para ir enseñándolo.
            if (job.status === 'running' && !controller.signal.aborted) {
              const { partial = '', activity } = job;
              const now = `${partial.length} ${activity ?? ''}`;
              unchanged = now === seen ? unchanged + 1 : 0;
              seen = now;
              setMessages((prev) => {
                const current = prev.find((m) => m.id === replyId);
                // Sin novedades no se repinta la conversación.
                if (!current || (current.text === partial && current.activity === activity)) return prev;
                return prev.map((m) => (m.id === replyId ? { ...m, text: partial, activity } : m));
              });
            }
          } catch (e) {
            // Un fallo puntual de red no es el fin: el servidor sigue trabajando. Se rinde tras varios seguidos.
            failures += 1;
            if (Date.now() - answeredAt >= POLL_OFFLINE_MS) throw e;
          }
        }
        // Ha apuntado peso o pasos: se recargan el calendario y la última pesada.
        if (job.status === 'done' && job.changed) {
          notifySessionsChanged();
          void refreshWeights();
        }
        if (job.status === 'done') result = { text: job.reply ?? '', proposal: job.proposal, chart: job.chart, replies: job.replies };
        else if (job.status === 'error') result = { text: job.error?.message ?? t.coach.iCouldnTAnswer, error: true };
        else result = { text: t.coach.itSTakingLonger, error: true };
      } catch (e) {
        // El servidor ya manda el mensaje listo para enseñar («Has llegado al límite de este mes…»).
        result = {
          text: e instanceof ApiError ? e.message : t.coach.iCouldnTAnswer2,
          error: true,
        };
      }
      // Si se cerró el chat mientras tanto, la respuesta se descarta (la llamada ya se ha hecho y se ha cobrado).
      if (!controller.signal.aborted) {
        // Una tarjeta de comidas nueva sustituye a las pendientes que cubre (en el servidor ya no se pueden guardar).
        const next = result.proposal?.kind === 'meals' ? result.proposal.meals : null;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === replyId
              ? { ...m, text: result.text, error: result.error, proposal: result.proposal, chart: result.chart, replies: result.replies, activity: undefined, streaming: false }
              : next && m.proposal?.kind === 'meals' && m.proposal.status === 'pending' && replacesMealCard(next, m.proposal.meals)
                ? { ...m, proposal: { ...m.proposal, status: 'rejected' as const } }
                : m,
          ),
        );
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== replyId));
      }
      // Si se cortó antes (`stop`), ya está libre y quizá haya otra llamada en curso: no tocar nada.
      if (abort.current === controller) {
        abort.current = null;
        setBusy(false);
      }
      void refreshUsage();
      // Lo que le haya contado y él haya guardado (dónde entrena, su material…) se ve también en Ficha técnica.
      void refreshProfile();
    },
    [refreshUsage, refreshProfile, refreshWeights],
  );

  const send = useCallback(
    (raw: string, photo?: CoachAttachment) => {
      const text = raw.trim();
      if ((!text && !photo) || abort.current) return;
      const userMessage: CoachMessage = { id: newId(), role: 'user', text, ...(photo && 'url' in photo ? { imageUrl: photo.url } : {}), ...(photo && 'pdf' in photo ? { pdf: photo.name } : {}) };
      const reply: CoachMessage = { id: newId(), role: 'coach', text: '', streaming: true };
      setMessages((prev) => [...prev, userMessage, reply]);
      setBusy(true);
      const controller = new AbortController();
      abort.current = controller;
      void follow(async () => (await api.post<CoachJobStarted>('/coach/chat', { message: text, ...(photo && 'image' in photo ? { image: photo.image } : {}), ...(photo && 'pdf' in photo ? { pdf: photo.pdf } : {}) })).jobId, reply.id, controller);
    },
    [follow],
  );

  const welcome = useCallback(() => {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    void (async () => {
      let jobId: string | null = null;
      try {
        ({ jobId } = await api.post<CoachWelcomeStarted>('/coach/welcome', {}));
      } catch {
        // Sin conexión o sin cupo: se volverá a intentar la próxima vez que se abra la app.
      }
      if (!jobId || controller.signal.aborted) {
        if (abort.current === controller) {
          abort.current = null;
          setBusy(false);
        }
        return;
      }
      const reply: CoachMessage = { id: newId(), role: 'coach', text: '', streaming: true };
      setMessages((prev) => [...prev, reply]);
      setOpen(true);
      const id = jobId;
      await follow(async () => id, reply.id, controller);
    })();
  }, [follow, setOpen]);

  // El entrenador habla él primero: saludo pequeño junto al icono, sin quitarle el chat de las manos a quien ya está en él.
  const speak = useCallback(
    (next: CoachNudge) => {
      if (openRef.current && expandedRef.current) return;
      setNudge(next);
      setOpen(true, { greeting: true });
    },
    [setOpen],
  );

  const reviewSession = useCallback(
    (sessionId: string) => {
      const mine = sessionRef.current;
      void (async () => {
        let reviewId: string;
        try {
          // El servidor contesta enseguida y analiza en segundo plano. Plan sin IA, sin cuota o sin conexión: el entreno
          // ya está guardado y no se dice nada (todavía no se ha prometido ningún análisis).
          ({ reviewId } = await api.post<CoachReviewStarted>('/coach/reviews', { sessionId }));
        } catch {
          return;
        }
        if (sessionRef.current !== mine) return;
        // Mientras analiza: lo dice al momento, el icono se pone a pensar y en el chat queda el hueco de la respuesta.
        const pendingId = newId();
        setReviewing((n) => n + 1);
        setMessages((prev) => [
          ...prev,
          { id: pendingId, role: 'coach', text: '', streaming: true, review: true, activity: t.coach.reviewingYourWorkout },
        ]);
        speak({ text: reviewWaitPhrases()[Math.floor(Math.random() * reviewWaitPhrases().length)], thinking: true });

        let result: string | null = null;
        let replies: string[] | undefined;
        let failed = false;
        const startedAt = Date.now();
        let answeredAt = startedAt;
        let last = false;
        while (!last) {
          await sleep(REVIEW_POLL_MS);
          if (sessionRef.current !== mine) return;
          // Agotado el tiempo (por ejemplo, el móvil bloqueado un buen rato) se pregunta una última vez.
          last = Date.now() - startedAt >= REVIEW_TIMEOUT_MS;
          try {
            const job = await api.get<CoachReviewJob>(`/coach/reviews/${reviewId}`);
            answeredAt = Date.now();
            if (job.status === 'error') {
              failed = true;
              break;
            }
            if (job.status === 'done') {
              result = job.message ?? null;
              replies = job.replies;
              failed = result === null;
              break;
            }
          } catch {
            // Un corte no es un fallo del análisis: se aguanta un rato sin respuesta del servidor.
            if (Date.now() - answeredAt >= POLL_OFFLINE_MS) break;
          }
        }
        if (sessionRef.current !== mine) return;
        setReviewing((n) => Math.max(0, n - 1));
        const outcome = result ?? (failed ? reviewFailed() : reviewUnseen());
        // La respuesta va al final de la conversación (en el servidor también queda ahí).
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== pendingId),
          { id: newId(), role: 'coach', text: outcome, error: result === null, replies },
        ]);
        speak({ text: outcome });
        void refreshUsage();
      })();
    },
    [speak, refreshUsage],
  );

  const updateProposal = useCallback((messageId: string, proposal: CoachProposal) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, proposal } : m)));
  }, []);

  const clearConversation = useCallback(async () => {
    stop();
    await api.delete('/coach/messages');
    // Los análisis en marcha se han borrado con ella: se deja de esperarlos.
    sessionRef.current += 1;
    setReviewing(0);
    setNudge(null);
    setMessages([]);
    setOpen(false);
  }, [stop, setOpen]);

  const value = useMemo<CoachValue>(
    () => ({
      open,
      setOpen,
      expanded,
      setExpanded,
      messages,
      greeting,
      busy,
      excited: busy || reviewing > 0 || poked,
      thinking: busy || reviewing > 0,
      send,
      welcome,
      updateProposal,
      stop,
      clearConversation,
      usage,
      nudge,
      reviewSession,
      refreshUsage,
    }),
    [open, setOpen, expanded, messages, greeting, busy, reviewing, poked, send, welcome, updateProposal, stop, clearConversation, usage, nudge, reviewSession, refreshUsage],
  );
  return <CoachContext.Provider value={value}>{children}</CoachContext.Provider>;
}

export function useCoach(): CoachValue {
  const value = useContext(CoachContext);
  if (!value) throw new Error('useCoach debe usarse dentro de CoachProvider');
  return value;
}
