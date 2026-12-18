'use no memo';

import { type Calibration, type TrendWeek, type WeightPoint } from '@trainer/shared';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { Card } from '@/components/card';
import { Button, Chip, LinkButton } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDay, formatShortDay, formatTime, isoOf, mondayOf } from '@/lib/dates';
import { useEnergyInput } from '@/lib/energy-input';
import { useSettings } from '@/lib/settings';
import { useWeightTrend, type WeighIn } from '@/lib/weight-trend';
import { getLocale } from '@/lib/language';
import { tr, useT } from '@/i18n';

const CHART_HEIGHT = 190;
/** A más de esto (px) de cualquier pesada, un toque no elige ninguna (y quita la elegida). */
const TOUCH_REACH = 36;
const PAD = { left: 40, right: 12, top: 14, bottom: 26 };

const kg = (value: number) => value.toLocaleString(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const signedKg = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toLocaleString(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
const signedKcal = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value)).toLocaleString(getLocale())}`;

/**
 * «Métricas > Peso»: cómo ha cambiado tu peso frente a lo que dicen las calorías, por semanas (un día suelto no se puede comparar:
 * el peso varía 1-2 kg por agua, sal, comida…). Sale de las pesadas, las comidas y los entrenos que ya hay; no se guarda nada.
 */
export function WeightTrendSection() {
  const t = useT();
  const theme = useTheme();
  const { trend, weighIns, bmr, loading, error } = useWeightTrend();
  const { extraBurn } = useEnergyInput();
  const [width, setWidth] = useState(0);

  if (bmr === null) {
    return (
      <Card tone="primarySoft">
        <ThemedText type="smallBold">{t.weightTrend.missingData}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {t.weightTrend.completeYourProfileAnd}
        </ThemedText>
      </Card>
    );
  }
  if (loading && !trend) return <ActivityIndicator color={theme.primary} />;

  const weighed = trend?.points ?? [];
  return (
    <View style={styles.root}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.weightTrend.yourWeightAgainstYour}
      </ThemedText>
      {error ? <ThemedText style={{ color: theme.danger }}>{error}</ThemedText> : null}

      {weighed.length < 2 ? (
        <Card tone="primarySoft">
          <ThemedText type="smallBold">{t.weightTrend.notEnoughYet}</ThemedText>
          <ThemedText themeColor="textSecondary">
            {t.weightTrend.weighInsFromTwo}
          </ThemedText>
        </Card>
      ) : (
        <>
          <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
            {width > 0 ? <TrendChart points={weighed} weighIns={weighIns} width={width} /> : null}
          </View>
          <View style={styles.legend}>
            <LegendDot color={theme.primary} hollow label={t.weightTrend.yourWeighIns} />
            <LegendDot color={theme.primary} label={t.weightTrend.weeklyAverage} />
            <LegendDot color={theme.amber} label={t.weightTrend.whatYourKcalPredict} />
          </View>
          {trend?.calibration ? <CalibrationCard calibration={trend.calibration} applied={extraBurn} /> : null}
          <WeeksList weeks={trend?.weeks ?? []} />
        </>
      )}
    </View>
  );
}

function LegendDot({ color, label, hollow = false }: { color: string; label: string; hollow?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, hollow ? { borderWidth: 2, borderColor: color } : { backgroundColor: color }]} />
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

/**
 * Cada pesada como un aro en su momento (la distancia horizontal es tiempo real) y, encima, dos líneas por semana: el peso
 * medio y, a trazos, el que daría partir de la primera semana y sumar lo que dicen las kcal. El punto de cada semana va en
 * el momento medio de sus pesadas. Al tocar cerca de una pesada se dice cuál es.
 */
function TrendChart({ points, weighIns, width }: { points: WeightPoint[]; weighIns: WeighIn[]; width: number }) {
  const t = useT();
  const theme = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const plotW = width - PAD.left - PAD.right;
  const plotH = CHART_HEIGHT - PAD.top - PAD.bottom;
  const values = [
    ...weighIns.map((w) => w.weightKg),
    ...points.flatMap((p) => (p.predictedKg === null ? [p.avgKg] : [p.avgKg, p.predictedKg])),
  ];
  const span = Math.max(...values) - Math.min(...values);
  const pad = Math.max(0.4, span * 0.15);
  const min = Math.min(...values) - pad;
  const max = Math.max(...values) + pad;
  const first = weighIns[0].at.getTime();
  const length = weighIns[weighIns.length - 1].at.getTime() - first;
  const x = (time: number) => PAD.left + (length > 0 ? ((time - first) / length) * plotW : plotW / 2);
  const y = (value: number) => PAD.top + (1 - (value - min) / (max - min)) * plotH;

  // El momento medio de las pesadas de cada semana: ahí va su media.
  const weekX = points.map((p) => {
    const times = weighIns.filter((w) => mondayOf(isoOf(w.at)) === p.monday).map((w) => w.at.getTime());
    return x(times.reduce((total, time) => total + time, 0) / times.length);
  });
  const real = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${weekX[i]},${y(p.avgKg)}`).join(' ');
  // La línea prevista se corta donde faltan datos (sin comidas registradas no se puede predecir).
  let predicted = '';
  let drawing = false;
  points.forEach((p, i) => {
    if (p.predictedKg === null) {
      drawing = false;
      return;
    }
    predicted += `${drawing ? 'L' : 'M'}${weekX[i]},${y(p.predictedKg)} `;
    drawing = true;
  });
  const ticks = [min + pad, (min + max) / 2, max - pad];
  const selected = weighIns.find((w) => w.id === selectedId) ?? null;

  // Dónde se apoyó el dedo. Se guarda al apoyarlo (en la web, el aviso de pulsación no dice dónde ha sido) y solo se usa
  // si acaba siendo un toque: al hacer scroll sobre la gráfica no se elige nada.
  const down = useRef({ locationX: 0, locationY: 0 });
  const remember = (e: GestureResponderEvent) => {
    down.current = { locationX: e.nativeEvent.locationX, locationY: e.nativeEvent.locationY };
  };

  function touch() {
    const { locationX, locationY } = down.current;
    let nearest: WeighIn | null = null;
    let best = TOUCH_REACH;
    for (const w of weighIns) {
      const distance = Math.hypot(x(w.at.getTime()) - locationX, y(w.weightKg) - locationY);
      if (distance <= best) {
        best = distance;
        nearest = w;
      }
    }
    setSelectedId(nearest && nearest.id !== selectedId ? nearest.id : null);
  }

  return (
    <View style={styles.chart}>
      <View>
        <Svg width={width} height={CHART_HEIGHT}>
          {ticks.map((tick) => (
            <G key={tick}>
              <Line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={theme.backgroundSelected} strokeWidth={1} />
              <SvgText x={PAD.left - 6} y={y(tick) + 4} fontSize={11} fill={theme.textSecondary} textAnchor="end">
                {kg(tick)}
              </SvgText>
            </G>
          ))}
          <Path d={predicted} stroke={theme.amber} strokeWidth={2.5} strokeDasharray="6 5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Path d={real} stroke={theme.primary} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {points.map((p, i) => (
            <Circle key={p.monday} cx={weekX[i]} cy={y(p.avgKg)} r={3} fill={theme.primary} />
          ))}
          {weighIns.map((w) => (
            <Circle key={w.id} cx={x(w.at.getTime())} cy={y(w.weightKg)} r={4.5} fill="none" stroke={theme.primary} strokeWidth={1.5} />
          ))}
          {selected ? (
            <Circle cx={x(selected.at.getTime())} cy={y(selected.weightKg)} r={6.5} fill={theme.primary} stroke={theme.background} strokeWidth={2} />
          ) : null}
          <SvgText x={PAD.left} y={CHART_HEIGHT - 6} fontSize={11} fill={theme.textSecondary}>
            {formatDay(isoOf(weighIns[0].at))}
          </SvgText>
          <SvgText x={width - PAD.right} y={CHART_HEIGHT - 6} fontSize={11} fill={theme.textSecondary} textAnchor="end">
            {formatDay(isoOf(weighIns[weighIns.length - 1].at))}
          </SvgText>
        </Svg>
        {/* Una capa encima recoge los toques: así `locationX/Y` son siempre coordenadas de la gráfica. */}
        <Pressable accessibilityRole="button" accessibilityLabel={t.weightTrend.weighInChart} onPressIn={remember} onPress={touch} style={StyleSheet.absoluteFill} />
      </View>
      <ThemedText type={selected ? 'smallBold' : 'small'} themeColor={selected ? undefined : 'textSecondary'} style={styles.readout}>
        {selected
          ? `${formatShortDay(isoOf(selected.at))} ${selected.at.toLocaleDateString(getLocale(), { month: 'short' })} · ${formatTime(selected.at)} · ${kg(selected.weightKg)} kg`
          : t.weightTrend.tapAPointTo}
      </ThemedText>
    </View>
  );
}

/** El gasto que explica tu peso, frente al que calcula la app (basal + entrenos). */
function CalibrationCard({ calibration, applied }: { calibration: Calibration; applied: number }) {
  const t = useT();
  const theme = useTheme();
  const { settings, setExtraBurn, setExtraBurnAuto, clearExtraBurn } = useSettings();
  const auto = settings.extraBurnAuto;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // `modeledBurn` ya incluye lo aplicado: lo que sobra es la diferencia que queda por explicar.
  const diff = calibration.extraBurn;
  const target = Math.min(3000, Math.max(0, Math.round((applied + diff) / 10) * 10));
  async function apply(value: number | null | undefined) {
    setSaving(true);
    setError(null);
    try {
      if (value !== undefined) await setExtraBurn(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.weightTrend.couldnTSave);
    } finally {
      setSaving(false);
    }
  }
  return (
    <View style={[styles.block, { borderTopColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold">{t.weightTrend.yourEstimatedRealExpenditure}</ThemedText>
      <ThemedText type="subtitle">{t.weightTrend.kcalDay(calibration.realBurn.toLocaleString(getLocale()))}</ThemedText>
      <ThemedText themeColor="textSecondary">
        {t.weightTrend.theAppCalculates(
          calibration.modeledBurn.toLocaleString(getLocale()),
          Math.abs(diff) < 100
            ? t.weightTrend.matchesYourWeight
            : t.weightTrend.yourWeightSaysYou(Math.abs(diff).toLocaleString(getLocale()), diff > 0 ? t.weightTrend.more : t.weightTrend.less),
        )}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.weightTrend.weeksOfDataReliability(calibration.weeks, calibration.confidence)}
      </ThemedText>
      {applied > 0 ? (
        <ThemedText type="small" themeColor="primaryText">
          {t.weightTrend.inTheChartsIn(applied.toLocaleString(getLocale()))}
        </ThemedText>
      ) : null}
      <View style={styles.autoRow}>
        <Chip
          label={auto ? t.weightTrend.automaticAdjustmentOn : t.weightTrend.automaticAdjustmentOff}
          active={auto}
          onPress={() => setExtraBurnAuto(!auto).catch(() => {})}
        />
      </View>
      {error ? <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText> : null}
      {!auto && Math.abs(diff) >= 100 && target !== applied ? (
        <Button
          title={applied > 0 ? t.weightTrend.adjustToKcalDay(target.toLocaleString(getLocale())) : t.weightTrend.useMyRealExpenditure}
          onPress={() => apply(target)}
          loading={saving}
        />
      ) : null}
      {applied > 0 ? (
        <LinkButton
          title={t.weightTrend.removeTheActivityFrom}
          onPress={() => clearExtraBurn().catch(() => {})}
        />
      ) : null}
    </View>
  );
}

/** Una línea por semana con peso, la más reciente primero. */
function WeeksList({ weeks }: { weeks: TrendWeek[] }) {
  const t = useT();
  const theme = useTheme();
  const rows = weeks.filter((w) => w.avgKg !== null).reverse();
  return (
    <View style={[styles.block, { borderTopColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold">{t.weightTrend.weekByWeek}</ThemedText>
      {rows.map((week) => (
        <View key={week.monday} style={styles.week}>
          <View style={styles.weekRow}>
            <ThemedText type="smallBold">{t.weightTrend.weekOf(formatDay(week.monday))}</ThemedText>
            <ThemedText type="smallBold">{t.weightTrend.kg(kg(week.avgKg as number))}</ThemedText>
          </View>
          {week.deltaKg !== null ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t.weightTrend.kg2(signedKg(week.deltaKg), week.predictedDeltaKg !== null
                ? t.weightTrend.kcalPredictKg(signedKcal(week.balanceKcal ?? 0), signedKg(week.predictedDeltaKg))
                : ` · ${t.weightTrend.missingMeals}`)}
            </ThemedText>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {t.weightTrend.firstWeekWithWeight}
            </ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {t.weightTrend.n7DaysWithMeals(week.weighIns, week.weighIns === 1 ? tr().weightTrend.weighIn : tr().weightTrend.weighIns, week.countedDays)}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.three },
  chart: { gap: Spacing.one },
  readout: { textAlign: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  block: { gap: Spacing.two, borderTopWidth: 1, paddingTop: Spacing.three },
  week: { gap: Spacing.half, paddingBottom: Spacing.two },
  autoRow: { flexDirection: 'row' },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
});
