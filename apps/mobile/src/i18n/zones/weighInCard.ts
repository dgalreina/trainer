import { zone } from '../zone';

/** Textos de `components/weigh-in-card.tsx`. */
export const weighInCard = zone(
  {
    enterAWeightBetween: (a: string | number, b: string | number) => `Escribe un peso entre ${a} y ${b} kg`,
    chooseAValidTime: 'Elige una hora válida',
    couldnTSaveThe: 'No se ha podido guardar la pesada',
    deleteWeighIn: 'Borrar pesada',
    thisWeighInWill: 'Se borrará esta pesada.',
    delete: 'Borrar',
    couldnTDeleteThe: 'No se ha podido borrar la pesada',
    weightOn: (a: string | number) => `Peso del ${a}`,
    weight: 'Peso',
    weightInKilograms: 'Peso en kilos',
    time: 'Hora',
    saveWeighIn: 'Guardar pesada',
    cancel: 'Cancelar',
  },
  {
    enterAWeightBetween: (a: string | number, b: string | number) => `Enter a weight between ${a} and ${b} kg`,
    chooseAValidTime: 'Choose a valid time',
    couldnTSaveThe: 'Couldn\'t save the weigh-in',
    deleteWeighIn: 'Delete weigh-in',
    thisWeighInWill: 'This weigh-in will be deleted.',
    delete: 'Delete',
    couldnTDeleteThe: 'Couldn\'t delete the weigh-in',
    weightOn: (a: string | number) => `Weight on ${a}`,
    weight: 'Weight',
    weightInKilograms: 'Weight in kilograms',
    time: 'Time',
    saveWeighIn: 'Save weigh-in',
    cancel: 'Cancel',
  },
);
