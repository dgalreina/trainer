import { useEffect, useState } from 'react';

/** Cada cuánto avanza la escritura (ms). */
const TICK_MS = 30;
/**
 * En cada paso se avanza 1/12 de lo que falta, entre 2 y 6 letras, y hasta acabar la palabra: rápido si va atrasado y
 * suave al alcanzarlo. El tope hace que también se vea escribir, a un ritmo que se puede seguir, lo que llega de golpe
 * (tras consultar datos, la API entrega el texto entero a la vez).
 */
const CATCH_UP = 12;
const MIN_STEP = 2;
const MAX_STEP = 6;
/** Una «palabra» más larga que esto se parte (para que no aparezca de golpe un texto sin espacios). */
const WORD_MAX = 20;

/** Hasta dónde se puede escribir: si faltan trozos por llegar, la última palabra (quizá a medias) espera. */
function writableLength(text: string, more: boolean): number {
  if (!more || !/[\p{L}\p{N}]$/u.test(text)) return text.length;
  const word = text.match(/[^\s]{1,20}$/)?.[0].length ?? 0;
  return word < WORD_MAX ? text.length - word : text.length;
}

/**
 * El texto del entrenador llega a trozos cada medio segundo: esto lo va escribiendo con fluidez entre un trozo y el
 * siguiente. Lo que ya está al montarse se enseña de golpe (la conversación guardada, o al reabrir el chat a media
 * respuesta); solo se escribe lo que llega después. Con `instant` se enseña todo (por ejemplo, un aviso de error), y
 * `more` dice que aún faltan trozos por llegar. Se escriben palabras enteras: letra a letra, una palabra podía empezar en
 * un renglón y saltar al siguiente al completarse.
 */
export function useTypedText(text: string, instant = false, more = false): { shown: string; typing: boolean } {
  const [typed, setTyped] = useState(text.length);
  const limit = writableLength(text, more);

  useEffect(() => {
    // También si el texto cambia por otro más corto: se sigue desde su final.
    if (instant || typed > text.length) {
      if (typed !== text.length) setTyped(text.length);
      return;
    }
    if (typed >= limit) return;
    const timer = setTimeout(() => {
      const step = Math.min(MAX_STEP, Math.max(MIN_STEP, Math.ceil((limit - typed) / CATCH_UP)));
      let next = Math.min(limit, typed + step);
      const rest = text.slice(next, Math.min(limit, next + WORD_MAX)).search(/\s/);
      if (rest >= 0) next += rest;
      else if (limit - next <= WORD_MAX) next = limit;
      // No partir un emoji por la mitad (son dos «letras» por dentro).
      const last = text.charCodeAt(next - 1);
      if (last >= 0xd800 && last <= 0xdbff) next += 1;
      setTyped(next);
    }, TICK_MS);
    return () => clearTimeout(timer);
  }, [text, typed, instant, limit]);

  const length = instant ? text.length : Math.min(typed, text.length);
  return { shown: text.slice(0, length), typing: length < limit };
}
