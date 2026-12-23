import { Asset } from 'expo-asset';
import { useEffect, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import type { ExerciseVideoSource } from '@/lib/exercise-videos';

/**
 * El vídeo de un ejercicio en bucle y sin sonido. Solo web (`exerciseVideo` no devuelve nada en nativo). Parado se ve la
 * imagen fija; también si el móvil no deja que arranque solo (por ejemplo, en bajo consumo). Los ejercicios estáticos solo
 * tienen la foto.
 */
export function ExerciseVideo({ source, playing }: { source: ExerciseVideoSource; playing: boolean }) {
  if (source.video === undefined) {
    return (
      <View style={[styles.box, styles.still, { aspectRatio: source.ratio }]}>
        <Image source={source.poster} resizeMode="contain" style={styles.photo} />
      </View>
    );
  }
  return <LoopingVideo source={source} video={source.video} playing={playing} />;
}

function LoopingVideo({ source, video: file, playing }: { source: ExerciseVideoSource; video: number; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const uri = Asset.fromModule(file).uri;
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
    <View style={[styles.box, { aspectRatio: source.ratio }]}>
      <video ref={ref} src={uri} poster={poster} muted loop playsInline preload="auto" style={VIDEO_STYLE} />
    </View>
  );
}

const VIDEO_STYLE = { width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' } as const;

const styles = StyleSheet.create({
  box: { width: '100%' },
  // Que mantener pulsada la foto no abra el menú de copiar de iOS.
  still: { pointerEvents: 'none' },
  photo: { width: '100%', height: '100%' },
});
