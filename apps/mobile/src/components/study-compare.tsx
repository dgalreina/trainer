import { exerciseProgress, STUDY_FRAME_RATIO, type StudyFacts, type StudyPhoto, type StudyPose, type WeightEntry } from '@trainer/shared';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { Screen } from '@/components/screen';
import { StudyAiAnalysis } from '@/components/study-ai-analysis';
import { FramedPhoto } from '@/components/study-frame';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllSessions } from '@/lib/all-sessions';
import { api } from '@/lib/api';
import { addDays, formatDay, isoOf, parseISO } from '@/lib/dates';
import { useExercises } from '@/lib/exercises';

/**
 * Los ejercicios que mejor representan cada postura, en dos grupos: de cada grupo sale el que más veces se haya
 * registrado (nombres del catálogo base).
 */
const BACK = [
  ['Jalón al pecho', 'Jalón al pecho agarre cerrado', 'Jalón al pecho agarre inverso', 'Dominadas', 'Dominadas supinas'],
  ['Remo con barra', 'Remo en máquina', 'Remo en polea baja (sentado)', 'Remo con mancuerna a una mano'],
];
const CHEST = ['Press de banca con barra', 'Press de banca con mancuernas'];
const SIDE = [CHEST, ['Sentadilla con barra', 'Prensa de piernas', 'Sentadilla hack']];
const LIFTS: Record<StudyPose, string[][]> = {
  espalda_manos: BACK,
  espalda_jarra: BACK,
  frente: [CHEST, ['Curl de bíceps con barra', 'Curl de bíceps con mancuernas']],
  izquierdo: SIDE,
  derecho: SIDE,
};

/** «Lo que levantabas entonces»: lo mejor de los 30 días anteriores a la foto (y los 3 siguientes). */
const BEFORE_DAYS = 30;
const AFTER_DAYS = 3;

/** Alto de cada gráfica: el título arriba y la onda debajo. */
const TITLE_HEIGHT = 24;
const CHART_HEIGHT = 74;
const BLOCK_HEIGHT = TITLE_HEIGHT + CHART_HEIGHT;
const DATE_HEIGHT = 30;

const num = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const timeOf = (day: string) => parseISO(day).getTime();
const DAY_MS = 86_400_000;

interface Point {
  time: number;
  value: number;
}

/** Una gráfica: el valor en la fecha de cada foto y todo lo registrado entre medias. */
interface Series {
  title: string;
  unit: 'kg' | 'reps';
  atPhotos: (number | null)[];
  data: Point[];
}

/** Las fotos de una postura de dos en dos, con el peso y la fuerza de esas fechas debajo. */
export function StudyCompare({
  pose,
  title,
  photos,
  consented,
  onClose,
}: {
  pose: StudyPose;
  title: string;
  /** Las de esta postura, de la más antigua a la más reciente (dos como mínimo). */
  photos: StudyPhoto[];
  /** Ha aceptado el texto actual del Estudio (sin eso no se ofrece el análisis del entrenador). */
  consented: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, MaxContentWidth);
  const half = width / 2;
  const { byId } = useExercises();
  const { sessions, loading } = useAllSessions();
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  // La de la izquierda de las dos que se ven; empieza por las dos últimas.
  const [first, setFirst] = useState(photos.length - 2);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);

  const index = Math.max(0, Math.min(first, photos.length - 2));
  const left = photos[index];
  const right = photos[index + 1];

  const oldest = photos[0].day;
  useEffect(() => {
    const from = new Date(timeOf(addDays(oldest, -7))).toISOString();
    api
      .get<WeightEntry[]>(`/me/weights?from=${encodeURIComponent(from)}&to=${encodeURIComponent(new Date().toISOString())}`)
      .then(setWeights)
      .catch(() => {});
  }, [oldest]);

  /** Los ejercicios elegidos para esta postura, con sus marcas de cada entreno. */
  const lifts = useMemo(() => {
    const idByName = new Map([...byId.values()].map((exercise) => [exercise.name, exercise.id]));
    return LIFTS[pose].flatMap((names) => {
      const found = names
        .flatMap((name) => {
          const id = idByName.get(name);
          const points = id ? exerciseProgress(sessions, id) : [];
          return points.length > 0 ? [{ name, points }] : [];
        })
        .sort((a, b) => b.points.length - a.points.length);
      return found.slice(0, 1);
    });
  }, [pose, byId, sessions]);

  const all: Series[] = [
    {
      title: 'Peso',
      unit: 'kg',
      atPhotos: photos.map((photo) => photo.weightKg),
      data: weights.map((w) => ({ time: new Date(w.date).getTime(), value: w.weightKg })).sort((a, b) => a.time - b.time),
    },
    ...lifts.map(({ name, points }): Series => {
      const unit = points.some((p) => p.bestKg > 0) ? 'kg' : 'reps';
      const daily = points
        .map((p) => ({ day: isoOf(new Date(p.date)), value: unit === 'kg' ? p.bestKg : p.bestReps }))
        .filter((p) => p.value > 0);
      const around = (day: string) => {
        const from = addDays(day, -BEFORE_DAYS);
        const to = addDays(day, AFTER_DAYS);
        const values = daily.filter((p) => p.day >= from && p.day <= to).map((p) => p.value);
        return values.length > 0 ? Math.max(...values) : null;
      };
      return {
        title: name,
        unit,
        atPhotos: photos.map((photo) => around(photo.day)),
        data: daily.map((p) => ({ time: timeOf(p.day), value: p.value })),
      };
    }),
  ];

  // Sin ningún dato (nunca se ha pesado, por ejemplo) no se deja el hueco.
  const series = all.filter((item) => item.data.length > 0 || item.atPhotos.some((value) => value !== null));

  /** Cuánto ha cambiado entre las dos fotos que se ven. */
  const change = ({ atPhotos, unit }: Series) => {
    const a = atPhotos[index];
    const b = atPhotos[index + 1];
    if (a === null || b === null) return '';
    const diff = Math.round((b - a) * 10) / 10;
    return diff === 0 ? ' · igual' : ` · ${diff > 0 ? '+' : '−'}${num(Math.abs(diff))} ${unit}`;
  };

  /** Lo que se ve bajo las dos fotos, para que el entrenador lo use como contexto (calculado aquí, no por la IA). */
  const round = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);
  const facts = useMemo<StudyFacts>(
    () => ({
      weightKg: [round(all[0].atPhotos[index]), round(all[0].atPhotos[index + 1])],
      lifts: all
        .slice(1)
        .map((item) => ({ name: item.title, unit: item.unit, values: [round(item.atPhotos[index]), round(item.atPhotos[index + 1])] as [number | null, number | null] }))
        .filter((lift) => lift.values[0] !== null || lift.values[1] !== null),
    }),
    // `all` se rehace en cada pintado; sus datos solo cambian con esto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, weights, lifts, photos],
  );

  // Las dos fotos ocupan todo el ancho, pegadas, y enseñan el encuadre de cada una.
  const photoHeight = half / STUDY_FRAME_RATIO;
  // «Espalda · puños en la cintura» → título «Espalda» y debajo «Puños en la cintura».
  const [heading, detail] = title.split(' · ');

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <Screen
        stacked
        fade
        onBack={onClose}
        title={heading}
        subtitle={detail ? detail.charAt(0).toUpperCase() + detail.slice(1) : undefined}>
        {/* A todo lo ancho: sin el margen lateral de la pantalla. */}
        <View style={styles.bleed}>
            {/* Fotos y gráficas van en la misma tira: así se mueven juntas. */}
            <View>
              <ScrollView
                ref={strip}
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={half}
                decelerationRate="fast"
                scrollEventThrottle={16}
                // La web no hace caso a `snapToInterval`: el ajuste a cada foto se lo da el navegador.
                style={{ scrollSnapType: 'x mandatory' } as object}
                onContentSizeChange={() => {
                  if (placed.current) return;
                  placed.current = true;
                  strip.current?.scrollToEnd({ animated: false });
                }}
                onScroll={(e) => {
                  if (placed.current) setFirst(Math.round(e.nativeEvent.contentOffset.x / half));
                }}>
                <View>
                  <View style={styles.photos}>
                    {photos.map((photo) => (
                      <View key={photo.id} style={[styles.slot, { width: half }, { scrollSnapAlign: 'start' } as object]}>
                        <View style={styles.date}>
                          <ThemedText type="smallBold" style={[styles.datePill, { backgroundColor: theme.background }]}>
                            {formatDay(photo.day)}
                          </ThemedText>
                        </View>
                        <FramedPhoto photo={photo} crop={photo.crop} width={half} />
                      </View>
                    ))}
                  </View>
                  {series.map((item) => (
                    <View key={item.title} style={styles.block}>
                      <AreaChart series={item} days={photos.map((p) => timeOf(p.day))} slot={half} />
                    </View>
                  ))}
                </View>
              </ScrollView>
              {/* Los títulos se quedan quietos encima de las gráficas mientras estas se deslizan. */}
              {series.map((item, i) => (
                <View key={item.title} pointerEvents="none" style={[styles.title, { top: DATE_HEIGHT + photoHeight + i * BLOCK_HEIGHT }]}>
                  <ThemedText type="smallBold" themeColor="textSecondary" numberOfLines={1}>
                    {item.title}
                    {change(item)}
                  </ThemedText>
                </View>
              ))}
            </View>
            {loading ? <ActivityIndicator color={theme.primary} /> : null}
            {!loading && lifts.length === 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                Cuando registres entrenos de {LIFTS[pose].map((names) => names[0].toLowerCase()).join(' o de ')}, verás aquí
                tu fuerza.
              </ThemedText>
            ) : null}
        </View>
        {left && right ? <StudyAiAnalysis before={left} after={right} facts={facts} consented={consented} /> : null}
      </Screen>
    </Modal>
  );
}

/**
 * Una gráfica de área continua a lo ancho de todas las fotos: cada foto marca su valor justo debajo, y entre dos fotos
 * se colocan según su fecha las pesadas o los entrenos que hubo. La escala es la misma de principio a fin.
 */
function AreaChart({ series, days, slot }: { series: Series; days: number[]; slot: number }) {
  const theme = useTheme();
  const width = days.length * slot;
  const center = (i: number) => i * slot + slot / 2;

  const anchors = series.atPhotos.flatMap((value, i) => (value === null ? [] : [{ x: center(i), value, i }]));
  const between = series.data.flatMap((point) => {
    const next = days.findIndex((day) => day > point.time);
    if (next <= 0) return [];
    const from = days[next - 1];
    // El día de la foto ya lo representa el valor de la foto.
    if (point.time - from < DAY_MS / 2 || days[next] - point.time < DAY_MS / 2) return [];
    return [{ x: center(next - 1) + ((point.time - from) / (days[next] - from)) * slot, value: point.value }];
  });
  const points = [...anchors, ...between].sort((a, b) => a.x - b.x);
  if (points.length === 0) return <View style={{ width, height: CHART_HEIGHT }} />;

  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Con cambios pequeños la onda no debe parecer una montaña: la escala abarca al menos un 8 % del valor.
  const span = Math.max(high - low, high * 0.08, 1);
  const bottom = (high + low) / 2 - span / 2;
  // Arriba queda sitio para la cifra; abajo, para que el área se vea incluso en el valor más bajo.
  const y = (value: number) => CHART_HEIGHT - 16 - ((value - bottom) / span) * (CHART_HEIGHT - 40);

  // La onda llega hasta los dos bordes.
  const first = points[0];
  const last = points[points.length - 1];
  const line = smoothPath([
    ...(first.x > 0 ? [{ x: 0, y: y(first.value) }] : []),
    ...points.map((p) => ({ x: p.x, y: y(p.value) })),
    ...(last.x < width ? [{ x: width, y: y(last.value) }] : []),
  ]);
  const gradient = `area-${series.title.replace(/[^a-z]/gi, '')}`;

  return (
    <Svg width={width} height={CHART_HEIGHT}>
      <Defs>
        <LinearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={theme.amber} stopOpacity={0.55} />
          <Stop offset="1" stopColor={theme.amber} stopOpacity={0.12} />
        </LinearGradient>
      </Defs>
      <Path d={`${line} L${width} ${CHART_HEIGHT} L0 ${CHART_HEIGHT} Z`} fill={`url(#${gradient})`} />
      <Path d={line} stroke={theme.amber} strokeWidth={2.5} fill="none" strokeLinecap="round" />
      {anchors.map((p) => (
        <Circle key={p.i} cx={p.x} cy={y(p.value)} r={4} fill={theme.amber} />
      ))}
      {anchors.map((p) => (
        <SvgText
          key={p.i}
          x={p.x}
          y={y(p.value) - 9}
          textAnchor="middle"
          fontSize={14}
          fontWeight="700"
          fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
          fill={theme.text}>
          {`${num(p.value)} ${series.unit}`}
        </SvgText>
      ))}
    </Svg>
  );
}

/** Curva suave que pasa por todos los puntos sin pasarse de ellos (interpolación cúbica monótona). */
function smoothPath(points: { x: number; y: number }[]): string {
  const n = points.length;
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / Math.max(0.001, p.x - points[i].x));
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1] ?? 0;
    const after = slopes[i] ?? 0;
    // En un pico o un valle (o en los extremos) la curva va plana.
    if (i === 0 || i === n - 1 || before * after <= 0) return 0;
    return (2 * before * after) / (before + after);
  });
  let path = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < n; i++) {
    const from = points[i - 1];
    const to = points[i];
    const third = (to.x - from.x) / 3;
    path += ` C${(from.x + third).toFixed(1)} ${(from.y + tangents[i - 1] * third).toFixed(1)} ${(to.x - third).toFixed(1)} ${(to.y - tangents[i] * third).toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
  }
  return path;
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -Spacing.four },
  photos: { flexDirection: 'row' },
  slot: { alignItems: 'center' },
  date: { height: DATE_HEIGHT, justifyContent: 'center' },
  datePill: { borderRadius: Radius.control, paddingHorizontal: Spacing.three, overflow: 'hidden' },
  block: { height: BLOCK_HEIGHT, paddingTop: TITLE_HEIGHT },
  title: { position: 'absolute', left: 0, right: 0, height: TITLE_HEIGHT, alignItems: 'center', justifyContent: 'flex-end' },
  hint: { textAlign: 'center', paddingTop: Spacing.three, paddingHorizontal: Spacing.three },
});
