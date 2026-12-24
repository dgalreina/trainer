import type { Lang } from "@trainer/shared";

/**
 * El único sitio que sabe qué voz se usa: cambiar de proveedor es cambiar este archivo. Se llama al servidor europeo de
 * Google (el texto puede mencionar datos de salud). La clave solo vive en el backend.
 */
const ENDPOINT = "https://eu-texttospeech.googleapis.com/v1/text:synthesize";
/** WaveNet, hombre: español de España o inglés británico, según el idioma de la app. */
const VOICES: Record<Lang, { languageCode: string; name: string }> = {
  es: { languageCode: "es-ES", name: "es-ES-Wavenet-E" },
  en: { languageCode: "en-GB", name: "en-GB-Wavenet-B" },
};
const TIMEOUT_MS = 12_000;

const ES_WORDS = /\b(el|la|los|las|de|que|y|en|un|una|con|para|por|es|te|tu|se|no|más|muy|hoy)\b/g;
const EN_WORDS = /\b(the|and|to|of|is|you|your|in|for|with|that|it|this|on|are|be|today)\b/g;

/**
 * Idioma de un texto ya guardado: una respuesta antigua se lee con la voz de su idioma aunque la app haya cambiado.
 * Heurística sencilla (palabras frecuentes y signos del español); si no está claro, el que se pase de reserva.
 */
export function detectLang(text: string, fallback: Lang): Lang {
  const lower = text.toLowerCase();
  const es = (lower.match(ES_WORDS)?.length ?? 0) + (lower.match(/[áéíóúñ¿¡]/g)?.length ?? 0);
  const en = lower.match(EN_WORDS)?.length ?? 0;
  if (es > en * 1.5) return "es";
  if (en > es * 1.5) return "en";
  return fallback;
}

/** Google rechazó la petición sin sintetizar nada (4xx): esos caracteres no se cobran. */
export class VoiceRejectedError extends Error {}

/** Un trozo de texto (por debajo del límite de 5000 bytes de Google) → MP3. Ni el error lleva el texto. */
export async function synthesizeMp3(text: string, apiKey: string, lang: Lang = "es"): Promise<Buffer> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "X-Goog-Api-Key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ input: { text }, voice: VOICES[lang], audioConfig: { audioEncoding: "MP3" } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const message = `Google TTS respondió ${res.status}`;
    throw res.status < 500 ? new VoiceRejectedError(message) : new Error(message);
  }
  const { audioContent } = (await res.json()) as { audioContent?: string };
  if (!audioContent) throw new Error("Google TTS no devolvió audio");
  return Buffer.from(audioContent, "base64");
}
