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
