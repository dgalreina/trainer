import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";

/** Quién es cada uno de cara a los demás: solo existe cuando se pone un nombre de usuario. */
@Schema({ timestamps: true, collection: "social_profiles" })
export class SocialProfileDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, required: true, unique: true })
  username!: string;

  /** El nombre con las mayúsculas que eligió la persona; `username` (minúsculas) es el que cuenta para ser único. Los antiguos no lo tienen. */
  @Prop({ type: String })
  display?: string;
}

export type SocialProfileDocument = HydratedDocument<SocialProfileDoc>;
export const SocialProfileSchema = SchemaFactory.createForClass(SocialProfileDoc);

export type FriendshipStatus = "pending" | "accepted" | "blocked";

/** La relación entre dos personas: una sola por pareja (`pair`), pida quien pida. */
@Schema({ timestamps: true, collection: "friendships" })
export class FriendshipDoc {
  /** Los dos userId ordenados y unidos: el índice único impide dos relaciones de la misma pareja. */
  @Prop({ type: String, required: true, unique: true })
  pair!: string;

  @Prop({ type: [String], required: true, index: true })
  users!: string[];

  @Prop({ type: String, enum: ["pending", "accepted", "blocked"], required: true })
  status!: FriendshipStatus;

  /** Quién envió la solicitud. */
  @Prop({ type: String, required: true })
  by!: string;

  /** Quién ha bloqueado: cada uno el suyo (pueden ser los dos), y solo él puede quitarlo. */
  @Prop({ type: [String], default: [] })
  blockedBy!: string[];

  /** Si eran amigos cuando se bloqueó: al quitar el último bloqueo vuelven a serlo (con su conversación). */
  @Prop({ type: String, enum: ["accepted"] })
  statusBefore?: "accepted";

  /** Hasta cuándo ha leído cada uno el chat (userId → fecha del último mensaje visto). */
  @Prop({ type: Object, default: {} })
  readAt?: Record<string, Date>;

  createdAt!: Date;
}

export type FriendshipDocument = HydratedDocument<FriendshipDoc>;
export const FriendshipSchema = SchemaFactory.createForClass(FriendshipDoc);

/** Un mensaje entre dos amigos. Es privado: solo lo leen ellos, y no va en los registros del servidor. */
@Schema({ collection: "friend_messages" })
export class FriendMessageDoc {
  @Prop({ type: String, required: true })
  pair!: string;

  @Prop({ type: String, required: true })
  from!: string;

  @Prop({ type: String, required: true })
  text!: string;

  /** El identificador del envío que puso la app. */
  @Prop({ type: String, required: true })
  clientId!: string;

  @Prop({ type: Date, required: true })
  createdAt!: Date;
}

export type FriendMessageDocument = HydratedDocument<FriendMessageDoc>;
export const FriendMessageSchema = SchemaFactory.createForClass(FriendMessageDoc);
FriendMessageSchema.index({ pair: 1, createdAt: -1 });
FriendMessageSchema.index({ pair: 1, from: 1, clientId: 1 }, { unique: true });
