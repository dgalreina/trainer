import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  USERNAME_MAX,
  USERNAME_SEARCH_MIN,
  type FriendMessage,
  type FriendReceipts,
  type OpenedOnce,
  CHAT_IMAGE_DAYS,
  DEFAULT_PUSH_CONTENT,
  messagePush,
  type PushContentMode,
  CHAT_IMAGE_MAX_SIDE,
  PHOTO_MAX_BYTES,
  type FriendRelation,
  type FriendSearchResult,
  type FriendUser,
  type FriendsOverview,
} from "@trainer/shared";
import { randomUUID } from "node:crypto";
import { isValidObjectId, type Model } from "mongoose";
import { RateLimiter } from "../common/rate-limiter.js";
import { pushTexts } from "../i18n/push-texts.js";
import { sanitizeJpegSized } from "../photos/jpeg.js";
import { PhotoStorage } from "../photos/photo-storage.js";
import { PhotosService } from "../photos/photos.service.js";
import { SharedDietsService } from "./shared-diets.service.js";
import { SharedTrainingsService } from "./shared-trainings.service.js";
import { PushService } from "../push/push.service.js";
import {
  FriendMessageDoc,
  FriendshipDoc,
  SocialProfileDoc,
  type FriendMessageDocument,
  type FriendshipDocument,
  type SocialProfileDocument,
} from "./friends.schema.js";

/** La cuenta oficial («Horyzon Admin»): no es una persona con sesión; la maneja el administrador. */
export const OFFICIAL_ID = "official";
const OFFICIAL_USERNAME = "horyzon_admin";
const OFFICIAL_NAME = "Horyzon Admin";
/** Nadie más puede ponerse un nombre que parezca el oficial. */
const reservedName = (username: string) => username.toLowerCase().replace(/[._]/g, "").includes("horyzon");

const SEARCH_LIMIT = 10;
/** Solicitudes sin contestar que puede tener enviadas a la vez: contra quien se dedique a mandarlas. */
const MAX_OUTGOING = 30;
const DUPLICATE_KEY = 11000;
/** Cuánto del último mensaje se manda para la lista de chats. */
const PREVIEW_CHARS = 120;
/** Cuánto del mensaje citado se manda al responder. */
const QUOTE_CHARS = 140;
/** Cuántos mensajes se guardan de cada conversación y cuántos se mandan al abrirla. */
const MAX_STORED_MESSAGES = 500;
const PAGE_MESSAGES = 100;
/** Mensajes por minuto de una persona a otra: de sobra para hablar, no para inundar. */
const MAX_PER_MINUTE = 30;
/** Se espera esto antes de avisar de un mensaje: con el chat abierto lo lee antes (pregunta cada 3 s). */
const PUSH_DELAY_MS = 5000;
/** De la misma conversación, un aviso como mucho cada tanto; de la misma solicitud, cada hora. */
const MESSAGE_PUSH_EVERY_MS = 30_000;
const REQUEST_PUSH_EVERY_MS = 60 * 60 * 1000;
/** La app busca mientras se escribe: holgado para una persona, corto para quien quiera listar a todo el mundo. */
const SEARCHES_PER_MINUTE = 40;
/** Solicitudes nuevas por hora: pedir, retirar y volver a pedir manda un aviso cada vez. */
const REQUESTS_PER_HOUR = 20;

const duplicate = (error: unknown) => (error as { code?: number } | null)?.code === DUPLICATE_KEY;
const pairOf = (a: string, b: string) => [a, b].sort().join("|");
/** Como lo escribió su dueño (con mayúsculas si las puso). */
const shownName = (p: { username: string; display?: string | null }): string => p.display ?? p.username;
const asUser = (p: SocialProfileDocument): FriendUser => ({ id: p.id, username: shownName(p), ...(p.userId === OFFICIAL_ID ? { official: true } : {}) });

/**
 * Amigos. De cada persona solo se enseña su nombre de usuario y un id propio de esta función (nunca el de la cuenta,
 * ni el email, ni nada de salud). Quien ha bloqueado a alguien deja de existir para esa persona.
 */
@Injectable()
export class FriendsService {
  private readonly logger = new Logger(FriendsService.name);
  private readonly searches = new RateLimiter(SEARCHES_PER_MINUTE, 60_000);
  private readonly requests = new RateLimiter(REQUESTS_PER_HOUR, 60 * 60_000);

  constructor(
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    @InjectModel(FriendshipDoc.name) private readonly friendships: Model<FriendshipDoc>,
    @InjectModel(FriendMessageDoc.name) private readonly chat: Model<FriendMessageDoc>,
    private readonly push: PushService,
    private readonly photos: PhotosService,
    private readonly storage: PhotoStorage,
    private readonly sharedTrainings: SharedTrainingsService,
    private readonly sharedDiets: SharedDietsService,
  ) {}


  async overview(userId: string): Promise<FriendsOverview> {
    const [mine, links] = await Promise.all([this.profiles.findOne({ userId }), this.friendships.find({ users: userId })]);
    const other = (link: FriendshipDocument) => link.users.find((u) => u !== userId)!;
    // Si la app está abierta y pregunta, lo que le han escrito ya está «recibido» (el segundo tick gris de quien escribió).
    if (links.some((l) => l.status === "accepted")) {
      void this.friendships.updateMany({ users: userId, status: "accepted" }, { $max: { [`deliveredAt.${userId}`]: new Date() } }).catch(() => undefined);
    }
    const people = await this.profiles.find({ userId: { $in: links.map(other) } });
    const byUser = new Map(people.map((p) => [p.userId, p]));
    // La foto solo la ven los amigos (y ya aprobada).
    const friendIds = links.filter((l) => l.status === "accepted").map(other);
    // La cuenta oficial solo chatea: no ve las fotos ni lo que comparten los demás.
    const official = userId === OFFICIAL_ID;
    const photoUrls = await this.photos.approvedUrls(official ? [] : friendIds);
    const result: FriendsOverview = { username: mine ? shownName(mine) : null, readReceipts: mine?.receipts !== false, pushContent: mine?.pushContent ?? DEFAULT_PUSH_CONTENT, friends: [], incoming: [], outgoing: [], blocked: [], newShared: official ? 0 : (await this.sharedTrainings.countNew(userId, friendIds, mine?.trainingsSeenAt)) + (await this.sharedDiets.countNew(friendIds, mine?.trainingsSeenAt)) };
    for (const link of links) {
      const person = byUser.get(other(link));
      if (!person) continue;
      // Con un bloqueo de por medio solo lo ve quien bloqueó.
      if (link.status === "blocked") {
        if (link.blockedBy.includes(userId)) result.blocked.push(asUser(person));
      } else if (link.status === "accepted") {
        const seen = link.readAt?.[userId] ?? new Date(0);
        const since = new Date(Math.max(new Date(seen).getTime(), link.createdAt.getTime()));
        const unread = await this.chat.countDocuments({ pair: link.pair, from: { $ne: userId }, createdAt: { $gt: since }, deletedFor: { $ne: userId } });
        const last = await this.chat.findOne({ pair: link.pair, createdAt: { $gte: link.createdAt }, deletedFor: { $ne: userId } }).sort({ createdAt: -1 });
        result.friends.push({
          ...asUser(person),
          photoUrl: photoUrls.get(person.userId) ?? null,
          unread,
          muted: link.mutedBy?.includes(userId) ?? false,
          last: last ? { text: (last.text || (last.imageKey ? (last.viewOnce ? "📷 Foto de un solo vistazo" : "📷 Foto") : "")).slice(0, PREVIEW_CHARS), mine: last.from === userId, createdAt: last.createdAt.toISOString() } : null,
        });
      }
      else (link.by === userId ? result.outgoing : result.incoming).push(asUser(person));
    }
    for (const list of [result.friends, result.incoming, result.outgoing, result.blocked]) {
      // La oficial, siempre arriba.
      list.sort((a, b) => Number(b.official ?? false) - Number(a.official ?? false) || a.username.toLowerCase().localeCompare(b.username.toLowerCase()));
    }
    return result;
  }

  async setUsername(userId: string, username: string): Promise<FriendsOverview> {
    if (reservedName(username)) throw new ConflictException("Ese nombre está reservado");
    try {
      // Único y buscable en minúsculas; se muestra tal como lo escribió.
      await this.profiles.findOneAndUpdate({ userId }, { $set: { username: username.toLowerCase(), display: username } }, { upsert: true });
    } catch (error) {
      if (duplicate(error)) throw new ConflictException("Ese nombre ya está cogido");
      throw error;
    }
    return this.overview(userId);
  }

  /** Por el principio del nombre. Hace falta tener nombre: quien busca también tiene que poder ser visto. */
  async search(userId: string, query: string): Promise<FriendSearchResult[]> {
    await this.requireProfile(userId);
    const text = query.trim().toLowerCase().replace(/^@/, "");
    if (text.length < USERNAME_SEARCH_MIN || text.length > USERNAME_MAX || !/^[a-z0-9_.]+$/.test(text)) return [];
    if (!this.searches.take(userId)) throw new HttpException("Has buscado muchas veces seguidas, espera un momento", HttpStatus.TOO_MANY_REQUESTS);
    const links = await this.friendships.find({ users: userId });
    const byOther = new Map(links.map((l) => [l.users.find((u) => u !== userId)!, l]));
    const hidden = links.map((l) => ({ other: l.users.find((u) => u !== userId)!, l })).filter((x) => x.l.blockedBy.includes(x.other)).map((x) => x.other);
    const found = await this.profiles
      .find({ userId: { $nin: [userId, OFFICIAL_ID, ...hidden] }, username: { $regex: `^${text.replace(/\./g, "\\.")}` } })
      .sort({ username: 1 })
      .limit(SEARCH_LIMIT);
    return found.map((p) => {
      const link = byOther.get(p.userId);
      const relation: FriendRelation = !link
        ? "none"
        : link.status === "accepted"
          ? "friend"
          : link.status === "blocked"
            ? "blocked"
            : link.by === userId
              ? "outgoing"
              : "incoming";
      return { ...asUser(p), relation };
    });
  }

  /** Pide amistad. Si esa persona ya se la había pedido, quedan como amigos. */
  async request(userId: string, id: string): Promise<FriendsOverview> {
    await this.requireProfile(userId);
    const other = await this.person(userId, id);
    const pair = pairOf(userId, other.userId);
    const link = await this.friendships.findOne({ pair });
    if (!link) {
      if ((await this.friendships.countDocuments({ by: userId, status: "pending" })) >= MAX_OUTGOING) {
        throw new BadRequestException("Tienes demasiadas solicitudes sin contestar");
      }
      if (!this.requests.take(userId)) throw new HttpException("Has enviado muchas solicitudes, prueba dentro de un rato", HttpStatus.TOO_MANY_REQUESTS);
      try {
        // Una amistad nueva empieza sin restos de otra anterior.
        await this.purgeChat(pair);
        await this.friendships.create({ pair, users: [userId, other.userId], status: "pending", by: userId });
        const me = await this.profiles.findOne({ userId });
        void this.push.notify(
          other.userId,
          (lang) => ({ title: pushTexts(lang).friendRequest.title, body: pushTexts(lang).friendRequest.body(me ? shownName(me) : ""), path: "/amigos", tag: `request-${me?.id}` }),
          REQUEST_PUSH_EVERY_MS,
        );
      } catch (error) {
        // Las dos a la vez: ya hay una relación, y la de la otra persona cuenta como respuesta.
        if (!duplicate(error)) throw error;
        return this.request(userId, id);
      }
    } else if (link.status === "pending" && link.by !== userId) {
      const done = await this.friendships.updateOne({ pair, status: "pending", by: other.userId }, { $set: { status: "accepted" } });
      if (done.modifiedCount > 0) void this.notifyAccepted(userId, other.userId);
    } else if (link.status === "blocked") {
      throw new BadRequestException("Antes tienes que desbloquearle");
    }
    return this.overview(userId);
  }

  async accept(userId: string, id: string): Promise<FriendsOverview> {
    const other = await this.person(userId, id);
    // Solo se acepta lo que ha pedido la otra persona.
    const done = await this.friendships.updateOne(
      { pair: pairOf(userId, other.userId), status: "pending", by: other.userId },
      { $set: { status: "accepted" } },
    );
    if (done.matchedCount === 0) throw new NotFoundException("Esa solicitud ya no está");
    void this.notifyAccepted(userId, other.userId);
    return this.overview(userId);
  }

  /** «@fulano ha aceptado tu solicitud», para quien la había enviado. */
  private async notifyAccepted(by: string, to: string): Promise<void> {
    try {
      const me = await this.profiles.findOne({ userId: by });
      if (!me) return;
      await this.push.notify(
        to,
        (lang) => ({ title: pushTexts(lang).requestAccepted.title, body: pushTexts(lang).requestAccepted.body(shownName(me)), path: "/amigos", tag: `accepted-${me.id}` }),
        REQUEST_PUSH_EVERY_MS,
      );
    } catch {
      // Un aviso que falla no debe estropear la aceptación.
    }
  }

  /** Deja de ser amigo, retira la solicitud enviada o rechaza la recibida. Nunca quita un bloqueo. */
  async remove(userId: string, id: string): Promise<FriendsOverview> {
    const other = await this.person(userId, id);
    this.keepOfficial(other.userId);
    const pair = pairOf(userId, other.userId);
    const done = await this.friendships.deleteOne({ pair, status: { $ne: "blocked" } });
    // Al dejar de ser amigos, la conversación se borra.
    if (done.deletedCount > 0) await this.purgeChat(pair);
    return this.overview(userId);
  }

  /** Se puede bloquear siempre, también a quien te ha bloqueado: si no, al desbloquearte podría volver a buscarte. */
  async block(userId: string, id: string): Promise<FriendsOverview> {
    await this.requireProfile(userId);
    const other = await this.person(userId, id, true);
    this.keepOfficial(other.userId);
    const apply = () =>
      this.friendships.updateOne(
        { pair: pairOf(userId, other.userId) },
        { $set: { status: "blocked" }, $addToSet: { blockedBy: userId }, $setOnInsert: { users: [userId, other.userId], by: userId } },
        { upsert: true },
      );
    // Los dos a la vez sin relación previa: uno choca al crearla y se repite sobre la que ya hay.
    await apply().catch((error) => (duplicate(error) ? apply() : Promise.reject(error)));
    return this.overview(userId);
  }

  /** Quita mi bloqueo. Si la otra persona también bloqueó, el suyo sigue. */
  async unblock(userId: string, id: string): Promise<FriendsOverview> {
    const other = await this.person(userId, id, true);
    const pair = pairOf(userId, other.userId);
    await this.friendships.updateOne({ pair }, { $pull: { blockedBy: userId } });
    // Bloquear rompe la amistad: al quitar el último bloqueo no queda nada, y para volver a ser amigos hay que pedirlo de nuevo.
    const gone = await this.friendships.deleteOne({ pair, status: "blocked", blockedBy: { $size: 0 } });
    if (gone.deletedCount > 0) await this.purgeChat(pair);
    return this.overview(userId);
  }

  /**
   * Los mensajes con un amigo y, de paso, quedan leídos. Sin `after`, los últimos; con él, los siguientes en orden (si
   * hay más de una página, la app vuelve a pedir). Solo entre amigos y solo los de esta amistad.
   */
  async messages(userId: string, id: string, after?: Date): Promise<FriendMessage[]> {
    const { pair, since } = await this.friendship(userId, id);
    const from = after && after > since ? after : since;
    const found = await this.chat
      .find({ pair, createdAt: { $gte: from }, deletedFor: { $ne: userId } })
      .sort({ createdAt: after ? 1 : -1 })
      .limit(PAGE_MESSAGES);
    if (!after) found.reverse();
    this.push.seen(userId, `chat-${await this.profileId(this.otherOf(pair, userId))}`);
    const newest = found[found.length - 1]?.createdAt;
    // Abrir el chat lo deja recibido y, con lo que se entrega, leído.
    await this.friendships.updateOne({ pair }, { $max: { [`deliveredAt.${userId}`]: new Date(), ...(newest ? { [`readAt.${userId}`]: newest } : {}) } });
    return this.asMessages(userId, found);
  }

  /** Borra los mensajes de una conversación (todos, o los que cumplan `filter`) y las fotos que llevaban. */
  private async purgeChat(pair: string, filter: Record<string, unknown> = {}): Promise<void> {
    const withImage = await this.chat.find({ pair, ...filter, imageKey: { $exists: true } }, { imageKey: 1 });
    await this.chat.deleteMany({ pair, ...filter });
    for (const m of withImage) if (m.imageKey) await this.storage.remove(m.imageKey).catch(() => undefined);
  }

  /** Manda una foto (con un pie de texto opcional): se limpia de metadatos, se guarda 30 días y llega como un mensaje más. */
  async sendImage(userId: string, id: string, imageBase64: string, clientId: string, caption?: string, replyTo?: string, viewOnce = false): Promise<FriendMessage> {
    const raw = Buffer.from(imageBase64, "base64");
    const clean = raw.length <= PHOTO_MAX_BYTES ? sanitizeJpegSized(raw, CHAT_IMAGE_MAX_SIDE) : null;
    if (!clean) throw new BadRequestException("La foto no es válida");
    return this.send(userId, id, caption ?? "", clientId, replyTo, { ...clean, viewOnce });
  }

  async send(userId: string, id: string, text: string, clientId: string, replyTo?: string, image?: { bytes: Buffer; width: number; height: number; viewOnce?: boolean }): Promise<FriendMessage> {
    const { pair } = await this.friendship(userId, id);
    // Un reintento de algo que sí llegó: se devuelve el que ya está.
    const sent = await this.chat.findOne({ pair, from: userId, clientId });
    if (sent) return (await this.asMessages(userId, [sent]))[0];
    const recent = await this.chat.countDocuments({ pair, from: userId, createdAt: { $gt: new Date(Date.now() - 60_000) } });
    if (recent >= MAX_PER_MINUTE) throw new HttpException("Vas muy deprisa, espera un momento", HttpStatus.TOO_MANY_REQUESTS);
    // Solo se puede responder a un mensaje de esta misma conversación; si no, se manda como uno normal.
    const quoted = replyTo && isValidObjectId(replyTo) ? await this.chat.exists({ _id: replyTo, pair }) : null;
    let message: FriendMessageDocument;
    const imageKey = image ? `chat/${randomUUID()}.jpg` : undefined;
    if (image && imageKey) await this.storage.put(imageKey, image.bytes);
    try {
      message = await this.chat.create({
        pair,
        from: userId,
        text,
        clientId,
        createdAt: new Date(),
        ...(quoted ? { replyTo } : {}),
        ...(image && imageKey ? { imageKey, imageWidth: image.width, imageHeight: image.height, ...(image.viewOnce ? { viewOnce: true } : {}) } : {}),
      });
    } catch (error) {
      // Un envío repetido: la foto subida de más se borra.
      if (imageKey) await this.storage.remove(imageKey).catch(() => undefined);
      if (!duplicate(error)) throw error;
      return (await this.asMessages(userId, [(await this.chat.findOne({ pair, from: userId, clientId }))!]))[0];
    }
    const to = this.otherOf(pair, userId);
    setTimeout(() => void this.notifyMessage(userId, to, pair, message.createdAt, Boolean(image), text).catch(() => undefined), PUSH_DELAY_MS);
    const [extra] = await this.chat.find({ pair }).sort({ createdAt: -1 }).skip(MAX_STORED_MESSAGES).limit(1);
    if (extra) await this.purgeChat(pair, { createdAt: { $lte: extra.createdAt } });
    return (await this.asMessages(userId, [message]))[0];
  }

  /**
   * Abrir una foto de un solo vistazo: solo la persona que la recibió y solo una vez (la marca es atómica). Devuelve un
   * enlace de un par de minutos. La foto desaparece del chat, pero NO se borra de inmediato: se conserva con el resto de
   * las fotos (30 días) para poder revisarla si se reporta (puede ser algo ilegal).
   */
  async openOnce(userId: string, id: string, messageId: string): Promise<OpenedOnce> {
    const { pair } = await this.friendship(userId, id);
    const message = isValidObjectId(messageId)
      ? await this.chat.findOneAndUpdate(
          { _id: messageId, pair, from: { $ne: userId }, viewOnce: true, openedAt: { $exists: false }, deletedFor: { $ne: userId } },
          { $set: { openedAt: new Date() } },
          { returnDocument: "after" },
        )
      : null;
    if (!message?.imageKey) throw new NotFoundException("Esa foto ya se ha abierto o no está");
    const url = await this.storage.url(message.imageKey, true);
    return { url, width: message.imageWidth ?? 0, height: message.imageHeight ?? 0 };
  }

  /** Los ticks de mis mensajes en este chat. La lectura solo se enseña si los dos tienen las confirmaciones encendidas. */
  async receipts(userId: string, id: string): Promise<FriendReceipts> {
    const { pair } = await this.friendship(userId, id);
    const other = this.otherOf(pair, userId);
    const [link, mine, theirs] = await Promise.all([this.friendships.findOne({ pair }), this.profiles.findOne({ userId }), this.profiles.findOne({ userId: other })]);
    const iso = (d?: Date) => (d ? new Date(d).toISOString() : null);
    const bothOn = mine?.receipts !== false && theirs?.receipts !== false;
    // Mis fotos de un solo vistazo que ya ha abierto (para enseñar «Abierta»); las abiertas más recientes.
    const opened = await this.chat.find({ pair, from: userId, viewOnce: true, openedAt: { $exists: true } }, { _id: 1 }).sort({ createdAt: -1 }).limit(50);
    return { deliveredAt: iso(link?.deliveredAt?.[other]), readAt: bothOn ? iso(link?.readAt?.[other]) : null, opened: opened.map((m) => String(m._id)) };
  }

  async setPushContent(userId: string, mode: PushContentMode): Promise<FriendsOverview> {
    await this.profiles.updateOne({ userId }, { $set: { pushContent: mode } });
    return this.overview(userId);
  }

  async setReceipts(userId: string, enabled: boolean): Promise<FriendsOverview> {
    await this.profiles.updateOne({ userId }, { $set: { receipts: enabled } });
    return this.overview(userId);
  }

  /** «Eliminar para mí»: deja de ver ese mensaje (la otra persona lo sigue viendo). Con `restore`, lo deshace. */
  async hideMessage(userId: string, id: string, messageId: string, restore = false): Promise<void> {
    const { pair } = await this.friendship(userId, id);
    if (!isValidObjectId(messageId)) throw new NotFoundException("Ese mensaje ya no está");
    const done = await this.chat.updateOne({ _id: messageId, pair }, restore ? { $pull: { deletedFor: userId } } : { $addToSet: { deletedFor: userId } });
    if (done.matchedCount === 0) throw new NotFoundException("Ese mensaje ya no está");
  }

  /** «@fulano te ha escrito», sin el texto: se ve en la pantalla bloqueada. Solo si a estas alturas sigue sin leer. */
  private async notifyMessage(from: string, to: string, pair: string, sentAt: Date, photo = false, text = ""): Promise<void> {
    const link = await this.friendships.findOne({ pair, status: "accepted" });
    const seen = link?.readAt?.[to];
    if (!link || (seen && new Date(seen) >= sentAt) || link.mutedBy?.includes(to)) return;
    // A la cuenta oficial la atiende el administrador: se le avisa a él.
    if (to === OFFICIAL_ID) {
      await this.photos.notifyAdmins("Mensaje nuevo", "Te han escrito a Horyzon Admin", "admin-inbox");
      return;
    }
    const [me, recipient] = await Promise.all([this.profiles.findOne({ userId: from }), this.profiles.findOne({ userId: to })]);
    if (!me) return;
    // Lo que dice el aviso lo elige quien lo recibe (Ajustes): con texto, solo quién, o nada.
    const mode: PushContentMode = recipient?.pushContent ?? DEFAULT_PUSH_CONTENT;
    // Sin decir quién: la etiqueta tampoco lleva su id, para que un aviso anónimo no se pueda atribuir.
    await this.push.notify(
      to,
      (lang) => ({
        ...messagePush(mode, shownName(me), text, photo, from === OFFICIAL_ID, lang),
        path: `/chat/${me.id}`,
        tag: mode === "none" ? "chat-any" : `chat-${me.id}`,
      }),
      MESSAGE_PUSH_EVERY_MS,
    );
  }

  private keepOfficial(other: string): void {
    if (other === OFFICIAL_ID) throw new BadRequestException("La conversación del equipo no se puede eliminar ni bloquear (puedes silenciarla)");
  }

  /** Silenciar los avisos de una conversación (o volver a recibirlos). */
  async setMuted(userId: string, id: string, muted: boolean): Promise<FriendsOverview> {
    const { pair } = await this.friendship(userId, id);
    await this.friendships.updateOne({ pair }, muted ? { $addToSet: { mutedBy: userId } } : { $pull: { mutedBy: userId } });
    return this.overview(userId);
  }

  /** La cuenta oficial ya creada toma el nombre actual (la app cambió de nombre). */
  async onModuleInit(): Promise<void> {
    await this.profiles
      .updateOne({ userId: OFFICIAL_ID }, { $set: { username: OFFICIAL_USERNAME, display: OFFICIAL_NAME } })
      .catch((error) => new Logger(FriendsService.name).warn(`No se pudo renombrar la cuenta oficial: ${String(error)}`));
  }

  private async ensureOfficialProfile(): Promise<void> {
    if (await this.profiles.exists({ userId: OFFICIAL_ID })) return;
    await this.profiles
      .create({ userId: OFFICIAL_ID, username: OFFICIAL_USERNAME, display: OFFICIAL_NAME })
      // Dos peticiones a la vez: ya está creada.
      .catch((error) => (duplicate(error) ? undefined : Promise.reject(error)));
  }

  /**
   * La amistad con la cuenta oficial, para quienes tienen nombre de usuario. Se crea una vez y ya no se puede quitar.
   * Solo escribe las que faltan: esto se mira en cada consulta de Amigos.
   */
  async ensureOfficial(...userIds: string[]): Promise<void> {
    const pairs = userIds.filter((id) => id !== OFFICIAL_ID).map((id) => ({ id, pair: pairOf(id, OFFICIAL_ID) }));
    const have = new Set((await this.friendships.find({ pair: { $in: pairs.map((p) => p.pair) } }, { pair: 1 })).map((f) => f.pair));
    const missing = pairs.filter((p) => !have.has(p.pair));
    if (missing.length === 0) return;
    const named = new Set((await this.profiles.find({ userId: { $in: missing.map((p) => p.id) } }, { userId: 1 })).map((p) => p.userId));
    const create = missing.filter((p) => named.has(p.id));
    if (create.length === 0) return;
    await this.ensureOfficialProfile();
    await this.friendships
      .insertMany(
        create.map(({ id, pair }) => ({ pair, users: [OFFICIAL_ID, id], status: "accepted" as const, by: OFFICIAL_ID, blockedBy: [] })),
        { ordered: false },
      )
      .catch((error) => (duplicate(error) ? undefined : Promise.reject(error)));
  }

  /** Todas las personas a las que puede escribir la cuenta oficial (menos los administradores). */
  private async everyone(): Promise<string[]> {
    const admins = await this.photos.administrators();
    const all = await this.profiles.find({ userId: { $nin: [OFFICIAL_ID, ...admins] } }, { userId: 1 });
    return all.map((p) => p.userId);
  }

  /** Lo que ve el administrador: una conversación por persona. */
  async officialInbox(): Promise<FriendsOverview> {
    await this.ensureOfficialProfile();
    await this.ensureOfficial(...(await this.everyone()));
    return this.overview(OFFICIAL_ID);
  }

  /**
   * El mismo texto a todos. Se contesta enseguida y se envía por detrás (la puerta de la API corta a los 30 s). El mismo
   * `clientId` no vuelve a publicar a quien ya lo tiene: reintentar no duplica.
   */
  async broadcast(text: string, clientId: string): Promise<{ sent: number }> {
    const people = await this.everyone();
    await this.ensureOfficialProfile();
    await this.ensureOfficial(...people);
    const profiles = await this.profiles.find({ userId: { $in: people } });
    void (async () => {
      let failed = 0;
      for (const profile of profiles) {
        await this.send(OFFICIAL_ID, profile.id, text, clientId).catch(() => (failed += 1));
      }
      if (failed > 0) this.logger.warn(`Mensaje a todos: ${failed} de ${profiles.length} sin enviar`);
    })();
    return { sent: profiles.length };
  }

  private otherOf(pair: string, userId: string): string {
    return pair.split("|").find((u) => u !== userId)!;
  }

  private async profileId(userId: string): Promise<string | undefined> {
    return (await this.profiles.findOne({ userId }))?.id;
  }

  /** Los mensajes como los ve quien los pide, con un trozo del mensaje al que responde cada uno (si responde a alguno). */
  private async asMessages(userId: string, list: FriendMessageDocument[]): Promise<FriendMessage[]> {
    const ids = [...new Set(list.map((m) => m.replyTo).filter((r): r is string => Boolean(r) && isValidObjectId(r)))];
    const quoted = ids.length > 0 ? await this.chat.find({ _id: { $in: ids }, pair: { $in: list.map((m) => m.pair) } }) : [];
    const byId = new Map(quoted.map((q) => [q.id, q]));
    // Las fotos se guardan CHAT_IMAGE_DAYS días: pasado ese tiempo ya no están (se enseña «foto caducada»).
    const limit = Date.now() - CHAT_IMAGE_DAYS * 24 * 3600 * 1000;
    const urls = new Map<string, string>();
    // Las de un solo vistazo no llevan enlace: se piden al abrirlas.
    for (const m of list) if (m.imageKey && !m.viewOnce && m.createdAt.getTime() > limit) urls.set(m.id, await this.storage.url(m.imageKey));
    return list.map((m) => {
      const base: FriendMessage = { id: m.id, mine: m.from === userId, text: m.text, createdAt: m.createdAt.toISOString() };
      if (m.imageKey) {
        base.image = m.viewOnce
          ? { url: null, width: m.imageWidth ?? 0, height: m.imageHeight ?? 0, expired: false, viewOnce: true, opened: Boolean(m.openedAt) }
          : { url: urls.get(m.id) ?? null, width: m.imageWidth ?? 0, height: m.imageHeight ?? 0, expired: !urls.has(m.id) };
      }
      if (!m.replyTo) return base;
      // Un mensaje que esa persona ha eliminado «para ella» tampoco se cita.
      const original = byId.get(m.replyTo);
      if (original?.deletedFor?.includes(userId)) return { ...base, replyTo: { id: m.replyTo, text: null, mine: false } };
      // Si el original ya no está (solo se guardan los últimos 500), se dice y no se inventa.
      return { ...base, replyTo: { id: m.replyTo, text: original ? (original.text || (original.imageKey ? (original.viewOnce ? "📷 Foto de un solo vistazo" : "📷 Foto") : "")).slice(0, QUOTE_CHARS) : null, mine: original ? original.from === userId : false } };
    });
  }

  /** La amistad con esa persona; sin ella no hay chat. `since`: desde cuándo existe. */
  private async friendship(userId: string, id: string): Promise<{ pair: string; since: Date }> {
    const other = await this.person(userId, id);
    const pair = pairOf(userId, other.userId);
    const link = await this.friendships.findOne({ pair, status: "accepted" });
    if (!link) throw new NotFoundException("Solo puedes hablar con tus amigos");
    return { pair, since: link.createdAt };
  }

  private async requireProfile(userId: string): Promise<void> {
    if (!(await this.profiles.exists({ userId }))) throw new BadRequestException("Primero ponte un nombre de usuario");
  }

  /** La otra persona. Si le ha bloqueado, es como si no existiera (salvo para bloquear o desbloquear). */
  private async person(userId: string, id: string, evenIfBlockedMe = false): Promise<SocialProfileDocument> {
    const other = isValidObjectId(id) ? await this.profiles.findById(id) : null;
    const hidden =
      !evenIfBlockedMe &&
      other &&
      (await this.friendships.exists({ pair: pairOf(userId, other.userId), blockedBy: other.userId }));
    if (!other || other.userId === userId || hidden) throw new NotFoundException("Esa persona no existe");
    return other;
  }
}
