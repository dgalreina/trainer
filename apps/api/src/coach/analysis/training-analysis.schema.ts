import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";

/**
 * El análisis de un entrenamiento que el usuario pide con un botón (solo texto). Hay uno por entrenamiento; se borra con
 * él y con la cuenta.
 */
@Schema({ timestamps: true, collection: "training_analyses" })
export class TrainingAnalysisDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  trainingId!: string;

  @Prop({ type: String, enum: ["running", "done", "error"], default: "running" })
  status!: "running" | "done" | "error";

  /** El último análisis que salió bien (se conserva mientras se pide otro). */
  @Prop({ type: String, default: "" })
  text!: string;

  /** Huella de las rutinas analizadas: si cambia, el análisis es de una versión anterior. */
  @Prop({ type: String, default: "" })
  hash!: string;

  /** La petición en marcha: solo ella puede escribir el resultado. */
  @Prop({ type: String, default: "" })
  runToken!: string;

  /** El fallo fue del servicio de IA (sin crédito), no del entrenamiento. */
  @Prop({ type: Boolean, default: false })
  unavailable!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export type TrainingAnalysisDocument = HydratedDocument<TrainingAnalysisDoc>;
export const TrainingAnalysisSchema = SchemaFactory.createForClass(TrainingAnalysisDoc);
TrainingAnalysisSchema.index({ userId: 1, trainingId: 1 }, { unique: true });
