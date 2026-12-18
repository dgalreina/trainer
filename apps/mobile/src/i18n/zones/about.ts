import { zone } from '../zone';

/** Textos de `screens/about.tsx`. */
export const about = zone(
  {
    about: 'Acerca de',
    version: (a: string | number) => `Versión ${a}`,
    developedBy: (a: string | number) => `Desarrollada por ${a}.`,
    contact: (a: string | number) => `Contacto: ${a}`,
    termsOfUse: 'Normas de uso',
    privacyPolicy: 'Política de privacidad',
    horyzonIsNotA: 'Horyzon no sustituye el consejo médico. Lo que ves y lo que dice el entrenador es orientativo.',
    referenceImagesForThe: 'Imágenes de referencia para las ilustraciones: free-exercise-db (dominio público); «Burpee 3 Hands Grounded», Wikimedia Commons (CC BY-SA 4.0); «HackSquatMachineExercise», GeorgeStepanek, Wikimedia Commons (CC BY-SA 3.0).',
  },
  {
    about: 'About',
    version: (a: string | number) => `Version ${a}`,
    developedBy: (a: string | number) => `Developed by ${a}.`,
    contact: (a: string | number) => `Contact: ${a}`,
    termsOfUse: 'Terms of use',
    privacyPolicy: 'Privacy policy',
    horyzonIsNotA: 'Horyzon is not a substitute for medical advice. What you see and what the coach says is for guidance only.',
    referenceImagesForThe: 'Reference images for the illustrations: free-exercise-db (public domain); "Burpee 3 Hands Grounded", Wikimedia Commons (CC BY-SA 4.0); "HackSquatMachineExercise", GeorgeStepanek, Wikimedia Commons (CC BY-SA 3.0).',
  },
);
