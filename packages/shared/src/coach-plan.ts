import { z } from "zod";

/**
 * El plan hasta una fecha (por ejemplo «en verano, definido»): un objetivo y unas fases seguidas (volumen, definición…),
 * con un control cada pocas semanas para subir las fotos del Estudio y ver la evolución. Lo propone el entrenador con una
 * tarjeta y no existe hasta que el usuario la acepta; las fechas las valida el código.
 */

export const PLAN_PHASE_KINDS = ["volumen", "definicion", "mantenimiento", "otro"] as const;
export type PlanPhaseKind = (typeof PLAN_PHASE_KINDS)[number];

export const PLAN_PHASE_LABELS: Record<PlanPhaseKind, string> = {
  volumen: "Volumen",
  definicion: "Definición",
  mantenimiento: "Mantenimiento",
  otro: "Otra",
};

/** Un plan no pasa de este tiempo ni baja de una semana. */
export const MAX_PLAN_DAYS = 550;
export const MIN_PLAN_DAYS = 7;
export const MAX_PLAN_PHASES = 8;
export const DEFAULT_CHECK_WEEKS = 4;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const planPhaseSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(PLAN_PHASE_KINDS),
  /** "AAAA-MM-DD", el primer día de la fase. */
  startDate: day,
  /** "AAAA-MM-DD", el último día de la fase (incluido). */
  endDate: day,
});
export type PlanPhase = z.infer<typeof planPhaseSchema>;

/** Lo que manda el entrenador (y lo que se guarda). */
export const planDesignSchema = z.object({
  goal: z.string().trim().min(1).max(200),
  /** Cada cuántas semanas hay control de fotos. */
  checkEveryWeeks: z.number().int().min(1).max(12).optional(),
  phases: z.array(planPhaseSchema).min(1).max(MAX_PLAN_PHASES),
});
export type PlanDesign = z.infer<typeof planDesignSchema>;

export interface CoachPlan {
  goal: string;
  checkEveryWeeks: number;
  phases: PlanPhase[];
  /** El último día del plan. */
  endDate: string;
}

const MS_DAY = 24 * 60 * 60 * 1000;
const toMs = (d: string) => {
  const ms = Date.parse(`${d}T12:00:00Z`);
  // Date.parse admite el 30 de febrero (lo normaliza): se comprueba que la fecha vuelve igual.
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== d ? NaN : ms;
};
/** Días entre dos fechas "AAAA-MM-DD" (b − a). */
export const planDaysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / MS_DAY);
export const planAddDays = (d: string, n: number) => new Date(toMs(d) + n * MS_DAY).toISOString().slice(0, 10);

/**
 * Por qué un plan no vale (para devolvérselo al entrenador y que lo reajuste), o `null` si está bien.
 *
 * Con un plan en marcha (`current`), lo ya pasado no se toca: las fases terminadas se quedan igual y la de ahora conserva
 * su tipo y su inicio. Un plan nuevo, o que sustituye a uno ya terminado, empieza hoy o más adelante. `graceDays` da
 * margen al guardar una tarjeta propuesta unos días antes.
 */
export function planProblem(design: PlanDesign, today: string, current: CoachPlan | null = null, graceDays = 0): string | null {
  const phases = design.phases;
  for (const [i, p] of phases.entries()) {
    if (Number.isNaN(toMs(p.startDate)) || Number.isNaN(toMs(p.endDate))) return `La fase ${i + 1} tiene una fecha que no existe.`;
    if (p.endDate < p.startDate) return `La fase «${p.name}» acaba antes de empezar.`;
    if (i > 0 && p.startDate !== planAddDays(phases[i - 1].endDate, 1)) {
      return `La fase «${p.name}» debe empezar el día siguiente a que acabe «${phases[i - 1].name}» (${planAddDays(phases[i - 1].endDate, 1)}): las fases van seguidas, sin huecos ni solapes.`;
    }
  }
  if (phases[phases.length - 1].endDate < today) return `El plan no puede acabar antes de hoy (${today}).`;
  const floor = planAddDays(today, -graceDays);
  const live = current && current.endDate >= floor && current.phases[0].startDate < floor ? current : null;
  if (live) {
    for (const [i, old] of live.phases.entries()) {
      if (old.startDate >= floor) break;
      const p = phases[i];
      const ended = old.endDate < floor;
      if (!p || p.startDate !== old.startDate || p.kind !== old.kind || (ended ? p.endDate !== old.endDate : p.endDate < planAddDays(floor, -1))) {
        return ended
          ? `Lo ya pasado no se cambia: la fase ${i + 1} debe seguir siendo «${old.name}» (${old.kind}), del ${old.startDate} al ${old.endDate}.`
          : `La fase en curso, la ${i + 1}, ya empezó: conserva su tipo (${old.kind}) y su inicio (${old.startDate}) y no la acabes antes de ayer.`;
      }
    }
  } else if (phases[0].startDate < floor) {
    return `El plan no puede empezar en el pasado (hoy es ${today}): empieza hoy o más adelante.`;
  }
  const total = planDaysBetween(phases[0].startDate, phases[phases.length - 1].endDate) + 1;
  if (total < MIN_PLAN_DAYS) return "Un plan dura al menos una semana.";
  if (total > MAX_PLAN_DAYS) return "Un plan no puede durar más de 18 meses: propón solo hasta ahí (luego se continúa con otro).";
  return null;
}

/** Normaliza lo que manda el entrenador al plan que se guarda. */
export function planFromDesign(design: PlanDesign): CoachPlan {
  return {
    goal: design.goal,
    checkEveryWeeks: design.checkEveryWeeks ?? DEFAULT_CHECK_WEEKS,
    phases: design.phases,
    endDate: design.phases[design.phases.length - 1].endDate,
  };
}

export type PlanMarkKind = "inicio" | "fase" | "control" | "meta";
export interface PlanMark {
  day: string;
  kind: PlanMarkKind;
  label: string;
  /** La fase de la que habla (la que empieza, o en la que cae el control). */
  phase: string;
  /** Un cambio de fase que cae en día de control: también toca mirar la evolución. */
  control?: boolean;
}

/** Las fotos del Estudio son solo para mayores de edad: a un menor, el control le habla de peso y marcas. */
export interface PlanMarkOptions {
  photos?: boolean;
}

/** Los días señalados del plan: el inicio, cada cambio de fase, cada control de fotos y la meta. Ordenados por día. */
export function planMarks(plan: CoachPlan, { photos = true }: PlanMarkOptions = {}): PlanMark[] {
  const checkText = photos ? "sube tus fotos del Estudio" : "peso y marcas";
  const marks = new Map<string, PlanMark>();
  const first = plan.phases[0];
  marks.set(first.startDate, { day: first.startDate, kind: "inicio", label: `Empieza el plan: ${first.name}`, phase: first.name });
  for (const p of plan.phases.slice(1)) {
    marks.set(p.startDate, { day: p.startDate, kind: "fase", label: `Empieza la fase: ${p.name}`, phase: p.name });
  }
  const step = plan.checkEveryWeeks * 7;
  for (let n = step; ; n += step) {
    const d = planAddDays(first.startDate, n);
    if (d >= plan.endDate) break;
    const same = marks.get(d);
    if (same) {
      if (same.kind === "fase") marks.set(d, { ...same, control: true, label: `${same.label} · control: ${checkText}` });
      continue;
    }
    const phase = plan.phases.find((p) => p.startDate <= d && d <= p.endDate)?.name ?? "";
    marks.set(d, { day: d, kind: "control", label: `Control: ${checkText}`, phase });
  }
  marks.set(plan.endDate, { day: plan.endDate, kind: "meta", label: "Fin del plan: ¡a ver cómo has llegado!", phase: plan.phases[plan.phases.length - 1].name });
  return [...marks.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export interface PlanProgress {
  status: "upcoming" | "active" | "finished";
  /** La fase de hoy (o la primera si aún no ha empezado), con su semana. */
  phase: { name: string; kind: PlanPhaseKind; week: number; totalWeeks: number };
  /** Días hasta el último día del plan (0 si hoy es el último; negativo no sale: ya terminó). */
  daysLeft: number;
  /** El siguiente día de control, cambio de fase o meta (desde hoy, incluido). */
  next: PlanMark | null;
}

export function planProgress(plan: CoachPlan, today: string, options?: PlanMarkOptions): PlanProgress {
  const status = today < plan.phases[0].startDate ? "upcoming" : today > plan.endDate ? "finished" : "active";
  const current =
    status === "upcoming" ? plan.phases[0] : status === "finished" ? plan.phases[plan.phases.length - 1] : (plan.phases.find((p) => p.startDate <= today && today <= p.endDate) ?? plan.phases[0]);
  const totalWeeks = Math.max(1, Math.ceil((planDaysBetween(current.startDate, current.endDate) + 1) / 7));
  const week = status === "active" ? Math.min(totalWeeks, Math.floor(planDaysBetween(current.startDate, today) / 7) + 1) : status === "finished" ? totalWeeks : 0;
  return {
    status,
    phase: { name: current.name, kind: current.kind, week, totalWeeks },
    daysLeft: Math.max(0, planDaysBetween(today, plan.endDate)),
    next: planMarks(plan, options).find((m) => m.day >= today && m.kind !== "inicio") ?? null,
  };
}

/** Una línea para la ficha del entrenador. */
export function planSummaryLine(plan: CoachPlan, today: string, options?: PlanMarkOptions): string {
  const p = planProgress(plan, today, options);
  const base = `Objetivo: «${plan.goal}», hasta el ${plan.endDate}`;
  if (p.status === "finished") return `${base}: el plan ya terminó (pregúntale qué quiere ahora).`;
  if (p.status === "upcoming") return `${base}: empieza el ${plan.phases[0].startDate} con «${p.phase.name}».`;
  return (
    `${base} (quedan ${p.daysLeft} días). Fase actual: «${p.phase.name}» (${PLAN_PHASE_LABELS[p.phase.kind].toLowerCase()}), semana ${p.phase.week} de ${p.phase.totalWeeks}` +
    (p.next ? `. Próximo hito: ${p.next.day} (${p.next.label.toLowerCase()})` : "") +
    `. Fases: ${plan.phases.map((ph) => `${ph.name} ${ph.startDate}→${ph.endDate}`).join("; ")}.`
  );
}
