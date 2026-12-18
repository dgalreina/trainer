import { zone } from '../zone';

/** Textos de `components/message-menu.tsx`. */
export const messageMenu = zone(
  {
    close: 'Cerrar',
    viewOncePhoto: '📷 Foto de un solo vistazo',
    forwardTo: 'Reenviar a…',
    youHaveNoMore: 'No tienes más amigos a quienes reenviarlo.',
    whatSWrongWith: '¿Qué le pasa a este mensaje?',
    reportSentThankYou: 'Reporte enviado. Gracias, lo revisaremos.',
    doYouAlsoWant: (a: string | number) => `¿Quieres bloquear también a @${a}? Dejaréis de ser amigos y no podrá escribirte ni encontrarte.`,
    block: (a: string | number) => `Bloquear a @${a}`,
    noThanks: 'No, gracias',
    reply: 'Responder',
    copy: 'Copiar',
    forward: 'Reenviar',
    report: 'Reportar',
    delete: 'Eliminar',
    photoLabel: '📷 Foto',
  },
  {
    close: 'Close',
    viewOncePhoto: '📷 View-once photo',
    forwardTo: 'Forward to…',
    youHaveNoMore: 'You have no more friends to forward it to.',
    whatSWrongWith: 'What\'s wrong with this message?',
    reportSentThankYou: 'Report sent. Thank you, we\'ll review it.',
    doYouAlsoWant: (a: string | number) => `Do you also want to block @${a}? You'll stop being friends and they won't be able to message or find you.`,
    block: (a: string | number) => `Block @${a}`,
    noThanks: 'No, thanks',
    reply: 'Reply',
    copy: 'Copy',
    forward: 'Forward',
    report: 'Report',
    delete: 'Delete',
    photoLabel: '📷 Photo',
  },
);
