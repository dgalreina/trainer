import { zone } from '../zone';

/** Textos de `lib/location.ts`. */
export const location = zone(
  {
    thisDeviceCanT: 'Este dispositivo no permite saber dónde estás.',
    noPermission: 'No tienes permiso para ver tu ubicación. Actívalo en los ajustes del navegador o del móvil.',
    couldntLocate: 'No se ha podido saber dónde estás. Inténtalo de nuevo.',
  },
  {
    thisDeviceCanT: 'This device can\'t tell where you are.',
    noPermission: 'You don\'t have permission to see your location. Turn it on in your browser or phone settings.',
    couldntLocate: 'Couldn\'t work out where you are. Try again.',
  },
);
