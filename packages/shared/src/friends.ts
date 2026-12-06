import { z } from "zod";

/** Con menos letras no se busca: así no se puede ir recorriendo quién hay. */
export const USERNAME_SEARCH_MIN = 3;
export const USERNAME_MAX = 20;

/**
 * El nombre de usuario: lo único que otros ven de ti. Se muestra como lo escribes («Diego_G»), pero para ser único
 * y para buscar cuenta en minúsculas: «diego_g» y «Diego_G» son el mismo nombre.
 */
export const usernameSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_.]{3,20}$/, "De 3 a 20 caracteres: letras sin tildes, números, punto o guion bajo");

export const setUsernameSchema = z.object({ username: usernameSchema });
export type SetUsername = z.infer<typeof setUsernameSchema>;

export const friendTargetSchema = z.object({ id: z.string().min(1).max(40) });
export type FriendTarget = z.infer<typeof friendTargetSchema>;

/** Otra persona: un id propio de esta función (no el de la cuenta) y su nombre de usuario. Nada más. */
export interface FriendUser {
  id: string;
  username: string;
}

/** Lo último que se dijeron: un trozo del texto, de quién fue y cuándo. */
export interface FriendLastMessage {
  text: string;
  mine: boolean;
  createdAt: string;
}

/** Un amigo en la lista, con cuántos mensajes suyos no se han leído y el último mensaje de la conversación. */
export interface FriendEntry extends FriendUser {
  unread: number;
  last: FriendLastMessage | null;
}

export interface FriendsOverview {
  /** Null: aún no se ha puesto nombre y nadie puede encontrarle. */
  username: string | null;
  friends: FriendEntry[];
  /** Solicitudes que le han llegado. */
  incoming: FriendUser[];
  /** Las que ha enviado y no le han contestado. */
  outgoing: FriendUser[];
  blocked: FriendUser[];
}

export type FriendRelation = "none" | "friend" | "incoming" | "outgoing" | "blocked";

export const MAX_FRIEND_MESSAGE = 1000;

export const sendFriendMessageSchema = z.object({
  text: z.string().trim().min(1).max(MAX_FRIEND_MESSAGE),
  /** Identifica este envío: si se reintenta (se perdió la respuesta), no se publica dos veces. */
  clientId: z.string().min(8).max(40),
});
export type SendFriendMessage = z.infer<typeof sendFriendMessageSchema>;

/** Un mensaje del chat entre dos amigos, visto por quien lo pide. */
export interface FriendMessage {
  id: string;
  mine: boolean;
  text: string;
  createdAt: string;
}

export interface FriendSearchResult extends FriendUser {
  relation: FriendRelation;
}
