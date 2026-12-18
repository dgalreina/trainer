'use no memo';

import { mealLogDays, type MealLogChange, type MealsProposal } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/coach/proposal-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useCoach } from '@/lib/coach';
import { addDays, startOfDay, todayISO } from '@/lib/dates';
import { notifySessionsChanged } from '@/lib/session-events';
import { getLocale } from '@/lib/language';
import { tr, useT } from '@/i18n';

function dayTitle(day: string): string {
  if (day === todayISO()) return tr().mealLogCard.today;
  if (day === addDays(todayISO(), -1)) return tr().mealLogCard.yesterday;
  const text = startOfDay(day).toLocaleDateString(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const what: Record<MealLogChange['action'], string> = {
  get replace() {
    return tr().mealLogCard.replaced;
  },
  get skip() {
    return tr().mealLogCard.skipped;
  },
  get add() {
    return tr().mealLogCard.added;
  },
};

/**
 * Lo comido que el entrenador va a apuntar en el calendario, a partir de lo que se le ha contado. Nada se guarda hasta
 * pulsar «Guardar»; las calorías las ha calculado la app. La dieta no cambia: solo ese día.
 */
export function MealLogCard({
  messageId,
  proposal,
  onRequestChanges,
}: {
  messageId: string;
  proposal: MealsProposal;
  onRequestChanges: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const router = useRouter();
  const { updateProposal, setOpen: setChatOpen } = useCoach();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { meals, status } = proposal;
  const days = mealLogDays(meals);

  async function resolve(action: 'accept' | 'reject') {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/coach/proposals/${proposal.id}/${action}`, action === 'accept' ? { startDate: days[0] } : {});
      updateProposal(messageId, { ...proposal, status: action === 'accept' ? 'accepted' : 'rejected' });
      if (action === 'accept') notifySessionsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.mealLogCard.couldnTCompleteIt);
    } finally {
      setBusy(false);
    }
  }

  if (status === 'rejected') {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
        {t.mealLogCard.itWasnTSaved}
      </ThemedText>
    );
  }

  return (
    <View style={[styles.card, { borderColor: theme.skySoft, backgroundColor: theme.background }]}>
      <ThemedText type="smallBold" style={{ color: theme.aiText }}>
        {status === 'accepted' ? t.mealLogCard.savedToYourCalendar : t.mealLogCard.toBeLogged}
        {days.length === 1 ? ` · ${dayTitle(days[0])}` : ''}
      </ThemedText>
      {days.map((day) => (
        <View key={day} style={styles.day}>
          {/* Con varios días, cada uno con su apartado; un solo botón de guardar para todos. */}
          {days.length > 1 ? <ThemedText type="smallBold">{dayTitle(day)}</ThemedText> : null}
      {meals.changes.filter((c) => c.day === day).map((change, i) => (
        <View key={i} style={[styles.meal, { backgroundColor: theme.tealSoft }]}>
          <View style={styles.mealHeader}>
            <ThemedText type="smallBold" style={styles.mealName}>
              {change.time} · {change.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {change.action === 'skip' ? tr().mealLogCard.skippedLower : `${change.kcal} kcal`}
            </ThemedText>
          </View>
          {change.action === 'skip' ? null : (
            <ThemedText type="small" themeColor="textSecondary">
              {what[change.action]}: {change.items.map((item) => `${item.foodName} ${item.grams} g`).join(' · ')}
            </ThemedText>
          )}
        </View>
      ))}
        </View>
      ))}
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}
      {status === 'pending' ? (
        <>
          <View style={styles.row}>
            <ActionButton label={t.mealLogCard.save} disabled={busy} onPress={() => void resolve('accept')} />
          </View>
          <View style={styles.row}>
            <ActionButton label={t.mealLogCard.changeSomething} kind="secondary" disabled={busy} onPress={onRequestChanges} />
            <ActionButton label={t.mealLogCard.discard} kind="secondary" disabled={busy} onPress={() => void resolve('reject')} />
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <ActionButton
            label={t.mealLogCard.viewTheCalendar}
            kind="secondary"
            onPress={() => {
              setChatOpen(false);
              router.dismissTo('/calendario');
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two, maxWidth: '96%', minWidth: '80%' },
  note: { paddingHorizontal: Spacing.two },
  day: { gap: Spacing.two },
  meal: { borderRadius: Radius.control, padding: Spacing.two, gap: Spacing.half },
  mealHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  mealName: { flex: 1 },
  row: { flexDirection: 'row', gap: Spacing.two },
});
