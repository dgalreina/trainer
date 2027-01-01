'use no memo';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { tr } from '@/i18n';
import { getLocale } from '@/lib/language';

/** Lo mínimo que usamos de la API de reconocimiento de voz del navegador (no está en los tipos de TypeScript). */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function recognitionClass(): (new () => Recognition) | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  get 'not-allowed'() {
    return tr().useDictation.allowTheMicrophoneTo;
  },
  get 'service-not-allowed'() {
    return tr().useDictation.allowTheMicrophoneAnd;
  },
  get 'no-speech'() {
    return tr().useDictation.iDidnTHear;
  },
  get 'audio-capture'() {
    return tr().useDictation.iCanTFind;
  },
  get network() {
    return tr().useDictation.noConnectionForDictation;
  },
};

/** Sin oír nada durante este tiempo, se deja de escuchar: que el micrófono no se quede abierto. */
const SILENCE_LIMIT_MS = 45_000;

/**
 * Une los trozos reconocidos. En Android cada trozo nuevo trae otra vez todo lo anterior («quiero», «quiero priorizar»…):
 * sumarlos repetía la frase entera muchas veces, así que ese trozo sustituye a lo que había.
 */
function joinResults(results: ArrayLike<ArrayLike<{ transcript: string }>>): string {
  let text = '';
  for (let i = 0; i < results.length; i++) {
    const piece = results[i][0].transcript;
    const repeats = text !== '' && piece.trim().toLowerCase().startsWith(text.trim().toLowerCase());
    text = repeats ? piece : text + piece;
  }
  return text.trim();
}

/**
 * Dictado por voz (solo web, con el reconocimiento del navegador: gratis y sin backend). `onText` recibe el texto dictado
 * hasta ahora (lo provisional se va corrigiendo) y quien lo use decide cómo unirlo a lo que ya había escrito.
 * El navegador corta solo al quedarse uno callado: se vuelve a escuchar hasta que se pare a mano (o pase mucho en
 * silencio), y el texto de cada tramo se suma al anterior.
 * En nativo `supported` es false: ahí irá el reconocimiento de Apple al hacer la app de iPhone.
 */
export function useDictation(onText: (text: string) => void) {
  const supported = recognitionClass() !== null;
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const callback = useRef(onText);
  callback.current = onText;

  /** Si el usuario sigue queriendo dictar: el fin de un tramo no es el fin del dictado. */
  const wanted = useRef(false);
  const heardAt = useRef(0);

  const stop = useCallback(() => {
    wanted.current = false;
    rec.current?.stop();
  }, []);

  /** Escucha un tramo. `before` es lo ya dictado en los anteriores. */
  const listen = useCallback(function listenFrom(before: string): boolean {
    const Ctor = recognitionClass();
    if (!Ctor) return false;
    const r = new Ctor();
    let said = before;
    r.lang = getLocale();
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      said = [before, joinResults(e.results)].filter(Boolean).join(' ');
      heardAt.current = Date.now();
      callback.current(said);
    };
    r.onerror = (e) => {
      if (e.error === 'aborted') return;
      // Un silencio en un tramo no es un fallo, salvo que no se haya dicho nada en todo el rato.
      if (e.error === 'no-speech' && (said || Date.now() - heardAt.current < SILENCE_LIMIT_MS)) return;
      wanted.current = false;
      setError(ERRORS[e.error] ?? tr().useDictation.dictationFailed);
    };
    r.onend = () => {
      rec.current = null;
      if (wanted.current && Date.now() - heardAt.current < SILENCE_LIMIT_MS && listenFrom(said)) return;
      wanted.current = false;
      setListening(false);
    };
    try {
      r.start();
    } catch {
      return false;
    }
    rec.current = r;
    return true;
  }, []);

  const start = useCallback(() => {
    if (rec.current) return;
    wanted.current = true;
    heardAt.current = Date.now();
    setError(null);
    if (listen('')) {
      setListening(true);
    } else {
      wanted.current = false;
      setError(tr().useDictation.couldnTStartDictation);
    }
  }, [listen]);

  // Al desmontar se corta sin más, y al salir de la app se deja de escuchar.
  useEffect(() => {
    if (!supported) return;
    const onHide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      wanted.current = false;
      rec.current?.abort();
    };
  }, [supported, stop]);

  return { supported, listening, error, start, stop };
}
