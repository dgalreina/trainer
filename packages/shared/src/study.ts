import { ageFromBirthDate } from "./profile";
import { z } from "zod";

/** «Estudio»: las fotos con las que se sigue el cambio del cuerpo. Son datos de salud: solo las ve su dueño. */

/** Las posturas, en el orden en que salen en la pantalla. */
export const STUDY_POSES = ["espalda_manos", "espalda_jarra", "frente", "izquierdo", "derecho"] as const;
export type StudyPose = (typeof STUDY_POSES)[number];

/** Fotos del cuerpo: solo de personas adultas. */
export const STUDY_MIN_AGE = 18;

/** Si a esta persona se le puede hablar de fotos del Estudio. Sin fecha de nacimiento, el propio Estudio la pide. */
export const mayUseStudy = (birthDate: string | null | undefined, today: string): boolean =>
  !birthDate || ageFromBirthDate(birthDate, today) >= STUDY_MIN_AGE;
/**
 * Versión del texto del consentimiento. Quien aceptó una anterior vuelve a ver el texto y tiene que aceptar de nuevo
 * (la 2 añadió que, con IA, el entrenador puede mirar dos fotos para compararlas).
 */
export const STUDY_CONSENT_VERSION = 2;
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

/** Cambiar el encuadre y/o el día de una foto (al menos una cosa). */
export const updateStudyPhotoSchema = z
  .object({ crop: studyCropSchema.optional(), day: z.iso.date().optional() })
  .refine((v) => v.crop !== undefined || v.day !== undefined, { message: "Nada que cambiar" });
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

/** Las zonas que el entrenador puede nombrar al comparar dos fotos. */
export const STUDY_ZONES = ["hombros", "brazos", "pecho", "espalda", "abdomen", "cintura", "gluteos", "piernas"] as const;
export type StudyZone = (typeof STUDY_ZONES)[number];
export const STUDY_ZONE_LABELS: Record<StudyZone, string> = {
  hombros: "Hombros",
  brazos: "Brazos",
  pecho: "Pecho",
  espalda: "Espalda",
  abdomen: "Abdomen",
  cintura: "Cintura",
  gluteos: "Glúteos",
  piernas: "Piernas",
};

/** Qué se aprecia en una zona entre la foto antigua y la reciente. `unclear` = no se puede juzgar con estas fotos. */
export const STUDY_CHANGES = ["more", "slightly_more", "same", "slightly_less", "less", "unclear"] as const;
export type StudyChange = (typeof STUDY_CHANGES)[number];

/** Cuántas veces al día se puede volver a analizar la misma pareja de fotos. */
export const STUDY_COMPARE_MAX_RUNS_PER_DAY = 3;

const factNumber = z.number().min(0).max(2000).nullable();

/** Lo que la app ya enseña bajo las fotos (calculado por el código): el entrenador lo recibe como dato, no lo inventa. */
export const studyFactsSchema = z.object({
  /** [foto antigua, foto reciente]. */
  weightKg: z.tuple([factNumber, factNumber]),
  lifts: z
    .array(z.object({ name: z.string().trim().min(1).max(80), unit: z.enum(["kg", "reps"]), values: z.tuple([factNumber, factNumber]) }))
    .max(4),
});
export type StudyFacts = z.infer<typeof studyFactsSchema>;

export const compareStudySchema = z.object({
  /** La foto más antigua de las dos y la más reciente. */
  beforeId: z.string().min(1).max(40),
  afterId: z.string().min(1).max(40),
  facts: studyFactsSchema,
  /** «Volver a analizar»: con un tope diario. */
  again: z.boolean().optional(),
});
export type CompareStudy = z.infer<typeof compareStudySchema>;

export interface StudyZoneNote {
  zone: StudyZone;
  change: StudyChange;
  /** Una frase corta, sin cifras inventadas. */
  note: string;
}

/** El análisis del entrenador de dos fotos de la misma postura. */
export interface StudyComparison {
  id: string;
  beforeId: string;
  afterId: string;
  status: "running" | "done" | "error";
  /** Con `error`: el entrenador no está disponible ahora mismo (no es un fallo de las fotos). */
  unavailable?: boolean;
  summary?: string;
  zones?: StudyZoneNote[];
  /** Avisos sobre la luz, la postura o el encuadre que pueden hacer parecer cambios que no lo son. */
  caveat?: string;
  createdAt: string;
  /** Cuántas veces más se puede volver a analizar hoy. */
  runsLeft: number;
}
