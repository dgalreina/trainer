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

let client: Anthropic | null = null;

/** El cliente de Anthropic, creado la primera vez que hace falta: así la API arranca aunque no haya clave. */
export function anthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ServiceUnavailableException("El entrenador no está disponible ahora mismo.");
  }
  // Sin logs del SDK: si no entiende un trozo del stream, lo escribiría entero y puede llevar datos de salud.
  return (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, logLevel: "off" }));
}
