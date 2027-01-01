import Anthropic from "@anthropic-ai/sdk";
import { ServiceUnavailableException } from "@nestjs/common";
import type { AiTier } from "@trainer/shared";

/**
 * El modelo del día a día del entrenador: chat, apuntar peso y comidas, consultas y el análisis de cada entreno. Es el
 * barato (Haiku 5.5: 20 veces menos que Sonnet).
 */
/** El modelo sencillo (Haiku 5.5): el análisis de cada entreno, los mensajes diarios y el chat al acercarse al tope. */
export const CHAT_MODEL = "claude-haiku-5-5";
/** El modelo que DISEÑA un entrenamiento o una dieta nuevos (y los traduce al formato de la app): Sonnet 5.5. */
export const DESIGN_MODEL = "claude-sonnet-5-5";

/**
 * Qué modelo hace cada cosa según el tramo de uso del mes (`aiTier`): el chat y los diseños van con Sonnet mientras queda
 * margen; pasado el 80 % el chat baja a Haiku (los diseños siguen con Sonnet); pasado el 90 %, todo con Haiku.
 */
export function modelsFor(tier: AiTier): { chat: string; design: string } {
  if (tier === "a") return { chat: DESIGN_MODEL, design: DESIGN_MODEL };
  if (tier === "b") return { chat: CHAT_MODEL, design: DESIGN_MODEL };
  return { chat: CHAT_MODEL, design: CHAT_MODEL };
}

/**
 * Los ajustes de razonamiento de cada modelo. Sonnet piensa solo entre herramientas y con poco esfuerzo; Haiku no admite
 * `between_tools` (da 400), así que va sin pensar: más rápido y barato.
 */
export function reasoningFor(model: string): { thinking: { type: "between_tools" } | { type: "disabled" }; output_config?: { effort: "low" } } {
  return model !== CHAT_MODEL
    ? { thinking: { type: "between_tools" }, output_config: { effort: "low" } }
    : { thinking: { type: "disabled" } };
}

/** Tope de tokens de la vuelta que diseña: con esfuerzo alto se piensa más, y el pensamiento cuenta contra el tope. */
export const DESIGN_MAX_TOKENS = 16000;

/**
 * El razonamiento al DISEÑAR un entrenamiento, una dieta o un plan: con esfuerzo alto (el valor por defecto de la API), que
 * apenas cuesta más y da repartos más estables. El resto (chat, consultas, traducciones) sigue en bajo.
 */
export function designReasoningFor(model: string): { thinking: { type: "between_tools" } | { type: "disabled" }; output_config?: { effort: "low" | "high" } } {
  return model !== CHAT_MODEL ? { thinking: { type: "between_tools" }, output_config: { effort: "high" } } : reasoningFor(model);
}

let client: Anthropic | null = null;

/** Desde cuándo Anthropic rechaza por falta de saldo (null = con saldo, o aún no se ha visto). Solo en memoria. */
let creditSince: Date | null = null;
const creditListeners: Array<(since: Date) => void> = [];

/** Desde cuándo falta saldo en la cuenta de Anthropic, si se ha visto. */
export function aiCreditSince(): Date | null {
  return creditSince;
}

/** Avisa cada vez que Anthropic rechaza una llamada por falta de saldo. */
export function onAiCreditProblem(listener: (since: Date) => void): void {
  creditListeners.push(listener);
}

/** ¿Es el error de «sin saldo» de Anthropic? */
export function isBillingError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /credit balance is too low/i.test(message);
}

/** Mira cada respuesta: un 400 de «sin saldo» da la alarma y cualquier éxito la quita. Nunca lee respuestas correctas. */
const watchedFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.ok) {
    creditSince = null;
  } else if (response.status === 400) {
    const text = await response.clone().text().catch(() => "");
    if (isBillingError(text)) {
      creditSince ??= new Date();
      for (const listener of creditListeners) listener(creditSince);
    }
  }
  return response;
};

/** El cliente de Anthropic, creado la primera vez que hace falta: así la API arranca aunque no haya clave. */
export function anthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ServiceUnavailableException("El entrenador no está disponible ahora mismo.");
  }
  // Sin logs del SDK: si no entiende un trozo del stream, lo escribiría entero y puede llevar datos de salud.
  return (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, logLevel: "off", fetch: watchedFetch }));
}
