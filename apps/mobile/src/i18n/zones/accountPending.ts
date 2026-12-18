import { zone } from '../zone';

/** Textos de `components/account-pending.tsx`. */
export const accountPending = zone(
  {
    couldnTRecoverIt: 'No se ha podido recuperar. Prueba otra vez.',
    couldnTDeleteIt: 'No se ha podido borrar. Prueba otra vez.',
    yourAccountWillBe: (a: string | number) => `Tu cuenta se borrará el ${a}`,
    onThatDayYour: 'Ese día se borrarán para siempre tu perfil, tus entrenos, tu dieta, tus fotos y tus conversaciones. Hasta entonces nadie te ve en la app y puedes cambiar de idea.',
    recoverMyAccount: 'Recuperar mi cuenta',
    deleteNow: 'Borrar ahora',
    holdToDeleteNow: 'Mantén pulsado para borrar ya',
    signOut: 'Cerrar sesión',
    yourAccountIsSuspended: 'Tu cuenta está suspendida',
    anAdministratorHasSuspended: 'Un administrador ha suspendido tu cuenta, así que de momento no puedes usar la app. Si crees que es un error, contacta con quien te invitó a la app.',
    deleteNowWarning: 'Se borrará todo ahora mismo y no se puede deshacer',
  },
  {
    couldnTRecoverIt: 'Couldn\'t recover it. Try again.',
    couldnTDeleteIt: 'Couldn\'t delete it. Try again.',
    yourAccountWillBe: (a: string | number) => `Your account will be deleted on ${a}`,
    onThatDayYour: 'On that day your profile, workouts, diet, photos and conversations will be permanently deleted. Until then nobody can see you in the app and you can change your mind.',
    recoverMyAccount: 'Recover my account',
    deleteNow: 'Delete now',
    holdToDeleteNow: 'Hold to delete now',
    signOut: 'Sign out',
    yourAccountIsSuspended: 'Your account is suspended',
    anAdministratorHasSuspended: 'An administrator has suspended your account, so you can\'t use the app for now. If you think this is a mistake, contact the person who invited you to the app.',
    deleteNowWarning: 'Everything will be deleted right now and it cannot be undone',
  },
);
