import type Anthropic from "@anthropic-ai/sdk";
import { EQUIPMENT, EXPERIENCE_LEVELS, TRAINING_PLACES } from "@trainer/shared";
import { z } from "zod";

/**
 * Las herramientas del entrenador. Casi todas son de solo lectura; `saveTrainingSetup` guarda en el perfil del propio
 * usuario cómo entrena, y las propuestas no se guardan sin que él las acepte. Claude lee la `description` para decidir cuándo usar cada una, así
 * que es lo más importante. Ninguna recibe `userId`: lo pone el servidor, y solo se leen datos del propio usuario.
 */
export const TOOLS: Anthropic.Tool[] = [
  {
    name: "getRecentSessions",
    description:
      "Los entrenos que ha hecho el usuario últimamente, del más reciente al más antiguo: fecha, duración y, por " +
      "ejercicio, sus series (repeticiones × kg). Úsala para hablar de cómo está entrenando o de qué hizo hace poco.",
    input_schema: {
      type: "object",
      properties: {
        days: { type: "integer", minimum: 1, maximum: 120, description: "Cuántos días hacia atrás (por defecto 28)" },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Máximo de entrenos (por defecto 10)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "getExerciseProgress",
    description:
      "La evolución de un ejercicio concreto: la mejor serie de cada sesión, de la más antigua a la más reciente. " +
      "Úsala para hablar de progreso, marcas o estancamientos en un ejercicio («press de banca», «sentadilla»…).",
    input_schema: {
      type: "object",
      properties: {
        exercise: { type: "string", description: "Nombre del ejercicio, por ejemplo «press de banca»" },
        weeks: { type: "integer", minimum: 1, maximum: 52, description: "Cuántas semanas hacia atrás (por defecto 12)" },
      },
      required: ["exercise"],
      additionalProperties: false,
    },
  },
  {
    name: "getWeightTrend",
    description:
      "Cómo ha cambiado el peso del usuario: el peso medio de cada semana y cuánto ha subido o bajado respecto a la " +
      "anterior. Úsala para hablar de la evolución del peso. Un día suelto no vale: el peso varía 1-2 kg por agua y comida.",
    input_schema: {
      type: "object",
      properties: {
        weeks: { type: "integer", minimum: 1, maximum: 52, description: "Cuántas semanas hacia atrás (por defecto 12)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "getDailySteps",
    description:
      "Los pasos que el usuario ha anotado cada día (los copia de la app Salud): por día, los pasos acumulados desde las 00:00 " +
      "hasta la hora en que los anotó. Si anotó pasos a media tarde, el total del día será mayor: no los des por el total. " +
      "Úsala para hablar de cuánto anda. Los días sin dato no los anotó.",
    input_schema: {
      type: "object",
      properties: {
        days: { type: "integer", minimum: 1, maximum: 60, description: "Cuántos días hacia atrás (por defecto 14)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "getActiveTraining",
    description:
      "El entrenamiento que el usuario tiene como actual: nombre, semana en la que va y cada rutina con sus ejercicios " +
      "planeados (series, repeticiones y peso previsto). Úsala para hablar de lo que le toca entrenar o de su plan.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "analyzeTrainings",
    description:
      "TODOS los entrenamientos del usuario (no solo el actual), con sus rutinas y las series por grupo muscular de cada " +
      "uno. Úsala cuando quiera que revises, compares o valores sus entrenamientos, o pregunte por uno que no es el actual. " +
      "Sin `names` ni `all` se miran 3 (el actual y los más recientes); con `all` o `names`, hasta 6. Llámala UNA sola vez y sin " +
      "anunciarlo antes. Con `chart` " +
      "la app le enseña además una gráfica de radar con ellos.",
    input_schema: {
      type: "object",
      properties: {
        names: {
          type: "array",
          items: { type: "string" },
          description: "Nombres de los entrenamientos a mirar (hasta 6). Sin ellos, el actual y los dos más recientes.",
        },
        all: { type: "boolean", description: "SOLO si dice expresamente «todos». «Mis entrenamientos» no basta: entonces no lo pongas." },
        chart: { type: "boolean", description: "Enseñar la gráfica de radar (por defecto sí). Ponlo a false si solo consultas un dato." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "searchExercises",
    description:
      "Busca ejercicios en el catálogo de la app por nombre (tolera erratas y palabras sueltas): devuelve los que existen, " +
      "con su categoría. Úsala al diseñar un entrenamiento para usar nombres de ejercicios que existen y ver qué opciones hay " +
      "de un movimiento. Si no hay resultados, puedes diseñar con ese ejercicio igualmente.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Nombre o parte del nombre, por ejemplo «curl femoral» o «remo»" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "saveTrainingSetup",
    description:
      "Guarda en el perfil del usuario cómo entrena. Úsala en cuanto te cuente (o corrija) dónde entrena, qué material " +
      "tiene en casa, cuántos días puede, su experiencia o una lesión o preferencia que convenga recordar. Manda solo lo " +
      "que haya cambiado. `equipment` es la lista COMPLETA de lo que tiene en casa (sustituye a la anterior): incluye solo " +
      "lo que te haya dicho que tiene, sin suponer nada (unas mancuernas no implican banco). Pon pesos y detalles en " +
      "equipmentNotes.",
    input_schema: {
      type: "object",
      properties: {
        trainingPlace: { type: "string", enum: [...TRAINING_PLACES] },
        equipment: {
          type: "array",
          items: { type: "string", enum: [...EQUIPMENT] },
          description:
            "banco = banco o apoyo firme; rack = soportes o jaula para la barra; paralelas = para fondos; maquina = máquinas de gimnasio",
        },
        equipmentNotes: { type: "string", description: "Detalles en sus palabras, por ejemplo «mancuernas de hasta 20 kg»" },
        daysPerWeek: { type: "integer", minimum: 1, maximum: 7 },
        experience: { type: "string", enum: [...EXPERIENCE_LEVELS] },
        addNote: { type: "string", description: "Lesión, molestia o preferencia nueva que añadir a sus notas, en una frase" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "listMyExercises",
    description:
      "Para quien entrena en casa: TODOS los ejercicios del catálogo que puede hacer con su material, por categoría. " +
      "Llámala antes de diseñarle un entrenamiento y elige de esa lista.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "proposeTraining",
    description:
      "Propone al usuario un entrenamiento completo que acabas de diseñar. Diséñalo como lo haría un buen entrenador, sin " +
      "preocuparte de cómo se guarda: ejercicios por su nombre, cada serie con sus repeticiones (un número por serie) y " +
      "peso orientativo si lo sabes, y técnicas especiales y notas en texto libre (por ejemplo «rest-pause solo en la " +
      "última serie»). La app lo convertirá y le enseñará al usuario una tarjeta para guardarlo; no se guarda sin que él " +
      "lo acepte. Llámala UNA vez con el entrenamiento entero.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nombre del entrenamiento, por ejemplo «Fuerza»" },
        durationWeeks: { type: "integer", minimum: 1, maximum: 52, description: "Duración en ciclos (por defecto 8). Un ciclo es una vuelta por todas las rutinas: normalmente una semana, pero no tiene por qué" },
        days: {
          type: "array",
          description: "Un día de entreno cada uno, en orden",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Por ejemplo «Pecho + Tríceps»" },
              restSeconds: { type: "integer", description: "Descanso entre series de este día, en segundos" },
              exercises: {
                type: "array",
                description: "Los ejercicios del día, en el orden en que se hacen",
                items: {
                  type: "object",
                  properties: {
                    exercise: { type: "string", description: "Nombre del ejercicio" },
                    sets: {
                      type: "array",
                      description: "Una entrada por serie, en orden",
                      items: {
                        type: "object",
                        properties: {
                          reps: { type: "integer", description: "Repeticiones de esa serie" },
                          weightKg: { type: "number", description: "Peso orientativo en kg, solo si lo sabes" },
                        },
                        additionalProperties: false,
                      },
                    },
                    technique: {
                      type: "string",
                      description: "Técnica especial en texto libre (superserie con el siguiente, rest-pause, descendente…), si la hay",
                    },
                    notes: { type: "string", description: "Indicaciones para ese ejercicio" },
                  },
                  required: ["exercise", "sets"],
                  additionalProperties: false,
                },
              },
            },
            required: ["exercises"],
            additionalProperties: false,
          },
        },
      },
      required: ["name", "days"],
      additionalProperties: false,
    },
  },
  {
    name: "getDietTargets",
    description:
      "Los datos para diseñar una dieta a esta persona, calculados por la app: sus calorías y macros orientativos de cada " +
      "día y el tope duro (mínimo de calorías; no hay máximo). Si faltan datos de su perfil (peso, altura, " +
      "edad, sexo, actividad u objetivo) devuelve cuáles faltan: entonces NO diseñes la dieta, pídeselos. Llámala SIEMPRE " +
      "antes de proponer una dieta.",
    input_schema: {
      type: "object",
      properties: {
        goal: { type: "string", enum: ["perder_grasa", "mantener", "ganar_musculo"], description: "Solo si el usuario quiere un objetivo distinto al de su perfil" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "searchFoods",
    description:
      "Busca alimentos en el catálogo de la app por nombre (tolera erratas y palabras sueltas): devuelve los que existen " +
      "con sus calorías y macros por 100 g y sus porciones caseras (por ejemplo «1 huevo» = 58 g). Úsala al diseñar una " +
      "dieta para usar alimentos que existen y para saber cuántos gramos son una unidad.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string", description: "Nombre o parte del nombre, por ejemplo «pechuga» o «arroz»" } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "getNutritionSummary",
    description:
      "Lo que ha comido el usuario en los últimos días, igual que lo ve en su calendario: por día, las comidas con su hora, " +
      "calorías y macros (las de la dieta cuentan como hechas salvo que las haya quitado o cambiado ese día; lo que ha añadido " +
      "o editado manda), lo que aún le queda por comer hoy, y la media de los días completos. Úsala siempre que pregunte " +
      "qué ha comido, cómo va el día o cómo está comiendo.",
    input_schema: {
      type: "object",
      properties: { days: { type: "integer", minimum: 1, maximum: 28, description: "Cuántos días hacia atrás (por defecto 7)" } },
      additionalProperties: false,
    },
  },
  {
    name: "getActiveDiet",
    description:
      "La dieta que el usuario tiene como actual: nombre, objetivo, comidas con su hora y alimentos con gramos, y los " +
      "totales del día. Úsala para hablar de su dieta o para modificarla.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "getDayLog",
    description:
      "Lo que hay en el calendario de un día: las comidas de su dieta (con dietMealId y los foodId de sus alimentos) y su " +
      "estado, las que él ha registrado (con mealLogId), sus pesadas y sus pasos. Llámala SIEMPRE antes de apuntar o " +
      "cambiar una comida.",
    input_schema: {
      type: "object",
      properties: { day: { type: "string", description: "AAAA-MM-DD; sin él, hoy" } },
      additionalProperties: false,
    },
  },
  {
    name: "logWeight",
    description:
      "Apunta en el calendario un peso que el usuario te dice («hoy peso 78,4»). Se guarda al momento. Úsala solo con una " +
      "cifra suya y clara; si dudas del número o del día, pregunta antes.",
    input_schema: {
      type: "object",
      properties: {
        weightKg: { type: "number", minimum: 20, maximum: 400 },
        day: { type: "string", description: "AAAA-MM-DD; sin él, hoy" },
        time: { type: "string", description: "HH:MM, solo si la dice" },
        replaceId: { type: "string", description: "weightId de getDayLog, solo para corregir una pesada equivocada" },
      },
      required: ["weightKg"],
      additionalProperties: false,
    },
  },
  {
    name: "fixSession",
    description:
      "Corrige la duración y/o la hora de inicio de un entreno ya hecho (p. ej. se olvidó finalizarlo y salió de 20 h). Se guarda al " +
      "momento y la app recalcula solo las calorías. Usa antes getRecentSessions para sacar el sessionId. No cambia series ni pesos. " +
      "Si dudas de la cifra, pregunta antes.",
    input_schema: {
      type: "object",
      properties: {
        sessionId: { type: "string", description: "sessionId de getRecentSessions" },
        minutes: { type: "integer", minimum: 1, maximum: 600, description: "Duración real, en minutos" },
        startTime: { type: "string", description: "HH:MM de inicio, en el mismo día del entreno" },
      },
      required: ["sessionId"],
      additionalProperties: false,
    },
  },
  {
    name: "logSteps",
    description:
      "Apunta en el calendario los pasos que el usuario te dice. Se guardan al momento. Hay uno por día (acumulados): si " +
      "ya había, se sustituyen.",
    input_schema: {
      type: "object",
      properties: {
        steps: { type: "integer", minimum: 1, maximum: 100000 },
        day: { type: "string", description: "AAAA-MM-DD; sin él, hoy" },
        time: { type: "string", description: "HH:MM hasta la que cuentan, solo si la dice" },
      },
      required: ["steps"],
      additionalProperties: false,
    },
  },
  {
    name: "proposeMealLog",
    description:
      "Prepara la tarjeta con las comidas que se van a apuntar en el calendario (no se guarda hasta que el usuario la " +
      "confirma). Una sola llamada con todos los cambios, aunque sean de varios días (cada uno con su day). «replace»: comió otra cosa en lugar de esa " +
      "comida; «skip»: no la hizo; «add»: algo de más. Las comidas de la dieta que sí hizo tal cual no hay que ponerlas. " +
      "Los foodId salen de searchFoods o de getDayLog; las calorías las calcula la app.",
    input_schema: {
      type: "object",
      properties: {
        changes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              day: { type: "string", description: "AAAA-MM-DD; sin él, hoy" },
              action: { type: "string", enum: ["replace", "skip", "add"] },
              dietMealId: { type: "string" },
              mealLogId: { type: "string" },
              name: { type: "string", description: "Cómo se llamará la comida, por ejemplo «Sopa de fideos con huevo»" },
              time: { type: "string", description: "HH:MM, solo si la sabes" },
              items: {
                type: "array",
                items: {
                  type: "object",
                  properties: { foodId: { type: "string" }, grams: { type: "number" } },
                  required: ["foodId", "grams"],
                  additionalProperties: false,
                },
              },
            },
            required: ["action", "name"],
            additionalProperties: false,
          },
        },
      },
      required: ["changes"],
      additionalProperties: false,
    },
  },
  {
    name: "proposePlan",
    description:
      "Propone al usuario un PLAN hasta una fecha (por ejemplo «llegar definido al verano»): un objetivo y unas fases SEGUIDAS " +
      "(volumen, definición, mantenimiento…), cada una con su primer y último día. Si te dice la fecha o el tiempo que le queda, " +
      "usa esas fechas; si no, pregúntaselo. Empieza hoy o más adelante (si es un CAMBIO de un plan que ya empezó, conserva el inicio y las fases ya pasadas tal como estaban en la ficha y modifica solo lo que queda), máximo 18 meses, sin huecos entre fases (cada una empieza el " +
      "día siguiente a que acabe la anterior). La app pone un control con fotos del Estudio cada checkEveryWeeks semanas (4 por defecto). " +
      "Se le enseña una tarjeta para guardarlo; no se guarda sin que la acepte. Llámala UNA vez con el plan entero. El entrenamiento " +
      "y la dieta de cada fase se diseñan después, cuando toque.",
    input_schema: {
      type: "object",
      properties: {
        goal: { type: "string", description: "El objetivo con sus palabras, por ejemplo «Llegar al verano definido»" },
        checkEveryWeeks: { type: "integer", minimum: 1, maximum: 12, description: "Cada cuántas semanas hay control de fotos (por defecto 4)" },
        phases: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Por ejemplo «Volumen» o «Definición»" },
              kind: { type: "string", enum: ["volumen", "definicion", "mantenimiento", "otro"] },
              startDate: { type: "string", description: "AAAA-MM-DD, primer día de la fase" },
              endDate: { type: "string", description: "AAAA-MM-DD, último día de la fase (incluido)" },
            },
            required: ["name", "kind", "startDate", "endDate"],
            additionalProperties: false,
          },
        },
      },
      required: ["goal", "phases"],
      additionalProperties: false,
    },
  },
  {
    name: "getPlan",
    description: "El plan hasta una fecha que tiene el usuario (fases, fase actual, controles y días que quedan), o que no tiene ninguno.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "getStudyAnalyses",
    description:
      "Los análisis que ya se han hecho de sus fotos de progreso del Estudio (resumen y zonas por postura, con las fechas de las dos fotos). " +
      "Úsala para hablar de su evolución física con lo que ya se vio. Indicios y tendencias, nunca juicios estéticos. No ves las fotos: si no hay " +
      "análisis o quiere uno nuevo, dile que suba fotos en Yo > Estudio y pulse «Comparación» en la postura.",
    input_schema: {
      type: "object",
      properties: { limit: { type: "integer", minimum: 1, maximum: 6, description: "Cuántos análisis, los más recientes (por defecto 3)" } },
      additionalProperties: false,
    },
  },
  {
    name: "proposeDiet",
    description:
      "Propone al usuario una dieta completa (un día tipo) que acabas de diseñar. Diseña las comidas con su hora y, en " +
      "cada una, los alimentos por su nombre con los GRAMOS de cada uno (no pongas calorías ni macros: las calcula la app). " +
      "La app comprueba el mínimo de calorías: si la dieta no llega, te devuelve el motivo y debes ajustar las cantidades y volver a " +
      "llamar. Se le enseña al usuario una tarjeta para guardarla; no se guarda sin que la acepte. Llámala UNA vez con la " +
      "dieta entera.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nombre de la dieta, por ejemplo «Definición 2200»" },
        goal: { type: "string", enum: ["perder_grasa", "mantener", "ganar_musculo"] },
        meals: {
          type: "array",
          description: "Las comidas del día",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Por ejemplo «Desayuno»" },
              time: { type: "string", description: "Hora «HH:MM», por ejemplo «08:30»" },
              foods: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    food: { type: "string", description: "Nombre del alimento" },
                    grams: { type: "number", description: "Gramos de ese alimento" },
                  },
                  required: ["food", "grams"],
                  additionalProperties: false,
                },
              },
            },
            required: ["name", "time", "foods"],
            additionalProperties: false,
          },
        },
      },
      required: ["name", "goal", "meals"],
      additionalProperties: false,
    },
  },
];

// Lo que Claude manda se valida siempre: no se fía de que respete el esquema.
export const recentSessionsInput = z.object({
  days: z.number().int().min(1).max(120).default(28),
  limit: z.number().int().min(1).max(20).default(10),
});
export const exerciseProgressInput = z.object({
  exercise: z.string().trim().min(1).max(100),
  weeks: z.number().int().min(1).max(52).default(12),
});
export const weightTrendInput = z.object({
  weeks: z.number().int().min(1).max(52).default(12),
});
export const dailyStepsInput = z.object({
  days: z.number().int().min(1).max(60).default(14),
});
export const analyzeTrainingsInput = z.object({
  names: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
  all: z.boolean().default(false),
  chart: z.boolean().default(true),
});
export const searchExercisesInput = z.object({
  query: z.string().trim().min(1).max(100),
});
export const searchFoodsInput = searchExercisesInput;
export const dietTargetsInput = z.object({ goal: z.enum(["perder_grasa", "mantener", "ganar_musculo"]).optional() });
export const studyAnalysesInput = z.object({ limit: z.number().int().min(1).max(6).default(3) });
export const nutritionSummaryInput = z.object({ days: z.number().int().min(1).max(28).default(7) });
const dayInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const timeInput = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional();
export const dayLogInput = z.object({ day: dayInput });
export const logWeightInput = z.object({ weightKg: z.number().min(20).max(400), day: dayInput, time: timeInput, replaceId: z.string().optional() });
export const fixSessionInput = z.object({
  sessionId: z.string(),
  minutes: z.number().int().min(1).max(600).optional(),
  startTime: timeInput.optional(),
});
export const logStepsInput = z.object({ steps: z.number().int().min(1).max(100000), day: dayInput, time: timeInput });

export const trainingSetupInput = z.object({
  trainingPlace: z.enum(TRAINING_PLACES).optional(),
  equipment: z.array(z.enum(EQUIPMENT)).max(EQUIPMENT.length).optional(),
  equipmentNotes: z.string().trim().max(500).optional(),
  daysPerWeek: z.number().int().min(1).max(7).optional(),
  experience: z.enum(EXPERIENCE_LEVELS).optional(),
  addNote: z.string().trim().min(1).max(300).optional(),
});
// El diseño libre lo valida el esquema compartido: es el mismo que usa el traductor.
export { dietDesignSchema, mealLogDesignSchema, planDesignSchema, trainingDesignSchema } from "@trainer/shared";
