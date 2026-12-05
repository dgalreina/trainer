import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

/** Una lectura en voz alta: quién y cuántos caracteres. Nunca el texto. */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: "voice_usage" })
export class VoiceUsageDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: Number, required: true })
  chars!: number;

  createdAt!: Date;
}

export const VoiceUsageSchema = SchemaFactory.createForClass(VoiceUsageDoc);
VoiceUsageSchema.index({ userId: 1, createdAt: -1 });
VoiceUsageSchema.index({ createdAt: -1 });
