import { zone } from '../zone';

/** Textos de `screens/shared-diet.tsx`. */
export const sharedDiet = zone(
  {
    couldnTLoadIt: 'No se ha podido cargar.',
    couldnTSave: 'No se ha podido guardar',
    by: (a: string | number) => `de @${a}`,
    thisDietIsNo: 'Esta dieta ya no está compartida.',
    oneDayOfThis: (a: string | number, b: string | number, c: string | number, d: string | number) => `Un día de esta dieta: ${a} kcal · P ${b} · H ${c} · G ${d}`,
    kcal: (a: string | number) => `${a} kcal`,
    gKcal: (a: string | number, b: string | number) => `${a} g · ${b} kcal`,
    saveAsMine: 'Guardar como mía',
    aCopyOfYour: (a: string | number) => `Se guarda una copia tuya que empieza hoy; no cambia tu dieta actual. Si @${a} la cambia después, tu copia no cambia.`,
    diet: 'Dieta',
  },
  {
    couldnTLoadIt: 'Couldn\'t load it.',
    couldnTSave: 'Couldn\'t save',
    by: (a: string | number) => `by @${a}`,
    thisDietIsNo: 'This diet is no longer shared.',
    oneDayOfThis: (a: string | number, b: string | number, c: string | number, d: string | number) => `One day of this diet: ${a} kcal · P ${b} · C ${c} · F ${d}`,
    kcal: (a: string | number) => `${a} kcal`,
    gKcal: (a: string | number, b: string | number) => `${a} g · ${b} kcal`,
    saveAsMine: 'Save as mine',
    aCopyOfYour: (a: string | number) => `A copy of your own is saved starting today; it doesn't change your current diet. If @${a} changes theirs later, your copy doesn't change.`,
    diet: 'Diet',
  },
);
