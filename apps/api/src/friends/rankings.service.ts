import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { CONSISTENCY_DAYS, RANKING_LIFTS, exerciseNameKey, type FriendUser, type RankingEntry, type RankingPeriod, type RankingsView } from "@trainer/shared";
import type { Model } from "mongoose";
import { ExerciseDoc } from "../exercises/exercise.schema.js";
import { PhotosService } from "../photos/photos.service.js";
import { SessionDoc } from "../sessions/session.schema.js";
import { FriendshipDoc, SocialProfileDoc } from "./friends.schema.js";

const DAY_MS = 24 * 3600 * 1000;

/**
 * Rankings entre amigos. Opt-in: solo ves los de quien también ha activado aparecer, y solo aparece quien lo activa.
 * De cada uno solo salen su nombre de usuario y UNA cifra: los kilos de su mejor serie en cada básico y los días que ha
 * entrenado en el último mes. Nunca su peso, sus sesiones ni nada más.
 */
@Injectable()
export class RankingsService {
  /** Ids de los ejercicios del catálogo base que cuentan (se buscan una vez por nombre). */
  private liftIds?: Map<string, string>;

  constructor(
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    @InjectModel(FriendshipDoc.name) private readonly friendships: Model<FriendshipDoc>,
    @InjectModel(SessionDoc.name) private readonly sessions: Model<SessionDoc>,
    @InjectModel(ExerciseDoc.name) private readonly exercises: Model<ExerciseDoc>,
    private readonly photos: PhotosService,
  ) {}

  async setEnabled(userId: string, enabled: boolean): Promise<void> {
    await this.profiles.updateOne({ userId }, { $set: { rankings: enabled } });
  }

  private async ids(): Promise<Map<string, string>> {
    if (this.liftIds) return this.liftIds;
    const keys = RANKING_LIFTS.map((l) => exerciseNameKey(l.exercise));
    const found = await this.exercises.find({ ownerId: null, nameKey: { $in: keys } });
    const byKey = new Map(found.map((e) => [e.nameKey, String(e.id)]));
    const out = new Map<string, string>();
    for (const l of RANKING_LIFTS) {
      const id = byKey.get(exerciseNameKey(l.exercise));
      if (id) out.set(l.key, id);
    }
    // Solo se recuerda si está completo: si falta alguno (catálogo a medias), se vuelve a mirar.
    if (out.size === RANKING_LIFTS.length) this.liftIds = out;
    return out;
  }

  async view(userId: string, period: RankingPeriod = "all"): Promise<RankingsView> {
    const mine = await this.profiles.findOne({ userId });
    const empty: RankingsView = { enabled: Boolean(mine?.rankings), friends: 0, lifts: RANKING_LIFTS.map((l) => ({ key: l.key, label: l.label, entries: [] })), consistency: [] };
    if (!mine?.rankings) return empty;

    const links = await this.friendships.find({ users: userId, status: "accepted" });
    const friendIds = links.map((l) => l.users.find((u) => u !== userId)!);
    const people = await this.profiles.find({ userId: { $in: [userId, ...friendIds] }, rankings: true });
    const participants = new Map(people.map((p) => [p.userId, p]));
    const photos = await this.photos.approvedUrls([...participants.keys()]);
    // La mía: la aprobada o, si aún espera revisión, la que acabo de subir (solo yo la veo así).
    const my = await this.photos.mine(userId);
    const userOf = (p: SocialProfileDoc & { id: string }): FriendUser => ({ id: p.id, username: p.display ?? p.username, photoUrl: p.userId === userId ? (my.approvedUrl ?? my.pendingUrl) : (photos.get(p.userId) ?? null) });
    const members = [...participants.keys()];
    const liftIds = await this.ids();
    const since = period === "90d" ? new Date(Date.now() - 90 * DAY_MS) : null;

    // Fuerza: la mejor serie (con repeticiones) por persona y ejercicio, descartando lo que pasa del tope razonable de cada uno.
    const clauses = RANKING_LIFTS.flatMap((l) =>
      liftIds.has(l.key) ? [{ "entries.exerciseId": liftIds.get(l.key), "entries.sets.reps": { $gt: 0 }, "entries.sets.weightKg": { $gt: 0, $lte: l.maxKg } }] : [],
    );
    const best =
      clauses.length === 0
        ? []
        : await this.sessions.aggregate<{ _id: { userId: string; exerciseId: string }; kg: number }>([
            { $match: { userId: { $in: members }, ...(since ? { date: { $gte: since } } : {}) } },
            { $unwind: "$entries" },
            { $match: { "entries.exerciseId": { $in: [...liftIds.values()] } } },
            { $unwind: "$entries.sets" },
            { $match: { $or: clauses } },
            { $group: { _id: { userId: "$userId", exerciseId: "$entries.exerciseId" }, kg: { $max: "$entries.sets.weightKg" } } },
          ]);

    const lifts = RANKING_LIFTS.map((l) => {
      const id = liftIds.get(l.key);
      const entries: RankingEntry[] = [];
      for (const b of best) {
        if (b._id.exerciseId !== id) continue;
        const p = participants.get(b._id.userId);
        if (!p) continue;
        if (b.kg > 0) entries.push({ user: userOf(p as SocialProfileDoc & { id: string }), mine: b._id.userId === userId, value: b.kg });
      }
      entries.sort((a, b) => b.value - a.value || a.user.username.localeCompare(b.user.username));
      return { key: l.key, label: l.label, entries };
    });

    // Constancia: días distintos con algún entreno en el último mes.
    const from = new Date(Date.now() - CONSISTENCY_DAYS * DAY_MS);
    const days = await this.sessions.aggregate<{ _id: string; days: number }>([
      { $match: { userId: { $in: members }, date: { $gte: from } } },
      { $group: { _id: { userId: "$userId", day: { $dateToString: { format: "%Y-%m-%d", date: "$date" } } } } },
      { $group: { _id: "$_id.userId", days: { $sum: 1 } } },
    ]);
    const daysBy = new Map(days.map((d) => [d._id, d.days]));
    const consistency: RankingEntry[] = [...participants.entries()]
      .map(([uid, p]) => ({ user: userOf(p as SocialProfileDoc & { id: string }), mine: uid === userId, value: daysBy.get(uid) ?? 0 }))
      .filter((e) => e.value > 0 || e.mine)
      .sort((a, b) => b.value - a.value || a.user.username.localeCompare(b.user.username));

    return { enabled: true, friends: members.length - 1, lifts, consistency };
  }
}
