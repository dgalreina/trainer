import { COMPARISON_PROMPT, COMPARISON_STRUCTURE_PROMPT } from "./comparison.js";
import { REVIEW_PROMPT } from "./review.js";
import { SYSTEM_PROMPT } from "./system.js";
import { WELCOME_MESSAGE } from "./welcome.js";

export { COMPARISON_PROMPT, COMPARISON_STRUCTURE_PROMPT, REVIEW_PROMPT, SYSTEM_PROMPT, WELCOME_MESSAGE };

/** La parte de la ficha del usuario, que cambia en cada llamada (va después de la parte estable). */
export function cardPrompt(card: string): string {
  return `Ficha del usuario:\n${card}`;
}
