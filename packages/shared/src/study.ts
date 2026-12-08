import { z } from "zod";

/** «Estudio»: las fotos con las que se sigue el cambio del cuerpo. Son datos de salud: solo las ve su dueño. */

/** Las posturas, en el orden en que salen en la pantalla. */
export const STUDY_POSES = ["espalda_manos", "espalda_jarra", "frente", "izquierdo", "derecho"] as const;
export type StudyPose = (typeof STUDY_POSES)[number];

/** Fotos del cuerpo: solo de personas adultas. */
export const STUDY_MIN_AGE = 18;
/** Tope por persona, entre todas las posturas. */
export const STUDY_MAX_PHOTOS = 600;
/** Lado más largo que admite el servidor (px). */
export const STUDY_MAX_SIDE = 1600;

export const uploadStudyPhotoSchema = z.object({
  pose: z.enum(STUDY_POSES),
  /** El día de la foto, "AAAA-MM-DD" (puede ser una foto antigua). */
  day: z.iso.date(),
  /** JPEG en base64, ya reducido y sin metadatos. */
  image: z.string().min(1).max(420_000),
});
export type UploadStudyPhoto = z.infer<typeof uploadStudyPhotoSchema>;

export interface StudyPhoto {
  id: string;
  pose: StudyPose;
  day: string;
  /** Enlace firmado que caduca. */
  url: string;
  width: number;
  height: number;
  /** La pesada más cercana a ese día (una semana como mucho), si la hay. */
  weightKg: number | null;
}

/** Si se pueden subir fotos: hace falta tener la fecha de nacimiento en la ficha y ser mayor de edad. */
export type StudyEligibility = "ok" | "no_birthdate" | "underage";

export interface StudyOverview {
  /** Ha aceptado que se guarden sus fotos. */
  consented: boolean;
  eligibility: StudyEligibility;
  /** De la más antigua a la más reciente. */
  photos: StudyPhoto[];
}
