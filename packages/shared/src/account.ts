/** Días que pasan entre pedir el borrado de la cuenta y que se borre de verdad: hasta entonces se puede recuperar. */
export const ACCOUNT_DELETION_GRACE_DAYS = 30;

/** Estado de la cuenta propia: `pendingDeletion` solo existe si se ha pedido el borrado y aún no se ha ejecutado. */
export interface AccountStatus {
  pendingDeletion: { requestedAt: string; deleteAt: string } | null;
  /** Un administrador ha suspendido la cuenta (no se dice el motivo: es cosa del administrador). */
  suspended: boolean;
  /** La última versión de las normas y la privacidad que ha aceptado (0 = ninguna). */
  legalVersion?: number;
}

/** Código del error 403 que da la API a una cuenta pendiente de borrado en cualquier ruta que no sea la de la cuenta. */
export const ACCOUNT_PENDING_CODE = "account_pending_deletion";

/** Código del error 403 que da la API a una cuenta suspendida por un administrador. */
export const ACCOUNT_SUSPENDED_CODE = "account_suspended";
