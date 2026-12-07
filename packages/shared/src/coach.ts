import { z } from "zod";
import type { CoachProposal } from "./coach-proposal";

/** Plan de IA del usuario. `gratis` no puede hablar con el entrenador; `prueba` y `pro` sí, con distinto tope. */
export const AI_PLANS = ["gratis", "prueba", "pro"] as const;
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
export const coachSendSchema = z
  .object({
    message: z.string().trim().max(4000),
    /** Una foto (de la comida, por ejemplo) en JPEG y base64: el móvil la reduce a ≤ 300 KB antes de mandarla. */
    image: z.string().min(100).max(Math.ceil((300_000 * 4) / 3) + 16).optional(),
  })
  .refine((v) => v.message.length > 0 || v.image !== undefined, "Escribe algo o manda una foto");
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
  /** Enlace (firmado, caduca) a la foto que mandó el usuario, si la hay. Se conserva 30 días. */
  imageUrl?: string;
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
  /** El entrenador ha apuntado algo por su cuenta (peso o pasos): la app recarga sus datos. */
  changed?: boolean;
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
