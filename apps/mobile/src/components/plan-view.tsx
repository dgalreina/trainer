'use no memo';

import { planDaysBetween, planProgress, type CoachPlan, type PlanPhaseKind } from '@trainer/shared';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { startOfDay, todayISO } from '@/lib/dates';
import { getLocale } from '@/lib/language';
import { tr } from '@/i18n';

/** «12 mar» (con el año si no es este). */
export function shortDay(day: string): string {
  const d = startOfDay(day);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).replace('.', '');
}

/** El plan hasta una fecha: una barra con sus fases (la de hoy resaltada) y debajo cada fase con sus fechas. */
export function PlanView({ plan }: { plan: CoachPlan }) {
  const theme = useTheme();
  const today = todayISO();
  const progress = planProgress(plan, today);
  const colors: Record<PlanPhaseKind, string> = {
    volumen: theme.primary,
    definicion: theme.sky,
    mantenimiento: theme.teal,
    otro: theme.backgroundSelected,
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        {plan.phases.map((p, i) => {
          const days = planDaysBetween(p.startDate, p.endDate) + 1;
          const current = progress.status === 'active' && p.startDate <= today && today <= p.endDate;
          return <View key={i} style={{ flex: days, backgroundColor: colors[p.kind], opacity: progress.status === 'active' ? (current ? 1 : 0.4) : 0.8, borderRadius: 4 }} />;
        })}
      </View>
      {plan.phases.map((p, i) => {
        const current = progress.status === 'active' && p.startDate <= today && today <= p.endDate;
        return (
          <View key={i} style={styles.phase}>
            <View style={[styles.dot, { backgroundColor: colors[p.kind] }]} />
            <View style={styles.phaseText}>
              <ThemedText type={current ? 'smallBold' : 'small'}>{p.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {p.name.toLowerCase() === tr().sharedLabels.phase[p.kind].toLowerCase() ? '' : `${tr().sharedLabels.phase[p.kind]} · `}
                {shortDay(p.startDate)} – {shortDay(p.endDate)}
              </ThemedText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Dónde va el plan hoy, en una o dos líneas. */
export function planStatusText(plan: CoachPlan, photos: boolean): string {
  const p = planProgress(plan, todayISO(), { photos });
  if (p.status === 'upcoming') return tr().planView.startsOn(shortDay(plan.phases[0].startDate));
  if (p.status === 'finished') return tr().planView.thePlanHasEnded;
  const next = p.next ? tr().planView.next(p.next.label.charAt(0).toLowerCase(), p.next.label.slice(1), shortDay(p.next.day)) : '';
  return tr().planView.weekOfDaysLeft(p.phase.name, p.phase.week, p.phase.totalWeeks, p.daysLeft, next);
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  bar: { flexDirection: 'row', height: 10, gap: 2, borderRadius: Radius.pill, overflow: 'hidden' },
  phase: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  phaseText: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
});
