import { zone } from '../zone';

/** Textos de `components/coach/training-radar.tsx`. */
export const trainingRadar = zone(
  {
    title: 'Series por grupo muscular en un ciclo',
    withoutAxis: (list: string) => `Sin eje (funcional, olímpicos, antebrazo…), en series: ${list}`,
  },
  {
    title: 'Sets per muscle group per cycle',
    withoutAxis: (list: string) => `Not on the chart (functional, olympic, forearm…), in sets: ${list}`,
  },
);
