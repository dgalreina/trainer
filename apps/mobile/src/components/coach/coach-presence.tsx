'use no memo';

import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COACH_EDGE, COACH_ICON } from '@/components/coach/coach-layout';
import { CoachOrb } from '@/components/coach/coach-orb';
import { ThinkingDots } from '@/components/coach/thinking-dots';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tr } from '@/i18n';

const TAIL = 12;
const GAP = 14;

/** Frases nuestras, no de la IA: salen al momento y no cuestan nada. */
const phrases = () => {
  const t = tr().coachPresence;
  return [t.iMAnalysingYour, t.letMeLookAt, t.comparingYourPhotosIn];
};

/**
 * El icono del entrenador (ya «pensando») y un bocadillo con una frase fija, en la esquina de abajo a la derecha, para las
 * pantallas que se abren encima de todo (el icono flotante del layout raíz queda tapado por ellas). Mientras `active`.
 */
export function CoachPresence({ active }: { active: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const appear = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(active);
  const [phrase, setPhrase] = useState(() => phrases()[0]);

  useEffect(() => {
    if (active) {
      setPhrase(phrases()[Math.floor(Math.random() * phrases().length)]);
      setVisible(true);
      Animated.timing(appear, { toValue: 1, duration: 220, useNativeDriver: false }).start();
      return;
    }
    Animated.timing(appear, { toValue: 0, duration: 220, useNativeDriver: false }).start(({ finished }) => finished && setVisible(false));
  }, [active, appear]);

  if (!visible) return null;
  const bottom = COACH_EDGE + insets.bottom;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: appear }]}>
      <View style={[styles.orb, { bottom, right: COACH_EDGE }]}>
        <CoachOrb size={COACH_ICON} thinking />
      </View>
      <View style={[styles.row, { bottom, right: COACH_EDGE + COACH_ICON + GAP }]}>
        <View style={[styles.bubble, { backgroundColor: theme.background, borderColor: theme.skySoft }]}>
          <ThemedText style={styles.text}>
            {phrase}
            <ThinkingDots />
          </ThemedText>
          <View style={[styles.tail, { backgroundColor: theme.background, borderColor: theme.skySoft }]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  orb: { position: 'absolute', width: COACH_ICON, height: COACH_ICON },
  // Fila de la altura del icono, para que el bocadillo quede centrado con él.
  row: { position: 'absolute', minHeight: COACH_ICON, justifyContent: 'center', alignItems: 'flex-end' },
  bubble: {
    borderRadius: Radius.card,
    borderWidth: 1,
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    ...({ boxShadow: '0 8px 28px rgba(0, 0, 0, 0.18)' } as object),
  },
  text: { fontSize: 14, lineHeight: 20 },
  // La colita, a la derecha y a media altura, apuntando al icono.
  tail: {
    position: 'absolute',
    right: -TAIL / 2,
    top: '50%',
    marginTop: -TAIL / 2,
    width: TAIL,
    height: TAIL,
    borderTopWidth: 1,
    borderRightWidth: 1,
    transform: [{ rotate: '45deg' }],
  },
});
