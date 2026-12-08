import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { STUDY_POSES, type StudyCrop, type StudyPose } from "@trainer/shared";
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
}

export const StudyConsentSchema = SchemaFactory.createForClass(StudyConsentDoc);
