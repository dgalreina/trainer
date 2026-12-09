import { AdminDeleteUserCommand, CognitoIdentityProviderClient, UserNotFoundException } from "@aws-sdk/client-cognito-identity-provider";
import { ConflictException, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { InjectConnection, InjectModel } from "@nestjs/mongoose";
import { ACCOUNT_DELETION_GRACE_DAYS, type AccountStatus } from "@trainer/shared";
import type { Connection, Model } from "mongoose";
import { PhotoStorage } from "../photos/photo-storage.js";
import { AccountDeletionDoc } from "./account.schema.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Lo que sabe la guarda sobre quién está pendiente se guarda este rato: la guarda corre en cada petición. */
const CACHE_MS = 30_000;
const PURGE_EVERY_MS = 60 * 60 * 1000;
/** Marca con la que se anonimizan los registros de gasto de quien se borra (los totales del panel no cambian). */
const DELETED_USER = "deleted";

/** Colecciones donde todo lo de la persona lleva su `userId` y se borra entero. */
const DELETE_BY_USER_ID = [
  "coach_jobs",
  "coach_messages",
  "coach_proposals",
  "coach_reviews",
  "diets",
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
  "trainings",
  "weights",
];
/** Solo cuentan tokens o caracteres, sin texto: se conservan pero ya no apuntan a nadie. */
const ANONYMIZE = ["coach_usage", "voice_usage"];
/** Las que se tratan aparte en `deleteAccount` (por otra clave o con más pasos). */
const HANDLED_APART = ["account_deletions", "exercises", "foods", "friend_messages", "friendships"];
/** Las que se conservan a propósito: no son de una persona (plantillas, sugerencias sin `userId`) o son prueba de moderación (denuncias, 180 días). */
const KEPT = ["app_suggestions", "friend_reports", "training_templates"];

/**
 * Borrar la cuenta: se pide (30 días de gracia, se puede recuperar) y pasado el plazo se borra de verdad todo lo de la
 * persona (Mongo, archivos del almacenamiento y el usuario de Cognito). También se puede saltar el plazo.
 */
@Injectable()
export class AccountService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AccountService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly pending = new Map<string, { at: number; deleteAt: Date | null }>();
  private cognito?: CognitoIdentityProviderClient;

  constructor(
    @InjectModel(AccountDeletionDoc.name) private readonly deletions: Model<AccountDeletionDoc>,
    @InjectConnection() private readonly connection: Connection,
    private readonly storage: PhotoStorage,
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

  async status(userId: string): Promise<AccountStatus> {
    const doc = await this.deletions.findOne({ userId });
    this.pending.set(userId, { at: Date.now(), deleteAt: doc?.deleteAt ?? null });
    return { pendingDeletion: doc ? { requestedAt: doc.requestedAt.toISOString(), deleteAt: doc.deleteAt.toISOString() } : null };
  }

  /** Para la guarda: cuándo se borra la cuenta, o null si no está pendiente. */
  async pendingDeleteAt(userId: string): Promise<Date | null> {
    const cached = this.pending.get(userId);
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.deleteAt;
    const doc = await this.deletions.findOne({ userId }, { deleteAt: 1 });
    this.pending.set(userId, { at: Date.now(), deleteAt: doc?.deleteAt ?? null });
    return doc?.deleteAt ?? null;
  }

  async request(userId: string): Promise<AccountStatus> {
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
    await this.connection.collection("social_profiles").updateOne({ userId }, { $unset: { hidden: "" } });
    return this.status(userId);
  }

  async deleteNow(userId: string): Promise<void> {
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
    this.pending.delete(userId);
  }

  private async deleteCognitoUser(userId: string): Promise<void> {
    const userPoolId = process.env.COGNITO_USER_POOL_ID;
    if (!userPoolId) return;
    this.cognito ??= new CognitoIdentityProviderClient({ region: process.env.AWS_REGION ?? "eu-west-1" });
    try {
      await this.cognito.send(new AdminDeleteUserCommand({ UserPoolId: userPoolId, Username: userId }));
    } catch (error) {
      // Si ya no estaba (un intento anterior llegó hasta aquí), todo en orden.
      if (!(error instanceof UserNotFoundException)) throw error;
    }
  }
}
