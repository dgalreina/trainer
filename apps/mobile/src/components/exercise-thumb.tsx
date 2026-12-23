import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { ExerciseDetail } from '@/components/exercise-detail';
import { ExerciseMotion } from '@/components/exercise-motion';
import { PlayBadge } from '@/components/play-badge';
import { useAppAwake } from '@/hooks/use-app-awake';
import { useCoach } from '@/lib/coach';
import type { ExerciseFrames } from '@/lib/exercise-images';
import { exerciseVideo } from '@/lib/exercise-videos';
import { useT } from '@/i18n';

const SIZE = 72;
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
  const t = useT();
  const reduced = useReducedMotion();
  const awake = useAppAwake();
  const { ref, visible } = useOnScreen();
  const [zoomed, setZoomed] = useState(false);
  // El chat a pantalla completa las tapa: IntersectionObserver no se entera de eso.
  const { open, expanded } = useCoach();
  const covered = open && expanded;
  const media = exerciseVideo(name);
  const moving = visible && awake && !reduced && !still && !zoomed && !covered;

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t.exerciseThumb.viewLarger(name)} onPress={() => setZoomed(true)}>
        <View ref={ref} style={styles.thumb}>
          <ExerciseMotion frames={frames} animate={moving} />
          {media ? (
            <View style={styles.badge}>
              <PlayBadge still={media.video === undefined} />
            </View>
          ) : null}
        </View>
      </Pressable>
      {zoomed ? <ExerciseDetail name={name} frames={frames} playing={awake && !reduced} onClose={() => setZoomed(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  thumb: { width: SIZE, height: SIZE },
  badge: { position: 'absolute', right: 0, bottom: 0 },
});
