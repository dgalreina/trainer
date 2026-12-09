import { z } from "zod";
import { AI_PLANS, type AiPlan } from "./coach";

/** Un usuario en el panel de administración: quién es y cuánta IA ha gastado en el mes consultado. Nunca incluye sus datos de salud ni sus conversaciones. */
/** Lo gastado con un modelo concreto en el mes: llamadas, tokens (entrada + salida) y coste estimado. */
export interface ModelUsage {
  calls: number;
  tokens: number;
  costEur: number;
}

export interface AdminUser {
  userId: string;
  email: string | null;
  name: string | null;
  isAdmin: boolean;
  /** Plan efectivo (los administradores siempre `pro`). */
  plan: AiPlan;
  calls: number;
  totalTokens: number;
  capTokens: number;
  /** Coste estimado del mes en euros (la suma de Haiku y Sonnet). */
  costEur: number;
  /** Lo gastado con cada modelo: Haiku (el día a día) y Sonnet (diseñar entrenamientos y dietas nuevos). */
  haiku: ModelUsage;
  sonnet: ModelUsage;
  /** Caracteres leídos con la voz de pago este mes. */
  voiceChars: number;
  voiceCapChars: number;
  /** Última llamada a la IA (ISO 8601), si hizo alguna este mes. */
  lastUsedAt: string | null;
  /** Alta en Cognito (ISO 8601). */
  signedUpAt: string | null;
  /** Cuenta suspendida por un administrador: motivo (solo lo ve el administrador) y desde cuándo (ISO 8601). */
  suspended: { reason: string; at: string } | null;
  /** Cuenta que ha pedido borrarse: cuándo se borrará (ISO 8601). */
  pendingDeletionAt: string | null;
}

/** Lo gastado entre todos en un mes. */
export interface AdminMonth {
  /** "AAAA-MM" (UTC). */
  month: string;
  calls: number;
  totalTokens: number;
  costEur: number;
}

export interface AdminOverview {
  /** El mes consultado, "AAAA-MM". */
  month: string;
  totals: { users: number; calls: number; totalTokens: number; costEur: number; voiceChars: number; haiku: ModelUsage; sonnet: ModelUsage };
  /** Cuántos caracteres de voz hay al mes entre todos antes de pasar a la voz del móvil. */
  voiceCapChars: number;
  /** Si Anthropic rechaza las llamadas por falta de saldo: desde cuándo (ISO). Solo mientras dure. */
  aiCreditSince: string | null;
  /** De más a menos gasto. En el mes actual salen todos; en uno pasado, solo quien usó la IA entonces. */
  users: AdminUser[];
  /** Todos los meses desde el primero con gasto hasta el actual, del más reciente al más antiguo. */
  months: AdminMonth[];
}

/** El parámetro `?month=` del panel. */
export const adminMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mes no válido");

/** Suspender una cuenta: siempre con un motivo, que solo ve el administrador. */
export const adminSuspendSchema = z.object({ reason: z.string().trim().min(1, "Escribe el motivo").max(200) });
export type AdminSuspend = z.infer<typeof adminSuspendSchema>;

export const adminPlanSchema = z.object({ plan: z.enum(AI_PLANS) });
export type AdminPlanUpdate = z.infer<typeof adminPlanSchema>;

/** Algo que la IA quiso hacer y la app no puede representar, agrupado por tipo. No dice quién lo pidió. */
export const SUGGESTION_STATUSES = ["open", "done", "dismissed"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export interface AppSuggestion {
  id: string;
  /** Tipo estable, por ejemplo `technique_partial_sets` o `tempo`. */
  code: string;
  /** Cuántas veces ha salido. */
  count: number;
  /** Los últimos ejemplos, tal como los describió la IA. */
  examples: string[];
  status: SuggestionStatus;
  /** Última vez que salió (ISO 8601). */
  lastSeenAt: string;
}

export const suggestionStatusSchema = z.object({ status: z.enum(SUGGESTION_STATUSES) });
export type SuggestionStatusUpdate = z.infer<typeof suggestionStatusSchema>;
