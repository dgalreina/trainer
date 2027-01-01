import { z } from "zod";
import { MAX_MEAL_GRAMS, mealTimeSchema } from "./diet";
import type { CoachPlan } from "./coach-plan";
import { GOALS } from "./profile";
import { createRoutineSchema, MAX_REST_SECONDS, routineSlotSchema } from "./routine";
import { MAX_TRAINING_WEEKS } from "./training";

/**
 * El diseño LIBRE de un entrenamiento, tal como lo piensa el entrenador (fase 1): sin conocer cómo lo guarda la app. Los
 * ejercicios van por nombre y la técnica y las notas son texto libre («rest-pause solo en la 3.ª serie»). Un traductor
 * lo convierte después al formato de la app (fase 2).
 */
export const trainingDesignSchema = z.object({
  name: z.string().trim().min(1).max(100),
  durationWeeks: z.number().int().min(1).max(MAX_TRAINING_WEEKS).default(8),
  days: z
    .array(
      z.object({
        name: z.string().trim().max(100).default(""),
        restSeconds: z.number().int().min(0).max(MAX_REST_SECONDS).optional(),
        exercises: z
          .array(
            z.object({
              exercise: z.string().trim().min(1).max(120),
              sets: z
                .array(
                  z.object({
                    reps: z.number().int().min(0).max(200).optional(),
                    weightKg: z.number().min(0).max(1000).optional(),
                  }),
                )
                .min(1)
                .max(12),
              technique: z.string().trim().max(300).optional(),
              notes: z.string().trim().max(500).optional(),
            }),
          )
          .min(1)
          .max(15),
      }),
    )
    .min(1)
    .max(7),
});
export type TrainingDesign = z.infer<typeof trainingDesignSchema>;

/** Algo del diseño que la app no puede representar tal cual. Solo lo ve el administrador (panel de sugerencias). */
export const limitationSchema = z.object({
  /** Identificador corto y estable para agrupar casos iguales, por ejemplo `technique_partial_sets`. */
  code: z
    .string()
    .trim()
    .regex(/^[a-z0-9_:.-]{3,80}$/),
  text: z.string().trim().min(1).max(400),
});
export type Limitation = z.infer<typeof limitationSchema>;

/** El entrenamiento ya traducido al formato de la app (fase 2): ejercicios del catálogo por id. */
export const trainingProposalPayloadSchema = z.object({
  name: z.string().trim().min(1).max(100),
  durationWeeks: z.number().int().min(1).max(MAX_TRAINING_WEEKS),
  routines: z
    .array(
      createRoutineSchema.extend({
        slots: z.array(routineSlotSchema.extend({ exerciseName: z.string() })).min(1),
      }),
    )
    .min(1)
    .max(7),
});
export type TrainingProposalPayload = z.infer<typeof trainingProposalPayloadSchema>;

export const PROPOSAL_STATUSES = ["pending", "accepted", "rejected"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** La propuesta tal como la ve la app: una tarjeta en el chat con «Guardar como mi entrenamiento». */
export interface TrainingProposal {
  kind: "training";
  id: string;
  status: ProposalStatus;
  training: TrainingProposalPayload;
  /** El análisis del entrenador, en Markdown (se guarda con el entrenamiento). */
  analysis?: string;
  /** Si ya se aceptó: el id del entrenamiento que se creó (para abrirlo desde la tarjeta). */
  trainingId?: string;
}

// ---------------------------------------------------------------------------------------------
// Dietas

/**
 * El diseño LIBRE de una dieta, tal como lo piensa el entrenador: alimentos por nombre y cantidades en gramos (las
 * calorías y macros no las pone él: las calcula el código). Un traductor lo convierte a alimentos del catálogo.
 */
export const dietDesignSchema = z.object({
  name: z.string().trim().min(1).max(100),
  goal: z.enum(GOALS),
  meals: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        time: mealTimeSchema,
        foods: z
          .array(
            z.object({
              food: z.string().trim().min(1).max(120),
              grams: z.number().positive().max(MAX_MEAL_GRAMS),
            }),
          )
          .min(1)
          .max(15),
      }),
    )
    .min(1)
    .max(8),
});
export type DietDesign = z.infer<typeof dietDesignSchema>;

const macrosSchema = z.object({ kcal: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() });

/** La dieta ya traducida: alimentos del catálogo por id y macros calculadas por el código. */
export const dietProposalPayloadSchema = z.object({
  name: z.string().trim().min(1).max(100),
  goal: z.enum(GOALS),
  meals: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        time: mealTimeSchema,
        items: z
          .array(
            z.object({
              foodId: z.string(),
              foodName: z.string(),
              grams: z.number().positive().max(MAX_MEAL_GRAMS),
            }),
          )
          .min(1),
        macros: macrosSchema,
      }),
    )
    .min(1)
    .max(8),
  totals: macrosSchema,
});
export type DietProposalPayload = z.infer<typeof dietProposalPayloadSchema>;

/** La propuesta de dieta tal como la ve la app: una tarjeta en el chat con «Guardar como mi dieta». */
export interface DietProposal {
  kind: "diet";
  id: string;
  status: ProposalStatus;
  diet: DietProposalPayload;
  /** Si ya se aceptó: el id de la dieta que se creó. */
  dietId?: string;
}

// ---------------------------------------------------------------------------------------------
// Apuntar lo comido (lo que el usuario cuenta en el chat)

const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Los cambios (de uno o varios días) tal como los manda el entrenador: alimentos por id del catálogo y gramos; las calorías, el código. */
export const mealLogDesignSchema = z.object({
  changes: z
    .array(
      z.object({
        /** "AAAA-MM-DD"; sin él, hoy. */
        day: dayText.optional(),
        /** `replace`: comió otra cosa en lugar de esa comida; `skip`: no la hizo; `add`: algo de más. */
        action: z.enum(["replace", "skip", "add"]),
        /** La comida de la dieta que se cambia o se salta (de `getDayLog`). */
        dietMealId: z.string().optional(),
        /** O la comida ya registrada ese día (de `getDayLog`). */
        mealLogId: z.string().optional(),
        name: z.string().trim().min(1).max(60),
        time: mealTimeSchema.optional(),
        items: z.array(z.object({ foodId: z.string(), grams: z.number().positive().max(MAX_MEAL_GRAMS) })).max(15).default([]),
      }),
    )
    .min(1)
    .max(16),
});
export type MealLogDesign = z.infer<typeof mealLogDesignSchema>;

export interface MealLogChange {
  /** "AAAA-MM-DD" */
  day: string;
  action: "replace" | "skip" | "add";
  dietMealId?: string;
  mealLogId?: string;
  name: string;
  time: string;
  items: { foodId: string; foodName: string; grams: number }[];
  /** Calorías de lo comido (0 si se salta), calculadas por el código. */
  kcal: number;
}

export interface MealLogPayload {
  /** De uno o varios días, ordenados por día. */
  changes: MealLogChange[];
}

/** Los días que toca una tarjeta de comidas. */
export const mealLogDays = (payload: MealLogPayload): string[] => [...new Set(payload.changes.map((c) => c.day))];

/** La tarjeta nueva sustituye a una pendiente solo si cubre todos sus días: si no, se perdería lo de los otros. */
export const replacesMealCard = (next: MealLogPayload, previous: MealLogPayload): boolean => {
  const days = new Set(mealLogDays(next));
  return mealLogDays(previous).every((day) => days.has(day));
};

/** La tarjeta con lo que se va a apuntar en el calendario; no se guarda hasta que el usuario lo confirma. */
export interface MealsProposal {
  kind: "meals";
  id: string;
  status: ProposalStatus;
  meals: MealLogPayload;
}

/** El plan hasta una fecha que el entrenador propone; no existe hasta que el usuario lo acepta. */
export interface PlanProposal {
  kind: "plan";
  id: string;
  status: ProposalStatus;
  plan: CoachPlan;
}

export type CoachProposal = TrainingProposal | DietProposal | MealsProposal | PlanProposal;

/** Lo que manda la app al aceptar una propuesta: desde cuándo empieza y si pasa a ser el entrenamiento actual. */
export const acceptProposalSchema = z.object({
  startDate: z.iso.date(),
  setActive: z.boolean().default(false),
});
export type AcceptProposal = z.infer<typeof acceptProposalSchema>;
