import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { legacyTechnique, type CreateRoutine, type ExerciseCategory, FriendUser, SaveSharedTraining, SharedTrainingSummary, SharedTrainingView, Technique, Training } from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import { ExerciseDoc } from "../exercises/exercise.schema.js";
import { ExercisesService } from "../exercises/exercises.service.js";
import { PhotosService } from "../photos/photos.service.js";
import { TrainingDoc, type TrainingDocument } from "../trainings/training.schema.js";
import { TrainingsService } from "../trainings/trainings.service.js";
import { FriendshipDoc, SocialProfileDoc } from "./friends.schema.js";

const LIMIT = 100;
/** Con cuántos entrenamientos propios se deja de poder copiar más. */
const MAX_OWNED = 50;

/**
 * Entrenamientos que los amigos comparten. Solo los ven amigos aceptados, sin pesos; las notas sí se ven (se avisa al
 * compartir). Guardar uno crea una copia propia: los cambios posteriores del amigo no la tocan.
 */
@Injectable()
export class SharedTrainingsService {
  constructor(
    @InjectModel(TrainingDoc.name) private readonly trainings: Model<TrainingDoc>,
    @InjectModel(ExerciseDoc.name) private readonly exercises: Model<ExerciseDoc>,
    @InjectModel(FriendshipDoc.name) private readonly friendships: Model<FriendshipDoc>,
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    private readonly trainingsService: TrainingsService,
    private readonly exercisesService: ExercisesService,
    private readonly photos: PhotosService,
  ) {}

  private async friendIds(userId: string): Promise<string[]> {
    const links = await this.friendships.find({ users: userId, status: "accepted" });
    return links.map((l) => l.users.find((u) => u !== userId)!);
  }

  private async owners(ids: string[]): Promise<Map<string, FriendUser>> {
    const [people, photos] = await Promise.all([this.profiles.find({ userId: { $in: ids } }), this.photos.approvedUrls(ids)]);
    return new Map(people.map((p) => [p.userId, { id: p.id, username: p.display ?? p.username, photoUrl: photos.get(p.userId) ?? null }]));
  }

  async list(userId: string): Promise<SharedTrainingSummary[]> {
    const friends = await this.friendIds(userId);
    if (friends.length === 0) return [];
    const [docs, mine, owners] = await Promise.all([
      this.trainings.find({ userId: { $in: friends }, shared: true }).sort({ sharedAt: -1 }).limit(LIMIT),
      this.profiles.findOne({ userId }),
      this.owners(friends),
    ]);
    const seen = mine?.trainingsSeenAt?.getTime() ?? 0;
    return docs.flatMap((d) => {
      const owner = owners.get(d.userId);
      if (!owner) return [];
      return [
        {
          id: d.id,
          owner,
          name: d.name,
          durationWeeks: d.durationWeeks,
          routines: d.routines.length,
          exercises: d.routines.reduce((n, r) => n + r.slots.length, 0),
          isNew: (d.sharedAt?.getTime() ?? 0) > seen,
        },
      ];
    });
  }

  /** Cuántos hay nuevos desde la última vez que se miró (para el punto de aviso de la pestaña). */
  async countNew(userId: string, friendIds: string[], seenAt?: Date): Promise<number> {
    if (friendIds.length === 0) return 0;
    return this.trainings.countDocuments({ userId: { $in: friendIds }, shared: true, ...(seenAt ? { sharedAt: { $gt: seenAt } } : {}) });
  }

  /** Se ha abierto la pestaña: lo que había deja de ser novedad. */
  async markSeen(userId: string): Promise<void> {
    await this.profiles.updateOne({ userId }, { $set: { trainingsSeenAt: new Date() } });
  }

  /** El entrenamiento compartido, solo si es de un amigo y sigue compartido. */
  private async visible(userId: string, id: string): Promise<TrainingDocument> {
    const doc = isValidObjectId(id) ? await this.trainings.findOne({ _id: id, shared: true }) : null;
    if (!doc || !(await this.friendIds(userId)).includes(doc.userId)) throw new NotFoundException("Ese entrenamiento ya no está compartido");
    return doc;
  }

  async view(userId: string, id: string): Promise<SharedTrainingView> {
    const doc = await this.visible(userId, id);
    const ids = [...new Set(doc.routines.flatMap((r) => r.slots.map((s) => s.exerciseId)))].filter((e) => isValidObjectId(e));
    const [owners, exercises] = await Promise.all([this.owners([doc.userId]), this.exercises.find({ _id: { $in: ids } })]);
    const owner = owners.get(doc.userId);
    if (!owner) throw new NotFoundException("Ese entrenamiento ya no está compartido");
    const byId = new Map(exercises.map((e) => [String(e.id), e]));
    return {
      id: doc.id,
      owner,
      name: doc.name,
      durationWeeks: doc.durationWeeks,
      routines: doc.routines.map((r) => ({
        name: r.name,
        restSeconds: r.restSeconds,
        slots: r.slots.flatMap((s) => {
          const e = byId.get(s.exerciseId);
          if (!e) return [];
          return [
            {
              exercise: { name: e.name, category: e.category },
              // Sin pesos: solo las repeticiones.
              sets: s.sets.map((set) => ({ reps: set.reps })),
              // Los entrenos antiguos guardaban la técnica con otros campos: se traducen igual que en el resto de la app.
              technique: (s.technique as Technique | undefined) ?? legacyTechnique(s),
              restSeconds: s.restSeconds,
              notes: s.notes,
            },
          ];
        }),
      })),
    };
  }

  /** Guarda una copia: ejercicios del catálogo base tal cual; los que creó el amigo se crean (o se reutilizan) para quien guarda. */
  async save(userId: string, id: string, { startDate }: SaveSharedTraining): Promise<Training> {
    const doc = await this.visible(userId, id);
    if ((await this.trainings.countDocuments({ userId })) >= MAX_OWNED) {
      throw new BadRequestException(`Ya tienes ${MAX_OWNED} entrenamientos: borra alguno antes de guardar otro`);
    }
    const ids = [...new Set(doc.routines.flatMap((r) => r.slots.map((s) => s.exerciseId)))].filter((e) => isValidObjectId(e));
    const found = await this.exercises.find({ _id: { $in: ids } });
    const mapped = new Map<string, string>();
    for (const e of found) {
      mapped.set(String(e.id), e.ownerId === null ? String(e.id) : (await this.exercisesService.findOrCreate(userId, { name: e.name, category: e.category as ExerciseCategory })).id);
    }
    const routines: CreateRoutine[] = doc.routines.map((r) => ({
      name: r.name,
      restSeconds: r.restSeconds,
      slots: r.slots.flatMap((s) => {
        const exerciseId = mapped.get(s.exerciseId);
        if (!exerciseId) return [];
        return [{ exerciseId, sets: s.sets.map((set) => ({ reps: set.reps })), technique: (s.technique as Technique | undefined) ?? legacyTechnique(s), restSeconds: s.restSeconds, notes: s.notes }];
      }),
    }));
    return this.trainingsService.createWithRoutines(userId, { name: doc.name, startDate, durationWeeks: doc.durationWeeks }, routines);
  }
}
