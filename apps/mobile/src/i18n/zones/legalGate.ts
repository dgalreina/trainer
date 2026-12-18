import { zone } from '../zone';

/** Textos de `components/legal-gate.tsx`. */
export const legalGate = zone(
  {
    iAcceptTheTerms: 'Acepto las normas de uso y la política de privacidad.',
    iGivePermissionTo: 'Doy permiso para usar mis datos de salud (peso, comidas y entrenos).',
    iAmOrOlder: (a: string | number) => `Tengo ${a} años o más.`,
    couldnTSaveTry: 'No se ha podido guardar. Prueba otra vez.',
    back: '‹ Volver',
    theTermsHaveChanged: 'Han cambiado las condiciones',
    beforeYouStart: 'Antes de empezar',
    readTheTermsOf: 'Leer las normas de uso',
    readThePrivacyPolicy: 'Leer la política de privacidad',
    acceptAndContinue: 'Aceptar y continuar',
    signOut: 'Cerrar sesión',
    deleteMyAccount: 'Borrar mi cuenta',
    holdFor5S: 'Mantén pulsado 5 s para borrar',
    couldnTRequestThe: 'No se ha podido pedir el borrado.',
    iDonTAccept: 'No acepto: borrar mi cuenta',
  },
  {
    iAcceptTheTerms: 'I accept the terms of use and the privacy policy.',
    iGivePermissionTo: 'I give permission to use my health data (weight, meals and workouts).',
    iAmOrOlder: (a: string | number) => `I am ${a} or older.`,
    couldnTSaveTry: 'Couldn\'t save. Try again.',
    back: '‹ Back',
    theTermsHaveChanged: 'The terms have changed',
    beforeYouStart: 'Before you start',
    readTheTermsOf: 'Read the terms of use',
    readThePrivacyPolicy: 'Read the privacy policy',
    acceptAndContinue: 'Accept and continue',
    signOut: 'Sign out',
    deleteMyAccount: 'Delete my account',
    holdFor5S: 'Hold for 5 s to delete',
    couldnTRequestThe: 'Couldn\'t request the deletion.',
    iDonTAccept: 'I don\'t accept: delete my account',
  },
);
