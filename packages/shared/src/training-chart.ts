import type { ExerciseCategory } from "./exercise";

/** Los ejes de la gráfica de radar. Lo demás (funcional, olímpicos, antebrazo, otros) no tiene eje y se cuenta aparte. */
export const MUSCLE_AXES = ["pecho", "espalda", "hombros", "biceps", "triceps", "piernas", "core"] as const;
export type MuscleAxis = (typeof MUSCLE_AXES)[number];

/** Cuántos entrenamientos se comparan si no dice cuáles, y cuántos como mucho si los pide. */
export const CHART_DEFAULT_TRAININGS = 3;
export const CHART_MAX_TRAININGS = 6;

export interface MuscleVolume {
  /** Series por grupo en una vuelta completa (un ciclo). */
  sets: Record<MuscleAxis, number>;
  /** Series de ejercicios sin eje. */
  other: number;
}

export interface TrainingChart {
  trainings: (MuscleVolume & { name: string })[];
}

/** El análisis de un entrenamiento que se pide con un botón desde su pantalla. */
export interface TrainingAnalysis {
  status: "running" | "done" | "error";
  /** El último análisis que salió bien, en Markdown. */
  text?: string;
  /** El entrenamiento ha cambiado desde que se escribió. */
  outdated?: boolean;
  /** El fallo fue del servicio de IA. */
  unavailable?: boolean;
}

/**
 * Series por grupo muscular en un ciclo. Cada ejercicio cuenta solo para su grupo principal (el press de banca, para
 * pecho y no para tríceps): el catálogo no guarda los secundarios.
 */
export function muscleVolume(
  routines: readonly { slots: readonly { exerciseId: string; sets: readonly unknown[] }[] }[],
  categoryOf: (exerciseId: string) => ExerciseCategory | undefined,
): MuscleVolume {
  const sets = Object.fromEntries(MUSCLE_AXES.map((axis) => [axis, 0])) as Record<MuscleAxis, number>;
  let other = 0;
  for (const slot of routines.flatMap((r) => r.slots)) {
    const category = categoryOf(slot.exerciseId);
    if ((MUSCLE_AXES as readonly string[]).includes(category ?? "")) sets[category as MuscleAxis] += slot.sets.length;
    else other += slot.sets.length;
  }
  return { sets, other };
}
