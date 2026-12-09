/** Días que pasan entre pedir el borrado de la cuenta y que se borre de verdad: hasta entonces se puede recuperar. */
export const ACCOUNT_DELETION_GRACE_DAYS = 30;

/** Estado de la cuenta propia: `pendingDeletion` solo existe si se ha pedido el borrado y aún no se ha ejecutado. */
export interface AccountStatus {
  pendingDeletion: { requestedAt: string; deleteAt: string } | null;
}

/** Código del error 403 que da la API a una cuenta pendiente de borrado en cualquier ruta que no sea la de la cuenta. */
export const ACCOUNT_PENDING_CODE = "account_pending_deletion";
