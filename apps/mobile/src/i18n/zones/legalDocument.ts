import { zone } from '../zone';

/** Textos de `components/legal-document.tsx`. */
export const legalDocument = zone(
  {
    updatedOn: (a: string | number) => `Actualizado el ${a}`,
  },
  {
    updatedOn: (a: string | number) => `Updated on ${a}`,
  },
);
