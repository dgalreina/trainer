import { zone } from '../zone';

/** Textos de `components/study-compare.tsx`. */
export const studyCompare = zone(
  {
    changeThePhotoS: 'Cambiar la fecha de la foto',
    kg: (a: string | number, b: string | number) => `${a} ${b} kg`,
  },
  {
    changeThePhotoS: 'Change the photo\'s date',
    kg: (a: string | number, b: string | number) => `${a} ${b} kg`,
  },
);
