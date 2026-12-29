import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { COACH_MAX_STORED_MESSAGES, type CoachMessage, type CoachStoredMessage, type TrainingChart } from "@trainer/shared";
import type { Model } from "mongoose";
import { CoachMessageDoc, type CoachMessageDocument } from "./coach-message.schema.js";

/** Un mensaje guardado, con el id de la propuesta que lo acompaña (la tarjeta se completa en `CoachService.messages`). */
export type StoredWithProposal = CoachStoredMessage & { proposalId?: string | null; imageKey?: string };

const toStored = (doc: CoachMessageDocument): StoredWithProposal => ({
  id: doc.id,
  role: doc.role,
  content: doc.content,
  createdAt: doc.createdAt.toISOString(),
  proposalId: doc.proposalId ?? null,
  ...(doc.imageKey ? { imageKey: doc.imageKey } : {}),
  ...(doc.pdf ? { pdf: true } : {}),
  ...(doc.chart ? { chart: doc.chart } : {}),
  ...(doc.replies && doc.replies.length > 0 ? { replies: doc.replies } : {}),
});

/** La conversación del usuario con el entrenador, guardada en Mongo. */
@Injectable()
export class CoachConversationService {
  constructor(@InjectModel(CoachMessageDoc.name) private readonly model: Model<CoachMessageDoc>) {}

  /** Los últimos mensajes, del más antiguo al más reciente. */
  async list(userId: string, limit = COACH_MAX_STORED_MESSAGES): Promise<StoredWithProposal[]> {
    const docs = await this.model.find({ userId, hidden: { $ne: true } }).sort({ createdAt: -1 }).limit(limit);
    return docs.reverse().map(toStored);
  }

  /** Lo que el usuario ha escrito desde una fecha (del más antiguo al más reciente), recortado y con tope. */
  async userMessagesSince(userId: string, since: Date, limit = 8): Promise<string[]> {
    const docs = await this.model.find({ userId, role: "user", createdAt: { $gt: since } }).sort({ createdAt: 1 }).limit(limit);
    return docs.map((d) => d.content.slice(0, 400));
  }

  /** Lo que se le pasa a Claude: los mensajes recientes (luego `trimHistory` los recorta por tokens). */
  async history(userId: string, limit = COACH_MAX_STORED_MESSAGES): Promise<(CoachMessage & { fileKey?: string; fileKind?: "image" | "pdf" })[]> {
    const docs = await this.model.find({ userId }).sort({ createdAt: -1 }).limit(limit);
    return docs.reverse().map((d) => ({
      role: d.role,
      // Las consultas con herramientas no se guardan: sin esta nota, Claude veía cifras sin consulta detrás y se
      // «corregía» diciendo que las había inventado. La nota solo viaja a Claude; el usuario no la ve.
      // Si tiene archivo guardado, `CoachService.chat` decide si se le vuelve a enseñar o se le avisa de que ya no lo ve.
      ...(d.pdfKey ? { fileKey: d.pdfKey, fileKind: "pdf" as const } : d.imageKey ? { fileKey: d.imageKey, fileKind: "image" as const } : {}),
      content: d.pdf && !d.pdfKey ? `${d.content}

[Adjuntó un PDF: ya no se te muestra, solo lo que dijiste de él.]` : d.chart ? `${d.content}

[Nota del sistema: para esta respuesta SÍ consultaste analyzeTrainings (datos reales) y el usuario vio la gráfica de: ${d.chart.trainings.map((t) => t.name).join(", ")}. No digas que no lo consultaste ni te corrijas por ello.]` : d.usedTools ? `${d.content}

[Nota del sistema: esta respuesta se basó en datos reales consultados con herramientas en ese momento.]` : d.content,
    }));
  }

  /** Lo que el entrenador hizo en los mensajes recientes: las tarjetas que preparó y lo que apuntó. */
  async actions(userId: string, limit = 20): Promise<{ proposalId: string | null; actions: string[]; createdAt: Date }[]> {
    const docs = await this.model
      .find({ userId, $or: [{ proposalId: { $ne: null } }, { "actions.0": { $exists: true } }] })
      .sort({ createdAt: -1 })
      .limit(limit);
    return docs.reverse().map((d) => ({ proposalId: d.proposalId ?? null, actions: d.actions ?? [], createdAt: d.createdAt }));
  }

  /** Guarda una vuelta completa: lo que dijo el usuario y lo que contestó el entrenador. */
  async appendExchange(
    userId: string,
    userText: string,
    reply: string,
    usedTools = false,
    proposalId: string | null = null,
    hideUserText = false,
    actions: string[] = [],
    imageKey?: string,
    pdfKey?: string,
    replies: string[] = [],
    chart?: TrainingChart,
  ): Promise<void> {
    const now = Date.now();
    await this.model.insertMany([
      { userId, role: "user", content: userText, hidden: hideUserText, createdAt: new Date(now), ...(imageKey ? { imageKey } : {}), ...(pdfKey ? { pdf: true, pdfKey } : {}) },
      { userId, role: "assistant", content: reply, usedTools, proposalId, actions, replies, createdAt: new Date(now + 1), ...(chart ? { chart } : {}) },
    ]);
    await this.prune(userId);
  }

  /** Guarda un mensaje que el entrenador dice por su cuenta (por ejemplo, tras analizar un entreno). */
  async appendCoachMessage(userId: string, content: string, replies: string[] = []): Promise<void> {
    await this.model.create({ userId, role: "assistant", content, replies, createdAt: new Date() });
    await this.prune(userId);
  }

  /** Las fotos que mandó en la conversación (para borrarlas del bucket al borrarla). */
  async imageKeys(userId: string): Promise<string[]> {
    const docs = await this.model.find({ userId, $or: [{ imageKey: { $exists: true } }, { pdfKey: { $exists: true } }] }, { imageKey: 1, pdfKey: 1 }).lean();
    return docs.flatMap((d) => [...(d.imageKey ? [d.imageKey] : []), ...(d.pdfKey ? [d.pdfKey] : [])]);
  }

  /** Borra toda la conversación del usuario. */
  async clear(userId: string): Promise<void> {
    await this.model.deleteMany({ userId });
  }

  // Se conservan los últimos `COACH_MAX_STORED_MESSAGES`: se busca el primero que sobra y se borra desde ahí hacia atrás.
  private async prune(userId: string): Promise<void> {
    const [extra] = await this.model
      .find({ userId })
      .sort({ createdAt: -1 })
      .skip(COACH_MAX_STORED_MESSAGES)
      .limit(1);
    if (extra) await this.model.deleteMany({ userId, createdAt: { $lte: extra.createdAt } });
  }
}
