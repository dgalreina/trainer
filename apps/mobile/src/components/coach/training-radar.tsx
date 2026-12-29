import { MUSCLE_AXES, type MuscleAxis, type TrainingChart } from '@trainer/shared';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

const WIDTH = 300;
const HEIGHT = 250;
const CENTER_X = WIDTH / 2;
const CENTER_Y = HEIGHT / 2;
const RADIUS = 88;
const RINGS = [1 / 3, 2 / 3, 1];

/** El punto del eje `index` a una fracción `share` del radio (el primero, arriba). */
function point(index: number, share: number) {
  const angle = (index / MUSCLE_AXES.length) * 2 * Math.PI - Math.PI / 2;
  return { x: CENTER_X + Math.cos(angle) * RADIUS * share, y: CENTER_Y + Math.sin(angle) * RADIUS * share };
}

const polygon = (shares: number[]) => shares.map((share, i) => `${point(i, share).x},${point(i, share).y}`).join(' ');

/**
 * Gráfica de radar con las series por grupo muscular de hasta seis entrenamientos, y debajo las cifras (de tres en tres). Los números
 * se calculan a partir de las rutinas, no los pone la IA. Con uno solo, las cifras van seguidas, sin tabla. `bare`: sin
 * recuadro, para ir dentro de otra tarjeta.
 */
export function TrainingRadar({ chart, bare }: { chart: TrainingChart; bare?: boolean }) {
  const t = useT();
  const theme = useTheme();
  const colors = [theme.aiText, theme.amber, theme.skyDeep, theme.primaryText, theme.teal, theme.textSecondary];
  // Las cifras van en tablas de tres columnas: con seis en una no se leen en el móvil.
  const tables = chart.trainings.length > 3 ? [0, 3] : [0];
  const labels: Record<MuscleAxis, string> = {
    pecho: t.categories.chest,
    espalda: t.categories.back,
    hombros: t.categories.shoulders,
    biceps: t.categories.biceps,
    triceps: t.categories.triceps,
    piernas: t.categories.legs,
    core: t.categories.core,
  };
  const max = Math.max(1, ...chart.trainings.flatMap((tr) => MUSCLE_AXES.map((axis) => tr.sets[axis])));
  const others = chart.trainings.filter((tr) => tr.other > 0);
  const single = chart.trainings.length === 1;

  return (
    <View style={bare ? styles.bare : [styles.card, { borderColor: theme.skySoft, backgroundColor: theme.background }]}>
      <ThemedText type="smallBold" style={{ color: theme.aiText }}>
        {t.trainingRadar.title}
      </ThemedText>
      <View style={styles.chart}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
          {RINGS.map((ring) => (
            <Polygon key={ring} points={polygon(MUSCLE_AXES.map(() => ring))} fill="none" stroke={theme.chatGlassEdge} strokeWidth={1} />
          ))}
          {MUSCLE_AXES.map((axis, i) => {
            const end = point(i, 1);
            return (
              <Line key={axis} x1={CENTER_X} y1={CENTER_Y} x2={end.x} y2={end.y} stroke={theme.chatGlassEdge} strokeWidth={1} />
            );
          })}
          {MUSCLE_AXES.map((axis, i) => {
            const label = point(i, 1.17);
            const dx = label.x - CENTER_X;
            return (
              <SvgText
                key={axis}
                x={label.x}
                y={label.y + 4}
                fontSize={12}
                fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
                fill={theme.textSecondary}
                textAnchor={Math.abs(dx) < 8 ? 'middle' : dx > 0 ? 'start' : 'end'}>
                {labels[axis]}
              </SvgText>
            );
          })}
          {chart.trainings.map((tr, i) => (
            <Polygon
              key={`${tr.name}-${i}`}
              points={polygon(MUSCLE_AXES.map((axis) => tr.sets[axis] / max))}
              fill={colors[i % colors.length]}
              // Con muchos superpuestos, el relleno se amontona.
              fillOpacity={chart.trainings.length > 3 ? 0.04 : 0.14}
              stroke={colors[i % colors.length]}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ))}
          {chart.trainings.flatMap((tr, i) =>
            MUSCLE_AXES.map((axis, a) => {
              const p = point(a, tr.sets[axis] / max);
              return <Circle key={`${i}-${axis}`} cx={p.x} cy={p.y} r={2.5} fill={colors[i % colors.length]} />;
            }),
          )}
        </Svg>
      </View>

      {single ? (
        <View style={styles.figures}>
          {MUSCLE_AXES.map((axis) => (
            <View key={axis} style={styles.figure}>
              <ThemedText type="small" themeColor="textSecondary">
                {labels[axis]}
              </ThemedText>
              <ThemedText type="smallBold">{chart.trainings[0].sets[axis]}</ThemedText>
            </View>
          ))}
        </View>
      ) : null}
      {(single ? [] : tables).map((first) => {
        const columns = chart.trainings.slice(first, first + 3);
        return (
          <View key={first} style={styles.table}>
            <View style={styles.tableRow}>
              <View style={styles.axisCell} />
              {columns.map((tr, i) => (
                <View key={`${tr.name}-${i}`} style={styles.headCell}>
                  <View style={[styles.dot, { backgroundColor: colors[first + i] }]} />
                  <ThemedText type="small" numberOfLines={3} style={styles.name}>
                    {tr.name}
                  </ThemedText>
                </View>
              ))}
            </View>
            {MUSCLE_AXES.map((axis) => (
              <View key={axis} style={styles.tableRow}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.axisCell}>
                  {labels[axis]}
                </ThemedText>
                {columns.map((tr, i) => (
                  <ThemedText key={`${tr.name}-${i}`} type="small" style={[styles.valueCell, styles.value]}>
                    {tr.sets[axis]}
                  </ThemedText>
                ))}
              </View>
            ))}
          </View>
        );
      })}
      {others.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.other}>
          {t.trainingRadar.withoutAxis(others.map((tr) => (single ? `${tr.other}` : `${tr.name}: ${tr.other}`)).join(' · '))}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bare: { alignSelf: 'stretch', gap: Spacing.one },
  figures: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: Spacing.three, rowGap: Spacing.one },
  figure: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  card: { alignSelf: 'stretch', borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.one },
  chart: { width: '100%', aspectRatio: WIDTH / HEIGHT, maxWidth: 420, alignSelf: 'center' },
  table: { gap: Spacing.one, marginBottom: Spacing.two },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  axisCell: { width: 64 },
  valueCell: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing.one },
  value: { textAlign: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  headCell: { flex: 1, alignSelf: 'flex-start', alignItems: 'center', gap: Spacing.half },
  name: { textAlign: 'center', fontSize: 12, lineHeight: 16 },
  other: { marginTop: Spacing.one },
});
