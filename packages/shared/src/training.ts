import { z } from "zod";
import { routineSchema } from "./routine";

/** Fecha de calendario sin hora, "AAAA-MM-DD". */
const dateSchema = z.iso.date();

export const MAX_TRAINING_WEEKS = 104;

// Los campos de un entrenamiento, sin valores por defecto. Se comparten entre crear y editar:
// en editar un campo ausente debe quedarse como está, y con un `.default()` dentro de un
// `.partial()` Zod lo rellenaría y machacaría el valor guardado.
const trainingFields = {
  name: z.string().trim().min(1).max(100),
  startDate: dateSchema,
  durationWeeks: z.number().int().min(1).max(MAX_TRAINING_WEEKS),
};

/**
 * Entrenamiento (por ejemplo "Fuerza"): un bloque con fecha de inicio y duración en
 * semanas que agrupa las rutinas de cada día ("Pecho + Espalda", "Pierna"...).
 */
export const trainingSchema = z.object({
  id: z.string(),
  userId: z.string(),
  ...trainingFields,
  routines: z.array(routineSchema),
  /** Ciclo en que va (1 = el primero): una vuelta por todas las rutinas. Sube al pulsar «Nuevo ciclo»; sin dato, 1. */
  cycle: z.number().int().min(1).max(MAX_TRAINING_WEEKS + 1).optional(),
  /** Compartido con los amigos: ellos ven las rutinas (sin pesos) y pueden guardar una copia. */
  shared: z.boolean().optional(),
});
export type Training = z.infer<typeof trainingSchema>;

/** Al crearlo no lleva rutinas: se añaden después, una a una. */
export const createTrainingSchema = z.object(trainingFields);
export type CreateTraining = z.input<typeof createTrainingSchema>;

export const updateTrainingSchema = z
  .object(trainingFields)
  .partial()
  .extend({ shared: z.boolean().optional(), cycle: z.number().int().min(1).max(MAX_TRAINING_WEEKS + 1).optional() });
export type UpdateTraining = z.input<typeof updateTrainingSchema>;

export type TrainingStatus = "upcoming" | "active" | "finished";

export interface TrainingProgress {
  status: TrainingStatus;
  /**
   * Ciclo en curso (1-based). Antes de empezar vale 0; al acabar, `totalWeeks`. (El campo se llama «week» por
   * historia: `durationWeeks` y `week` cuentan CICLOS, no semanas naturales.)
   */
  week: number;
  /** Cuántos ciclos dura (`durationWeeks`). */
  totalWeeks: number;
  /** Fecha de fin orientativa, "AAAA-MM-DD": la de empezar + 7 días por ciclo. Pasarse no termina nada. */
  endDate: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toDayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

/**
 * En qué punto va un entrenamiento el día `today` ("AAAA-MM-DD"). El ciclo es el que lleva guardado (`cycle`, que sube
 * al pulsar «Nuevo ciclo»): no depende del calendario. La fecha solo dice si aún no ha empezado y da el fin orientativo.
 * Termina al pasar del último ciclo, no por fecha.
 */
export function trainingProgress(
  training: Pick<Training, "startDate" | "durationWeeks" | "cycle">,
  today: string,
): TrainingProgress {
  const start = toDayNumber(training.startDate);
  const totalDays = training.durationWeeks * 7;
  const elapsed = toDayNumber(today) - start;
  const endDate = new Date((start + totalDays - 1) * DAY_MS).toISOString().slice(0, 10);

  if (elapsed < 0) {
    return { status: "upcoming", week: 0, totalWeeks: training.durationWeeks, endDate };
  }
  const cycle = training.cycle ?? 1;
  if (cycle > training.durationWeeks) {
    return { status: "finished", week: training.durationWeeks, totalWeeks: training.durationWeeks, endDate };
  }
  return {
    status: "active",
    week: cycle,
    totalWeeks: training.durationWeeks,
    endDate,
  };
}

/** Lo que el usuario tiene en marcha ahora. */
export const dietScheduleEntrySchema = z.object({
  /** Día (AAAA-MM-DD) desde el que rige: se mantiene hasta la siguiente entrada. */
  from: dateSchema,
  /** La dieta que se sigue desde ese día, o null si se deja de seguir una. */
  dietId: z.string().nullable(),
});
export type DietScheduleEntry = z.infer<typeof dietScheduleEntrySchema>;

/** Las pantallas que tienen una mini ayuda la primera vez que se entra. */
export const SCREEN_TIPS = ['hoy_vacio', 'hoy', 'entreno', 'calendario', 'entrenos', 'dietas', 'amigos', 'yo'] as const;
export type ScreenTipId = (typeof SCREEN_TIPS)[number];

export const userSettingsSchema = z.object({
  activeTrainingId: z.string().nullable(),
  activeDietId: z.string().nullable(),
  /** Qué dieta rige cada día: sin fin hasta que se cambia o se quita, y antes de cada cambio rige la anterior. */
  dietSchedule: z.array(dietScheduleEntrySchema),
  /**
   * Cuándo se pulsó por última vez «Desmarcar todos» (o se cambió el entrenamiento actual): los entrenos anteriores
   * ya no cuentan para saber qué rutinas están hechas en «Hoy». Null = nunca.
   */
  routinesResetAt: z.iso.datetime({ offset: true }).nullable(),
  /**
   * Gasto diario extra (kcal) por moverte y digerir, que el basal y los entrenos no cuentan: lo estima «Métricas > Peso» comparando el
   * peso con las calorías y el usuario lo aplica a las gráficas. Null = sin aplicar.
   */
  extraBurnKcal: z.number().int().min(0).max(3000).nullable(),
  /** Si el gasto extra se recalcula solo (una vez al día, con datos suficientes) o solo a mano. */
  extraBurnAuto: z.boolean(),
  /** Cuándo terminó (o saltó) la bienvenida de usuario nuevo. Null = no la ha visto. */
  onboardedAt: z.iso.datetime({ offset: true }).nullable(),
  /** El entrenador ya se presentó (solo lo cambia el servidor). */
  coachWelcomed: z.boolean(),
  /** Si el entrenador puede escribirle por su cuenta (un aviso antes de entrenar). Por defecto sí. */
  coachNudges: z.boolean(),
  /** Mini ayudas de pantalla que quedan por enseñar. Solo se llenan al entrar un usuario nuevo en la bienvenida. */
  pendingTips: z.array(z.enum(SCREEN_TIPS)),
});
export type UserSettings = z.infer<typeof userSettingsSchema>;

export const updateUserSettingsSchema = z.object({
  activeTrainingId: z.string().nullable().optional(),
  activeDietId: z.string().nullable().optional(),
  /** Día desde el que rige el cambio de `activeDietId` (por defecto, hoy en el servidor). */
  dietSince: dateSchema.optional(),
  /** Momento desde el que cuentan los entrenos para marcar rutinas como hechas. */
  routinesResetAt: z.iso.datetime({ offset: true }).nullable().optional(),
  /** Gasto diario extra (kcal) que se suma al basal en las gráficas; null lo quita. */
  extraBurnKcal: z.number().int().min(0).max(3000).nullable().optional(),
  extraBurnAuto: z.boolean().optional(),
  coachNudges: z.boolean().optional(),
  onboardedAt: z.iso.datetime({ offset: true }).optional(),
  pendingTips: z.array(z.enum(SCREEN_TIPS)).max(SCREEN_TIPS.length).optional(),
});
export type UpdateUserSettings = z.infer<typeof updateUserSettingsSchema>;

/** La dieta que rige el día `day` (AAAA-MM-DD): la de la última entrada que empieza ese día o antes. */
export function dietIdOn(schedule: DietScheduleEntry[], day: string): string | null {
  let found: string | null = null;
  let foundFrom = "";
  for (const entry of schedule) {
    if (entry.from <= day && entry.from >= foundFrom) {
      found = entry.dietId;
      foundFrom = entry.from;
    }
  }
  return found;
}

/**
 * Qué rutinas de un entrenamiento están hechas en el ciclo en curso. Se recorren los entrenos terminados por orden de
 * fecha (los anteriores a `resetAt` no cuentan): cada uno marca su rutina. Los tics NO se quitan solos al completar
 * todas: solo los limpia el usuario con «Nueva semana» (`resetAt`). Repetir una rutina ya marcada no cambia nada.
 * Un entreno cuenta si TERMINÓ después de `resetAt` (empezó antes de pulsar «Nueva semana» y se finalizó después: cuenta).
 * Limitación conocida: se recalcula con las rutinas de ahora, así que añadir o borrar una rutina a mitad de historial puede
 * cambiar lo marcado.
 */
export function doneRoutineIds(
  routineIds: string[],
  sessions: { routineId?: string; date: string; durationSeconds?: number }[],
  resetAt: string | null,
): Set<string> {
  const wanted = new Set(routineIds);
  const done = new Set<string>();
  const since = resetAt ? Date.parse(resetAt) : -Infinity;
  const ordered = sessions
    .filter(
      (s) =>
        s.routineId !== undefined &&
        wanted.has(s.routineId) &&
        Date.parse(s.date) + (s.durationSeconds ?? 0) * 1000 >= since,
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const session of ordered) {
    done.add(session.routineId as string);
  }
  return done;
}
