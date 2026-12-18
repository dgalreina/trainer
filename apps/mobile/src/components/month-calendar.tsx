'use no memo';

import type { WeightEntry } from '@trainer/shared';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Sheet, SheetTitle } from '@/components/sheet';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllSessions } from '@/lib/all-sessions';
import { api } from '@/lib/api';
import { addDays, formatLongDay, formatMonthYear, isoOf, mondayOf, parseISO, startOfDay, weekdayInitials } from '@/lib/dates';
import { useMe } from '@/lib/me';
import { tr, useT } from '@/i18n';

/** El icono discreto que abre el mes: una hoja de calendario. */
export function MonthButton({ onPress }: { onPress: () => void }) {
  const t = useT();
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.monthCalendar.viewTheMonth}
      hitSlop={8}
      onPress={onPress}
      style={[styles.button, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected }]}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M6 5h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2zM4 10h16M8 3v4M16 3v4"
          stroke={theme.primaryText}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

/** El día 1 del mes que está a `months` meses del de `day`. */
function monthStart(day: string, months = 0): string {
  const date = parseISO(day);
  return isoOf(new Date(date.getFullYear(), date.getMonth() + months, 1));
}

/**
 * El mes entero en una ventana: un punto en los días con entreno y otro en los días con pesada (los mismos
 * colores que sus círculos en la vista del día; la dieta y los pasos están casi siempre y no se marcan).
 * Tocar un día lleva el calendario a él. Se monta solo mientras está abierta, así siempre empieza en el mes
 * del día que se estaba viendo.
 */
export function MonthCalendar({
  day,
  today,
  onSelect,
  onClose,
}: {
  /** El día que se estaba viendo. */
  day: string;
  today: string;
  onSelect: (day: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const [month, setMonth] = useState(() => monthStart(day));
  const { sessions, error: sessionsError } = useAllSessions();
  const { weightsVersion } = useMe();
  const [weights, setWeights] = useState<{ month: string; days: Set<string> } | null>(null);
  const [weightsFailed, setWeightsFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setWeightsFailed(false);
    const from = startOfDay(month).toISOString();
    const to = startOfDay(monthStart(month, 1)).toISOString();
    api
      .get<WeightEntry[]>(`/me/weights?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .then((list) => {
        if (!cancelled) setWeights({ month, days: new Set(list.map((w) => isoOf(new Date(w.date)))) });
      })
      .catch(() => {
        if (!cancelled) setWeightsFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [month, weightsVersion]);

  const trained = useMemo(() => new Set(sessions.map((s) => isoOf(new Date(s.date)))), [sessions]);
  // Mientras llegan las del mes nuevo, no se enseñan las del anterior.
  const weighed = weights?.month === month ? weights.days : null;

  // Semanas enteras, de lunes a domingo; los huecos de otros meses quedan en blanco.
  const weeks = useMemo(() => {
    const next = monthStart(month, 1);
    const rows: (string | null)[][] = [];
    for (let monday = mondayOf(month); monday < next; monday = addDays(monday, 7)) {
      rows.push(weekdayInitials().map((_, i) => addDays(monday, i)).map((d) => (d >= month && d < next ? d : null)));
    }
    return rows;
  }, [month]);

  // La lista de días del calendario abarca unos dos años a cada lado de hoy.
  const canGoBack = month > monthStart(today, -23);
  const canGoOn = month < monthStart(today, 23);
  const title = formatMonthYear(month);

  const arrow = (label: string, path: string, months: number, enabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      hitSlop={8}
      onPress={() => setMonth(monthStart(month, months))}
      style={[styles.arrow, !enabled && styles.off]}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path d={path} stroke={theme.primaryText} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Pressable>
  );

  return (
    <Sheet visible onClose={onClose}>
      <SheetTitle title={t.monthCalendar.calendar} onClose={onClose} />
      <View style={styles.monthRow}>
        {arrow(t.monthCalendar.previousMonth, 'M15 5l-7 7 7 7', -1, canGoBack)}
        <ThemedText type="smallBold">{title.charAt(0).toUpperCase() + title.slice(1)}</ThemedText>
        {arrow(t.monthCalendar.nextMonth, 'M9 5l7 7-7 7', 1, canGoOn)}
      </View>

      <View>
        <View style={styles.week}>
          {weekdayInitials().map((initial, i) => (
            <ThemedText key={i} type="small" themeColor="textSecondary" style={styles.initial}>
              {initial}
            </ThemedText>
          ))}
        </View>
        {weeks.map((week, row) => (
          <View key={row} style={styles.week}>
            {week.map((d, column) =>
              d === null ? (
                <View key={column} style={styles.cell} />
              ) : (
                <Pressable
                  key={column}
                  accessibilityRole="button"
                  accessibilityLabel={[formatLongDay(d), trained.has(d) && tr().sharedLabels.words.workoutDay, weighed?.has(d) && tr().sharedLabels.words.weighInDay]
                    .filter(Boolean)
                    .join(', ')}
                  onPress={() => onSelect(d)}
                  style={styles.cell}>
                  <View
                    style={[
                      styles.number,
                      d === day && { backgroundColor: theme.primarySoft },
                      d === today && { borderWidth: 1, borderColor: theme.primary },
                    ]}>
                    <ThemedText type="small">{Number(d.slice(8))}</ThemedText>
                  </View>
                  <View style={styles.dots}>
                    {trained.has(d) ? <View style={[styles.dot, { backgroundColor: theme.sky }]} /> : null}
                    {weighed?.has(d) ? <View style={[styles.dot, { backgroundColor: theme.textSecondary }]} /> : null}
                  </View>
                </Pressable>
              ),
            )}
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: theme.sky }]} />
        <ThemedText type="small" themeColor="textSecondary">
          {t.monthCalendar.workout}
        </ThemedText>
        <View style={[styles.dot, styles.legendGap, { backgroundColor: theme.textSecondary }]} />
        <ThemedText type="small" themeColor="textSecondary">
          {t.monthCalendar.weight}
        </ThemedText>
      </View>
      {sessionsError || weightsFailed ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.initial}>
          {t.monthCalendar.couldnTLoadAll}
        </ThemedText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...({ boxShadow: '0 2px 10px rgba(0, 0, 0, 0.12)' } as object),
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 40, height: 32, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.3 },
  week: { flexDirection: 'row' },
  initial: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2, minHeight: 46 },
  number: { width: 32, height: 32, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3, height: 6, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: Radius.pill },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.one },
  legendGap: { marginLeft: Spacing.three },
});
