import { z } from "zod";
import type { CoachProposal } from "./coach-proposal";
import type { TrainingChart } from "./training-chart";

/**
 * Plan de IA del usuario. `gratis` no puede hablar con el entrenador; `prueba` y `pro` sí, con distinto tope; `legacy`
 * es Pro gratis para siempre (con los topes de Pro), para quien entró con un código promocional o se lo dio el admin.
 * `prueba` ya no se ofrece (el mes reducido de Pro llegará con las suscripciones de Apple); se conserva por si alguien lo tiene.
 */
export const AI_PLANS = ["gratis", "prueba", "pro", "legacy"] as const;
export type AiPlan = (typeof AI_PLANS)[number];

/** Un mensaje de la conversación con el entrenador. */
export const coachMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
});
export type CoachMessage = z.infer<typeof coachMessageSchema>;

/**
 * Lo que manda la app: solo el mensaje nuevo. La conversación la guarda el servidor (así sigue ahí al reabrir la app o
 * al entrar desde otro dispositivo) y es él quien decide qué parte de ella lee Claude.
 */
/** Lo que se puede adjuntar al entrenador: una foto (la comida, la hoja de un entreno) o un PDF. */
export const COACH_IMAGE_MAX_BYTES = 1_200_000;
export const COACH_PDF_MAX_BYTES = 5_000_000;
export const COACH_PDF_MAX_PAGES = 10;

export const coachSendSchema = z
  .object({
    message: z.string().trim().max(4000),
    /** Una foto en JPEG y base64: el móvil la reduce a ≤ 1,2 MB antes de mandarla. */
    image: z.string().min(100).max(Math.ceil((COACH_IMAGE_MAX_BYTES * 4) / 3) + 16).optional(),
    /** Un PDF en base64 (hasta 5 MB y 10 páginas), por ejemplo la hoja de un entrenamiento. */
    pdf: z.string().min(100).max(Math.ceil((COACH_PDF_MAX_BYTES * 4) / 3) + 16).optional(),
  })
  .refine((v) => v.image === undefined || v.pdf === undefined, "Una cosa adjunta por mensaje")
  .refine((v) => v.message.length > 0 || v.image !== undefined || v.pdf !== undefined, "Escribe algo o adjunta algo");
export type CoachSend = z.infer<typeof coachSendSchema>;

/** Un mensaje de la conversación guardada. */
export interface CoachStoredMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** ISO 8601. */
  createdAt: string;
  /** Si el entrenador propuso un entrenamiento en este mensaje, la tarjeta con su estado actual. */
  proposal?: CoachProposal;
  /** La gráfica de radar de un análisis de entrenamientos. */
  chart?: TrainingChart;
  /** Enlace (firmado, caduca) a la foto que mandó el usuario, si la hay. Se conserva 30 días. */
  imageUrl?: string;
  /** Mandó un PDF con este mensaje (no se guarda: solo se le enseñó a la IA en ese momento). */
  pdf?: boolean;
  /** Respuestas cortas que el propio entrenador propone al usuario (solo cuentan en el último mensaje). */
  replies?: string[];
}

/**
 * Respuestas propuestas por el entrenador: al final de su mensaje escribe `[[respuestas: Muy bien | Cansado | Flojo]]`.
 * El servidor lo separa del texto (el usuario nunca ve la marca) y lo guarda aparte.
 */
export const COACH_REPLIES_MAX = 3;
export const COACH_REPLY_MAX_CHARS = 40;
const REPLIES_MARK = /\[\[\s*respuestas\s*:([^\]]*)\]\]/gi;

export function splitReplies(text: string): { text: string; replies: string[] } {
  let replies: string[] = [];
  const clean = text.replace(REPLIES_MARK, (_all, list: string) => {
    replies = cleanReplies(list.split("|"));
    return "";
  });
  // Una marca cortada a medias (respuesta truncada) tampoco debe verse.
  return { text: clean.replace(/\[\[respuestas[^\]]*$/i, "").trim(), replies };
}

/** Lo que se ve de un texto a medio escribir: sin la marca de respuestas, ni siquiera empezada. */
export function hideRepliesMark(partial: string): string {
  const start = partial.indexOf("[[");
  return (start >= 0 ? partial.slice(0, start) : partial.replace(/\[$/, "")).trimEnd();
}

export function cleanReplies(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const text = raw.trim().replace(/\s+/g, " ");
    if (!text || text.length > COACH_REPLY_MAX_CHARS || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
  }
  return out.slice(0, COACH_REPLIES_MAX);
}

/** Cuántos mensajes se guardan por usuario; al pasarse, se van borrando los más antiguos. */
export const COACH_MAX_STORED_MESSAGES = 100;

export interface CoachReply {
  reply: string;
}

/**
 * El chat es asíncrono: una respuesta con herramientas o un entrenamiento tarda más de lo que aguanta el API Gateway
 * (30 s). La app envía el mensaje, recibe un `jobId` y pregunta cada poco hasta que está. Mientras tanto recibe lo que
 * lleva escrito (`partial`), así el texto va saliendo.
 */
export interface CoachJobStarted {
  jobId: string;
}
/** La presentación del entrenador a un usuario nuevo. `jobId` null = ya se presentó (o ya hay conversación). */
export interface CoachWelcomeStarted {
  jobId: string | null;
}
export type CoachJobStatus = "running" | "done" | "error";
export interface CoachJob {
  status: CoachJobStatus;
  /** En marcha: lo que lleva escrito hasta ahora. */
  partial?: string;
  /** En marcha: qué está consultando o preparando («Mirando tus entrenos…»). */
  activity?: string;
  reply?: string;
  proposal?: CoachProposal;
  chart?: TrainingChart;
  /** El entrenador ha apuntado algo por su cuenta (peso o pasos): la app recarga sus datos. */
  changed?: boolean;
  /** Respuestas cortas que propone al usuario. */
  replies?: string[];
  error?: { message: string; code?: string };
}

/** Cuánta IA ha usado el usuario en un mes (tokens y coste estimado, calculado por el servidor). */
export interface CoachUsage {
  /** Mes consultado, "AAAA-MM". */
  month: string;
  plan: AiPlan;
  /** Es administrador (grupo `admin` de Cognito): la app le enseña el panel de administración. */
  isAdmin: boolean;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /** Tokens contados contra el tope: entrada + salida. */
  totalTokens: number;
  /** Tope mensual de tokens según el plan (0 = sin acceso). */
  capTokens: number;
  /** Coste estimado en euros. Orientativo: el real sale de la factura de Anthropic. */
  costEur: number;
  /** Caracteres leídos este mes con la voz de pago, y su tope según el plan (pasado, lee la voz del móvil). */
  voiceChars: number;
  voiceCapChars: number;
}

/**
 * Los tres tramos de uso del mes (por tokens frente al tope del plan): A = menos del 80 % (el chat y los diseños con el modelo
 * bueno), B = del 80 al 90 % (el chat pasa al modelo sencillo; los diseños siguen con el bueno), C = más del 90 % (todo con el sencillo).
 * El análisis de cada entreno y los mensajes diarios van siempre con el sencillo.
 */
export type AiTier = "a" | "b" | "c";
export const AI_TIER_B_FROM = 0.8;
export const AI_TIER_C_FROM = 0.9;

export function aiTier(totalTokens: number, capTokens: number): AiTier {
  if (capTokens <= 0) return "a";
  const share = totalTokens / capTokens;
  return share >= AI_TIER_C_FROM ? "c" : share >= AI_TIER_B_FROM ? "b" : "a";
}
