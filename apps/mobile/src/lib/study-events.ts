import { useSyncExternalStore } from 'react';

// Aviso mínimo de «han cambiado las fotos del Estudio» (se sube o se borra una): el calendario está montado a la vez que
// Yo y no se enteraría solo.
let version = 0;
const listeners = new Set<() => void>();

export function notifyStudyChanged(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

export function useStudyVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
}
