import { zone } from '../zone';

/** Textos de `components/coach/proposal-card.tsx`. */
export const proposalCard = zone(
  {
    couldnTCompleteIt: 'No se ha podido completar.',
    proposalDiscarded: 'Propuesta descartada.',
    savedToYourTraining: 'Guardado en tus entrenos',
    day: 'día',
    days: 'días',
    ex: (a: string | number, b: string | number) => `${a} ej. ${b}`,
    saveAsMyTraining: 'Guardar como mi entrenamiento',
    askForChanges: 'Pedir cambios',
    discard: 'Descartar',
    viewTrainingPlan: 'Ver entrenamiento',
    setAsCurrent: 'Marcar como actual',
    thisIsYourCurrent: 'Es tu entrenamiento actual.',
    trainingProposed: 'Entrenamiento propuesto',
    week: 'ciclo',
    weeks: 'ciclos',
  },
  {
    couldnTCompleteIt: 'Couldn\'t complete it.',
    proposalDiscarded: 'Proposal discarded.',
    savedToYourTraining: 'Saved to your training plans',
    day: 'day',
    days: 'days',
    ex: (a: string | number, b: string | number) => `${a} ex. ${b}`,
    saveAsMyTraining: 'Save as my training plan',
    askForChanges: 'Ask for changes',
    discard: 'Discard',
    viewTrainingPlan: 'View training plan',
    setAsCurrent: 'Set as current',
    thisIsYourCurrent: 'This is your current training plan.',
    trainingProposed: 'Training plan proposed',
    week: 'cycle',
    weeks: 'cycles',
  },
);
