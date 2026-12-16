import { CONTACT_EMAIL, DEVELOPER_NAME, LEGAL_MIN_AGE } from '@trainer/shared';

// BORRADOR de las normas y la política de privacidad: revisarlo con un abogado antes de abrir la app al público.
// Si cambia algo relevante, subir LEGAL_VERSION en packages/shared/src/legal.ts.

export type LegalDoc = { title: string; updated: string; sections: { heading: string; body: string[] }[] };
export type LegalDocId = 'normas' | 'privacidad';

const EMAIL = CONTACT_EMAIL || '(correo de contacto pendiente)';

export const LEGAL_DOCS: Record<LegalDocId, LegalDoc> = {
  normas: {
    title: 'Normas de uso',
    updated: '16 de diciembre de 2026',
    sections: [
      { heading: 'Qué es', body: [`Élite Trainer sirve para apuntar tus entrenos, tu peso y tu comida. En algunos planes incluye un entrenador de inteligencia artificial. La ha creado ${DEVELOPER_NAME} (${EMAIL}).`] },
      { heading: 'Edad', body: [`Necesitas tener ${LEGAL_MIN_AGE} años o más. Para subir fotos de tu cuerpo, 18.`] },
      { heading: 'No es consejo médico', body: ['Las calorías, las rutinas, las dietas y lo que te diga el entrenador son una orientación, y la IA puede equivocarse. Si tienes una lesión, una enfermedad o dudas, pregunta a un profesional. Si algo te duele, para.'] },
      { heading: 'Lo que no se permite', body: ['No acoses ni amenaces, no envíes contenido sexual, violento o ilegal (y nada en lo que salgan menores), no te hagas pasar por otra persona, no mandes publicidad y no intentes entrar en datos ajenos.'] },
      { heading: 'Reportar y suspender', body: ['Puedes bloquear y reportar. Si alguien incumple las normas, podemos suspender o borrar su cuenta, y avisar a las autoridades si es delito.'] },
      { heading: 'El servicio', body: ['Puede cambiar, fallar o dejar de funcionar. Si algún día hay planes de pago, verás el precio antes de contratar. Se aplica la ley española.'] },
    ],
  },
  privacidad: {
    title: 'Privacidad',
    updated: '16 de diciembre de 2026',
    sections: [
      { heading: 'Responsable', body: [`${DEVELOPER_NAME}. Contacto: ${EMAIL}.`] },
      { heading: 'Qué guardamos', body: [
        'Tu email (la contraseña la guarda Amazon, no nosotros).',
        'Tu ficha: nombre, edad, sexo, altura, objetivo, actividad, material, lesiones y notas.',
        'Lo que apuntas: entrenos, peso, pasos, comidas y dietas.',
        'Tu chat con el entrenador (los últimos 100 mensajes) y sus análisis. Las fotos y PDF que le envíes, 30 días.',
        'Las fotos de tu cuerpo, hasta que las borres. Solo las ves tú, y solo van a la IA si le pides un análisis.',
        'De la parte de amigos: tu nombre de usuario, tu foto de perfil, los mensajes (hasta 500 por conversación, sin cifrado de extremo a extremo) y las fotos del chat (30 días, también las de un solo vistazo).',
        'Tu ubicación aproximada (a 1 km), solo si activas «Personas cerca». Dura 7 días como mucho.',
        'Datos técnicos: avisos, cuánto usas la IA y la voz, y que has aceptado esto.',
      ] },
      { heading: 'Tu salud', body: ['Peso, comidas y entrenos son datos de salud: solo los usamos si nos das permiso, y puedes retirarlo borrando los datos o la cuenta. En tu dispositivo guardamos la sesión y tus preferencias, sin cookies de seguimiento. No vendemos tus datos ni hay publicidad.'] },
      { heading: 'Quién puede ver qué', body: [
        'Tus amigos: tu nombre de usuario, tu foto, lo que les escribas, lo que compartas (entrenos sin pesos, con sus notas, y dietas) y tus marcas si activas los rankings.',
        'El administrador: las fotos de perfil, lo que se reporta y lo que escribas a «Élite Trainer Admin». Su panel no muestra tu salud ni tu chat con el entrenador, aunque técnicamente tiene acceso a la base de datos para mantener la app.',
        'Si reportas un mensaje, guardamos una copia 180 días, aunque se borre la cuenta.',
      ] },
      { heading: 'Con quién se comparten', body: [
        'Amazon (servidores, acceso y fotos, en la Unión Europea) y MongoDB (base de datos).',
        'Anthropic, la IA (fuera de la Unión Europea): recibe lo necesario para responderte y lo que le pidas analizar. Según sus condiciones, no entrena sus modelos con ello.',
        'Google: pone voz al entrenador cuando pulsas escuchar.',
        'Apple, Google, Mozilla o Microsoft: te hacen llegar los avisos.',
      ] },
      { heading: 'Borrar tus datos', body: ['En Ajustes puedes borrar tu cuenta. Tienes 30 días para arrepentirte, o puedes borrarla al momento. Solo quedan contadores de uso sin tu nombre y los reportes hasta que caduquen.'] },
      { heading: 'Tus derechos', body: [`Puedes pedirnos ver, corregir, borrar o llevarte tus datos, o limitar su uso: escribe a ${EMAIL}. Y puedes reclamar ante la Agencia Española de Protección de Datos.`] },
    ],
  },
};
