import type { Lang } from "@trainer/shared";

/**
 * Los textos fijos que el entrenador guarda en la conversación cuando la IA no llegó a escribir su respuesta
 * (propuesta preparada o cosas apuntadas). Van en el idioma de quien los recibe; la estructura del inglés debe cumplir
 * la del español.
 */
const ES = {
  prepared: {
    plan: "Te he preparado el plan. Revísalo en la tarjeta de abajo.",
    meals: "Te he preparado lo que voy a apuntar. Revísalo en la tarjeta de abajo.",
    diet: "Te he preparado la dieta. Debajo tienes la tarjeta para guardarla o pedirme cambios.",
    training: "Te he preparado el entrenamiento. Debajo tienes la tarjeta para guardarlo o pedirme cambios.",
  },
  noted: (actions: string[]) => `He apuntado ${actions.join(" y ")}.`,
  actions: {
    weight: (kg: number, day: string) => `un peso de ${kg} kg del ${day}`,
    session: (day: string) => `la duración/hora del entreno del ${day}`,
    steps: (steps: number, day: string) => `${steps} pasos del ${day}`,
  },
};

const EN: typeof ES = {
  prepared: {
    plan: "I've prepared your plan. Review it on the card below.",
    meals: "I've prepared what I'm about to log. Review it on the card below.",
    diet: "I've prepared your diet. Below is the card to save it or ask me for changes.",
    training: "I've prepared your training. Below is the card to save it or ask me for changes.",
  },
  noted: (actions: string[]) => `I've logged ${actions.join(" and ")}.`,
  actions: {
    weight: (kg: number, day: string) => `a weight of ${kg} kg on ${day}`,
    session: (day: string) => `the duration/time of your workout on ${day}`,
    steps: (steps: number, day: string) => `${steps} steps on ${day}`,
  },
};

export const coachTexts = (lang: Lang): typeof ES => (lang === "en" ? EN : ES);
