'use no memo';

import { balanceZone, PACE_BY_GOAL, paceLevel, weeklyPaceKg, type BalanceZone, type Goal, type PaceLevel } from '@trainer/shared';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { tr, useT } from '@/i18n';

const TRACK_HEIGHT = 3;
/** Transparencia del carril vacío (hex, ≈ 35 %): solo el fondo, para que el relleno conserve su color pleno. */
const TRACK_ALPHA = '59';

const LABELS: Record<BalanceZone, string> = {
  get deficit() {
    return tr().balanceBar.deficit;
  },
  get maintenance() {
    return tr().balanceBar.maintenance;
  },
  get surplus() {
    return tr().balanceBar.surplus;
  },
};

/** «Déficit · -300 kcal»: la zona y la cifra en texto (el color de la barra solo no basta para quien no distingue colores). */
export function BalanceLabel({
  balance,
  burn,
  projected = false,
}: {
  balance: number;
  burn: number;
  /** El día no ha acabado: es lo que saldría a las 24:00 si todo sigue el plan. */
  projected?: boolean;
}) {
  const zone = balanceZone(balance, burn);
  return (
    <ThemedText type="small">
      <ThemedText type="smallBold">{`${LABELS[zone]}${projected ? tr().balanceBar.projected : ''}`}</ThemedText>
      {` · ${balance > 0 ? '+' : ''}${balance} kcal`}
    </ThemedText>
  );
}

/** La barra llega a un extremo con este ritmo (kg por semana) hacia cada lado: el centro es el mantenimiento. */
const BAR_RANGE_KG = 1;
const MARK_HEIGHT = 9;
const DOT_SIZE = 8;

const PACE_COLORS = {
  maintenance: 'teal',
  deficit: 'sky',
  deficit_high: 'skyDeep',
  surplus: 'primary',
  surplus_high: 'danger',
} as const;

const PACE_WARNING: Partial<Record<PaceLevel, string>> = {
  get surplus_high() {
    return tr().balanceBar.highPaceMostlyFat;
  },
  get deficit_high() {
    return tr().balanceBar.highPaceYouMay;
  },
};

const kgText = (kg: number) => `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${Math.abs(kg).toFixed(1).replace('.', ',')}`;

/**
 * Cómo va el día, discreto: una línea fina con el 0 (mantenimiento) en el centro. El relleno sale del centro hacia la derecha
 * con un superávit y hacia la izquierda con un déficit, y llega al extremo con ±1 kg por semana. El color dice si el ritmo es
 * normal o excesivo para el objetivo (una marquita señala el ritmo que busca); debajo, el ritmo en kilos por semana.
 */
export function BalanceBar({
  balance,
  projected = false,
  goal,
}: {
  balance: number;
  projected?: boolean;
  goal: Goal;
}) {
  const t = useT();
  const theme = useTheme();
  const pace = weeklyPaceKg(balance);
  const level = paceLevel(pace, goal);
  const color = theme[PACE_COLORS[level]];
  const clamped = Math.min(Math.max(pace, -BAR_RANGE_KG), BAR_RANGE_KG);
  // Posición (0-100 %) de un ritmo en la barra: el 0 queda en el 50 %.
  const at = (kg: number) => ((kg + BAR_RANGE_KG) / (2 * BAR_RANGE_KG)) * 100;
  const target = PACE_BY_GOAL[goal].target;
  const left = Math.min(at(0), at(clamped));
  const width = Math.abs(at(clamped) - at(0));

  return (
    <View
      accessible
      accessibilityLabel={t.balanceBar.paceKilosPerWeek(projected ? tr().balanceBar.projected : '', kgText(pace))}
      style={styles.wrap}>
      <View style={[styles.track, { backgroundColor: theme.text + TRACK_ALPHA }]}>
        <View style={[styles.fill, { left: `${left}%`, width: `${width}%`, backgroundColor: color }]} />
      </View>
      {/* Rayitas de escala a ±0,5 kg por semana (donde no está la del objetivo), el 0 y, si no es mantener, un punto rojo en el ritmo que buscas. */}
      {[-0.5, 0.5].filter((kg) => kg !== target).map((kg) => (
        <View key={kg} style={[styles.mark, styles.scale, { left: `${at(kg)}%`, backgroundColor: theme.text + '40' }]} />
      ))}
      <View style={[styles.mark, { left: `${at(0)}%`, backgroundColor: theme.text + '66' }]} />
      {target !== 0 ? <View style={[styles.dot, { left: `${at(target)}%`, backgroundColor: theme.primaryText }]} /> : null}
      <ThemedText type="small" themeColor="textSecondary" style={styles.pace}>
        {level === 'maintenance' ? t.balanceBar.noChangeInWeight : t.balanceBar.kgPerWeekAt(kgText(pace))}
        {PACE_WARNING[level] ?? ''}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  // La parte vacía: un marrón oscuro apagado (el color del texto con transparencia) que no llama la atención.
  track: { height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: TRACK_HEIGHT / 2 },
  // Marcas finas sobre la barra (el 0 y el ritmo buscado), centradas en la línea.
  mark: { position: 'absolute', top: -(MARK_HEIGHT - TRACK_HEIGHT) / 2, width: 2, height: MARK_HEIGHT, marginLeft: -1, borderRadius: 1 },
  // El punto del ritmo buscado, centrado sobre la línea.
  dot: { position: 'absolute', top: -(DOT_SIZE - TRACK_HEIGHT) / 2, width: DOT_SIZE, height: DOT_SIZE, marginLeft: -DOT_SIZE / 2, borderRadius: DOT_SIZE / 2 },
  // Las de escala son más cortas y más claras que el 0 y el objetivo.
  scale: { top: -(MARK_HEIGHT - TRACK_HEIGHT - 4) / 2, height: MARK_HEIGHT - 4 },
  pace: { marginTop: 2 },
});
