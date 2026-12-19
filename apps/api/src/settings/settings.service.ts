import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  AI_PLANS,
  type AiPlan,
  type DietScheduleEntry,
  type UpdateUserSettings,
  type UserSettings,
} from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import { DietDoc } from "../diets/diet.schema.js";
import { TrainingDoc } from "../trainings/training.schema.js";
import { DEFAULT_AI_PLAN } from "../coach/plans.js";
import { SettingsDoc } from "./settings.schema.js";

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(SettingsDoc.name) private readonly model: Model<SettingsDoc>,
    @InjectModel(TrainingDoc.name) private readonly trainings: Model<TrainingDoc>,
    @InjectModel(DietDoc.name) private readonly diets: Model<DietDoc>,
  ) {}

  async get(userId: string): Promise<UserSettings> {
    const doc = await this.model.findOne({ userId });
    const activeDietId = doc?.activeDietId ?? null;
    let dietSchedule: DietScheduleEntry[] = (doc?.dietSchedule ?? []).map((e) => ({
      from: e.from,
      dietId: e.dietId ?? null,
    }));
    // Quien activó una dieta antes de que existiera el calendario: rige desde su fecha de inicio.
    if (dietSchedule.length === 0 && activeDietId && isValidObjectId(activeDietId)) {
      const diet = await this.diets.findOne({ _id: activeDietId, userId }).lean();
      if (diet) dietSchedule = [{ from: diet.startDate, dietId: activeDietId }];
    }
    return {
      activeTrainingId: doc?.activeTrainingId ?? null,
      activeDietId,
      dietSchedule,
      routinesResetAt: doc?.routinesResetAt ? doc.routinesResetAt.toISOString() : null,
      extraBurnKcal: doc?.extraBurnKcal ?? null,
      extraBurnAuto: doc?.extraBurnAuto ?? true,
      onboardedAt: doc?.onboardedAt ? doc.onboardedAt.toISOString() : null,
      coachWelcomed: Boolean(doc?.coachWelcomedAt),
      coachNudges: doc?.coachNudges ?? true,
      pendingTips: (doc?.pendingTips ?? []) as UserSettings["pendingTips"],
    };
  }

  /** El entrenador ya se presentó: no se repite aunque se borre la conversación. */
  async markCoachWelcomed(userId: string): Promise<void> {
    await this.model.updateOne({ userId }, { $set: { coachWelcomedAt: new Date() } }, { upsert: true });
  }

  /** Se reserva el mensaje de hoy: solo uno puede conseguirlo (atómico, también si hay dos servidores a la vez). */
  async claimNudgeDay(userId: string, day: string): Promise<boolean> {
    const res = await this.model.updateOne(
      { userId, coachNudgeDay: { $ne: day }, coachNudges: { $ne: false } },
      { $set: { coachNudgeDay: day }, $push: { coachNudgeDays: { $each: [day], $slice: -8 } } },
    );
    return res.modifiedCount === 1;
  }

  /** Los últimos días en que se le escribió (del más antiguo al más reciente). */
  async nudgeDays(userId: string): Promise<string[]> {
    const doc = await this.model.findOne({ userId }, { coachNudgeDays: 1 }).lean();
    return doc?.coachNudgeDays ?? [];
  }

  /** Apunta a qué hora le toca hoy el mensaje del entrenador (null = hoy no). */
  async setNudgeAt(userId: string, at: Date | null): Promise<void> {
    await this.model.updateOne({ userId }, { $set: { coachNudgeAt: at } }, { upsert: true });
  }

  /** Quién tiene su hora de mensaje entre `from` y `to` y hoy aún no ha recibido. Una sola consulta, con índice. */
  async nudgesDue(from: Date, to: Date, day: string): Promise<string[]> {
    const docs = await this.model
      .find({ coachNudgeAt: { $gte: from, $lte: to }, coachNudges: { $ne: false }, coachNudgeDay: { $ne: day } }, { userId: 1 })
      .lean();
    return docs.map((d) => d.userId);
  }

  /** El plan de IA del usuario. Sin dato, el de las cuentas nuevas (`DEFAULT_AI_PLAN`). */
  async aiPlan(userId: string): Promise<AiPlan> {
    const doc = await this.model.findOne({ userId }).lean();
    return AI_PLANS.find((p) => p === doc?.aiPlan) ?? DEFAULT_AI_PLAN;
  }

  /** Cambia el plan de IA (solo desde el panel de administración: la app normal no puede). */
  async setAiPlan(userId: string, plan: AiPlan): Promise<void> {
    await this.model.updateOne({ userId }, { $set: { aiPlan: plan } }, { upsert: true });
  }

  /** El plan guardado de varios usuarios a la vez. */
  async aiPlans(userIds: string[]): Promise<Map<string, AiPlan>> {
    const docs = await this.model.find({ userId: { $in: userIds } }).lean();
    return new Map(docs.map((d) => [d.userId, AI_PLANS.find((p) => p === d.aiPlan) ?? DEFAULT_AI_PLAN]));
  }

  async update(userId: string, dto: UpdateUserSettings): Promise<UserSettings> {
    if (dto.activeTrainingId) {
      const exists =
        isValidObjectId(dto.activeTrainingId) &&
        (await this.trainings.exists({ _id: dto.activeTrainingId, userId }));
      if (!exists) throw new BadRequestException("Ese entrenamiento no existe");
    }
    if (dto.activeDietId) {
      const exists =
        isValidObjectId(dto.activeDietId) &&
        (await this.diets.exists({ _id: dto.activeDietId, userId }));
      if (!exists) throw new BadRequestException("Esa dieta no existe");
    }
    const { dietSince, routinesResetAt, onboardedAt, ...changes } = dto;
    const set: Record<string, unknown> = { ...changes };
    if (onboardedAt !== undefined) set.onboardedAt = new Date(onboardedAt);
    if (routinesResetAt !== undefined) set.routinesResetAt = routinesResetAt ? new Date(routinesResetAt) : null;
    // Al cambiar de entrenamiento actual empieza un ciclo nuevo de rutinas hechas.
    if (dto.activeTrainingId !== undefined && routinesResetAt === undefined) {
      const current = await this.model.findOne({ userId }).lean();
      if ((current?.activeTrainingId ?? null) !== dto.activeTrainingId) set.routinesResetAt = new Date();
    }
    if (dto.activeDietId !== undefined) {
      // Desde ese día rige la dieta nueva (o ninguna); lo anterior se conserva y lo posterior se descarta.
      const since = dietSince ?? new Date().toISOString().slice(0, 10);
      const current = (await this.get(userId)).dietSchedule;
      set.dietSchedule = [
        ...current.filter((e) => e.from < since),
        { from: since, dietId: dto.activeDietId },
      ];
    }
    // «Nuevo ciclo»: además de soltar las rutinas hechas, el entrenamiento actual pasa al ciclo siguiente. Un cambio de
    // entrenamiento también reinicia las rutinas (arriba), pero no cuenta como ciclo nuevo.
    if (routinesResetAt) {
      const activeId = dto.activeTrainingId !== undefined ? dto.activeTrainingId : (await this.model.findOne({ userId }).lean())?.activeTrainingId;
      if (activeId && isValidObjectId(activeId)) {
        // Con `$ifNull`: los entrenamientos antiguos no tienen el campo y cuentan como ciclo 1.
        await this.trainings.updateOne({ _id: activeId, userId }, [{ $set: { cycle: { $add: [{ $ifNull: ["$cycle", 1] }, 1] } } }], { updatePipeline: true });
      }
    }
    await this.model.updateOne({ userId }, { $set: set }, { upsert: true });
    return this.get(userId);
  }

  /** Si se borra la dieta que estaba activa, deja de haber una activa. */
  async clearActiveDiet(userId: string, dietId: string): Promise<void> {
    await this.model.updateOne({ userId, activeDietId: dietId }, { $set: { activeDietId: null } });
  }

  /** Si se borra el entrenamiento que estaba activo, deja de haber uno activo. */
  async clearActiveTraining(userId: string, trainingId: string): Promise<void> {
    await this.model.updateOne(
      { userId, activeTrainingId: trainingId },
      { $set: { activeTrainingId: null } },
    );
  }
}
