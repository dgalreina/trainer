import { zone } from '../zone';

/** Textos de `components/coach/diet-proposal-card.tsx`. */
export const dietProposalCard = zone(
  {
    couldnTCompleteIt: 'No se ha podido completar.',
    proposalDiscarded: 'Propuesta descartada.',
    savedToYourDiets: 'Guardada en tus dietas',
    kcalADay: (a: string | number) => `${a} kcal al día`,
    kcal: (a: string | number, b: string | number) => `${a} kcal ${b}`,
    g: (a: string | number) => `${a} g`,
    saveAsMyDiet: 'Guardar como mi dieta',
    askForChanges: 'Pedir cambios',
    discard: 'Descartar',
    viewDiet: 'Ver dieta',
    setAsCurrent: 'Marcar como actual',
    thisIsYourCurrent: 'Es tu dieta actual.',
    dietProposed: 'Dieta propuesta',
  },
  {
    couldnTCompleteIt: 'Couldn\'t complete it.',
    proposalDiscarded: 'Proposal discarded.',
    savedToYourDiets: 'Saved to your diets',
    kcalADay: (a: string | number) => `${a} kcal a day`,
    kcal: (a: string | number, b: string | number) => `${a} kcal ${b}`,
    g: (a: string | number) => `${a} g`,
    saveAsMyDiet: 'Save as my diet',
    askForChanges: 'Ask for changes',
    discard: 'Discard',
    viewDiet: 'View diet',
    setAsCurrent: 'Set as current',
    thisIsYourCurrent: 'This is your current diet.',
    dietProposed: 'Diet proposed',
  },
);
