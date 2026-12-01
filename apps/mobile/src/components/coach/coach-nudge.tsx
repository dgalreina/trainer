import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAppAwake } from '@/hooks/use-app-awake';
import { useTheme } from '@/hooks/use-theme';
import type { CoachNudge } from '@/lib/coach';
import { parseBlocks } from '@/lib/rich-text';

/** Líneas que enseña como mucho el bocadillo. */
const MAX_LINES = 3;
/** Cada cuánto avanzan los puntos de «pensando» (ms). */
const DOT_MS = 320;

/** El Markdown del entrenador como texto corrido, sin marcas. */
const plain = (text: string) =>
  parseBlocks(text)
    .map((block) => block.inline.map((run) => run.text).join(''))
    .join(' ')
    .replace(/\s+/g, ' ');

/** Tres puntos que se van encendiendo: se está pensando. */
function Dots() {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const awake = useAppAwake();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced || !awake) return;
    const timer = setInterval(() => setStep((n) => (n + 1) % 3), DOT_MS);
    return () => clearInterval(timer);
  }, [reduced, awake]);
  return (
    <Text accessibilityLabel="Pensando">
      {[0, 1, 2].map((i) => (
        <Text key={i} style={{ color: theme.aiText, opacity: reduced || i === step ? 1 : 0.25 }}>
          {' ●'}
        </Text>
      ))}
    </Text>
  );
}

/**
 * Lo que dice el entrenador en el bocadillo cuando habla él primero. Mientras piensa, el texto lleva unos puntos animados.
 * La respuesta se corta en tres líneas y, si hay más, debajo sale «Leer todo»: sin eso parecía que no tenía más que decir.
 */
export function CoachNudgeText({ nudge, textStyle }: { nudge: CoachNudge; textStyle: StyleProp<TextStyle> }) {
  const theme = useTheme();
  // Para saber si se ha cortado se compara con una copia invisible sin cortar, del mismo ancho.
  const [shown, setShown] = useState(0);
  const [whole, setWhole] = useState(0);
  const height = (set: (value: number) => void) => (e: LayoutChangeEvent) => set(e.nativeEvent.layout.height);

  if (nudge.thinking) {
    return (
      <ThemedText style={[textStyle, styles.shrink]}>
        {nudge.text}
        <Dots />
      </ThemedText>
    );
  }
  const text = plain(nudge.text);
  const cut = shown > 0 && whole > shown + 2;
  return (
    <View style={styles.shrink}>
      <View>
        <ThemedText numberOfLines={MAX_LINES} style={textStyle} onLayout={height(setShown)}>
          {text}
        </ThemedText>
        <ThemedText
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[textStyle, styles.measure]}
          onLayout={height(setWhole)}>
          {text}
        </ThemedText>
      </View>
      {cut ? (
        <View style={styles.more}>
          <ThemedText type="smallBold" style={{ color: theme.aiText }}>
            Leer todo
          </ThemedText>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
            <Path d="M5 9l7 7 7-7" stroke={theme.aiText} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  measure: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, pointerEvents: 'none' },
  more: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: Spacing.one, marginTop: Spacing.one },
});
