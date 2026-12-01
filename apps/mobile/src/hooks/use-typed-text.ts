import { useEffect, useState } from 'react';

/** Cada cuánto avanza la escritura (ms). */
const TICK_MS = 30;
/**
 * En cada paso se escribe 1/12 de lo que falta, entre 2 y 14 letras: rápido si va atrasado y suave al alcanzarlo. El tope
 * hace que también se vea escribir lo que llega de golpe (tras consultar datos, la API entrega el texto entero a la vez).
 */
const CATCH_UP = 12;
const MIN_STEP = 2;
const MAX_STEP = 14;

/**
 * El texto del entrenador llega a trozos cada medio segundo: esto lo va escribiendo con fluidez entre un trozo y el
 * siguiente. Lo que ya está al montarse se enseña de golpe (la conversación guardada, o al reabrir el chat a media
 * respuesta); solo se escribe lo que llega después. Con `instant` se enseña todo (por ejemplo, un aviso de error).
 */
export function useTypedText(text: string, instant = false): { shown: string; typing: boolean } {
  const [typed, setTyped] = useState(text.length);

  useEffect(() => {
    // También si el texto cambia por otro más corto: se sigue desde su final.
    if (instant || typed > text.length) {
      if (typed !== text.length) setTyped(text.length);
      return;
    }
    if (typed === text.length) return;
    const timer = setTimeout(() => {
      let next = Math.min(text.length, typed + Math.min(MAX_STEP, Math.max(MIN_STEP, Math.ceil((text.length - typed) / CATCH_UP))));
      // No partir un emoji por la mitad (son dos «letras» por dentro).
      const last = text.charCodeAt(next - 1);
      if (last >= 0xd800 && last <= 0xdbff) next += 1;
      setTyped(next);
    }, TICK_MS);
    return () => clearTimeout(timer);
  }, [text, typed, instant]);

  const length = instant ? text.length : Math.min(typed, text.length);
  return { shown: text.slice(0, length), typing: length < text.length };
}
