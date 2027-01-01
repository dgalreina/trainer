import { Injectable, Logger } from "@nestjs/common";
import { requestLang } from "../../i18n/language.js";
import { coachTexts } from "../coach-texts.js";
import {
  availableEquipment,
  canDoWith,
  dayLabel,
  type TrainingProposal,
  CHART_DEFAULT_TRAININGS,
  CHART_MAX_TRAININGS,
  dayMeals,
  dietIdOn,
  dietMacros,
  mondayOfIso,
  mayUseStudy,
  muscleVolume,
  planProgress,
  STUDY_ZONE_LABELS,
  searchExercises,
  searchFoods,
  sumMacros,
  trainingProgress,
  type TrainingChart,
} from "@trainer/shared";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import type { z } from "zod";
import { StudyComparisonDoc, StudyConsentDoc, StudyPhotoDoc } from "../../study/study.schema.js";
import { CoachPlanService } from "../plan/coach-plan.service.js";
import { DietsService } from "../../diets/diets.service.js";
import { ExercisesService } from "../../exercises/exercises.service.js";
import { FoodsService } from "../../foods/foods.service.js";
import { ProfileService } from "../../profile/profile.service.js";
import { MealLogsService } from "../../meal-logs/meal-logs.service.js";
import { SessionsService } from "../../sessions/sessions.service.js";
import { SettingsService } from "../../settings/settings.service.js";
import { TrainingsService } from "../../trainings/trainings.service.js";
import { StepsService } from "../../steps/steps.service.js";
import { WeightsService } from "../../weights/weights.service.js";
import { localParts } from "../local-time.js";
import { CoachLogService } from "../log/coach-log.service.js";
import { LogError } from "../log/day-log.js";
import { NutritionTargetsService } from "../nutrition-targets.service.js";
import { CoachProposalsService, ProposalError } from "../proposals/coach-proposals.service.js";
import { TrainingAnalysisWriter } from "../analysis/training-analysis.writer.js";
import { CoachModelPolicy } from "../model-policy.js";
import { describeRoutines, plannedSetText } from "./describe-routines.js";
import { setsPerCycle } from "../card-note.js";
import {
  analyzeTrainingsInput,
  dayLogInput,
  dietDesignSchema,
  logStepsInput,
  fixSessionInput,
  logWeightInput,
  mealLogDesignSchema,
  dietTargetsInput,
  exerciseProgressInput,
  nutritionSummaryInput,
  planDesignSchema,
  recentSessionsInput,
  studyAnalysesInput,
  searchExercisesInput,
  searchFoodsInput,
  trainingDesignSchema,
  trainingSetupInput,
  weightTrendInput,
  dailyStepsInput,
} from "./definitions.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PROGRESS_ROWS = 60;
/** El tope de las notas del perfil (ver `profileSchema`). */
const MAX_NOTES = 1000;
/** Para buscar un entrenamiento por su nombre sin mirar mayúsculas ni tildes. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Un día de comidas tal y como se le cuenta a Claude. */
interface DaySummary {
  date: string;
  today?: true;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  meals: string[];
  pendingToday?: string[];
  kcalIfAllPending?: number;
  removedFromDiet?: string[];
}

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);
const round1 = (n: number) => Math.round(n * 10) / 10;
const kg = (n: number) => (Number.isInteger(n) ? String(n) : String(round1(n)));
/** «8×60» (repeticiones × kg). */
const setText = (s: { reps: number; weightKg: number }) => `${s.reps > 0 ? s.reps : "?"}×${kg(s.weightKg)}`;
/** Lo que devuelve una herramienta: el resultado para Claude y, si preparó un entrenamiento, el id de la propuesta. */
export interface ToolOutcome {
  content: unknown;
  proposalId?: string;
  proposalKind?: "training" | "diet" | "meals" | "plan";
  /** Se ha guardado algo del usuario: la app tiene que recargarlo. */
  changed?: boolean;
  /** Qué se ha guardado, en una frase. */
  action?: string;
  /** La gráfica que la app enseña bajo la respuesta. */
  chart?: TrainingChart;
}

/**
 * Ejecuta las herramientas del entrenador. Cada una lee datos del usuario con los mismos servicios que usa la app y
 * devuelve un resultado compacto (pocas filas, texto corto): lo que se devuelve cuesta tokens en cada vuelta. Los números
 * se calculan aquí, nunca los inventa el modelo.
 */
@Injectable()
export class CoachToolsService {
  private readonly logger = new Logger(CoachToolsService.name);

  constructor(
    private readonly sessions: SessionsService,
    private readonly exercises: ExercisesService,
    private readonly weights: WeightsService,
    private readonly steps: StepsService,
    private readonly settings: SettingsService,
    private readonly trainings: TrainingsService,
    private readonly proposals: CoachProposalsService,
    private readonly foods: FoodsService,
    private readonly diets: DietsService,
    private readonly mealLogs: MealLogsService,
    private readonly nutrition: NutritionTargetsService,
    private readonly profile: ProfileService,
    private readonly log: CoachLogService,
    private readonly plans: CoachPlanService,
    private readonly analysisWriter: TrainingAnalysisWriter,
    private readonly models: CoachModelPolicy,
    @InjectModel(StudyComparisonDoc.name) private readonly studyComparisons: Model<StudyComparisonDoc>,
    @InjectModel(StudyPhotoDoc.name) private readonly studyPhotos: Model<StudyPhotoDoc>,
    @InjectModel(StudyConsentDoc.name) private readonly studyConsents: Model<StudyConsentDoc>,
  ) {}

  /** Ejecuta la herramienta `name`. Un fallo no rompe el chat: se devuelve `{ error }` para que Claude lo explique. */
  async run(userId: string, name: string, input: unknown): Promise<ToolOutcome> {
    try {
      if (name === "proposeTraining") return await this.proposeTraining(userId, input);
      if (name === "proposeDiet") return await this.proposeDiet(userId, input);
      if (name === "proposePlan") return await this.proposePlan(userId, input);
      if (name === "proposeMealLog" || name === "getDayLog" || name === "logWeight" || name === "logSteps" || name === "fixSession") {
        return await this.runLog(userId, name, input);
      }
      if (name === "analyzeTrainings") return await this.analyzeTrainings(userId, analyzeTrainingsInput.parse(input));
      return { content: await this.runRead(userId, name, input) };
    } catch {
      return { content: { error: "No he podido consultar ese dato ahora mismo." } };
    }
  }

  /** Apuntar en el calendario. Lo que no se puede (día futuro, id equivocado…) vuelve a Claude como explicación. */
  private async runLog(userId: string, name: string, input: unknown): Promise<ToolOutcome> {
    try {
      if (name === "getDayLog") return { content: await this.log.dayLog(userId, dayLogInput.parse(input).day) };
      if (name === "logWeight") {
        const content = await this.log.logWeight(userId, logWeightInput.parse(input));
        return { content, changed: true, action: "saved" in content && content.saved ? coachTexts(requestLang()).actions.weight(content.saved.kg, content.saved.day) : undefined };
      }
      if (name === "fixSession") {
        const content = await this.log.fixSession(userId, fixSessionInput.parse(input));
        return { content, changed: true, action: coachTexts(requestLang()).actions.session(content.saved.day) };
      }
      if (name === "logSteps") {
        const content = await this.log.logSteps(userId, logStepsInput.parse(input));
        return { content, changed: true, action: coachTexts(requestLang()).actions.steps(content.saved.steps, content.saved.day) };
      }
      const design = mealLogDesignSchema.safeParse(input);
      if (!design.success) {
        const problem = design.error.issues[0];
        return { content: { error: `No es válido (${problem?.path.join(".") ?? ""}: ${problem?.message ?? ""}). Corrígelo y vuelve a llamar.` } };
      }
      const proposal = await this.proposals.createMealLog(userId, design.data);
      return {
        proposalId: proposal.id,
        proposalKind: "meals",
        content: {
          ok: true,
          changes: proposal.meals.changes.map((c) => ({ day: c.day, action: c.action, name: c.name, time: c.time, kcal: c.kcal })),
          note:
            "El usuario ve una tarjeta debajo de tu mensaje con estos cambios y los botones «Guardar» y «Cambiar algo». En la tarjeta NO se pueden editar las cantidades: si quiere otras, que " +
            "te las diga. Aún NO " +
            "está guardado: no digas que lo está. Contesta en pocas líneas con tu opinión; las calorías son las de aquí.",
        },
      };
    } catch (error) {
      return { content: { error: error instanceof LogError ? error.message : "No he podido apuntarlo ahora mismo." } };
    }
  }

  private async runRead(userId: string, name: string, input: unknown): Promise<unknown> {
    switch (name) {
      case "getRecentSessions":
        return await this.recentSessions(userId, recentSessionsInput.parse(input));
      case "getExerciseProgress":
        return await this.exerciseProgress(userId, exerciseProgressInput.parse(input));
      case "getWeightTrend":
        return await this.weightTrend(userId, weightTrendInput.parse(input));
      case "getDailySteps":
        return await this.dailySteps(userId, dailyStepsInput.parse(input));
      case "getActiveTraining":
        return await this.activeTraining(userId);
      case "searchExercises":
        return await this.searchCatalog(userId, searchExercisesInput.parse(input));
      case "saveTrainingSetup":
        return await this.saveTrainingSetup(userId, trainingSetupInput.parse(input));
      case "listMyExercises":
        return await this.myExercises(userId);
      case "getDietTargets":
        return await this.dietTargets(userId, dietTargetsInput.parse(input));
      case "searchFoods":
        return await this.searchFoodCatalog(userId, searchFoodsInput.parse(input));
      case "getNutritionSummary":
        return await this.nutritionSummary(userId, nutritionSummaryInput.parse(input));
      case "getActiveDiet":
        return await this.activeDiet(userId);
      case "getPlan":
        return await this.currentPlan(userId);
      case "getStudyAnalyses":
        return await this.studyAnalyses(userId, studyAnalysesInput.parse(input));
      default:
        return { error: `Herramienta desconocida: ${name}` };
    }
  }

  /** Los ejercicios que puede hacer donde entrena (en casa, solo los de su material). */
  private async doableExercises(userId: string) {
    const [profile, catalog] = await Promise.all([this.profile.get(userId), this.exercises.listWithEquipment(userId)]);
    const available = availableEquipment(profile);
    return { atHome: available !== null, exercises: catalog.filter((e) => canDoWith(e.equipment, available)) };
  }

  private async myExercises(userId: string) {
    const { atHome, exercises } = await this.doableExercises(userId);
    if (!atHome) return { message: "No consta que entrene en casa: puede usar todo el catálogo (búscalo con searchExercises)." };
    const byCategory: Record<string, string[]> = {};
    for (const e of exercises) (byCategory[e.category] ??= []).push(e.name);
    return {
      exercises: byCategory,
      note: "Si de un grupo no hay ningún ejercicio, no lo metas en el diseño: díselo y sugiere el material que le haría falta.",
    };
  }

  /** Lo que cuenta sobre cómo entrena se queda en su perfil (él lo ve y lo corrige en Yo > Ficha técnica). */
  private async saveTrainingSetup(userId: string, { addNote, ...setup }: z.infer<typeof trainingSetupInput>) {
    let notes: string | undefined;
    let notesFull = false;
    if (addNote) {
      const before = (await this.profile.get(userId)).notes;
      const joined = before ? `${before}\n${addNote}` : addNote;
      if (joined.length > MAX_NOTES) notesFull = true;
      else notes = joined;
    }
    await this.profile.update(userId, { ...setup, ...(notes === undefined ? {} : { notes }) });
    return { ok: true, ...(notesFull ? { notes: "La nota no cabe: pídele que resuma sus notas en Yo > Ficha técnica." } : {}) };
  }

  private async searchCatalog(userId: string, { query }: { query: string }) {
    const { atHome, exercises } = await this.doableExercises(userId);
    const found = searchExercises(exercises, query, 12);
    if (found.length === 0) {
      return {
        message: atHome
          ? `Con su material no hay ningún ejercicio parecido a «${query}». Mira los que sí puede hacer con listMyExercises.`
          : `No hay ningún ejercicio parecido a «${query}» en el catálogo. Puedes diseñar con él igualmente.`,
      };
    }
    return { exercises: found.map((e) => ({ name: e.name, category: e.category })) };
  }

  /** Fase 1 → fase 2: valida el diseño libre, lo hace traducir y deja la propuesta guardada para la tarjeta del chat. */
  private async proposeTraining(userId: string, input: unknown): Promise<ToolOutcome> {
    const design = trainingDesignSchema.safeParse(input);
    if (!design.success) {
      const problem = design.error.issues[0];
      return { content: { error: `El diseño no es válido (${problem?.path.join(".") ?? ""}: ${problem?.message ?? ""}). Corrígelo y vuelve a llamar.` } };
    }
    try {
      const { proposal, substitutions } = await this.proposals.createTraining(userId, design.data);
      const exercises = proposal.training.routines.reduce((n, r) => n + r.slots.length, 0);
      const analysed = await this.analyseProposal(userId, proposal);
      const categories = new Map((await this.exercises.listWithEquipment(userId)).map((e) => [e.id, e.category]));
      return {
        proposalId: proposal.id,
        proposalKind: "training" as const,
        content: {
          ok: true,
          // Contadas por la app: si da cifras, son estas.
          setsPerCycle: setsPerCycle(proposal.training.routines, (id) => categories.get(id)),
          summary: `${proposal.training.routines.length} días, ${exercises} ejercicios, ${proposal.training.durationWeeks} ciclos (un ciclo es una vuelta por todos los días).`,
          ...(analysed
            ? { analysis: "La tarjeta ya lleva la gráfica de series por músculo y este análisis: no lo repitas, contesta en 2 o 3 líneas.", text: analysed }
            : {}),
          // Ejercicios que se han cambiado por otro parecido: menciónalo con naturalidad para que lo que dices coincida con la tarjeta.
          ...(substitutions.length > 0 ? { exercisesChanged: substitutions } : {}),
          note:
            "La propuesta ya está lista y el usuario la ve como una tarjeta debajo de tu mensaje, con «Guardar como mi " +
            "entrenamiento» y «Pedir cambios». Resúmesela en pocas líneas (idea general y por qué) y dile que puede guardarla " +
            "o pedirte cambios. No digas que ya está guardada ni enumeres todos los ejercicios. Si hay exercisesChanged, di en una " +
            "frase cuáles has sustituido y por qué (por ejemplo «el curl nórdico invertido te lo he puesto como sissy squat»).",
        },
      };
    } catch (error) {
      return { content: { error: error instanceof ProposalError ? error.message : "No he podido preparar el entrenamiento ahora mismo." } };
    }
  }

  /** El análisis que sale en la tarjeta. Si falla, la propuesta sale sin él (queda el botón «Analizar» al guardarla). */
  private async analyseProposal(userId: string, proposal: TrainingProposal): Promise<string | null> {
    try {
      const text = await this.analysisWriter.write(userId, proposal.training, this.models.designModel(userId));
      await this.proposals.setAnalysis(userId, proposal.id, text);
      return text;
    } catch (error) {
      // Nunca el texto: son datos de salud.
      this.logger.warn(`Propuesta sin análisis: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  /** Fase 1 → fase 2 de una dieta (ver `CoachProposalsService.createDiet`). Los topes los comprueba el código. */
  private async proposePlan(userId: string, input: unknown): Promise<ToolOutcome> {
    const design = planDesignSchema.safeParse(input);
    if (!design.success) {
      const problem = design.error.issues[0];
      return { content: { error: `El plan no es válido (${problem?.path.join(".") ?? ""}: ${problem?.message ?? ""}). Corrígelo y vuelve a llamar.` } };
    }
    try {
      const proposal = await this.proposals.createPlan(userId, design.data);
      const photos = mayUseStudy((await this.profile.get(userId)).birthDate, localParts(new Date()).day);
      return {
        proposalId: proposal.id,
        proposalKind: "plan" as const,
        content: {
          ok: true,
          endDate: proposal.plan.endDate,
          checkEveryWeeks: proposal.plan.checkEveryWeeks,
          note:
            "El usuario ve una tarjeta debajo de tu mensaje con las fases y los controles, con «Guardar mi plan» y «Pedir cambios». Aún NO está guardado: no digas que lo está. " +
            "Resúmele en pocas líneas la idea (qué hará en cada fase y por qué) y dile que cada " +
            `${proposal.plan.checkEveryWeeks} semanas ${photos ? "le avisarás para subir fotos en el Estudio" : "miraréis juntos su peso y sus marcas (es menor de edad: no le hables de fotos)"}. El entrenamiento y la dieta de cada fase los diseñarás cuando empiece.`,
        },
      };
    } catch (error) {
      return { content: { error: error instanceof ProposalError ? error.message : "No he podido preparar el plan ahora mismo." } };
    }
  }

  private async currentPlan(userId: string) {
    const plan = await this.plans.get(userId);
    if (!plan) return { plan: null, message: "No tiene ningún plan hasta una fecha." };
    const today = localParts(new Date()).day;
    const photos = mayUseStudy((await this.profile.get(userId)).birthDate, today);
    return { plan, progress: planProgress(plan, today, { photos }) };
  }

  /** Los análisis de fotos ya hechos (solo texto; nunca se le enseñan las fotos). Sin consentimiento del Estudio, nada. */
  private async studyAnalyses(userId: string, { limit }: z.infer<typeof studyAnalysesInput>) {
    if (!(await this.studyConsents.exists({ userId }))) return { analyses: [], message: "No usa el Estudio de fotos." };
    const docs = await this.studyComparisons.find({ userId, status: "done" }).sort({ createdAt: -1 }).limit(limit);
    const ids = docs.flatMap((d) => [d.beforeId, d.afterId]);
    const photos = new Map((await this.studyPhotos.find({ userId, _id: { $in: ids } })).map((p) => [p.id, p]));
    const analyses = docs.map((d) => ({
      pose: photos.get(d.beforeId)?.pose ?? null,
      before: photos.get(d.beforeId)?.day ?? null,
      after: photos.get(d.afterId)?.day ?? null,
      summary: d.summary ?? "",
      zones: (d.zones ?? []).map((z) => ({ zone: STUDY_ZONE_LABELS[z.zone] ?? z.zone, change: z.change, note: z.note })),
      ...(d.caveat ? { caveat: d.caveat } : {}),
    }));
    return analyses.length > 0 ? { analyses } : { analyses: [], message: "Aún no hay análisis de fotos. Puede subir fotos en Yo > Estudio y pulsar «Comparación»." };
  }

  private async proposeDiet(userId: string, input: unknown): Promise<ToolOutcome> {
    const design = dietDesignSchema.safeParse(input);
    if (!design.success) {
      const problem = design.error.issues[0];
      return { content: { error: `El diseño no es válido (${problem?.path.join(".") ?? ""}: ${problem?.message ?? ""}). Corrígelo y vuelve a llamar.` } };
    }
    try {
      const { proposal, substitutions } = await this.proposals.createDiet(userId, design.data);
      const { totals, meals } = proposal.diet;
      return {
        proposalId: proposal.id,
        proposalKind: "diet" as const,
        content: {
          ok: true,
          // Estas cifras las ha calculado la app con el catálogo: son las que ve el usuario en la tarjeta. No hagas cuentas propias.
          totalsPerDay: totals,
          meals: meals.map((m) => ({ name: m.name, time: m.time, kcal: m.macros.kcal })),
          ...(substitutions.length > 0 ? { foodsChanged: substitutions } : {}),
          note:
            "La propuesta ya está lista y el usuario la ve como una tarjeta debajo de tu mensaje, con «Guardar como mi " +
            "dieta» y «Pedir cambios». Resúmesela en pocas líneas (idea general, reparto de comidas y los totales de totalsPerDay) " +
            "y dile que puede guardarla o pedirte cambios. No digas que ya está guardada ni enumeres todos los alimentos. Si " +
            "hay foodsChanged, di en una frase cuáles has sustituido.",
        },
      };
    } catch (error) {
      return { content: { error: error instanceof ProposalError ? error.message : "No he podido preparar la dieta ahora mismo." } };
    }
  }

  private async dietTargets(userId: string, { goal }: { goal?: "perder_grasa" | "mantener" | "ganar_musculo" }) {
    const result = await this.nutrition.forUser(userId, goal);
    if ("missing" in result) {
      return {
        missing: result.missing,
        message: "Faltan estos datos del usuario. No diseñes la dieta todavía: pídeselos (los rellena en Yo > Ficha técnica; el peso se anota tocando un hueco del calendario).",
      };
    }
    const { targets, limits } = result;
    return {
      goal: result.goal,
      suggestedPerDay: { kcal: targets.kcal, proteinG: targets.protein, carbsG: targets.carbs, fatG: targets.fat },
      hardLimitsPerDay: { minKcal: limits.minKcal },
      maintenanceKcal: targets.tdee,
      note: "Son orientativos. Diseña dentro de los topes duros; la app rechaza lo que se salga.",
    };
  }

  private async searchFoodCatalog(userId: string, { query }: { query: string }) {
    const found = searchFoods(await this.foods.list(userId), query, 10);
    if (found.length === 0) {
      return { message: `No hay ningún alimento parecido a «${query}» en el catálogo. Puedes diseñar con él igualmente.` };
    }
    return {
      foods: found.map((f) => ({
        foodId: f.id,
        name: f.name,
        category: f.category,
        per100g: { kcal: f.kcal, proteinG: f.protein, carbsG: f.carbs, fatG: f.fat },
        ...(f.portions.length > 0 ? { portions: f.portions.map((p) => `${p.name} = ${p.grams} g`) } : {}),
      })),
    };
  }

  /**
   * Lo comido los últimos días tal y como lo cuenta el calendario de la app: las comidas de la dieta cuentan salvo que ese
   * día se hayan quitado o cambiado, y lo que el usuario registró o editó manda sobre la dieta. Los días son de hora local.
   */
  private async nutritionSummary(userId: string, { days }: { days: number }) {
    const now = localParts(new Date());
    const [settings, catalogList, logs] = await Promise.all([
      this.settings.get(userId),
      this.foods.list(userId),
      // Un día de margen por los husos: luego se reparte por día local.
      this.mealLogs.list(userId, daysAgo(days + 1), new Date(Date.now() + DAY_MS)),
    ]);
    const catalog = new Map(catalogList.map((f) => [f.id, f]));
    const dietCache = new Map<string, Awaited<ReturnType<DietsService["get"]>> | null>();
    const dietOf = async (day: string) => {
      const id = dietIdOn(settings.dietSchedule, day);
      if (!id) return null;
      if (!dietCache.has(id)) dietCache.set(id, await this.diets.get(userId, id).catch(() => null));
      return dietCache.get(id) ?? null;
    };

    const perDay: DaySummary[] = [];
    for (let back = days - 1; back >= 0; back--) {
      const day = localParts(new Date(Date.now() - back * DAY_MS)).day;
      const dayLogs = logs.filter((l) => localParts(new Date(l.date)).day === day);
      const { meals, removed } = dayMeals({
        diet: await dietOf(day),
        logs: dayLogs,
        foods: catalog,
        timeOf: (l) => localParts(new Date(l.date)).time,
      });
      if (meals.length === 0 && removed.length === 0) continue;
      const isToday = day === now.day;
      // Hoy, lo que aún no ha llegado a su hora es «pendiente»: el calendario ya lo suma al día, pero no se lo ha comido todavía.
      const eaten = isToday ? meals.filter((m) => m.time <= now.time) : meals;
      const pending = isToday ? meals.filter((m) => m.time > now.time) : [];
      const total = sumMacros(eaten.map((m) => m.macros));
      const line = (m: (typeof meals)[number]) =>
        `${m.time} ${m.name} ${m.macros.kcal} kcal${m.origin === "dieta" ? " (de la dieta)" : m.origin === "cambiada" ? " (cambiada ese día)" : " (añadida por él)"}`;
      perDay.push({
        date: day,
        ...(isToday ? { today: true } : {}),
        kcal: total.kcal,
        proteinG: total.protein,
        carbsG: total.carbs,
        fatG: total.fat,
        meals: eaten.map(line),
        ...(pending.length > 0 ? { pendingToday: pending.map(line), kcalIfAllPending: sumMacros(meals.map((m) => m.macros)).kcal } : {}),
        ...(removed.length > 0 ? { removedFromDiet: removed } : {}),
      });
    }
    if (perDay.length === 0) return { message: `No hay comidas (ni de la dieta ni registradas) en los últimos ${days} días.` };
    // La media solo cuenta días completos (hoy aún no ha acabado).
    const full = perDay.filter((d) => !d.today);
    const avg = (pick: (d: (typeof perDay)[number]) => number) =>
      full.length === 0 ? null : Math.round(full.reduce((a, d) => a + pick(d), 0) / full.length);
    return {
      note:
        "Es lo mismo que ve el usuario en su calendario: las comidas de la dieta cuentan como comidas hechas salvo que las haya " +
        "quitado o cambiado ese día; lo que ha añadido o editado manda. Un día sin comidas ni dieta no aparece, y no significa que no comiera.",
      today: `${now.day} ${now.time}`,
      daysCounted: full.length,
      averageFullDays: full.length === 0 ? null : { kcal: avg((d) => d.kcal), proteinG: avg((d) => d.proteinG), carbsG: avg((d) => d.carbsG), fatG: avg((d) => d.fatG) },
      perDay,
    };
  }

  private async activeDiet(userId: string) {
    const settings = await this.settings.get(userId);
    if (!settings.activeDietId) return { message: "El usuario no tiene una dieta asignada." };
    const diet = await this.diets.get(userId, settings.activeDietId).catch(() => null);
    if (!diet) return { message: "El usuario no tiene una dieta asignada." };
    const catalog = new Map((await this.foods.list(userId)).map((f) => [f.id, f]));
    return {
      name: diet.name,
      goal: diet.goal,
      totalsPerDay: dietMacros(diet, catalog),
      meals: diet.meals.map((m) => ({
        name: m.name,
        time: m.time,
        foods: m.items.map((i) => `${catalog.get(i.foodId)?.name ?? "Alimento"} ${i.grams} g`),
      })),
    };
  }

  /** id → nombre de todos los ejercicios visibles para el usuario. */
  private async exerciseNames(userId: string): Promise<Map<string, string>> {
    return new Map((await this.exercises.list(userId)).map((e) => [e.id, e.name]));
  }

  private async recentSessions(userId: string, { days, limit }: { days: number; limit: number }) {
    const [sessions, names] = await Promise.all([
      this.sessions.list(userId, limit, daysAgo(days)),
      this.exerciseNames(userId),
    ]);
    if (sessions.length === 0) return { message: `No hay entrenos registrados en los últimos ${days} días.` };
    return {
      sessions: sessions.map((s) => ({
        sessionId: s.id,
        date: s.date.slice(0, 10),
        startTime: localParts(new Date(s.date)).time,
        minutes: s.durationSeconds === undefined ? null : Math.round(s.durationSeconds / 60),
        exercises: s.entries.map((e) => ({
          name: names.get(e.exerciseId) ?? "Ejercicio",
          sets: e.sets.map(setText).join(", "),
          ...(e.technique ? { technique: e.technique } : {}),
        })),
      })),
    };
  }

  private async exerciseProgress(userId: string, { exercise, weeks }: { exercise: string; weeks: number }) {
    const found = (await this.exercises.list(userId, exercise))[0];
    if (!found) return { error: `No encuentro ningún ejercicio llamado «${exercise}» en el catálogo del usuario.` };

    const sessions = await this.sessions.list(userId, 200, daysAgo(weeks * 7));
    const rows = sessions
      .map((s) => {
        const sets = s.entries.filter((e) => e.exerciseId === found.id).flatMap((e) => e.sets);
        if (sets.length === 0) return null;
        // La mejor serie: la de más peso y, a igual peso, la de más repeticiones.
        const best = sets.reduce((a, b) => (b.weightKg > a.weightKg || (b.weightKg === a.weightKg && b.reps > a.reps) ? b : a));
        return { date: s.date.slice(0, 10), bestSet: setText(best), totalSets: sets.length };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null)
      .reverse(); // de la más antigua a la más reciente
    if (rows.length === 0) return { exercise: found.name, message: `No hay series de «${found.name}» en las últimas ${weeks} semanas.` };
    return { exercise: found.name, sessions: rows.slice(-MAX_PROGRESS_ROWS) };
  }

  /** Pasos anotados por día (acumulados hasta la hora en que los anotó), del más reciente al más antiguo. */
  private async dailySteps(userId: string, { days }: { days: number }) {
    const entries = await this.steps.list(userId, daysAgo(days), new Date(Date.now() + DAY_MS));
    return {
      note: "Cada cifra son los pasos acumulados desde las 00:00 hasta 'upTo'; si es temprano, el día aún no ha acabado.",
      days: entries
        .map((e) => ({ day: e.day, steps: e.steps, upTo: localParts(new Date(e.date)).time }))
        .sort((a, b) => b.day.localeCompare(a.day)),
    };
  }

  private async weightTrend(userId: string, { weeks }: { weeks: number }) {
    const entries = await this.weights.list(userId, daysAgo(weeks * 7));
    if (entries.length === 0) return { message: `No hay pesadas registradas en las últimas ${weeks} semanas.` };

    const byWeek = new Map<string, number[]>();
    for (const e of entries) {
      const monday = mondayOfIso(e.date.slice(0, 10));
      byWeek.set(monday, [...(byWeek.get(monday) ?? []), e.weightKg]);
    }
    let previous: number | null = null;
    const weeklyAverages = [...byWeek.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monday, values]) => {
        const avg = round1(values.reduce((a, b) => a + b, 0) / values.length);
        const row = {
          weekStarting: monday,
          avgKg: avg,
          weighIns: values.length,
          changeFromPreviousWeekKg: previous === null ? null : round1(avg - previous),
        };
        previous = avg;
        return row;
      });
    const first = weeklyAverages[0];
    const last = weeklyAverages[weeklyAverages.length - 1];
    return {
      weeklyAverages,
      overallChangeKg: weeklyAverages.length > 1 ? round1(last.avgKg - first.avgKg) : null,
      latestWeighIn: { date: entries[entries.length - 1].date.slice(0, 10), kg: entries[entries.length - 1].weightKg },
    };
  }

  /** Todos sus entrenamientos con las series por grupo muscular, contadas aquí; y la gráfica para la app. */
  private async analyzeTrainings(userId: string, { names, all: everything, chart }: z.infer<typeof analyzeTrainingsInput>): Promise<ToolOutcome> {
    const [settings, all, catalog] = await Promise.all([
      this.settings.get(userId),
      this.trainings.list(userId),
      // Con los archivados: una rutina puede llevar un ejercicio propio que ya no está en la lista.
      this.exercises.listWithEquipment(userId),
    ]);
    if (all.length === 0) return { content: { message: "El usuario no tiene ningún entrenamiento." } };
    // El actual primero; el resto, del más reciente al más antiguo.
    const ordered = [...all].sort((a, b) => Number(b.id === settings.activeTrainingId) - Number(a.id === settings.activeTrainingId));
    const asked = everything || Boolean(names && names.length > 0);
    let selected = ordered;
    if (names && names.length > 0) {
      const wanted = names.map(plain);
      const exact = ordered.filter((t) => wanted.includes(plain(t.name)));
      selected = exact.length > 0 ? exact : ordered.filter((t) => wanted.some((w) => plain(t.name).includes(w)));
      if (selected.length === 0) {
        return { content: { error: "No tiene ningún entrenamiento con ese nombre.", trainings: ordered.map((t) => t.name) } };
      }
    }
    const byId = new Map(catalog.map((e) => [e.id, e]));
    const volumes = selected.map((t) => ({ name: t.name, ...muscleVolume(t.routines, (id) => byId.get(id)?.category) }));
    // Sin nombres se miran los 3 primeros; si los pide, hasta 6. Uno sin ejercicios no pinta nada en la gráfica.
    const limit = asked ? CHART_MAX_TRAININGS : CHART_DEFAULT_TRAININGS;
    const looked = selected.slice(0, limit);
    const charted = volumes.slice(0, limit).filter((v) => v.other > 0 || Object.values(v.sets).some((n) => n > 0));
    const left = selected.slice(limit).map((t) => t.name);
    const show = chart && charted.length > 0;

    const content = {
      note:
        "Las series por grupo son de un ciclo (una vuelta por todas sus rutinas) y cuentan solo el grupo principal de cada " +
        "ejercicio: los tríceps y bíceps trabajan además en presses y remos. No hagas otras cuentas.",
      ...(show
        ? { chart: `El usuario ve debajo de tu mensaje una gráfica de radar con ${charted.map((c) => c.name).join(", ")} y sus cifras: no repitas la tabla.` }
        : {}),
      trainings: looked.map((t, i) => ({
        name: t.name,
        ...(t.id === settings.activeTrainingId ? { current: true } : {}),
        cycles: t.durationWeeks,
        setsPerCycle: { ...volumes[i].sets, otros: volumes[i].other },
        routines: describeRoutines(t.routines, byId),
      })),
      ...(left.length > 0
        ? {
            notLooked: left,
            tellUser: asked
              ? `Dile que de una vez comparas como mucho ${CHART_MAX_TRAININGS} y que estos se han quedado fuera: ${left.join(", ")}.`
              : `Dile en una frase que, como no ha dicho cuáles, has comparado ${looked.map((t) => t.name).join(", ")} (el actual y los más recientes), que puede elegir otros y que comparas hasta ${CHART_MAX_TRAININGS} a la vez.`,
          }
        : {}),
    };
    return { content, ...(show ? { chart: { trainings: charted } } : {}) };
  }

  private async activeTraining(userId: string) {
    const settings = await this.settings.get(userId);
    if (!settings.activeTrainingId) return { message: "El usuario no tiene un entrenamiento asignado." };
    const [training, names] = await Promise.all([
      this.trainings.get(userId, settings.activeTrainingId),
      this.exerciseNames(userId),
    ]);
    const progress = trainingProgress(training, new Date().toISOString().slice(0, 10));
    return {
      name: training.name,
      cycle: `${progress.week} de ${progress.totalWeeks} (un ciclo es una vuelta por todas las rutinas, sin importar los días que tarde)`,
      status: progress.status,
      routines: training.routines.map((r, i) => ({
        day: dayLabel(i),
        name: r.name || null,
        restSeconds: r.restSeconds,
        exercises: r.slots.map((slot) => ({
          name: names.get(slot.exerciseId) ?? "Ejercicio",
          plannedSets: slot.sets.map(plannedSetText).join(", "),
          ...(slot.technique ? { technique: slot.technique } : {}),
          ...(slot.notes ? { notes: slot.notes } : {}),
        })),
      })),
    };
  }
}
