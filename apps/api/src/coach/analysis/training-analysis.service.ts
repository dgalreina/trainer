import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { aiTier, type Training, type TrainingAnalysis } from "@trainer/shared";
import { randomUUID } from "node:crypto";
import type { Model } from "mongoose";
import type { AuthUser } from "../../auth/current-user.decorator.js";
import { TrainingsService } from "../../trainings/trainings.service.js";
import { isBillingError, modelsFor } from "../anthropic.js";
import { CoachService } from "../coach.service.js";
import { TrainingAnalysisDoc, type TrainingAnalysisDocument } from "./training-analysis.schema.js";
import { TrainingAnalysisWriter, trainingHash } from "./training-analysis.writer.js";

/** Un análisis «en marcha» desde hace más de esto se da por perdido (por ejemplo, si se reinició el servidor). */
const STALE_MS = 3 * 60 * 1000;

@Injectable()
export class TrainingAnalysisService {
  private readonly logger = new Logger(TrainingAnalysisService.name);

  constructor(
    @InjectModel(TrainingAnalysisDoc.name) private readonly analyses: Model<TrainingAnalysisDoc>,
    private readonly trainings: TrainingsService,
    private readonly coach: CoachService,
    private readonly writer: TrainingAnalysisWriter,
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
    try {
      const month = await this.coach.monthUsage(user);
      const text = await this.writer.write(user.userId, training, modelsFor(aiTier(month.totalTokens, month.capTokens)).design);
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
