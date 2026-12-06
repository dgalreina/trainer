import { useCallback } from 'react';
import { Platform } from 'react-native';

/**
 * Para los botones que van junto a un cuadro de texto (enviar, dictar): tocarlos no le quita el foco al cuadro, así que
 * el teclado se queda abierto, como en WhatsApp. Solo se cierra tocando fuera. En la web, un toque en un botón
 * desenfoca el campo salvo que se cancele el `mousedown`; el clic sigue funcionando.
 */
export function useKeepKeyboard() {
  return useCallback((node: unknown) => {
    if (Platform.OS !== 'web' || !node || typeof (node as HTMLElement).addEventListener !== 'function') return;
    (node as HTMLElement).addEventListener('mousedown', (e) => e.preventDefault());
  }, []);
}
