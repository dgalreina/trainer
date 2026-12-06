import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";

/** Quién es cada uno de cara a los demás: solo existe cuando se pone un nombre de usuario. */
@Schema({ timestamps: true, collection: "social_profiles" })
export class SocialProfileDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, required: true, unique: true })
  username!: string;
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
}

export type FriendshipDocument = HydratedDocument<FriendshipDoc>;
export const FriendshipSchema = SchemaFactory.createForClass(FriendshipDoc);
