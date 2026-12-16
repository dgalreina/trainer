import { dayLabel, doneRoutineIds, type Routine, type WorkoutSession } from '@trainer/shared';
import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { FadeIn } from '@/components/fade-in';
import { appReady } from '@/lib/splash';
import { Button, ErrorText } from '@/components/form';
import { HoldButton } from '@/components/hold-button';
import { LiveDot } from '@/components/live-dot';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TrainingBadge } from '@/components/training-badge';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { startOfDay } from '@/lib/dates';
import { useCoach } from '@/lib/coach';
import { useExercises } from '@/lib/exercises';
import { useMe } from '@/lib/me';
import { useNewTraining } from '@/lib/new-training';
import { routineSummary } from '@/lib/routine-summary';
import { useSessionsVersion } from '@/lib/session-events';
import { useSettings } from '@/lib/settings';
import { getItem } from '@/lib/storage';
import { useTrainings } from '@/lib/trainings';
import { draftKey, parseDraft } from '@/lib/workout-draft';

/** Un entreno empezado hace más que esto se da por olvidado: no se entra solo en él. */
const RESUME_WITHIN_MS = 6 * 3_600_000;
/** Lo que se espera como mucho a tener todos los datos (ms). */
const MAX_WAIT_MS = 6000;

export function TodayScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { trainings, loading, error, refresh } = useTrainings();
  // Al entrar se vuelve a pedir al servidor: el entrenamiento pudo cambiar desde otro sitio.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  const newTraining = useNewTraining();
  const { activeTraining, settings, loaded, resetRoutines } = useSettings();
  const { profile } = useMe();
  const { usage, setOpen } = useCoach();
  const hasAi = (usage?.capTokens ?? 0) > 0;
  // Sin ningún entrenamiento: qué se le ofrece primero.
  const welcomePending = loaded && settings.onboardedAt === null && profile.name === null;

  // Rutinas con el entreno empezado y sin finalizar: viven como borrador en el dispositivo. Se vuelve a mirar cada
  // vez que se entra en la pestaña (también al volver atrás desde el entreno).
  const [inProgress, setInProgress] = useState<Set<string>>(new Set());
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const started = new Set<string>();
        for (const routine of activeTraining?.routines ?? []) {
          const draft = parseDraft(await getItem(draftKey(activeTraining!.id, routine.id)));
          if (draft && draft.startedAt !== null) started.add(routine.id);
        }
        if (!cancelled) setInProgress(started);
      })();
      return () => {
        cancelled = true;
      };
    }, [activeTraining]),
  );
  // Al llegar a «Hoy» (al abrir la app o desde otra pestaña) con un entreno en marcha, se entra directamente en él. Al
  // volver atrás desde el propio entreno no: si no, no se podría salir.
  const pathname = usePathname();
  const previous = useRef<string | null>(null);
  const [arrived, setArrived] = useState(0);
  const wanted = useRef(false);
  useEffect(() => {
    const from = previous.current;
    previous.current = pathname;
    if (pathname !== '/') {
      wanted.current = false;
    } else if (from !== '/' && !from?.startsWith('/entreno/')) {
      wanted.current = true;
      setArrived((n) => n + 1);
    }
  }, [pathname]);
  useEffect(() => {
    if (!wanted.current || !loaded || !activeTraining) return;
    let cancelled = false;
    (async () => {
      let latest: { routineId: string; startedAt: number } | null = null;
      for (const routine of activeTraining.routines) {
        const draft = parseDraft(await getItem(draftKey(activeTraining.id, routine.id)));
        const startedAt = draft?.startedAt ?? null;
        if (startedAt !== null && Date.now() - startedAt < RESUME_WITHIN_MS && (!latest || startedAt > latest.startedAt)) {
          latest = { routineId: routine.id, startedAt };
        }
      }
      if (cancelled || !wanted.current) return;
      wanted.current = false;
      if (latest) router.push({ pathname: '/entreno/[id]/[rid]', params: { id: activeTraining.id, rid: latest.routineId } });
    })();
    return () => {
      cancelled = true;
    };
  }, [arrived, loaded, activeTraining, router]);

  const [createError, setCreateError] = useState<string | null>(null);
  const { byId, error: exercisesError } = useExercises();

  // Rutinas hechas en el ciclo en curso (ver `doneRoutineIds`): salen de los entrenos terminados del entrenamiento actual.
  // Se vuelven a pedir cuando se guarda, edita o borra un entreno. Ojo: con `useEffect`, no `useFocusEffect`. Las pestañas
  // están todas montadas a la vez y pasar de una a otra no cuenta como «entrar»: un entreno borrado en el calendario
  // seguía saliendo aquí como hecho.
  const sessionsVersion = useSessionsVersion();
  const [done, setDone] = useState<Set<string>>(new Set());
  // De qué entrenamiento ya se sabe qué rutinas están hechas (o se ha intentado).
  const [doneKnownFor, setDoneKnownFor] = useState<string | null>(null);
  const resetAt = settings.routinesResetAt;
  // Todas las rutinas hechas: se avisa, pero los tics no se quitan solos.
  const allDone = !!activeTraining && activeTraining.routines.length > 0 && done.size === activeTraining.routines.length;
  useEffect(() => {
    if (!activeTraining || activeTraining.routines.length === 0) {
      setDone(new Set());
      return;
    }
    let cancelled = false;
    // Un entreno empezado antes del reinicio y terminado después también cuenta: se piden desde un día antes.
    const from = resetAt
      ? new Date(Date.parse(resetAt) - 24 * 3_600_000).toISOString()
      : startOfDay(activeTraining.startDate).toISOString();
    api
      .get<WorkoutSession[]>(`/sessions?limit=100&from=${encodeURIComponent(from)}`)
      .then((sessions) => {
        if (cancelled) return;
        const mine = sessions.filter((s) => s.trainingId === activeTraining.id);
        setDone(doneRoutineIds(activeTraining.routines.map((r) => r.id), mine, resetAt));
        setDoneKnownFor(activeTraining.id);
      })
      // Sin conexión se dejan las marcas que había: no se desmarca nada por un fallo de red.
      .catch(() => {
        if (!cancelled) setDoneKnownFor(activeTraining.id);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTraining, resetAt, sessionsVersion]);

  // La primera vez no se pinta nada hasta saberlo todo: si no, se veía «no tienes entrenamiento» y enseguida cambiaba,
  // y las rutinas saltaban de sitio según llegaban sus datos. Con la app ya pintada no se vuelve a tapar.
  const complete =
    loaded &&
    !(loading && trainings.length === 0) &&
    (!activeTraining ||
      activeTraining.routines.length === 0 ||
      (doneKnownFor === activeTraining.id && (byId.size > 0 || Boolean(exercisesError))));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (complete) setReady(true);
  }, [complete]);
  // Sin conexión no se espera para siempre.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  // La pantalla de arranque se quita cuando «Hoy» ya tiene todo lo que enseñar.
  useEffect(() => {
    if (ready) appReady();
  }, [ready]);

  const openWorkout = (trainingId: string, routineId: string) =>
    router.push({ pathname: '/entreno/[id]/[rid]', params: { id: trainingId, rid: routineId } });

  const newRoutine = (trainingId: string) =>
    router.push({
      pathname: '/entrenamiento/[id]',
      params: { id: trainingId },
    });

  // Con todas las rutinas hechas, el botón va arriba (es lo que toca); si no, abajo.
  const newWeekBlock = (
    <View style={styles.newWeek}>
      {allDone ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.newWeekText}>
          Ya has hecho todas las rutinas. ¿Quieres empezar una nueva semana?
        </ThemedText>
      ) : null}
      {/* Sin ventana: se mantiene pulsado y una barra se llena. Quita los tics de las rutinas; no se borra ningún entreno. */}
      <HoldButton
        title="Nueva semana"
        hint="Mantén pulsado para empezar"
        tone={allDone ? 'primary' : 'quiet'}
        disabled={done.size === 0}
        onConfirm={() => void resetRoutines().then(() => setDone(new Set()), () => {})}
      />
    </View>
  );

  return (
    <Screen
      title="¿Qué vas a entrenar hoy?"
      compactTitle
      action={
        ready && activeTraining ? (
          <TrainingBadge
            training={activeTraining}
            onPress={() =>
              router.push({ pathname: '/entrenamiento/[id]', params: { id: activeTraining.id } })
            }
          />
        ) : undefined
      }>
      <ErrorText message={error ?? createError} />

      {!ready ? (
        <ActivityIndicator color={theme.primary} style={styles.waiting} />
      ) : (
      <FadeIn>
      {!activeTraining ? (
        <Card tone="primarySoft" style={styles.empty}>
          <ThemedText type="smallBold">
            {trainings.length === 0 ? 'Aún no tienes entrenamiento' : 'No hay un entrenamiento actual'}
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            {trainings.length > 0
              ? 'Elige cuál estás haciendo ahora para verlo aquí.'
              : welcomePending
                ? 'Contesta unas preguntas rápidas para ajustar la app a ti.'
                : hasAi
                  ? 'Pídeselo a tu entrenador: te prepara uno a tu medida. También puedes empezar con una plantilla o crearlo a mano.'
                  : 'Empieza con una plantilla en «Entrenos» o crea el tuyo a mano.'}
          </ThemedText>
          {trainings.length === 0 && welcomePending ? (
            <Button title="Hacer la bienvenida" onPress={() => router.push('/bienvenida')} />
          ) : trainings.length === 0 && hasAi ? (
            <Button title="Hablar con mi entrenador" onPress={() => setOpen(true)} />
          ) : null}
          <Button
            variant={trainings.length === 0 && (welcomePending || hasAi) ? 'secondary' : 'primary'}
            title={trainings.length === 0 ? 'Crear un entrenamiento' : 'Elegir entrenamiento'}
            onPress={() =>
              trainings.length === 0
                ? newTraining().then(
                    () => setCreateError(null),
                    (err) => setCreateError(err instanceof Error ? err.message : 'No se ha podido crear'),
                  )
                : router.navigate('/entrenamientos')
            }
          />
        </Card>
      ) : (
        <>
          {activeTraining.routines.length === 0 ? (
            <Card style={styles.empty}>
              <ThemedText themeColor="textSecondary">
                Este entrenamiento aún no tiene rutinas. Añade una por cada día de entreno.
              </ThemedText>
              <Button
                title="Añadir rutina"
                onPress={() => newRoutine(activeTraining.id)}
              />
            </Card>
          ) : (
            <>
              {allDone ? newWeekBlock : null}
              {/* Arriba, las rutinas libres (sin «Día N»: no hay un orden fijo); abajo, las ya hechas esta semana, más tenues, y
                  numeradas «Día 1, 2, 3…» en el orden en que se entrenaron (sale de los entrenos guardados, como el calendario). */}
              {(() => {
                const byRoutineId = new Map(activeTraining.routines.map((r) => [r.id, r]));
                // En curso primero; el resto, en el orden del entrenamiento.
                const free = [
                  ...activeTraining.routines.filter((r) => inProgress.has(r.id)),
                  ...activeTraining.routines.filter((r) => !inProgress.has(r.id) && !done.has(r.id)),
                ];
                // `done` conserva el orden en que se hizo cada una por primera vez.
                const doneList = [...done].flatMap((id) => (byRoutineId.has(id) && !inProgress.has(id) ? [byRoutineId.get(id)!] : []));
                const card = (routine: Routine, dayNumber: number | null) => {
                  const summary = routineSummary(routine, byId);
                  const started = inProgress.has(routine.id);
                  // Sin nombre, se muestran los primeros ejercicios: no hay «Día N» al que agarrarse.
                  const title = routine.name || summary.preview || 'Rutina sin ejercicios';
                  return (
                    <Card
                      key={routine.id}
                      onPress={() => openWorkout(activeTraining.id, routine.id)}
                      style={[styles.routine, dayNumber !== null && styles.done]}>
                      {dayNumber !== null ? (
                        <ThemedText type="small" themeColor="primaryText">
                          {dayLabel(dayNumber)}
                        </ThemedText>
                      ) : null}
                      <ThemedText type="subtitle" style={routine.name ? styles.routineName : styles.routineNameLong} numberOfLines={2}>
                        {title}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {summary.counts}
                      </ThemedText>
                      {started ? (
                        <View style={styles.tag}>
                          <LiveDot />
                        </View>
                      ) : null}
                    </Card>
                  );
                };
                return (
                  <>
                    {free.length > 0 && doneList.length > 0 ? (
                      <ThemedText type="smallBold" themeColor="textSecondary">
                        Disponibles
                      </ThemedText>
                    ) : null}
                    {free.map((routine) => card(routine, null))}
                    {doneList.length > 0 ? (
                      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.groupTitle}>
                        Hechas esta semana
                      </ThemedText>
                    ) : null}
                    {doneList.map((routine, i) => card(routine, i))}
                  </>
                );
              })()}
              {!allDone ? newWeekBlock : null}
            </>
          )}
        </>
      )}
      </FadeIn>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  waiting: { marginTop: Spacing.five },
  empty: { gap: Spacing.three, padding: Spacing.four },
  routine: { gap: Spacing.one, paddingVertical: Spacing.four },
  // Arriba a la derecha de la tarjeta.
  tag: { position: 'absolute', top: Spacing.four, right: Spacing.three },
  // Una rutina ya hecha en este ciclo se ve más tenue; se puede volver a elegir.
  done: { opacity: 0.55 },
  newWeek: { gap: Spacing.two, marginTop: Spacing.two },
  newWeekText: { textAlign: 'center' },
  routineName: { fontSize: 26, lineHeight: 32 },
  // Una rutina sin nombre muestra sus primeros ejercicios: más pequeño para que quepa.
  routineNameLong: { fontSize: 20, lineHeight: 26 },
  groupTitle: { marginTop: Spacing.two },
});
