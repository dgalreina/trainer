import { zone } from '../zone';

/** Textos de `screens/shared-training.tsx`. */
export const sharedTraining = zone(
  {
    couldnTLoadIt: 'No se ha podido cargar.',
    couldnTSave: 'No se ha podido guardar',
    by: (a: string | number) => `de @${a}`,
    thisTrainingPlanIs: 'Este entrenamiento ya no está compartido.',
    weeksNoWeightsYou: (a: string | number, b: string | number, c: string | number) => `${a} ${b} · ${c} ciclos. Sin pesos: los pones tú.`,
    day: (a: string | number) => `Día ${a}`,
    setsOnly: (n: number) => `${n} ${n === 1 ? 'serie' : 'series'}`,
    setsAndReps: (n: number, reps: string) => `${n} ${n === 1 ? 'serie' : 'series'} · ${reps} reps`,
    unnamed: 'Sin nombre',
    saveAsMine: 'Guardar como mío',
    aCopyOfYour: (a: string | number) => `Se guarda una copia tuya que empieza hoy; no cambia tu entrenamiento actual. Si @${a} lo cambia después, tu copia no cambia.`,
    trainingPlan: 'Entrenamiento',
  },
  {
    couldnTLoadIt: 'Couldn\'t load it.',
    couldnTSave: 'Couldn\'t save',
    by: (a: string | number) => `by @${a}`,
    thisTrainingPlanIs: 'This training plan is no longer shared.',
    weeksNoWeightsYou: (a: string | number, b: string | number, c: string | number) => `${a} ${b} · ${c} cycles. No weights: you add them.`,
    day: (a: string | number) => `Day ${a}`,
    setsOnly: (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`,
    setsAndReps: (n: number, reps: string) => `${n} ${n === 1 ? 'set' : 'sets'} · ${reps} reps`,
    unnamed: 'Unnamed',
    saveAsMine: 'Save as mine',
    aCopyOfYour: (a: string | number) => `A copy of your own is saved starting today; it doesn't change your current training plan. If @${a} changes theirs later, your copy doesn't change.`,
    trainingPlan: 'Training plan',
  },
);
