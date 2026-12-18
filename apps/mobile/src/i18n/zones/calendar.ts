import { zone } from '../zone';

/** Textos de `screens/calendar.tsx`. */
export const calendar = zone(
  {
    theDietStarts: (a: string | number) => `Comienza la dieta «${a}»`,
    theTrainingPlanStarts: (a: string | number) => `Comienza el entrenamiento «${a}»`,
    phaseStartsCheckIn: (a: string | number) => `Empieza la fase: ${a} · control`,
    deleteMeal: 'Borrar comida',
    willBeRemovedFrom: (a: string | number) => `Se quitará «${a}» solo de este día. Tu dieta no cambia.`,
    atWillBeDeleted: (a: string | number, b: string | number) => `Se borrará «${a}» de las ${b}.`,
    delete: 'Borrar',
    goToToday: 'Ir a hoy',
    today: 'Hoy',
    addAt: (a: string | number) => `Añadir a las ${a}`,
    whatAreYouTraining: (a: string | number) => `¿Qué entrenas a las ${a}?`,
    youDonTHave: 'No tienes un entrenamiento actual con rutinas. Elígelo en Entrenos.',
    back: 'Atrás',
    checkIn: 'Control',
  },
  {
    theDietStarts: (a: string | number) => `The diet "${a}" starts`,
    theTrainingPlanStarts: (a: string | number) => `The training plan "${a}" starts`,
    phaseStartsCheckIn: (a: string | number) => `Phase starts: ${a} · check-in`,
    deleteMeal: 'Delete meal',
    willBeRemovedFrom: (a: string | number) => `"${a}" will be removed from this day only. Your diet doesn't change.`,
    atWillBeDeleted: (a: string | number, b: string | number) => `"${a}" at ${b} will be deleted.`,
    delete: 'Delete',
    goToToday: 'Go to today',
    today: 'Today',
    addAt: (a: string | number) => `Add at ${a}`,
    whatAreYouTraining: (a: string | number) => `What are you training at ${a}?`,
    youDonTHave: 'You don\'t have a current training plan with routines. Choose one in Training.',
    back: 'Back',
    checkIn: 'Check-in',
  },
);
