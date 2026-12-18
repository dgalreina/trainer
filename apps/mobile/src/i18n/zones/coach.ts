import { zone } from '../zone';

/** Textos de `lib/coach.tsx`. */
export const coach = zone(
  {
    greatWorkoutILl: '¡Buen entrenamiento! Voy a echarle un vistazo',
    workoutDoneLetMe: '¡Entreno hecho! Déjame revisarlo',
    wellDoneILl: '¡Bien trabajado! Voy a ver cómo ha ido',
    iCouldnTReview: 'No he podido revisarlo esta vez.',
    iCouldnTGet: 'No he podido recibir la revisión. Si ha terminado, la verás al volver a abrir la app.',
    hiHowCanI: (a: string | number) => `Hola ${a}, ¿en qué puedo ayudarte?`,
    hiHowCanI2: 'Hola, ¿en qué puedo ayudarte?',
    iCouldnTAnswer: 'No he podido responder.',
    itSTakingLonger: 'Está tardando más de lo normal. Vuelve a abrir el chat en un momento.',
    iCouldnTAnswer2: 'No he podido responder ahora mismo. Inténtalo de nuevo.',
    reviewingYourWorkout: 'Revisando tu entreno…',
  },
  {
    greatWorkoutILl: 'Great workout! I\'ll take a look',
    workoutDoneLetMe: 'Workout done! Let me review it',
    wellDoneILl: 'Well done! I\'ll see how it went',
    iCouldnTReview: 'I couldn\'t review it this time.',
    iCouldnTGet: 'I couldn\'t get the review. If it has finished, you\'ll see it when you reopen the app.',
    hiHowCanI: (a: string | number) => `Hi ${a}, how can I help you?`,
    hiHowCanI2: 'Hi, how can I help you?',
    iCouldnTAnswer: 'I couldn\'t answer.',
    itSTakingLonger: 'It\'s taking longer than usual. Reopen the chat in a moment.',
    iCouldnTAnswer2: 'I couldn\'t answer right now. Try again.',
    reviewingYourWorkout: 'Reviewing your workout…',
  },
);
