import {
  AdminDeleteUserCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
  UserNotFoundException,
} from "@aws-sdk/client-cognito-identity-provider";
import { ConflictException, ForbiddenException, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { InjectConnection, InjectModel } from "@nestjs/mongoose";
import { ACCOUNT_DELETION_GRACE_DAYS, type AccountStatus } from "@trainer/shared";
import type { Connection, Model } from "mongoose";
import { PhotoStorage } from "../photos/photo-storage.js";
import { AccountDeletionDoc, AccountSuspensionDoc, LegalConsentDoc } from "./account.schema.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Lo que sabe la guarda sobre quién está pendiente se guarda este rato: la guarda corre en cada petición. */
const CACHE_MS = 30_000;
const PURGE_EVERY_MS = 60 * 60 * 1000;
/** Marca con la que se anonimizan los registros de gasto de quien se borra (los totales del panel no cambian). */
const DELETED_USER = "deleted";

/** Colecciones donde todo lo de la persona lleva su `userId` y se borra entero. */
const DELETE_BY_USER_ID = [
  "promo_redemptions",
  "coach_jobs",
  "coach_messages",
  "coach_proposals",
  "coach_plans",
  "coach_reviews",
  "diets",
  "legal_consents",
  "meal_logs",
  "profile_photos",
  "profiles",
  "push_subscriptions",
  "sessions",
  "settings",
  "social_locations",
  "social_profiles",
  "step_logs",
  "study_comparisons",
  "study_consents",
  "study_photos",
  "training_analyses",
  "trainings",
  "weights",
];
/** Solo cuentan tokens o caracteres, sin texto: se conservan pero ya no apuntan a nadie. */
const ANONYMIZE = ["coach_usage", "voice_usage"];
/** Las que se tratan aparte en `deleteAccount` (por otra clave o con más pasos). */
const HANDLED_APART = ["account_deletions", "account_suspensions", "exercises", "foods", "friend_messages", "friendships"];
/** Las que se conservan a propósito: no son de una persona (plantillas, sugerencias sin `userId`) o son prueba de moderación (denuncias, 180 días). Los códigos promocionales los crea el admin. */
const KEPT = ["app_suggestions", "friend_reports", "promo_codes", "training_templates"];

/**
 * Borrar la cuenta: se pide (30 días de gracia, se puede recuperar) y pasado el plazo se borra de verdad todo lo de la
 * persona (Mongo, archivos del almacenamiento y el usuario de Cognito). También se puede saltar el plazo.
 */
@Injectable()
export class AccountService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AccountService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly states = new Map<string, { at: number; deleteAt: Date | null; suspended: boolean }>();
  private cognito?: CognitoIdentityProviderClient;

  constructor(
    @InjectModel(AccountDeletionDoc.name) private readonly deletions: Model<AccountDeletionDoc>,
    @InjectModel(AccountSuspensionDoc.name) private readonly suspensions: Model<AccountSuspensionDoc>,
    @InjectConnection() private readonly connection: Connection,
    private readonly storage: PhotoStorage,
    @InjectModel(LegalConsentDoc.name) private readonly consents: Model<LegalConsentDoc>,
  ) {}

  onModuleInit(): void {
    // Si alguien añade una colección con datos de personas y no decide qué pasa con ella al borrar, se avisa al arrancar.
    const known = new Set([...DELETE_BY_USER_ID, ...ANONYMIZE, ...HANDLED_APART, ...KEPT]);
    const unknown = this.connection.modelNames().map((n) => this.connection.model(n).collection.name).filter((c) => !known.has(c));
    if (unknown.length > 0) this.logger.warn(`Colecciones sin decidir qué pasa al borrar una cuenta: ${unknown.join(", ")}`);
    // Solo el servidor que tenga ACCOUNT_PURGE=on borra de verdad (no un `npm run start` local contra la misma base de datos).
    if (process.env.ACCOUNT_PURGE !== "on") return;
    setTimeout(() => void this.purgeDue(), 30_000).unref();
    this.timer = setInterval(() => void this.purgeDue(), PURGE_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** El estado de la cuenta, leído de la base de datos y recordado un rato (la guarda lo pide en cada petición). */
  private async state(userId: string, fresh = false): Promise<{ deleteAt: Date | null; suspended: boolean; requestedAt: Date | null }> {
    const cached = this.states.get(userId);
    if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return { deleteAt: cached.deleteAt, suspended: cached.suspended, requestedAt: null };
    const [doc, suspended] = await Promise.all([this.deletions.findOne({ userId }), this.suspensions.exists({ userId })]);
    this.states.set(userId, { at: Date.now(), deleteAt: doc?.deleteAt ?? null, suspended: Boolean(suspended) });
    return { deleteAt: doc?.deleteAt ?? null, suspended: Boolean(suspended), requestedAt: doc?.requestedAt ?? null };
  }

  async status(userId: string): Promise<AccountStatus> {
    const [s, consent] = await Promise.all([this.state(userId, true), this.consents.findOne({ userId }).sort({ version: -1 }).lean()]);
    return { legalVersion: consent?.version ?? 0, pendingDeletion: s.deleteAt && s.requestedAt ? { requestedAt: s.requestedAt.toISOString(), deleteAt: s.deleteAt.toISOString() } : null, suspended: s.suspended };
  }

  /** Apunta que acepta las normas y la privacidad (repetirlo no cambia la fecha de la primera vez). */
  async acceptLegal(userId: string, version: number): Promise<AccountStatus> {
    await this.consents.updateOne({ userId, version }, { $setOnInsert: { userId, version, acceptedAt: new Date() } }, { upsert: true });
    return this.status(userId);
  }

  /** Para la guarda: cuándo se borra la cuenta, o null si no está pendiente. */
  async pendingDeleteAt(userId: string): Promise<Date | null> {
    return (await this.state(userId)).deleteAt;
  }

  /** Para la guarda: la cuenta está suspendida por un administrador. */
  async isSuspended(userId: string): Promise<boolean> {
    return (await this.state(userId)).suspended;
  }

  async request(userId: string): Promise<AccountStatus> {
    // Una cuenta suspendida no se borra sola: así no se pierde lo que haya que revisar.
    if (await this.isSuspended(userId)) throw new ForbiddenException("Tu cuenta está suspendida");
    const now = new Date();
    // Pedirlo dos veces no alarga el plazo.
    await this.deletions.updateOne({ userId }, { $setOnInsert: { userId, requestedAt: now, deleteAt: new Date(now.getTime() + ACCOUNT_DELETION_GRACE_DAYS * DAY_MS) } }, { upsert: true });
    // Para los demás deja de existir (el filtro de `social_profiles` lo oculta) y su ubicación se borra al momento.
    await this.connection.collection("social_profiles").updateOne({ userId }, { $set: { hidden: true } });
    await this.connection.collection("social_locations").deleteMany({ userId });
    return this.status(userId);
  }

  async recover(userId: string): Promise<AccountStatus> {
    await this.deletions.deleteOne({ userId });
    // Si además está suspendida, sigue oculta.
    if (!(await this.suspensions.exists({ userId }))) await this.connection.collection("social_profiles").updateOne({ userId }, { $unset: { hidden: "" } });
    return this.status(userId);
  }

  async deleteNow(userId: string): Promise<void> {
    if (await this.isSuspended(userId)) throw new ForbiddenException("Tu cuenta está suspendida");
    if (!(await this.deletions.exists({ userId }))) throw new ConflictException("Primero pide el borrado de la cuenta");
    await this.deleteAccount(userId);
  }

  /** Borra las cuentas cuyo plazo ha pasado. Cada una por separado: si una falla se reintenta en la siguiente vuelta. */
  async purgeDue(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.deletions.find({ deleteAt: { $lte: new Date() } }, { userId: 1 }).limit(20);
      for (const { userId } of due) {
        try {
          await this.deleteAccount(userId);
          this.logger.log("Cuenta borrada tras los días de gracia");
        } catch (error) {
          this.logger.warn(`No se pudo borrar una cuenta (se reintenta): ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    } catch (error) {
      this.logger.warn(`Borrado de cuentas: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * Borra todo lo de una persona. Primero los archivos (si falla algo, los documentos siguen ahí con sus claves y se
   * puede repetir), luego los datos y, por último, el usuario de Cognito y la marca de «pendiente».
   */
  async deleteAccount(userId: string): Promise<void> {
    const db = this.connection;
    const links = await db.collection("friendships").find({ users: userId }).project({ pair: 1 }).toArray();
    const pairs = links.map((l) => String(l.pair));
    const chat = { $or: [{ pair: { $in: pairs } }, { from: userId }] };

    const keys = new Set<string>();
    const collect = (docs: Record<string, unknown>[], fields: string[]) => {
      for (const d of docs) for (const f of fields) if (typeof d[f] === "string" && d[f]) keys.add(d[f] as string);
    };
    collect(await db.collection("profile_photos").find({ userId }).toArray(), ["approvedKey", "pendingKey"]);
    collect(await db.collection("study_photos").find({ userId }).toArray(), ["key"]);
    collect(await db.collection("coach_messages").find({ userId }).toArray(), ["imageKey", "pdfKey"]);
    collect(await db.collection("friend_messages").find({ ...chat, imageKey: { $exists: true } }).toArray(), ["imageKey"]);
    for (const key of keys) await this.storage.remove(key);

    await db.collection("friend_messages").deleteMany(chat);
    await db.collection("friendships").deleteMany({ users: userId });
    for (const name of DELETE_BY_USER_ID) await db.collection(name).deleteMany({ userId });
    // Los ejercicios y alimentos que creó él (los del catálogo base no tienen dueño).
    await db.collection("exercises").deleteMany({ ownerId: userId });
    await db.collection("foods").deleteMany({ ownerId: userId });
    for (const name of ANONYMIZE) await db.collection(name).updateMany({ userId }, { $set: { userId: DELETED_USER } });

    await this.deleteCognitoUser(userId);
    await this.deletions.deleteOne({ userId });
    await this.suspensions.deleteOne({ userId });
    this.states.delete(userId);
  }

  /**
   * Suspende una cuenta (solo un administrador, que no puede ser otro administrador: lo comprueba quien llama). Primero
   * la marca en la base de datos, que es lo que la API comprueba; después en Cognito impide entrar de nuevo y cierra las
   * sesiones abiertas. Se puede repetir sin problema.
   */
  async suspend(userId: string, reason: string): Promise<void> {
    await this.suspensions.updateOne({ userId }, { $set: { reason, at: new Date() }, $setOnInsert: { userId } }, { upsert: true });
    await this.connection.collection("social_profiles").updateOne({ userId }, { $set: { hidden: true } });
    await this.connection.collection("social_locations").deleteMany({ userId });
    this.states.delete(userId);
    const client = this.cognitoClient();
    const pool = process.env.COGNITO_USER_POOL_ID;
    if (!pool) return;
    for (const Command of [AdminDisableUserCommand, AdminUserGlobalSignOutCommand]) {
      try {
        await client.send(new Command({ UserPoolId: pool, Username: userId }));
      } catch (error) {
        if (!(error instanceof UserNotFoundException)) throw error;
      }
    }
  }

  async unsuspend(userId: string): Promise<void> {
    await this.suspensions.deleteOne({ userId });
    // Sigue oculta si además ha pedido borrarse.
    if (!(await this.deletions.exists({ userId }))) await this.connection.collection("social_profiles").updateOne({ userId }, { $unset: { hidden: "" } });
    this.states.delete(userId);
    const pool = process.env.COGNITO_USER_POOL_ID;
    if (!pool) return;
    try {
      await this.cognitoClient().send(new AdminEnableUserCommand({ UserPoolId: pool, Username: userId }));
    } catch (error) {
      if (!(error instanceof UserNotFoundException)) throw error;
    }
  }

  /** Para el panel de administración: quién está suspendido y quién ha pedido borrarse. */
  async adminStates(): Promise<{ suspended: Map<string, { reason: string; at: string }>; pending: Map<string, string> }> {
    const [sus, pend] = await Promise.all([this.suspensions.find({}).lean(), this.deletions.find({}).lean()]);
    return {
      suspended: new Map(sus.map((s) => [s.userId, { reason: s.reason, at: s.at.toISOString() }])),
      pending: new Map(pend.map((d) => [d.userId, d.deleteAt.toISOString()])),
    };
  }

  private cognitoClient(): CognitoIdentityProviderClient {
    return (this.cognito ??= new CognitoIdentityProviderClient({ region: process.env.AWS_REGION ?? "eu-west-1" }));
  }

  private async deleteCognitoUser(userId: string): Promise<void> {
    const userPoolId = process.env.COGNITO_USER_POOL_ID;
    if (!userPoolId) return;
    try {
      await this.cognitoClient().send(new AdminDeleteUserCommand({ UserPoolId: userPoolId, Username: userId }));
    } catch (error) {
      // Si ya no estaba (un intento anterior llegó hasta aquí), todo en orden.
      if (!(error instanceof UserNotFoundException)) throw error;
    }
  }
}
