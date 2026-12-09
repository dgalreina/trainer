import { STUDY_ZONE_LABELS, type StudyChange, type StudyComparison, type StudyFacts, type StudyPhoto } from '@trainer/shared';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { FadingScroll } from '@/components/fading-scroll';
import { Screen } from '@/components/screen';
import { HOLD_LIGHT_MS, HoldButton } from '@/components/hold-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError, api } from '@/lib/api';
import { useCoach } from '@/lib/coach';

const CHANGE_MARK: Record<StudyChange, string> = { more: '▲', slightly_more: '△', same: '=', slightly_less: '▽', less: '▼', unclear: '?' };
const CHANGE_LABEL: Record<StudyChange, string> = {
  more: 'Más marcado',
  slightly_more: 'Algo más marcado',
  same: 'Igual',
  slightly_less: 'Algo menos marcado',
  less: 'Menos marcado',
  unclear: 'No se aprecia',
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
        setError(e instanceof ApiError ? e.message : 'No se pudo pedir el análisis. Prueba de nuevo.');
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
            {comparison?.unavailable ? 'El entrenador no está disponible ahora mismo. Prueba más tarde.' : 'No he podido analizar las fotos esta vez.'}
          </ThemedText>
        ) : null}
        <AskButton analysis={analysis} title={retry ? 'Intentarlo de nuevo' : 'Pedir análisis al entrenador'} />
        {errorText}
      </View>
    );
  }

  return (
    <View style={styles.read}>
      <FadingScroll mask scrollEnabled={false} containerStyle={styles.summary}>
        <ThemedText type="default">{comparison.summary}</ThemedText>
      </FadingScroll>
      <Pressable accessibilityRole="button" accessibilityLabel="Leer el análisis entero" onPress={onReadMore} hitSlop={8} style={styles.more}>
        <ThemedText type="smallBold" style={{ color: theme.primaryText }}>
          Leer más
        </ThemedText>
      </Pressable>
    </View>
  );
}

function AskButton({ analysis, title }: { analysis: StudyAnalysis; title: string }) {
  return (
    <HoldButton
      tone="ai"
      title={title}
      caption="Mantén pulsado"
      hint="Mantén pulsado para pedirlo"
      duration={HOLD_LIGHT_MS}
      loading={analysis.running}
      onConfirm={() => void analysis.ask(Boolean(analysis.comparison))}
    />
  );
}

/** El análisis entero, a pantalla completa: resumen, zonas y aviso, y al final el botón de volver a analizar. */
export function StudyAnalysisDetail({ analysis, onClose }: { analysis: StudyAnalysis; onClose: () => void }) {
  const theme = useTheme();
  const { comparison, error } = analysis;
  if (comparison?.status !== 'done') return null;
  return (
    <Screen stacked onBack={onClose} title="Análisis">
      <Card tone="skySoft">
        <ThemedText type="smallBold">Lo que aprecia el entrenador</ThemedText>
        <ThemedText type="default">{comparison.summary}</ThemedText>
        {comparison.zones?.map((z) => (
          <View key={z.zone} style={styles.zone}>
            <ThemedText type="smallBold" style={[styles.mark, { color: z.change === 'more' || z.change === 'slightly_more' ? theme.aiText : theme.textSecondary }]}>
              {CHANGE_MARK[z.change]}
            </ThemedText>
            <View style={styles.zoneText}>
              <ThemedText type="smallBold">
                {STUDY_ZONE_LABELS[z.zone]} <ThemedText type="small" themeColor="textSecondary">· {CHANGE_LABEL[z.change]}</ThemedText>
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
          Son indicios, no medidas: la luz, la postura y el día influyen.
        </ThemedText>
        {error ? (
          <ThemedText type="small" style={[styles.center, { color: theme.danger }]}>
            {error}
          </ThemedText>
        ) : null}
        {/* Al final del análisis se puede rehacer (con un tope diario). */}
        {comparison.runsLeft > 0 ? <AskButton analysis={analysis} title="Volver a analizar" /> : null}
      </Card>
    </Screen>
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
  more: { alignSelf: 'center', paddingVertical: Spacing.two },
});
