import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { PlanPhase } from "@trainer/shared";
import type { HydratedDocument } from "mongoose";

/** El plan hasta una fecha de una persona (como mucho uno). Son datos suyos: solo los ve su dueño y se borran con la cuenta. */
@Schema({ timestamps: true, collection: "coach_plans" })
export class CoachPlanDoc {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  goal!: string;

  @Prop({ type: Number, required: true })
  checkEveryWeeks!: number;

  @Prop({ type: [Object], required: true })
  phases!: PlanPhase[];

  /** El último día del plan (para buscar los planes vigentes sin recorrerlos todos). */
  @Prop({ type: String, required: true })
  endDate!: string;

  /** El último día para el que ya se mandó el aviso de control o cambio de fase (que no se repita). */
  @Prop({ type: String, default: "" })
  lastNudgeDay?: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export type CoachPlanDocument = HydratedDocument<CoachPlanDoc>;
export const CoachPlanSchema = SchemaFactory.createForClass(CoachPlanDoc);
CoachPlanSchema.index({ userId: 1 }, { unique: true });
CoachPlanSchema.index({ endDate: 1 });
