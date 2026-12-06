import Anthropic from "@anthropic-ai/sdk";
import { ServiceUnavailableException } from "@nestjs/common";

/**
 * El modelo del día a día del entrenador: chat, apuntar peso y comidas, consultas y el análisis de cada entreno. Es el
 * barato (Haiku 5.5: 20 veces menos que Sonnet).
 */
export const CHAT_MODEL = "claude-haiku-5-5";
/** El modelo que DISEÑA un entrenamiento o una dieta nuevos (y los traduce al formato de la app): Sonnet 5.5. */
export const DESIGN_MODEL = "claude-sonnet-5-5";

/**
 * Los ajustes de razonamiento de cada modelo. Sonnet piensa solo entre herramientas y con poco esfuerzo; Haiku no admite
 * `between_tools` (da 400), así que va sin pensar: más rápido y barato.
 */
export function reasoningFor(model: string): { thinking: { type: "between_tools" } | { type: "disabled" }; output_config?: { effort: "low" } } {
  return model === DESIGN_MODEL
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
