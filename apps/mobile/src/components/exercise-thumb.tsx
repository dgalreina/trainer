import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { ExerciseMotion } from '@/components/exercise-motion';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useAppAwake } from '@/hooks/use-app-awake';
import { useTheme } from '@/hooks/use-theme';
import { useCoach } from '@/lib/coach';
import type { ExerciseFrames } from '@/lib/exercise-images';

const SIZE = 72;
/** Tamaño máximo del dibujo ampliado. */
const ZOOM_MAX = 420;
/** Lo que ocupan el nombre y los márgenes del dibujo ampliado (para limitarlo por el alto). */
const ZOOM_MARGIN = 120;
/** Con al menos esta parte de la miniatura en pantalla, se mueve. */
const VISIBLE_FRACTION = 0.5;
/** Si el elemento está en pantalla (web). En nativo siempre es verdadero. */
function useOnScreen() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [visible, setVisible] = useState(Platform.OS !== 'web');
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined') return;
    const node = ref.current as unknown as Element | null;
    if (!node) return;
    // Puede traer varios avisos de golpe (scroll rápido): vale el último.
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[entries.length - 1].intersectionRatio >= VISIBLE_FRACTION),
      { threshold: [0, VISIBLE_FRACTION] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, visible };
}

/**
 * El dibujo de un ejercicio en pequeño, moviéndose, para reconocerlo de un vistazo; al tocarlo se ve en grande. Solo se
 * mueven los que están en pantalla, y ninguno con la app en segundo plano (muchas animaciones seguidas pesan, y en el
 * iPhone dieron pantallas negras al volver a la app). Las ilustraciones son transparentes (ver
 * `scripts/make-exercise-transparent.py`): se ven directamente sobre la tarjeta.
 */
export function ExerciseThumb({
  name,
  frames,
  still = false,
}: {
  name: string;
  frames: ExerciseFrames;
  /** Quieto (por ejemplo, un ejercicio ya terminado). */
  still?: boolean;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const awake = useAppAwake();
  const { ref, visible } = useOnScreen();
  const [zoomed, setZoomed] = useState(false);
  // El chat a pantalla completa las tapa: IntersectionObserver no se entera de eso.
  const { open, expanded } = useCoach();
  const covered = open && expanded;
  const moving = visible && awake && !reduced && !still && !zoomed && !covered;
  // En horizontal el dibujo (cuadrado) y su nombre tienen que caber de alto.
  const { height } = useWindowDimensions();

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver en grande: ${name}`} onPress={() => setZoomed(true)}>
        <View ref={ref} style={styles.thumb}>
          <ExerciseMotion frames={frames} animate={moving} />
        </View>
      </Pressable>
      {zoomed ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setZoomed(false)}>
          {/* Tocar en cualquier sitio lo cierra. */}
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el dibujo" style={styles.backdrop} onPress={() => setZoomed(false)}>
            <View style={[styles.zoom, { backgroundColor: theme.background, maxWidth: Math.min(ZOOM_MAX, height - ZOOM_MARGIN) }]}>
              <ExerciseMotion frames={frames} animate={awake && !reduced} />
              <ThemedText type="smallBold" style={styles.zoomName}>
                {name}
              </ThemedText>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  thumb: { width: SIZE, height: SIZE },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  zoom: { width: '100%', borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  zoomName: { textAlign: 'center' },
});
