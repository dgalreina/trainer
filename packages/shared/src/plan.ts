import { z } from "zod";

/**
 * Códigos promocionales: quien canjea uno pasa al plan `legacy` (Pro gratis para siempre, con los mismos topes que
 * Pro). Los crea el administrador. Solo se canjean en la web: en la app de iPhone, Apple no permite desbloquear con
 * códigos propios lo que se vende con su suscripción (norma 3.1.1); allí el administrador lo pone a mano.
 */
export const PROMO_CODE_PATTERN = /^[A-Z0-9-]{4,24}$/;

/** El código se escribe sin distinguir mayúsculas ni espacios de más: se guarda y se compara en mayúsculas. */
export const promoCodeText = z
  .string()
  .trim()
  .transform((s) => s.toUpperCase())
  .pipe(z.string().regex(PROMO_CODE_PATTERN, "De 4 a 24 letras, números o guiones"));

export const createPromoCodeSchema = z.object({
  code: promoCodeText,
  /** Cuántas personas lo pueden canjear. */
  maxUses: z.number().int().min(1).max(1000),
  /** Último día válido (AAAA-MM-DD, incluido). Sin él, no caduca. */
  expiresOn: z.iso.date().optional(),
});
export type CreatePromoCode = z.infer<typeof createPromoCodeSchema>;

export const updatePromoCodeSchema = z.object({ active: z.boolean() });

export const redeemPromoCodeSchema = z.object({ code: promoCodeText });

export interface PromoCode {
  id: string;
  code: string;
  maxUses: number;
  uses: number;
  expiresOn: string | null;
  active: boolean;
  createdAt: string;
}

/** Por qué no se ha podido canjear (la app enseña un texto para cada uno). */
export const PROMO_ERRORS = ["invalid", "expired", "exhausted", "already", "too_many"] as const;
export type PromoError = (typeof PROMO_ERRORS)[number];
