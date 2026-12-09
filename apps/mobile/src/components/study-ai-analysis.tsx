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

/**
 * El análisis del entrenador de las dos fotos que se ven. Solo lo pide el usuario con el botón; el resultado queda
 * guardado y se vuelve a enseñar al abrir la misma pareja. Sin IA en el plan, no sale nada.
 */
export function StudyAiAnalysis({ before, after, facts, consented }: { before: StudyPhoto; after: StudyPhoto; facts: StudyFacts; consented: boolean }) {
  const theme = useTheme();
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
  const running = comparison?.status === 'running';
  useEffect(() => {
    if (!running) return;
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
  }, [running, before.id, after.id]);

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

  // Sin IA en el plan (o sin saberlo aún) no se ofrece.
  if (!consented || !usage || usage.capTokens === 0) return null;

  if (!comparison || (comparison.status === 'error' && !asking)) {
    return (
      <View style={styles.wrap}>
        {comparison?.status === 'error' ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            No he podido analizar las fotos esta vez.
          </ThemedText>
        ) : null}
        <HoldButton
          tone="ai"
          title={comparison ? 'Intentarlo de nuevo' : 'Pedir análisis al entrenador'}
          caption="Mantén pulsado"
          hint="Mantén pulsado para pedirlo"
          duration={HOLD_LIGHT_MS}
          loading={asking}
          onConfirm={() => void ask(Boolean(comparison))}
        />
        {error ? (
          <ThemedText type="small" style={[styles.center, { color: theme.danger }]}>
            {error}
          </ThemedText>
        ) : null}
        {!comparison ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            Solo mira estas dos fotos cuando tú se lo pides.
          </ThemedText>
        ) : null}
      </View>
    );
  }

  if (comparison.status === 'running') {
    return (
      <View style={styles.wrap}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          El entrenador está mirando tus fotos…
        </ThemedText>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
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
      {error ? (
        <ThemedText type="small" style={[styles.center, { color: theme.danger }]}>
          {error}
        </ThemedText>
      ) : null}
      {comparison.runsLeft > 0 ? (
        <HoldButton
          tone="ai"
          title="Volver a analizar"
          caption="Mantén pulsado"
          hint="Mantén pulsado para analizar de nuevo"
          duration={HOLD_LIGHT_MS}
          loading={asking}
          onConfirm={() => void ask(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.two },
  center: { textAlign: 'center' },
  zone: { flexDirection: 'row', gap: Spacing.two },
  mark: { width: 20, textAlign: 'center' },
  zoneText: { flex: 1 },
});
