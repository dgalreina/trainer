import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { PushPayload, PushSubscriptionDto } from "@trainer/shared";
import type { Model } from "mongoose";
import webpush from "web-push";
import { PushSubscriptionDoc } from "./push-subscription.schema.js";

/** Dispositivos por persona: los más antiguos se olvidan. */
const MAX_DEVICES = 10;
/** Cuánto vive un aviso si el dispositivo está apagado. */
const TTL_SECONDS = 24 * 60 * 60;
/** Quién manda los avisos, para los servicios de Apple y Google: la dirección pública de la app. */
const SUBJECT = "https://dgalreina.github.io/trainer/";

/** Avisos al móvil (Web Push). Sin las claves configuradas no hace nada. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  /** Cuándo se avisó por última vez de cada cosa (en memoria: hay una sola tarea). */
  private readonly sent = new Map<string, number>();

  constructor(@InjectModel(PushSubscriptionDoc.name) private readonly model: Model<PushSubscriptionDoc>) {}

  async subscribe(userId: string, { endpoint, keys }: PushSubscriptionDto): Promise<void> {
    await this.model.updateOne({ endpoint }, { $set: { userId, keys } }, { upsert: true });
    const old = await this.model.find({ userId }).sort({ updatedAt: -1 }).skip(MAX_DEVICES);
    if (old.length > 0) await this.model.deleteMany({ _id: { $in: old.map((d) => d._id) } });
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await this.model.deleteOne({ userId, endpoint });
  }

  /**
   * Avisa a todos los dispositivos de una persona. Nunca falla hacia quien lo llama. `everyMs`: de la misma etiqueta
   * no se avisa más a menudo (una ráfaga de mensajes no son diez avisos).
   */
  async notify(userId: string, payload: PushPayload, everyMs: number): Promise<void> {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) return;
    const key = `${userId}|${payload.tag}`;
    if (Date.now() - (this.sent.get(key) ?? 0) < everyMs) return;
    this.sent.set(key, Date.now());
    try {
      const devices = await this.model.find({ userId });
      await Promise.all(
        devices.map(async (device) => {
          try {
            await webpush.sendNotification({ endpoint: device.endpoint, keys: device.keys }, JSON.stringify(payload), {
              vapidDetails: { subject: SUBJECT, publicKey, privateKey },
              TTL: TTL_SECONDS,
              urgency: "high",
              timeout: 8000,
            });
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            // El dispositivo ya no existe (app borrada, permiso quitado): se olvida.
            if (status === 404 || status === 410) await this.model.deleteOne({ _id: device._id });
            else this.logger.warn(`Aviso no entregado (${status ?? "sin respuesta"})`);
          }
        }),
      );
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : "No se pudo avisar");
    }
  }

  /** Ha leído lo de esa etiqueta: el siguiente aviso puede salir ya. */
  seen(userId: string, tag: string): void {
    this.sent.delete(`${userId}|${tag}`);
  }
}
