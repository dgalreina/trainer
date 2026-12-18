import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useAppAwake } from '@/hooks/use-app-awake';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

const SIZE = 6;
/** Lo que sube cada punto (px). */
const JUMP = 5;
/** Una vuelta completa: saltan los tres y descansan un poco (ms). */
const CYCLE_MS = 1100;
/** Cada punto sale un poco después que el anterior y tarda esto en subir y bajar (en partes de la vuelta). */
const DELAY = 0.15;
const HOP = 0.45;

/** Tres puntitos que suben y bajan, uno detrás de otro: se está pensando. Pueden ir dentro de un texto. */
export function ThinkingDots() {
  const t = useT();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const awake = useAppAwake();
  const time = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced || !awake) {
      time.setValue(0);
      return;
    }
    // Ojo: en la web, un bucle de un solo movimiento con `useNativeDriver: true` se ejecuta una sola vez.
    const loop = Animated.loop(
      Animated.timing(time, {
        toValue: 1,
        duration: CYCLE_MS,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, awake, time]);

  return (
    <View accessibilityLabel={t.thinkingDots.thinking} style={styles.row}>
      {[0, 1, 2].map((i) => {
        const from = i * DELAY;
        // Sube frenando y baja acelerando, como un bote.
        const translateY = time.interpolate({
          inputRange: [0, from, from + HOP * 0.25, from + HOP * 0.5, from + HOP * 0.75, from + HOP, 1].map((n, k) => n + k * 1e-6),
          outputRange: [0, 0, -JUMP * 0.75, -JUMP, -JUMP * 0.75, 0, 0],
        });
        return <Animated.View key={i} style={[styles.dot, { backgroundColor: theme.aiText, transform: [{ translateY }] }]} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // El hueco de arriba es para el salto.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: SIZE + JUMP, marginLeft: 8 },
  dot: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
});
