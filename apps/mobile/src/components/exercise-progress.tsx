'use no memo';

import {
  exerciseProgress,
  exercisesDone,
  summarizeProgress,
  type ExercisePoint,
  type ProgressSummary,
} from '@trainer/shared';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { Chip, ErrorText, Field } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllSessions } from '@/lib/all-sessions';
import { formatDay, isoOf } from '@/lib/dates';
import { useExercises } from '@/lib/exercises';
import { searchExercises } from '@/lib/exercise-search';
import { getLocale } from '@/lib/language';
import { tr, useT } from '@/i18n';

const CHART_HEIGHT = 200;
const PAD = { left: 40, right: 12, top: 14, bottom: 26 };
const DAY_MS = 86_400_000;

type Range = '1m' | '3m' | 'all';
const RANGES: { key: Range; label: string; days: number | null }[] = [
  { key: '1m', get label() {
    return tr().exerciseProgress.oneMonth;
  }, days: 30 },
  { key: '3m', get label() {
    return tr().exerciseProgress.threeMonths;
  }, days: 90 },
  { key: 'all', get label() {
    return tr().exerciseProgress.all;
  }, days: null },
];

const num = (n: number) => n.toLocaleString(getLocale(), { maximumFractionDigits: 1 });
const dayOf = (iso: string) => formatDay(isoOf(new Date(iso)));
/** Cuántos entrenos entran en la minigráfica de cada fila. */
const SPARK_POINTS = 8;

/** Cómo mejoras en cada ejercicio, solo con lo que has hecho de verdad (series guardadas en tus entrenos). */
export function ExerciseList() {
  const t = useT();
  const theme = useTheme();
  // Solo uno abierto a la vez: así la lista no se alarga sin fin.
  const [openId, setOpenId] = useState<string | null>(null);
  const { byId } = useExercises();
  const { sessions, loading, error } = useAllSessions();
  const [query, setQuery] = useState('');

  const done = useMemo(() => exercisesDone(sessions), [sessions]);
  const doneExercises = useMemo(
    () => done.flatMap((d) => (byId.get(d.exerciseId) ? [{ ...d, exercise: byId.get(d.exerciseId)! }] : [])),
    [done, byId],
  );
  const shown = useMemo(() => {
    if (!query.trim()) return doneExercises;
    const ids = new Set(searchExercises(doneExercises.map((d) => d.exercise), query).map((e) => e.id));
    return doneExercises.filter((d) => ids.has(d.exerciseId));
  }, [doneExercises, query]);

  return (
    <>
      {doneExercises.length > 6 && (
        <Field placeholder={t.exerciseProgress.searchExercise} value={query} onChangeText={setQuery} accessibilityLabel={t.exerciseProgress.searchExercise2} />
      )}
      <ErrorText message={error} />
      {loading && <ActivityIndicator color={theme.primary} accessibilityLabel={t.exerciseProgress.loadingYourWorkouts} />}
      {!loading && !error && doneExercises.length === 0 && (
        <ThemedText themeColor="textSecondary">{t.exerciseProgress.noDataYetFinish}</ThemedText>
      )}
      {!loading && doneExercises.length > 0 && shown.length === 0 && (
        <ThemedText themeColor="textSecondary">{t.exerciseProgress.noExerciseYouVe(query)}</ThemedText>
      )}
      <View>
        {shown.map(({ exerciseId, exercise }) => {
          const open = openId === exerciseId;
          const points = exerciseProgress(sessions, exerciseId);
          const metric = summarizeProgress(points)?.metric ?? 'kg';
          const values = points.slice(-SPARK_POINTS).map((p) => (metric === 'kg' ? p.bestKg : p.bestReps));
          return (
            <View key={exerciseId} style={[styles.item, { borderTopColor: theme.backgroundElement }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                onPress={() => setOpenId(open ? null : exerciseId)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <ThemedText type={open ? 'smallBold' : 'small'} numberOfLines={2} style={styles.name}>
                  {exercise.name}
                </ThemedText>
                {values.length > 0 ? (
                  <ThemedText type="smallBold">
                    {num(values[values.length - 1])} {metric === 'kg' ? 'kg' : 'reps'}
                  </ThemedText>
                ) : null}
                <View style={styles.spark}>{values.length > 1 ? <Spark values={values} width={72} height={30} /> : null}</View>
              </Pressable>
              {open ? <ExerciseDetail exerciseId={exerciseId} /> : null}
            </View>
          );
        })}
      </View>
    </>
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

function ExerciseDetail({ exerciseId }: { exerciseId: string }) {
  const t = useT();
  const { sessions } = useAllSessions();
  const [range, setRange] = useState<Range>('3m');
  const [width, setWidth] = useState(0);
  const all = useMemo(() => exerciseProgress(sessions, exerciseId), [sessions, exerciseId]);
  const summary = useMemo(() => summarizeProgress(all), [all]);

  // Los rangos cuentan desde el último entreno, no desde hoy: si llevas un mes sin entrenar, el gráfico no queda vacío.
  const points = useMemo(() => {
    const days = RANGES.find((r) => r.key === range)?.days ?? null;
    if (days === null || all.length === 0) return all;
    const from = new Date(all[all.length - 1].date).getTime() - days * DAY_MS;
    return all.filter((p) => new Date(p.date).getTime() >= from);
  }, [all, range]);

  return (
    <View style={styles.detail}>
      {!summary ? (
        <ThemedText themeColor="textSecondary">{t.exerciseProgress.thisExerciseHasNo}</ThemedText>
      ) : (
        <>
          <View style={styles.chips}>
            {RANGES.map((r) => (
              <Chip key={r.key} label={r.label} active={range === r.key} onPress={() => setRange(r.key)} compact />
            ))}
          </View>
          <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
            {width > 0 && points.length > 0 ? <ProgressChart points={points} metric={summary.metric} width={width} /> : null}
          </View>
          <Legend metric={summary.metric} />
          <Facts summary={summary} count={all.length} />
        </>
      )}
    </View>
  );
}

function Legend({ metric }: { metric: 'kg' | 'reps' }) {
  const t = useT();
  const theme = useTheme();
  return (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: theme.primary }]} />
        <ThemedText type="small" themeColor="textSecondary">
          {metric === 'kg' ? t.exerciseProgress.bestWeight : t.exerciseProgress.bestSet}
        </ThemedText>
      </View>
      {metric === 'kg' && (
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.teal }]} />
          <ThemedText type="small" themeColor="textSecondary">
            {t.exerciseProgress.estimated1rm}
          </ThemedText>
        </View>
      )}
    </View>
  );
}

/** El tiempo en horizontal (proporcional: dos entrenos seguidos quedan juntos y un parón se nota) y una línea por métrica. */
function ProgressChart({ points, metric, width }: { points: ExercisePoint[]; metric: 'kg' | 'reps'; width: number }) {
  const theme = useTheme();
  const plotW = width - PAD.left - PAD.right;
  const plotH = CHART_HEIGHT - PAD.top - PAD.bottom;
  const main = (p: ExercisePoint) => (metric === 'kg' ? p.bestKg : p.bestReps);
  const showRm = metric === 'kg' && points.some((p) => p.oneRepMax > 0);
  const values = points.flatMap((p) => (showRm ? [main(p), p.oneRepMax] : [main(p)]));
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max(metric === 'kg' ? 2 : 1, (hi - lo) * 0.15);
  const min = Math.max(0, lo - pad);
  const max = hi + pad;
  const t0 = new Date(points[0].date).getTime();
  const t1 = new Date(points[points.length - 1].date).getTime();
  const x = (p: ExercisePoint) =>
    PAD.left + (t1 === t0 ? plotW / 2 : ((new Date(p.date).getTime() - t0) / (t1 - t0)) * plotW);
  const y = (value: number) => PAD.top + (1 - (value - min) / (max - min)) * plotH;
  const line = (value: (p: ExercisePoint) => number) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p)},${y(value(p))}`).join(' ');
  const ticks = [min, (min + max) / 2, max];

  return (
    <Svg width={width} height={CHART_HEIGHT}>
      {ticks.map((tick) => (
        <G key={tick}>
          <Line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={theme.backgroundSelected} strokeWidth={1} />
          <SvgText x={PAD.left - 6} y={y(tick) + 4} fontSize={11} fill={theme.textSecondary} textAnchor="end">
            {num(tick)}
          </SvgText>
        </G>
      ))}
      {showRm && (
        <Path d={line((p) => p.oneRepMax)} stroke={theme.teal} strokeWidth={2} strokeDasharray="6 5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      )}
      <Path d={line(main)} stroke={theme.primary} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p) => (
        <Circle key={p.date} cx={x(p)} cy={y(main(p))} r={4} fill={theme.primary} />
      ))}
      <SvgText x={PAD.left} y={CHART_HEIGHT - 6} fontSize={11} fill={theme.textSecondary}>
        {dayOf(points[0].date)}
      </SvgText>
      {points.length > 1 && (
        <SvgText x={width - PAD.right} y={CHART_HEIGHT - 6} fontSize={11} fill={theme.textSecondary} textAnchor="end">
          {dayOf(points[points.length - 1].date)}
        </SvgText>
      )}
    </Svg>
  );
}

/** La mejor marca y cómo se ha llegado hasta aquí, en líneas sueltas. */
function Facts({ summary, count }: { summary: ProgressSummary; count: number }) {
  const t = useT();
  const { metric, best, first, last, monthChangePct } = summary;
  const value = (p: ExercisePoint) => (metric === 'kg' ? `${num(p.bestKg)} kg` : `${p.bestReps} reps`);
  const detail = (p: ExercisePoint) => (metric === 'kg' && p.bestReps > 0 ? `${num(p.bestKg)} kg × ${p.bestReps}` : value(p));
  return (
    <View style={styles.facts}>
      <Fact label={t.exerciseProgress.bestMark(dayOf(best.date))} value={detail(best)} />
      <Fact label={t.exerciseProgress.firstLast(count, count === 1 ? t.exerciseProgress.workout : t.exerciseProgress.workouts)} value={`${value(first)} → ${value(last)}`} />
      {monthChangePct !== null ? (
        <Fact label={t.exerciseProgress.lastMonth} value={`${monthChangePct > 0 ? '+' : monthChangePct < 0 ? '−' : ''}${num(Math.abs(monthChangePct))} %`} />
      ) : null}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.name}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 48 },
  name: { flex: 1 },
  spark: { width: 72 },
  pressed: { opacity: 0.6 },
  detail: { gap: Spacing.two, paddingTop: Spacing.one, paddingBottom: Spacing.three },
  facts: { gap: Spacing.one },
  fact: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  chips: { flexDirection: 'row', gap: Spacing.two },
  legend: { flexDirection: 'row', gap: Spacing.three, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
});
