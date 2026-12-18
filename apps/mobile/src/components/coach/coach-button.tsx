import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { COACH_EDGE, COACH_ICON, useCoachIconBottom } from '@/components/coach/coach-layout';
import { COACH_MARK } from '@/components/coach/coach-chat';
import { CoachOrb } from '@/components/coach/coach-orb';
import { useAppAwake } from '@/hooks/use-app-awake';
import { useCoach } from '@/lib/coach';
import { useT } from '@/i18n';

/** Medio latido (ms) y cuánto crece, en reposo y pensando. */
const BREATH = { ms: 2800, scale: 1.05 };
const PULSE = { ms: 380, scale: 1.16 };

/**
 * El icono del entrenador: flotante abajo a la derecha, por encima de todas las pantallas. En reposo está tranquilo
 * (respira muy despacio y sus ondas se deforman con suavidad); al pulsarlo se excita unos segundos y sale el bocadillo.
 * Mientras piensa, late deprisa.
 * Pulsarlo con el bocadillo abierto lo cierra. Siempre está en el mismo sitio, en todas las pantallas.
 */
export function CoachButton() {
  const t = useT();
  const { open, setOpen, expanded, excited, thinking } = useCoach();
  const bottom = useCoachIconBottom();
  const reduced = useReducedMotion();
  const awake = useAppAwake();
  const pathname = usePathname();
  const breath = useRef(new Animated.Value(0)).current;

  // Respiración lenta con el bocadillo cerrado; pensando, un latido rápido (también con el bocadillo a la vista). Nada si
  // el usuario pide menos movimiento.
  const beat = thinking ? PULSE : BREATH;
  useEffect(() => {
    if ((open && (expanded || !thinking)) || reduced || !awake) {
      breath.setValue(0);
      return;
    }
    const move = (toValue: number, duration: number) =>
      Animated.timing(breath, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    // Antes del ritmo nuevo vuelve con suavidad a su tamaño: si no, pegaría un salto.
    const loop = Animated.sequence([move(0, 180), Animated.loop(Animated.sequence([move(1, beat.ms), move(0, beat.ms)]))]);
    loop.start();
    return () => loop.stop();
  }, [open, expanded, thinking, reduced, awake, beat, breath]);

  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, beat.scale] });

  // Con el chat a pantalla completa la orbe vive en su cabecera: el icono flotante se va.
  // En la bienvenida todavía no se ha presentado; en «Elige tu plan» taparía el botón de seguir.
  // En el chat con un amigo taparía el botón de enviar (y se confundirían las dos conversaciones).
  if ((open && expanded) || pathname === '/bienvenida' || pathname === '/plan' || pathname.startsWith('/chat/')) return null;

  return (
    <Animated.View pointerEvents="box-none" {...COACH_MARK} style={[styles.wrap, { bottom, right: COACH_EDGE, transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? t.coachButton.closeTheChatWith : t.coachButton.talkToYourCoach}
        onPress={() => setOpen(!open)}
        style={styles.button}>
        <CoachOrb size={COACH_ICON} excited={excited} thinking={thinking} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Por encima del bocadillo y de su fondo táctil (coach-chat.tsx).
  wrap: { position: 'absolute', width: COACH_ICON, height: COACH_ICON, zIndex: 50 },
  button: { width: COACH_ICON, height: COACH_ICON, borderRadius: COACH_ICON / 2 },
});
