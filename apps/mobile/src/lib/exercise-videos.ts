import { Platform, type ImageSourcePropType } from 'react-native';

import { exerciseNameKey } from '@trainer/shared';

/** El vídeo de un ejercicio y la imagen fija que se ve mientras carga (o si no se puede reproducir solo). */
export type ExerciseVideoSource = { video: number; poster: ImageSourcePropType };

/** Por nombre del catálogo base. De momento, uno de prueba. */
const VIDEOS: Record<string, ExerciseVideoSource> = {
  'curl de biceps con mancuernas': {
    video: require('../../assets/exercise-videos/curl-de-biceps-con-mancuernas.mp4'),
    poster: require('../../assets/exercise-videos/curl-de-biceps-con-mancuernas.webp'),
  },
};

/** Solo web por ahora: en la app nativa habrá que usar `expo-video`; mientras, allí se ve el dibujo. */
export const exerciseVideo = (name: string): ExerciseVideoSource | undefined =>
  Platform.OS === 'web' ? VIDEOS[exerciseNameKey(name)] : undefined;
