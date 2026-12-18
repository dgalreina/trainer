import type { CoachReview, CoachReviewSuggestion } from '@trainer/shared';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useT } from '@/i18n';

/**
 * Las mejoras que el entrenador dejó la última vez que hiciste esta rutina. Son solo texto: las quitas con el tic y no
 * vuelven a salir; si no tocas nada, siguen ahí. El entrenador no necesita saber si las cumpliste: lo ve en tu entreno. Sin mejoras (o sin IA), no hay nada. Las de un ejercicio
 * salen dentro de ese ejercicio (`ExerciseReview`) y las generales, arriba (`ReviewCard`).
 */
export function useRoutineReview(routineId: string) {
  const [review, setReview] = useState<CoachReview | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<CoachReview | null>(`/coach/reviews/pending?routineId=${encodeURIComponent(routineId)}`)
      .then((r) => !cancelled && setReview(r))
      // Sin conexión o sin IA: simplemente no hay mejoras.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [routineId]);

  const resolve = useCallback(
    (suggestionId: string, status: 'dismissed') => {
      if (!review) return;
      const reviewId = review.id;
      // Desaparece al instante; si el servidor falla, vuelve a salir la próxima vez que se abra.
      setReview((r) => (r ? { ...r, suggestions: r.suggestions.filter((s) => s.id !== suggestionId) } : r));
      api.post(`/coach/reviews/${reviewId}/suggestions/${suggestionId}`, { status }).catch(() => {});
    },
    [review],
  );

  return { suggestions: review?.suggestions ?? [], resolve };
}

type Resolve = (suggestionId: string, status: 'dismissed') => void;

function SuggestionRow({ suggestion, resolve }: { suggestion: CoachReviewSuggestion; resolve: Resolve }) {
  const t = useT();
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <ThemedText type="small" style={styles.text}>
        {suggestion.text}
      </ThemedText>
      <Pressable accessibilityRole="button" accessibilityLabel={t.reviewCard.remove} onPress={() => resolve(suggestion.id, 'dismissed')} hitSlop={8} style={styles.button}>
        <ThemedText type="smallBold" style={{ fontSize: 13, color: theme.skyDeep }}>
          ✓
        </ThemedText>
      </Pressable>
    </View>
  );
}

/** Las mejoras generales (las que no son de un ejercicio concreto), arriba del entreno. */
export function ReviewCard({ suggestions, resolve }: { suggestions: CoachReviewSuggestion[]; resolve: Resolve }) {
  const t = useT();
  const theme = useTheme();
  if (suggestions.length === 0) return null;
  return (
    <Card tone="skySoft">
      <ThemedText type="smallBold" style={{ color: theme.aiText }}>
        {t.reviewCard.improvementsFromYourCoach}
      </ThemedText>
      {suggestions.map((s) => (
        <SuggestionRow key={s.id} suggestion={s} resolve={resolve} />
      ))}
    </Card>
  );
}

/** Las mejoras de un ejercicio, dentro de su tarjeta: se ven justo cuando vas a hacerlo. */
export function ExerciseReview({ suggestions, resolve }: { suggestions: CoachReviewSuggestion[]; resolve: Resolve }) {
  const theme = useTheme();
  if (suggestions.length === 0) return null;
  return (
    <View style={[styles.exercise, { backgroundColor: theme.skySoft }]}>
      {suggestions.map((s) => (
        <SuggestionRow key={s.id} suggestion={s} resolve={resolve} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  text: { flex: 1 },
  button: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  exercise: { borderRadius: 16, paddingVertical: Spacing.one, paddingLeft: Spacing.three, paddingRight: Spacing.one, gap: Spacing.one },
});
