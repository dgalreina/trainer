import { useSyncExternalStore } from 'react';

// Pide abrir una sección concreta de «Yo» (por ejemplo el Estudio desde el calendario). `Yo` la recoge y la limpia.
let requested: string | null = null;
const listeners = new Set<() => void>();

export function requestMeSection(section: string): void {
  requested = section;
  listeners.forEach((listener) => listener());
}

export function clearMeSectionRequest(): void {
  requested = null;
}

export function useRequestedMeSection(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => requested,
    () => null,
  );
}
