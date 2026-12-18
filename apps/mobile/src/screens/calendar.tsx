'use no memo';

import { calculateTargets, dayEnergy, loggedMacros, planDaysBetween, planMarks, workoutExtraKcal, type PlanMark } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AddChoices } from '@/components/add-choices';
import { DayList, type DayListHandle, type DayMark, type DayModel, type DragPreview } from '@/components/day-timeline';
import { Button, ErrorText, LinkButton } from '@/components/form';
import { MealEditor, type MealDraft, type MealForm } from '@/components/meal-editor';
import { MealLogSection } from '@/components/meal-log-section';
import { MonthButton, MonthCalendar } from '@/components/month-calendar';
import { Screen } from '@/components/screen';
import { SessionSheet } from '@/components/session-sheet';
import { Sheet, SheetTitle } from '@/components/sheet';
import { ThemedText } from '@/components/themed-text';
import { StepsSheet } from '@/components/steps-sheet';
import { WeighInSheet } from '@/components/weigh-in-card';
import { COACH_COLUMN } from '@/components/coach/coach-layout';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { confirmAction } from '@/lib/confirm';
import { addDays, formatTime, isoOf, mondayOf, startOfDay, todayISO } from '@/lib/dates';
import { useEnergyInput } from '@/lib/energy-input';
import { useMe } from '@/lib/me';
import { useCoachPlan } from '@/lib/coach-plan';
import { usePlanPhotosAllowed } from '@/lib/plan-photos-allowed';
import { requestMeSection } from '@/lib/me-section';
import { usePlanStudyPhotos } from '@/lib/study-photos';
import { useSettings } from '@/lib/settings';
import { routineTitle } from '@/lib/routine-title';
import { useTrainings } from '@/lib/trainings';
import { useWeekEvents, type DayEvent } from '@/lib/week-events';
import { tr, useT } from '@/i18n';

/** Qué se está haciendo con una comida: la que se edita (o ninguna, si es nueva) y su formulario. */
interface MealEditing {
  target: DayEvent | null;
  form: MealForm;
}

/**
 * Vuelve a pintar la pantalla cada minuto y al volver a la app: así «hoy» cambia solo al pasar la medianoche
 * (iOS suspende las PWA en segundo plano, y entonces no hay temporizador).
 */
/** El texto de una marca del plan (inicio, cambio de fase, control o fin), en el idioma en uso. */
function markLabel(m: PlanMark, photos: boolean): string {
  const l = tr().sharedLabels.planMark;
  const check = photos ? l.checkPhotos : l.checkWeight;
  if (m.kind === 'inicio') return l.planStarts(m.phase);
  if (m.kind === 'fase') return m.control ? l.phaseStartsAndCheck(m.phase, check) : l.phaseStarts(m.phase);
  if (m.kind === 'control') return l.check(check);
  return l.planEnds;
}

function useMinuteTick(): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const timer = setInterval(bump, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && bump();
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}

/** Un valor que se actualiza 250 ms después del último cambio (la primera vez, al instante). */
function useSettled<T>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * Calendario en scroll continuo: los días uno debajo de otro (qué hice y a qué hora: entrenos, comidas y
 * pesadas), cada uno con su tarjeta «Día X» al empezar. Abajo, la tarjeta de calorías del día que se muestra.
 */
/** Días anteriores que se encadenan para saber con qué nivel de energía empieza un día. */
const CARRY_DAYS = 7;
/** Escala mínima de las gráficas (kcal): si no, un día con muy poco movimiento ampliaría el ruido. */
const MIN_CHART_SCALE = 800;

export function CalendarScreen() {
  const t = useT();
  useMinuteTick();
  const router = useRouter();
  const theme = useTheme();
  const list = useRef<DayListHandle>(null);
  const [monthOpen, setMonthOpen] = useState(false);
  const { profile, latestWeight } = useMe();
  const { settings, dietOn, activeTraining } = useSettings();
  const { plan } = useCoachPlan();
  const planPhotos = usePlanPhotosAllowed();
  const studyPhotos = usePlanStudyPhotos();
  // Del control al Estudio (Yo > Estudio).
  const openStudy = useCallback(() => {
    requestMeSection('estudio');
    router.navigate('/yo');
  }, [router]);
  const { trainings } = useTrainings();
  const today = todayISO();
  // El día que se está mostrando (el del centro de la pantalla): la tarjeta de abajo habla de él y de él
  // cuelga qué semanas se cargan.
  const [visibleDay, setVisibleDay] = useState(today);

  const {
    eventsOf,
    plannedOf,
    mealsOf,
    saveMeal,
    removeMeal,
    isLoaded,
    error: loadError,
    moveEvent,
    reload,
    // La ventana de semanas se mueve al terminar el scroll, no a cada lunes que se cruza: así volver a hoy
    // desde lejos no lanza cientos de peticiones.
  } = useWeekEvents(useSettled(mondayOf(visibleDay)));

  // El basal, el peso y lo que alimenta el cálculo de energía de un día (ver `useEnergyInput`).
  const { weightKg, energyInput } = useEnergyInput();

  /**
   * Energía de un día con el nivel que dejaron los anteriores: el nivel sigue de un día al siguiente, así que se encadenan
   * los días anteriores cargados (como mucho CARRY_DAYS; el nivel tiende a 0, lo de hace una semana ya no pesa).
   */
  const chainedEnergy = useCallback(
    (day: string, list: DayEvent[]) => {
      let startDay = day;
      for (let i = 0; i < CARRY_DAYS && isLoaded(addDays(startDay, -1)); i++) startDay = addDays(startDay, -1);
      let startLevel = 0;
      for (let d = startDay; d !== day; d = addDays(d, 1)) {
        const previous = dayEnergy({ ...energyInput(d, [...eventsOf(d), ...plannedOf(d)]), startLevel });
        startLevel = previous.level[previous.level.length - 1];
      }
      return dayEnergy({ ...energyInput(day, list), startLevel });
    },
    [isLoaded, eventsOf, plannedOf, energyInput],
  );

  // UNA escala para TODA la gráfica (todos los días, para que a medianoche no haya escalón): lo más grande que se dibuja
  // en los últimos 5 días hasta hoy (un día descontrolado solo afecta a esos 5). Si hoy queda fuera de lo cargado (se ha
  // ido lejos en el calendario), se conserva la última que se calculó.
  const lastScale = useRef(MIN_CHART_SCALE);
  const computedScale = useMemo(() => {
    const days = [0, 1, 2, 3, 4].map((i) => addDays(today, -i)).filter(isLoaded);
    if (days.length === 0) return null;
    return Math.max(MIN_CHART_SCALE, ...days.map((d) => chainedEnergy(d, [...eventsOf(d), ...plannedOf(d)]).peak));
  }, [today, isLoaded, chainedEnergy, eventsOf, plannedOf]);
  if (computedScale !== null) lastScale.current = computedScale;
  const scale = computedScale ?? lastScale.current;

  /** Todo lo de un día: sus tarjetas, sus gráficas y sus marcas. Se calcula día a día, solo para los que se pintan. */
  const modelOf = useCallback(
    (day: string, preview?: DragPreview): DayModel & { planned: DayEvent[]; logs: ReturnType<typeof mealsOf> } => {
      // Marcas discretas al principio del día: cuándo empieza una dieta (rige sin fin desde que se activa) o un
      // entrenamiento. Solo se guarda el día, no la hora, así que van al principio.
      const marks: DayMark[] = [];
      if (settings.dietSchedule.some((e) => e.from === day && e.dietId)) {
        const diet = dietOn(day);
        if (diet) marks.push({ label: t.calendar.theDietStarts(diet.name) });
      }
      for (const training of trainings) {
        if (training.startDate === day) marks.push({ label: t.calendar.theTrainingPlanStarts(training.name) });
      }
      // Los días señalados del plan hasta una fecha (inicio, cambio de fase, control de fotos y fin).
      if (plan) {
        for (const m of planMarks(plan, { photos: planPhotos })) {
          if (m.day !== day) continue;
          if (!planPhotos || (m.kind !== 'control' && !m.control)) {
            marks.push({ label: markLabel(m, planPhotos) });
            continue;
          }
          // El control: si ya hay fotos de esos días (±3), «Control» con las fotos muy pequeñas; si no, la invitación a subirlas.
          // Tocarlo lleva al Estudio.
          const near = studyPhotos.filter((p) => Math.abs(planDaysBetween(p.day, day)) <= 3);
          const done = m.kind === 'control' ? tr().calendar.checkIn : t.calendar.phaseStartsCheckIn(m.phase);
          marks.push({ label: near.length > 0 ? done : markLabel(m, planPhotos), photos: near, onPress: openStudy });
        }
      }
      // Fuera de lo cargado no se sabe qué hay: ni se dice que esté vacío ni se suma la dieta (podría haber
      // comidas editadas o quitadas ese día).
      if (!isLoaded(day)) return { events: [], planned: [], logs: [], energy: null, scale: null, marks, loaded: false };
      const planned = plannedOf(day);
      // El entreno terminado muestra lo que se estima que gasta (por encima del basal; es orientativo).
      const events = [...eventsOf(day), ...planned]
        .map((e) =>
          e.kind === 'workout' && !e.inProgress && weightKg && weightKg > 0
            ? {
                ...e,
                subtitle: `~${Math.round(workoutExtraKcal(weightKg, (e.end.getTime() - e.start.getTime()) / 60_000))} kcal`,
              }
            : e,
        )
        .sort((a, b) => a.start.getTime() - b.start.getTime());
      // Mientras se arrastra un círculo, las gráficas lo cuentan ya en su hora provisional (los eventos no se tocan):
      // en su día si sigue en él, quitado si se va a otro y añadido en el día al que llega.
      let counted = events;
      if (preview) {
        const length = preview.event.end.getTime() - preview.event.start.getTime();
        const moved = (e: DayEvent): DayEvent => ({ ...e, start: preview.start, end: new Date(preview.start.getTime() + length) });
        const here = isoOf(preview.start) === day;
        const has = events.some((e) => e.id === preview.id);
        if (has) counted = here ? events.map((e) => (e.id === preview.id ? moved(e) : e)) : events.filter((e) => e.id !== preview.id);
        else if (here) counted = [...events, moved(preview.event)];
      }
      const energy = chainedEnergy(day, counted);
      return { events, planned, logs: mealsOf(day), energy, scale, marks, loaded: true };
    },
    [eventsOf, plannedOf, mealsOf, isLoaded, chainedEnergy, scale, weightKg, settings.dietSchedule, dietOn, trainings, plan, planPhotos, studyPhotos, openStudy],
  );
  const visible = useMemo(() => modelOf(visibleDay), [modelOf, visibleDay]);

  // Tocar un hueco de un día abre «añadir»; de ahí sale la comida, la pesada o el entreno. Todo lo que se
  // hace desde ahí es de ese día (no tiene por qué ser el que se muestra en la tarjeta de abajo).
  const [actionDay, setActionDay] = useState(today);
  const [sessionOpen, setSessionOpen] = useState<{ id: string; title: string } | null>(null);
  const [slot, setSlot] = useState<Date | null>(null);
  const [choosingWorkout, setChoosingWorkout] = useState(false);
  const [meal, setMeal] = useState<MealEditing | null>(null);
  const [weighAt, setWeighAt] = useState<string | null>(null);
  /** La pesada que se edita (si se abrió desde un círculo); sin ella, la ventana crea una nueva. */
  const [weighEdit, setWeighEdit] = useState<{ id: string; kg: string } | null>(null);
  /** Los pasos del día que se abren: sin `id`, se crean unos nuevos a esa hora. */
  const [stepsAt, setStepsAt] = useState<{ time: string; id?: string; steps?: string } | null>(null);
  // Alto de la tarjeta de abajo: el «centro» de lo visible (el día que se muestra) queda por encima de ella.
  const [summaryHeight, setSummaryHeight] = useState(0);

  const onPressSlot = useCallback((time: Date) => {
    setActionDay(isoOf(time));
    setSlot(time);
  }, []);

  /** Tocar un círculo: la comida abre su editor, la pesada su ventana y el entreno en curso su pantalla. */
  const onPressEvent = useCallback(
    (event: DayEvent) => {
      if (event.kind === 'weight' && event.weightId) {
        setActionDay(isoOf(event.start));
        setWeighEdit({ id: event.weightId, kg: String(event.weightKg ?? '') });
        setWeighAt(formatTime(event.start));
        return;
      }
      if (event.kind === 'steps' && event.stepsId) {
        setActionDay(isoOf(event.start));
        setStepsAt({ time: formatTime(event.start), id: event.stepsId, steps: String(event.steps ?? '') });
        return;
      }
      if (event.kind === 'workout') {
        if (event.inProgress && event.draftOf) {
          router.push({
            pathname: '/entreno/[id]/[rid]',
            params: { id: event.draftOf.trainingId, rid: event.draftOf.routineId },
          });
        } else if (event.sessionId) {
          // Un entreno terminado se abre para corregirlo o borrarlo.
          setSessionOpen({ id: event.sessionId, title: event.title });
        }
        return;
      }
      // Comida: se abre su editor con lo que tiene (la de la dieta, con lo de la dieta).
      const items = event.plan
        ? event.plan.meal.items
        : (event.log?.items ?? []).map(({ foodId, grams }) => ({ foodId, grams }));
      setActionDay(isoOf(event.start));
      setMeal({ target: event, form: { name: event.title, time: formatTime(event.start), items } });
    },
    [router],
  );

  async function onSaveMeal(draft: MealDraft) {
    await saveMeal(meal?.target ?? null, draft);
    setMeal(null);
  }

  async function onDeleteMeal() {
    const target = meal?.target;
    if (!target) return;
    const fromDiet = Boolean(target.plan ?? target.log?.dietMealId);
    const ok = await confirmAction(
      t.calendar.deleteMeal,
      fromDiet
        ? t.calendar.willBeRemovedFrom(target.title)
        : t.calendar.atWillBeDeleted(target.title, formatTime(target.start)),
      t.calendar.delete,
    );
    if (!ok) return;
    await removeMeal(target);
    setMeal(null);
  }

  function closeSlot() {
    setSlot(null);
    setChoosingWorkout(false);
  }

  function startWorkout(trainingId: string, routineId: string) {
    const at = slot?.getTime();
    closeSlot();
    router.push({
      pathname: '/entreno/[id]/[rid]',
      params: { id: trainingId, rid: routineId, ...(at ? { at: String(at) } : {}) },
    });
  }

  return (
    <Screen fullBleed noWaves>
      {(topInset) => (
        <>
          <DayList
            ref={list}
            today={today}
            modelOf={modelOf}
            topInset={topInset}
            bottomInset={summaryHeight}
            onVisibleDay={setVisibleDay}
            onPressEvent={onPressEvent}
            onMoveEvent={moveEvent}
            onPressSlot={onPressSlot}
          />

          {/* Un fallo al cargar o borrar, justo bajo la barra de pestañas. */}
          {loadError ? (
            <View pointerEvents="none" style={[styles.error, { top: topInset }]}>
              <ErrorText message={loadError} />
            </View>
          ) : null}

          {/* El mes entero, desde un icono discreto en la esquina. */}
          <View style={[styles.month, { top: topInset + Spacing.one }]}>
            <MonthButton onPress={() => setMonthOpen(true)} />
          </View>
          {monthOpen ? (
            <MonthCalendar
              day={visibleDay}
              today={today}
              onClose={() => setMonthOpen(false)}
              onSelect={(day) => {
                setMonthOpen(false);
                list.current?.scrollToDay(day, false);
              }}
            />
          ) : null}

          {/* Solo cuando hoy no está a la vista: un botón discreto para volver, con la flecha hacia donde está. */}
          {visibleDay !== today ? (
            <View pointerEvents="box-none" style={[styles.todayWrap, { bottom: summaryHeight + Spacing.two }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.calendar.goToToday}
                onPress={() => list.current?.scrollToDay(today)}
                style={[styles.today, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected }]}>
                <ThemedText type="smallBold" themeColor="primaryText">
                  {t.calendar.today}
                </ThemedText>
                {/* La flecha, hacia donde está hoy. */}
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path
                    d={visibleDay > today ? 'M12 20V5M5.5 11.5L12 5l6.5 6.5' : 'M12 4v15M5.5 12.5L12 19l6.5-6.5'}
                    stroke={theme.primaryText}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </Pressable>
            </View>
          ) : null}

          {/* El resumen flota sobre los días y habla del que se muestra. Solo la tarjeta capta toques. */}
          <View pointerEvents="box-none" style={styles.floating} onLayout={(e) => setSummaryHeight(e.nativeEvent.layout.height)}>
            <MealLogSection
              day={visibleDay}
              logs={visible.logs}
              planned={visible.planned}
              energy={visible.energy}
              ready={visible.loaded}
            />
          </View>

          {/* Añadir algo a la hora tocada. */}
          <Sheet visible={slot !== null} onClose={closeSlot}>
            {slot && !choosingWorkout && (
              <>
                <SheetTitle title={t.calendar.addAt(formatTime(slot))} onClose={closeSlot} />
                <AddChoices
                  // Un registro de pasos por día: si ese día ya tiene, se edita desde su círculo.
                  disabled={eventsOf(isoOf(slot)).some((e) => e.kind === 'steps') ? ['steps'] : []}
                  onChoose={(choice) => {
                    if (choice === 'workout') return setChoosingWorkout(true);
                    if (choice === 'meal') setMeal({ target: null, form: { name: '', time: formatTime(slot), items: [] } });
                    if (choice === 'weight') {
                      setWeighEdit(null);
                      setWeighAt(formatTime(slot));
                    }
                    if (choice === 'steps') setStepsAt({ time: formatTime(slot) });
                    closeSlot();
                  }}
                />
              </>
            )}
            {slot && choosingWorkout && (
              <>
                <SheetTitle title={t.calendar.whatAreYouTraining(formatTime(slot))} onClose={closeSlot} />
                {activeTraining && activeTraining.routines.length > 0 ? (
                  activeTraining.routines.map((routine) => (
                    <Button
                      key={routine.id}
                      variant="secondary"
                      title={routineTitle(activeTraining.routines, routine.id)}
                      onPress={() => startWorkout(activeTraining.id, routine.id)}
                    />
                  ))
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    {t.calendar.youDonTHave}
                  </ThemedText>
                )}
                <LinkButton centered title={t.calendar.back} onPress={() => setChoosingWorkout(false)} />
              </>
            )}
          </Sheet>

          <MealEditor
            visible={meal !== null}
            day={actionDay}
            initial={meal?.form ?? { name: '', time: '12:00', items: [] }}
            diet={dietOn(actionDay)}
            canDelete={meal?.target != null}
            onSave={onSaveMeal}
            onDelete={onDeleteMeal}
            onClose={() => setMeal(null)}
          />

          <SessionSheet
            sessionId={sessionOpen?.id ?? null}
            title={sessionOpen?.title ?? ''}
            onClose={() => setSessionOpen(null)}
          />

          <StepsSheet
            visible={stepsAt !== null}
            day={actionDay}
            time={stepsAt?.time ?? '20:00'}
            stepsId={stepsAt?.id}
            steps={stepsAt?.steps}
            onSaved={reload}
            onClose={() => setStepsAt(null)}
          />

          <WeighInSheet
            visible={weighAt !== null}
            day={actionDay}
            time={weighAt ?? '08:00'}
            weightId={weighEdit?.id}
            kg={weighEdit?.kg}
            onClose={() => setWeighAt(null)}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // La tarjeta deja libre, a la derecha, la columna del icono del entrenador.
  floating: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingLeft: Spacing.four, paddingRight: COACH_COLUMN, paddingBottom: Spacing.four },
  error: { position: 'absolute', left: 0, right: 0, paddingHorizontal: Spacing.four },
  month: { position: 'absolute', right: Spacing.three },
  todayWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'flex-end', paddingHorizontal: Spacing.four },
  today: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: Radius.pill,
    borderWidth: 1,
    ...({ boxShadow: '0 2px 10px rgba(0, 0, 0, 0.12)' } as object),
  },
});
