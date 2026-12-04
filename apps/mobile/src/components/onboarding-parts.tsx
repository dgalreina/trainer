import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Los dibujos de las opciones de la bienvenida: trazos sencillos en una rejilla de 24 × 24. */
const ICONS = {
  llama: ['M12 3c1 3.5 5.5 5.5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1-3.6 2.2-4.8C9 10.5 10 11.5 11 11.5c.3-3-.4-5.5 1-8.5z'],
  equilibrio: ['M12 5v14', 'M7 19h10', 'M5 7h14', 'M5 7l-2.5 6h5z', 'M19 7l-2.5 6h5z'],
  mancuerna: ['M7 6v12', 'M17 6v12', 'M4 9v6', 'M20 9v6', 'M7 12h10'],
  nivel1: ['M6 19v-4'],
  nivel2: ['M6 19v-4', 'M12 19v-9'],
  nivel3: ['M6 19v-4', 'M12 19v-9', 'M18 19V5'],
  casa: ['M4 11l8-7 8 7', 'M6 10v10h12V10', 'M9 15h6', 'M9 13v4', 'M15 13v4'],
  persona: ['M12 8v7', 'M5 8l7 2 7-2', 'M8 21l4-6 4 6'],
} as const;
export type OnboardingIcon = keyof typeof ICONS;

function Icon({ name, color }: { name: OnboardingIcon; color: string }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
      {name === 'persona' ? <Circle cx={12} cy={4.5} r={2} stroke={color} strokeWidth={1.8} /> : null}
      {/* En los niveles, las tres barras en tenue detrás: se lee «uno de tres». */}
      {name.startsWith('nivel') ? (
        <Path d={ICONS.nivel3.join(' ')} stroke={color} strokeOpacity={0.25} strokeWidth={3} strokeLinecap="round" />
      ) : null}
      {ICONS[name].map((d) => (
        <Path key={d} d={d} stroke={color} strokeWidth={name.startsWith('nivel') ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

/** Una opción grande con su dibujo. Blanca con un filo suave; la elegida, en salmón claro. */
export function ChoiceCard({
  icon,
  title,
  hint,
  active,
  onPress,
}: {
  icon: OnboardingIcon;
  title: string;
  hint?: string;
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: active ? theme.primarySoft : theme.background,
          borderColor: active ? theme.primary : theme.backgroundSelected,
        },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.icon, { backgroundColor: active ? theme.background : theme.backgroundElement }]}>
        <Icon name={icon} color={active ? theme.primaryText : theme.textSecondary} />
      </View>
      <View style={styles.text}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {hint ? (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** La pregunta de una pantalla (grande y centrada), con una explicación corta debajo si hace falta. */
export function Question({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <>
      <View style={styles.question}>
        <ThemedText type="subtitle" style={styles.title}>
          {title}
        </ThemedText>
        {hint ? (
          <ThemedText themeColor="textSecondary" style={styles.centered}>
            {hint}
          </ThemedText>
        ) : null}
      </View>
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.card,
    borderWidth: 1.5,
    padding: Spacing.three,
  },
  pressed: { opacity: 0.75 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: Spacing.half },
  question: { gap: Spacing.two, marginBottom: Spacing.three },
  title: { textAlign: 'center', fontSize: 28, lineHeight: 34 },
  centered: { textAlign: 'center' },
});

/** La É del logo, sola (mismos trazos y degradado que `scripts/generate-logo.py`). */
export function LogoMark({ size }: { size: number }) {
  const theme = useTheme();
  return (
    <Svg width={size * 0.6} height={size} viewBox="340 172 360 598" fill="none" accessibilityLabel="Élite Trainer">
      <Defs>
        <LinearGradient id="onboarding-mark" gradientUnits="userSpaceOnUse" x1="350" y1="140" x2="690" y2="770">
          <Stop offset="0" stopColor={theme.primary} />
          <Stop offset="1" stopColor={theme.pink} />
        </LinearGradient>
      </Defs>
      <Path d="M652 372 H388 V722 H652 M388 547 H596" stroke="url(#onboarding-mark)" strokeWidth={76} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M472 262 L586 214" stroke="url(#onboarding-mark)" strokeWidth={64} strokeLinecap="round" />
    </Svg>
  );
}
