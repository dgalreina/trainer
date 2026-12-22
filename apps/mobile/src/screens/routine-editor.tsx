import { type UpdateRoutine } from '@trainer/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, ErrorText } from '@/components/form';
import { RoutineForm } from '@/components/routine-form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { dayLabel } from '@/lib/routine-title';
import { confirmAction } from '@/lib/confirm';
import { useTrainings } from '@/lib/trainings';
import { useT } from '@/i18n';

/** Editar una rutina de un entrenamiento: nombre, ejercicios, series y descanso, todo en esta página. */
export function RoutineEditorScreen() {
  const tt = useT();
  const { id, rid } = useLocalSearchParams<{ id: string; rid: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { trainings, loading, updateRoutine, removeRoutine } = useTrainings();
  const [error, setError] = useState<string | null>(null);
  const [undoBar, setUndoBar] = useState<ReactNode>(null);

  const training = trainings.find((t) => t.id === id);
  const index = training?.routines.findIndex((r) => r.id === rid) ?? -1;
  const routine = index >= 0 ? training?.routines[index] : undefined;

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/entrenamiento/[id]', params: { id } });

  const onSave = useCallback(
    async (changes: UpdateRoutine) => {
      try {
        await updateRoutine(id, rid, changes);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : tt.routineEditor.couldnTSave);
        throw err;
      }
    },
    [updateRoutine, id, rid],
  );

  async function onDelete() {
    if (!routine) return;
    const ok = await confirmAction(
      tt.routineEditor.deleteRoutine,
      tt.routineEditor.willBeDeletedFrom(routine.name || dayLabel(index)),
      tt.routineEditor.delete,
    );
    if (!ok) return;
    try {
      await removeRoutine(id, routine.id);
      goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : tt.routineEditor.couldnTDeleteIt);
    }
  }

  if (!training || !routine) {
    return (
      <Screen title={tt.routineEditor.routine} stacked onBack={goBack}>
        {loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : (
          <ThemedText themeColor="textSecondary">{tt.routineEditor.thisRoutineWasnT}</ThemedText>
        )}
      </Screen>
    );
  }

  return (
    <Screen title={tt.routineEditor.editRoutine} subtitle={routine.name || undefined} stacked fade onBack={goBack} footer={undoBar}>
      <RoutineForm routine={routine} onSave={onSave} onUndoBar={setUndoBar} />
      <ErrorText message={error} />
      <Button variant="danger" title={tt.routineEditor.deleteRoutine} onPress={onDelete} />
    </Screen>
  );
}
