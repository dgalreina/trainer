import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { TrainingChart } from "@trainer/shared";
import { Schema as MongooseSchema, type HydratedDocument } from "mongoose";

/**
 * Un mensaje de la conversación con el entrenador (del usuario o de la IA). Son datos de salud: solo los ve su dueño,
 * se pueden borrar desde la app y se recortan a los últimos `COACH_MAX_STORED_MESSAGES`.
 */
@Schema({ collection: "coach_messages" })
export class CoachMessageDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, enum: ["user", "assistant"], required: true })
  role!: "user" | "assistant";

  @Prop({ type: String, required: true })
  content!: string;

  /** La respuesta se apoyó en datos consultados con herramientas (esas consultas no se guardan, solo este aviso). */
  @Prop({ type: Boolean, default: false })
  usedTools?: boolean;

  /** La propuesta de entrenamiento que acompaña a esta respuesta (la tarjeta del chat). */
  @Prop({ type: String, default: null })
  proposalId?: string | null;

  /** La gráfica de radar de un análisis de entrenamientos (cifras ya calculadas). */
  @Prop({ type: MongooseSchema.Types.Mixed })
  chart?: TrainingChart;

  /** Lo que apuntó al contestar («peso 78,4 kg del 2026-12-05»): se le recuerda en los mensajes siguientes. */
  @Prop({ type: [String], default: [] })
  actions?: string[];

  /** La foto que mandó el usuario con este mensaje (clave en el bucket privado; se conserva 30 días). */
  @Prop({ type: String })
  imageKey?: string;

  /** Con este mensaje mandó un PDF. */
  @Prop({ type: Boolean })
  pdf?: boolean;

  /** Dónde está guardado ese PDF (bucket privado, 30 días), para volver a enseñárselo a la IA en los mensajes siguientes. */
  @Prop({ type: String })
  pdfKey?: string;

  /** Respuestas cortas que el propio entrenador propone al usuario tras este mensaje. */
  @Prop({ type: [String], default: [] })
  replies?: string[];

  /** Un aviso de la app que abre la conversación (la presentación): Claude lo lee, el usuario no lo ve. */
  @Prop({ type: Boolean, default: false })
  hidden?: boolean;

  // Se pone a mano (no con `timestamps`): el mensaje del usuario y la respuesta se guardan a la vez y deben quedar en orden.
  @Prop({ type: Date, required: true })
  createdAt!: Date;
}

export type CoachMessageDocument = HydratedDocument<CoachMessageDoc>;
export const CoachMessageSchema = SchemaFactory.createForClass(CoachMessageDoc);

// Siempre se consulta «mi conversación, por orden».
CoachMessageSchema.index({ userId: 1, createdAt: -1 });
