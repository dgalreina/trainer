'use no memo';

import { MAX_TRAINING_WEEKS, trainingProgress } from '@trainer/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { DateField } from '@/components/date-field';
import { Button, ErrorText, Field, NumberInput } from '@/components/form';
import { HoldButton } from '@/components/hold-button';
import { Screen } from '@/components/screen';
import { ShareCard } from '@/components/share-card';
import { TrainingAnalysisSection } from '@/components/training-analysis';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayLabel } from '@/lib/routine-title';
import { formatDay, isValidISODate, todayISO } from '@/lib/dates';
import { useExercises } from '@/lib/exercises';
import { NEW_TRAINING_ID } from '@/lib/new-training';
import { routineSummary } from '@/lib/routine-summary';
import { useTrainings } from '@/lib/trainings';
import { tr, useT } from '@/i18n';

const DEFAULT_WEEKS = 8;

/** Entrenamiento: sus datos (nombre, inicio, semanas) y las rutinas que lleva dentro. */
export function TrainingEditorScreen() {
  const tt = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  // «nuevo»: el formulario está en blanco y el entrenamiento no existe hasta que se escribe un nombre.
  const isNew = id === NEW_TRAINING_ID;
  const router = useRouter();
  const theme = useTheme();
  const { trainings, loading, create, update, remove, addRoutine, removeRoutine } = useTrainings();
  const { byId } = useExercises();
  const [sharing, setSharing] = useState(false);

  const [createdId, setCreatedId] = useState<string | null>(null);
  const existing = trainings.find((t) => t.id === (isNew ? createdId : id));

  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [weeks, setWeeks] = useState(String(DEFAULT_WEEKS));
  const [cycle, setCycle] = useState('1');
  const [error, setError] = useState<string | null>(null);

  // El formulario se rellena una sola vez, cuando el entrenamiento está disponible.
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current || !existing) return;
    initialized.current = true;
    // Recién creado desde este formulario: los campos ya son los que ha escrito el usuario.
    if (isNew) return;
    setName(existing.name);
    setStartDate(existing.startDate);
    setWeeks(String(existing.durationWeeks));
    setCycle(String(existing.cycle ?? 1));
  }, [existing, isNew]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/entrenamientos'));
  const weeksNumber = Number.parseInt(weeks, 10);
  const cycleNumber = Number.parseInt(cycle, 10);
  const cycleValid = cycleNumber >= 1 && cycleNumber <= MAX_TRAINING_WEEKS + 1;
  const datesValid = isValidISODate(startDate) && weeksNumber >= 1 && weeksNumber <= MAX_TRAINING_WEEKS;
  const preview = datesValid
    ? trainingProgress({ startDate, durationWeeks: weeksNumber }, todayISO())
    : null;

  // El nombre es obligatorio: el entrenamiento nuevo se crea en cuanto lo tiene (y fechas válidas).
  const creating = useRef(false);
  useEffect(() => {
    if (!isNew || createdId || creating.current) return;
    if (!name.trim() || !datesValid) return;
    const timer = setTimeout(async () => {
      creating.current = true;
      try {
        const created = await create({ name: name.trim(), startDate, durationWeeks: weeksNumber });
        setCreatedId(created.id);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : tt.trainingEditor.couldnTCreateIt);
      } finally {
        creating.current = false;
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [isNew, createdId, name, startDate, weeksNumber, datesValid, create]);

  // Un entrenamiento que ya existe se guarda solo: al dejar de tocar un campo válido, se envía el cambio.
  useEffect(() => {
    if (!existing || !initialized.current) return;
    const trimmed = name.trim();
    if (!trimmed || !datesValid || !cycleValid) return;
    if (
      trimmed === existing.name &&
      startDate === existing.startDate &&
      weeksNumber === existing.durationWeeks &&
      cycleNumber === (existing.cycle ?? 1)
    ) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        await update(existing.id, { name: trimmed, startDate, durationWeeks: weeksNumber, cycle: cycleNumber });
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : tt.trainingEditor.couldnTSave);
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [existing, name, startDate, weeksNumber, cycleNumber, cycleValid, datesValid, update]);

  /** Crea la siguiente rutina (vacía y sin nombre: «Día N» es su posición) y entra directamente en ella para ponerle nombre y ejercicios. */
  async function onAddRoutine() {
    if (!existing) return;
    setError(null);
    try {
      const updated = await addRoutine(existing.id, { name: '' });
      const created = updated.routines[updated.routines.length - 1];
      if (created) {
        router.push({ pathname: '/entrenamiento/[id]/rutina/[rid]', params: { id: existing.id, rid: created.id } });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tt.trainingEditor.couldnTAddThe);
    }
  }

  /** Solo se borra desde aquí una rutina vacía; con ejercicios se borra desde dentro. */
  async function onRemoveEmptyRoutine(routineId: string) {
    if (!existing) return;
    setError(null);
    try {
      await removeRoutine(existing.id, routineId);
    } catch (err) {
      setError(err instanceof Error ? err.message : tt.trainingEditor.couldnTDeleteThe);
    }
  }

  async function onShare(shared: boolean) {
    if (!existing) return;
    setSharing(true);
    setError(null);
    try {
      await update(existing.id, { shared });
    } catch (err) {
      setError(err instanceof Error ? err.message : tt.trainingEditor.couldnTChangeIt);
    } finally {
      setSharing(false);
    }
  }

  async function onDelete() {
    if (!existing) return;
    // Sin ventana: el botón ya pide mantener pulsado (los entrenos ya registrados no se tocan).
    try {
      await remove(existing.id);
      goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : tt.trainingEditor.couldnTDeleteIt);
    }
  }

  if (!existing && !isNew) {
    return (
      <Screen title={tt.trainingEditor.trainingPlan} stacked onBack={goBack}>
        {loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : (
          <ThemedText themeColor="textSecondary">{tt.trainingEditor.thisTrainingPlanWasn}</ThemedText>
        )}
      </Screen>
    );
  }

  return (
    <Screen
      title={isNew ? tt.trainingEditor.newTrainingPlan : tt.trainingEditor.editTrainingPlan}
      subtitle={isNew ? undefined : existing?.name || undefined}
      stacked
      fade
      onBack={goBack}>
      <Field label={tt.trainingEditor.name} value={name} onChangeText={setName} placeholder={tt.trainingEditor.strengthCutting} />
      <DateField label={tt.trainingEditor.startDate} value={startDate} onChange={setStartDate} />
      <View style={styles.weeks}>
        <View style={styles.weeksText}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            {tt.trainingEditor.durationInWeeks}
          </ThemedText>
          {preview ? (
            <ThemedText type="small" themeColor="textSecondary">
              {tt.trainingEditor.endsOn(formatDay(preview.endDate))}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.stepper}>
          <StepButton label={tt.trainingEditor.fewerWeeks} glyph="−" disabled={!(weeksNumber > 1)} onPress={() => setWeeks(String(weeksNumber - 1))} />
          <NumberInput accessibilityLabel={tt.trainingEditor.weeksLong} compact value={weeks} onChangeText={setWeeks} />
          <StepButton
            label={tt.trainingEditor.moreWeeks}
            glyph="+"
            disabled={weeksNumber >= MAX_TRAINING_WEEKS}
            onPress={() => setWeeks(String((Number.isFinite(weeksNumber) ? weeksNumber : 0) + 1))}
          />
        </View>
      </View>

      {existing ? (
        <View style={styles.weeks}>
          <View style={styles.weeksText}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {tt.trainingEditor.currentCycle}
            </ThemedText>
          </View>
          <View style={styles.stepper}>
            <StepButton label={tt.trainingEditor.previousCycle} glyph="−" disabled={!(cycleNumber > 1)} onPress={() => setCycle(String(cycleNumber - 1))} />
            <NumberInput accessibilityLabel={tt.trainingEditor.currentCycle} compact value={cycle} onChangeText={setCycle} />
            <StepButton
              label={tt.trainingEditor.nextCycle}
              glyph="+"
              disabled={cycleNumber >= MAX_TRAINING_WEEKS + 1}
              onPress={() => setCycle(String((Number.isFinite(cycleNumber) ? cycleNumber : 0) + 1))}
            />
          </View>
        </View>
      ) : null}

      <ErrorText message={error} />

      {!existing && (
        <ThemedText themeColor="textSecondary">
          {tt.trainingEditor.typeANameTo}
        </ThemedText>
      )}

      {existing && (
        <>
          <View style={styles.sectionHeader}>
            <ThemedText type="smallBold">{tt.trainingEditor.routines}</ThemedText>
          </View>
          {existing.routines.length === 0 ? (
            <ThemedText themeColor="textSecondary">
              {tt.trainingEditor.itHasNoRoutines}
            </ThemedText>
          ) : (
            existing.routines.map((routine, index) => {
              const summary = routineSummary(routine, byId);
              return (
                <Card
                  key={routine.id}
                  onPress={() =>
                    router.push({
                      pathname: '/entrenamiento/[id]/rutina/[rid]',
                      params: { id: existing.id, rid: routine.id },
                    })
                  }
                  style={styles.routine}>
                  <View style={styles.routineRow}>
                    <View style={styles.routineText}>
                      <ThemedText type="small" themeColor="primaryText">
                        {dayLabel(index)}
                      </ThemedText>
                      <ThemedText type="smallBold">{routine.name || tt.trainingEditor.unnamed}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {summary.counts}
                      </ThemedText>
                      {summary.preview ? <ThemedText type="small">{summary.preview}</ThemedText> : null}
                    </View>
                    {routine.slots.length === 0 && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={tt.trainingEditor.delete(dayLabel(index))}
                        hitSlop={10}
                        onPress={() => onRemoveEmptyRoutine(routine.id)}>
                        <ThemedText type="small" style={{ color: theme.textSecondary }}>✕</ThemedText>
                      </Pressable>
                    )}
                  </View>
                </Card>
              );
            })
          )}
          {/* El «+» va debajo de la última rutina: crea la siguiente y entra en ella. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tt.trainingEditor.addRoutine}
            onPress={onAddRoutine}
            style={[styles.plus, styles.plusBottom, { backgroundColor: theme.primary }]}>
            <View style={[styles.plusBar, styles.plusH, { backgroundColor: theme.onPrimary }]} />
            <View style={[styles.plusBar, styles.plusV, { backgroundColor: theme.onPrimary }]} />
          </Pressable>
          <TrainingAnalysisSection training={existing} />
          <ShareCard
            shared={Boolean(existing.shared)}
            sharing={sharing}
            onToggle={(next) => void onShare(next)}
            seen={tr().trainingEditor.sharedSeen}
          />
          <HoldButton tone="danger" title={tt.trainingEditor.deleteTrainingPlan} hint={tt.trainingEditor.holdToDelete} onConfirm={() => void onDelete()} />
        </>
      )}
    </Screen>
  );
}

function StepButton({
  label,
  glyph,
  disabled,
  onPress,
}: {
  label: string;
  glyph: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.step, { backgroundColor: theme.backgroundSelected }, disabled && styles.stepDisabled]}>
      <ThemedText type="subtitle" style={styles.stepGlyph}>
        {glyph}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepDisabled: { opacity: 0.35 },
  stepGlyph: { fontSize: 24, lineHeight: 28 },
  weeks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  weeksText: { flex: 1 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.two },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  plusBottom: { alignSelf: 'center', width: 52, height: 52, borderRadius: 26 },
  plusBar: { position: 'absolute', borderRadius: 1 },
  plusH: { width: 18, height: 2.5 },
  plusV: { width: 2.5, height: 18 },
  routine: { gap: Spacing.one },
  routineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  routineText: { flex: 1 },
});
