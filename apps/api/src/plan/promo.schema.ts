import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";

/** Un código promocional: quien lo canjea pasa a `legacy` (Pro gratis para siempre, con los topes de Pro). */
@Schema({ collection: "promo_codes", timestamps: { createdAt: true, updatedAt: false } })
export class PromoCodeDoc {
  /** En mayúsculas: el canje no distingue mayúsculas. */
  @Prop({ type: String, required: true, unique: true })
  code!: string;

  @Prop({ type: Number, required: true })
  maxUses!: number;

  @Prop({ type: Number, default: 0 })
  uses!: number;

  /** Último día válido (AAAA-MM-DD, hora de Madrid, incluido). Null = no caduca. */
  @Prop({ type: String, default: null })
  expiresOn!: string | null;

  @Prop({ type: Boolean, default: true })
  active!: boolean;

  createdAt!: Date;
}
export type PromoCodeDocument = HydratedDocument<PromoCodeDoc>;
export const PromoCodeSchema = SchemaFactory.createForClass(PromoCodeDoc);

/** Quién canjeó qué código. Uno por persona (índice único): un código no se suma a otro. */
@Schema({ collection: "promo_redemptions", timestamps: { createdAt: true, updatedAt: false } })
export class PromoRedemptionDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, required: true })
  codeId!: string;

  createdAt!: Date;
}
export const PromoRedemptionSchema = SchemaFactory.createForClass(PromoRedemptionDoc);
