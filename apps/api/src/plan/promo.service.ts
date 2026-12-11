import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { AiPlan, CreatePromoCode, PromoCode, PromoError } from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import type { AuthUser } from "../auth/current-user.decorator.js";
import { SettingsService } from "../settings/settings.service.js";
import { PromoCodeDoc, PromoRedemptionDoc } from "./promo.schema.js";

/** Intentos de canje por persona y hora: los códigos los elige el admin y pueden ser fáciles de adivinar. */
const MAX_ATTEMPTS_PER_HOUR = 10;
const HOUR_MS = 60 * 60 * 1000;

/** El día de hoy en Madrid (AAAA-MM-DD): las caducidades son de calendario, no de UTC. */
const todayMadrid = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());

const fail = (code: PromoError, message: string, status = HttpStatus.BAD_REQUEST) => new HttpException({ code, message }, status);

@Injectable()
export class PromoService {
  /** Intentos recientes de cada persona (en memoria: con una sola tarea basta). */
  private readonly attempts = new Map<string, number[]>();

  constructor(
    @InjectModel(PromoCodeDoc.name) private readonly codes: Model<PromoCodeDoc>,
    @InjectModel(PromoRedemptionDoc.name) private readonly redemptions: Model<PromoRedemptionDoc>,
    private readonly settings: SettingsService,
  ) {}

  /** Canjea un código: la cuenta pasa a `legacy`. Devuelve el plan nuevo. */
  async redeem(user: AuthUser, code: string): Promise<AiPlan> {
    const now = Date.now();
    const recent = (this.attempts.get(user.userId) ?? []).filter((t) => now - t < HOUR_MS);
    if (recent.length >= MAX_ATTEMPTS_PER_HOUR) throw fail("too_many", "Demasiados intentos. Prueba dentro de un rato.", HttpStatus.TOO_MANY_REQUESTS);
    this.attempts.set(user.userId, [...recent, now]);

    const plan = user.isAdmin ? "pro" : await this.settings.aiPlan(user.userId);
    if (plan === "pro" || plan === "legacy") throw fail("already", "Ya tienes el entrenador incluido.", HttpStatus.CONFLICT);
    if (await this.redemptions.exists({ userId: user.userId })) throw fail("already", "Ya has canjeado un código.", HttpStatus.CONFLICT);

    const today = todayMadrid();
    // Se reserva un uso de forma atómica: dos canjes a la vez del último hueco no pasan los dos.
    const taken = await this.codes.findOneAndUpdate(
      { code, active: true, $expr: { $lt: ["$uses", "$maxUses"] }, $or: [{ expiresOn: null }, { expiresOn: { $gte: today } }] },
      { $inc: { uses: 1 } },
    );
    if (!taken) {
      const found = await this.codes.findOne({ code }).lean();
      if (!found || !found.active) throw fail("invalid", "Ese código no existe.");
      if (found.expiresOn && found.expiresOn < today) throw fail("expired", "Ese código ha caducado.");
      throw fail("exhausted", "Ese código ya se ha usado todas las veces.");
    }
    try {
      await this.redemptions.create({ userId: user.userId, codeId: String(taken._id) });
    } catch {
      // Otro canje suyo a la vez: se devuelve el uso.
      await this.codes.updateOne({ _id: taken._id }, { $inc: { uses: -1 } });
      throw fail("already", "Ya has canjeado un código.", HttpStatus.CONFLICT);
    }
    await this.settings.setAiPlan(user.userId, "legacy");
    this.attempts.delete(user.userId);
    return "legacy";
  }

  async list(): Promise<PromoCode[]> {
    const docs = await this.codes.find().sort({ createdAt: -1 }).limit(200).lean();
    return docs.map((d) => ({
      id: String(d._id),
      code: d.code,
      maxUses: d.maxUses,
      uses: d.uses,
      expiresOn: d.expiresOn ?? null,
      active: d.active,
      createdAt: d.createdAt.toISOString(),
    }));
  }

  async create(body: CreatePromoCode): Promise<PromoCode[]> {
    if (body.expiresOn && body.expiresOn < todayMadrid()) throw new BadRequestException("La fecha de caducidad ya ha pasado");
    try {
      await this.codes.create({ code: body.code, maxUses: body.maxUses, expiresOn: body.expiresOn ?? null });
    } catch {
      throw new ConflictException("Ya existe un código con ese nombre");
    }
    return this.list();
  }

  async setActive(id: string, active: boolean): Promise<PromoCode[]> {
    if (!isValidObjectId(id)) throw new NotFoundException();
    const res = await this.codes.updateOne({ _id: id }, { $set: { active } });
    if (res.matchedCount === 0) throw new NotFoundException();
    return this.list();
  }
}
