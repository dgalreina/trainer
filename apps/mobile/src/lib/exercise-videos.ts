import { Platform, type ImageSourcePropType } from 'react-native';

import { exerciseNameKey } from '@trainer/shared';

/**
 * El vídeo de un ejercicio, la imagen fija que se ve mientras carga (o si no se puede reproducir solo) y su ancho entre
 * alto: verticales los de pie con poco material, casi cuadrados los de barra. Sin `video`, el ejercicio es estático (una
 * plancha) y se enseña solo la foto.
 */
export type ExerciseVideoSource = { video?: number; poster: ImageSourcePropType; ratio: number };

/** Por nombre del catálogo base. */
const VIDEOS: Record<string, ExerciseVideoSource> = {
  'curl de biceps con mancuernas': {
    video: require('../../assets/exercise-videos/curl-de-biceps-con-mancuernas.mp4'),
    poster: require('../../assets/exercise-videos/curl-de-biceps-con-mancuernas.webp'),
    ratio: 576 / 896,
  },
  'curl martillo': {
    video: require('../../assets/exercise-videos/curl-martillo.mp4'),
    poster: require('../../assets/exercise-videos/curl-martillo.webp'),
    ratio: 576 / 896,
  },
  'elevaciones laterales con mancuernas': {
    video: require('../../assets/exercise-videos/elevaciones-laterales-con-mancuernas.mp4'),
    poster: require('../../assets/exercise-videos/elevaciones-laterales-con-mancuernas.webp'),
    ratio: 1,
  },
  'extension de triceps en polea (cuerda)': {
    video: require('../../assets/exercise-videos/extension-de-triceps-en-polea-cuerda.mp4'),
    poster: require('../../assets/exercise-videos/extension-de-triceps-en-polea-cuerda.webp'),
    ratio: 1,
  },
  'curl en polea': {
    video: require('../../assets/exercise-videos/curl-en-polea.mp4'),
    poster: require('../../assets/exercise-videos/curl-en-polea.webp'),
    ratio: 1,
  },
  'extension de triceps en polea (barra)': {
    video: require('../../assets/exercise-videos/extension-de-triceps-en-polea-barra.mp4'),
    poster: require('../../assets/exercise-videos/extension-de-triceps-en-polea-barra.webp'),
    ratio: 1,
  },
  'pullover en polea alta (brazos rectos)': {
    video: require('../../assets/exercise-videos/pullover-en-polea-alta-brazos-rectos.mp4'),
    poster: require('../../assets/exercise-videos/pullover-en-polea-alta-brazos-rectos.webp'),
    ratio: 1,
  },
  'face pull': {
    video: require('../../assets/exercise-videos/face-pull.mp4'),
    poster: require('../../assets/exercise-videos/face-pull.webp'),
    ratio: 1,
  },
  'elevaciones laterales en polea': {
    video: require('../../assets/exercise-videos/elevaciones-laterales-en-polea.mp4'),
    poster: require('../../assets/exercise-videos/elevaciones-laterales-en-polea.webp'),
    ratio: 1,
  },
  'cruces en polea media': {
    video: require('../../assets/exercise-videos/cruces-en-polea-media.mp4'),
    poster: require('../../assets/exercise-videos/cruces-en-polea-media.webp'),
    ratio: 1,
  },
  'cruces en polea baja': {
    video: require('../../assets/exercise-videos/cruces-en-polea-baja.mp4'),
    poster: require('../../assets/exercise-videos/cruces-en-polea-baja.webp'),
    ratio: 1,
  },
  'cruces en polea (cable crossover)': {
    video: require('../../assets/exercise-videos/cruces-en-polea-cable-crossover.mp4'),
    poster: require('../../assets/exercise-videos/cruces-en-polea-cable-crossover.webp'),
    ratio: 1,
  },
  'press de banca inclinado con mancuernas': {
    video: require('../../assets/exercise-videos/press-de-banca-inclinado-con-mancuernas.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-inclinado-con-mancuernas.webp'),
    ratio: 1,
  },
  'sentadilla con barra': {
    video: require('../../assets/exercise-videos/sentadilla-con-barra.mp4'),
    poster: require('../../assets/exercise-videos/sentadilla-con-barra.webp'),
    ratio: 736 / 768,
  },
  'press de banca inclinado con barra': {
    video: require('../../assets/exercise-videos/press-de-banca-inclinado-con-barra.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-inclinado-con-barra.webp'),
    ratio: 1,
  },
  'press militar con barra': {
    video: require('../../assets/exercise-videos/press-militar-con-barra.mp4'),
    poster: require('../../assets/exercise-videos/press-militar-con-barra.webp'),
    ratio: 1,
  },
  'peso muerto': {
    video: require('../../assets/exercise-videos/peso-muerto.mp4'),
    poster: require('../../assets/exercise-videos/peso-muerto.webp'),
    ratio: 1,
  },
  'press de banca con barra': {
    video: require('../../assets/exercise-videos/press-de-banca-con-barra.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-con-barra.webp'),
    ratio: 1,
  },
  'prensa de piernas': {
    video: require('../../assets/exercise-videos/prensa-de-piernas.mp4'),
    poster: require('../../assets/exercise-videos/prensa-de-piernas.webp'),
    ratio: 1,
  },
  'curl femoral sentado': {
    video: require('../../assets/exercise-videos/curl-femoral-sentado.mp4'),
    poster: require('../../assets/exercise-videos/curl-femoral-sentado.webp'),
    ratio: 1,
  },
  'elevacion de gemelos de pie': {
    video: require('../../assets/exercise-videos/elevacion-de-gemelos-de-pie.mp4'),
    poster: require('../../assets/exercise-videos/elevacion-de-gemelos-de-pie.webp'),
    ratio: 1,
  },
  'extension de cuadriceps': {
    video: require('../../assets/exercise-videos/extension-de-cuadriceps.mp4'),
    poster: require('../../assets/exercise-videos/extension-de-cuadriceps.webp'),
    ratio: 1,
  },
  'sentadilla bulgara': {
    video: require('../../assets/exercise-videos/sentadilla-bulgara.mp4'),
    poster: require('../../assets/exercise-videos/sentadilla-bulgara.webp'),
    ratio: 1,
  },
  'jalon al pecho': {
    video: require('../../assets/exercise-videos/jalon-al-pecho.mp4'),
    poster: require('../../assets/exercise-videos/jalon-al-pecho.webp'),
    ratio: 1,
  },
  'jalon al pecho agarre cerrado': {
    video: require('../../assets/exercise-videos/jalon-al-pecho-agarre-cerrado.mp4'),
    poster: require('../../assets/exercise-videos/jalon-al-pecho-agarre-cerrado.webp'),
    ratio: 1,
  },
  'jalon al pecho agarre inverso': {
    video: require('../../assets/exercise-videos/jalon-al-pecho-agarre-inverso.mp4'),
    poster: require('../../assets/exercise-videos/jalon-al-pecho-agarre-inverso.webp'),
    ratio: 1,
  },
  'jalon tras nuca': {
    video: require('../../assets/exercise-videos/jalon-tras-nuca.mp4'),
    poster: require('../../assets/exercise-videos/jalon-tras-nuca.webp'),
    ratio: 1,
  },
  'jalon con goma': {
    video: require('../../assets/exercise-videos/jalon-con-goma.mp4'),
    poster: require('../../assets/exercise-videos/jalon-con-goma.webp'),
    ratio: 1,
  },
  'press de banca con mancuernas': {
    video: require('../../assets/exercise-videos/press-de-banca-con-mancuernas.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-con-mancuernas.webp'),
    ratio: 1,
  },
  'press de banca con agarre cerrado': {
    video: require('../../assets/exercise-videos/press-de-banca-con-agarre-cerrado.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-con-agarre-cerrado.webp'),
    ratio: 1,
  },
  'press de banca declinado con barra': {
    video: require('../../assets/exercise-videos/press-de-banca-declinado-con-barra.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-declinado-con-barra.webp'),
    ratio: 1,
  },
  'press de banca declinado con mancuernas': {
    video: require('../../assets/exercise-videos/press-de-banca-declinado-con-mancuernas.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-declinado-con-mancuernas.webp'),
    ratio: 1,
  },
  'press de banca en maquina smith': {
    video: require('../../assets/exercise-videos/press-de-banca-en-maquina-smith.mp4'),
    poster: require('../../assets/exercise-videos/press-de-banca-en-maquina-smith.webp'),
    ratio: 1,
  },
  'press en maquina': {
    video: require('../../assets/exercise-videos/press-en-maquina.mp4'),
    poster: require('../../assets/exercise-videos/press-en-maquina.webp'),
    ratio: 1,
  },
  'press inclinado en maquina': {
    video: require('../../assets/exercise-videos/press-inclinado-en-maquina.mp4'),
    poster: require('../../assets/exercise-videos/press-inclinado-en-maquina.webp'),
    ratio: 1,
  },
  'remo con mancuerna a una mano': {
    video: require('../../assets/exercise-videos/remo-con-mancuerna-a-una-mano.mp4'),
    poster: require('../../assets/exercise-videos/remo-con-mancuerna-a-una-mano.webp'),
    ratio: 1,
  },
  'pajaros (elevacion posterior)': {
    video: require('../../assets/exercise-videos/pajaros-elevacion-posterior.mp4'),
    poster: require('../../assets/exercise-videos/pajaros-elevacion-posterior.webp'),
    ratio: 1,
  },
  'curl bayesian en polea': {
    video: require('../../assets/exercise-videos/curl-bayesian-en-polea.mp4'),
    poster: require('../../assets/exercise-videos/curl-bayesian-en-polea.webp'),
    ratio: 1,
  },
  'extension de triceps sobre la cabeza en polea': {
    video: require('../../assets/exercise-videos/extension-de-triceps-sobre-la-cabeza-en-polea.mp4'),
    poster: require('../../assets/exercise-videos/extension-de-triceps-sobre-la-cabeza-en-polea.webp'),
    ratio: 1,
  },
  'plancha abdominal': {
    poster: require('../../assets/exercise-videos/plancha-abdominal.webp'),
    ratio: 1024 / 512,
  },
  'hip thrust con barra': {
    video: require('../../assets/exercise-videos/hip-thrust-con-barra.mp4'),
    poster: require('../../assets/exercise-videos/hip-thrust-con-barra.webp'),
    ratio: 1,
  },
  'prensa de piernas con pies altos': {
    video: require('../../assets/exercise-videos/prensa-de-piernas-con-pies-altos.mp4'),
    poster: require('../../assets/exercise-videos/prensa-de-piernas-con-pies-altos.webp'),
    ratio: 1,
  },
  'elevacion de gemelos sentado': {
    video: require('../../assets/exercise-videos/elevacion-de-gemelos-sentado.mp4'),
    poster: require('../../assets/exercise-videos/elevacion-de-gemelos-sentado.webp'),
    ratio: 1,
  },
  'step-up con mancuernas': {
    video: require('../../assets/exercise-videos/step-up-con-mancuernas.mp4'),
    poster: require('../../assets/exercise-videos/step-up-con-mancuernas.webp'),
    ratio: 1,
  },
  'curl femoral tumbado': {
    video: require('../../assets/exercise-videos/curl-femoral-tumbado.mp4'),
    poster: require('../../assets/exercise-videos/curl-femoral-tumbado.webp'),
    ratio: 1,
  },
  'extension de triceps sobre la cabeza con mancuerna': {
    video: require('../../assets/exercise-videos/extension-triceps-sobre-la-cabeza-con-mancuerna.mp4'),
    poster: require('../../assets/exercise-videos/extension-triceps-sobre-la-cabeza-con-mancuerna.webp'),
    ratio: 500 / 800,
  },
  'curl arana': {
    video: require('../../assets/exercise-videos/curl-arana.mp4'),
    poster: require('../../assets/exercise-videos/curl-arana.webp'),
    ratio: 1,
  },
  'sentadilla hack': {
    video: require('../../assets/exercise-videos/sentadilla-hack.mp4'),
    poster: require('../../assets/exercise-videos/sentadilla-hack.webp'),
    ratio: 1,
  },
};

/** Solo web por ahora: en la app nativa habrá que usar `expo-video`; mientras, allí se ve el dibujo. */
export const exerciseVideo = (name: string): ExerciseVideoSource | undefined =>
  Platform.OS === 'web' ? VIDEOS[exerciseNameKey(name)] : undefined;
