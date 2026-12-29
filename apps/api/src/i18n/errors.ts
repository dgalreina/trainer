import type { Lang } from "@trainer/shared";

/**
 * Los mensajes de error de la API están escritos en español en el código (es el original) y aquí tienen su traducción.
 * Un filtro global (`TranslateErrorsFilter`) cambia el mensaje al idioma de quien hace la petición. Si un mensaje no
 * está aquí, sale en español: hay un test que revisa que todos los del código estén.
 */
const EXACT_EN: Record<string, string> = {
  // Cuenta y acceso
  "Un administrador no puede borrar su cuenta desde la app": "An administrator cannot delete their account from the app",
  "Tu cuenta está suspendida": "Your account is suspended",
  "Tu cuenta está pendiente de borrado": "Your account is pending deletion",
  "Primero pide el borrado de la cuenta": "Request the account deletion first",
  "Solo para administradores": "Administrators only",
  "No se puede suspender a un administrador": "An administrator cannot be suspended",
  "Falta el token": "Missing token",
  "Token no válido": "Invalid token",
  "La petición es demasiado grande": "The request is too large",

  // Entrenos, dietas, comidas, pesos, pasos
  "Dieta no encontrada": "Diet not found",
  "Comida no encontrada": "Meal not found",
  "Identificador de ejercicio no válido": "Invalid exercise identifier",
  "Algún ejercicio no existe": "Some exercise does not exist",
  "Ejercicio no encontrado": "Exercise not found",
  "Es del catálogo base y no se puede modificar": "It belongs to the base catalogue and cannot be modified",
  "Ya existe un alimento con ese nombre": "A food with that name already exists",
  "Proteína, hidratos y grasa no pueden sumar más de 100 g por 100 g": "Protein, carbohydrates and fat cannot add up to more than 100 g per 100 g",
  "Identificador de alimento no válido": "Invalid food identifier",
  "Algún alimento no existe": "Some food does not exist",
  "Alimento no encontrado": "Food not found",
  "Sesión no encontrada": "Session not found",
  "Ese entrenamiento no existe": "That training does not exist",
  "Esa dieta no existe": "That diet does not exist",
  "Entrenamiento no encontrado": "Training not found",
  "Este entrenamiento todavía no tiene ejercicios": "This training plan has no exercises yet",
  "Rutina no encontrada": "Routine not found",
  "Plantilla no encontrada": "Template not found",
  "Pesada no encontrada": "Weigh-in not found",
  "Ese día ya tiene pasos: edítalos en vez de añadir otros": "That day already has steps: edit them instead of adding more",
  "Ese día ya tiene pasos": "That day already has steps",
  "Registro de pasos no encontrado": "Step record not found",

  // Amigos
  "Esa persona ya no está": "That person is no longer here",
  "Solo puedes hablar con tus amigos": "You can only talk to your friends",
  "Ese mensaje ya no está": "That message is no longer there",
  "Has hecho muchas denuncias hoy": "You have made many reports today",
  "Esa denuncia ya no está": "That report is no longer there",
  "Ese nombre está reservado": "That name is reserved",
  "Ese nombre ya está cogido": "That name is already taken",
  "Has buscado muchas veces seguidas, espera un momento": "You have searched many times in a row, wait a moment",
  "Tienes demasiadas solicitudes sin contestar": "You have too many unanswered requests",
  "Has enviado muchas solicitudes, prueba dentro de un rato": "You have sent many requests, try again in a while",
  "Antes tienes que desbloquearle": "You have to unblock them first",
  "Esa solicitud ya no está": "That request is no longer there",
  "La foto no es válida": "The photo is not valid",
  "Vas muy deprisa, espera un momento": "You are going too fast, wait a moment",
  "Esa foto ya se ha abierto o no está": "That photo has already been opened or is gone",
  "La conversación del equipo no se puede eliminar ni bloquear (puedes silenciarla)": "The team conversation cannot be deleted or blocked (you can mute it)",
  "Primero ponte un nombre de usuario": "Choose a username first",
  "Primero elige tu nombre de usuario": "Choose your username first",
  "Esa persona no existe": "That person does not exist",
  "Esa dieta ya no está compartida": "That diet is no longer shared",
  "Ese entrenamiento ya no está compartido": "That training is no longer shared",
  "Espera un momento antes de subir otra": "Wait a moment before uploading another one",
  "Esa foto ya no está pendiente": "That photo is no longer pending",

  // Códigos promocionales
  "La fecha de caducidad ya ha pasado": "The expiry date has already passed",
  "Ya existe un código con ese nombre": "A code with that name already exists",
  "Demasiados intentos. Prueba dentro de un rato.": "Too many attempts. Try again in a while.",
  "Ya tienes el entrenador incluido.": "You already have the coach included.",
  "Ya has canjeado un código.": "You have already redeemed a code.",
  "Ese código no existe.": "That code does not exist.",
  "Ese código ha caducado.": "That code has expired.",
  "Ese código ya se ha usado todas las veces.": "That code has already been used the maximum number of times.",

  // Estudio
  "Primero hay que aceptar el texto del Estudio": "You must accept the Study text first",
  "Hay que comparar dos fotos de la misma postura": "You have to compare two photos of the same pose",
  "La primera foto tiene que ser la más antigua": "The first photo has to be the older one",
  "Hoy ya has analizado esta pareja varias veces. Prueba mañana.": "You have already analysed this pair several times today. Try again tomorrow.",
  "Foto no encontrada": "Photo not found",
  "Faltan las fotos": "The photos are missing",
  "Primero hay que aceptar que se guarden las fotos": "You must first accept that your photos are stored",
  "La fecha de la foto no puede ser futura": "The photo date cannot be in the future",
  "Has llegado al máximo de fotos. Borra alguna para subir otra.": "You have reached the photo limit. Delete one to upload another.",
  "Pon tu fecha de nacimiento en Yo > Ficha técnica": "Enter your date of birth in Me > Profile",

  // Entrenador de IA, planes y voz
  "El entrenador no está disponible ahora mismo.": "The coach is not available right now.",
  "El PDF no es válido o pesa demasiado (máximo 5 MB)": "The PDF is not valid or is too large (5 MB maximum)",
  "Todavía estoy contestando tu mensaje anterior.": "I'm still answering your previous message.",
  "Mensaje no encontrado": "Message not found",
  "Espera a que termine de contestarte para borrar la conversación.": "Wait until I finish answering before deleting the conversation.",
  "No he podido terminar la consulta. Inténtalo de nuevo.": "I couldn't finish the lookup. Please try again.",
  "El entrenador está muy solicitado. Prueba de nuevo en un momento.": "The coach is very busy. Try again in a moment.",
  "Tu plan no incluye el entrenador de IA.": "Your plan does not include the AI coach.",
  "Has llegado al límite de este mes. Se renueva el día 1.": "You have reached this month's limit. It renews on the 1st.",
  "Esta propuesta ya se resolvió": "This proposal has already been resolved",
  "Propuesta no encontrada": "Proposal not found",
  "Las fechas de esta propuesta se han quedado atrás. Pídele a tu entrenador que la actualice.": "The dates in this proposal are out of date. Ask your coach to update it.",
  "Análisis no encontrado": "Analysis not found",
  "Mejora no encontrada": "Suggestion not found",
  "La voz no está disponible": "Voice is not available",
  "Tu plan no incluye la voz.": "Your plan does not include voice.",
  "Ese mensaje no existe": "That message does not exist",
  "No hay nada que leer": "There is nothing to read",
  "Se ha acabado la voz de este mes.": "This month's voice allowance is used up.",

  // Avisos de lo que hace el entrenador mientras contesta y errores guardados en el trabajo
  "Mirando tus entrenos…": "Looking at your workouts…",
  "Mirando tu progreso…": "Looking at your progress…",
  "Mirando tu peso…": "Looking at your weight…",
  "Mirando tus pasos…": "Looking at your steps…",
  "Mirando tu entrenamiento…": "Looking at your training…",
  "Analizando tus entrenamientos…": "Analysing your trainings…",
  "Preparando tu entrenamiento…": "Preparing your training…",
  "Mirando lo que has comido…": "Looking at what you've eaten…",
  "Mirando tu dieta…": "Looking at your diet…",
  "Preparando tu dieta…": "Preparing your diet…",
  "Preparando tu plan…": "Preparing your plan…",
  "Mirando tu plan…": "Looking at your plan…",
  "Mirando tu día…": "Looking at your day…",
  "Preparando lo que apunto…": "Preparing what I'm logging…",
  "Mirando qué puedes hacer en casa…": "Looking at what you can do at home…",
  "Buscando ejercicios…": "Searching exercises…",
  "Calculando tus calorías…": "Calculating your calories…",
  "Buscando alimentos…": "Searching foods…",
  "Apuntándolo…": "Noting it down…",
  "Apuntando tu peso…": "Logging your weight…",
  "Apuntando tus pasos…": "Logging your steps…",
  "Consultando tus datos…": "Checking your data…",
  "No he podido responder ahora mismo. Inténtalo de nuevo.": "I couldn't answer right now. Please try again.",
  "No he podido responder.": "I couldn't answer.",
  "No he podido guardar la foto. Inténtalo de nuevo.": "I couldn't save the photo. Please try again.",
};

const PATTERNS_EN: [RegExp, (...groups: string[]) => string][] = [
  [/^«(.+)» no es una fecha válida$/, (name) => `“${name}” is not a valid date`],
  [/^Ya tienes (\d+) dietas: borra alguna antes de guardar otra$/, (n) => `You already have ${n} diets: delete one before saving another`],
  [/^Ya tienes (\d+) entrenamientos: borra alguno antes de guardar otro$/, (n) => `You already have ${n} trainings: delete one before saving another`],
  [/^El PDF tiene demasiadas páginas \(máximo (\d+)\)$/, (n) => `The PDF has too many pages (${n} maximum)`],
  [/^Faltan ejercicios en el catálogo: (.+)$/, (list) => `Exercises missing from the catalogue: ${list}`],
  [/^El estudio es solo para mayores de (\d+) años$/, (n) => `The Study is only for people aged ${n} or over`],
];

/** El mensaje en el idioma pedido (el original en español si no hay traducción). */
export function translateError(message: string, lang: Lang): string {
  if (lang !== "en") return message;
  const exact = EXACT_EN[message];
  if (exact) return exact;
  for (const [pattern, build] of PATTERNS_EN) {
    const match = pattern.exec(message);
    if (match) return build(...match.slice(1));
  }
  return message;
}
