import { Asset } from 'expo-asset';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ExerciseVideoSource } from '@/lib/exercise-videos';

/** Ancho entre alto de los vídeos de ejercicios (verticales: la figura de pie con poco margen). */
export const VIDEO_RATIO = 576 / 896;

/**
 * El vídeo de un ejercicio en bucle y sin sonido. Solo web (`exerciseVideo` no devuelve nada en nativo). Parado se ve la
 * imagen fija; también si el móvil no deja que arranque solo (por ejemplo, en bajo consumo).
 */
export function ExerciseVideo({ source, playing }: { source: ExerciseVideoSource; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const uri = Asset.fromModule(source.video).uri;
  const poster = Asset.fromModule(source.poster as number).uri;

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // React no siempre pone el atributo `muted`, y sin él el navegador no deja arrancar solo.
    video.muted = true;
    if (playing) video.play().catch(() => {});
    else video.pause();
  }, [playing]);

  return (
    <View style={styles.box}>
      <video ref={ref} src={uri} poster={poster} muted loop playsInline preload="auto" style={VIDEO_STYLE} />
    </View>
  );
}

const VIDEO_STYLE = { width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' } as const;

const styles = StyleSheet.create({
  box: { width: '100%', aspectRatio: VIDEO_RATIO },
});
