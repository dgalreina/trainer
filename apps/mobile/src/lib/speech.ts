/**
 * Leer en voz alta lo que dice el entrenador. Primero la voz de pago (la pide al servidor, que controla los topes) y, si
 * no se puede (tope del mes, sin conexión…), la del propio dispositivo (Web Speech API). Solo en la web.
 * Hay una sola voz para toda la app: empezar a leer un mensaje corta el que sonaba.
 */
import { speechChunks, speechText, type SpeechResponse } from '@trainer/shared';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { ApiError, api } from '@/lib/api';
import { tr } from '@/i18n';
import { getLanguage, getLocale } from '@/lib/language';

/** Los textos largos se leen a trozos: algunos navegadores cortan una locución larga a medias. */
const CHUNK_CHARS = 200;
/** Voces de broma o muy robóticas que Apple también ofrece en español. */
const NOVELTY_VOICES = /^(Eddy|Flo|Grandma|Grandpa|Abuela|Abuelo|Reed|Rocko|Sandy|Shelley)\b/;
export const speechSupported =
  Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

interface SpeechState {
  /** El mensaje que se está leyendo (o preparando). */
  id: string | null;
  loading: boolean;
  /** Un aviso bajo un mensaje: se ha acabado la voz del mes. Solo la primera vez. */
  notice: { id: string; text: string } | null;
}

const IDLE: SpeechState = { id: null, loading: false, notice: null };
let state = IDLE;
// Cada lectura tiene su número: lo que llegue de una ya cortada no cuenta.
let turn = 0;
let player: HTMLAudioElement | null = null;
let silentUrl: string | null = null;
// Las locuciones en curso: si nadie las guarda, Chrome puede perderlas y no avisar de que han terminado.
let queue: SpeechSynthesisUtterance[] = [];
// El audio ya pedido (solo en memoria): repetir no vuelve a gastar.
const cache = new Map<string, string>();
// Lo que se está pidiendo: parar y volver a pulsar antes de que llegue no lo pide (ni lo cobra) dos veces.
const pending = new Map<string, Promise<string>>();
// Cambia al cerrar sesión: lo que llegue de la cuenta anterior no se guarda.
let account = 0;
let quotaWarned = false;
const listeners = new Set<() => void>();

function update(next: Partial<SpeechState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function silence() {
  turn += 1;
  queue = [];
  window.speechSynthesis.cancel();
  if (player) {
    player.onended = null;
    player.onerror = null;
    player.onpause = null;
    player.pause();
  }
}

export function stopSpeech(): void {
  if (!speechSupported || state.id === null) return;
  silence();
  update({ id: null, loading: false });
}

/** Al cerrar sesión: se calla y se olvida el audio (son respuestas de esa cuenta). */
export function resetSpeech(): void {
  stopSpeech();
  cache.forEach((url) => URL.revokeObjectURL(url));
  cache.clear();
  pending.clear();
  account += 1;
  quotaWarned = false;
  update(IDLE);
}

function speakWithDevice(mine: number, markdown: string) {
  const voices = window.speechSynthesis.getVoices();
  // La voz del móvil, en el idioma de la app (español de España o inglés británico, y si no, cualquiera de ese idioma).
  const locale = getLocale();
  const suitable = voices.filter((v) => v.lang.startsWith(getLanguage()) && !NOVELTY_VOICES.test(v.name));
  const voice = suitable.find((v) => v.lang.replace('_', '-') === locale) ?? suitable[0];
  const parts = speechChunks(speechText(markdown), CHUNK_CHARS).map((text) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang ?? locale;
    if (voice) utterance.voice = voice;
    return utterance;
  });
  if (parts.length === 0) return update({ id: null, loading: false });
  queue = parts;
  const finish = () => {
    if (mine !== turn) return;
    queue = [];
    update({ id: null });
  };
  parts[parts.length - 1].onend = finish;
  parts.forEach((utterance) => {
    utterance.onerror = () => {
      if (mine !== turn) return;
      window.speechSynthesis.cancel();
      finish();
    };
  });
  update({ loading: false });
  parts.forEach((utterance) => window.speechSynthesis.speak(utterance));
}

/**
 * Una décima de segundo de silencio (WAV de 8 bits a 8 kHz): sonarlo dentro del toque deja que el audio de verdad, que
 * llega después, pueda sonar en iOS.
 */
function silentClip(): string {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples).fill(128, 44);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // un canal
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, samples, true);
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
}

function toUrl(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
}

function fetchAudio(markdown: string): Promise<string> {
  const running = pending.get(markdown);
  if (running) return running;
  const owner = account;
  const request = api
    .post<SpeechResponse>('/coach/speech', { text: markdown })
    .then(({ audio }) => {
      const url = toUrl(audio);
      if (owner === account) cache.set(markdown, url);
      return url;
    })
    .finally(() => pending.delete(markdown));
  pending.set(markdown, request);
  return request;
}

async function play(mine: number, url: string) {
  const audio = player!;
  const done = () => mine === turn && update({ id: null, loading: false });
  audio.onended = done;
  audio.onerror = done;
  audio.src = url;
  await audio.play();
  if (mine !== turn) return;
  // Una llamada, Siri o quitar los auriculares lo paran sin que termine: el botón no debe quedarse en «parar».
  audio.onpause = done;
  update({ loading: false });
}

/** Hay que llamarla desde un toque: si no, iOS no deja sonar nada. */
export function speak(id: string, markdown: string): void {
  if (!speechSupported) return;
  silence();
  const mine = turn;
  update({ id, loading: true, notice: null });

  // Todo lo que iOS exige hacer dentro del toque, antes de esperar a nada.
  player ??= new Audio();
  const cached = cache.get(markdown);
  if (!cached) {
    player.src = silentUrl ??= silentClip();
    player.play().catch(() => {});
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  }

  void (async () => {
    try {
      const url = cached ?? (await fetchAudio(markdown));
      if (mine !== turn) return;
      try {
        await play(mine, url);
      } catch {
        // iOS no deja sonar un audio que llega tras esperar a la red. El audio bueno ya está en caché: se pide
        // tocar otra vez (esta vez suena al instante) en vez de caer a la voz del móvil.
        if (mine !== turn) return;
        update({ id: null, loading: false, notice: { id, text: tr().speech.tapAgainToListen } });
      }
    } catch (err) {
      if (mine !== turn) return;
      // El API Gateway también contesta 429 si hay demasiadas peticiones: solo se avisa si es por el cupo de voz.
      if (err instanceof ApiError && err.status === 429 && err.message.includes('voz') && !quotaWarned) {
        quotaWarned = true;
        update({ notice: { id, text: tr().speech.thisMonthSVoice } });
      }
      speakWithDevice(mine, markdown);
    }
  })();
}

// Al irse a otra app se calla.
if (speechSupported) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSpeech();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Qué se está leyendo. */
export function useSpeech(): SpeechState {
  return useSyncExternalStore(subscribe, () => state, () => IDLE);
}
