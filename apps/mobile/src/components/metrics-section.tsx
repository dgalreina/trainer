'use no memo';

import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ExerciseList } from '@/components/exercise-progress';
import { ThemedText } from '@/components/themed-text';
import { WeightTrendSection } from '@/components/weight-trend';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMe } from '@/lib/me';
import { getItem, setItem } from '@/lib/storage';
import { getLocale } from '@/lib/language';
import { useT } from '@/i18n';

const OPEN_KEY = 'trainer.metrics.open';

/**
 * «Métricas»: el peso y los ejercicios en la misma página, cada uno en un apartado que se abre y se cierra, sin tarjetas
 * alrededor para aprovechar el ancho. El peso, que es lo que más se mira, sale abierto; se recuerda cómo se dejó.
 */
export function MetricsSection() {
  const t = useT();
  const { latestWeight } = useMe();
  const [open, setOpen] = useState({ weight: true, exercises: false });

  useEffect(() => {
    void getItem(OPEN_KEY).then((saved) => {
      try {
        if (saved) setOpen((current) => ({ ...current, ...JSON.parse(saved) }));
      } catch {
        // Sin lo guardado, los valores por defecto.
      }
    });
  }, []);
  const toggle = (key: 'weight' | 'exercises') =>
    setOpen((current) => {
      const next = { ...current, [key]: !current[key] };
      void setItem(OPEN_KEY, JSON.stringify(next));
      return next;
    });

  return (
    <View>
      <Section
        title={t.metricsSection.weight}
        aside={latestWeight ? `${latestWeight.weightKg.toLocaleString(getLocale(), { maximumFractionDigits: 1 })} kg` : null}
        open={open.weight}
        onToggle={() => toggle('weight')}>
        <WeightTrendSection />
      </Section>
      <Section title={t.metricsSection.exercises} open={open.exercises} onToggle={() => toggle('exercises')}>
        <ExerciseList />
      </Section>
    </View>
  );
}

function Section({ title, aside, open, onToggle, children }: { title: string; aside?: string | null; open: boolean; onToggle: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.section, { borderBottomColor: theme.backgroundSelected }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title} onPress={onToggle} style={styles.head}>
        <ThemedText style={styles.title}>{title}</ThemedText>
        {aside ? (
          <ThemedText type="smallBold" themeColor="textSecondary">
            {aside}
          </ThemedText>
        ) : null}
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Path d="M9 5l7 7-7 7" stroke={theme.textSecondary} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderBottomWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  title: { flex: 1, fontSize: 20, fontWeight: '700' },
  body: { paddingBottom: Spacing.four, gap: Spacing.three },
});
