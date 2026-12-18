'use no memo';

import type { PlanProposal } from '@trainer/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { askForPlanPhotos, PlanPhotosPrompt } from '@/components/coach/plan-photos-prompt';
import { ActionButton } from '@/components/coach/proposal-button';
import { PlanView } from '@/components/plan-view';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useCoach } from '@/lib/coach';
import { useCoachPlan } from '@/lib/coach-plan';
import { todayISO } from '@/lib/dates';
import { usePlanPhotosAllowed } from '@/lib/plan-photos-allowed';
import { useT } from '@/i18n';

/**
 * El plan hasta una fecha que propone el entrenador. Nada se guarda hasta pulsar «Guardar mi plan»; las fechas las ha
 * comprobado el código. Una vez guardado, vive en Yo > Ficha técnica y sus días señalados salen en el calendario.
 */
export function PlanProposalCard({ messageId, proposal, onRequestChanges }: { messageId: string; proposal: PlanProposal; onRequestChanges: () => void }) {
  const t = useT();
  const theme = useTheme();
  const { updateProposal } = useCoach();
  const { reload } = useCoachPlan();
  const photos = usePlanPhotosAllowed();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { plan, status } = proposal;

  async function resolve(action: 'accept' | 'reject') {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/coach/proposals/${proposal.id}/${action}`, action === 'accept' ? { startDate: todayISO() } : {});
      if (action === 'accept') await askForPlanPhotos(proposal.id);
      updateProposal(messageId, { ...proposal, status: action === 'accept' ? 'accepted' : 'rejected' });
      if (action === 'accept') await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.planProposalCard.couldnTCompleteIt);
    } finally {
      setBusy(false);
    }
  }

  if (status === 'rejected') {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
        {t.planProposalCard.planDiscarded}
      </ThemedText>
    );
  }

  return (
    <View style={[styles.card, { borderColor: theme.skySoft, backgroundColor: theme.background }]}>
      <ThemedText type="smallBold" style={{ color: theme.aiText }}>
        {status === 'accepted' ? t.planProposalCard.planSaved : t.planProposalCard.planProposed}
      </ThemedText>
      <ThemedText type="smallBold">{plan.goal}</ThemedText>
      <PlanView plan={plan} />
      <ThemedText type="small" themeColor="textSecondary">
        {t.planProposalCard.checkInEvery(photos ? t.planProposalCard.withPhotosFromThe : t.planProposalCard.ofWeightAndMarks, plan.checkEveryWeeks, plan.checkEveryWeeks === 1 ? t.planProposalCard.week : t.planProposalCard.weeks)}
      </ThemedText>
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}
      {status === 'pending' ? (
        <>
          <View style={styles.row}>
            <ActionButton label={t.planProposalCard.saveMyPlan} disabled={busy} onPress={() => void resolve('accept')} />
          </View>
          <View style={styles.row}>
            <ActionButton label={t.planProposalCard.askForChanges} kind="secondary" disabled={busy} onPress={onRequestChanges} />
            <ActionButton label={t.planProposalCard.discard} kind="secondary" disabled={busy} onPress={() => void resolve('reject')} />
          </View>
        </>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t.planProposalCard.youLlFindIt}
          </ThemedText>
          <PlanPhotosPrompt proposalId={proposal.id} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two, maxWidth: '96%', minWidth: '80%' },
  note: { paddingHorizontal: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
});
