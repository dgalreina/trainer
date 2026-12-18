'use no memo';

import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tr } from '@/i18n';

export type AddChoice = 'meal' | 'weight' | 'steps' | 'workout';

/** Trazos sencillos en una rejilla de 24 × 24, como los de las pestañas. */
const ICONS: Record<AddChoice, string> = {
  // Tenedor y cuchillo.
  meal: 'M5 3v5a3 3 0 006 0V3M8 3v18M19 21V3c-2.5 1-4 4-4 7.5 0 2 1.2 3 4 3',
  // Una báscula con su esfera.
  weight: 'M7 4h10a3 3 0 013 3v10a3 3 0 01-3 3H7a3 3 0 01-3-3V7a3 3 0 013-3zM8.5 10a3.5 3.5 0 107 0a3.5 3.5 0 10-7 0zM12 10l1.6-1.6',
  // Dos huellas.
  steps:
    'M7.5 3C5.6 3 4.6 5 4.8 7.6c.1 1.8.7 3 .9 4.4h3.6c.2-1.6 1-2.8 1-5C10.3 4.600 9.3 3 7.5 3zM6 15h3.4v1a1.7 1.7 0 01-3.4 0zM16.500 8c1.9 0 2.900 2 2.700 4.600-.1 1.800-.7 3-.9 4.400h-3.600c-.2-1.600-1-2.800-1-5C13.700 9.600 14.700 8 16.500 8zM14.600 20H18v.3a1.7 1.7 0 01-3.400 0z',
  // Una mancuerna.
  workout: 'M7 6v12M17 6v12M4 9v6M20 9v6M7 12h10',
};

const LABELS: Record<AddChoice, string> = { get meal() {
    return tr().addChoices.meal;
  }, get weight() {
    return tr().addChoices.weight;
  }, get steps() {
    return tr().addChoices.steps;
  }, get workout() {
    return tr().addChoices.workout;
  } };

const ORDER: AddChoice[] = ['meal', 'weight', 'steps', 'workout'];
/** Lado de cada cuadro. */
const TILE = 108;

/**
 * Qué añadir a una hora del calendario: cuatro cuadros iguales en cuadrícula, con filo salmón suave, icono salmón y sin relleno.
 * Lo que no se puede añadir (`disabled`) se ve apagado, para que la cuadrícula no cambie de forma.
 */
export function AddChoices({ disabled = [], onChoose }: { disabled?: AddChoice[]; onChoose: (choice: AddChoice) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.grid}>
      {ORDER.map((choice) => {
        const off = disabled.includes(choice);
        return (
          <Pressable
            key={choice}
            accessibilityRole="button"
            accessibilityLabel={LABELS[choice]}
            accessibilityState={{ disabled: off }}
            disabled={off}
            onPress={() => onChoose(choice)}
            style={({ pressed }) => [styles.tile, { borderColor: `${theme.primary}66` }, pressed && { backgroundColor: theme.primarySoft }, off && styles.off]}>
            <Svg width={34} height={34} viewBox="0 0 24 24" fill="none">
              <Path d={ICONS[choice]} stroke={theme.primary} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            <ThemedText type="small">{LABELS[choice]}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, width: TILE * 2 + Spacing.two, alignSelf: 'center' },
  tile: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.card },
  off: { opacity: 0.35 },
});
