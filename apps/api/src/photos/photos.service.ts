import { CognitoIdentityProviderClient, ListUsersInGroupCommand } from "@aws-sdk/client-cognito-identity-provider";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { PHOTO_MAX_BYTES, type MyPhoto, type PendingPhoto } from "@trainer/shared";
import { randomUUID } from "node:crypto";
import { isValidObjectId, type Model, type UpdateQuery } from "mongoose";
import { pushTexts } from "../i18n/push-texts.js";
import { PushService } from "../push/push.service.js";
import { SocialProfileDoc } from "../friends/friends.schema.js";
import { sanitizeJpeg } from "./jpeg.js";
import { PhotoStorage } from "./photo-storage.js";
import { ProfilePhotoDoc } from "./photos.schema.js";

/** Cada cuánto se vuelve a preguntar quiénes son administradores, y cada cuánto como mucho se les avisa de fotos nuevas. */
const ADMINS_CACHE_MS = 10 * 60 * 1000;
const ADMIN_PUSH_EVERY_MS = 60 * 1000;

/** Entre dos subidas de la misma persona, como mínimo esto: contra quien llene el almacenamiento. */
const MIN_BETWEEN_UPLOADS_MS = 30_000;

/**
 * Fotos de perfil. Una por persona y siempre con revisión: lo que sube queda «en revisión» y solo se enseña a los
 * amigos cuando el administrador la aprueba. Mientras tanto se sigue viendo la anterior aprobada, si la había.
 */
@Injectable()
export class PhotosService {
  constructor(
    @InjectModel(ProfilePhotoDoc.name) private readonly photos: Model<ProfilePhotoDoc>,
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    private readonly storage: PhotoStorage,
    private readonly push: PushService,
  ) {}

  async mine(userId: string): Promise<MyPhoto> {
    const doc = await this.photos.findOne({ userId });
    return {
      approvedUrl: doc?.approvedKey ? await this.storage.url(doc.approvedKey) : null,
      pendingUrl: doc?.pendingKey ? await this.storage.url(doc.pendingKey) : null,
      rejected: doc?.rejected ?? false,
    };
  }

  /** Sube la foto: queda pendiente de revisión (sustituye a otra pendiente, no a la aprobada). */
  async upload(userId: string, imageBase64: string): Promise<MyPhoto> {
    const raw = Buffer.from(imageBase64, "base64");
    // JPEG de verdad, con medidas razonables, y sin metadatos (ubicación, fecha…): se quitan aquí aunque el móvil ya lo haga.
    const bytes = raw.length <= PHOTO_MAX_BYTES ? sanitizeJpeg(raw) : null;
    if (!bytes) throw new BadRequestException("La foto no es válida");
    const key = `photos/${randomUUID()}.jpg`;
    await this.storage.put(key, bytes);
    const now = new Date();
    let before;
    try {
      // El tiempo mínimo entre subidas se comprueba dentro del propio cambio, así dos a la vez no lo esquivan.
      before = await this.photos.findOneAndUpdate(
        { userId, $or: [{ lastUploadAt: { $exists: false } }, { lastUploadAt: { $lt: new Date(now.getTime() - MIN_BETWEEN_UPLOADS_MS) } }] },
        { $set: { pendingKey: key, pendingAt: now, lastUploadAt: now, rejected: false } },
        { upsert: true, returnDocument: "before" },
      );
    } catch (error) {
      // Con la foto ya hecha el filtro no encaja y el alta choca con la que existe: es la espera.
      await this.storage.remove(key).catch(() => undefined);
      if ((error as { code?: number } | null)?.code === 11000) throw new BadRequestException("Espera un momento antes de subir otra");
      throw error;
    }
    if (before?.pendingKey) await this.storage.remove(before.pendingKey).catch(() => undefined);
    void this.notifyAdmins("Foto de perfil", "Hay una foto por validar", "photo-pending");
    return this.mine(userId);
  }

  private admins?: { ids: string[]; at: number };
  private cognito?: CognitoIdentityProviderClient;

  /** Los administradores (grupo `admin` de Cognito), recordados unos minutos. */
  private async adminIds(): Promise<string[]> {
    if (this.admins && Date.now() - this.admins.at < ADMINS_CACHE_MS) return this.admins.ids;
    const poolId = process.env.COGNITO_USER_POOL_ID;
    if (!poolId) return [];
    this.cognito ??= new CognitoIdentityProviderClient({ region: process.env.AWS_REGION ?? "eu-west-1" });
    const out = await this.cognito.send(new ListUsersInGroupCommand({ UserPoolId: poolId, GroupName: "admin", Limit: 60 }));
    const ids = (out.Users ?? []).map((u) => u.Attributes?.find((a) => a.Name === "sub")?.Value).filter((id): id is string => Boolean(id));
    this.admins = { ids, at: Date.now() };
    return ids;
  }

  /** Las cuentas de los administradores (vacío si no se puede saber). */
  async administrators(): Promise<string[]> {
    try {
      return await this.adminIds();
    } catch {
      return [];
    }
  }

  /** Un aviso a los administradores (sin decir de quién: se ve en Admin). Nunca falla hacia quien lo llama. */
  async notifyAdmins(title: string, body: string, tag: string, everyMs = ADMIN_PUSH_EVERY_MS): Promise<void> {
    try {
      for (const id of await this.adminIds()) {
        await this.push.notify(id, { title, body, path: "/yo", tag }, everyMs);
      }
    } catch {
      // Un aviso que falla no debe estropear lo que lo origina.
    }
  }

  /** Borra todo lo suyo: la aprobada y la pendiente. */
  async remove(userId: string): Promise<MyPhoto> {
    const doc = await this.photos.findOneAndDelete({ userId });
    for (const key of [doc?.approvedKey, doc?.pendingKey]) if (key) await this.storage.remove(key).catch(() => undefined);
    return { approvedUrl: null, pendingUrl: null, rejected: false };
  }

  /** Para los amigos: el enlace de la foto aprobada de cada uno (nada si no tiene). */
  async approvedUrls(userIds: string[]): Promise<Map<string, string>> {
    const docs = await this.photos.find({ userId: { $in: userIds }, approvedKey: { $exists: true } });
    const out = new Map<string, string>();
    for (const d of docs) if (d.approvedKey) out.set(d.userId, await this.storage.url(d.approvedKey));
    return out;
  }

  // --- Administrador ---

  async pending(): Promise<PendingPhoto[]> {
    const docs = await this.photos.find({ pendingKey: { $exists: true } }).sort({ pendingAt: 1 }).limit(100);
    const names = new Map((await this.profiles.find({ userId: { $in: docs.map((d) => d.userId) } })).map((p) => [p.userId, p.display ?? p.username]));
    const out: PendingPhoto[] = [];
    for (const d of docs) {
      out.push({ id: d.id, key: d.pendingKey!, username: names.get(d.userId) ?? "(sin nombre)", url: await this.storage.url(d.pendingKey!), uploadedAt: (d.pendingAt ?? new Date()).toISOString() });
    }
    return out;
  }

  /** Aprueba la foto que el administrador vio (`key`): si mientras tanto se subió otra, no se toca y devuelve 404. */
  async approve(id: string, key: string): Promise<void> {
    const before = await this.decide(id, key, { $set: { approvedKey: key, rejected: false }, $unset: { pendingKey: 1, pendingAt: 1 } });
    // Primero se cambia en la base de datos y después se borra la anterior: si algo falla, no queda una clave rota.
    if (before.approvedKey) await this.storage.remove(before.approvedKey).catch(() => undefined);
    void this.tell(before.userId, "photoApproved");
  }

  async reject(id: string, key: string): Promise<void> {
    const before = await this.decide(id, key, { $set: { rejected: true }, $unset: { pendingKey: 1, pendingAt: 1 } });
    await this.storage.remove(key).catch(() => undefined);
    void this.tell(before.userId, "photoRejected");
  }

  /** Un solo cambio, condicionado a que la foto pendiente siga siendo la que se revisó. */
  private async decide(id: string, key: string, update: UpdateQuery<ProfilePhotoDoc>) {
    const before = isValidObjectId(id) ? await this.photos.findOneAndUpdate({ _id: id, pendingKey: key }, update, { returnDocument: "before" }) : null;
    if (!before) throw new NotFoundException("Esa foto ya no está pendiente");
    return before;
  }

  private async tell(userId: string, text: "photoApproved" | "photoRejected"): Promise<void> {
    try {
      await this.push.notify(userId, (lang) => ({ title: pushTexts(lang).photoTitle, body: pushTexts(lang)[text], path: "/yo", tag: "photo-review" }), 0);
    } catch {
      // Un aviso que falla no debe estropear la revisión.
    }
  }
}
