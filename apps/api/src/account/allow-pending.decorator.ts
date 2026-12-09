import { SetMetadata } from "@nestjs/common";

export const ALLOW_PENDING_KEY = "allowPendingDeletion";

/** Una cuenta pendiente de borrado solo puede usar las rutas marcadas con esto (las de la propia cuenta). */
export const AllowPendingDeletion = () => SetMetadata(ALLOW_PENDING_KEY, true);
