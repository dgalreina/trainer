import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { ExerciseFrames } from '@/lib/exercise-images';

const HOLD_MS = 900;
const FADE_MS = 400;

/**
 * Ilustración de un ejercicio. Quieta (posición de inicio), o con `animate` recorriendo las
 * posiciones con fundidos suaves (ida y vuelta) para que se vea el movimiento.
 */
export function ExerciseMotion({
  frames,
  animate,
  style,
}: {
  frames: ExerciseFrames;
  animate?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  // `position` va de 0 a frames.length - 1: cada entero es una posición del ejercicio.
  const position = useRef(new Animated.Value(0)).current;
  const last = frames.length - 1;

  useEffect(() => {
    if (!animate) {
      position.setValue(0);
      return;
    }
    const step = (to: number) =>
      Animated.sequence([
        Animated.delay(HOLD_MS),
        Animated.timing(position, { toValue: to, duration: FADE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
      ]);
    const path = [...Array.from({ length: last }, (_, i) => i + 1), ...Array.from({ length: last }, (_, i) => last - 1 - i)];
    const loop = Animated.loop(Animated.sequence(path.map(step)));
    loop.start();
    return () => loop.stop();
  }, [animate, position, last]);

  // Las ilustraciones son transparentes: no basta con poner una encima de otra, la anterior se vería a través. Al pasar
  // de una a la siguiente, primero aparece entera la nueva (con la anterior aún puesta) y luego se va la anterior: así lo
  // que no se mueve no parpadea.
  const opacity = (k: number) => {
    const from = k === 0 ? [] : [k - 1, k - 0.5];
    const to = k === last ? [] : [k + 0.5, k + 1];
    return position.interpolate({
      inputRange: [...from, ...to],
      outputRange: [...(k === 0 ? [] : [0, 1]), ...(k === last ? [] : [1, 0])],
      extrapolate: 'clamp',
    });
  };

  return (
    <View style={[styles.box, style]}>
      {animate ? (
        frames.map((frame, k) => (
          <Animated.Image
            key={k}
            source={frame}
            style={[styles.image, k > 0 && styles.top, { opacity: opacity(k) }]}
            resizeMode="contain"
          />
        ))
      ) : (
        <Image source={frames[0]} style={styles.image} resizeMode="contain" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { aspectRatio: 1, width: '100%', overflow: 'hidden' },
  // Sin eventos, sin selección y sin el menú de iOS al mantener pulsado (copiar/guardar la imagen).
  image: { width: '100%', height: '100%', pointerEvents: 'none', userSelect: 'none', WebkitTouchCallout: 'none' } as object,
  top: { position: 'absolute', top: 0, left: 0 },
});
