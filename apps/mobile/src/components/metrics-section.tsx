import { exerciseProgress, exercisesDone, summarizeProgress, type WeightEntry } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Card } from '@/components/card';
import { ErrorText } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllSessions } from '@/lib/all-sessions';
import { isoOf, mondayOf } from '@/lib/dates';
import { useExercises } from '@/lib/exercises';
import { useMe, useRecentWeights } from '@/lib/me';

/** Cuántos ejercicios se resumen y cuántos entrenos entran en su minigráfica. */
const TOP_EXERCISES = 3;
const SPARK_POINTS = 8;

const num = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** «Métricas»: de un vistazo, cómo van el peso y los ejercicios; cada tarjeta abre su pantalla. */
export function MetricsSection() {
  return (
    <>
      <WeightSummary />
      <ExercisesSummary />
    </>
  );
}

/** El peso medio de cada semana con pesadas, de la más antigua a la más reciente. */
function weeklyAverages(entries: WeightEntry[]): number[] {
  const weeks = new Map<string, number[]>();
  for (const entry of entries) {
    const monday = mondayOf(isoOf(new Date(entry.date)));
    weeks.set(monday, [...(weeks.get(monday) ?? []), entry.weightKg]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, values]) => values.reduce((total, v) => total + v, 0) / values.length);
}

function WeightSummary() {
  const router = useRouter();
  const { latestWeight } = useMe();
  const recent = useRecentWeights();
  const [width, setWidth] = useState(0);
  const weeks = useMemo(() => weeklyAverages(recent ?? []), [recent]);
  const change = weeks.length > 1 ? Math.round((weeks[weeks.length - 1] - weeks[weeks.length - 2]) * 10) / 10 : null;

  return (
    <Card onPress={() => router.push('/metricas/peso')}>
      <Header title="Peso" />
      {latestWeight ? (
        <View style={styles.valueRow}>
          <ThemedText type="subtitle">{num(latestWeight.weightKg)} kg</ThemedText>
          {change !== null ? (
            <ThemedText type="small" themeColor="textSecondary">
              {change === 0 ? 'igual que' : `${change > 0 ? '+' : '−'}${num(Math.abs(change))} kg frente a`} la semana anterior
            </ThemedText>
          ) : null}
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          Anota tu peso tocando un hueco del calendario.
        </ThemedText>
      )}
      {weeks.length > 1 ? (
        <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 ? <Spark values={weeks} width={width} height={56} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

function ExercisesSummary() {
  const router = useRouter();
  const theme = useTheme();
  const { byId } = useExercises();
  const { sessions, loading, error } = useAllSessions();

  const done = useMemo(() => exercisesDone(sessions).filter((d) => byId.has(d.exerciseId)), [sessions, byId]);
  const top = useMemo(
    () =>
      [...done]
        .sort((a, b) => b.count - a.count)
        .slice(0, TOP_EXERCISES)
        .map(({ exerciseId }) => {
          const points = exerciseProgress(sessions, exerciseId);
          const metric = summarizeProgress(points)?.metric ?? 'kg';
          const values = points.slice(-SPARK_POINTS).map((p) => (metric === 'kg' ? p.bestKg : p.bestReps));
          return { exerciseId, name: byId.get(exerciseId)!.name, metric, values };
        }),
    [done, sessions, byId],
  );
  const openAll = () => router.push('/metricas/ejercicios');

  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityLabel="Ver todos los ejercicios" onPress={openAll}>
        <Header title="Ejercicios" />
      </Pressable>
      <ErrorText message={error} />
      {loading && sessions.length === 0 ? <ActivityIndicator color={theme.primary} accessibilityLabel="Cargando tus entrenos" /> : null}
      {!loading && !error && done.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Termina un entreno y aquí verás cómo mejoras.
        </ThemedText>
      ) : null}
      {top.map(({ exerciseId, name, metric, values }) => (
        <Pressable
          key={exerciseId}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/metricas/ejercicio/[id]', params: { id: exerciseId } })}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <ThemedText type="small" numberOfLines={2} style={styles.name}>
            {name}
          </ThemedText>
          <ThemedText type="smallBold">
            {num(values[values.length - 1] ?? 0)} {metric === 'kg' ? 'kg' : 'reps'}
          </ThemedText>
          <View style={styles.spark}>{values.length > 1 ? <Spark values={values} width={64} height={28} /> : null}</View>
        </Pressable>
      ))}
      {done.length > 0 ? (
        <Pressable accessibilityRole="button" onPress={openAll} style={({ pressed }) => pressed && styles.pressed}>
          <ThemedText type="smallBold" themeColor="primaryText">
            Ver todos ({done.length})
          </ThemedText>
        </Pressable>
      ) : null}
    </Card>
  );
}

function Header({ title }: { title: string }) {
  return (
    <View style={styles.header}>
      <ThemedText type="smallBold">{title}</ThemedText>
      <ThemedText type="smallBold" themeColor="textSecondary">
        ›
      </ThemedText>
    </View>
  );
}

/** Minigráfica de área, sin ejes: solo la forma de cómo ha ido. */
function Spark({ values, width, height }: { values: number[]; width: number; height: number }) {
  const theme = useTheme();
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = 4;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - 2 * pad);
  // Sin cambios, una línea a media altura (no pegada abajo).
  const y = (v: number) => (hi === lo ? height / 2 : pad + (1 - (v - lo) / (hi - lo)) * (height - 2 * pad - 4));
  const line = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`).join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={`${line} L${x(values.length - 1)},${height} L${x(0)},${height} Z`} fill={theme.amber} fillOpacity={0.25} />
      <Path d={line} stroke={theme.amber} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3} fill={theme.amber} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  valueRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 36 },
  name: { flex: 1 },
  spark: { width: 64 },
  pressed: { opacity: 0.6 },
});
