import { StyleSheet, View } from 'react-native';

import { HoldButton } from '@/components/hold-button';
import { PlanView, planStatusText } from '@/components/plan-view';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCoachPlan } from '@/lib/coach-plan';
import { usePlanPhotosAllowed } from '@/lib/plan-photos-allowed';
import { useT } from '@/i18n';

/** «Mi plan» en Yo > Ficha técnica: el plan hasta una fecha que acordó con el entrenador. Se cambia hablando con él. */
export function PlanSection() {
  const t = useT();
  const theme = useTheme();
  const { plan, loaded, remove } = useCoachPlan();
  const photos = usePlanPhotosAllowed();
  if (!loaded) return null;
  if (!plan) {
    return (
      <View style={[styles.card, { borderColor: theme.skySoft }]}>
        <ThemedText type="smallBold" style={{ color: theme.aiText }}>
          {t.planSection.myPlan}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t.planSection.youDonTHave}
        </ThemedText>
      </View>
    );
  }
  return (
    <View style={[styles.card, { borderColor: theme.skySoft }]}>
      <ThemedText type="smallBold" style={{ color: theme.aiText }}>
        {t.planSection.myPlan}
      </ThemedText>
      <ThemedText type="subtitle" style={styles.goal}>
        {plan.goal}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {planStatusText(plan, photos)}
      </ThemedText>
      <PlanView plan={plan} />
      <ThemedText type="small" themeColor="textSecondary">
        {t.planSection.toChangeItAsk}
      </ThemedText>
      <HoldButton title={t.planSection.removePlan} caption={t.planSection.hold} hint={t.planSection.holdToRemoveThe} tone="quiet" onConfirm={() => void remove()} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  goal: { fontSize: 20, lineHeight: 26 },
});
