'use no memo';

import { muscleVolume, type Training, type TrainingAnalysis } from '@trainer/shared';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RichText } from '@/components/coach/rich-text';
import { TrainingRadar } from '@/components/coach/training-radar';
import { HOLD_LIGHT_MS, HoldButton } from '@/components/hold-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { ApiError, api } from '@/lib/api';
import { useCoach } from '@/lib/coach';
import { useExercises } from '@/lib/exercises';

/** Cada cuánto se pregunta por el resultado mientras el entrenador lo escribe. */
const POLL_MS = 2000;

/**
 * Lo que va al final de un entrenamiento: la gráfica de series por músculo (la calcula la app, sin IA) y, si el plan tiene
 * IA, el botón para que el entrenador lo analice. El análisis queda guardado.
 */
export function TrainingAnalysisSection({ training }: { training: Training }) {
  const t = useT();
  const theme = useTheme();
  const { byId } = useExercises();
  const { usage } = useCoach();
  const [analysis, setAnalysis] = useState<TrainingAnalysis | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const volume = muscleVolume(training.routines, (id) => byId.get(id)?.category);
  const hasSets = volume.other > 0 || Object.values(volume.sets).some((n) => n > 0);
  const hasAi = (usage?.capTokens ?? 0) > 0;
  const path = `/coach/trainings/${training.id}/analysis`;
  // Al cambiar las rutinas se vuelve a preguntar: el servidor dice si el análisis se ha quedado antiguo.
  const shape = JSON.stringify(training.routines);

  const load = useCallback(
    () => api.get<{ analysis: TrainingAnalysis | null }>(path).then((r) => setAnalysis(r.analysis)),
    [path],
  );

  useEffect(() => {
    if (hasAi) void load().catch(() => {});
  }, [hasAi, load, shape]);

  const running = analysis?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load().catch(() => {}), POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  async function ask() {
    setAsking(true);
    setError(null);
    try {
      setAnalysis(await api.post<TrainingAnalysis>(path, {}));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.trainingRadar.couldnTAsk);
    } finally {
      setAsking(false);
    }
  }

  if (!hasSets) return null;
  const busy = asking || running;
  const text = analysis?.text;
  const offer = !text || analysis?.outdated || busy;

  return (
    <View style={styles.section}>
      <TrainingRadar chart={{ trainings: [{ name: training.name, ...volume }] }} />
      {hasAi ? (
        <>
          {text ? (
            <View style={[styles.analysis, { backgroundColor: theme.skySoft }]}>
              <ThemedText type="smallBold" style={{ color: theme.aiText }}>
                {t.trainingRadar.coachSays}
              </ThemedText>
              {analysis?.outdated ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {t.trainingRadar.outdated}
                </ThemedText>
              ) : null}
              <RichText text={text} />
            </View>
          ) : null}
          {analysis?.status === 'error' && !busy ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {analysis.unavailable ? t.trainingRadar.unavailable : t.trainingRadar.failed}
            </ThemedText>
          ) : null}
          {offer || analysis?.status === 'error' ? (
            <HoldButton
              tone="ai"
              title={busy ? t.trainingRadar.analysing : text ? t.trainingRadar.analyseAgain : t.trainingRadar.analyse}
              caption={t.trainingRadar.hold}
              hint={t.trainingRadar.holdHint}
              duration={HOLD_LIGHT_MS}
              loading={busy}
              onConfirm={() => void ask()}
            />
          ) : null}
          {error ? (
            <ThemedText type="small" style={[styles.center, { color: theme.danger }]}>
              {error}
            </ThemedText>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.three },
  analysis: { borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  center: { textAlign: 'center' },
});
