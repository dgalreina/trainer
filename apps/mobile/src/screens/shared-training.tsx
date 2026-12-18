import { TECHNIQUE_LABELS, type SharedTrainingView, type Training } from '@trainer/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError, api } from '@/lib/api';
import { CATEGORY_LABELS } from '@/lib/categories';
import { todayISO } from '@/lib/dates';
import { useTrainings } from '@/lib/trainings';
import type { ExerciseCategory } from '@trainer/shared';
import { tr, useT } from '@/i18n';

/** «10-8-8» o «3 series» si no hay repeticiones anotadas. */
function repsText(sets: { reps?: number }[]): string {
  const reps = sets.map((s) => s.reps).filter((r): r is number => typeof r === 'number' && r > 0);
  if (reps.length === 0) return `${sets.length} ${sets.length === 1 ? 'serie' : 'series'}`;
  return `${sets.length} ${sets.length === 1 ? 'serie' : 'series'} · ${reps.join('-')} reps`;
}

/** Un entrenamiento que comparte un amigo: las rutinas sin pesos y un botón para guardarlo como propio. */
export function SharedTrainingScreen() {
  const tt = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { reload } = useTrainings();
  const [training, setTraining] = useState<SharedTrainingView | null>(null);
  const [gone, setGone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<SharedTrainingView>(`/shared-trainings/${id}`)
      .then((t) => !cancelled && setTraining(t))
      .catch((e) => !cancelled && (e instanceof ApiError && e.status === 404 ? setGone(true) : setError(tt.sharedTraining.couldnTLoadIt)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/amigos'));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const saved = await api.post<Training>(`/shared-trainings/${id}/save`, { startDate: todayISO() });
      await reload();
      // Se guarda como uno más, SIN ponerlo como actual (eso lo decide quien lo guarda): directo a su copia, para ajustar fechas y pesos.
      router.replace({ pathname: '/entrenamiento/[id]', params: { id: saved.id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : tt.sharedTraining.couldnTSave);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen title={training?.name ?? tr().sharedTraining.trainingPlan} subtitle={training ? tt.sharedTraining.by(training.owner.username) : undefined} stacked fade onBack={goBack}>
      {gone ? (
        <ThemedText themeColor="textSecondary">{tt.sharedTraining.thisTrainingPlanIs}</ThemedText>
      ) : !training ? (
        error ? <ErrorText message={error} /> : <ActivityIndicator color={theme.primary} />
      ) : (
        <>
          <View style={styles.owner}>
            <Avatar name={training.owner.username} photoUrl={training.owner.photoUrl} size={32} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.ownerText}>
              {tt.sharedTraining.weeksNoWeightsYou(training.routines.length, training.routines.length === 1 ? 'rutina' : 'rutinas', training.durationWeeks)}
            </ThemedText>
          </View>

          {training.routines.map((routine, index) => (
            <Card key={index} style={styles.routine}>
              <ThemedText type="small" themeColor="primaryText">
                {tt.sharedTraining.day(index + 1)}
              </ThemedText>
              <ThemedText type="smallBold">{routine.name || tt.sharedTraining.unnamed}</ThemedText>
              {routine.slots.map((slot, i) => (
                <View key={i} style={styles.slot}>
                  <ThemedText type="smallBold">{slot.exercise.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {repsText(slot.sets)}
                    {slot.technique ? ` · ${TECHNIQUE_LABELS[slot.technique]}` : ''}
                    {' · '}
                    {CATEGORY_LABELS[slot.exercise.category as ExerciseCategory] ?? slot.exercise.category}
                  </ThemedText>
                  {slot.notes ? <ThemedText type="small">{slot.notes}</ThemedText> : null}
                </View>
              ))}
            </Card>
          ))}

          <ErrorText message={error} />
          <Button title={tt.sharedTraining.saveAsMine} onPress={() => void save()} loading={saving} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            {tt.sharedTraining.aCopyOfYour(training.owner.username)}
          </ThemedText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  owner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  ownerText: { flex: 1 },
  routine: { gap: Spacing.two },
  slot: { gap: 2, paddingTop: Spacing.one },
  note: { textAlign: 'center' },
});
