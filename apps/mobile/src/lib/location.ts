import { Platform } from 'react-native';

export interface Position {
  lat: number;
  lon: number;
}

/** Hoy solo en la web (PWA); en la app nativa irá con `expo-location`. */
export const locationSupported = Platform.OS === 'web' && typeof navigator !== 'undefined' && 'geolocation' in navigator;

/**
 * Dónde está el usuario ahora. Solo con la app abierta: ni la PWA ni el navegador pueden pedir la posición en segundo
 * plano. Se pide poca precisión (basta una zona) y se acepta una posición de hasta 5 minutos.
 */
export function getPosition(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!locationSupported) {
      reject(new Error('Este dispositivo no permite saber dónde estás.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) =>
        reject(
          new Error(
            e.code === 1
              ? 'No tienes permiso para ver tu ubicación. Actívalo en los ajustes del navegador o del móvil.'
              : 'No se ha podido saber dónde estás. Inténtalo de nuevo.',
          ),
        ),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  });
}
