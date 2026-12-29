import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { CoachJobStatus, TrainingChart } from "@trainer/shared";
import { Schema as MongooseSchema, type HydratedDocument } from "mongoose";

/**
 * Un mensaje al entrenador que se está trabajando en segundo plano. La app pregunta por él hasta que acaba. Dura un día
 * (índice TTL): la respuesta de verdad queda en `coach_messages`.
 */
@Schema({ timestamps: true, collection: "coach_jobs" })
export class CoachJobDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  /** Es la presentación del entrenador. */
  @Prop({ type: Boolean, default: false })
  welcome?: boolean;

  @Prop({ type: String, enum: ["running", "done", "error"], default: "running" })
  status!: CoachJobStatus;

  @Prop({ type: String, default: null })
  reply!: string | null;

  @Prop({ type: String, default: null })
  proposalId!: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  chart?: TrainingChart | null;

  /** Respuestas cortas que propone el entrenador. */
  @Prop({ type: [String], default: [] })
  replies?: string[];

  /** Se guardó peso o pasos mientras contestaba. */
  @Prop({ type: Boolean, default: false })
  changed?: boolean;

  /** Mientras está en marcha: lo que lleva escrito y qué está consultando. Se borra al terminar. */
  @Prop({ type: String, default: null })
  partial!: string | null;

  @Prop({ type: String, default: null })
  activity!: string | null;

  @Prop({ type: String, default: null })
  errorMessage!: string | null;

  @Prop({ type: String, default: null })
  errorCode!: string | null;

  createdAt!: Date;
}

export type CoachJobDocument = HydratedDocument<CoachJobDoc>;
export const CoachJobSchema = SchemaFactory.createForClass(CoachJobDoc);
CoachJobSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
// Un solo mensaje en marcha por usuario, garantizado por la base de datos (dos envíos a la vez no pasan los dos).
CoachJobSchema.index({ userId: 1 }, { name: "one_running_per_user", unique: true, partialFilterExpression: { status: "running" } });
