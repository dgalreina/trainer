import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";

@Schema({ _id: false })
export class PlannedSetDoc {
  @Prop({ type: Number })
  reps?: number;

  @Prop({ type: Number })
  weightKg?: number;
}
const PlannedSetSchema = SchemaFactory.createForClass(PlannedSetDoc);

@Schema({ _id: false })
export class RoutineSlotDoc {
  @Prop({ type: String, required: true })
  exerciseId!: string;

  // Una entrada por serie, en orden.
  @Prop({ type: [PlannedSetSchema], default: [] })
  sets!: PlannedSetDoc[];

  // Técnica especial: "ss" | "rp" | "desc"; sin valor = serie normal.
  @Prop({ type: String, enum: ["ss", "rp", "desc"] })
  technique?: string;

  // Descanso propio de este ejercicio; sin valor, el de la rutina.
  @Prop({ type: Number })
  restSeconds?: number;

  // Formato antiguo (solo se lee, ya no se escribe): se traduce a `technique`.
  @Prop({ type: Boolean })
  linkedToNext?: boolean;

  @Prop({ type: Boolean })
  restPause?: boolean;

  @Prop({ type: String })
  notes?: string;
}
const RoutineSlotSchema = SchemaFactory.createForClass(RoutineSlotDoc);

// Con `_id` propio: las sesiones registradas apuntan a la rutina por ese id.
@Schema()
export class TrainingRoutineDoc {
  // Puede estar vacío: «Día 1», «Día 2»… lo pone la app según la posición.
  @Prop({ type: String, default: "", trim: true })
  name!: string;

  // Descanso entre series de esta rutina, en segundos (0 = sin temporizador). Sin valor por
  // defecto: las rutinas anteriores a este campo heredan el descanso de su entrenamiento.
  @Prop({ type: Number })
  restSeconds?: number;

  // El orden de la lista es el orden de ejecución.
  @Prop({ type: [RoutineSlotSchema], default: [] })
  slots!: RoutineSlotDoc[];
}
const TrainingRoutineSchema = SchemaFactory.createForClass(TrainingRoutineDoc);

@Schema({ timestamps: true, collection: "trainings" })
export class TrainingDoc {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, trim: true })
  name!: string;

  // Día de calendario "AAAA-MM-DD", sin hora: no depende del huso horario.
  @Prop({ type: String, required: true })
  startDate!: string;

  // Cuántos CICLOS dura (cada ciclo es una vuelta por todas las rutinas; el nombre del campo es antiguo).
  @Prop({ type: Number, required: true })
  durationWeeks!: number;

  // Ciclo en que va; sube al pulsar «Nuevo ciclo». Los entrenamientos antiguos no lo tienen: valen 1.
  @Prop({ type: Number })
  cycle?: number;

  // Heredado: el descanso era del entrenamiento y ahora es de cada rutina. Solo se lee, para
  // las rutinas que aún no tienen el suyo.
  @Prop({ type: Number })
  restSeconds?: number;

  @Prop({ type: [TrainingRoutineSchema], default: [] })
  routines!: TrainingRoutineDoc[];

  // Compartido con los amigos (ven las rutinas sin pesos y pueden guardar una copia).
  @Prop({ type: Boolean, default: false })
  shared!: boolean;

  // Cuándo se compartió por última vez: para el aviso de «novedades» de los amigos.
  @Prop({ type: Date })
  sharedAt?: Date;
}

export type TrainingDocument = HydratedDocument<TrainingDoc>;
export const TrainingSchema = SchemaFactory.createForClass(TrainingDoc);
// Para buscar lo que comparten los amigos y contar las novedades (se hace en cada resumen de Amigos).
TrainingSchema.index({ userId: 1, shared: 1, sharedAt: -1 });
