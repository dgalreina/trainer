import { exerciseNameKey } from '@trainer/shared';

/** La ficha de un ejercicio: para qué sirve, cómo se hace y los fallos más habituales. */
export type ExerciseGuide = { purpose: string[]; steps: string[]; avoid: string[] };

/**
 * Por nombre del catálogo base. **No se escribe de memoria:** cada dato sale de una fuente, que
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
  // Músculos, rodillas en la línea de los pies, profundidad, talones, lumbar y rebote: https://www.strengthlog.com/squat/
  // Anchura de los pies a gusto, apretar el abdomen y cadera que sube antes: https://strongerbyscience.com/how-to-squat/
  // No se pone «que las rodillas no pasen de la punta del pie»: https://pubmed.ncbi.nlm.nih.gov/14636100/
  'sentadilla con barra': {
    purpose: ['Cuádriceps, glúteos y aductores.', 'La zona lumbar trabaja para mantener la espalda firme.'],
    steps: [
      'Barra arriba en la espalda y pies a una anchura cómoda.',
      'Coge aire, aprieta el abdomen y baja con las rodillas hacia donde apuntan los pies.',
      'Baja hasta que los muslos queden al menos paralelos al suelo y sube.',
    ],
    avoid: ['Levantar los talones o juntar las rodillas.', 'Redondear la zona lumbar o rebotar abajo.', 'Subir la cadera antes que el pecho.'],
  },
};

export const exerciseGuide = (name: string): ExerciseGuide | undefined => GUIDES[exerciseNameKey(name)];
