import { z } from "zod";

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
  /** Qué ha pasado, corto («Mensaje nuevo»). iOS pone debajo «from Élite Trainer» él solo. Sin título, el aviso dice «Élite Trainer». */
  title?: string;
  body: string;
  /** Ruta de la app, por ejemplo «/amigos». */
  path: string;
  /** Los avisos con la misma etiqueta se sustituyen en vez de acumularse. */
  tag: string;
}
