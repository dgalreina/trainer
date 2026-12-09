import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { STUDY_POSES, type StudyCrop, type StudyPose, type StudyZoneNote } from "@trainer/shared";
import type { HydratedDocument } from "mongoose";

/** Una foto del «Estudio». La imagen vive en el bucket privado; aquí solo dónde está y de cuándo es. */
@Schema({ timestamps: true, collection: "study_photos" })
export class StudyPhotoDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, enum: STUDY_POSES, required: true })
  pose!: StudyPose;

  /** "AAAA-MM-DD". */
  @Prop({ type: String, required: true })
  day!: string;

  /** Clave en el bucket, sin el id de la cuenta. */
  @Prop({ type: String, required: true })
  key!: string;

  @Prop({ type: Number, required: true })
  width!: number;

  @Prop({ type: Number, required: true })
  height!: number;

  /** El encuadre elegido (validado por el contrato antes de llegar aquí). */
  @Prop({ type: Object })
  crop?: StudyCrop;
}

export type StudyPhotoDocument = HydratedDocument<StudyPhotoDoc>;
export const StudyPhotoSchema = SchemaFactory.createForClass(StudyPhotoDoc);
StudyPhotoSchema.index({ userId: 1, day: 1 });

/** Cuándo aceptó que se guarden sus fotos (consentimiento explícito). */
@Schema({ collection: "study_consents" })
export class StudyConsentDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: Date, required: true })
  acceptedAt!: Date;

  /** Versión del texto aceptado (`STUDY_CONSENT_VERSION`); sin ella, la 1. */
  @Prop({ type: Number, default: 1 })
  version?: number;
}

export const StudyConsentSchema = SchemaFactory.createForClass(StudyConsentDoc);

/**
 * El análisis del entrenador de dos fotos de una persona. Una por pareja de fotos. No lleva ninguna imagen: solo el texto
 * y a qué fotos se refiere; se borra con cualquiera de las dos.
 */
@Schema({ timestamps: true, collection: "study_comparisons" })
export class StudyComparisonDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  beforeId!: string;

  @Prop({ type: String, required: true })
  afterId!: string;

  @Prop({ type: String, enum: ["running", "done", "error"], required: true })
  status!: "running" | "done" | "error";

  @Prop({ type: String })
  summary?: string;

  @Prop({ type: Array })
  zones?: StudyZoneNote[];

  @Prop({ type: String })
  caveat?: string;

  /** Cuántos análisis se han pedido hoy para esta pareja (día UTC en `runsDay`). */
  @Prop({ type: Number, default: 0 })
  runs!: number;

  @Prop({ type: String, default: "" })
  runsDay!: string;

  /** Marca de la ejecución en curso: solo quien la reservó puede guardar el resultado (un análisis caducado no pisa al nuevo). */
  @Prop({ type: String })
  runToken?: string;

  /** El análisis falló porque el entrenador no está disponible (sin saldo en Anthropic), no por culpa de las fotos. */
  @Prop({ type: Boolean })
  unavailable?: boolean;

  createdAt!: Date;

  updatedAt!: Date;
}

export type StudyComparisonDocument = HydratedDocument<StudyComparisonDoc>;
export const StudyComparisonSchema = SchemaFactory.createForClass(StudyComparisonDoc);
StudyComparisonSchema.index({ userId: 1, beforeId: 1, afterId: 1 }, { unique: true });
