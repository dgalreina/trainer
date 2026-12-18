'use no memo';

import { exerciseProgress, STUDY_FRAME_RATIO, type StudyFacts, type StudyPhoto, type StudyPose, type WeightEntry } from '@trainer/shared';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { DateTap } from '@/components/date-tap';
import { CoachPresence } from '@/components/coach/coach-presence';
import { Screen } from '@/components/screen';
import { StudyAiPanel, StudyAnalysisDetail, useStudyAnalysis } from '@/components/study-ai-analysis';
import { FramedPhoto } from '@/components/study-frame';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllSessions } from '@/lib/all-sessions';
import { api } from '@/lib/api';
import { addDays, formatDay, isoOf, parseISO } from '@/lib/dates';
import { useExercises } from '@/lib/exercises';
import { getLocale } from '@/lib/language';
import { useT } from '@/i18n';

/**
 * Los ejercicios que mejor representan cada postura, en dos grupos: de cada grupo sale el que más veces se haya
 * registrado (nombres del catálogo base). No se dibujan: se le pasan al entrenador como contexto del análisis.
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
/** Una pesada a más de esto de la foto se marca como aproximada (≈). */
const NEAR_DAYS = 7;

const num = (n: number) => n.toLocaleString(getLocale(), { maximumFractionDigits: 1 });
const timeOf = (day: string) => parseISO(day).getTime();
const DAY_MS = 86_400_000;
const round = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

/**
 * Las fotos de una postura de dos en dos. Fijas arriba, con la fecha dentro (arriba a la izquierda) y el peso de esa semana
 * (abajo a la derecha); debajo, el botón del análisis del entrenador y, cuando lo hay, el análisis en su lugar.
 */
export function StudyCompare({
  pose,
  title,
  photos,
  consented,
  onChangeDay,
  onClose,
}: {
  pose: StudyPose;
  title: string;
  /** Las de esta postura, de la más antigua a la más reciente (dos como mínimo). */
  photos: StudyPhoto[];
  /** Ha aceptado el texto actual del Estudio (sin eso no se ofrece el análisis del entrenador). */
  consented: boolean;
  /** Cambia el día de una foto; devuelve si se guardó. */
  onChangeDay: (photoId: string, day: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, MaxContentWidth);
  const half = width / 2;
  const { byId } = useExercises();
  const { sessions } = useAllSessions();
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
    const from = new Date(timeOf(addDays(oldest, -NEAR_DAYS * 4))).toISOString();
    api
      .get<WeightEntry[]>(`/me/weights?from=${encodeURIComponent(from)}&to=${encodeURIComponent(new Date().toISOString())}`)
      .then(setWeights)
      .catch(() => {});
  }, [oldest]);

  /** El peso de cada foto: la pesada más cercana a su día, siempre (aproximada con ≈ si queda a más de una semana). */
  const weightOf = useMemo(() => {
    const entries = weights.map((w) => ({ time: new Date(w.date).getTime(), kg: w.weightKg }));
    return (day: string): { kg: number; approx: boolean } | null => {
      if (entries.length === 0) return null;
      const noon = timeOf(day) + DAY_MS / 2;
      let best = entries[0];
      for (const entry of entries) if (Math.abs(entry.time - noon) < Math.abs(best.time - noon)) best = entry;
      return { kg: best.kg, approx: Math.abs(best.time - noon) > NEAR_DAYS * DAY_MS };
    };
  }, [weights]);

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

  /** Lo que se le cuenta al entrenador de las dos fotos que se ven (calculado aquí, no por la IA). */
  const facts = useMemo<StudyFacts>(() => {
    const pair = [left, right];
    return {
      weightKg: [round(weightOf(left.day)?.kg ?? left.weightKg), round(weightOf(right.day)?.kg ?? right.weightKg)],
      lifts: lifts
        .map(({ name, points }) => {
          const unit: 'kg' | 'reps' = points.some((p) => p.bestKg > 0) ? 'kg' : 'reps';
          const daily = points
            .map((p) => ({ day: isoOf(new Date(p.date)), value: unit === 'kg' ? p.bestKg : p.bestReps }))
            .filter((p) => p.value > 0);
          const around = (day: string) => {
            const from = addDays(day, -BEFORE_DAYS);
            const to = addDays(day, AFTER_DAYS);
            const values = daily.filter((p) => p.day >= from && p.day <= to).map((p) => p.value);
            return values.length > 0 ? Math.max(...values) : null;
          };
          return { name, unit, values: [round(around(pair[0].day)), round(around(pair[1].day))] as [number | null, number | null] };
        })
        .filter((lift) => lift.values[0] !== null || lift.values[1] !== null),
    };
  }, [left, right, weightOf, lifts]);

  const analysis = useStudyAnalysis(left, right, facts, consented);
  const [reading, setReading] = useState(false);

  // «Espalda · puños en la cintura» → título «Espalda» y debajo «Puños en la cintura».
  const [heading, detail] = title.split(' · ');

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Screen
          stacked
          scroll={false}
          onBack={onClose}
          title={heading}
          subtitle={detail ? detail.charAt(0).toUpperCase() + detail.slice(1) : undefined}>
          <View style={styles.fill}>
            {/* Las fotos, fijas arriba y a todo lo ancho; solo se deslizan de lado para ver otras parejas. */}
            <View style={styles.bleed}>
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
                <View style={styles.photos}>
                  {photos.map((photo) => {
                    const weight = weightOf(photo.day);
                    return (
                      <View key={photo.id} style={[{ width: half }, { scrollSnapAlign: 'start' } as object]}>
                        <FramedPhoto photo={photo} crop={photo.crop} width={half} />
                        {/* La fecha arriba a la izquierda y el peso abajo a la derecha: ahí nunca hay nada que tapar. */}
                        <DateTap
                          value={photo.day}
                          label={t.studyCompare.changeThePhotoS}
                          onPick={(day) => void onChangeDay(photo.id, day)}
                          style={[styles.pill, styles.date, { backgroundColor: theme.background }]}>
                          <ThemedText type="smallBold">{formatDay(photo.day)}</ThemedText>
                        </DateTap>
                        {weight ? (
                          <View pointerEvents="none" style={[styles.pill, styles.weight, { backgroundColor: theme.background }]}>
                            <ThemedText type="smallBold">
                              {t.studyCompare.kg(weight.approx ? '≈ ' : '', num(weight.kg))}
                            </ThemedText>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>

            {/* Debajo, el botón o, cuando lo hay, el resumen del análisis con «Leer más». */}
            <StudyAiPanel analysis={analysis} onReadMore={() => setReading(true)} />
          </View>
        </Screen>
        {/* El análisis entero, encima de todo (dentro de este mismo Modal: dos Modal hermanos fallan en iOS). */}
        {reading && analysis.comparison?.status === 'done' ? (
          <StudyAnalysisDetail analysis={analysis} onClose={() => setReading(false)} />
        ) : null}
        {/* Mientras mira las fotos, el icono del entrenador se pone a pensar y lo dice (el del layout queda tapado por esta pantalla). */}
        <CoachPresence active={analysis.running} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bleed: { marginHorizontal: -Spacing.four },
  photos: { flexDirection: 'row' },
  pill: { position: 'absolute', borderRadius: Radius.control, paddingHorizontal: Spacing.two + 2, paddingVertical: 2, overflow: 'hidden', opacity: 0.92 },
  date: { top: Spacing.two, left: Spacing.two },
  weight: { bottom: Spacing.two, right: Spacing.two },
});
