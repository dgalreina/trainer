import type { Lang } from "@trainer/shared";

/**
 * Los textos fijos de los avisos al móvil. El español es el original y el inglés tiene que cumplir su misma forma:
 * si falta, sobra o cambia algo, no compila.
 */
const es = {
  friendRequest: { title: "Solicitud de amistad", body: (who: string) => `@${who} quiere ser tu amigo` },
  requestAccepted: { title: "Solicitud aceptada", body: (who: string) => `@${who} ha aceptado tu solicitud` },
  coachTitle: "Tu entrenador",
  photoTitle: "Foto de perfil",
  photoApproved: "Tu foto ha sido aprobada",
  photoRejected: "Tu foto no ha sido aprobada. Prueba con otra",
};

const en: typeof es = {
  friendRequest: { title: "Friend request", body: (who) => `@${who} wants to be your friend` },
  requestAccepted: { title: "Request accepted", body: (who) => `@${who} accepted your request` },
  coachTitle: "Your coach",
  photoTitle: "Profile photo",
  photoApproved: "Your photo has been approved",
  photoRejected: "Your photo was not approved. Try another one",
};

export function pushTexts(lang: Lang): typeof es {
  return lang === "en" ? en : es;
}
