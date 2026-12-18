'use no memo';

import { type StudyChange, type StudyComparison, type StudyFacts, type StudyPhoto } from '@trainer/shared';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadingScroll } from '@/components/fading-scroll';
import { HOLD_LIGHT_MS, HoldButton } from '@/components/hold-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError, api } from '@/lib/api';
import { useCoach } from '@/lib/coach';
import { tr, useT } from '@/i18n';

const CHANGE_MARK: Record<StudyChange, string> = { more: '▲', slightly_more: '△', same: '=', slightly_less: '▽', less: '▼', unclear: '?' };
const CHANGE_LABEL: Record<StudyChange, string> = {
  get more() {
    return tr().studyAiAnalysis.moreDefined;
  },
  get slightly_more() {
    return tr().studyAiAnalysis.somewhatMoreDefined;
  },
  get same() {
    return tr().studyAiAnalysis.same;
  },
  get slightly_less() {
    return tr().studyAiAnalysis.somewhatLessDefined;
  },
  get less() {
    return tr().studyAiAnalysis.lessDefined;
  },
  get unclear() {
    return tr().studyAiAnalysis.notVisible;
  },
};

/** Cada cuánto se pregunta por el resultado mientras el entrenador mira las fotos. */
const POLL_MS = 2000;

export interface StudyAnalysis {
  /** El plan tiene IA y se ha aceptado el texto actual: se ofrece el análisis. */
  available: boolean;
  comparison: StudyComparison | null;
  /** El entrenador está mirando las fotos (o se acaba de pedir). */
  running: boolean;
  error: string | null;
  ask: (again: boolean) => Promise<void>;
}

/**
 * El análisis del entrenador de las dos fotos que se ven. Solo lo pide el usuario; el resultado queda guardado y se vuelve
 * a enseñar al abrir la misma pareja. Sin IA en el plan, no se ofrece nada. El botón (`StudyAiButton`) y el resultado
 * (`StudyAiResult`) van en sitios distintos de la pantalla y comparten este estado.
 */
export function useStudyAnalysis(before: StudyPhoto, after: StudyPhoto, facts: StudyFacts, consented: boolean): StudyAnalysis {
  const t = useT();
  const { usage } = useCoach();
  const [stored, setComparison] = useState<StudyComparison | null>(null);
  // Una respuesta que llega tarde de otra pareja de fotos no se pinta bajo las actuales.
  const comparison = stored && stored.beforeId === before.id && stored.afterId === after.id ? stored : null;
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Al cambiar de pareja se busca lo que ya hubiera guardado.
  useEffect(() => {
    let cancelled = false;
    setComparison(null);
    setAsking(false);
    setError(null);
    api
      .get<{ comparison: StudyComparison | null }>(`/me/study/comparisons?before=${before.id}&after=${after.id}`)
      .then((r) => !cancelled && setComparison(r.comparison))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [before.id, after.id]);

  // Mientras está en marcha, se pregunta cada poco.
  const serverRunning = comparison?.status === 'running';
  useEffect(() => {
    if (!serverRunning) return;
    let cancelled = false;
    const timer = setInterval(() => {
      api
        .get<{ comparison: StudyComparison | null }>(`/me/study/comparisons?before=${before.id}&after=${after.id}`)
        .then((r) => !cancelled && setComparison(r.comparison))
        .catch(() => {});
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [serverRunning, before.id, after.id]);

  const ask = useCallback(
    async (again: boolean) => {
      setAsking(true);
      setError(null);
      try {
        setComparison(await api.post<StudyComparison>('/me/study/comparisons', { beforeId: before.id, afterId: after.id, facts, again }));
      } catch (e) {
        setError(e instanceof ApiError ? e.message : t.studyAiAnalysis.couldnTRequestThe);
      } finally {
        setAsking(false);
      }
    },
    [before.id, after.id, facts],
  );

  return {
    available: consented && Boolean(usage) && (usage?.capTokens ?? 0) > 0,
    comparison,
    running: asking || serverRunning,
    error,
    ask,
  };
}

/**
 * Lo que se ve bajo las fotos. Sin análisis: el botón. Con él: el resumen como texto limpio a todo el ancho (sin tarjeta), que
 * se corta con un difuminado si no cabe, y «Leer más», que abre el análisis entero (`StudyAnalysisDetail`).
 */
export function StudyAiPanel({ analysis, onReadMore }: { analysis: StudyAnalysis; onReadMore: () => void }) {
  const t = useT();
  const theme = useTheme();
  const { comparison, running, error, ask } = analysis;
  if (!analysis.available) return null;
  const done = comparison?.status === 'done';
  const retry = comparison?.status === 'error';

  const errorText = error ? (
    <ThemedText type="small" style={[styles.center, { color: theme.danger }]}>
      {error}
    </ThemedText>
  ) : null;

  if (!done) {
    return (
      <View style={styles.panel}>
        {retry && !running ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {comparison?.unavailable ? t.studyAiAnalysis.theCoachIsnT : t.studyAiAnalysis.iCouldnTAnalyse}
          </ThemedText>
        ) : null}
        <AskButton analysis={analysis} title={retry ? t.studyAiAnalysis.tryAgain : t.studyAiAnalysis.askTheCoachFor} />
        {errorText}
      </View>
    );
  }

  return (
    <View style={styles.read}>
      <FadingScroll mask scrollEnabled={false} containerStyle={styles.summary}>
        <ThemedText type="default">{comparison.summary}</ThemedText>
      </FadingScroll>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.studyAiAnalysis.readTheWholeAnalysis}
          onPress={onReadMore}
          hitSlop={8}
          style={styles.more}>
          <ThemedText type="smallBold" style={{ color: theme.aiText }}>
            {t.studyAiAnalysis.readMore}
          </ThemedText>
        </Pressable>
      </View>
      {errorText}
    </View>
  );
}

function AskButton({ analysis, title }: { analysis: StudyAnalysis; title: string }) {
  const t = useT();
  return (
    <HoldButton
      tone="ai"
      title={title}
      caption={t.studyAiAnalysis.hold}
      hint={t.studyAiAnalysis.holdToRequestIt}
      duration={HOLD_LIGHT_MS}
      loading={analysis.running}
      onConfirm={() => void analysis.ask(Boolean(analysis.comparison))}
    />
  );
}

/** El análisis entero, en una tarjeta por encima de todo, con una ✕ grande para cerrarla. */
export function StudyAnalysisDetail({ analysis, onClose }: { analysis: StudyAnalysis; onClose: () => void }) {
  const t = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { comparison } = analysis;
  if (comparison?.status !== 'done') return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.backdrop, { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.three }]}>
      <Pressable accessibilityLabel={t.studyAiAnalysis.close} style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.skySoft, borderColor: theme.sky }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.studyAiAnalysis.closeTheAnalysis} onPress={onClose} hitSlop={8} style={[styles.close, { backgroundColor: theme.background }]}>
          <ThemedText style={styles.closeMark}>✕</ThemedText>
        </Pressable>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetBody}>
          <ThemedText type="smallBold" style={styles.sheetTitle}>
            {t.studyAiAnalysis.whatTheCoachNotices}
          </ThemedText>
          <ThemedText type="default">{comparison.summary}</ThemedText>
          {comparison.zones?.map((z) => (
            <View key={z.zone} style={styles.zone}>
              <ThemedText type="smallBold" style={[styles.mark, { color: z.change === 'more' || z.change === 'slightly_more' ? theme.aiText : theme.textSecondary }]}>
                {CHANGE_MARK[z.change]}
              </ThemedText>
              <View style={styles.zoneText}>
                <ThemedText type="smallBold">
                  {t.sharedLabels.studyZone[z.zone]} <ThemedText type="small" themeColor="textSecondary">· {CHANGE_LABEL[z.change]}</ThemedText>
                </ThemedText>
                <ThemedText type="small">{z.note}</ThemedText>
              </View>
            </View>
          ))}
          {comparison.caveat ? (
            <ThemedText type="small" themeColor="textSecondary">
              {comparison.caveat}
            </ThemedText>
          ) : null}
          <ThemedText type="small" themeColor="textSecondary">
            {t.studyAiAnalysis.theseAreHintsNot}
          </ThemedText>
          {/* Rehacerlo va al final de la ficha, pequeño (con un tope diario). */}
          {comparison.runsLeft > 0 ? (
            <View style={styles.again}>
              <HoldButton
                compact
                tone="ai"
                title={t.studyAiAnalysis.analyseAgain}
                hint={t.studyAiAnalysis.holdToAnalyseAgain}
                duration={HOLD_LIGHT_MS}
                loading={analysis.running}
                onConfirm={() => void analysis.ask(true)}
              />
            </View>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingTop: Spacing.three, paddingBottom: Spacing.five, gap: Spacing.three },
  center: { textAlign: 'center' },
  zone: { flexDirection: 'row', gap: Spacing.two },
  mark: { width: 20, textAlign: 'center' },
  zoneText: { flex: 1 },
  read: { flex: 1, paddingTop: Spacing.two },
  summary: { flex: 1 },
  actions: { alignItems: 'center', paddingVertical: Spacing.two },
  more: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.four },
  again: { width: 170, alignSelf: 'center', marginTop: Spacing.two },
  backdrop: { backgroundColor: 'rgba(30, 30, 40, 0.35)', paddingHorizontal: Spacing.three, justifyContent: 'center' },
  sheet: { borderRadius: 24, borderWidth: 1, flexShrink: 1, overflow: 'hidden' },
  sheetBody: { padding: Spacing.four, paddingTop: Spacing.six, gap: Spacing.three },
  sheetTitle: { paddingRight: 56 },
  close: { position: 'absolute', top: Spacing.three, right: Spacing.three, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  closeMark: { fontSize: 24, lineHeight: 28, fontWeight: '600' },
});
