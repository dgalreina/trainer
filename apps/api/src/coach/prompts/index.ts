import type { Lang } from "@trainer/shared";
import { COMPARISON_PROMPT, COMPARISON_STRUCTURE_PROMPT } from "./comparison.js";
import { REVIEW_PROMPT } from "./review.js";
import { SYSTEM_PROMPT } from "./system.js";
import { WELCOME_MESSAGE } from "./welcome.js";

export { COMPARISON_PROMPT, COMPARISON_STRUCTURE_PROMPT, REVIEW_PROMPT, SYSTEM_PROMPT, WELCOME_MESSAGE };

/**
 * El idioma en el que tiene que escribir la IA. Los prompts siguen en español (así el grande se cachea y hay una sola
 * copia); lo único que cambia con el idioma es esta línea, que va con la parte variable de cada llamada.
 */
export function languageLine(lang: Lang): string {
  return lang === "en"
    ? "Idioma: escribe TODO lo que vea el usuario (respuestas, notas, textos de las tarjetas, avisos, respuestas rápidas) en inglés (British English), con tono cercano y natural. Los nombres de ejercicios y alimentos del catálogo están en español: dilos tal cual (puedes añadir entre paréntesis una traducción corta la primera vez)."
    : "Idioma: escribe todo lo que vea el usuario en español.";
}

/** La parte de la ficha del usuario, que cambia en cada llamada (va después de la parte estable). */
export function cardPrompt(card: string, lang: Lang = "es"): string {
  return `Ficha del usuario:\n${card}\n\n${languageLine(lang)}`;
}
