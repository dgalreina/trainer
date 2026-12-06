import { z } from "zod";

/** Con menos letras no se busca: así no se puede ir recorriendo quién hay. */
export const USERNAME_SEARCH_MIN = 3;
export const USERNAME_MAX = 20;

/** El nombre de usuario: lo único que otros ven de ti. Siempre en minúsculas. */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.]{3,20}$/, "De 3 a 20 caracteres: letras sin tildes, números, punto o guion bajo");

export const setUsernameSchema = z.object({ username: usernameSchema });
export type SetUsername = z.infer<typeof setUsernameSchema>;

export const friendTargetSchema = z.object({ id: z.string().min(1).max(40) });
export type FriendTarget = z.infer<typeof friendTargetSchema>;

/** Otra persona: un id propio de esta función (no el de la cuenta) y su nombre de usuario. Nada más. */
export interface FriendUser {
  id: string;
  username: string;
}

export interface FriendsOverview {
  /** Null: aún no se ha puesto nombre y nadie puede encontrarle. */
  username: string | null;
  friends: FriendUser[];
  /** Solicitudes que le han llegado. */
  incoming: FriendUser[];
  /** Las que ha enviado y no le han contestado. */
  outgoing: FriendUser[];
  blocked: FriendUser[];
}

export type FriendRelation = "none" | "friend" | "incoming" | "outgoing" | "blocked";

export interface FriendSearchResult extends FriendUser {
  relation: FriendRelation;
}
