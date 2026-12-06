import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  NEARBY_BUCKETS_KM,
  NEARBY_EXPIRE_DAYS,
  NEARBY_RADIUS_KM,
  type FriendRelation,
  type NearbyOverview,
  type NearbyPerson,
  type SetLocation,
} from "@trainer/shared";
import type { Model } from "mongoose";
import {
  FriendshipDoc,
  SocialLocationDoc,
  SocialProfileDoc,
  type FriendshipDocument,
} from "./friends.schema.js";

/** Cuántas personas se enseñan como máximo. */
const NEARBY_LIMIT = 30;
/** La posición se redondea a esto (grados): ~1,1 km de norte a sur. Nunca se guarda ni se enseña la exacta. */
const GRID_DEGREES = 0.01;

const round = (value: number) => Math.round(value / GRID_DEGREES) * GRID_DEGREES;
const relationOf = (link: FriendshipDocument | undefined, userId: string): FriendRelation =>
  !link ? "none" : link.status === "accepted" ? "friend" : link.status === "blocked" ? "blocked" : link.by === userId ? "outgoing" : "incoming";

/**
 * Personas cerca. Opt-in: solo ves a quien también lo ha activado, y ellos te ven a ti. De cada uno solo salen su
 * nombre de usuario, un tramo de distancia («menos de 2 km», sobre posiciones ya redondeadas) y cuándo abrió la app.
 * No se registran posiciones en los logs.
 */
@Injectable()
export class NearbyService {
  constructor(
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    @InjectModel(FriendshipDoc.name) private readonly friendships: Model<FriendshipDoc>,
    @InjectModel(SocialLocationDoc.name) private readonly locations: Model<SocialLocationDoc>,
  ) {}

  async setLocation(userId: string, where: SetLocation): Promise<NearbyOverview> {
    // Hace falta nombre de usuario: quien ve a los demás tiene que poder ser visto.
    if (!(await this.profiles.exists({ userId }))) throw new BadRequestException("Primero elige tu nombre de usuario");
    const coordinates: [number, number] = [round(where.lon), round(where.lat)];
    await this.locations.updateOne(
      { userId },
      { $set: { location: { type: "Point", coordinates }, updatedAt: new Date() } },
      { upsert: true },
    );
    return this.overview(userId);
  }

  async clear(userId: string): Promise<NearbyOverview> {
    await this.locations.deleteOne({ userId });
    return { enabled: false, people: [] };
  }

  async overview(userId: string): Promise<NearbyOverview> {
    const cutoff = new Date(Date.now() - NEARBY_EXPIRE_DAYS * 24 * 3600 * 1000);
    const mine = await this.locations.findOne({ userId, updatedAt: { $gte: cutoff } });
    if (!mine) return { enabled: false, people: [] };

    const links = await this.friendships.find({ users: userId });
    const byOther = new Map(links.map((l) => [l.users.find((u) => u !== userId)!, l]));
    // Ni amigos ni nadie con un bloqueo de por medio (de cualquiera de los dos).
    const skip = links.filter((l) => l.status === "accepted" || l.status === "blocked").map((l) => l.users.find((u) => u !== userId)!);

    const near = await this.locations.aggregate<{ userId: string; dist: number; updatedAt: Date }>([
      {
        $geoNear: {
          near: mine.location,
          distanceField: "dist",
          maxDistance: NEARBY_RADIUS_KM * 1000,
          spherical: true,
          query: { userId: { $nin: [userId, ...skip] }, updatedAt: { $gte: cutoff } },
        },
      },
      { $limit: NEARBY_LIMIT },
    ]);

    const profiles = await this.profiles.find({ userId: { $in: near.map((n) => n.userId) } });
    const byUser = new Map(profiles.map((p) => [p.userId, p]));
    const people: NearbyPerson[] = [];
    for (const n of near) {
      const p = byUser.get(n.userId);
      if (!p) continue;
      const km = n.dist / 1000;
      // Mismo tramo = mismo orden: el orden fino por metros delataría más de lo que dice la etiqueta.
      const withinKm = NEARBY_BUCKETS_KM.find((b) => km < b) ?? NEARBY_RADIUS_KM;
      people.push({
        id: p.id,
        username: p.display ?? p.username,
        relation: relationOf(byOther.get(n.userId), userId),
        withinKm,
        lastActive: n.updatedAt.toISOString(),
      });
    }
    // Por tramo y, dentro del tramo, quien abrió la app más recientemente.
    people.sort((a, b) => a.withinKm - b.withinKm || b.lastActive.localeCompare(a.lastActive));
    return { enabled: true, people };
  }
}
