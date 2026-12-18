'use no memo';

import { aiTier, type AiPlan, type AiTier } from '@trainer/shared';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCoach } from '@/lib/coach';
import { getLocale } from '@/lib/language';
import { tr, useT } from '@/i18n';

const PLAN_LABEL: Record<AiPlan, string> = {
  get gratis() {
    return tr().coachUsageCard.planFree;
  },
  get prueba() {
    return tr().coachUsageCard.planTrial;
  },
  pro: 'Pro',
  legacy: 'Legacy',
};

/** Qué se le dice al usuario en cada tramo de uso (A normal, B amarillo, C rojo). */
const TIER_TEXT: Record<AiTier, string> = {
  get a() {
    return tr().coachUsageCard.mostlySonnetUse;
  },
  get b() {
    return tr().coachUsageCard.aMixOfSonnet;
  },
  get c() {
    return tr().coachUsageCard.youReRunningOut;
  },
};

const number = (n: number) => n.toLocaleString(getLocale());

/** «noviembre de 2026» a partir de «2026-11». */
function monthLabel(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' });
}

/**
 * Cuánta IA se ha usado este mes: tokens frente al tope del plan (la suma de todos los modelos) y mensajes. El coste y el
 * reparto exacto entre Haiku y Sonnet solo los ve el administrador, en Admin; el usuario ve en qué tramo está (A, B o C). Los números los calcula el servidor (`GET /coach/usage`).
 */
export function CoachUsageCard() {
  const t = useT();
  const theme = useTheme();
  const { usage, refreshUsage } = useCoach();
  // Escuchar respuestas también gasta: se pide de nuevo al abrir la tarjeta.
  useEffect(() => {
    void refreshUsage();
  }, [refreshUsage]);
  if (!usage) return null;

  const hasAccess = usage.capTokens > 0;
  const share = hasAccess ? Math.min(1, usage.totalTokens / usage.capTokens) : 0;
  const tier = aiTier(usage.totalTokens, usage.capTokens);
  const tierColor = tier === 'c' ? theme.danger : tier === 'b' ? theme.amber : theme.teal;
  // Con una API anterior no llegan los datos de la voz.
  const voiceCap = usage.voiceCapChars ?? 0;
  const voiceShare = voiceCap > 0 ? Math.min(1, usage.voiceChars / voiceCap) : 0;

  return (
    <Card>
      <View style={styles.header}>
        <ThemedText type="smallBold">{t.coachUsageCard.aiUsage}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t.coachUsageCard.plan(PLAN_LABEL[usage.plan])}
        </ThemedText>
      </View>

      {hasAccess ? (
        <>
          <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
            <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: tierColor }]} />
          </View>
          <ThemedText type="small">
            {t.coachUsageCard.ofTokensIn(number(usage.totalTokens), number(usage.capTokens), monthLabel(usage.month))}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t.coachUsageCard.inputOutput(usage.calls, usage.calls === 1 ? 'mensaje' : 'mensajes', number(usage.inputTokens), number(usage.outputTokens))}
          </ThemedText>
          <ThemedText type="small" style={tier === 'c' ? { color: theme.danger } : tier === 'b' ? { color: theme.amberDeep } : undefined}>
            {TIER_TEXT[tier]}
          </ThemedText>
          {share >= 1 ? <ThemedText type="small">{t.coachUsageCard.youVeReachedThe}</ThemedText> : null}

          {voiceCap > 0 ? (
            <>
              <View style={[styles.track, styles.voice, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.fill, { width: `${voiceShare * 100}%`, backgroundColor: voiceShare >= 1 ? theme.amber : theme.sky }]} />
              </View>
              <ThemedText type="small">
                {t.coachUsageCard.ofVoiceCharacters(number(usage.voiceChars), number(voiceCap))}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {voiceShare >= 1 ? t.coachUsageCard.usedUpUntilThe : t.coachUsageCard.whenUsedUpIt}
              </ThemedText>
            </>
          ) : null}
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.coachUsageCard.yourPlanDoesnT}
        </ThemedText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  voice: { marginTop: Spacing.two },
});
