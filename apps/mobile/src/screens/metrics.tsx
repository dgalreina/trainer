import { useLocalSearchParams, useRouter } from 'expo-router';

import { ExerciseDetail, ExerciseList } from '@/components/exercise-progress';
import { Screen } from '@/components/screen';
import { WeightTrendSection } from '@/components/weight-trend';

/** Las pantallas que se abren desde Yo > Métricas. */
function useBack() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/yo'));
}

export function WeightScreen() {
  return (
    <Screen title="Peso" stacked fade onBack={useBack()}>
      <WeightTrendSection />
    </Screen>
  );
}

export function ExercisesProgressScreen() {
  return (
    <Screen title="Ejercicios" stacked fade onBack={useBack()}>
      <ExerciseList />
    </Screen>
  );
}

export function ExerciseProgressScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen title="Ejercicios" stacked fade onBack={useBack()}>
      <ExerciseDetail exerciseId={id} />
    </Screen>
  );
}
