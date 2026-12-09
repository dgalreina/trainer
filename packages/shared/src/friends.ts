import { z } from "zod";

/** Con menos letras no se busca: así no se puede ir recorriendo quién hay. */
export const USERNAME_SEARCH_MIN = 3;
export const USERNAME_MAX = 20;

/**
 * El nombre de usuario: lo único que otros ven de ti. Se muestra como lo escribes («Diego_G»), pero para ser único
 * y para buscar cuenta en minúsculas: «diego_g» y «Diego_G» son el mismo nombre.
 */
export const usernameSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_.]{3,20}$/, "De 3 a 20 caracteres: letras sin tildes, números, punto o guion bajo");

export const setUsernameSchema = z.object({ username: usernameSchema });
export type SetUsername = z.infer<typeof setUsernameSchema>;

export const friendTargetSchema = z.object({ id: z.string().min(1).max(40) });
export type FriendTarget = z.infer<typeof friendTargetSchema>;

/** Otra persona: un id propio de esta función (no el de la cuenta) y su nombre de usuario. Nada más. */
export interface FriendUser {
  id: string;
  username: string;
  /** Su foto de perfil, ya aprobada: solo la ven sus amigos (en búsquedas y «cerca» no viene). Enlace que caduca. */
  photoUrl?: string | null;
  /** La cuenta oficial de la app: amiga de todos, no se puede eliminar ni bloquear (sí silenciar). */
  official?: boolean;
}

/** Silenciar (o volver a oír) los avisos de una conversación. */
export const setMutedSchema = z.object({ muted: z.boolean() });
export type SetMuted = z.infer<typeof setMutedSchema>;

/** Un mensaje de la cuenta oficial a todos. */
export const broadcastMessageSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  clientId: z.string().min(8).max(40),
});
export type BroadcastMessage = z.infer<typeof broadcastMessageSchema>;

/** Lo último que se dijeron: un trozo del texto, de quién fue y cuándo. */
export interface FriendLastMessage {
  text: string;
  mine: boolean;
  createdAt: string;
}

/** Un amigo en la lista, con cuántos mensajes suyos no se han leído y el último mensaje de la conversación. */
export interface FriendEntry extends FriendUser {
  unread: number;
  last: FriendLastMessage | null;
  /** Sus avisos están silenciados. */
  muted?: boolean;
}

export interface FriendsOverview {
  /** Null: aún no se ha puesto nombre y nadie puede encontrarle. */
  username: string | null;
  friends: FriendEntry[];
  /** Solicitudes que le han llegado. */
  incoming: FriendUser[];
  /** Las que ha enviado y no le han contestado. */
  outgoing: FriendUser[];
  blocked: FriendUser[];
  /** Qué dicen los avisos de mensajes nuevos en tu móvil (ver `PushContentMode`). */
  pushContent?: "full" | "name" | "none";
  /** Si envías y ves las confirmaciones de lectura (los dos ticks de color). Encendido por defecto. */
  readReceipts?: boolean;
  /** Entrenamientos y dietas que los amigos han compartido desde la última vez que se miró la pestaña (para el punto de aviso). */
  newShared?: number;
}

/** Personas cerca: solo se ve quien ha activado su ubicación, dentro de este radio. */
// TEMPORAL (2026-12-06): 3000 km para poder probarlo con poca gente; la idea es 5.
export const NEARBY_RADIUS_KM = 3000;
/** La cercanía se enseña por tramos («menos de 2 km»), nunca en metros: con la distancia exacta se puede localizar a alguien. */
export const NEARBY_BUCKETS_KM = [1, 2, 5, 25, 100, 500, 3000] as const;
/** Quien lleva más de esto sin abrir la app deja de salir (y su posición se borra). */
export const NEARBY_EXPIRE_DAYS = 7;

export const setLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type SetLocation = z.infer<typeof setLocationSchema>;

/** Un entrenamiento compartido por un amigo, en la lista. */
export interface SharedTrainingSummary {
  id: string;
  owner: FriendUser;
  name: string;
  durationWeeks: number;
  routines: number;
  exercises: number;
  /** Compartido después de la última vez que se miró la pestaña. */
  isNew: boolean;
}

/** Un entrenamiento compartido, entero y sin pesos (los ejercicios van por nombre). */
export interface SharedTrainingView {
  id: string;
  owner: FriendUser;
  name: string;
  durationWeeks: number;
  routines: {
    name: string;
    restSeconds?: number;
    slots: {
      exercise: { name: string; category: string };
      /** Solo repeticiones (sin peso); ausentes = sin anotar. */
      sets: { reps?: number }[];
      technique?: "ss" | "rp" | "desc";
      restSeconds?: number;
      notes?: string;
    }[];
  }[];
}

// ---------------------------------------------------------------------------------------------
// Rankings entre amigos (opt-in): fuerza en los básicos y constancia.

/**
 * Los básicos del ranking de fuerza: el ejercicio del catálogo base que cuenta (solo la versión principal con barra, no
 * las variantes) y un tope razonable: una serie por encima se ignora (un error al teclear no manda a nadie al primer puesto).
 */
export const RANKING_LIFTS = [
  { key: "banca", label: "Press de banca", exercise: "Press de banca con barra", maxKg: 400 },
  { key: "sentadilla", label: "Sentadilla", exercise: "Sentadilla con barra", maxKg: 600 },
  { key: "muerto", label: "Peso muerto", exercise: "Peso muerto", maxKg: 600 },
  { key: "militar", label: "Press militar", exercise: "Press militar con barra", maxKg: 250 },
] as const;
export type RankingLiftKey = (typeof RANKING_LIFTS)[number]["key"];

/** Fuerza: «siempre» (la mejor serie de toda la vida) o «últimos 3 meses». */
export const RANKING_PERIODS = ["all", "90d"] as const;
export type RankingPeriod = (typeof RANKING_PERIODS)[number];
/** Constancia: entrenos en los últimos días. */
export const CONSISTENCY_DAYS = 30;

export const rankingsQuerySchema = z.object({ period: z.enum(RANKING_PERIODS).optional() });
export const setRankingsSchema = z.object({ enabled: z.boolean() });
export type SetRankings = z.infer<typeof setRankingsSchema>;

/** Una fila del ranking: la persona y su cifra (kg de la mejor serie, o días entrenados). */
export interface RankingEntry {
  user: FriendUser;
  mine: boolean;
  value: number;
}

export interface RankingsView {
  /** Si has activado aparecer en los rankings (sin ello no ves los de nadie). */
  enabled: boolean;
  /** Cuántos amigos participan (aparte de ti). */
  friends: number;
  lifts: { key: RankingLiftKey; label: string; entries: RankingEntry[] }[];
  /** Días con entreno en los últimos `CONSISTENCY_DAYS`. */
  consistency: RankingEntry[];
}

/** Los ticks de un chat: hasta cuándo ha recibido y leído mis mensajes la otra persona (`readAt` es null si alguno apagó las confirmaciones). */
export interface FriendReceipts {
  deliveredAt: string | null;
  readAt: string | null;
  /** Ids de mis fotos de un solo vistazo que la otra persona ya ha abierto (para enseñar «Abierta»). */
  opened?: string[];
}

/** Abrir una foto de un solo vistazo: el enlace dura un par de minutos y la foto se borra poco después. */
export interface OpenedOnce {
  url: string;
  width: number;
  height: number;
}
export const setReceiptsSchema = z.object({ enabled: z.boolean() });
export type SetReceipts = z.infer<typeof setReceiptsSchema>;

/** Una dieta compartida por un amigo, en la lista: se elige por sus calorías. */
export interface SharedDietSummary {
  id: string;
  owner: FriendUser;
  name: string;
  /** Totales de un día de la dieta, calculados con los alimentos (no son un objetivo de nadie). */
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  meals: number;
  isNew: boolean;
}

/** Una dieta compartida, entera: comidas con sus alimentos, los gramos y lo que aporta cada cosa. */
export interface SharedDietView {
  id: string;
  owner: FriendUser;
  name: string;
  goal: string;
  totals: { kcal: number; protein: number; carbs: number; fat: number };
  meals: {
    name: string;
    time: string;
    kcal: number;
    items: { name: string; grams: number; kcal: number }[];
  }[];
}

/** Guardar uno como propio: desde qué día de calendario empieza. */
export const saveSharedTrainingSchema = z.object({ startDate: z.iso.date() });
export type SaveSharedTraining = z.infer<typeof saveSharedTrainingSchema>;

/** Por qué se denuncia un mensaje. */
export const REPORT_REASONS = ["spam", "acoso", "inapropiado", "otro"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  spam: "Spam o publicidad",
  acoso: "Acoso o amenazas",
  inapropiado: "Contenido inapropiado",
  otro: "Otro motivo",
};
export const reportMessageSchema = z.object({ reason: z.enum(REPORT_REASONS) });
export type ReportMessage = z.infer<typeof reportMessageSchema>;

export const REPORT_STATUSES = ["open", "done", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const reportStatusSchema = z.object({ status: z.enum(REPORT_STATUSES) });
export type ReportStatusUpdate = z.infer<typeof reportStatusSchema>;

/** Una denuncia, para el administrador: quién, a quién, por qué, el mensaje y lo que se dijo justo antes. */
export interface AdminReport {
  id: string;
  reporter: string;
  reported: string;
  /** La cuenta denunciada (para poder suspenderla desde la denuncia). */
  reportedUserId: string;
  reason: ReportReason;
  /** El mensaje denunciado (su texto, o el pie de la foto). */
  text: string;
  /** Si el mensaje es una foto: copia guardada para revisarla (enlace que caduca). */
  imageUrl?: string | null;
  /** Hasta cuatro mensajes anteriores de la conversación, para entender el contexto. */
  context: { who: "reporter" | "reported"; text: string }[];
  createdAt: string;
  status: ReportStatus;
}

/** Foto de perfil: reducida en el móvil antes de enviarla; el servidor comprueba que es un JPEG y su tamaño. */
export const PHOTO_MAX_BYTES = 300_000;
export const uploadPhotoSchema = z.object({
  /** El JPEG en base64 (sin el prefijo `data:`). */
  image: z.string().min(100).max(Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 16),
});
export type UploadPhoto = z.infer<typeof uploadPhotoSchema>;

/** Mi foto: la aprobada (la que ven mis amigos), la que espera revisión y si la última fue rechazada. */
export interface MyPhoto {
  approvedUrl: string | null;
  pendingUrl: string | null;
  rejected: boolean;
}

/** La decisión del administrador sobre una foto: lleva la clave de la foto que vio, para no aprobar otra que se subió después. */
export const photoDecisionSchema = z.object({ key: z.string().min(1).max(100) });
export type PhotoDecision = z.infer<typeof photoDecisionSchema>;

/** Una foto esperando que el administrador la valide. Solo el nombre de usuario: nada más de la persona. */
export interface PendingPhoto {
  id: string;
  /** Identifica esta foto concreta (si la persona sube otra, cambia). */
  key: string;
  username: string;
  url: string;
  uploadedAt: string;
}

/** Una persona cerca: su nombre, el tramo de distancia y cuándo abrió la app por última vez. */
export interface NearbyPerson extends FriendUser {
  relation: FriendRelation;
  /** Tramo en km: «menos de N km». */
  withinKm: number;
  lastActive: string;
}

export interface NearbyOverview {
  /** Si has activado tu ubicación (y por tanto ves a los demás y ellos te ven). */
  enabled: boolean;
  people: NearbyPerson[];
}

export type FriendRelation = "none" | "friend" | "incoming" | "outgoing" | "blocked";

export const MAX_FRIEND_MESSAGE = 1000;

export const sendFriendMessageSchema = z.object({
  text: z.string().trim().min(1).max(MAX_FRIEND_MESSAGE),
  /** Identifica este envío: si se reintenta (se perdió la respuesta), no se publica dos veces. */
  clientId: z.string().min(8).max(40),
  /** El mensaje al que responde (su `id`), si responde a alguno. */
  replyTo: z.string().min(1).max(40).optional(),
});
export type SendFriendMessage = z.infer<typeof sendFriendMessageSchema>;

/** Un mensaje del chat entre dos amigos, visto por quien lo pide. */
/** Cuántos días se guarda una foto de un chat: pasado ese tiempo se borra sola y sale como «foto caducada». */
export const CHAT_IMAGE_DAYS = 30;
/** La foto de un chat: lado más largo máximo (el móvil la reduce antes de mandarla). */
export const CHAT_IMAGE_MAX_SIDE = 1600;

/** Mandar una foto (con un texto opcional): JPEG en base64 reducido en el móvil, como la de perfil. */
export const sendFriendImageSchema = z.object({
  image: z.string().min(100).max(Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 16),
  caption: z.string().trim().max(MAX_FRIEND_MESSAGE).optional(),
  clientId: z.string().min(8).max(40),
  replyTo: z.string().min(1).max(40).optional(),
  /** Foto de un solo vistazo: se puede abrir una vez y luego desaparece. */
  viewOnce: z.boolean().optional(),
});
export type SendFriendImage = z.infer<typeof sendFriendImageSchema>;

export interface FriendMessage {
  id: string;
  mine: boolean;
  text: string;
  createdAt: string;
  /** Si lleva una foto: su enlace (que caduca) y sus medidas; `expired` si ya se borró (solo se guardan 30 días). */
  image?: { url: string | null; width: number; height: number; expired: boolean; viewOnce?: boolean; opened?: boolean } | null;
  /** Si responde a otro mensaje: un trozo de él (`text` nulo si ya no está) y de quién era. */
  replyTo?: { id: string; text: string | null; mine: boolean } | null;
}

export interface FriendSearchResult extends FriendUser {
  relation: FriendRelation;
}
