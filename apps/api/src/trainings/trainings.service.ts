import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  DEFAULT_REST_SECONDS,
  legacyTechnique,
  type CreateRoutine,
  type CreateTraining,
  type Routine,
  type Technique,
  type Training,
  type UpdateRoutine,
  type UpdateTraining,
} from "@trainer/shared";
import { isValidObjectId, type Model, type Types } from "mongoose";
import { TrainingAnalysisDoc } from "../coach/analysis/training-analysis.schema.js";
import { ExercisesService } from "../exercises/exercises.service.js";
import { SettingsService } from "../settings/settings.service.js";
import { type TrainingRoutineDoc, TrainingDoc, type TrainingDocument } from "./training.schema.js";

type RoutineDocument = TrainingDocument["routines"][number];

// Antes el descanso era del entrenamiento: las rutinas que no lo tienen guardado lo heredan.
function toRoutine(doc: RoutineDocument & { id?: string }, legacyRestSeconds?: number): Routine {
  return {
    id: String(doc.id),
    name: doc.name,
    restSeconds: doc.restSeconds ?? legacyRestSeconds ?? DEFAULT_REST_SECONDS,
    slots: doc.slots.map((s) => ({
      exerciseId: s.exerciseId,
      sets: s.sets.map((set) => ({ reps: set.reps, weightKg: set.weightKg })),
      technique: (s.technique as Technique | undefined) ?? legacyTechnique(s),
      restSeconds: s.restSeconds,
      notes: s.notes,
    })),
  };
}

function toTraining(doc: TrainingDocument): Training {
  return {
    id: doc.id,
    userId: doc.userId,
    name: doc.name,
    startDate: doc.startDate,
    durationWeeks: doc.durationWeeks,
    cycle: doc.cycle ?? 1,
    routines: doc.routines.map((r) => toRoutine(r, doc.restSeconds)),
    shared: doc.shared ?? false,
  };
}

@Injectable()
export class TrainingsService {
  constructor(
    @InjectModel(TrainingDoc.name) private readonly model: Model<TrainingDoc>,
    private readonly exercises: ExercisesService,
    private readonly settings: SettingsService,
    @InjectModel(TrainingAnalysisDoc.name) private readonly analyses: Model<TrainingAnalysisDoc>,
  ) {}

  /** Los más recientes primero. */
  async list(userId: string): Promise<Training[]> {
    const docs = await this.model.find({ userId }).sort({ startDate: -1 });
    return docs.map(toTraining);
  }

  async get(userId: string, id: string): Promise<Training> {
    return toTraining(await this.findOwn(userId, id));
  }

  async create(userId: string, dto: CreateTraining): Promise<Training> {
    return toTraining(await this.model.create({ userId, ...dto }));
  }

  /** Crea un entrenamiento ya con sus rutinas (lo usan las plantillas). Los ejercicios deben existir y ser visibles. */
  async createWithRoutines(userId: string, dto: CreateTraining, routines: CreateRoutine[]): Promise<Training> {
    await this.exercises.assertVisible(userId, routines.flatMap((r) => (r.slots ?? []).map((s) => s.exerciseId)));
    const doc = await this.model.create({
      userId,
      ...dto,
      routines: routines.map((r) => ({
        name: r.name ?? "",
        slots: r.slots ?? [],
        restSeconds: r.restSeconds ?? DEFAULT_REST_SECONDS,
      })),
    });
    return toTraining(doc);
  }

  async update(userId: string, id: string, dto: UpdateTraining): Promise<Training> {
    const doc = await this.findOwn(userId, id);
    if (dto.name !== undefined) doc.name = dto.name;
    if (dto.startDate !== undefined) doc.startDate = dto.startDate;
    if (dto.durationWeeks !== undefined) doc.durationWeeks = dto.durationWeeks;
    if (dto.cycle !== undefined) doc.cycle = dto.cycle;
    if (dto.shared !== undefined && dto.shared !== doc.shared) {
      doc.shared = dto.shared;
      // Volver a compartirlo cuenta como novedad para los amigos.
      if (dto.shared) doc.sharedAt = new Date();
    }
    return toTraining(await doc.save());
  }

  // Borrarlo no toca las sesiones ya registradas; si estaba activo, se desactiva.
  async remove(userId: string, id: string): Promise<void> {
    const doc = await this.findOwn(userId, id);
    await doc.deleteOne();
    await this.analyses.deleteMany({ userId, trainingId: id });
    await this.settings.clearActiveTraining(userId, id);
  }

  async addRoutine(userId: string, id: string, dto: CreateRoutine): Promise<Training> {
    const doc = await this.findOwn(userId, id);
    const slots = dto.slots ?? [];
    await this.exercises.assertVisible(userId, slots.map((s) => s.exerciseId));
    doc.routines.push({
      name: dto.name,
      slots,
      restSeconds: dto.restSeconds ?? DEFAULT_REST_SECONDS,
    } as RoutineDocument);
    return toTraining(await doc.save());
  }

  async updateRoutine(
    userId: string,
    id: string,
    routineId: string,
    dto: UpdateRoutine,
  ): Promise<Training> {
    const doc = await this.findOwn(userId, id);
    const routine = this.findRoutine(doc, routineId);
    if (dto.slots) {
      await this.exercises.assertVisible(userId, dto.slots.map((s) => s.exerciseId));
      routine.set("slots", dto.slots);
    }
    if (dto.name !== undefined) routine.name = dto.name;
    if (dto.restSeconds !== undefined) routine.restSeconds = dto.restSeconds;
    return toTraining(await doc.save());
  }

  async removeRoutine(userId: string, id: string, routineId: string): Promise<Training> {
    const doc = await this.findOwn(userId, id);
    this.findRoutine(doc, routineId).deleteOne();
    return toTraining(await doc.save());
  }

  // Los de otros usuarios se tratan como inexistentes: no revelar que existen.
  private async findOwn(userId: string, id: string): Promise<TrainingDocument> {
    const doc = isValidObjectId(id) ? await this.model.findOne({ _id: id, userId }) : null;
    if (!doc) throw new NotFoundException("Entrenamiento no encontrado");
    return doc;
  }

  private findRoutine(doc: TrainingDocument, routineId: string) {
    // Mongoose da a esta lista el método `.id()` de los subdocumentos; el tipo solo declara el array.
    const routines = doc.routines as unknown as Types.DocumentArray<TrainingRoutineDoc>;
    const routine = isValidObjectId(routineId) ? routines.id(routineId) : null;
    if (!routine) throw new NotFoundException("Rutina no encontrada");
    return routine;
  }
}
