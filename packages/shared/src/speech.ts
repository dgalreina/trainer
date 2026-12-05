import { z } from "zod";
import { parseBlocks } from "./rich-text";

/** Pedir que se lea en voz alta una respuesta del entrenador: va el texto, y el servidor comprueba que es suyo. */
export const speechRequestSchema = z.object({ text: z.string().min(1).max(30_000) });
export type SpeechRequest = z.infer<typeof speechRequestSchema>;

/** El audio (MP3 en base64). */
export interface SpeechResponse {
  audio: string;
}

/** El Markdown de una respuesta → lo que se dice: sin marcas ni emojis y con las notaciones del gimnasio en palabras. */
export function speechText(markdown: string): string {
  return parseBlocks(markdown)
    .map((block) => block.inline.map((part) => part.text).join('').trim())
    .filter(Boolean)
    // Cada párrafo o viñeta termina en pausa.
    .map((line) => (/[.!?:;,…]$/.test(line) ? line : `${line}.`))
    .join(' ')
    // El «por» de las series, que la voz leería como «signo de multiplicación» o como la letra: el «×» siempre (va antes
    // de quitar emojis, que se llevaría su variante gruesa) y la «x» cuando va suelta o pegada a una cifra.
    .replace(/\s*[×✕✖]\uFE0F?\s*/g, ' por ')
    .replace(/(?<=\d)\s*[x*]\s*(?=[\d(])/gi, ' por ')
    .replace(/(?<=\s)x(?=\s)/gi, 'por')
    .replace(/(?<!\p{L})x(?=\d)/giu, 'por ')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u{FE0F}\u{200D}\u{20E3}]/gu, '')
    // «12-10-8-8» son las repeticiones de cada serie; «8-12», un intervalo. Una fecha (con el año) se deja como está.
    .replace(/(?<![\d-])\d{1,3}(?:-\d{1,3}){2,}(?![\d-])/g, (chain) => chain.split('-').join(', '))
    .replace(/(?<![\d-])(\d{1,3})\s?[-–]\s?(\d{1,3})(?![\d-])/g, '$1 a $2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** El texto en trozos de como mucho `max` caracteres, cortando entre frases: para leerlo o para pedírselo a la voz. */
export function speechChunks(text: string, max: number): string[] {
  const out: string[] = [];
  // Por frases (el punto de «2.500» no acaba ninguna: hace falta un espacio detrás); una frase enorme se parte por palabras.
  for (const sentence of text.split(/(?<=[.!?…]\s)/)) {
    const pieces = sentence.length > max ? (sentence.match(new RegExp(`.{1,${max}}(\\s|$)`, 'g')) ?? [sentence]) : [sentence];
    for (const piece of pieces) {
      const last = out.length - 1;
      if (last >= 0 && out[last].length + piece.length <= max) out[last] += piece;
      else out.push(piece);
    }
  }
  return out;
}
