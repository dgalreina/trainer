import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ThinkingDots } from '@/components/coach/thinking-dots';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CoachNudge } from '@/lib/coach';
import { parseBlocks } from '@/lib/rich-text';
import { useT } from '@/i18n';

/** Alto de línea del texto del bocadillo (el mismo que `nudgeText` en coach-chat.tsx). */
const LINE_HEIGHT = 23;
/** Hasta qué parte de la pantalla puede crecer el bocadillo: queda por debajo de lo que haya arriba (p. ej. «Nuevo ciclo»). */
const MAX_HEIGHT_FRACTION = 0.5;
/** Lo que ocupan el relleno del bocadillo y la línea de «Leer todo». */
const CHROME = 60;

/** El Markdown del entrenador como texto corrido, sin marcas. */
const plain = (text: string) =>
  parseBlocks(text)
    .map((block) => block.inline.map((run) => run.text).join(''))
    .join(' ')
    .replace(/\s+/g, ' ');

/**
 * Lo que dice el entrenador en el bocadillo cuando habla él primero. Mientras piensa, el texto lleva unos puntos animados.
 * La respuesta se corta cuando llega a media pantalla de alto y, si hay más, debajo sale «Leer todo»: sin eso parecía que no tenía más que decir.
 */
export function CoachNudgeText({ nudge, textStyle }: { nudge: CoachNudge; textStyle: StyleProp<TextStyle> }) {
  const t = useT();
  const theme = useTheme();
  // Las líneas que caben salen del alto de la pantalla: en un móvil alto crece más que en uno bajo.
  const { height: screenHeight } = useWindowDimensions();
  const maxLines = Math.max(3, Math.floor((screenHeight * MAX_HEIGHT_FRACTION - CHROME) / LINE_HEIGHT));
  // Para saber si se ha cortado se compara con una copia invisible sin cortar, del mismo ancho.
  const [shown, setShown] = useState(0);
  const [whole, setWhole] = useState(0);
  const height = (set: (value: number) => void) => (e: LayoutChangeEvent) => set(e.nativeEvent.layout.height);

  if (nudge.thinking) {
    return (
      <ThemedText style={[textStyle, styles.shrink]}>
        {nudge.text}
        <ThinkingDots />
      </ThemedText>
    );
  }
  const text = plain(nudge.text);
  const cut = shown > 0 && whole > shown + 2;
  return (
    <View style={styles.shrink}>
      <View>
        <ThemedText numberOfLines={maxLines} style={textStyle} onLayout={height(setShown)}>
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
            {t.coachNudge.readAll}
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
