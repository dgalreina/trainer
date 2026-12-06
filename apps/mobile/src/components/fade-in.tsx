import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

const FADE_MS = 300;

/** Lo de dentro aparece suavemente en vez de golpe. Mantiene la separación entre elementos de la pantalla. */
export function FadeIn({ children }: { children: ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [opacity]);
  return <Animated.View style={[styles.content, { opacity }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  content: { gap: Spacing.three },
});
