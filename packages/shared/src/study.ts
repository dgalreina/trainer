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

/** Proporción del encuadre (ancho / alto): alta y estrecha, apurando hasta los codos para que la persona se vea grande. */
export const STUDY_FRAME_RATIO = 9 / 20;

/**
 * Qué se ve dentro del marco, en partes de la foto (0 = su borde izquierdo o superior, 1 = el contrario). El marco puede
 * salirse de la foto (fotos que no muestran las piernas, por ejemplo): esa parte queda en blanco.
 */
export const studyCropSchema = z
  .object({
    x: z.number().min(-10).max(1),
    y: z.number().min(-10).max(1),
    width: z.number().min(0.05).max(10),
    height: z.number().min(0.05).max(10),
  })
  .refine((c) => c.x + c.width > 0 && c.y + c.height > 0 && c.x < 1 && c.y < 1, { message: "El encuadre no enseña la foto" });
export type StudyCrop = z.infer<typeof studyCropSchema>;

export const updateStudyPhotoSchema = z.object({ crop: studyCropSchema });
export type UpdateStudyPhoto = z.infer<typeof updateStudyPhotoSchema>;

export const uploadStudyPhotoSchema = z.object({
  pose: z.enum(STUDY_POSES),
  /** El día de la foto, "AAAA-MM-DD" (puede ser una foto antigua). */
  day: z.iso.date(),
  /** JPEG en base64, ya reducido y sin metadatos. */
  image: z.string().min(1).max(420_000),
  crop: studyCropSchema.optional(),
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
  /** Null mientras no se haya encuadrado: se enseña el centro. */
  crop: StudyCrop | null;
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
