import { zone } from '../zone';

/** Textos de `components/coach/plan-proposal-card.tsx`. */
export const planProposalCard = zone(
  {
    couldnTCompleteIt: 'No se ha podido completar.',
    planDiscarded: 'Plan descartado.',
    checkInEvery: (a: string | number, b: string | number, c: string | number) => `Control ${a} cada ${b} ${c}.`,
    withPhotosFromThe: 'con fotos del Estudio',
    ofWeightAndMarks: 'de peso y marcas',
    saveMyPlan: 'Guardar mi plan',
    askForChanges: 'Pedir cambios',
    discard: 'Descartar',
    youLlFindIt: 'Lo tienes en Yo > Ficha técnica y en el calendario.',
    planSaved: 'Plan guardado',
    planProposed: 'Plan propuesto',
    week: 'semana',
    weeks: 'semanas',
  },
  {
    couldnTCompleteIt: 'Couldn\'t complete it.',
    planDiscarded: 'Plan discarded.',
    checkInEvery: (a: string | number, b: string | number, c: string | number) => `Check-in ${a} every ${b} ${c}.`,
    withPhotosFromThe: 'with photos from the Study',
    ofWeightAndMarks: 'of weight and marks',
    saveMyPlan: 'Save my plan',
    askForChanges: 'Ask for changes',
    discard: 'Discard',
    youLlFindIt: 'You\'ll find it in Me > Profile sheet and in the calendar.',
    planSaved: 'Plan saved',
    planProposed: 'Plan proposed',
    week: 'week',
    weeks: 'weeks',
  },
);
