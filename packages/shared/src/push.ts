import { z } from "zod";
import type { Lang } from "./language";

/** Los servicios de avisos de los navegadores: el servidor solo manda a estas direcciones. */
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

/** La dirección de un dispositivo. Solo https a un servicio conocido: si no, serviría para que el servidor llamara a cualquier sitio. */
export const pushEndpointSchema = z
  .string()
  .max(1000)
  .refine((value) => {
    const match = /^https:\/\/([a-z0-9.-]+)\//i.exec(value);
    return match !== null && PUSH_HOSTS.some((host) => host.test(match[1].toLowerCase()));
  }, "Dirección de avisos no válida");

export const pushSubscriptionSchema = z.object({
  endpoint: pushEndpointSchema,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushSubscriptionDto = z.infer<typeof pushSubscriptionSchema>;

export const pushUnsubscribeSchema = z.object({ endpoint: z.string().max(1000) });
export type PushUnsubscribe = z.infer<typeof pushUnsubscribeSchema>;

/** Lo que viaja en el aviso (cifrado hasta el dispositivo): una frase sin contenido privado y a dónde lleva. */
export interface PushPayload {
  /** Qué ha pasado, corto («Mensaje nuevo»). iOS pone debajo «from Horyzon» él solo. Sin título, el aviso dice «Horyzon». */
  title?: string;
  body: string;
  /** Ruta de la app, por ejemplo «/amigos». */
  path: string;
  /** Los avisos con la misma etiqueta se sustituyen en vez de acumularse. */
  tag: string;
}

/**
 * Qué dicen los avisos de mensajes nuevos (lo elige cada persona en Ajustes):
 * - `full`: quién escribe y el texto («@ana: nos vemos a las 7»). El texto viaja por los servidores de Apple y de Google.
 * - `name`: solo quién te ha escrito («@ana te ha escrito»). Es lo normal.
 * - `none`: nada («Tienes un mensaje nuevo»).
 */
export const PUSH_CONTENT_MODES = ["full", "name", "none"] as const;
export type PushContentMode = (typeof PUSH_CONTENT_MODES)[number];
export const DEFAULT_PUSH_CONTENT: PushContentMode = "name";
export const setPushContentSchema = z.object({ mode: z.enum(PUSH_CONTENT_MODES) });
export type SetPushContent = z.infer<typeof setPushContentSchema>;

/** Cuántas letras del mensaje caben en un aviso con texto. */
export const PUSH_TEXT_CHARS = 100;

/** El título y el texto del aviso de un mensaje nuevo, según lo que haya elegido quien lo recibe. */
export function messagePush(
  mode: PushContentMode,
  from: string,
  text: string,
  hasImage: boolean,
  official = false,
  lang: Lang = "es",
): { title: string; body: string } {
  const en = lang === "en";
  const title = en ? "New message" : "Mensaje nuevo";
  // La cuenta oficial no es un nombre de usuario: va sin arroba.
  const who = official ? from : `@${from}`;
  if (mode === "none") return { title, body: en ? "You have a new message" : "Tienes un mensaje nuevo" };
  const wrote = en ? `${who} wrote to you` : `${who} te ha escrito`;
  if (mode === "full") {
    const clean = text.trim().replace(/\s+/g, " ");
    const photo = en ? "📷 Photo" : "📷 Foto";
    const shown = clean ? (clean.length > PUSH_TEXT_CHARS ? `${clean.slice(0, PUSH_TEXT_CHARS - 1)}…` : clean) : hasImage ? photo : "";
    return { title, body: shown ? `${who}: ${shown}` : wrote };
  }
  return { title, body: hasImage ? (en ? `${who} sent you a photo` : `${who} te ha enviado una foto`) : wrote };
}
