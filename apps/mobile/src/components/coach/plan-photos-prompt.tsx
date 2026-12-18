'use no memo';

import type { StudyOverview } from '@trainer/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/coach/proposal-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useCoach } from '@/lib/coach';
import { addDays, todayISO } from '@/lib/dates';
import { requestMeSection } from '@/lib/me-section';
import { deleteItem, getItem, setItem } from '@/lib/storage';
import { useT } from '@/i18n';

/** El plan recién guardado por el que todavía no se ha contestado a la pregunta de las fotos. */
const KEY = 'trainer.plan-photos.ask';
/** Con fotos más recientes que esto ya hay punto de partida. */
const RECENT_DAYS = 14;

/** Se llama al guardar un plan: solo entonces se pregunta, y una sola vez. */
export function askForPlanPhotos(proposalId: string): Promise<void> {
  return setItem(KEY, proposalId);
}

/**
 * Tras guardar un plan, invita (sin obligar) a hacer las fotos de partida en el Estudio. No sale a menores ni a quien ya
 * tiene fotos recientes; contestada una vez, no vuelve.
 */
export function PlanPhotosPrompt({ proposalId }: { proposalId: string }) {
  const t = useT();
  const theme = useTheme();
  const { setOpen } = useCoach();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if ((await getItem(KEY)) !== proposalId) return;
      const study = await api.get<StudyOverview>('/me/study');
      const since = addDays(todayISO(), -RECENT_DAYS);
      if (!cancelled && study.eligibility !== 'underage' && !study.photos.some((p) => p.day >= since)) setVisible(true);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [proposalId]);

  if (!visible) return null;

  function answer(takePhotos: boolean) {
    setVisible(false);
    void deleteItem(KEY);
    if (!takePhotos) return;
    setOpen(false);
    requestMeSection('estudio');
    router.navigate('/yo');
  }

  return (
    <View style={[styles.box, { backgroundColor: theme.tealSoft }]}>
      <ThemedText type="smallBold">{t.planPhotosPrompt.doYouWantTo}</ThemedText>
      <ThemedText type="small">{t.planPhotosPrompt.theyLlBeUsed}</ThemedText>
      <View style={styles.row}>
        <ActionButton label={t.planPhotosPrompt.takeThePhotos} onPress={() => answer(true)} />
        <ActionButton label={t.planPhotosPrompt.notNow} kind="secondary" onPress={() => answer(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: Radius.control, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
});
