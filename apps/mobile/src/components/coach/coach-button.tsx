import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { COACH_EDGE, COACH_ICON, useCoachIconBottom } from '@/components/coach/coach-layout';
import { COACH_MARK } from '@/components/coach/coach-chat';
import { CoachOrb } from '@/components/coach/coach-orb';
import { useAppAwake } from '@/hooks/use-app-awake';
import { useCoach } from '@/lib/coach';

/**
 * El icono del entrenador: flotante abajo a la derecha, por encima de todas las pantallas. En reposo está tranquilo
 * (respira muy despacio y sus ondas se deforman con suavidad); al pulsarlo se excita unos segundos y sale el bocadillo.
 * Pulsarlo con el bocadillo abierto lo cierra. Siempre está en el mismo sitio, en todas las pantallas.
 */
export function CoachButton() {
  const { open, setOpen, expanded, excited } = useCoach();
  const bottom = useCoachIconBottom();
  const reduced = useReducedMotion();
  const awake = useAppAwake();
  const breath = useRef(new Animated.Value(0)).current;

  // Respiración lenta (escala de 1 a 1,05): solo con el bocadillo cerrado y si el usuario no pide menos movimiento.
  useEffect(() => {
    if (open || reduced || !awake) {
      breath.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 2800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 2800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [open, reduced, awake, breath]);

  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });

  // Con el chat a pantalla completa la orbe vive en su cabecera: el icono flotante se va.
  if (open && expanded) return null;

  return (
    <Animated.View pointerEvents="box-none" {...COACH_MARK} style={[styles.wrap, { bottom, right: COACH_EDGE, transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? 'Cerrar el chat con tu entrenador' : 'Hablar con tu entrenador'}
        onPress={() => setOpen(!open)}
        style={styles.button}>
        <CoachOrb size={COACH_ICON} excited={excited} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Por encima del bocadillo y de su fondo táctil (coach-chat.tsx).
  wrap: { position: 'absolute', width: COACH_ICON, height: COACH_ICON, zIndex: 50 },
  button: { width: COACH_ICON, height: COACH_ICON, borderRadius: COACH_ICON / 2 },
});
