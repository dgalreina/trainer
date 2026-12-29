import type Anthropic from "@anthropic-ai/sdk";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { aiTier, muscleVolume, type Training, type TrainingAnalysis } from "@trainer/shared";
import { createHash, randomUUID } from "node:crypto";
import type { Model } from "mongoose";
import type { AuthUser } from "../../auth/current-user.decorator.js";
import { ExercisesService } from "../../exercises/exercises.service.js";
import { requestLang } from "../../i18n/language.js";
import { TrainingsService } from "../../trainings/trainings.service.js";
import { anthropic, isBillingError, modelsFor, reasoningFor } from "../anthropic.js";
import { CoachContextService } from "../coach-context.service.js";
import { CoachUsageService } from "../coach-usage.service.js";
import { CoachService } from "../coach.service.js";
import { cardPrompt } from "../prompts/index.js";
import { TRAINING_ANALYSIS_PROMPT } from "../prompts/training-analysis.js";
import { describeRoutines } from "../tools/describe-routines.js";
import { TrainingAnalysisDoc, type TrainingAnalysisDocument } from "./training-analysis.schema.js";

/** El tope incluye los tokens de pensamiento. */
const MAX_TOKENS = 3000;
/** Un análisis «en marcha» desde hace más de esto se da por perdido (por ejemplo, si se reinició el servidor). */
const STALE_MS = 3 * 60 * 1000;

/** Lo que hace que un análisis deje de valer: ejercicios, series, repeticiones, técnica, descansos y notas. Los pesos no. */
function trainingHash(training: Training): string {
  const shape = training.routines.map((r) => [
    r.name,
    r.restSeconds,
    r.slots.map((s) => [s.exerciseId, s.sets.map((set) => set.reps ?? null), s.technique ?? null, s.restSeconds ?? null, s.notes ?? ""]),
  ]);
  return createHash("sha1").update(JSON.stringify(shape)).digest("hex");
}

@Injectable()
export class TrainingAnalysisService {
  private readonly logger = new Logger(TrainingAnalysisService.name);

  constructor(
    @InjectModel(TrainingAnalysisDoc.name) private readonly analyses: Model<TrainingAnalysisDoc>,
    private readonly trainings: TrainingsService,
    private readonly exercises: ExercisesService,
    private readonly context: CoachContextService,
    private readonly coach: CoachService,
    private readonly usage: CoachUsageService,
  ) {}

  /** El análisis guardado de ese entrenamiento, si lo hay. */
  async get(userId: string, trainingId: string): Promise<TrainingAnalysis | null> {
    const training = await this.trainings.get(userId, trainingId);
    const doc = await this.analyses.findOne({ userId, trainingId });
    return doc ? this.toDto(doc, training) : null;
  }

  /** Pide el análisis (en segundo plano; la app pregunta por el resultado con `get`). */
  async start(user: AuthUser, trainingId: string): Promise<TrainingAnalysis> {
    const { userId } = user;
    const training = await this.trainings.get(userId, trainingId);
    if (!training.routines.some((r) => r.slots.length > 0)) {
      throw new BadRequestException("Este entrenamiento todavía no tiene ejercicios");
    }
    const hash = trainingHash(training);
    const existing = await this.analyses.findOne({ userId, trainingId });
    // Si ya está hecho y el entrenamiento no ha cambiado, no se gasta otro.
    if (existing?.status === "done" && existing.hash === hash) return this.toDto(existing, training);
    await this.coach.assertQuota(user);

    // Reserva atómica: dos toques seguidos o dos dispositivos no gastan dos análisis.
    const token = randomUUID();
    let doc: TrainingAnalysisDocument | null = await this.analyses.findOneAndUpdate(
      { userId, trainingId, $or: [{ status: { $ne: "running" } }, { updatedAt: { $lt: new Date(Date.now() - STALE_MS) } }] },
      { $set: { status: "running", runToken: token, unavailable: false } },
      { new: true },
    );
    if (!doc) {
      try {
        doc = await this.analyses.create({ userId, trainingId, status: "running", runToken: token });
      } catch (error) {
        // Ya había uno en marcha: es el que manda.
        if ((error as { code?: number }).code !== 11000) throw error;
        const current = await this.analyses.findOne({ userId, trainingId });
        if (!current) throw error;
        return this.toDto(current, training);
      }
    }
    void this.run(doc.id, token, user, training, hash);
    return this.toDto(doc, training);
  }

  private async run(id: string, token: string, user: AuthUser, training: Training, hash: string): Promise<void> {
    const lang = requestLang();
    try {
      const [card, catalog, month] = await Promise.all([
        this.context.buildCard(user.userId),
        this.exercises.listWithEquipment(user.userId),
        this.coach.monthUsage(user),
      ]);
      const byId = new Map(catalog.map((e) => [e.id, e]));
      const volume = muscleVolume(training.routines, (exerciseId) => byId.get(exerciseId)?.category);
      const data = {
        name: training.name,
        cycles: training.durationWeeks,
        setsPerCycle: { ...volume.sets, otros: volume.other },
        routines: describeRoutines(training.routines, byId),
      };
      const model = modelsFor(aiTier(month.totalTokens, month.capTokens)).design;
      const response = await anthropic().messages.create({
        model,
        max_tokens: MAX_TOKENS,
        ...reasoningFor(model),
        system: [{ type: "text", text: TRAINING_ANALYSIS_PROMPT }, { type: "text", text: cardPrompt(card, lang) }],
        messages: [{ role: "user", content: `Analiza este entrenamiento:\n${JSON.stringify(data)}` }],
      });
      await this.usage.record(
        user.userId,
        model,
        {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
        },
        response.stop_reason,
      );
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      if (!text || response.stop_reason === "refusal") throw new Error(`Sin análisis (${response.stop_reason})`);
      await this.analyses.updateOne({ _id: id, runToken: token }, { $set: { status: "done", text, hash } });
    } catch (error) {
      // Nunca el texto: son datos de salud.
      this.logger.error(`El análisis de un entrenamiento falló: ${error instanceof Error ? error.message : String(error)}`);
      await this.analyses
        .updateOne({ _id: id, runToken: token }, { $set: { status: "error", unavailable: isBillingError(error) } })
        .catch(() => undefined);
    }
  }

  private toDto(doc: TrainingAnalysisDocument, training: Training): TrainingAnalysis {
    const lost = doc.status === "running" && Date.now() - doc.updatedAt.getTime() > STALE_MS;
    return {
      status: lost ? "error" : doc.status,
      ...(doc.text ? { text: doc.text, outdated: doc.hash !== trainingHash(training) } : {}),
      ...(doc.status === "error" && doc.unavailable ? { unavailable: true } : {}),
    };
  }
}
