import { Platform, Vibration } from 'react-native';

let label: HTMLLabelElement | null = null;

/**
 * Safari de iPhone no tiene `navigator.vibrate`, pero desde iOS 17.4 un interruptor nativo (`<input type="checkbox" switch>`)
 * da un toque háptico al cambiar. Truco: se dispara un clic sobre uno invisible. Solo funciona con la app abierta y
 * dentro de un gesto del usuario (un temporizador corto desde un toque vale). En versiones sin interruptor, no hace nada.
 */
function tapticTap(): void {
  try {
    if (!label) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
      label.appendChild(input);
      document.body.appendChild(label);
    }
    label.click();
  } catch {
    // Sin háptico: no pasa nada.
  }
}

/** Una vibración corta (la ligera de «mantener pulsado»). Android y apps nativas vibran; iPhone da un toque háptico si puede. */
export function buzz(ms = 15): void {
  if (Platform.OS !== 'web') {
    Vibration.vibrate(ms);
    return;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
    return;
  }
  tapticTap();
}
