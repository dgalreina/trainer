import { zone } from '../zone';

/** Textos de `components/coach/training-radar.tsx` y `components/training-analysis.tsx`. */
export const trainingRadar = zone(
  {
    title: 'Series por grupo muscular en un ciclo',
    withoutAxis: (list: string) => `Sin eje (funcional, olímpicos, antebrazo…), en series: ${list}`,
    analyse: 'Analizar',
    analyseAgain: 'Volver a analizar',
    analysing: 'Analizando…',
    hold: 'Mantén pulsado',
    holdHint: 'Mantén pulsado para pedirlo',
    coachSays: 'Análisis del entrenador',
    outdated: 'Es de antes de tus últimos cambios.',
    failed: 'No he podido analizarlo esta vez.',
    unavailable: 'El entrenador no está disponible ahora mismo.',
    couldnTAsk: 'No se ha podido pedir el análisis',
  },
  {
    title: 'Sets per muscle group per cycle',
    withoutAxis: (list: string) => `Not on the chart (functional, olympic, forearm…), in sets: ${list}`,
    analyse: 'Analyse',
    analyseAgain: 'Analyse again',
    analysing: 'Analysing…',
    hold: 'Press and hold',
    holdHint: 'Press and hold to request it',
    coachSays: 'Coach’s analysis',
    outdated: 'Written before your latest changes.',
    failed: 'I couldn’t analyse it this time.',
    unavailable: 'The coach isn’t available right now.',
    couldnTAsk: 'The analysis couldn’t be requested',
  },
);
