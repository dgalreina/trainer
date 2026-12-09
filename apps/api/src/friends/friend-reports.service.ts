import { HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { AdminReport, ReportReason, ReportStatus } from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import { randomUUID } from "node:crypto";
import { PhotoStorage } from "../photos/photo-storage.js";
import { PhotosService } from "../photos/photos.service.js";
import {
  FriendMessageDoc,
  FriendReportDoc,
  FriendshipDoc,
  SocialProfileDoc,
} from "./friends.schema.js";

/** Denuncias al día por persona: contra quien las use para molestar. */
const MAX_REPORTS_PER_DAY = 10;
/** Cuántos mensajes anteriores se guardan como contexto. */
const CONTEXT_MESSAGES = 4;
const TEXT_CHARS = 1000;
const DUPLICATE_KEY = 11000;

/** Denunciar mensajes (la persona) y revisarlas (el administrador). */
@Injectable()
export class FriendReportsService {
  constructor(
    @InjectModel(FriendReportDoc.name) private readonly reports: Model<FriendReportDoc>,
    @InjectModel(FriendMessageDoc.name) private readonly chat: Model<FriendMessageDoc>,
    @InjectModel(FriendshipDoc.name) private readonly friendships: Model<FriendshipDoc>,
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    private readonly photos: PhotosService,
    private readonly storage: PhotoStorage,
  ) {}

  /** Denuncia un mensaje de la otra persona de una conversación. Denunciarlo dos veces no hace nada más. */
  async report(userId: string, profileId: string, messageId: string, reason: ReportReason): Promise<void> {
    const other = isValidObjectId(profileId) ? await this.profiles.findById(profileId) : null;
    if (!other) throw new NotFoundException("Esa persona ya no está");
    const pair = [userId, other.userId].sort().join("|");
    if (!(await this.friendships.exists({ pair, status: "accepted" }))) throw new NotFoundException("Solo puedes hablar con tus amigos");
    // Solo un mensaje de la otra persona (no uno propio) y que el denunciante pueda ver.
    const message = isValidObjectId(messageId)
      ? await this.chat.findOne({ _id: messageId, pair, from: other.userId, deletedFor: { $ne: userId } })
      : null;
    if (!message) throw new NotFoundException("Ese mensaje ya no está");

    const today = await this.reports.countDocuments({ reporterId: userId, createdAt: { $gt: new Date(Date.now() - 24 * 3600 * 1000) } });
    if (today >= MAX_REPORTS_PER_DAY) throw new HttpException("Has hecho muchas denuncias hoy", HttpStatus.TOO_MANY_REQUESTS);

    const before = await this.chat
      .find({ pair, createdAt: { $lt: message.createdAt }, deletedFor: { $ne: userId } })
      .sort({ createdAt: -1 })
      .limit(CONTEXT_MESSAGES);
    // Si el mensaje es una foto, se guarda una copia aparte para poder revisarla (la del chat caduca y se borra si dejan de ser amigos).
    let imageKey: string | undefined;
    // (también la de un solo vistazo ya abierta: se conserva en el almacenamiento por si hay que revisarla)
    if (message.imageKey) {
      imageKey = `reports/${randomUUID()}.jpg`;
      await this.storage.copy(message.imageKey, imageKey).catch(() => {
        imageKey = undefined;
      });
    }
    try {
      await this.reports.create({
        reporterId: userId,
        reportedId: other.userId,
        messageId,
        reason,
        text: message.text.slice(0, TEXT_CHARS),
        ...(imageKey ? { imageKey } : {}),
        context: before.reverse().map((m) => ({ who: m.from === userId ? ("reporter" as const) : ("reported" as const), text: (m.text || (m.imageKey ? "[foto]" : "")).slice(0, TEXT_CHARS) })),
      });
    } catch (error) {
      if ((error as { code?: number } | null)?.code === DUPLICATE_KEY) return;
      throw error;
    }
    void this.photos.notifyAdmins("Reporte", "Hay un mensaje reportado", "report-pending", 60_000);
  }

  // --- Administrador ---

  async list(resolved: boolean): Promise<AdminReport[]> {
    const docs = await this.reports.find({ status: resolved ? { $ne: "open" } : "open" }).sort({ createdAt: resolved ? -1 : 1 }).limit(100);
    const ids = [...new Set(docs.flatMap((d) => [d.reporterId, d.reportedId]))];
    const names = new Map((await this.profiles.find({ userId: { $in: ids } })).map((p) => [p.userId, p.display ?? p.username]));
    const images = new Map<string, string>();
    for (const d of docs) if (d.imageKey) images.set(d.id, await this.storage.url(d.imageKey));
    return docs.map((d) => ({
      imageUrl: images.get(d.id) ?? null,
      id: d.id,
      reporter: names.get(d.reporterId) ?? "(sin nombre)",
      reported: names.get(d.reportedId) ?? "(sin nombre)",
      reportedUserId: d.reportedId,
      reason: d.reason as ReportReason,
      text: d.text,
      context: d.context,
      createdAt: d.createdAt.toISOString(),
      status: d.status as ReportStatus,
    }));
  }

  async setStatus(id: string, status: ReportStatus): Promise<void> {
    const done = isValidObjectId(id) ? await this.reports.updateOne({ _id: id }, { $set: { status } }) : null;
    if (!done || done.matchedCount === 0) throw new NotFoundException("Esa denuncia ya no está");
  }

  /** Cuántas hay sin revisar (para el número de la pestaña). */
  open(): Promise<number> {
    return this.reports.countDocuments({ status: "open" });
  }
}
