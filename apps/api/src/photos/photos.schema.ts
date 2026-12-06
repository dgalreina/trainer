import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";

/**
 * La foto de perfil de una persona. `approvedKey` es la que ven sus amigos; `pendingKey`, la que espera a que el
 * administrador la valide. Las claves son identificadores al azar (nunca llevan el id de la cuenta: salen en los enlaces).
 */
@Schema({ timestamps: true, collection: "profile_photos" })
export class ProfilePhotoDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String })
  approvedKey?: string;

  @Prop({ type: String })
  pendingKey?: string;

  @Prop({ type: Date })
  pendingAt?: Date;

  /** Cuándo subió por última vez (no se borra al revisar): para el tiempo mínimo entre subidas. */
  @Prop({ type: Date })
  lastUploadAt?: Date;

  /** La última foto enviada fue rechazada (se quita al subir otra o al borrar). */
  @Prop({ type: Boolean, default: false })
  rejected!: boolean;
}

export type ProfilePhotoDocument = HydratedDocument<ProfilePhotoDoc>;
export const ProfilePhotoSchema = SchemaFactory.createForClass(ProfilePhotoDoc);
