import { Injectable } from "@nestjs/common";
import type { TrainingChart } from "@trainer/shared";
import { InjectModel } from "@nestjs/mongoose";
import { isValidObjectId, type Model } from "mongoose";
import { CoachJobDoc, type CoachJobDocument } from "./coach-job.schema.js";

/** Un mensaje que lleva más de esto «en marcha» se da por perdido (por ejemplo, si se reinició el servidor a mitad). */
export const JOB_STALE_MS = 5 * 60 * 1000;
const PROGRESS_TIMEOUT_MS = 2000;

/** Los mensajes al entrenador que se trabajan en segundo plano (ver `CoachJob` en `@trainer/shared`). */
@Injectable()
export class CoachJobsService {
  constructor(@InjectModel(CoachJobDoc.name) private readonly model: Model<CoachJobDoc>) {}

  create(userId: string, welcome = false): Promise<CoachJobDocument> {
    return this.model.create({ userId, status: "running", welcome });
  }

  /** Da por perdidos los mensajes que llevan demasiado «en marcha» (si no, el índice único bloquearía al usuario). */
  async expireStale(userId: string): Promise<void> {
    await this.model.updateMany(
      { userId, status: "running", createdAt: { $lte: new Date(Date.now() - JOB_STALE_MS) } },
      { $set: { status: "error", errorMessage: "No he podido terminar la consulta. Inténtalo de nuevo.", partial: null, activity: null } },
    );
  }

  /** Borra los trabajos del usuario (llevan el texto de las respuestas). */
  async clearAll(userId: string): Promise<void> {
    await this.model.deleteMany({ userId });
  }

  /** Un mensaje del usuario que todavía se está contestando (y no está perdido). */
  findRunning(userId: string): Promise<CoachJobDocument | null> {
    return this.model.findOne({ userId, status: "running", createdAt: { $gt: new Date(Date.now() - JOB_STALE_MS) } });
  }

  async get(userId: string, id: string): Promise<CoachJobDocument | null> {
    if (!isValidObjectId(id)) return null;
    const job = await this.model.findOne({ _id: id, userId });
    if (job && job.status === "running" && Date.now() - job.createdAt.getTime() > JOB_STALE_MS) {
      job.status = "error";
      job.errorMessage = "No he podido terminar la consulta. Inténtalo de nuevo.";
      job.partial = null;
      job.activity = null;
      await job.save();
    }
    return job;
  }

  /** El avance de un mensaje en marcha (lo que lleva escrito), para enseñarlo mientras se contesta. */
  async progress(id: string, partial: string, activity: string | null): Promise<void> {
    // Con límite de tiempo: la respuesta no se puede quedar esperando a que se guarde el avance.
    await this.model.updateOne({ _id: id, status: "running" }, { $set: { partial, activity } }).maxTimeMS(PROGRESS_TIMEOUT_MS);
  }

  async complete(id: string, reply: string, proposalId: string | null, changed = false, replies: string[] = [], chart: TrainingChart | null = null): Promise<void> {
    // Solo si sigue en marcha: uno que ya se dio por perdido no se «resucita». Se reintenta una vez por si Mongo parpadea.
    const update = () => this.model.updateOne({ _id: id, status: "running" }, { $set: { status: "done", reply, proposalId, changed, replies, chart, partial: null, activity: null } });
    await update().catch(update);
  }

  async fail(id: string, message: string, code?: string): Promise<void> {
    await this.model.updateOne(
      { _id: id, status: "running" },
      { $set: { status: "error", errorMessage: message, errorCode: code ?? null, partial: null, activity: null } },
    );
  }
}
