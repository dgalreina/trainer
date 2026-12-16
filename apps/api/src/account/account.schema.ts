import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";

/** Una cuenta que ha pedido borrarse: existe solo durante los días de gracia. Recuperarla borra este documento. */
@Schema({ collection: "account_deletions" })
export class AccountDeletionDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: Date, required: true })
  requestedAt!: Date;

  /** Cuándo se borra de verdad (el proceso diario recoge las que ya han pasado). */
  @Prop({ type: Date, required: true, index: true })
  deleteAt!: Date;
}

export type AccountDeletionDocument = HydratedDocument<AccountDeletionDoc>;
export const AccountDeletionSchema = SchemaFactory.createForClass(AccountDeletionDoc);

/** Una cuenta suspendida por un administrador: no borra nada, solo la deja sin acceso hasta que se levante. */
@Schema({ collection: "account_suspensions" })
export class AccountSuspensionDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  /** Solo lo ve el administrador. */
  @Prop({ type: String, required: true })
  reason!: string;

  @Prop({ type: Date, required: true })
  at!: Date;
}

export type AccountSuspensionDocument = HydratedDocument<AccountSuspensionDoc>;
export const AccountSuspensionSchema = SchemaFactory.createForClass(AccountSuspensionDoc);

/** Qué versión de las normas y la privacidad aceptó cada persona, y cuándo. */
@Schema({ collection: "legal_consents" })
export class LegalConsentDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: Number, required: true })
  version!: number;

  @Prop({ type: Date, required: true })
  acceptedAt!: Date;
}

export const LegalConsentSchema = SchemaFactory.createForClass(LegalConsentDoc);
LegalConsentSchema.index({ userId: 1, version: 1 }, { unique: true });
