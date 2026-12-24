import { HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { requestLang } from "../../i18n/language.js";
import { InjectModel } from "@nestjs/mongoose";
import { speechChunks, speechText, type SpeechResponse } from "@trainer/shared";
import type { Model } from "mongoose";
import type { AuthUser } from "../../auth/current-user.decorator.js";
import { SettingsService } from "../../settings/settings.service.js";
import { CoachMessageDoc } from "../coach-message.schema.js";
import { monthKey } from "../coach-usage.service.js";
import { DEFAULT_VOICE_TOTAL_CHARS, MONTHLY_VOICE_CHARS } from "../plans.js";
import { detectLang, synthesizeMp3, VoiceRejectedError } from "./google-voice.js";
import { VoiceUsageDoc } from "./voice-usage.schema.js";

/** Caracteres por petición a Google (su límite son 5000 bytes y las tildes ocupan dos). */
const REQUEST_CHARS = 2000;

/**
 * El mes de la voz es el de Google, que va en hora del Pacífico: si se reiniciara a las 00:00 UTC, las primeras horas
 * del día 1 contarían para él en el mes anterior y podrían pasarse del cupo gratuito.
 */
const PACIFIC_OFFSET_HOURS = 8;
const currentMonth = () => monthKey(new Date(Date.now() - PACIFIC_OFFSET_HOURS * 3_600_000));

function monthRange(month: string): { $gte: Date; $lt: Date } {
  const [y, m] = month.split("-").map(Number);
  const start = (index: number) => new Date(Date.UTC(y, index, 1, PACIFIC_OFFSET_HOURS));
  return { $gte: start(m - 1), $lt: start(m) };
}

/** Leer en voz alta las respuestas del entrenador, con un tope de caracteres por persona y otro entre todos. */
@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);

  constructor(
    @InjectModel(VoiceUsageDoc.name) private readonly usage: Model<VoiceUsageDoc>,
    @InjectModel(CoachMessageDoc.name) private readonly messages: Model<CoachMessageDoc>,
    private readonly settings: SettingsService,
  ) {}

  totalCap(): number {
    // Con 0 se apaga la voz de pago (todos leen con la del móvil).
    const configured = process.env.VOICE_MONTHLY_CHAR_CAP?.trim() ? Number(process.env.VOICE_MONTHLY_CHAR_CAP) : NaN;
    return Number.isFinite(configured) && configured >= 0 ? configured : DEFAULT_VOICE_TOTAL_CHARS;
  }

  /** El plan que rige: los administradores siempre `pro`. */
  private async capOf(user: AuthUser): Promise<number> {
    return MONTHLY_VOICE_CHARS[user.isAdmin ? "pro" : await this.settings.aiPlan(user.userId)];
  }

  /** Lo que lleva el usuario este mes frente a su tope. */
  async monthUsage(user: AuthUser): Promise<{ voiceChars: number; voiceCapChars: number }> {
    const [voiceChars, voiceCapChars] = await Promise.all([
      this.sum({ userId: user.userId, createdAt: monthRange(currentMonth()) }),
      this.capOf(user),
    ]);
    return { voiceChars, voiceCapChars };
  }

  /** Caracteres de cada usuario en un mes ("AAAA-MM"). */
  async monthByUser(month = currentMonth()): Promise<Map<string, number>> {
    const rows = await this.usage.aggregate<{ _id: string; chars: number }>([
      { $match: { createdAt: monthRange(month) } },
      { $group: { _id: "$userId", chars: { $sum: "$chars" } } },
    ]);
    return new Map(rows.map((r) => [r._id, r.chars]));
  }

  private async sum(match: Record<string, unknown>): Promise<number> {
    const [row] = await this.usage.aggregate<{ chars: number }>([
      { $match: match },
      { $group: { _id: null, chars: { $sum: "$chars" } } },
    ]);
    return row?.chars ?? 0;
  }

  async speak(user: AuthUser, markdown: string): Promise<SpeechResponse> {
    const apiKey = process.env.GOOGLE_TTS_API_KEY;
    if (!apiKey) throw new ServiceUnavailableException("La voz no está disponible");
    const cap = await this.capOf(user);
    if (cap === 0) throw new HttpException({ code: "voice_not_included", message: "Tu plan no incluye la voz." }, HttpStatus.FORBIDDEN);
    // Solo se leen respuestas del entrenador a este usuario: así no sirve de lector gratis para cualquier texto.
    const own = await this.messages.exists({ userId: user.userId, role: "assistant", content: markdown });
    if (!own) throw new NotFoundException("Ese mensaje no existe");

    const text = speechText(markdown);
    if (!text) throw new NotFoundException("No hay nada que leer");

    // Se apunta ANTES de llamar y se comprueba después: así varias peticiones a la vez no se cuelan por debajo del tope.
    const reserved = await this.usage.create({ userId: user.userId, chars: text.length });
    const month = monthRange(currentMonth());
    const [mine, everyone] = await Promise.all([this.sum({ userId: user.userId, createdAt: month }), this.sum({ createdAt: month })]);
    if (mine > cap || everyone > this.totalCap()) {
      await reserved.deleteOne();
      throw new HttpException({ code: "voice_quota_exceeded", message: "Se ha acabado la voz de este mes." }, HttpStatus.TOO_MANY_REQUESTS);
    }

    // Los trozos van a la vez: una respuesta larga no se acerca a los 30 s que aguanta el API Gateway.
    const chunks = speechChunks(text, REQUEST_CHARS);
    const lang = detectLang(text, requestLang());
    const results = await Promise.allSettled(chunks.map((chunk) => synthesizeMp3(chunk, apiKey, lang)));
    const failed = results.find((r) => r.status === "rejected");
    if (!failed) {
      // Los MP3 se pueden pegar uno detrás de otro.
      return { audio: Buffer.concat(results.map((r) => (r as PromiseFulfilledResult<Buffer>).value)).toString("base64") };
    }
    // Se devuelve al cupo solo lo que Google seguro que no cobra: lo que rechazó. Lo sintetizado (o cortado por tiempo,
    // que no se sabe) sigue contando; si no, repetir una respuesta que falla gastaría sin límite.
    const billed = chunks.reduce((sum, chunk, i) => {
      const r = results[i];
      return r.status === "rejected" && r.reason instanceof VoiceRejectedError ? sum : sum + chunk.length;
    }, 0);
    await (billed > 0 ? reserved.updateOne({ $set: { chars: billed } }) : reserved.deleteOne());
    this.logger.warn(failed.reason instanceof Error ? failed.reason.message : "Fallo de la voz");
    throw new ServiceUnavailableException("La voz no está disponible");
  }
}
