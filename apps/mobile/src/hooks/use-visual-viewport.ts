import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

export interface VisualViewport {
  /** Cuánto se ha desplazado hacia abajo la parte visible respecto a la página (iOS lo hace al salir el teclado). */
  top: number;
  /** Lo que se ve de alto: con el teclado, solo lo que queda encima de él. */
  height: number;
  /** Hay teclado abierto. */
  keyboard: boolean;
}

/**
 * La parte de la página que de verdad se ve (web). En iPhone, al salir el teclado el sistema desplaza lo visible hacia
 * arriba y deja fuera de la pantalla lo que va pegado arriba (la cabecera de un chat). Quien use esto puede colocarse
 * justo en esa zona visible. `null` donde no hace falta (nativo, o un navegador sin `visualViewport`).
 */
export function useVisualViewport(): VisualViewport | null {
  const [state, setState] = useState<VisualViewport | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () =>
      setState({
        top: Math.max(0, Math.round(viewport.offsetTop)),
        height: Math.round(viewport.height),
        keyboard: window.innerHeight - viewport.height - viewport.offsetTop > 80,
      });
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  return state;
}
