import { STUDY_ZONE_LABELS, type StudyChange, type StudyComparison, type StudyFacts, type StudyPhoto } from '@trainer/shared';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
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
 * Lo que hay bajo las fotos: el botón de pedir el análisis y, cuando lo hay, el análisis EN SU LUGAR (se recorre con el
 * dedo; al final, «Volver a analizar»). Mientras mira las fotos, el icono del entrenador lo dice (`CoachPresence`).
 */
export function StudyAiPanel({ analysis }: { analysis: StudyAnalysis }) {
  const theme = useTheme();
  const { comparison, running, error, ask } = analysis;
  if (!analysis.available) return null;
  const done = comparison?.status === 'done';
  const retry = comparison?.status === 'error';

  const button = (title: string) => (
    <HoldButton
      tone="ai"
      title={title}
      caption="Mantén pulsado"
      hint="Mantén pulsado para pedirlo"
      duration={HOLD_LIGHT_MS}
      loading={running}
      onConfirm={() => void ask(Boolean(comparison))}
    />
  );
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
        {button(retry ? 'Intentarlo de nuevo' : 'Pedir análisis al entrenador')}
        {errorText}
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <Card tone="skySoft">
        <ThemedText type="smallBold">Lo que aprecia el entrenador</ThemedText>
        <ThemedText type="small">{comparison.summary}</ThemedText>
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
      </Card>
      {errorText}
      {/* Al final del análisis se puede rehacer (con un tope diario). */}
      {comparison.runsLeft > 0 ? button('Volver a analizar') : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingTop: Spacing.three, paddingBottom: Spacing.five, gap: Spacing.three },
  center: { textAlign: 'center' },
  zone: { flexDirection: 'row', gap: Spacing.two },
  mark: { width: 20, textAlign: 'center' },
  zoneText: { flex: 1 },
});
