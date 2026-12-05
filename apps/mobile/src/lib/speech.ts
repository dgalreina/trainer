/**
 * Leer en voz alta lo que dice el entrenador, con la voz del propio dispositivo (Web Speech API): gratis y sin mandar
 * nada a ningún servicio nuestro. Solo en la web; en nativo no se ofrece (haría falta `expo-speech`).
 * Hay una sola voz para toda la app: empezar a leer un mensaje corta el que sonaba.
 */
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { parseBlocks } from '@/lib/rich-text';

/** Los textos largos se leen a trozos: algunos navegadores cortan una locución larga a medias. */
const CHUNK_CHARS = 200;
/** Voces de broma o muy robóticas que Apple también ofrece en español. */
const NOVELTY_VOICES = /^(Eddy|Flo|Grandma|Grandpa|Abuela|Abuelo|Reed|Rocko|Sandy|Shelley)/;

export const speechSupported =
  Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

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

function chunks(text: string): string[] {
  const out: string[] = [];
  // Por frases (el punto de «2.500» no acaba ninguna: hace falta un espacio detrás); una frase enorme se parte por palabras.
  for (const sentence of text.split(/(?<=[.!?…]\s)/)) {
    const pieces = sentence.length > CHUNK_CHARS ? (sentence.match(new RegExp(`.{1,${CHUNK_CHARS}}(\\s|$)`, 'g')) ?? [sentence]) : [sentence];
    for (const piece of pieces) {
      const last = out.length - 1;
      if (last >= 0 && out[last].length + piece.length <= CHUNK_CHARS) out[last] += piece;
      else out.push(piece);
    }
  }
  return out;
}

let speaking: string | null = null;
// Las locuciones en curso: si nadie las guarda, Chrome puede perderlas y no avisar de que han terminado.
let queue: SpeechSynthesisUtterance[] = [];
const listeners = new Set<() => void>();

function setSpeaking(id: string | null) {
  speaking = id;
  listeners.forEach((listener) => listener());
}

export function stopSpeech(): void {
  if (!speechSupported || speaking === null) return;
  queue = [];
  window.speechSynthesis.cancel();
  setSpeaking(null);
}

/** Hay que llamarla desde un toque: si no, iOS no deja sonar nada. */
export function speak(id: string, markdown: string): void {
  if (!speechSupported) return;
  window.speechSynthesis.cancel();
  const voices = window.speechSynthesis.getVoices();
  const spanish = voices.filter((v) => v.lang.startsWith('es') && !NOVELTY_VOICES.test(v.name));
  const voice = spanish.find((v) => v.lang.replace('_', '-') === 'es-ES') ?? spanish[0];
  const parts = chunks(speechText(markdown)).map((text) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang ?? 'es-ES';
    if (voice) utterance.voice = voice;
    return utterance;
  });
  if (parts.length === 0) return setSpeaking(null);
  queue = parts;
  // Los avisos de una lectura ya cortada llegan tarde: solo cuentan los de la que está en curso.
  const finish = () => {
    if (queue !== parts) return;
    queue = [];
    setSpeaking(null);
  };
  parts[parts.length - 1].onend = finish;
  parts.forEach((utterance) => {
    utterance.onerror = () => {
      if (queue !== parts) return;
      window.speechSynthesis.cancel();
      finish();
    };
  });
  setSpeaking(id);
  parts.forEach((utterance) => window.speechSynthesis.speak(utterance));
}

// Al irse a otra app se calla.
if (speechSupported) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSpeech();
  });
}

/** El id del mensaje que se está leyendo, o null. */
export function useSpeaking(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => speaking,
    () => null,
  );
}
