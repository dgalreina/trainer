import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  USERNAME_MAX,
  USERNAME_SEARCH_MIN,
  type FriendRelation,
  type FriendSearchResult,
  type FriendUser,
  type FriendsOverview,
} from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import { FriendshipDoc, SocialProfileDoc, type FriendshipDocument, type SocialProfileDocument } from "./friends.schema.js";

const SEARCH_LIMIT = 10;
/** Solicitudes sin contestar que puede tener enviadas a la vez: contra quien se dedique a mandarlas. */
const MAX_OUTGOING = 30;
const DUPLICATE_KEY = 11000;

const duplicate = (error: unknown) => (error as { code?: number } | null)?.code === DUPLICATE_KEY;
const pairOf = (a: string, b: string) => [a, b].sort().join("|");
const asUser = (p: SocialProfileDocument): FriendUser => ({ id: p.id, username: p.username });

/**
 * Amigos. De cada persona solo se enseña su nombre de usuario y un id propio de esta función (nunca el de la cuenta,
 * ni el email, ni nada de salud). Quien ha bloqueado a alguien deja de existir para esa persona.
 */
@Injectable()
export class FriendsService {
  constructor(
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    @InjectModel(FriendshipDoc.name) private readonly friendships: Model<FriendshipDoc>,
  ) {}

  async overview(userId: string): Promise<FriendsOverview> {
    const [mine, links] = await Promise.all([this.profiles.findOne({ userId }), this.friendships.find({ users: userId })]);
    const other = (link: FriendshipDocument) => link.users.find((u) => u !== userId)!;
    const people = await this.profiles.find({ userId: { $in: links.map(other) } });
    const byUser = new Map(people.map((p) => [p.userId, p]));
    const result: FriendsOverview = { username: mine?.username ?? null, friends: [], incoming: [], outgoing: [], blocked: [] };
    for (const link of links) {
      const person = byUser.get(other(link));
      if (!person) continue;
      // Con un bloqueo de por medio solo lo ve quien bloqueó.
      if (link.status === "blocked") {
        if (link.blockedBy.includes(userId)) result.blocked.push(asUser(person));
      } else if (link.status === "accepted") result.friends.push(asUser(person));
      else (link.by === userId ? result.outgoing : result.incoming).push(asUser(person));
    }
    for (const list of [result.friends, result.incoming, result.outgoing, result.blocked]) {
      list.sort((a, b) => a.username.localeCompare(b.username));
    }
    return result;
  }

  async setUsername(userId: string, username: string): Promise<FriendsOverview> {
    try {
      await this.profiles.findOneAndUpdate({ userId }, { $set: { username } }, { upsert: true });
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
    const links = await this.friendships.find({ users: userId });
    const byOther = new Map(links.map((l) => [l.users.find((u) => u !== userId)!, l]));
    const hidden = links.map((l) => ({ other: l.users.find((u) => u !== userId)!, l })).filter((x) => x.l.blockedBy.includes(x.other)).map((x) => x.other);
    const found = await this.profiles
      .find({ userId: { $nin: [userId, ...hidden] }, username: { $regex: `^${text.replace(/\./g, "\\.")}` } })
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
      try {
        await this.friendships.create({ pair, users: [userId, other.userId], status: "pending", by: userId });
      } catch (error) {
        // Las dos a la vez: ya hay una relación, y la de la otra persona cuenta como respuesta.
        if (!duplicate(error)) throw error;
        return this.request(userId, id);
      }
    } else if (link.status === "pending" && link.by !== userId) {
      await this.friendships.updateOne({ pair, status: "pending", by: other.userId }, { $set: { status: "accepted" } });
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
    return this.overview(userId);
  }

  /** Deja de ser amigo, retira la solicitud enviada o rechaza la recibida. Nunca quita un bloqueo. */
  async remove(userId: string, id: string): Promise<FriendsOverview> {
    const other = await this.person(userId, id);
    await this.friendships.deleteOne({ pair: pairOf(userId, other.userId), status: { $ne: "blocked" } });
    return this.overview(userId);
  }

  /** Se puede bloquear siempre, también a quien te ha bloqueado: si no, al desbloquearte podría volver a buscarte. */
  async block(userId: string, id: string): Promise<FriendsOverview> {
    await this.requireProfile(userId);
    const other = await this.person(userId, id, true);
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
    await this.friendships.deleteOne({ pair, status: "blocked", blockedBy: { $size: 0 } });
    return this.overview(userId);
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
