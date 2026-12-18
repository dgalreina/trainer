import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { HydratedDocument } from "mongoose";
import { DEFAULT_AI_PLAN } from "../coach/plans.js";

@Schema({ timestamps: true, collection: "settings" })
export class SettingsDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, default: null })
  activeTrainingId!: string | null;

  @Prop({ type: String, default: null })
  activeDietId!: string | null;

  @Prop({ type: Date, default: null })
  routinesResetAt!: Date | null;

  @Prop({ type: Number, default: null })
  extraBurnKcal!: number | null;

  @Prop({ type: Boolean, default: true })
  extraBurnAuto!: boolean;

  // Plan de IA: manda el servidor, la app no lo puede cambiar (no está en UpdateUserSettings).
  // Las cuentas nuevas empiezan con `DEFAULT_AI_PLAN`; un código promocional las pasa a `legacy`, y el admin lo cambia.
  @Prop({ type: String, default: DEFAULT_AI_PLAN })
  aiPlan!: string;

  // Los mensajes del entrenador por su cuenta (avisos antes de entrenar).
  @Prop({ type: Boolean, default: true })
  coachNudges!: boolean;

  // Último día (hora de Madrid) en que se le escribió: como mucho un mensaje al día.
  @Prop({ type: String, default: null })
  coachNudgeDay!: string | null;

  // Los últimos días en que se le escribió: si no entrenó tras los dos últimos avisos, se deja de insistir.
  @Prop({ type: [String], default: [] })
  coachNudgeDays!: string[];

  // Cuándo le toca hoy el mensaje (se calcula una vez al día): así la comprobación de cada 5 minutos es una sola consulta.
  @Prop({ type: Date, default: null })
  coachNudgeAt!: Date | null;

  @Prop({ type: Date, default: null })
  onboardedAt!: Date | null;

  // Cuándo se presentó el entrenador: manda el servidor (no está en UpdateUserSettings).
  @Prop({ type: Date, default: null })
  coachWelcomedAt!: Date | null;

  @Prop({ type: [String], default: [] })
  pendingTips!: string[];

  // El idioma de la app de esta persona (lo manda la app en cada petición): para los avisos y mensajes que el servidor
  // escribe cuando la app no está abierta. Sin dato = español.
  @Prop({ type: String, default: null })
  language!: string | null;

  @Prop({ type: [{ _id: false, from: String, dietId: { type: String, default: null } }], default: [] })
  dietSchedule!: { from: string; dietId: string | null }[];
}

export type SettingsDocument = HydratedDocument<SettingsDoc>;
export const SettingsSchema = SchemaFactory.createForClass(SettingsDoc);
SettingsSchema.index({ coachNudgeAt: 1 }, { sparse: true });
