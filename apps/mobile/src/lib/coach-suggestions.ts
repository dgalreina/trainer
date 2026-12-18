import { useEffect, useMemo, useState } from 'react';

import { useAllSessions } from '@/lib/all-sessions';
import type { CoachMessage } from '@/lib/coach';
import { useMe } from '@/lib/me';
import { useSettings } from '@/lib/settings';
import { getItem, setItem } from '@/lib/storage';
import { tr } from '@/i18n';

/**
 * Sugerencias de conversación sobre el cuadro de texto del entrenador: enseñan lo que se le puede pedir. Las elige el
 * código (sin IA) con lo que ya sabe la app, para que tengan sentido en ese momento: sin entrenamiento actual sugiere
 * hacer uno; si el entrenador acaba de hacerlo, ya hay uno actual y deja de sugerirlo.
 */

const MAX_SHOWN = 1;
/** Una sugerencia que se ha usado no vuelve a salir en estos días. */
const USED_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const STORE_KEY = 'trainer.coach.suggestions-used';

interface Facts {
  hasTraining: boolean;
  hasDiet: boolean;
  /** Entrenos terminados en las últimas 4 semanas. */
  recentSessions: number;
  /** Días desde la última pesada (`null` = ninguna). */
  daysSinceWeight: number | null;
}

/** En orden de importancia: se enseñan las primeras que tocan. */
const RULES: { text: string; when: (f: Facts) => boolean }[] = [
  { get text() {
    return tr().coachSuggestions.makeMeAWorkout;
  }, when: (f) => !f.hasTraining },
  { get text() {
    return tr().coachSuggestions.makeMeADiet;
  }, when: (f) => !f.hasDiet },
  { get text() {
    return tr().coachSuggestions.howAmIProgressing;
  }, when: (f) => f.recentSessions >= 2 },
  { get text() {
    return tr().coachSuggestions.howAmIEating;
  }, when: (f) => f.hasDiet },
  { get text() {
    return tr().coachSuggestions.todayIWeigh;
  }, when: (f) => f.daysSinceWeight === null || f.daysSinceWeight >= 7 },
  { get text() {
    return tr().coachSuggestions.whatCanIImprove;
  }, when: (f) => f.recentSessions >= 1 },
];

/**
 * Las sugerencias de ahora. Vacío si no toca enseñar ninguna: el entrenador está escribiendo, el último mensaje no es
 * suyo, o hay una propuesta esperando respuesta (su tarjeta ya lleva sus botones).
 */
export function useCoachSuggestions(messages: CoachMessage[], busy: boolean) {
  const { settings, loaded } = useSettings();
  const { latestWeight } = useMe();
  const { sessions, want } = useAllSessions();
  const [used, setUsed] = useState<Record<string, number>>({});

  useEffect(() => {
    want();
    void getItem(STORE_KEY).then((raw) => {
      try {
        if (raw) setUsed(JSON.parse(raw) as Record<string, number>);
      } catch {
        // Si está estropeado, se empieza de cero.
      }
    });
  }, [want]);

  const last = messages[messages.length - 1];
  const quiet = !busy && (!last || (last.role === 'coach' && !last.streaming && !last.review && last.proposal?.status !== 'pending'));

  // Si el entrenador ha propuesto respuestas a lo que acaba de decir, son esas (las del código solo son el respaldo).
  const fromCoach = quiet && last?.role === 'coach' && !last.error && last.replies && last.replies.length > 0 ? last.replies : null;

  const suggestions = useMemo(() => {
    if (fromCoach) return fromCoach.slice(0, MAX_SHOWN);
    if (!loaded || !quiet) return [];
    const now = Date.now();
    const facts: Facts = {
      hasTraining: Boolean(settings.activeTrainingId),
      hasDiet: Boolean(settings.activeDietId),
      recentSessions: sessions.filter((s) => now - new Date(s.date).getTime() < 28 * DAY_MS).length,
      daysSinceWeight: latestWeight ? Math.floor((now - new Date(latestWeight.date).getTime()) / DAY_MS) : null,
    };
    return RULES.filter((r) => r.when(facts) && !(now - (used[r.text] ?? 0) < USED_DAYS * DAY_MS))
      .slice(0, MAX_SHOWN)
      .map((r) => r.text);
  }, [fromCoach, loaded, quiet, settings.activeTrainingId, settings.activeDietId, sessions, latestWeight, used]);

  /** Se ha usado una: no vuelve a salir en unos días. */
  function markUsed(text: string) {
    const next = { ...used, [text]: Date.now() };
    setUsed(next);
    void setItem(STORE_KEY, JSON.stringify(next));
  }

  return { suggestions, markUsed, fromCoach: fromCoach !== null };
}
