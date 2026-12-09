import { exerciseNameKey } from '@trainer/shared';

/** La ficha de un ejercicio: para qué sirve, cómo se hace y los fallos más habituales. */
export type ExerciseGuide = { purpose: string[]; steps: string[]; avoid: string[] };

/**
 * Por nombre del catálogo base. De momento, una de prueba. **No se escribe de memoria:** cada dato sale de una fuente, que
 * se anota encima.
 */
const GUIDES: Record<string, ExerciseGuide> = {
  // Músculos, codos, muñecas, impulso y recorrido: https://www.strengthlog.com/dumbbell-curl/
  // Palmas arriba frente a de lado (más bíceps al subir; 10 culturistas, en polea): https://pmc.ncbi.nlm.nih.gov/articles/PMC10054060/
  // Funciones del bíceps (doblar el codo y girar el antebrazo): https://www.ncbi.nlm.nih.gov/books/NBK519538
  // Empezar con las manos de lado y acabar con las palmas arriba: https://peerj.com/articles/5165.pdf
  // Las dos últimas solo se vieron en el resumen del buscador (no se abrió la página).
  'curl de biceps con mancuernas': {
    purpose: ['Bíceps y braquial, el músculo de debajo.', 'Acabar con las palmas arriba hace trabajar más al bíceps.'],
    steps: ['Brazos estirados, palmas a los muslos.', 'Sube girando las palmas hacia los hombros, codos pegados.', 'Baja despacio hasta estirar.'],
    avoid: ['Coger impulso o balancearte.', 'Separar los codos o doblar las muñecas.', 'Tanto peso que te quedes a medias.'],
  },
};

export const exerciseGuide = (name: string): ExerciseGuide | undefined => GUIDES[exerciseNameKey(name)];
