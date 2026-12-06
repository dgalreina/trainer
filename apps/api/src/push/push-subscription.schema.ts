import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

/** Un dispositivo que quiere avisos. La dirección es única: si en él entra otra cuenta, pasa a ser suya. */
@Schema({ timestamps: true, collection: "push_subscriptions" })
export class PushSubscriptionDoc {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, unique: true })
  endpoint!: string;

  @Prop({ type: Object, required: true })
  keys!: { p256dh: string; auth: string };

  updatedAt!: Date;
}

export const PushSubscriptionSchema = SchemaFactory.createForClass(PushSubscriptionDoc);
