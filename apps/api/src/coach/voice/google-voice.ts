/**
 * El único sitio que sabe qué voz se usa: cambiar de proveedor es cambiar este archivo. Se llama al servidor europeo de
 * Google (el texto puede mencionar datos de salud). La clave solo vive en el backend.
 */
const ENDPOINT = "https://eu-texttospeech.googleapis.com/v1/text:synthesize";
/** WaveNet, hombre, español de España. */
const VOICE = { languageCode: "es-ES", name: "es-ES-Wavenet-E" };
const TIMEOUT_MS = 12_000;

/** Google rechazó la petición sin sintetizar nada (4xx): esos caracteres no se cobran. */
export class VoiceRejectedError extends Error {}

/** Un trozo de texto (por debajo del límite de 5000 bytes de Google) → MP3. Ni el error lleva el texto. */
export async function synthesizeMp3(text: string, apiKey: string): Promise<Buffer> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "X-Goog-Api-Key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ input: { text }, voice: VOICE, audioConfig: { audioEncoding: "MP3" } }),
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
